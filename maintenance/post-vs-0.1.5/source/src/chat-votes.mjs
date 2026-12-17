const MAX_RECEIPTS = 50_000;
const MAX_EVENT_ID_LENGTH = 200;
const MAX_USERNAME_LENGTH = 64;
const DEFAULT_CONFIG = Object.freeze({
  enabled: true,
  leftKeyword: '1',
  rightKeyword: '2',
  pointsPerVote: 1,
});

function normalizeText(value) {
  return value.trim().normalize('NFC').toLocaleLowerCase('tr-TR').normalize('NFC');
}

function chatText(event) {
  return event?.content ?? event?.text ?? event?.comment ?? event?.message;
}

export function voteSideFor(event, settings = DEFAULT_CONFIG) {
  const text = chatText(event);
  if (typeof text !== 'string') return null;
  const keyword = normalizeText(text);
  return keyword === settings.leftKeyword ? 'left' : keyword === settings.rightKeyword ? 'right' : null;
}

function validatedConfig(patch, current) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    throw new TypeError('Chat vote config must be an object.');
  }
  const next = { ...current };
  for (const key of Object.keys(DEFAULT_CONFIG)) {
    if (Object.hasOwn(patch, key)) next[key] = patch[key];
  }
  if (typeof next.enabled !== 'boolean') {
    throw new TypeError('enabled must be a boolean.');
  }
  for (const key of ['leftKeyword', 'rightKeyword']) {
    if (typeof next[key] !== 'string') {
      throw new TypeError(`${key} must be a string of 1 to 24 characters.`);
    }
    next[key] = normalizeText(next[key]);
    const length = [...next[key]].length;
    if (length < 1 || length > 24) {
      throw new TypeError(`${key} must be a string of 1 to 24 characters.`);
    }
  }
  if (next.leftKeyword === next.rightKeyword) {
    throw new TypeError('Vote keywords must be distinct after Turkish normalization.');
  }
  if (!Number.isSafeInteger(next.pointsPerVote)
      || next.pointsPerVote < 1 || next.pointsPerVote > 1000) {
    throw new TypeError('pointsPerVote must be a positive safe integer no greater than 1000.');
  }
  return next;
}

function usernameOf(event) {
  // Match the fork's handle normalization, without coercion or truncation that
  // could turn an unknown actor into a shared identity. Nicknames are not IDs.
  for (const actor of [event, event.user, event.profile]) {
    for (const value of [actor?.username, actor?.uniqueId, actor?.displayId]) {
      if (typeof value !== 'string') continue;
      const name = value.trim().replace(/^@/, '').normalize('NFC').toLowerCase();
      if (name && name.length <= MAX_USERNAME_LENGTH && !/[\s\p{Cc}]/u.test(name)) return name;
    }
  }
  return '';
}

function eventIdsOf(event) {
  const ids = new Set();
  const aliases = Array.isArray(event.eventAliases) ? event.eventAliases : [];
  for (const value of [event.eventId, event.eventID, event.id, event.msgId, event.msg_id,
    event.common?.msgId, event.common?.msg_id, ...aliases]) {
    if (value == null || value === '') continue;
    const id = typeof value === 'string' ? value.trim()
      : (typeof value === 'bigint' || Number.isSafeInteger(value)) && value >= 0 ? String(value) : '';
    // Never truncate an ID: doing so would merge unrelated deliveries.
    if (!id || id.length > MAX_EVENT_ID_LENGTH) return null;
    ids.add(id);
  }
  return [...ids];
}

const validRoundId = value => Number.isSafeInteger(value) && value >= 0;
const rejected = (reason, duplicate = false) => duplicate
  ? { ok: false, reason, duplicate: true } : { ok: false, reason };

/**
 * Independent free chat votes for Gonderi VS. No gifts, profiles, SDK or I/O.
 * The main controller owns phase/round IDs and must gate configure() at idle.
 * configure() merges a patch atomically, throws TypeError on invalid config,
 * and preserves totals, voters and receipts (including off/on toggles).
 *
 * receive() accepts chat/comment packets, or raw chat payloads without a type.
 * A newer context round ID starts an empty round; older IDs are rejected.
 * resetRound() is idempotent for the current ID, so reconnect cannot reopen
 * voting for that same round. IDs must be nonnegative safe integers.
 *
 * Identifiable chat deliveries are receipted even while disabled/paused or
 * when unmatched/already voted. Such rejection never consumes a viewer's vote.
 * All ID aliases count toward the fixed 50k receipt budget; none are evicted.
 * Receipts live for this instance's lifetime, including resets/reconnects.
 */
export function createChatVotes(config = {}) {
  let settings = validatedConfig(config, DEFAULT_CONFIG);
  let roundId = null;
  const voters = new Set();
  const receipts = new Set();
  let counts = { left: 0, right: 0 };
  let points = { left: 0, right: 0 };

  function configure(patch) {
    settings = validatedConfig(patch, settings);
    return { ...settings };
  }

  function resetRound(nextRoundId) {
    if (!validRoundId(nextRoundId)) return rejected('invalid-round-id');
    if (roundId !== null && nextRoundId < roundId) return rejected('stale-round');
    if (nextRoundId !== roundId) {
      roundId = nextRoundId;
      voters.clear();
      counts = { left: 0, right: 0 };
      points = { left: 0, right: 0 };
    }
    return { ok: true };
  }

  function receive(event, context = {}) {
    const phase = context?.phase;
    const nextRoundId = context?.roundId;
    const round = resetRound(nextRoundId);
    if (!round.ok) return round;
    if (!event || typeof event !== 'object' || Array.isArray(event)) return rejected('invalid-event');
    if (event.type !== undefined && !['chat', 'comment'].includes(event.type)) {
      return rejected('not-chat');
    }
    const ids = eventIdsOf(event);
    if (!ids) return rejected('invalid-event-id');
    if (!ids.length) return rejected('missing-event-id');
    const duplicate = ids.some(id => receipts.has(id));
    const newIds = ids.filter(id => !receipts.has(id));
    if (receipts.size + newIds.length > MAX_RECEIPTS) {
      return duplicate ? rejected('duplicate-event', true) : rejected('receipt-capacity');
    }
    for (const id of newIds) receipts.add(id);
    if (duplicate) return rejected('duplicate-event', true);
    if (!settings.enabled) return rejected('disabled');
    if (phase !== 'running') return rejected('not-running');

    const username = usernameOf(event);
    if (!username) return rejected('unknown-actor');
    if (typeof chatText(event) !== 'string') return rejected('invalid-text');
    const side = voteSideFor(event, settings);
    if (!side) return rejected('unrecognized-vote');
    if (voters.has(username)) return rejected('already-voted', true);

    voters.add(username);
    counts[side]++;
    points[side] += settings.pointsPerVote;
    return { ok: true, side, points: settings.pointsPerVote, username };
  }

  function snapshot() {
    return {
      config: { ...settings },
      counts: { ...counts },
      points: { ...points },
      roundId,
      totalVoters: voters.size,
    };
  }

  return { configure, receive, snapshot, resetRound, sideFor: event => voteSideFor(event, settings) };
}
