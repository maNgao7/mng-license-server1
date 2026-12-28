'use strict';
// Local regression only: no TikTok connection, credentials or public HTTP.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { EventEmitter } = require('node:events');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { deflateSync } = require('node:zlib');
const { createHash } = require('node:crypto');
const { createBridge } = require('./lib/server.cjs');
const { normalizeIncoming, publicRow } = require('./lib/events.cjs');
const { localURL } = require('./lib/owner.cjs');
const { findDesktopRuntime } = require('./lib/desktop-profile-source.cjs');

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn, label) {
    for (let i = 0; i < 100; i++) {
        const result = await fn();
        if (result) return result;
        await pause(30);
    }
    throw new Error('Timed out: ' + label);
}
const digest = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function fixturePNG(size) {
    // Complete CRC-checked test image; actual image dimensions are measured.
    function chunk(type, bytes) {
        const name = Buffer.from(type), content = Buffer.concat([name, bytes]);
        let crc = 0xffffffff;
        for (const byte of content) {
            crc ^= byte;
            for (let n = 0; n < 8; n++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
        }
        const header = Buffer.alloc(4), tail = Buffer.alloc(4);
        header.writeUInt32BE(bytes.length); tail.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
        return Buffer.concat([header, content, tail]);
    }
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size); ihdr.writeUInt32BE(size, 4);
    ihdr[8] = 8; ihdr[9] = 6;
    const pixels = Buffer.alloc((size * 4 + 1) * size, 160);
    for (let y = 0; y < size; y++) pixels[y * (size * 4 + 1)] = 0;
    return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', ihdr),
        chunk('IDAT', deflateSync(pixels)), chunk('IEND', Buffer.alloc(0))]);
}
async function request(bridge, route, body, authorize = true) {
    const response = await fetch(bridge.url + route, {
        method: body === undefined ? 'GET' : 'POST',
        headers: { ...(authorize ? { Authorization: 'Bearer ' + bridge.token } : {}),
            'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    return { code: response.status, data: response.headers.get('content-type').startsWith('image/')
        ? Buffer.from(await response.arrayBuffer()) : await response.json() };
}

function assertEffects(rows, deltas, giftId = '5655') {
    assert.equal(rows.length, deltas.length);
    const ids = new Set();
    rows.forEach(({ value }, i) => {
        assert.match(value.eventId, /^[a-f0-9]{64}$/);
        const { routeKey, ...base } = value;
        if (routeKey !== undefined) assert.match(routeKey, /^[a-f0-9]{64}$/);
        assert.deepEqual(base, { type: 'gift_effect', giftId, repeatCount: deltas[i], eventId: value.eventId });
        ids.add(value.eventId);
    });
    assert.equal(ids.size, rows.length, 'Each new delta has its own stable ID');
}

const gift = (msgId, repeatCount, extra = {}) => ({
    common: { msgId }, giftId: 5655, giftType: 1, groupId: 'series-private', repeatCount,
    username: 'gift_only', userId: 'private-id', user: { uniqueId: 'gift_only' },
    avatar: 'private-photo', sender: 'private-sender', ...extra
});

function checkGiftBoundary() {
    const guarded = new Proxy(gift('private-msg', 2), {
        get(target, key) {
            if (/user|sender|avatar|nickname|profile|uniqueId/i.test(key)) throw new Error('Gift identity inspected');
            return target[key];
        }
    });
    for (const type of ['gift', 'forza-gift-progress']) {
        const entry = normalizeIncoming(type, guarded, 'tester', new Map());
        assertEffects([entry], [2]);
        assert.deepEqual(publicRow({ seq: 1, value: { ...entry.value, username: 'gift_only' } }),
            { seq: 1, value: entry.value });
        assert.deepEqual(publicRow({ seq: 2, value: { type, ...gift('legacy', 2) } }), { seq: 2, value: {} });
    }
    for (const invalid of [{}, { giftId: 5655 }, gift('bad', 0), gift('bad', 1.5),
        gift('bad', Number.MAX_SAFE_INTEGER + 1), gift('bad', true), gift('bad', 1, { giftId: 'gift_only' }),
        gift('bad', 1, { groupId: '0' })]) {
        assert.equal(normalizeIncoming('gift', invalid, 'tester', new Map()), null);
    }
    assert.equal(normalizeIncoming('gift_effect', guarded, 'tester', new Map()), null);
    const route = { routeGifts: true };
    const tagged = normalizeIncoming('gift', gift('p1', 1), 'tester', new Map(), route);
    const same = normalizeIncoming('gift', gift('p2', 1, { user: { uniqueId: 'GIFT_ONLY' } }), 'tester', new Map(), route);
    const other = normalizeIncoming('gift', gift('p3', 1, { user: { uniqueId: 'other_player' } }), 'tester', new Map(), route);
    assert.equal(tagged.value.routeKey, same.value.routeKey);
    assert.notEqual(tagged.value.routeKey, other.value.routeKey);
    assert.match(tagged.value.routeKey, /^[a-f0-9]{64}$/);
    assert.deepEqual(publicRow({ seq: 1, value: { ...tagged.value, username: 'gift_only' } }).value, tagged.value);
}

async function checkHTTP(directory) {
    let bridge, connection, starts = 0, lookups = 0, releaseHD;
    const small = fixturePNG(64), hd = fixturePNG(512);
    const hdReady = new Promise(resolve => { releaseHD = resolve; });
    const journalFile = path.join(directory, 'events.jsonl');
    const options = {
        journalFile, portraitDirectory: path.join(directory, 'portraits'), detectOwner: async () => [],
        profileSources: { get: async () => { lookups++; await hdReady; return [{ rank: 3,
            urls: ['https://p16-sign-va.tiktokcdn.com/fixture-hd.png'] }]; }, close() {} },
        portraitCacheOptions: { download: async url => ({ bytes: url.includes('-hd') ? hd : small, extension: 'png' }) },
        createConnection: async () => {
            starts++;
            connection = new EventEmitter();
            connection.isConnected = false;
            connection.connect = async () => { connection.isConnected = true; return { roomId: '123456789' }; };
            connection.disconnect = () => { connection.isConnected = false; };
            return connection;
        }
    };
    const event = (id, username = 'tester') => ({ msgId: id,
        user: { uniqueId: username, userId: '123', nickname: 'Görünen İsim',
            avatarThumb: { urlList: ['https://p16-sign-va.tiktokcdn.com/fixture-small.png'] } },
        comment: '34', likeCount: 100 });
    try {
        bridge = await createBridge(options);
        assert.equal(starts, 0, 'Offline startup must not construct SDK connection');
        assert.equal((await request(bridge, '/state?after=0')).data.status.status, 'disconnected');
        assert.equal((await request(bridge, '/state?after=0', undefined, false)).code, 401);
        assert.equal((await request(bridge, '/connect', { username: 'bad/name' })).code, 400);
        for (const username of ['', '@a', 'a'.repeat(33), 'https://www.tiktok.com/@tester', 123])
            assert.equal((await request(bridge, '/connect', { username })).code, 400);
        assert.equal(starts, 0);
        await request(bridge, '/connect', { username: '@tester' });
        await until(() => bridge.status().status === 'connected', 'connected');
        await request(bridge, '/connect', { username: 'tester' });
        assert.equal(starts, 1, 'Repeated connect must reuse one owner');
        assert.equal(bridge.status().roomId, '123456789');
        connection.emit('gift', gift('private-1', 1));
        connection.emit('gift', gift('private-replay', 1));
        connection.emit('gift', gift('private-3', 3));
        connection.emit('gift', gift('private-late', 2));
        const first = (await request(bridge, '/state?after=0&portraitAfter=0')).data;
        assertEffects(first.events, [1, 2]);
        const expectedRoute = createHash('sha256').update('sancak-province-v1:gift_only').digest('hex');
        for (const row of first.events) assert.equal(row.value.routeKey, expectedRoute);
        assert.deepEqual(first.portraitUpdates, []);
        assert.deepEqual((await request(bridge, '/state?after=0')).data.events, first.events);
        await request(bridge, '/ack', { sessionId: first.sessionId, seq: 2 });
        assert.equal(bridge.pendingCount, 0);
        assert.equal(lookups, 0, 'Gift must not schedule a profile');
        assert.equal((await request(bridge, '/portrait/gift_only')).code, 404);
        await request(bridge, '/disconnect', {});
        await request(bridge, '/connect', { username: 'tester' });
        await until(() => bridge.status().status === 'connected', 'mid-streak reconnect');
        connection.emit('gift', gift('private-reconnect', 3));
        connection.emit('gift', gift('private-end', 5, { repeatEnd: true }));
        connection.emit('gift', gift('private-end-copy', 5, { repeatEnd: true }));
        const single = { giftType: 0, repeatEnd: true };
        connection.emit('gift', gift('private-a', 1, single));
        connection.emit('gift', gift('private-a', 1, single));
        connection.emit('gift', gift('private-b', 1, single));
        const last = (await request(bridge, '/state?after=2')).data;
        assertEffects([...first.events, ...last.events], [1, 2, 2, 1, 1]);
        await bridge.close(); bridge = await createBridge(options);
        await request(bridge, '/connect', { username: 'tester' });
        await until(() => bridge.status().status === 'connected', 'gift journal restart');
        connection.emit('gift', gift('private-end-restart', 5, { repeatEnd: true }));
        connection.emit('gift', gift('private-a', 1, single));
        assert.deepEqual((await request(bridge, '/state?after=2')).data.events, last.events);
        connection.emit('gift', gift('private-new-end', 6, { repeatEnd: true }));
        assertEffects((await request(bridge, '/state?after=5')).data.events, [1]);
        await request(bridge, '/ack', { sessionId: first.sessionId, seq: 6 });
        const journal = fs.readFileSync(journalFile, 'utf8');
        assert.doesNotMatch(journal, /gift_only|private|username|userId|avatar|sender|nickname|portrait|"type":"gift"/i);
        const entries = journal.trim().split('\n').map(line => JSON.parse(line)).filter(entry => entry.op === 'event');
        assertEffects(entries.map(entry => entry.row), [1, 2, 2, 1, 1, 1]);
        assert.equal(lookups, 0);
        for (const type of ['chat', 'like', 'follow']) {
            connection.emit(type, event(type + '-1'));
            connection.emit(type, event(type + '-1'));
        }
        connection.emit('chat', event('chat-2'));
        const page = (await request(bridge, '/state?after=0&portraitAfter=0')).data;
        assert.equal(page.events.length, 4);
        assert.deepEqual(page.events.map(row => row.value.type), ['chat', 'like', 'follow', 'chat']);
        assert.equal(page.events[0].value.nickname, 'Görünen İsim');
        assert.equal(page.events[1].value.likeCount, 100);
        assert.equal(new Set(page.events.map(row => row.value.eventId)).size, 4);
        assert.equal(bridge.pendingCount, 4, 'Reading after=0 must not consume a batch');
        assert.equal((await request(bridge, '/state?after=999&sessionId=changed')).code, 409);
        const thumbnail = await until(async () => {
            const result = (await request(bridge, '/state?after=0&portraitAfter=0')).data;
            return result.portraitUpdates.find(row => row.username === 'tester' && row.shortSide === 64);
        }, 'immediate thumbnail');
        assert.equal((await request(bridge, '/portrait/tester')).data.equals(small), true);
        releaseHD();
        const upgraded = await until(async () => {
            const result = (await request(bridge, '/state?after=0&portraitAfter=0')).data;
            return result.portraitUpdates.find(row => row.username === 'tester' && row.shortSide === 512);
        }, 'HD upgrade');
        assert.notEqual(upgraded.qualityVersion, thumbnail.qualityVersion);
        assert.equal((await request(bridge, '/portrait/tester')).data.equals(hd), true);
        const chatCursor = page.events.at(-1).seq;
        await request(bridge, '/ack', { sessionId: page.sessionId, seq: chatCursor });
        assert.equal(bridge.pendingCount, 0);
        await request(bridge, '/disconnect', {});
        await request(bridge, '/connect', { username: 'tester' });
        await until(() => bridge.status().status === 'connected', 'reconnect');
        connection.emit('chat', event('chat-1'));
        assert.equal(bridge.pendingCount, 0, 'Acknowledged replay must stay inert on reconnect');
        connection.emit('like', event('like-2'));
        assert.equal(bridge.pendingCount, 1, 'A truly new like must be delivered');
        await bridge.close(); bridge = await createBridge(options);
        assert.equal((await request(bridge, '/state?after=' + chatCursor)).data.sessionId, page.sessionId);
        assert.equal(bridge.pendingCount, 1, 'Unacknowledged work survives sidecar restart');
        await request(bridge, '/connect', { username: 'tester' });
        await until(() => bridge.status().status === 'connected', 'restarted connection');
        connection.emit('chat', event('chat-1'));
        assert.equal(bridge.pendingCount, 1, 'Durable receipt must reject old delivery after restart');
        const persisted = fs.readFileSync(journalFile, 'utf8');
        assert.equal(persisted.includes('"type":"gift"'), false);
        assert.equal(persisted.includes('gift_only'), false);
    } finally { releaseHD(); await bridge?.close(); }

    // Existing publisher is shared; never silently fall back to another SDK owner.
    let subscription, standalone = 0, ensured = 0;
    const shared = {
        getChannel: () => 'tester', getStatus: () => ({ status: 'connected', username: 'tester' }),
        ensureLive() { ensured++; }, subscribeSharedEvents(fn) { subscription = fn; return () => {}; }
    };
    bridge = await createBridge({ sharedOwner: shared, createConnection: () => { standalone++; } });
    try {
        assert.equal((await request(bridge, '/connect', { username: 'other' })).code, 409);
        assert.equal(ensured, 0, 'Another game cannot switch the Launcher account');
        await request(bridge, '/connect', { username: 'tester' });
        const meta = { source: 'live', channel: 'tester' };
        subscription('gift', gift('test', 99), { ...meta, source: 'test' });
        subscription('gift', gift('wrong', 99), { ...meta, channel: 'other' });
        subscription('forza-gift-progress', gift('shared-progress', 2), meta);
        subscription('gift', gift('shared-end', 4, { repeatEnd: true }), meta);
        subscription('gift', gift('shared-end-copy', 4, { repeatEnd: true }), meta);
        const sharedPage = (await request(bridge, '/state?after=0')).data;
        assertEffects(sharedPage.events, [2, 2]);
        await request(bridge, '/ack', { sessionId: sharedPage.sessionId, seq: 2 });
        subscription('chat', event('shared-chat'), { source: 'live', channel: 'tester' });
        assert.equal(bridge.pendingCount, 1);
        assert.equal(standalone, 0); assert.equal(ensured, 0);
        await request(bridge, '/disconnect', {});
        assert.equal(bridge.status().status, 'disconnected');
        subscription('chat', event('detached-chat'), { source: 'live', channel: 'tester' });
        subscription('gift', gift('detached-gift', 10), meta);
        assert.equal(bridge.pendingCount, 1, 'Disconnected receiver must not accept new shared events');
    } finally { await bridge.close(); }
    bridge = await createBridge({ detectOwner: async () => [31975], createConnection: () => { standalone++; } });
    try {
        assert.equal((await request(bridge, '/connect', { username: 'tester' })).code, 409);
        assert.equal(standalone, 0);
    } finally { await bridge.close(); }
}

async function checkStandaloneRetry() {
    let attempts = 0, retry;
    const bridge = await createBridge({
        detectOwner: async () => [],
        liveOptions: { random: () => 0, timers: {
            setTimeout(callback, delay) {
                if (delay !== 8000) return setTimeout(callback, delay);
                retry = callback;
                return callback;
            },
            clearTimeout(handle) {
                if (handle === retry) retry = undefined;
                else clearTimeout(handle);
            }
        } },
        createConnection: () => {
            const attempt = ++attempts;
            const connection = new EventEmitter();
            connection.connect = async () => {
                if (attempt === 1) throw new Error('Synthetic LIVE is not online');
                return { roomId: '34' };
            };
            connection.disconnect = () => {};
            return connection;
        }
    });
    try {
        await bridge.connect('tester');
        const waiting = await until(() => bridge.status().status === 'waiting' && bridge.status(), 'offline retry snapshot');
        assert.equal(waiting.attempt, 1);
        assert.equal(waiting.reason, 'offline');
        assert.ok(waiting.nextRetryAt > Date.now());
        await bridge.connect('tester');
        assert.equal(attempts, 1, 'Repeat connect shares the scheduled SDK retry');
        const resume = retry;
        retry = undefined;
        resume();
        const connected = await until(() => bridge.status().status === 'connected' && bridge.status(), 'SDK recovery snapshot');
        assert.equal(connected.attempt, 2);
        assert.equal(connected.roomId, '34');
        assert.equal(connected.nextRetryAt, null);
        await bridge.disconnect();
        assert.equal(bridge.status().status, 'disconnected');
    } finally { await bridge.close(); }
}

async function checkGameModes(directory) {
    let receive, ownerStarts = 0, giftProfileReads = 0;
    const options = {
        journalFile: path.join(directory, 'modes.jsonl'),
        sharedOwner: {
            getChannel: () => 'tester',
            getStatus: () => ({ status: 'connected', username: 'tester', roomId: '34' }),
            ensureLive() { ownerStarts++; },
            subscribeSharedEvents(fn) { receive = fn; return () => {}; }
        },
        createConnection() { ownerStarts++; }
    };
    const meta = { source: 'live', channel: 'tester' };
    const emitGift = (msgId, total, split, extra) => {
        const input = gift(msgId, total, extra);
        receive('gift', split ? new Proxy(input, {
            get(target, key) {
                if (/user|sender|avatar|nickname|profile|uniqueId|displayId/i.test(key)) {
                    giftProfileReads++;
                    throw new Error('Split gift sender inspected');
                }
                return target[key];
            }
        }) : input, meta);
    };
    const emitChat = comment => receive('chat', { msgId: 'chat-' + comment, username: 'team_player', comment }, meta);
    let bridge = await createBridge(options);
    const poll = async (route, after = 0) => {
        const response = await request(bridge, route + '?after=' + after);
        assert.equal(response.code, 200, route);
        return response.data;
    };
    const state = after => poll('/state', after);
    const siege = after => poll('/siege/events', after);
    try {
        assert.equal((await state()).teamMode, false);
        assert.equal((await request(bridge, '/game-mode', { teamMode: true }, false)).code, 401);
        assert.equal((await request(bridge, '/game-mode', { teamMode: 'true' })).code, 400);
        await request(bridge, '/connect', { username: 'tester' });
        emitGift('normal-first', 1, false);
        emitChat('34');
        const normal = await state();
        assert.equal((await request(bridge, '/siege/events?after=2')).code, 409);
        assert.deepEqual(Object.keys(normal.events[0].value), ['type', 'giftId', 'repeatCount', 'eventId', 'routeKey']);
        assert.equal(normal.events[1].value.comment, '34');

        const splitMode = await request(bridge, '/game-mode', { teamMode: true, supportNotices: false });
        assert.equal(splitMode.data.status.status, 'connected');
        assert.equal(splitMode.data.teamMode, true);
        emitGift('split-replay', 1, true);
        emitGift('split-progress', 3, true);
        emitGift('split-close', 3, true, { repeatEnd: true });
        emitChat('1');
        emitChat('2');
        emitChat('2');
        // Even a valid token and session cannot drain the siege journal from
        // the campaign feed or its standalone acknowledgement endpoint.
        assert.equal((await request(bridge, '/siege/events?after=3', undefined, false)).code, 401);
        assert.equal((await request(bridge, '/siege/events?after=3&sessionId=stale')).code, 409);
        for (const after of [0, 3]) {
            const blocked = await request(bridge, '/state?after=' + after + '&sessionId=' + normal.sessionId);
            assert.equal(blocked.code, 409);
            assert.deepEqual(Object.keys(blocked.data), ['error']);
        }
        assert.equal((await request(bridge, '/ack', { sessionId: normal.sessionId, seq: 3 })).code, 409);
        const split = await siege();
        assert.equal(split.sessionId, normal.sessionId);
        assert.deepEqual((await siege()).events, split.events);
        assert.equal(split.status.privateGiftReceiver.receivedPackets, 2);
        assert.deepEqual(split.supportNotices, []);
        assert.equal((await request(bridge, '/private-gift-widget')).code, 404);
        assert.deepEqual(split.events.slice(0, 2), [{ seq: 1, value: {} }, { seq: 2, value: {} }]);
        assert.deepEqual(split.events[2].value,
            { type: 'gift_effect', giftId: '5655', repeatCount: 2, eventId: split.events[2].value.eventId });
        assertEffects(split.events.slice(2, 3), [2]);
        assert.deepEqual(split.events.slice(3).map(row => row.value.comment), ['1', '2']);
        assert.equal(giftProfileReads, 0);
        assert.equal((await request(bridge, '/portrait/gift_only')).code, 404);

        await request(bridge, '/game-mode', { teamMode: false });
        emitGift('normal-close-replay', 3, false);
        emitGift('normal-next', 4, false);
        const back = await state();
        assert.equal(back.teamMode, false);
        assert.deepEqual(back.events.slice(0, 2), normal.events);
        assert.deepEqual(back.events.slice(2, 5).map(row => row.value), [{}, {}, {}]);
        assertEffects(back.events.slice(5), [1]);
        assert.equal(back.events[5].value.routeKey, normal.events[0].value.routeKey);
        assert.equal(ownerStarts, 0, 'Mode changes must reuse the active LIVE owner');

        await bridge.close();
        bridge = await createBridge(options);
        assert.deepEqual((await state()).events, back.events);
        const preselected = await request(bridge, '/connect', { username: 'tester', teamMode: true, supportNotices: false });
        assert.equal(preselected.data.teamMode, true);
        emitGift('restart-replay', 4, true);
        emitGift('restart-new', 5, true);
        assert.equal((await request(bridge, '/state?after=7')).code, 409);
        const restarted = await siege(2);
        assert.equal(restarted.sessionId, split.sessionId);
        assert.equal(restarted.status.privateGiftReceiver.receivedPackets, 1);
        assert.equal(restarted.events[3].seq, 6);
        assert.deepEqual(restarted.supportNotices, []);
        assert.deepEqual(restarted.events[3].value, {});
        assert.deepEqual(restarted.events.slice(0, 3), split.events.slice(2));
        assertEffects(restarted.events.slice(4), [1]);
        assert.equal(Object.hasOwn(restarted.events[4].value, 'routeKey'), false);
        assert.equal(giftProfileReads, 0);
        const rows = fs.readFileSync(options.journalFile, 'utf8').trim().split('\n').map(JSON.parse);
        const splitGifts = rows.filter(entry => entry.row?.teamMode && entry.row.value.type === 'gift_effect');
        assert.deepEqual(splitGifts.map(entry => entry.row.value), [split.events[2].value, restarted.events[4].value]);
        assert.deepEqual(rows.filter(entry => entry.op === 'ack'), [{ op: 'ack', seq: 2 }]);
        const cursor = restarted.events.at(-1).seq;
        assert.deepEqual((await siege(cursor)).events, []);
        emitGift('restart-close', 5, true, { repeatEnd: true });
        assert.deepEqual((await siege()).events, []);
        await request(bridge, '/game-mode', { teamMode: true, supportNotices: true });
        const noticeGift = { giftId: '5827', groupId: 'support-notice', user: { uniqueId: 'notice_donor', nickname: 'Support Donor' } };
        emitGift('notice-start', 10, false, noticeGift);
        emitGift('notice-repeat', 10, false, noticeGift);
        assert.equal((await request(bridge, '/siege/events?after=' + (cursor + 1))).code, 409);
        const withNotice = await state(cursor);
        assertEffects(withNotice.events, [10], '5827');
        const effect = withNotice.events[0].value;
        assert.deepEqual(Object.keys(effect), ['type', 'giftId', 'repeatCount', 'eventId']);
        assert.deepEqual(withNotice.supportNotices, [
            { eventId: effect.eventId, username: 'notice_donor', nickname: 'Support Donor' }
        ]);
        assert.equal((await request(bridge, '/ack', { sessionId: withNotice.sessionId, seq: withNotice.events[0].seq })).code, 200);
        assert.deepEqual((await state()).events, []);
        assert.doesNotMatch(fs.readFileSync(options.journalFile, 'utf8'), /notice_donor|Support Donor/);
    } finally { await bridge.close(); }
}

async function checkRemoteRecovery() {
    let tokenValid = false, attempts = 0, standalone = 0, disconnects = 0;
    let upstream = { status: 'connected', username: 'other', roomId: '33' };
    const owner = http.createServer(async (req, res) => {
        res.setHeader('Content-Type', 'application/json');
        if (!tokenValid || req.headers.authorization !== 'Bearer synthetic') {
            res.writeHead(401);
            return res.end('{}');
        }
        if (req.url === '/disconnect') disconnects++;
        if (req.url === '/connect') {
            let body = '';
            for await (const part of req) body += part;
            attempts++;
            upstream = { status: 'connected', username: JSON.parse(body).username, roomId: '34', attempt: attempts };
        }
        // Journal rows from a shared owner are already deltas. Even if the
        // upstream reconnects and repeats them, only a new ID adds units.
        const after = Number(new URL(req.url, 'http://127.0.0.1').searchParams.get('after'));
        const values = ['delta-a', 'delta-b', 'delta-a', 'delta-b', 'delta-c']
            .slice(0, attempts === 1 ? 2 : 5)
            .map((eventId, index) => ({ type: 'gift', eventId, giftId: '5655',
                common: { msgId: 'same-source' }, repeatCount: index === 4 ? 1 : 2 }));
        if (attempts === 2) {
            values.push({ type: 'forza-gift-progress', ...gift('raw', 3, { eventId: 'raw-progress' }) },
                { type: 'gift', ...gift('end', 5, { eventId: 'raw-end', repeatEnd: true }) },
                { type: 'gift', ...gift('copy', 5, { eventId: 'raw-copy', repeatEnd: true }) });
        }
        const events = values.map((value, index) => ({ seq: index + 1, value })).filter(row => row.seq > after);
        res.end(JSON.stringify({ schemaVersion: 1, status: upstream, events }));
    });
    owner.listen(0, '127.0.0.1');
    await once(owner, 'listening');
    let bridge;
    try {
        bridge = await createBridge({
            owner: { kind: 'owner', url: 'http://127.0.0.1:' + owner.address().port, token: 'synthetic' },
            createConnection: () => { standalone++; }
        });
        await bridge.connect('tester');
        const blocked = await until(() => bridge.status().reason === 'owner-http-401' && bridge.status(), 'owner authorization');
        assert.ok(blocked.nextRetryAt > Date.now());
        tokenValid = true;
        await until(() => bridge.status().reason === 'owner-account', 'owner account mismatch');
        assert.equal(attempts, 0, 'Do not ask the owner to switch its active account');
        upstream = { status: 'disconnected', username: '' };
        const first = await until(() => bridge.status().status === 'connected' && bridge.status(), 'recovered owner');
        assert.equal(first.roomId, '34');
        assert.equal(first.attempt, 1);
        assertEffects((await request(bridge, '/state?after=0')).data.events, [2, 2]);
        upstream = { status: 'disconnected', username: '' };
        await until(() => bridge.status().attempt === 2 && bridge.status().status === 'connected', 'owner reconnect');
        assertEffects((await request(bridge, '/state?after=0')).data.events, [2, 2, 1, 3, 2]);
        await bridge.disconnect();
        assert.equal(bridge.status().status, 'disconnected');
        await pause(250);
        assert.equal(attempts, 2);
        assert.equal(standalone, 0);
        assert.equal(disconnects, 0, 'The owner remains connected when this game detaches');
    } finally {
        await bridge?.close();
        owner.closeAllConnections();
        await new Promise(resolve => owner.close(resolve));
    }
}

async function checkLifecycle(directory) {
    const parent = spawn(process.execPath, ['-e', 'process.on("disconnect",()=>process.exit(0));setInterval(()=>{},1000)'],
        { windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
    const descriptor = path.join(directory, 'live-bridge.json');
    const env = { ...process.env };
    for (const key of Object.keys(env)) if (/^MNG_|^NODE_OPTIONS$/.test(key)) delete env[key];
    env.MNG_LIVE_OWNER_URL = 'http://127.0.0.1';
    const args = [path.join(__dirname, 'bridge.cjs'), '--descriptor', descriptor, '--parent-pid', String(parent.pid)];
    const child = spawn(process.execPath, args, { env, windowsHide: true, stdio: 'ignore' });
    const exited = once(child, 'exit');
    try {
        const saved = await until(() => {
            try { return JSON.parse(fs.readFileSync(descriptor)); } catch { return null; }
        }, 'descriptor');
        assert.equal(saved.gameId, 'banner-realm');
        assert.equal(saved.pid, child.pid); assert.equal(saved.parentPid, parent.pid);
        assert.equal((await request(saved, '/state?after=0')).data.status.status, 'disconnected');
        assert.equal((await request(saved, '/connect', { username: 'tester' })).code, 503,
            'Incomplete owner configuration leaves the bridge available but blocks LIVE');
        const duplicate = spawn(process.execPath, args, { env, windowsHide: true, stdio: 'ignore' });
        const [code] = await once(duplicate, 'exit');
        assert.notEqual(code, 0, 'Descriptor lock must refuse a second sidecar');
        parent.disconnect();
        await until(() => child.exitCode !== null, 'child shutdown after parent exit');
        await exited;
        assert.equal(fs.existsSync(descriptor), false);
        assert.equal(fs.existsSync(descriptor + '.lock'), false);
    } finally {
        if (parent.connected) parent.disconnect();
        if (child.exitCode === null) child.kill();
    }
}

async function main() {
    const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'runtime-manifest.json')));
    assert.equal(manifest.bridge, 'banner-realm');
    assert.equal(digest(path.join(__dirname, 'node.exe')), manifest.node.sha256);
    for (const row of [...manifest.files, ...manifest.packages.map(row => ({
        file: row.path + '/package.json', sha256: row.packageSha256
    }))]) assert.equal(digest(path.join(__dirname, row.file)), row.sha256, row.file);
    const sdk = await import('tiktok-live-connector');
    assert.equal(typeof sdk.TikTokLiveConnection, 'function');
    assert.throws(() => localURL('https://example.com'));
    assert.throws(() => localURL('http://localhost:1234'));
    assert.equal(findDesktopRuntime(), null, 'No cross-game Electron lookup');
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'banner-realm-bridge-check-'));
    try {
        checkGiftBoundary();
        await checkHTTP(directory);
        await checkGameModes(directory);
        await checkStandaloneRetry();
        await checkRemoteRecovery();
        await checkLifecycle(directory);
    } finally {
        assert.equal(path.dirname(directory), os.tmpdir());
        fs.rmSync(directory, { recursive: true, force: true, maxRetries: 3 });
    }
    process.stdout.write('REALM_BRIDGE_OK offline, auth, single-owner, owner recovery, campaign and split gift_effect deltas, exclusive siege cursor, support notices, replay, portraits, journal, parent exit; synthetic only\n');
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { main };
