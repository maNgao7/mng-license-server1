import { mergeProfile } from './launcher-adapter.mjs';
import { chooseTournamentKoStyle } from '../web/tournament-ko-style.mjs';

const COMBO_THRESHOLD = 5;
const COMBO_POINTS = 5;
const COUNTDOWN_MS = 3_000;
const KNOCKOUT_PAUSE_MS = 3_000;
const MAX_EVENT_IDS = 30_000;
const ORIGINAL_PORTRAIT_WIDTH = 512;
const GIFT_RAIN_BATCH = 50;
const GIFT_RAIN_UNIT_COINS = 100;

export const DEFAULT_MATCH_SECONDS = 15;
export const isTournamentCapacity = count => Number.isInteger(count) && count >= 4 && count <= 256;
export const isTournamentMatchSeconds = seconds => Number.isInteger(seconds) && seconds >= 5 && seconds <= 180;
export const tournamentRules = Object.freeze({
  gifts: 'Her eşleşme sıfır puanla başlar. DÖVÜŞ! başladıktan sonra oylar ve eşleşen hediyeler desteklenen tarafa puan kazandırır. Hediye puanı coin değeri × yeni adettir. Süre dolduğunda en yüksek puan kazanır. Pozitif eşitlikte son desteği alan taraf ilerler. Destek gelmezse iki taraf da elenir.',
});

function usernameOf(value) {
  const raw = value?.username || value?.uniqueId || value?.unique_id || value?.displayId || value?.display_id;
  const username = String(raw || '').trim().replace(/^@/, '').toLowerCase();
  return /^[a-z0-9_.]{1,64}$/.test(username) ? username : '';
}

function portraitCandidate(person, keys) {
  for (const key of keys) {
    const value = person[key];
    const urls = value?.urlList ?? value?.url_list ?? value;
    const avatarUrl = (Array.isArray(urls) ? urls.slice(0, 8) : [urls])
      .find(url => typeof url === 'string' && /^(?:https:\/\/|\.?\/[^/])/i.test(url));
    if (!avatarUrl) continue;
    const width = value?.width ?? person[`${key}Width`] ?? (key === 'avatarUrl' ? person.avatarWidth : 0);
    return { avatarUrl, avatarWidth: Number(width) || 0 };
  }
  return null;
}

function profileOf(event) {
  const people = [event?.userDetails, event?.profile, event?.userInfo, event?.userInfo?.user, event?.user]
    .filter(person => person && typeof person === 'object');
  const names = [...people, event].map(usernameOf).filter(Boolean);
  const username = names[0];
  if (!username || names.some(name => name !== username)) return null;
  const raw = Object.assign({}, ...people);
  const priorities = [
    ['avatarLarger', 'avatarLarge', 'avatar_larger', 'avatar_large'],
    ['avatarMedium', 'avatar_medium'],
    ['avatarUrl', 'profilePictureUrl', 'profilePicture', 'avatar', 'profilePictureUrls', 'profile_picture_urls'],
    ['avatarThumb', 'avatar_thumb'],
  ];
  let portrait;
  for (const keys of priorities) {
    portrait = [raw, ...people.slice().reverse(), event].map(person => portraitCandidate(person, keys)).find(Boolean);
    if (portrait) break;
  }
  const fallback = portraitCandidate(raw, priorities.at(-1)) || portraitCandidate(event, priorities.at(-1));
  const profile = mergeProfile(null, {
    username,
    nickname: raw?.nickname ?? raw?.nickName ?? event?.nickname ?? username,
    ...(portrait || { avatarUrl: '', avatarWidth: 0 }),
  });
  if (fallback && fallback.avatarUrl !== profile.avatarUrl) profile.avatarFallbackUrl = fallback.avatarUrl;
  return profile;
}

const readyPortrait = profile => !!profile?.avatarUrl && !/[?&]v=0(?:[&#]|$)/.test(profile.avatarUrl);
const portraitIdentity = profile => readyPortrait(profile) && typeof profile.avatarIdentity === 'string'
  ? profile.avatarIdentity.trim() : '';

export function mergeTournamentProfile(profile, cached, username = profile.username, versions = new Map()) {
  const version = versions.get(username) || { profile, retired: new Set() };
  profile = version.profile;
  const next = { ...cached, username };
  const identity = portraitIdentity(next);
  const previousIdentity = portraitIdentity(profile);
  if (identity && version.retired.has(identity)) return profile;
  const changedIdentity = identity && identity !== previousIdentity;
  // Cache identity belongs to measured, ready bytes, never to a v=0 route.
  // Size is comparable only within one photo: a new thumbnail beats an old HD.
  let previous = profile;
  if (changedIdentity) {
    if (previousIdentity) version.retired.add(previousIdentity);
    previous = { ...profile, avatarUrl: '', avatarWidth: 0 };
    delete previous.avatarFallbackUrl;
  }
  if (!identity) delete next.avatarIdentity;
  const hasPortrait = readyPortrait(profile);
  if (!changedIdentity && hasPortrait && next.avatarUrl !== profile.avatarUrl
      && (!(next.avatarWidth >= ORIGINAL_PORTRAIT_WIDTH)
        || identity && next.avatarWidth < profile.avatarWidth)) {
    delete next.avatarUrl;
    delete next.avatarWidth;
  }
  const result = mergeProfile(previous, next);
  const fallback = (changedIdentity ? [cached?.avatarFallbackUrl] : [cached?.avatarUrl, profile.avatarFallbackUrl, profile.avatarUrl])
    .find(url => url && url !== result.avatarUrl && !/[?&]v=0(?:[&#]|$)/.test(url));
  if (fallback) result.avatarFallbackUrl = fallback;
  else delete result.avatarFallbackUrl;
  version.profile = result;
  versions.set(username, version);
  return result;
}

function chatText(event) {
  const pending = [event?.comment, event?.content, event?.text, event?.message,
    event?.data, event?.data?.comment, event?.data?.content, event?.data?.text, event?.data?.message];
  const visited = new Set();
  while (pending.length) {
    const value = pending.shift();
    if (typeof value === 'string' && value.trim()) return value;
    if (!value || typeof value !== 'object' || visited.has(value)) continue;
    visited.add(value);
    for (const key of ['text', 'content', 'comment', 'message', 'value', 'data']) {
      if (key in value) pending.push(value[key]);
    }
  }
  return '';
}

function isJoinMessage(value) {
  const normalized = value.normalize('NFKC').replace(/\p{Cf}/gu, '')
    .toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').replace(/i\u0307/g, 'i');
  const words = normalized.match(/[\p{L}\p{M}\p{N}_]+/gu) || [];
  return words.some(word => /^katil(?:in|im|iyorum|mak|alim|ayim)?$/.test(word));
}

export function joinProfileFor(event) {
  return isJoinMessage(chatText(event)) ? profileOf(event) : null;
}

function identifier(value) {
  // Some LIVE transports serialize protobuf Longs instead of decimal strings.
  // Decode only their explicit 32-bit halves; never call an object's toString.
  if (value && typeof value === 'object' && !Array.isArray(value)
      && Number.isInteger(value.low) && Number.isInteger(value.high)
      && value.low >= -2147483648 && value.low <= 4294967295
      && value.high >= -2147483648 && value.high <= 4294967295
      && (value.unsigned == null || typeof value.unsigned === 'boolean')) {
    const bits = (BigInt(value.high >>> 0) << 32n) | BigInt(value.low >>> 0);
    value = value.unsigned === true ? bits : BigInt.asIntN(64, bits);
  }
  if (typeof value !== 'string' && typeof value !== 'bigint' && !Number.isSafeInteger(value)) return '';
  const id = String(value).trim();
  return id && id !== '0' && id.length <= 256 ? id : '';
}

function eventIds(event, isDelta = false) {
  if (isDelta && identifier(event.eventId)) return [identifier(event.eventId)];
  const ids = [event.eventId, event.eventID, event.msgId, event.msg_id, event.common?.eventId,
    event.common?.eventID, event.common?.msgId, event.common?.msg_id,
    ...(Array.isArray(event.eventAliases) ? event.eventAliases : [])].map(identifier).filter(Boolean);
  // Legacy SDK gift details can supply the catalog's id alongside a real message ID.
  return ids.length ? ids : [identifier(event.id)].filter(Boolean);
}

function giftSideFor(giftId, config) {
  if (!giftId) return null;
  const leftIds = config?.roseGiftIds?.length ? config.roseGiftIds : ['5655'];
  const rightIds = config?.tiktokGiftIds?.length ? config.tiktokGiftIds : ['5269'];
  if (leftIds.some(id => String(id) === giftId)) return 'left';
  if (rightIds.some(id => String(id) === giftId)) return 'right';
  return null;
}

function roundTitle(count) {
  if (count === 8) return 'ÇEYREK FİNAL';
  if (count === 4) return 'YARI FİNAL';
  if (count === 2) return 'BÜYÜK FİNAL';
  return `SON ${count}`;
}

function shuffle(values) {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [result[index], result[swap]] = [result[swap], result[index]];
  }
  return result;
}

function makeMatch(left, right, index) {
  return { id: `match-${index + 1}`, left, right, points: { left: 0, right: 0 },
    combo: { left: 0, right: 0 }, impact: null, lastSupportSide: null,
    winner: null, loser: null, startsAt: 0, endsAt: 0 };
}

function clockSeconds(match, time) {
  const remaining = Math.max(0, match.endsAt - Math.max(match.startsAt, time));
  return Math.ceil(remaining / 1000);
}

const emptyGiftBar = () => ({ left: 0, right: 0 });

function makeRound(players, matchCount = Math.floor(players.length / 2)) {
  return {
    title: roundTitle(players.length),
    matches: Array.from({ length: matchCount }, (_, index) => makeMatch(players[index * 2], players[index * 2 + 1], index)),
    byes: players.slice(matchCount * 2),
  };
}

function roundSurvivors({ matches, byes }) {
  return [...matches.map(match => match.winner).filter(Boolean), ...byes];
}

const opposite = side => side === 'left' ? 'right' : 'left';

export function createTournamentController({ channel, subscribe, getProfile = () => null,
  getGiftConfig = () => ({}), getGiftCoins = () => 0, onChange = () => {}, now: wallNow = Date.now,
  capacity = 16, autoStart = true, advanceWinners = true, chatJoinOpen = true, matchSeconds = DEFAULT_MATCH_SECONDS,
  holidayMode = false, loveMode = false, askMode = false } = {}) {
  const owner = String(channel || '').trim().replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9_.]{1,64}$/.test(owner)) throw new TypeError('Turnuva yayın hesabı geçersiz.');
  if (typeof subscribe !== 'function') throw new TypeError('Turnuva ortak yayın akışı gerekli.');
  if (!isTournamentCapacity(capacity) || typeof autoStart !== 'boolean' || typeof advanceWinners !== 'boolean'
    || typeof chatJoinOpen !== 'boolean' || !isTournamentMatchSeconds(matchSeconds)
    || [holidayMode, loveMode, askMode].some(mode => typeof mode !== 'boolean')
    || [holidayMode, loveMode, askMode].filter(Boolean).length > 1)
    throw new TypeError('Turnuva ayarı geçersiz.');
  let pausedAt = null;
  let pausedTotal = 0;
  const now = () => (pausedAt ?? wallNow()) - pausedTotal;

  const state = {
    schema: 1, owner, phase: 'lobby', entrants: [], nextEntrants: [], rounds: [], roundIndex: -1, matchIndex: -1,
    currentMatch: null, eliminated: [], champion: null,
    lastKO: null, lastRemoval: null, advanceAt: 0, revision: 0,
  };
  const chatReceipts = new Set();
  const joinReceipts = new Set();
  const giftReceipts = new Set();
  const groups = new Map();
  const voters = new Set();
  const portraitVersions = new Map();
  const mergeCachedProfile = (profile, cached, username = profile.username) =>
    mergeTournamentProfile(profile, cached, username, portraitVersions);
  let giftBar = emptyGiftBar();
  let giftActivitySequence = 0;
  let matchSecond = -1;
  let previousKoStyle;
  let nextHolidayFinal = true;
  let roomId = '';
  let closed = false;

  function publicSnapshot() {
    const round = state.rounds[state.roundIndex];
    const time = now();
    const match = state.currentMatch;
    const roundWinners = round?.matches.map(match => match.winner).filter(Boolean) ?? [];
    const resultPosted = state.phase === 'ko' || state.phase === 'champion';
    const remainingInRound = round ? round.matches.length - state.matchIndex - Number(resultPosted) : 0;
    const projectedSurvivors = remainingInRound + roundWinners.length + (round?.byes.length ?? 0);
    return {
      schema: state.schema,
      owner: state.owner,
      phase: state.phase,
      capacity,
      autoStart,
      advanceWinners,
      chatJoinOpen,
      holidayMode,
      loveMode,
      askMode,
      matchSeconds,
      bracketCount: round ? state.entrants.length : 0,
      matchesLeft: remainingInRound + (advanceWinners ? Math.max(0, projectedSurvivors - 1) : 0),
      rules: tournamentRules,
      // Gift-bar totals stay separate; a gift hit uses the anonymous normal
      // match impact path without adding sender/profile data.
      giftBar: { ...giftBar, ...(giftBar.activity && { activity: { ...giftBar.activity } }) },
      paused: pausedAt !== null,
      entrants: state.entrants.map(item => ({ ...item, profile: { ...item.profile } })),
      nextEntrants: state.nextEntrants.map(item => ({ ...item.profile })),
      lastRemoval: state.lastRemoval && { ...state.lastRemoval, profile: { ...state.lastRemoval.profile } },
      rounds: state.rounds.map(({ title, matches, byes }) => ({
        title,
        byes: byes.map(profile => ({ ...profile })),
        matches: matches.map(match => ({
          id: match.id,
          left: match.left && { ...match.left },
          right: match.right && { ...match.right },
          winner: match.winner && { ...match.winner },
          loser: match.loser && { ...match.loser },
        })),
      })),
      roundIndex: state.roundIndex,
      roundTitle: round?.title || 'SIRAYA KATIL',
      advancing: advanceWinners && round && !state.lastKO?.final && state.phase !== 'champion'
        ? roundWinners.map(winner => ({ ...winner })) : [],
      matchIndex: state.matchIndex,
      currentMatch: state.currentMatch && {
        id: state.currentMatch.id,
        left: state.currentMatch.left && { ...state.currentMatch.left },
        right: state.currentMatch.right && { ...state.currentMatch.right },
        points: { ...state.currentMatch.points },
        impact: match.impact && {
          ...match.impact,
          ...(match.impact.voter && { voter: { ...match.impact.voter } }),
        },
        combo: Object.fromEntries(['left', 'right'].map(side => {
          const count = match.combo[side];
          return [side, { count, active: count >= COMBO_THRESHOLD, remainingMs: 0, bonus: COMBO_POINTS, damage: COMBO_POINTS }];
        })),
        startsAt: match.startsAt,
        countdownRemainingMs: Math.max(0, match.startsAt - time),
        endsAt: match.endsAt,
        remainingMs: Math.max(0, match.endsAt - Math.max(match.startsAt, state.lastKO?.at ?? time)),
        clockSeconds: clockSeconds(match, state.lastKO?.at ?? time),
        winner: state.currentMatch.winner && { ...state.currentMatch.winner },
        loser: state.currentMatch.loser && { ...state.currentMatch.loser },
      },
      eliminated: state.eliminated.map(item => ({ ...item, profile: { ...item.profile } })),
      champion: state.champion && { ...state.champion },
      lastKO: state.lastKO && {
        ...state.lastKO,
        winner: state.lastKO.winner && { ...state.lastKO.winner },
        loser: state.lastKO.loser && { ...state.lastKO.loser },
        champion: state.lastKO.champion && { ...state.lastKO.champion },
        until: state.advanceAt,
      },
      revision: state.revision,
      time,
    };
  }

  function notify({ giftOnly = false } = {}) {
    if (closed) return;
    if (!giftOnly) state.revision++;
    onChange(publicSnapshot(), { giftOnly });
  }

  function startBracket() {
    const count = state.entrants.length;
    if (closed || pausedAt !== null || state.phase !== 'lobby' || count < 2) return false;
    const shuffled = shuffle(state.entrants.map(item => item.profile));
    const nextRoundSize = 2 ** (Math.ceil(Math.log2(count)) - 1);
    const firstRound = advanceWinners ? makeRound(shuffled, count - nextRoundSize) : makeRound(shuffled);
    if (!advanceWinners) firstRound.title = 'EŞLEŞMELER';
    state.rounds = [firstRound];
    state.roundIndex = 0;
    state.matchIndex = 0;
    beginMatch(firstRound.matches[0]);
    return true;
  }

  function beginMatch(match) {
    state.currentMatch = match;
    giftBar = emptyGiftBar();
    match.startsAt = now() + COUNTDOWN_MS;
    match.endsAt = match.startsAt + matchSeconds * 1000;
    matchSecond = COUNTDOWN_MS / 1000;
    voters.clear();
    state.phase = 'countdown';
    warmMatch(match, { forceRefresh: true, selectedPortrait: true, visiblePortrait: true, matchPortrait: true });
    const following = state.rounds[state.roundIndex].matches[state.matchIndex + 1];
    if (following) warmMatch(following, { forceRefresh: true, visiblePortrait: true, nextMatchPortrait: true });
    notify();
  }

  function warmMatch({ left, right }, options) {
    for (const { username } of [left, right]) {
      try {
        const cached = getProfile(username, options);
        if (cached && typeof cached === 'object' && typeof cached.then !== 'function')
          refreshProfiles(username, cached, false);
      } catch {}
    }
  }

  function add(profile, source = 'manual') {
    if (closed) return { ok: false, reason: 'Turnuva kapalı.' };
    if (source === 'chat' && !chatJoinOpen) return { ok: false, reason: 'Sohbetten katılım kapalı.' };
    const queued = state.phase !== 'lobby';
    const roster = queued ? state.nextEntrants : state.entrants;
    const username = usernameOf(profile) || usernameOf({ username: profile?.id });
    if (!username) return { ok: false, reason: 'Geçerli bir kullanıcı adı gerekli.' };
    const existing = roster.find(item => item.profile.username === username);
    if (existing) {
      // A new comment may carry a changed photo without adding another seat.
      if (readyPortrait(profile) && profile.avatarUrl !== existing.profile.avatarUrl
          && profile.avatarUrl !== existing.profile.avatarFallbackUrl) {
        try {
          const cached = getProfile(username, { forceRefresh: true, visiblePortrait: true, entrantPortrait: true });
          refreshProfiles(username, cached);
        } catch {}
      }
      return { ok: true, duplicate: true, entrant: existing, count: roster.length };
    }
    if (roster.length >= capacity) return { ok: false, reason: queued ? 'Sonraki turnuva sırası doldu.' : 'Turnuva sırası doldu.' };
    let cached;
    try { cached = getProfile(username, { forceRefresh: true, visiblePortrait: true, entrantPortrait: true }); } catch {}
    const resolved = mergeCachedProfile(profile, cached, username);
    const entrant = { profile: resolved, source, joinedAt: now() };
    roster.push(entrant);
    if (!queued && autoStart && roster.length === capacity) {
      notify();
      startBracket();
    } else notify();
    return { ok: true, entrant, count: roster.length, ...(queued && { queued: true }) };
  }

  function advanceMatch() {
    const final = state.lastKO.final;
    state.advanceAt = 0;
    state.lastKO = null;
    if (final) {
      state.currentMatch = null;
      state.phase = 'champion';
      notify();
      return;
    }
    const round = state.rounds[state.roundIndex];
    const { matches } = round;
    if (state.matchIndex + 1 < matches.length) {
      state.matchIndex++;
      beginMatch(matches[state.matchIndex]);
      return;
    }
    state.roundIndex++;
    state.matchIndex = 0;
    const nextRound = makeRound(shuffle(roundSurvivors(round)));
    state.rounds[state.roundIndex] = nextRound;
    beginMatch(nextRound.matches[0]);
  }

  // Receipts belong to this room's subscription, including across bracket resets.
  // Learn aliases even on a replay and never evict a live receipt to score new input.
  function claim(receipts, ids, count = null) {
    const keys = [...new Set(ids.map(id => JSON.stringify([id, count])))];
    const fresh = keys.filter(key => !receipts.has(key));
    if (receipts.size + fresh.length > MAX_EVENT_IDS) return { ok: false, reason: 'Olay kayıtları doldu.' };
    for (const key of fresh) receipts.add(key);
    return fresh.length < keys.length ? { ok: false, duplicate: true, reason: 'Tekrarlanan olay.' } : null;
  }

  function applyVote(attacker, voter) {
    if (pausedAt !== null) return { ok: false, reason: 'Turnuva duraklatıldı.' };
    if (state.phase !== 'fighting') return { ok: false, reason: 'Turnuva maçı etkin değil.' };
    const match = state.currentMatch;
    const target = opposite(attacker);
    if (voters.has(voter.username)) return { ok: false, duplicate: true, reason: 'Bu maçta oy kullanıldı.' };
    const count = match.combo[attacker] + 1;
    const amount = count >= COMBO_THRESHOLD ? COMBO_POINTS : 1;
    if (!Number.isSafeInteger(match.points[attacker] + amount))
      return { ok: false, reason: 'Maç puanı toplam sınırı aşıldı.' };
    voters.add(voter.username);
    let cached;
    try { cached = getProfile(voter.username, { cacheOnly: true }); } catch { /* A vote does not wait for a portrait. */ }
    const { avatarUrl, avatarWidth } = mergeTournamentProfile(voter, cached);
    match.combo[target] = 0;
    match.combo[attacker] = count;
    applySupport(attacker, amount, {
      bonusDamage: amount - 1,
      comboCount: count,
      kind: amount > 1 ? 'combo' : 'strike',
      source: 'vote',
      voter: { username: voter.username, avatarUrl, avatarWidth },
    });
    return { ok: true, kind: 'damage', side: target, amount };
  }

  function applySupport(attacker, amount, impact) {
    const match = state.currentMatch;
    match.points[attacker] += amount;
    match.lastSupportSide = attacker;
    match.impact = { id: state.revision + 1, side: opposite(attacker), attacker, amount, ...impact };
    notify();
  }

  function finishMatch(match, loserSide, winnerSide, reason, label) {
    const loser = loserSide ? match[loserSide] : null;
    const winner = winnerSide ? match[winnerSide] : null;
    const eliminated = loser ? [loser] : [match.left, match.right];
    const at = now();
    match.winner = winner;
    match.loser = loser;
    const place = state.entrants.length - state.eliminated.length - eliminated.length + 1;
    state.eliminated.unshift(...eliminated.map(profile => ({ profile, round: state.roundIndex, place, eliminatedAt: at })));
    const round = state.rounds[state.roundIndex];
    const survivors = state.matchIndex === round.matches.length - 1 ? (advanceWinners ? roundSurvivors(round) : []) : null;
    const final = survivors !== null && survivors.length <= 1;
    if (final) state.champion = survivors[0] ?? null;
    if (winner) previousKoStyle = chooseTournamentKoStyle(previousKoStyle);
    const realFinal = Boolean(final && winner && loser && state.champion?.username === winner.username);
    const holidayFinal = holidayMode && realFinal && nextHolidayFinal;
    const loveFinal = loveMode && realFinal;
    if (holidayMode && realFinal) nextHolidayFinal = !nextHolidayFinal;
    state.lastKO = { winner, loser, at, reason, label,
      style: holidayFinal ? 'santa' : loveFinal ? 'heart' : winner ? previousKoStyle : null,
      final, champion: state.champion };
    state.phase = 'ko';
    state.advanceAt = at + KNOCKOUT_PAUSE_MS;
    notify();
  }

  function applyGift(event, isDelta) {
    const gift = event.gift || {};
    const giftId = [event.giftId, event.gift_id, gift.id, gift.giftId, gift.gift_id,
      event.giftDetails?.id, event.extendedGiftInfo?.id].map(identifier).find(id => /^\d{1,12}$/.test(id));
    const config = getGiftConfig() || {};
    const side = giftSideFor(giftId, config);
    if (!side) return { ok: false, reason: 'Turnuva için eşleşen hediye değil.' };
    const count = Number(identifier(event.repeatCount ?? event.repeat_count ?? gift.repeat_count ?? event.giftCount ?? event.count ?? 1));
    if (!Number.isSafeInteger(count) || count < 1) return { ok: false, reason: 'Hediye adedi geçersiz.' };
    const coins = giftUnitCoins(event, giftId, count, config);
    if (!coins) return { ok: false, reason: 'Hediye coin değeri geçersiz veya bilinmiyor.' };
    const giftType = event.giftType ?? event.gift_type ?? event.giftDetails?.giftType ?? gift.type ?? gift.giftType
      ?? gift.gift_type ?? event.extendedGiftInfo?.giftType;
    const group = [event.groupId, event.group_id, event.comboId, event.combo_id, event.streakId].map(identifier).find(Boolean);
    const streak = !isDelta && (Number(giftType) === 1 || (giftType == null && group));
    const ids = eventIds(event, isDelta);
    if (streak && group) {
      // Use transport identifiers only for cumulative gift receipts. Handles
      // and portraits are irrelevant to gift processing, including deduplication.
      const senderId = [event.userIdStr, event.userId, event.user_id, event.user?.userId,
        event.user?.user_id, event.user?.id, event.user?.idStr].map(identifier).find(id=>/^\d+$/.test(id)) || '';
      const key = JSON.stringify([senderId, giftId, group]);
      const previous = groups.get(key);
      const units = count - (previous ?? 0);
      if (units > 0 && !canCreditGift(side, units, coins))
        return { ok: false, reason: 'Maç puanı toplam sınırı aşıldı.' };
      const error = claim(giftReceipts, ids, count);
      if (error) return error;
      if (!previous && groups.size >= MAX_EVENT_IDS) return { ok: false, reason: 'Seri kayıtları doldu.' };
      const priorCount = previous ?? 0;
      if (count <= priorCount) return { ok: false, duplicate: true, reason: 'Tekrarlanan hediye serisi.' };
      groups.set(key, count);
      const crossedBatch = (priorCount < GIFT_RAIN_BATCH && count >= GIFT_RAIN_BATCH) || (priorCount < 100 && count >= 100);
      return recordGift(side, giftId, units, coins, crossedBatch ? count : 0);
    }
    if (streak && ![true, 1, '1', 'true'].includes(event.repeatEnd ?? event.repeat_end ?? gift.repeat_end))
      return { ok: false, reason: 'Hediye serisinin tamamlanması bekleniyor.' };
    if (!ids.length) return { ok: false, reason: 'Tekil hediye olay kimliği yok.' };
    // Learn a replay's new aliases even when the match score is at its limit.
    if (ids.some(id => giftReceipts.has(JSON.stringify([id, null])))) return claim(giftReceipts, ids);
    if (!canCreditGift(side, count, coins)) return { ok: false, reason: 'Maç puanı toplam sınırı aşıldı.' };
    return claim(giftReceipts, ids) || recordGift(side, giftId, count, coins);
  }

  function giftUnitCoins(event, giftId, count, config) {
    const positiveInteger = value => {
      const parsed = Number(identifier(value));
      return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 0;
    };
    let catalogCoins;
    try { catalogCoins = positiveInteger(getGiftCoins(giftId)); } catch {}
    if (catalogCoins) return catalogCoins;
    const configured = [config.roseGifts, config.tiktokGifts].filter(Array.isArray).flat()
      .find(row => row && identifier(row.id) === giftId);
    if (configured) return positiveInteger(configured.coins);
    const gift = event.gift || {};
    const rawUnit = event.coinValue ?? event.diamondCount ?? event.diamond_count
      ?? gift.diamondCount ?? gift.diamond_count ?? gift.coins
      ?? event.giftDetails?.diamondCount ?? event.giftDetails?.diamond_count
      ?? event.extendedGiftInfo?.diamondCount ?? event.extendedGiftInfo?.diamond_count;
    if (rawUnit != null) return positiveInteger(rawUnit);
    // The existing LIVE adapter uses top-level coins as a packet TOTAL. Never
    // multiply it by count a second time; SDK diamondCount is a UNIT price.
    const total = positiveInteger(event.coins ?? event.totalCoins ?? event.valueCoins);
    return total && total % count === 0 ? positiveInteger(total / count) : 0;
  }

  function canCreditGift(side, units, coins) {
    const amount = units * coins;
    return Number.isSafeInteger(amount) && (pausedAt !== null || state.phase !== 'fighting'
      || Number.isSafeInteger(state.currentMatch.points[side] + amount));
  }

  function recordGift(side, giftId, units, coins, crossedBatch) {
    if (pausedAt !== null || state.phase !== 'fighting')
      return { ok: true, ignored: true, side, amount: 0, units, coins };
    const amount = units * coins;
    const rainUnits = giftRain(coins, units, crossedBatch);
    giftBar[side] += amount;
    giftBar.activity = { id: ++giftActivitySequence, side, giftId, amount, units, coins, rainUnits };
    applySupport(side, amount, { kind: 'strike', source: 'bar' });
    return { ok: true, side, amount, units, coins };
  }

  function giftRain(coins, units, crossedBatch = 0) {
    if (units >= GIFT_RAIN_BATCH || crossedBatch) return Math.max(units, crossedBatch);
    return coins >= GIFT_RAIN_UNIT_COINS ? units : 0;
  }

  function receive(type, event, metadata = {}) {
    if (closed || !event || typeof event !== 'object') return { ok: false, reason: 'Geçersiz olay.' };
    const eventRoom = identifier(event.roomId ?? event.room_id ?? event.common?.roomId ?? event.common?.room_id);
    const sourceRoom = identifier(metadata.roomId) || eventRoom;
    if ((metadata.channel && usernameOf({ username: metadata.channel }) !== owner)
      || (sourceRoom && roomId && roomId !== sourceRoom) || (eventRoom && eventRoom !== sourceRoom))
      return { ok: false, reason: 'Farklı yayın odası.' };
    if (sourceRoom) roomId = sourceRoom;
    tick();
    if (type === 'gift') return applyGift(event, event.isDelta === true || metadata.isDelta === true);
    if (type === 'chat' || type === 'comment') {
      const vote = chatText(event).trim();
      const voting = vote === '1' || vote === '2';
      const profile = voting ? profileOf(event) : joinProfileFor(event);
      if (!profile) return { ok: false, reason: 'Geçerli turnuva mesajı değil.' };
      // A legacy SDK's plain "id" can be the viewer ID, repeated for every
      // comment. Only message identifiers are safe for join deduplication.
      const ids = voting ? eventIds(event) : eventIds({ ...event, id: undefined });
      if (voting && !ids.length) return { ok: false, reason: 'Tekil oy kimliği yok.' };
      if (voting) {
        const duplicate = claim(chatReceipts, ids);
        return duplicate || applyVote(vote === '1' ? 'left' : 'right', profile);
      }
      const duplicate = claim(joinReceipts, ids);
      if (duplicate) return duplicate;
      return add(profile, 'chat');
    }
    return { ok: false, reason: 'Turnuva olayı değil.' };
  }

  function refreshProfiles(changedUsername, readyProfile, announce = true) {
    if (closed) return false;
    const cache = new Map();
    for (const item of [...state.entrants, ...state.nextEntrants]) {
      const username = item.profile.username;
      if (changedUsername && username !== changedUsername) continue;
      let cached;
      if (cache.has(username)) continue;
      try { cached = readyProfile || getProfile(username, { cacheOnly: true }); } catch {}
      if (cached && typeof cached.then !== 'function') cache.set(username, mergeCachedProfile(item.profile, cached, username));
    }
    if (!cache.size) return false;
    let changed = false;
    const update = profile => {
      if (!profile || !cache.has(profile.username)) return profile;
      const next = cache.get(profile.username);
      if (next.avatarUrl !== profile.avatarUrl || next.avatarWidth !== profile.avatarWidth ||
          next.avatarFallbackUrl !== profile.avatarFallbackUrl || next.avatarIdentity !== profile.avatarIdentity ||
          next.nickname !== profile.nickname) changed = true;
      return next;
    };
    for (const item of [...state.entrants, ...state.nextEntrants]) item.profile = update(item.profile);
    for (const item of state.eliminated) item.profile = update(item.profile);
    for (const round of state.rounds) {
      round.byes = round.byes.map(update);
      for (const match of round.matches) {
        match.left = update(match.left); match.right = update(match.right);
        match.winner = update(match.winner); match.loser = update(match.loser);
      }
    }
    if (state.champion) state.champion = update(state.champion);
    if (state.lastKO) {
      state.lastKO.winner = update(state.lastKO.winner);
      state.lastKO.loser = update(state.lastKO.loser);
      state.lastKO.champion = update(state.lastKO.champion);
    }
    if (changed && announce) notify();
    return changed;
  }

  function tick() {
    if (closed || pausedAt !== null || !state.currentMatch) return;
    const time = now();
    if (state.phase === 'ko') {
      if (time >= state.advanceAt) advanceMatch();
      return;
    }
    const match = state.currentMatch;
    let changed = false;
    if (state.phase === 'countdown' && time >= match.startsAt) {
      state.phase = 'fighting';
      changed = true;
    }
    if (time >= match.endsAt) {
      match.impact = null;
      const lead = match.points.left - match.points.right;
      const winner = lead ? (lead > 0 ? 'left' : 'right') : match.lastSupportSide;
      if (!winner) {
        finishMatch(match, null, null, 'inactive-draw', 'Destek gelmedi · İki taraf da elendi');
        return;
      }
      finishMatch(match, opposite(winner), winner, 'timeout', lead ? 'Puan üstünlüğü' : 'Son darbe');
      return;
    }
    const seconds = state.phase === 'countdown'
      ? Math.max(0, Math.ceil((match.startsAt - time) / 1000))
      : clockSeconds(match, time);
    if (seconds !== matchSecond || changed) {
      matchSecond = seconds;
      notify();
    }
  }

  const unsubscribe = subscribe(receive);
  return {
    snapshot: publicSnapshot,
    start() {
      if (startBracket()) return { ok: true };
      return { ok: false, reason: state.phase === 'lobby' ? 'En az 2 katılımcı gerekli.' : 'Turnuva zaten başladı.' };
    },
    configure(settings = {}) {
      const nextCapacity = settings.capacity ?? capacity;
      const nextAutoStart = settings.autoStart ?? autoStart;
      const nextAdvanceWinners = settings.advanceWinners ?? advanceWinners;
      const nextChatJoinOpen = settings.chatJoinOpen === undefined ? chatJoinOpen : settings.chatJoinOpen;
      const nextHolidayMode = settings.holidayMode === undefined
        ? (settings.loveMode === true || settings.askMode === true ? false : holidayMode) : settings.holidayMode;
      const nextLoveMode = settings.loveMode === undefined
        ? (settings.holidayMode === true || settings.askMode === true ? false : loveMode) : settings.loveMode;
      const nextAskMode = settings.askMode === undefined
        ? (settings.holidayMode === true || settings.loveMode === true ? false : askMode) : settings.askMode;
      const nextMatchSeconds = settings.matchSeconds ?? matchSeconds;
      if (typeof nextChatJoinOpen !== 'boolean')
        return { ok: false, reason: 'Sohbetten katılım ayarı açık veya kapalı olmalı.' };
      if (typeof nextHolidayMode !== 'boolean')
        return { ok: false, reason: 'Yılbaşı modu açık veya kapalı olmalı.' };
      if (typeof nextLoveMode !== 'boolean' || typeof nextAskMode !== 'boolean'
        || [nextHolidayMode, nextLoveMode, nextAskMode].filter(Boolean).length > 1)
        return { ok: false, reason: 'Yalnızca bir tema aynı anda açık olabilir.' };
      if (!isTournamentCapacity(nextCapacity) || typeof nextAutoStart !== 'boolean')
        return { ok: false, reason: 'Katılımcı sayısı 4–256 arasında tam sayı olmalı ve otomatik başlatma açık veya kapalı olmalı.' };
      if (!isTournamentMatchSeconds(nextMatchSeconds))
        return { ok: false, reason: 'Maç süresi 5–180 saniye arasında tam sayı olmalı.' };
      if (typeof nextAdvanceWinners !== 'boolean' || (nextAdvanceWinners !== advanceWinners && state.phase !== 'lobby'))
        return { ok: false, reason: 'Üst tur ayarı yalnız katılım ekranında değiştirilebilir.' };
      if (nextCapacity !== capacity && (state.phase !== 'lobby' || state.entrants.length > nextCapacity))
        return { ok: false, reason: 'Katılımcı sayısını boş yer varken, turnuva başlamadan değiştirin.' };
      capacity = nextCapacity; autoStart = nextAutoStart; advanceWinners = nextAdvanceWinners; matchSeconds = nextMatchSeconds;
      chatJoinOpen = nextChatJoinOpen;
      if (!holidayMode && nextHolidayMode) nextHolidayFinal = true;
      holidayMode = nextHolidayMode;
      loveMode = nextLoveMode;
      askMode = nextAskMode;
      if (!(autoStart && state.entrants.length === capacity && startBracket())) notify();
      return { ok: true };
    },
    pause() {
      if (closed || pausedAt !== null || !state.currentMatch) return { ok: false, reason: 'Etkin turnuva yok.' };
      tick();
      if (!state.currentMatch) return { ok: false, reason: 'Etkin turnuva yok.' };
      pausedAt = wallNow(); notify(); return { ok: true };
    },
    resume() {
      if (closed || pausedAt === null) return { ok: false, reason: 'Turnuva duraklatılmadı.' };
      pausedTotal += wallNow() - pausedAt; pausedAt = null;
      notify(); return { ok: true };
    },
    addManual: profile => add(profile, 'manual'),
    remove(username, queue = 'current') {
      const name = String(username || '').trim().replace(/^@/, '').toLowerCase();
      const next = queue === 'next';
      if (next === (state.phase === 'lobby')) return { ok: false, reason: 'Sıra değişti. Güncel katılım listesini kullanın.' };
      const roster = next ? state.nextEntrants : state.entrants;
      const index = roster.findIndex(item => item.profile.username === name);
      if (index < 0) return { ok: false, count: roster.length, reason: 'Bu profil sırada yok.' };
      const [removed] = roster.splice(index, 1);
      state.lastRemoval = { id: state.revision + 1, queue: next ? 'next' : 'current', profile: removed.profile };
      notify();
      return { ok: true, count: roster.length };
    },
    reset() {
      if (pausedAt !== null) { pausedTotal += wallNow() - pausedAt; pausedAt = null; }
      state.phase = 'lobby'; state.entrants = state.nextEntrants; state.nextEntrants = [];
      state.rounds = []; state.roundIndex = -1; state.matchIndex = -1;
      state.currentMatch = null; state.eliminated = []; state.champion = null;
      state.lastKO = null; state.lastRemoval = null; state.advanceAt = 0; voters.clear(); notify();
    },
    refreshProfiles,
    tick,
    close() { if (closed) return; closed = true; unsubscribe?.(); }
  };
}
