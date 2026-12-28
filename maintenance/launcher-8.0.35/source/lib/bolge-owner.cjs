'use strict';

const http = require('node:http');
const { randomBytes, randomUUID, timingSafeEqual, createHash } = require('node:crypto');
const { once } = require('node:events');
const { readProfile } = require('./pk-profiles.cjs');
const { imageExtension } = require('./portrait-avatars.cjs');

const owners = new WeakMap();
const account = value => typeof value === 'string' ? value.trim().replace(/^@/, '').toLowerCase() : '';
const validAccount = name => /^[a-z0-9_.]{2,32}$/.test(name);
const states = {
    disconnected: 'Launcher yayın bağlantısı kapalı.',
    connecting: 'Launcher yayına bağlanıyor…',
    waiting: 'Canlı yayın bekleniyor.',
    connected: 'Launcher yayına bağlı.',
    error: 'Launcher yayın bağlantısını kontrol edin.'
};
function id(...values) {
    for (const value of values) {
        if (typeof value !== 'string' && typeof value !== 'bigint' && !Number.isSafeInteger(value)) continue;
        const text = String(value).trim();
        if (text && text !== '0' && text.length <= 256) return text;
    }
    return '';
}
function roomOf(status) {
    const room = id(status?.roomId ?? status?.room_id);
    return /^[1-9]\d{0,31}$/.test(room) && status?.isLive !== false && status?.isConnected !== false ? room : '';
}
function count(value, minimum = 1) {
    if (typeof value === 'string' && !/^\d+$/.test(value)) return null;
    if (!['number', 'string', 'bigint'].includes(typeof value)) return null;
    const n = Number(value);
    return Number.isSafeInteger(n) && n >= minimum ? n : null;
}

// Only forward the fields consumed by Banner Realm. In particular, never serialize
// a Launcher status, SDK object, URL, diagnostic, or error message verbatim.
function normalize(type, data, isDelta) {
    if (type === 'gift-progress') type = 'forza-gift-progress';
    if (type === 'comment') type = 'chat';
    if (type === 'forza-like') type = 'like';
    if (type === 'roomUser') type = 'viewer';
    const eventId = id(data.eventId, data.msgId, data.common?.msgId, data.msg_id, data.common?.msg_id, data.logId);
    const value = { type, eventId };
    if (type === 'gift' || type === 'forza-gift-progress') {
        const gift = data.gift || data.extendedGiftInfo || data.giftDetails;
        const giftId = id(data.giftId ?? data.gift_id ?? gift?.id ?? gift?.giftId);
        const total = count(data.repeatCount ?? data.repeat_count ?? data.count ?? 1);
        if (!/^[1-9]\d{0,19}$/.test(giftId) || !total) return;
        const progress = type === 'forza-gift-progress';
        const kind = data.giftType ?? data.gift_type ?? gift?.type ?? gift?.giftType ?? data.giftDetails?.giftType;
        const delta = !progress && (isDelta ?? data.isDelta) === true;
        const group = !delta && (progress || kind == null || Number(kind) === 1)
            ? id(data.groupId, data.group_id, data.comboId, data.combo_id, data.streakId, gift?.groupId, gift?.group_id) : '';
        if (!group && (!eventId || (!delta && (progress || Number(kind) === 1)))) return;
        Object.assign(value, { giftId, repeatCount: total, isDelta: delta });
        if (group) value.groupId = group;
        // The game's persistent journal computes cumulative streak increments.
        // Both paths and the closing packet share this high-water mark.
        return { key: JSON.stringify(['gift', giftId, group ? 'series' : 'message', group || eventId]),
            total: group ? total : 1, value };
    }
    const user = data.user || data.userInfo;
    const profile = readProfile(user, data.userId ?? data.userIdStr);
    const username = account(profile?.username || user?.uniqueId || user?.unique_id || user?.displayId ||
        user?.display_id || data.username || data.uniqueId || data.displayId);
    if (/^[a-z0-9_.]{1,64}$/.test(username)) {
        value.username = username;
        const nick = profile?.nickname || user?.nickname || user?.nickName || data.nickname;
        if (typeof nick === 'string') value.nickname = nick.slice(0, 128);
    }

    if (!eventId || !['chat', 'like', 'follow', 'share', 'member', 'subscribe', 'viewer'].includes(type)) return;
    if (type !== 'viewer' && !value.username) return;
    const userId = profile?.id || id(data.userIdStr, data.userId, data.viewerId);
    if (/^[1-9]\d{0,31}$/.test(userId)) value.userId = userId;
    if (type === 'chat') {
        const comment = data.comment ?? data.content ?? data.message;
        if (typeof comment !== 'string' || comment.length > 2048) return;
        value.comment = comment;
    } else if (type === 'like') {
        value.likeCount = count(data.likeCount ?? data.like_count ?? data.count ?? 1);
        if (!value.likeCount) return;
    } else if (type === 'viewer') {
        value.viewerCount = count(data.viewerCount ?? data.viewer_count ?? data.total ?? 0, 0);
        if (value.viewerCount === null) return;
    }
    return { key: type + ':' + eventId, total: 1, value };
}

async function createOwner(options) {
    const { session, getStatus, getChannel, observe, subscribeSharedEvents } = options;
    if (session?.closed || ![session?.ensureLive, getStatus, getChannel, observe, subscribeSharedEvents]
        .every(fn => typeof fn === 'function')) throw new Error('Invalid Bölge LIVE session');
    if (owners.has(session)) return owners.get(session);
    const job = startOwner(options);
    owners.set(session, job);
    try { return await job; }
    catch (error) { owners.delete(session); throw error; }
}

async function startOwner({ session, getStatus, getChannel, observe, subscribeSharedEvents, portraits }) {
    const token = randomBytes(32).toString('hex');
    const bearer = Buffer.from('Bearer ' + token);
    const subscriptions = [];
    let closed = false, closing, pending = '', failed = null;
    let scope = '', sessionId = randomUUID(), sequence = 0, overflow = false;
    const rows = new Map(), receipts = new Map();
    const participants = new Set(), updates = new Map();
    let portraitCursor = 0;

    function reset(key) {
        scope = key;
        sessionId = randomUUID();
        sequence = portraitCursor = 0;
        overflow = false;
        rows.clear();
        receipts.clear();
        participants.clear();
        updates.clear();
    }

    function snapshot() {
        const current = getStatus() || { status: 'disconnected' };
        let status = Object.hasOwn(states, current.status) ? current.status : 'error';
        const channel = account(getChannel());
        let username = account(current.username || channel);
        let roomId = '';
        if (status === 'disconnected') {
            username = pending || '';
            if (pending) status = 'connecting';
            else if (failed?.until > Date.now()) {
                username = failed.username;
                status = 'error';
            }
        } else if (status === 'connected') {
            if (validAccount(username) && channel === username && (roomId = roomOf(current))) {
                const key = username + ':' + roomId;
                if (scope !== key) reset(key);
                failed = null;
            } else status = 'error';
        }
        const result = { status, username: validAccount(username) ? username : '', roomId, message: states[status] };
        for (const key of ['attempt', 'nextRetryAt']) {
            if (Number.isSafeInteger(current[key]) && current[key] >= 0) result[key] = current[key];
        }
        return result;
    }

    function receive(type, data, meta, sourceStatus) {
        if (closed || session.closed || !data || typeof data !== 'object' || Array.isArray(data) ||
            data.test === true || data.synthetic === true || meta?.source !== 'live') return;
        const current = snapshot();
        if (current.status !== 'connected' || account(meta.channel) !== current.username) return;
        if (sourceStatus && (sourceStatus.status !== 'connected' || roomOf(sourceStatus) !== current.roomId)) return;
        for (const supplied of [meta.roomId, data.roomId, data.room_id, data.common?.roomId, data.common?.room_id]) {
            if (supplied != null && id(supplied) !== current.roomId) return;
        }
        const item = normalize(type, data, meta.isDelta);
        if (!item || (receipts.get(item.key) || 0) >= item.total) return;
        // Never evict unacknowledged events to fit a new one. A stalled reader
        // must see a fault instead of an apparently successful cursor jump.
        if (overflow || rows.size >= 16384) { overflow = true; return; }
        receipts.delete(item.key);
        receipts.set(item.key, item.total);
        if (receipts.size > 65536) receipts.delete(receipts.keys().next().value);
        const { value } = item;
        rows.set(++sequence, { seq: sequence, value });
        if (portraits && value.username && ['chat', 'like', 'follow'].includes(value.type)) {
            value.avatarUrl = '/portrait/' + value.username;
            if (!participants.has(value.username)) {
                participants.add(value.username);
                if (participants.size > 1500) {
                    const old = participants.values().next().value;
                    participants.delete(old);
                    updates.delete(old);
                }
                void refreshPortrait(value.username);
            }
        }
    }

    // Optional Launcher cache only. No public lookup, arbitrary paths or CDN URLs.
    async function portrait(username) {
        if (!portraits || !participants.has(username)) return;
        const row = portraits.row({ username });
        const identity = portraits.observationIdentity?.(username);
        if (identity && identity !== row.avatarIdentity) return;
        const file = row.avatar && portraits.file(row.avatar.split('/').pop());
        if (!file) return;
        const fs = require('node:fs/promises');
        if ((await fs.stat(file)).size > 4 * 1024 ** 2) return;
        const bytes = await fs.readFile(file);
        if (closed || bytes.length > 4 * 1024 ** 2 || portraits.row({ username }).avatar !== row.avatar ||
            (portraits.observationIdentity?.(username) || '') !== (identity || '')) return;
        const ext = imageExtension(bytes);
        if (!ext) return;
        return { bytes, mime: 'image/' + (ext === 'jpg' ? 'jpeg' : ext),
            qualityVersion: createHash('sha256').update(bytes).digest('hex') };
    }
    async function refreshPortrait(username) {
        const generation = sessionId;
        try {
            const image = await portrait(username);
            if (!image || generation !== sessionId || !participants.has(username) ||
                updates.get(username)?.qualityVersion === image.qualityVersion) return;
            const { width, height } = require('electron').nativeImage.createFromBuffer(image.bytes).getSize();
            const shortSide = Math.min(width, height);
            if (!shortSide || Math.max(width, height) > 8192 || width * height > 4096 ** 2) return;
            updates.delete(username);
            updates.set(username, { username, width, height, shortSide, qualityVersion: image.qualityVersion,
                cursor: ++portraitCursor });
        } catch { /* A missing cache file never blocks LIVE delivery. */ }
    }

    function connect(username) {
        const current = snapshot();
        if ((pending && pending !== username) || (current.status !== 'disconnected' && current.username !== username))
            return null;
        if (!pending && current.status === 'disconnected') {
            pending = username;
            // The game times out at 3 s. Return immediately while the existing
            // owner performs its own connection, verification and retry policy.
            void Promise.resolve().then(() => {
                if (!closed && !session.closed && (getStatus()?.status ?? 'disconnected') === 'disconnected')
                    return session.ensureLive(username);
            }).catch(() => { failed = { username, until: Date.now() + 2000 }; }).finally(() => { pending = ''; });
        }
        return snapshot();
    }

    const server = http.createServer({ requestTimeout: 5000, headersTimeout: 5000, keepAliveTimeout: 1000 }, async (req, res) => {
        const reply = (code, value = { ok: false }, mime = 'application/json; charset=utf-8') => {
            if (res.destroyed) return;
            res.writeHead(code, { 'Content-Type': mime, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
            res.end(Buffer.isBuffer(value) ? value : JSON.stringify(value));
        };
        const auth = Buffer.from(req.headers.authorization || '');
        if (req.socket.remoteAddress !== '127.0.0.1' || req.headers.origin !== undefined ||
            auth.length !== bearer.length || !timingSafeEqual(auth, bearer)) return reply(401);
        try {
            const url = new URL(req.url, 'http://127.0.0.1');
            const query = url.searchParams;
            if (req.method === 'POST' && url.pathname === '/connect') {
                const chunks = [];
                let size = 0;
                for await (const chunk of req) {
                    if ((size += chunk.length) > 4096) return reply(413);
                    chunks.push(chunk);
                }
                let username;
                try { username = account(JSON.parse(Buffer.concat(chunks)).username); }
                catch { return reply(400); }
                if (!validAccount(username)) return reply(400);
                if (closed || session.closed) return reply(503);
                const status = connect(username);
                return status ? reply(200, { schemaVersion: 1, status }) : reply(409);
            }
            if (req.method !== 'GET') return reply(404);
            const status = snapshot();
            const match = /^\/portrait\/([a-z0-9_.]{1,64})$/.exec(url.pathname);
            if (match) {
                if (status.status !== 'connected' || !participants.has(match[1])) return reply(404);
                const generation = sessionId;
                const image = await portrait(match[1]).catch(() => null);
                if (!image || generation !== sessionId || image.qualityVersion === query.get('excludeQualityVersion')) return reply(202);
                return reply(200, image.bytes, image.mime);
            }
            if (url.pathname !== '/state') return reply(404);
            const after = count(query.get('after') ?? '0', 0);
            let portraitAfter = count(query.get('portraitAfter') ?? '0', 0);
            if (after === null || portraitAfter === null) return reply(400);
            if ((query.has('sessionId') && query.get('sessionId') !== sessionId) || after > sequence) return reply(409);
            const events = [], portraitUpdates = [];
            if (status.status === 'connected') {
                // Only a subsequent after=N acknowledges N. A lost response or
                // new bridge with after=0 can still read all outstanding rows.
                for (const [seq, row] of rows) {
                    if (seq <= after) rows.delete(seq);
                    else events.push(row);
                    if (events.length === 250) break;
                }
                if (overflow && !events.length) {
                    status.status = 'error';
                    status.message = 'Oyun olay kuyruğu doldu. Oyunu yeniden açın.';
                }
                if (query.get('portraitSessionId') !== sessionId || portraitAfter > portraitCursor) portraitAfter = 0;
                if (portraitAfter < portraitCursor) for (const row of updates.values()) {
                    if (row.cursor > portraitAfter) portraitUpdates.push(row);
                    if (portraitUpdates.length === 128) break;
                }
            }
            return reply(200, { schemaVersion: 1, status, sessionId, events, portraitSessionId: sessionId,
                portraitCursor: portraitUpdates.at(-1)?.cursor ?? portraitCursor, portraitUpdates });
        } catch { return reply(500); }
    });

    function close() {
        if (closing) return closing;
        closed = true;
        owners.delete(session);
        session.disposers?.delete(close);
        closing = new Promise(resolve => {
            server.close(resolve);
            server.closeAllConnections();
        });
        for (const off of subscriptions.splice(0)) {
            try { off(); } catch { /* Always release the other subscriptions. */ }
        }
        reset('');
        return closing;
    }

    try {
        server.listen(0, '127.0.0.1');
        await once(server, 'listening');
        if (session.closed) throw new Error('Bölge launch cancelled');
        subscriptions.push(observe({
            status() { if (!closed) snapshot(); },
            event(type, data, status = getStatus()) {
                receive(type, data, { channel: status?.username, source: 'live' }, status);
            }
        }));
        subscriptions.push(subscribeSharedEvents((type, data, meta = {}) => receive(type, data, meta)));
        if (portraits) subscriptions.push(portraits.subscribePortraits(refreshPortrait));
        if (subscriptions.some(off => typeof off !== 'function')) throw new Error('Missing LIVE unsubscribe');
        session.disposers?.add(close);
        return { url: 'http://127.0.0.1:' + server.address().port, token, close };
    } catch (error) { await close(); throw error; }
}

module.exports = { createOwner };
