'use strict';
const { handle } = require('./sender-profiles.cjs');

const viewerJoinDefaults = () => ({ enabled: true, seconds: 60 });
function validateViewerJoin(value) {
  // Only an absent setting receives the product default; false/zero/null are
  // never turned into an enabled sixty-second setting by truthy fallbacks.
  if (value === undefined) return viewerJoinDefaults();
  if (!value || typeof value !== 'object' || Array.isArray(value)
      || typeof value.enabled !== 'boolean' || !Number.isSafeInteger(value.seconds)
      || value.seconds < 1 || value.seconds > 3600)
    throw new Error('viewerJoin requires enabled and an integer duration from 1 to 3600 seconds.');
  return { enabled: value.enabled, seconds: value.seconds };
}
const identifier = value => typeof value === 'string' || typeof value === 'bigint' || Number.isSafeInteger(value)
  ? String(value).trim() : '';
const roomId = value => /^[1-9]\d{0,31}$/.test(identifier(value)) ? identifier(value) : '';
const history = value => ['initial', 'isInitial', 'replay', 'isReplay', 'historical', 'isHistorical',
  'isTest', 'test', 'synthetic', 'history', 'isHistory'].some(key => [true, 1, '1', 'true'].includes(value?.[key]));

function viewerJoinChat(payload, { username, roomId: currentRoom, since, meta } = {}) {
  const channel = handle(username), room = roomId(currentRoom);
  if (!channel || !room || !payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const text = payload.content ?? payload.comment ?? payload.message;
  // Turkish I has four common spellings in chat; normalize only those letters.
  if (typeof text !== 'string' || text.trim().normalize('NFD').replace(/[iI]\u0307/g, 'i')
    .replace(/[iıİI]/g, 'i').normalize('NFC').toLowerCase() !== 'katil') return null;
  if ([payload, payload.common, payload.user, payload.userInfo, meta].some(history)
      || [payload.source, meta?.source].some(source => source != null && source !== 'live')
      || [meta?.channel, payload.broadcastChannel, payload.broadcasterUsername].some(name => name && handle(name) !== channel)) return null;
  const rooms = [payload.common?.roomId, payload.common?.room_id, payload.roomId, payload.room_id]
    .filter(value => value != null && value !== '');
  if (!rooms.length || [...rooms, meta?.roomId, meta?.room_id]
    .some(value => value != null && value !== '' && roomId(value) !== room)) return null;
  const created = identifier(payload.common?.createTime ?? payload.common?.create_time ?? payload.createTime ?? payload.create_time);
  if (!Number.isSafeInteger(since) || since <= 0 || !/^\d{10}(?:\d{3})?$/.test(created)
      || Number(created) < (created.length === 10 ? Math.floor(since / 1000) : since)) return null;
  const user = payload.user ?? payload.userInfo ?? payload;
  // SDK handle claims, never nickname or a publisher's display-name summary.
  const handles = [user?.uniqueId, user?.unique_id, user?.displayId, user?.display_id]
    .filter(value => value != null && value !== '').map(handle);
  if (!handles.length || !handles[0] || handles.some(name => name !== handles[0])) return null;
  const eventIds = [...new Set([payload.common?.msgId, payload.common?.msg_id, payload.msgId, payload.msg_id, payload.eventId]
    .map(identifier).filter(id => id && id !== '0' && id.length <= 256))];
  return eventIds.length ? { room, username: handles[0], eventIds } : null;
}

function viewerIsActive(state, username) {
  const rows = state?.helperState ?? state?.viewerRabbits;
  return Array.isArray(rows) && rows.some(row => row && handle(row.username) === handle(username)
    && Number.isFinite(row.seconds ?? row.remaining) && (row.seconds ?? row.remaining) > 0);
}

// The schema-1 outbox validates gift-action names. Store a duration-shaped
// chat envelope there; the private discriminator restores
// viewer_join at the inbox boundary. It never enters the selectable gift list.
function queueChatAction(action) {
  return action?.action === 'viewer_join'
    ? { ...action, action: 'helper_timed', chatCommand: 'viewer_join' } : action;
}
function nativeChatAction(action) {
  const envelope = Object.hasOwn(action, 'chatCommand');
  if (!envelope && action.action !== 'viewer_join') return action.action;
  if ((envelope ? action.chatCommand !== 'viewer_join' || action.action !== 'helper_timed' : action.action !== 'viewer_join')
      || action.presentation?.source !== 'chat' || action.presentation?.actionCount !== 1
      || !Number.isSafeInteger(action.joinIssuedAtMs) || action.joinIssuedAtMs <= 0
      || !handle(action.sender?.username) || action.amount !== 60
      || action.level !== undefined && action.level !== 0)
    throw new Error('Geçersiz izleyici katılım komutu.');
  return 'viewer_join';
}

module.exports = { viewerJoinDefaults, validateViewerJoin, viewerJoinChat, viewerIsActive, queueChatAction, nativeChatAction };
