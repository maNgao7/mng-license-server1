'use strict';
const { createHash } = require('node:crypto');
const { readProfile } = require('../vendor/pk-profiles.cjs');
const clean = value => typeof value === 'string' ? value.trim().replace(/^@/, '').toLowerCase() : '';
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const identifier = value => typeof value === 'string' || typeof value === 'bigint'
    || typeof value === 'number' && Number.isSafeInteger(value) ? String(value).slice(0, 256) : '';

// No time-window dedupe: a replay stays a replay after reconnect and after ack.
function normalizeIncoming(type, payload, channel, receipts) {
    // Fetih has no gift input. Do not even inspect sender, amount or receipt.
    if (type === 'gift') return null;
    if (type === 'comment') type = 'chat';
    if (!['like', 'follow', 'share', 'chat', 'member', 'subscribe', 'viewer'].includes(type)) return null;
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
    const rawId = identifier(payload.eventId || payload.msgId || payload.common?.msgId || payload.logId);
    const profile = readProfile(payload.user, payload.userId ?? payload.userIdStr)
        || readProfile(payload, payload.userIdStr ?? payload.viewerId);
    const username = clean(profile?.username || payload.username || payload.uniqueId || payload.displayId
        || payload.user?.uniqueId || payload.user?.displayId || payload.user?.display_id);
    if (type !== 'viewer' && !/^[a-z0-9_.]{1,64}$/.test(username)) return null;
    const nickname = String(profile?.nickname || payload.nickname || payload.user?.nickname || username).slice(0, 128);
    if (!rawId) throw new Error('event-id');
    const total = 1;
    const receipt = hash([clean(channel), type, ['id', rawId]]);
    const previous = receipts.get(receipt) || 0;
    if (previous) return null;
    const value = { type, giftId: '', giftName: '', repeatCount: 0,
        eventId: hash([receipt, total]), username, nickname,
        userId: profile?.id || '', viewerId: profile?.id || '' };
    if (type === 'chat') {
        const comment = payload.comment ?? payload.content ?? payload.message ?? '';
        if (typeof comment !== 'string') throw new Error('chat-comment');
        value.comment = comment;
    }
    if (type === 'like') {
        value.likeCount = positiveCount(payload.likeCount ?? payload.like_count ?? payload.count ?? 1);
        value.broadcastChannel = clean(channel);
    }
    if (type === 'viewer') value.viewerCount = positiveCount(payload.viewerCount ?? payload.viewer_count ?? payload.total ?? 0, true);
    // Network image work never delays a normalized event or its durable append.
    return { value, receipt, total };
}
function positiveCount(value, zero = false) {
    const n = Number(value);
    if (!Number.isSafeInteger(n) || n < (zero ? 0 : 1)) throw new Error('event-count');
    return n;
}
module.exports = { normalizeIncoming, clean };
