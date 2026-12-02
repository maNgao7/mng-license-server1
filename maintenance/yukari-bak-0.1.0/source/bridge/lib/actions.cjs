'use strict';
const { createHash } = require('node:crypto');
const { createGiftNormalizer } = require('../runtime/gift-normalizer.cjs');
const { readProfile } = require('../runtime/pk-profiles.cjs');
const { normalizeLiveLikes } = require('../runtime/like-normalizer.cjs');
const ACTIONS = new Set(['add_balloons', 'pop_balloons', 'upgrade_weapon', 'downgrade_weapon', 'summon_helper', 'pop_all', 'restart_round', 'grant_win']);
const SPECIAL_ACTIONS = new Set(['pop_all', 'restart_round', 'grant_win']);
const LIMITS = Object.freeze({ rules: 128, ruleAmount: 1000, actionAmount: 1000000, receipts: 50000 });
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const historical = value => ['initial', 'isInitial', 'replay', 'isReplay', 'historical', 'isHistorical', 'isTest', 'test', 'synthetic']
  .some(key => [true, 1, '1', 'true'].includes(value?.[key]));
function giftId(value) {
  if (typeof value !== 'string' && !Number.isSafeInteger(value)) throw new Error('giftId must be a positive integer ID.');
  const id = String(value);
  if (!/^[0-9]{1,20}$/.test(id) || BigInt(id) === 0n) throw new Error('giftId must be a positive integer ID.');
  return BigInt(id).toString();
}
function validateRules(value) {
  if (!Array.isArray(value) || value.length > LIMITS.rules) throw new Error(`rules must be an array of at most ${LIMITS.rules} bindings.`);
  const rules = new Map();
  for (const rule of value) {
    if (!rule || typeof rule !== 'object' || Array.isArray(rule)) throw new Error('Each rule must be an object.');
    const id = giftId(rule.giftId);
    if (rules.has(id)) throw new Error('Duplicate giftId binding.');
    if (!ACTIONS.has(rule.action)) throw new Error('Unknown gift action.');
    const maximum = SPECIAL_ACTIONS.has(rule.action) ? 1 : rule.action === 'summon_helper' ? 3 : rule.action.endsWith('_weapon') ? LIMITS.ruleAmount : LIMITS.actionAmount;
    if (!Number.isSafeInteger(rule.amount) || rule.amount < 1 || rule.amount > maximum)
      throw new Error(`amount must be an integer from 1 to ${maximum}.`);
    rules.set(id, { giftId: id, action: rule.action, amount: rule.amount });
  }
  return rules;
}
const interactionDefaults = () => ({
  like: { enabled: false, threshold: 100, action: 'pop_balloons', amount: 1 },
  follow: { enabled: false, action: 'add_balloons', amount: 10 }
});
function validateInteractions(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)
      || Object.keys(value).some(key => !['like', 'follow'].includes(key)))
    throw new Error('interactions must be an object containing like and/or follow bindings.');
  const next = interactionDefaults();
  for (const type of ['like', 'follow']) {
    if (!Object.hasOwn(value, type)) continue;
    const rule = value[type];
    if (!rule || typeof rule !== 'object' || Array.isArray(rule) || typeof rule.enabled !== 'boolean')
      throw new Error(`${type}.enabled must be a boolean.`);
    if (!ACTIONS.has(rule.action)) throw new Error(`Unknown ${type} action.`);
    const maximum = SPECIAL_ACTIONS.has(rule.action) ? 1 : rule.action === 'summon_helper' ? 3 : rule.action.endsWith('_weapon') ? 9 : LIMITS.ruleAmount;
    if (!Number.isSafeInteger(rule.amount) || rule.amount < 1 || rule.amount > maximum)
      throw new Error(`${type}.amount must be an integer from 1 to ${maximum}.`);
    if (type === 'like' && (!Number.isSafeInteger(rule.threshold) || rule.threshold < 1 || rule.threshold > 100000))
      throw new Error('like.threshold must be an integer from 1 to 100000.');
    next[type] = { enabled: rule.enabled, action: rule.action, amount: rule.amount,
      ...(type === 'like' ? { threshold: rule.threshold } : {}) };
  }
  return next;
}
const clean = value => typeof value === 'string' ? value.trim().replace(/^@/, '').toLowerCase() : '';
const identifier = value => typeof value === 'string' || typeof value === 'bigint' || Number.isSafeInteger(value)
  ? String(value).trim() : '';
const validIdentifier = value => value && value !== '0' && value.length <= 256;
const realRoom = value => /^[1-9]\d{0,31}$/.test(identifier(value)) ? identifier(value) : '';
const interactionHistory = value => historical(value) || ['history', 'isHistory']
  .some(key => [true, 1, '1', 'true'].includes(value?.[key]));
function interactionSender(payload) {
  const user = payload.user || payload.userInfo || payload;
  const expectedId = payload.userIdStr ?? payload.userId ?? payload.viewerId;
  const profile = readProfile(user, expectedId);
  // An explicitly conflicting identity must never fall back to another user.
  if (!profile && [expectedId, user.id, user.userId, user.id_str, user.userIdStr, user.user_id, user.user_id_str]
    .some(value => value !== undefined && value !== null && value !== '' && value !== '0' && value !== 0)) return null;
  const username = clean(profile?.username || user.uniqueId || user.unique_id || user.displayId || user.display_id
    || user.username || payload.uniqueId || payload.username);
  if (!/^[a-z0-9_.]{1,64}$/.test(username)) return null;
  const avatar = profile?.avatar || payload.profilePictureUrl || payload.bestPortraitUrl || payload.avatarUrl;
  return { username, nickname: String(profile?.nickname || user.nickname || payload.nickname || username).slice(0, 128),
    userId: profile?.id || '', avatarUrl: typeof avatar === 'string' && /^https:\/\//i.test(avatar) ? avatar.slice(0, 2048) : '' };
}
function createActions({ maxReceipts = LIMITS.receipts } = {}) {
  // readProfile already chooses the best SDK avatar (large before medium/thumb).
  // No downloader, renderer, credentials or separate portrait session is needed.
  const normalize = createGiftNormalizer({ readProfile, portraitCandidates: () => [] });
  const receipts = new Map();
  const likeRemainders = new Map();
  const likeAliases = new Map();
  let liveRoom = '', suspendedLikeRule;
  let rules = new Map();
  let interactions = interactionDefaults();
  function applyInteractions(next) {
    const previous = suspendedLikeRule || interactions.like;
    if (['enabled', 'threshold', 'action', 'amount'].some(key => next.like[key] !== previous[key])) likeRemainders.clear();
    suspendedLikeRule = undefined;
    interactions = next;
  }
  function confirmRoom({ username, roomId, room_id } = {}) {
    const channel = clean(username), room = realRoom(roomId ?? room_id);
    if (!channel || !room) return;
    const scope = hash([channel, room]);
    if (scope !== liveRoom) {
      likeRemainders.clear(); likeAliases.clear(); liveRoom = scope;
    }
  }
  function likeProgress(sender, scope) {
    const nameKey = hash([...scope, 'sender', ['name', sender.username]]);
    const alias = likeAliases.get(nameKey);
    if (!sender.userId) {
      if (alias === null) return null; // A reused handle cannot select between conflicting real IDs.
      const key = alias || nameKey;
      return { key, remainder: likeRemainders.get(key) || 0 };
    }
    const key = hash([...scope, 'sender', ['id', sender.userId]]);
    // Only readProfile-verified IDs can claim a compatible, previously anonymous
    // handle. A second real ID keeps its own bucket and makes sparse packets ambiguous.
    const migrate = alias === undefined ? nameKey : undefined;
    return { key, nameKey, alias: alias === undefined || alias === key ? key : null, migrate,
      remainder: (likeRemainders.get(key) || 0) + (migrate ? likeRemainders.get(migrate) || 0 : 0) };
  }
  return {
    configure(value, interactionValue) {
      const next = validateRules(value);
      const nextInteractions = interactionValue === undefined ? interactions : validateInteractions(interactionValue);
      rules = next; applyInteractions(nextInteractions); return next.size;
    },
    configureInteractions(value) {
      applyInteractions(validateInteractions(value));
      return Number(interactions.like.enabled) + Number(interactions.follow.enabled);
    },
    clearRules({ preserveProgress = false } = {}) {
      rules = new Map();
      if (preserveProgress) {
        suspendedLikeRule ||= { ...interactions.like };
        interactions = interactionDefaults();
      } else {
        suspendedLikeRule = undefined;
        likeRemainders.clear(); likeAliases.clear(); liveRoom = '';
        interactions = interactionDefaults();
      }
    },
    confirmRoom,
    get interactionCount() { return Number(interactions.like.enabled) + Number(interactions.follow.enabled); },
    get receiptCount() { return receipts.size; },
    ingestInteraction(type, payload, { username, roomId, meta } = {}) {
      if (!['like', 'follow'].includes(type) || !clean(username) || !realRoom(roomId)
          || !payload || typeof payload !== 'object' || Array.isArray(payload)
          || interactionHistory(payload) || interactionHistory(meta) || meta?.source && meta.source !== 'live'
          || interactionHistory(payload.user) || interactionHistory(payload.userInfo)) return null;
      const channel = clean(username), room = realRoom(roomId);
      if (meta?.channel && clean(meta.channel) !== channel || payload.broadcastChannel && clean(payload.broadcastChannel) !== channel) return null;
      for (const value of [payload.roomId, payload.room_id, payload.common?.roomId, payload.common?.room_id]) {
        if (value !== undefined && value !== null && identifier(value) !== '' && realRoom(value) !== room) return null;
      }
      const sender = interactionSender(payload);
      if (!sender) return null;
      let eventId = [payload.eventId, payload.msgId, payload.msg_id, payload.common?.msgId, payload.common?.msg_id,
        payload.logId, payload.common?.logId].map(identifier).find(validIdentifier);
      let delta = 1;
      if (type === 'like') {
        if (payload.isDelta === false) return null;
        // Only packet counts earn actions. Never infer sender totals from a
        // room-wide totalLikeCount, nor wait for a gift-style series final.
        delta = Number(payload.likeCount ?? payload.like_count ?? payload.count);
        if (!Number.isSafeInteger(delta) || delta < 1) return null;
        if (delta > LIMITS.actionAmount) throw new Error('Like count exceeds bridge capacity.');
        const normalized = normalizeLiveLikes({ ...payload, username: sender.username }, room);
        if (!normalized) return null;
        eventId ||= normalized.eventId;
        delta = normalized.likeCount;
      }
      if (!eventId) return null;
      confirmRoom({ username: channel, roomId: room });
      const scope = [channel, room, 'interaction', type];
      const key = hash([...scope, 'event', eventId]);
      if (receipts.has(key)) return null;
      const senderKey = hash([...scope, 'sender', sender.userId ? ['id', sender.userId] : ['name', sender.username]]);
      // Keep both aliases: a later richer packet must not turn a username-only
      // follow into a new reward; a real ID also survives a renamed username.
      const followKeys = type === 'follow' ? [...new Set([senderKey, hash([...scope, 'sender', ['name', sender.username]])])] : [];
      const followed = followKeys.some(value => receipts.has(value));
      const needed = 1 + followKeys.filter(value => !receipts.has(value)).length;
      if (receipts.size + needed > maxReceipts) throw new Error('Event receipt capacity reached. Restart the preview for a new session.');
      const rule = interactions[type];
      const progress = type === 'like' ? likeProgress(sender, scope) : null;
      if (type === 'like' && !progress) return null;
      const total = type === 'like' && rule.enabled ? progress.remainder + delta : 0;
      const count = type === 'like' ? Math.floor(total / rule.threshold) : followed ? 0 : 1;
      const requested = rule.enabled ? count * rule.amount : 0;
      const amount = SPECIAL_ACTIONS.has(rule.action) ? (requested > 0 ? 1 : 0) : rule.action === 'summon_helper' ? Math.min(3, requested) : requested;
      if (!Number.isSafeInteger(amount) || amount > LIMITS.actionAmount) throw new Error('Action amount exceeds bridge capacity.');
      receipts.set(key, 1); // Disabled/unassigned interactions are consumed too.
      if (type === 'follow') { for (const value of followKeys) receipts.set(value, 1); }
      else {
        if (progress.nameKey) likeAliases.set(progress.nameKey, progress.alias);
        if (progress.migrate) likeRemainders.delete(progress.migrate);
        if (rule.enabled) likeRemainders.set(progress.key, total % rule.threshold);
        else if (progress.migrate && progress.remainder) likeRemainders.set(progress.key, progress.remainder);
      }
      if (!rule.enabled || !amount) return null;
      return { type: 'action', id: hash([key, 'action']), action: rule.action, amount, sender,
        presentation: { source: type, triggerCount: type === 'like' ? count * rule.threshold : 1 } };
    },
    ingest(payload, { username, roomId, isDelta = false, meta } = {}) {
      if (!username || !roomId || historical(payload) || historical(meta)) return null;
      if (meta?.source && meta.source !== 'live') return null;
      const event = normalize(payload, { roomId, isDelta });
      if (!event || event.isTest) return null;
      let id;
      try { id = giftId(event.giftId); } catch { return null; }
      const scope = [username.toLowerCase(), String(roomId), event.uniqueId, id];
      const key = event.streakId ? hash([...scope, 'combo', event.streakId])
        : hash([username.toLowerCase(), String(roomId), 'event', event.eventId]);
      const previous = receipts.get(key) || 0;
      const total = event.repeatCount;
      const count = event.streakId ? total - previous : previous ? 0 : total;
      if (count <= 0) return null;
      if (total > LIMITS.actionAmount) throw new Error('Gift count exceeds bridge capacity.');
      // Never evict receipts: evicting would make old reconnect packets new again.
      if (!receipts.has(key) && receipts.size >= maxReceipts) throw new Error('Event receipt capacity reached. Restart the preview for a new session.');
      const rule = rules.get(id);
      // Keep native repeat deltas and receipt metadata; special actions deliver once per increment.
      const requested = count * (rule?.amount || 1);
      const amount = SPECIAL_ACTIONS.has(rule?.action) ? 1 : rule?.action === 'summon_helper' ? Math.min(3, requested)
        : ['add_balloons', 'pop_balloons'].includes(rule?.action) ? Math.min(LIMITS.actionAmount, requested) : requested;
      if (!Number.isSafeInteger(amount) || amount > LIMITS.actionAmount) throw new Error('Action amount exceeds bridge capacity.');
      receipts.set(key, total); // Unassigned gifts are consumed, never retroactively replayed.
      if (!rule) return null;
      return { type: 'action', id: hash([key, total]), action: rule.action, amount,
        presentation: { source: 'gift', giftId: id, giftName: event.giftName.slice(0, 128), giftCount: count },
        sender: { username: event.uniqueId, nickname: event.nickname.slice(0, 128),
          userId: event.userId, avatarUrl: /^https:\/\//i.test(event.profilePictureUrl) ? event.profilePictureUrl.slice(0, 2048) : '' } };
    }
  };
}
module.exports = { createActions, validateRules, validateInteractions, LIMITS, historical };
