'use strict';
const { createHash } = require('node:crypto');
const { createGiftNormalizer } = require('../runtime/gift-normalizer.cjs');
const { readProfile } = require('../runtime/pk-profiles.cjs');
const { normalizeLiveLikes } = require('../runtime/like-normalizer.cjs');
const { createSenderProfiles } = require('./sender-profiles.cjs');
const { viewerJoinDefaults, validateViewerJoin, viewerJoinChat } = require('./viewer-join.cjs');
const ACTIONS = new Set(['plant', 'collect', 'upgrade_tool', 'downgrade_tool', 'helper_timed', 'big_helper_timed', 'giant_helper_timed', 'creature', 'plant_creature', 'prison', 'prison_release', 'fart_small', 'fart_big']);
const SPECIAL_ACTIONS = new Set(['creature']);
const SECONDS_ACTIONS = new Set(['helper_timed', 'big_helper_timed', 'giant_helper_timed', 'prison', 'prison_release']);
const COUNT_ACTIONS = new Set(['fart_small', 'fart_big']);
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
    const maximum = SPECIAL_ACTIONS.has(rule.action) ? 1 : SECONDS_ACTIONS.has(rule.action) ? 3600 : (rule.action.endsWith('_tool') || COUNT_ACTIONS.has(rule.action)) ? LIMITS.ruleAmount : LIMITS.actionAmount;
    if (!Number.isSafeInteger(rule.amount) || rule.amount < 1 || rule.amount > maximum)
      throw new Error(`amount must be an integer from 1 to ${maximum}.`);
    rules.set(id, { giftId: id, action: rule.action, amount: rule.amount });
  }
  return rules;
}
const interactionDefaults = () => ({
  like: { enabled: false, threshold: 100, action: 'collect', amount: 1 },
  follow: { enabled: false, action: 'plant', amount: 10 }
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
    const maximum = SPECIAL_ACTIONS.has(rule.action) ? 1 : SECONDS_ACTIONS.has(rule.action) ? 3600 : rule.action.endsWith('_tool') ? 11 : LIMITS.ruleAmount;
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
const MANGA_SENDER = 'mangao7tv';
const MANGA_HELPERS = 2;
const DEFAULT_HELPER_SECONDS = 30;
const packetRooms = payload => [payload.common?.roomId, payload.common?.room_id, payload.roomId, payload.room_id]
  .filter(value => value != null && value !== '');
const hasMismatchedRoom = (values, room) => values
  .some(value => value != null && value !== '' && realRoom(value) !== room);

function mangaChat(payload, { username, roomId, since, meta } = {}) {
  const channel = clean(username), room = realRoom(roomId);
  if (!channel || !room || !payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  // Fetih's producer command also strips surrounding whitespace before matching.
  const comment = payload.content ?? payload.comment ?? payload.message;
  if (typeof comment !== 'string' || comment.trim().toLowerCase() !== 'manga') return null;
  if ([payload, payload.common, payload.user, meta].some(interactionHistory)
      || [payload.source, meta?.source].some(source => source != null && source !== 'live')) return null;
  if ([meta?.channel, payload.broadcastChannel, payload.broadcasterUsername]
    .some(name => name && clean(name) !== channel)) return null;
  const rooms = packetRooms(payload);
  if (!rooms.length || hasMismatchedRoom([...rooms, meta?.roomId, meta?.room_id], room)) return null;

  // The shared SDK relay drops the outer protobuf history flag. Use the packet's
  // own creation time as a second guard against chat sent before this attach.
  const createdAt = identifier(payload.common?.createTime ?? payload.common?.create_time ?? payload.createTime ?? payload.create_time);
  if (!Number.isSafeInteger(since) || since <= 0 || !/^\d{10}(?:\d{3})?$/.test(createdAt)
      || Number(createdAt) < (createdAt.length === 10 ? Math.floor(since / 1000) : since)) return null;

  // Webcast v3 names this field displayId. The SDK's flat chat uses uniqueId.
  // Never authorize against a nickname or a publisher-normalized username.
  const user = payload.user === undefined ? payload : payload.user;
  const handles = [user?.uniqueId, user?.unique_id, ...(user !== payload ? [user?.displayId, user?.display_id] : [])]
    .filter(value => value !== undefined && value !== null && value !== '');
  if (!handles.length || handles.some(value => clean(value) !== MANGA_SENDER)) return null;
  const profile = user === payload ? readProfile({ ...user, id: undefined, id_str: undefined }) : readProfile(user);
  if (!profile) return null;
  if (user !== payload && [payload.userIdStr, payload.userId, payload.user_id_str, payload.user_id]
    .some(id => !readProfile(user, id))) return null;
  const eventId = [payload.common?.msgId, payload.common?.msg_id, payload.msgId, payload.msg_id, payload.eventId]
    .map(identifier).find(validIdentifier);
  if (!eventId) return null;
  return { eventId, room, sender: { username: MANGA_SENDER, userId: profile.id,
    nickname: profile.nickname || MANGA_SENDER, avatarUrl: profile.avatar } };
}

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
function createActions({ maxReceipts = LIMITS.receipts, onPortrait = () => {}, isViewerActive = () => false } = {}) {
  const normalize = createGiftNormalizer({ readProfile, portraitCandidates: () => [] });
  const profiles = createSenderProfiles(onPortrait);
  const receipts = new Map();
  const likeRemainders = new Map();
  const likeAliases = new Map();
  let liveRoom = '', suspendedLikeRule, revision = 0;
  let rules = new Map();
  let interactions = interactionDefaults();
  let viewerJoin = viewerJoinDefaults();
  function applyInteractions(next) {
    const previous = suspendedLikeRule || interactions.like;
    if (['enabled', 'threshold', 'action', 'amount'].some(key => next.like[key] !== previous[key])) { likeRemainders.clear(); revision++; }
    suspendedLikeRule = undefined;
    interactions = next;
  }
  function confirmRoom({ username, roomId, room_id } = {}) {
    const channel = clean(username), room = realRoom(roomId ?? room_id);
    if (!channel || !room) return;
    const scope = hash([channel, room]);
    if (scope !== liveRoom) {
      likeRemainders.clear(); likeAliases.clear(); profiles.clear(); liveRoom = scope; revision++;
    }
  }
  function observeSender(payload, { username, roomId, profileRoomId, meta, since } = {}, type) {
    const channel = clean(username), room = realRoom(profileRoomId ?? roomId);
    if (!channel || !room || !payload || typeof payload !== 'object' || Array.isArray(payload)) return undefined;
    if ([payload, payload.common, payload.user, payload.userInfo, meta].some(interactionHistory)
        || [payload.source, meta?.source].some(source => source != null && source !== 'live')
        || [meta?.channel, payload.broadcastChannel, payload.broadcasterUsername].some(name => name && clean(name) !== channel)
        || hasMismatchedRoom([...packetRooms(payload), meta?.roomId, meta?.room_id], room)) return null;
    if (type === 'chat' && since) {
      const time = identifier(payload.common?.createTime ?? payload.common?.create_time ?? payload.createTime ?? payload.create_time);
      if (/^\d{10}(?:\d{3})?$/.test(time) && Number(time) < (time.length === 10 ? Math.floor(since / 1000) : since)) return null;
    }
    confirmRoom({ username: channel, roomId: room });
    return profiles.resolve(payload, room);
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
    get revision() { return revision; },
    snapshot() {
      return { schema: 1, receipts: [...receipts], remainders: [...likeRemainders], aliases: [...likeAliases],
        room: liveRoom, likeRule: hash(interactions.like) };
    },
    restore(saved) {
      const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
      function entries(rows, valid) {
        if (!Array.isArray(rows) || rows.length > maxReceipts) throw new Error('Geçersiz olay kaydı.');
        const map = new Map();
        for (const row of rows) {
          if (!Array.isArray(row) || row.length !== 2 || !digest(row[0]) || !valid(row[1]) || map.has(row[0]))
            throw new Error('Geçersiz olay kaydı.');
          map.set(row[0], row[1]);
        }
        return map;
      }
      if (!saved || saved.schema !== 1 || saved.room !== '' && !digest(saved.room) || !digest(saved.likeRule))
        throw new Error('Olay kaydı sürümü veya yayın kapsamı geçersiz.');
      const nextReceipts = entries(saved.receipts, n => Number.isSafeInteger(n) && n >= 1 && n <= LIMITS.actionAmount);
      const nextRemainders = entries(saved.remainders, n => Number.isSafeInteger(n) && n >= 0 && n < 100000);
      const nextAliases = entries(saved.aliases, n => n === null || digest(n));
      receipts.clear(); for (const [key, value] of nextReceipts) receipts.set(key, value);
      likeRemainders.clear(); likeAliases.clear();
      if (saved.likeRule === hash(interactions.like)) {
        for (const [key, value] of nextRemainders) likeRemainders.set(key, value);
        for (const [key, value] of nextAliases) likeAliases.set(key, value);
      }
      liveRoom = saved.room; revision++;
    },
    configure(value, interactionValue, viewerJoinValue) {
      const next = validateRules(value);
      const nextInteractions = interactionValue === undefined ? interactions : validateInteractions(interactionValue);
      const nextViewerJoin = viewerJoinValue === undefined ? viewerJoin : validateViewerJoin(viewerJoinValue);
      rules = next; viewerJoin = nextViewerJoin; applyInteractions(nextInteractions); return next.size;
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
        likeRemainders.clear(); likeAliases.clear(); profiles.clear(); liveRoom = '';
        interactions = interactionDefaults();
      }
    },
    confirmRoom,
    portraitSources: profiles.sources,
    get interactionCount() { return Number(interactions.like.enabled) + Number(interactions.follow.enabled); },
    get receiptCount() { return receipts.size; },
    prepareChat(payload, context) {
      const sender = observeSender(payload, context, 'chat');
      const join = viewerJoinChat(payload, context);
      if (join && sender?.username === join.username) {
        const keys = join.eventIds.map(id => hash(['chat', join.room, id]));
        if (keys.every(key => receipts.has(key))) return null;
        // Lease eligibility belongs to receipt time, never delayed queue/send time.
        const joinIssuedAtMs = Date.now();
        // Even disabled/active messages consume all aliases. Replaying one after
        // expiry, restart or enabling the setting can never become a new join.
        return () => {
          const duplicate = keys.some(key => receipts.has(key));
          const unseen = keys.filter(key => !receipts.has(key));
          if (receipts.size + unseen.length > maxReceipts) throw new Error('Event receipt capacity reached. Restart the preview for a new session.');
          if (unseen.length) { for (const key of unseen) receipts.set(key, 1); revision++; }
          if (duplicate || !viewerJoin.enabled || isViewerActive(join.username)) return null;
          return { type: 'action', id: hash([keys[0], 'action']), action: 'viewer_join', amount: viewerJoin.seconds,
            joinIssuedAtMs, sender, presentation: { source: 'chat', actionCount: 1 } };
        };
      }
      const chat = mangaChat(payload, context);
      if (!chat) return null;
      const key = hash(['chat', chat.room, chat.eventId]);
      if (receipts.has(key)) return null;
      // The outgoing queue reserves space before this callback consumes a receipt.
      return () => {
        if (receipts.has(key)) return null;
        if (receipts.size >= maxReceipts) throw new Error('Event receipt capacity reached. Restart the preview for a new session.');
        receipts.set(key, 1); revision++;
        return { type: 'action', id: hash([key, 'action']), action: 'giant_helper_timed',
          amount: MANGA_HELPERS * DEFAULT_HELPER_SECONDS, sender: sender?.userId === chat.sender.userId ? sender : chat.sender,
          presentation: { source: 'chat', actionCount: MANGA_HELPERS } };
      };
    },
    ingestInteraction(type, payload, context = {}) {
      const { username, roomId, meta } = context;
      if (!['like', 'follow'].includes(type) || !clean(username) || !realRoom(roomId)
          || !payload || typeof payload !== 'object' || Array.isArray(payload)
          || interactionHistory(payload) || interactionHistory(meta) || meta?.source && meta.source !== 'live'
          || interactionHistory(payload.user) || interactionHistory(payload.userInfo)) return null;
      const channel = clean(username), room = realRoom(roomId);
      if (meta?.channel && clean(meta.channel) !== channel || payload.broadcastChannel && clean(payload.broadcastChannel) !== channel) return null;
      for (const value of [payload.roomId, payload.room_id, payload.common?.roomId, payload.common?.room_id]) {
        if (value !== undefined && value !== null && identifier(value) !== '' && realRoom(value) !== room) return null;
      }
      const observed = observeSender(payload, context, type);
      const sender = observed === undefined ? interactionSender(payload) : observed;
      if (!sender) return null;
      const messageIds = [...new Set([payload.common?.msgId, payload.common?.msg_id,
        payload.msgId, payload.msg_id, payload.eventId].map(identifier).filter(validIdentifier))];
      let eventId = messageIds[0] || [payload.logId, payload.common?.logId].map(identifier).find(validIdentifier);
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
      const eventKeys = [...new Set([eventId, ...messageIds].map(id => hash([...scope, 'event', id])))];
      if (eventKeys.some(value => receipts.has(value))) {
        const unseen = eventKeys.filter(value => !receipts.has(value));
        if (receipts.size + unseen.length > maxReceipts) throw new Error('Event receipt capacity reached. Restart the preview for a new session.');
        // M/A -> M/B -> B is still the same packet. Learn B even when the
        // middle delivery is ignored, and persist that alias-only change.
        if (unseen.length) { for (const value of unseen) receipts.set(value, 1); revision++; }
        return null;
      }
      const senderKey = hash([...scope, 'sender', sender.userId ? ['id', sender.userId] : ['name', sender.username]]);
      // Keep both aliases: a later richer packet must not turn a username-only
      // follow into a new reward; a real ID also survives a renamed username.
      const followKeys = type === 'follow' ? [...new Set([senderKey, hash([...scope, 'sender', ['name', sender.username]])])] : [];
      const followed = followKeys.some(value => receipts.has(value));
      const needed = eventKeys.length + followKeys.filter(value => !receipts.has(value)).length;
      if (receipts.size + needed > maxReceipts) throw new Error('Event receipt capacity reached. Restart the preview for a new session.');
      const rule = interactions[type];
      const progress = type === 'like' ? likeProgress(sender, scope) : null;
      if (type === 'like' && !progress) return null;
      const total = type === 'like' && rule.enabled ? progress.remainder + delta : 0;
      const count = type === 'like' ? Math.floor(total / rule.threshold) : followed ? 0 : 1;
      const requested = rule.enabled ? count * rule.amount : 0;
      const amount = SPECIAL_ACTIONS.has(rule.action) ? (requested > 0 ? 1 : 0) : requested;
      if (!Number.isSafeInteger(amount) || amount > LIMITS.actionAmount) throw new Error('Action amount exceeds bridge capacity.');
      revision++;
      for (const eventKey of eventKeys) receipts.set(eventKey, 1); // Consume every packet identity once.
      if (type === 'follow') { for (const value of followKeys) receipts.set(value, 1); }
      else {
        if (progress.nameKey) likeAliases.set(progress.nameKey, progress.alias);
        if (progress.migrate) likeRemainders.delete(progress.migrate);
        if (rule.enabled) likeRemainders.set(progress.key, total % rule.threshold);
        else if (progress.migrate && progress.remainder) likeRemainders.set(progress.key, progress.remainder);
      }
      if (!rule.enabled || !amount) return null;
      return { type: 'action', id: hash([key, 'action']), action: rule.action, amount, sender,
        presentation: { source: type, actionCount: count, triggerCount: type === 'like' ? count * rule.threshold : 1 } };
    },
    ingest(payload, context = {}) {
      const { username, roomId, isDelta = false, meta } = context;
      if (!username || !roomId || historical(payload) || historical(meta)) return null;
      if (meta?.source && meta.source !== 'live') return null;
      const sender = observeSender(payload, context, 'gift');
      if (sender === null) return null;
      const event = normalize(sender?.username ? { ...payload, username: sender.username } : payload, { roomId, isDelta });
      if (!event || event.isTest) return null;
      let id;
      try { id = giftId(event.giftId); } catch { return null; }
      const scope = [username.toLowerCase(), String(roomId), event.uniqueId, id];
      const key = event.streakId ? hash([...scope, 'combo', event.streakId])
        : hash([username.toLowerCase(), String(roomId), 'event', event.eventId]);
      const eventKeys = event.streakId ? [key] : [...new Set((event.eventAliases || [event.eventId])
        .map(alias => hash([username.toLowerCase(), String(roomId), 'event', alias])))];
      const previous = Math.max(0, ...eventKeys.map(value => receipts.get(value) || 0));
      const total = event.repeatCount;
      const count = event.streakId ? total - previous : previous ? 0 : total;
      const unseen = eventKeys.filter(value => !receipts.has(value));
      if (receipts.size + unseen.length > maxReceipts) throw new Error('Event receipt capacity reached. Restart the preview for a new session.');
      if (count <= 0) {
        if (unseen.length) { for (const value of unseen) receipts.set(value, previous); revision++; }
        return null;
      }
      if (total > LIMITS.actionAmount) throw new Error('Gift count exceeds bridge capacity.');
      // Never evict receipts: evicting would make old reconnect packets new again.
      const rule = rules.get(id);
      // Keep native repeat deltas and receipt metadata; special actions deliver once per increment.
      const requested = count * (rule?.amount || 1);
      const amount = SPECIAL_ACTIONS.has(rule?.action) ? 1 :  ['plant', 'collect', 'plant_creature'].includes(rule?.action) ? Math.min(LIMITS.actionAmount, requested) : requested;
      if (!Number.isSafeInteger(amount) || amount > LIMITS.actionAmount) throw new Error('Action amount exceeds bridge capacity.');
      for (const eventKey of eventKeys) receipts.set(eventKey, total);
      revision++; // Unassigned gifts are consumed, never retroactively replayed.
      if (!rule) return null;
      return { type: 'action', id: hash([key, total]), action: rule.action, amount,
        presentation: { source: 'gift', actionCount: count, giftId: id, giftName: event.giftName.slice(0, 128), giftCount: count },
        sender: sender || { username: event.uniqueId, nickname: event.nickname.slice(0, 128),
          userId: event.userId, avatarUrl: /^https:\/\//i.test(event.profilePictureUrl) ? event.profilePictureUrl.slice(0, 2048) : '' } };
    }
  };
}
module.exports = { createActions, validateRules, validateInteractions, LIMITS, historical };
