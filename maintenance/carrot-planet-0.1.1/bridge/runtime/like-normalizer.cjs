'use strict';
// Pure normalizeLiveLikes and its three utilities, unchanged from the verified
// Ring launcher/lib/forza-publisher.cjs. Source module SHA-256:
// a3f71c4c0ea931bb60773b6748fcacdd5e7af33ab4ec37d8f81e01d3b726e517
// No publisher/server, account access or workspace-relative runtime dependency.
const crypto = require('node:crypto');
const clean = value => String(value || '').trim().replace(/^@/, '').toLowerCase();
const hash = value => crypto.createHash('sha256').update(JSON.stringify(value)).digest('hex');
const number = (value, maximum = 1000000) => Number.isFinite(Number(value)) ? Math.max(0, Math.min(maximum, Math.floor(Number(value)))) : 0;

function normalizeLiveLikes(data, roomId) {
    const user = data.user || data.userInfo || {};
    const username = [user.uniqueId, user.unique_id, user.displayId, user.display_id, user.username,
        data.uniqueId, data.unique_id, data.displayId, data.display_id, data.username]
        .map(clean).find(name => /^[a-z0-9_.]{1,64}$/.test(name));
    const count = number(data.likeCount ?? data.like_count ?? data.count);
    if (!username || !count) return null;
    const common = data.common || {};
    const usable = value => typeof value === 'string' || Number.isSafeInteger(value) ? String(value).trim() : '';
    const validId = value => value && value !== '0' && value.length <= 256;
    const room = [common.roomId, common.room_id, data.roomId, data.room_id, roomId].map(usable).find(validId);
    const id = [data.eventId, data.msgId, data.msg_id, common.msgId, common.msg_id, data.logId, common.logId]
        .map(usable).find(validId);
    const total = [data.totalLikeCount, data.total_like_count, data.total].map(usable).find(value => /^[1-9][0-9]{0,24}$/.test(value));
    const time = [common.createTime, common.create_time, data.createTime, data.create_time].map(usable)
        .find(value => /^[1-9][0-9]{0,19}$/.test(value));
    // The room total identifies a batch only; only the sender's count earns speed.
    const key = id ? ['id', id] : room && total ? ['room-total', room, total] : time ? ['time', room, time, count] : null;
    if (!key) return null;
    return { ...data, username, nickname: user.nickname || data.nickname || username, likeCount: count,
        eventId: hash(['tiktok-like', username, ...key]) };
}
module.exports = { normalizeLiveLikes };
