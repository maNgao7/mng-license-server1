'use strict';

// node tools/test-bolge-owner.cjs [path/to/apps/banner-realm/bridge]
// Fake publisher only. The optional integration uses the real in-memory game
// journal and the normal authenticated HTTP client, never a platform connection.
const assert = require('node:assert/strict');
const path = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { createSharedGameEvents } = require('../lib/shared-game-events.cjs');
const { createOwner } = require('../lib/bolge-owner.cjs');

const roomId = '7412345678901234567';
const connected = { status: 'connected', username: 'player', roomId, message: 'PRIVATE', diagnostic: { key: 'PRIVATE' } };
const meta = { source: 'live', channel: '@Player' };
const chat = { common: { msgId: 7111111111111111111n }, user: { uniqueId: 'Fan', nickname: 'Ali', id: 81n },
    comment: '1', cookie: 'PRIVATE', avatar: 'https://example.invalid/?key=PRIVATE' };
const gift = { giftId: 5655n, giftType: 1, groupId: 901n, repeatCount: 3, msgId: 'p1', username: 'fan' };

function fixture() {
    const observers = new Set();
    const events = createSharedGameEvents();
    let status = { status: 'disconnected', username: '' }, channel = 'player';
    const calls = [];
    const session = { disposers: new Set(), ensureLive(username) { calls.push(username); } };
    const options = { session, getStatus: () => status, getChannel: () => channel,
        observe(observer) { observers.add(observer); return () => observers.delete(observer); },
        subscribeSharedEvents: events.subscribe };
    return { session, calls, options, events, observers,
        set(next, name = 'player') {
            status = next;
            channel = name;
            for (const observer of observers) observer.status(status);
        },
        raw(type, payload, source = status) {
            for (const observer of observers) observer.event(type, payload, source);
        },
        emit(type, payload) { events.publish(type, payload, meta); },
        clean() {
            assert.equal(observers.size, 0);
            assert.equal(events.size, 0);
            assert.equal(session.disposers.size, 0);
        }
    };
}

async function request(owner, route = '/state?after=0', body, expected = 200, headers = {}) {
    const res = await fetch(owner.url + route, {
        headers: { Authorization: 'Bearer ' + owner.token, ...headers },
        ...(body === undefined ? {} : { method: 'POST', body: JSON.stringify(body) })
    });
    const text = await res.text();
    assert.equal(res.status, expected, route);
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.ok(!text.includes(owner.token) && !text.includes('PRIVATE'), 'sensitive data in owner response');
    return JSON.parse(text);
}

function sendPair(f) {
    f.raw('gift-progress', gift);
    f.emit('forza-gift-progress', { ...gift, eventId: 'p1' });
    const end = { ...gift, repeatCount: 5, repeatEnd: true, msgId: 'end' };
    f.raw('gift', end);
    f.emit('gift', { ...end, eventId: 'end' });
    f.emit('gift', { ...end, eventId: 'copy' });
    f.emit('forza-gift-progress', gift);
}

async function protocol() {
    const f = fixture();
    let release;
    f.session.ensureLive = name => new Promise(resolve => { f.calls.push(name); release = resolve; });
    const [owner, other] = await Promise.all([createOwner(f.options), createOwner(f.options)]);
    try {
        assert.ok(owner === other);
        assert.match(owner.url, /^http:\/\/127\.0\.0\.1:\d+$/);
        assert.ok(/^[0-9a-f]{64}$/.test(owner.token));
        assert.equal(f.events.size, 1);
        assert.equal(f.observers.size, 1);
        await request(owner, '/state', undefined, 401, { Authorization: 'Bearer wrong' });
        await request(owner, '/connect', { username: 'player' }, 401, { Origin: 'https://example.invalid' });
        await request(owner, '/connect', { username: '../bad' }, 400);
        await request(owner, '/state?after=-1', undefined, 400);
        await request(owner, '/disconnect', {}, 404);
        assert.equal((await request(owner)).status.status, 'disconnected');
        assert.equal(f.calls.length, 0);
        await Promise.all([1, 2].map(async () => {
            const reply = await request(owner, '/connect', { username: ' @Player ' });
            assert.equal(reply.status.status, 'connecting');
        }));
        await request(owner, '/connect', { username: 'other' }, 409);
        assert.deepEqual(f.calls, ['player']);
        f.set(connected);
        release();
        await request(owner, '/connect', { username: 'other' }, 409);
        await request(owner, '/connect', { username: 'player' });
        for (const room of ['', 0, Number(roomId), 'invalid', '01']) {
            f.set({ ...connected, roomId: room });
            f.emit('chat', chat);
            assert.notEqual((await request(owner)).status.status, 'connected');
        }
        f.set(connected);
        f.events.publish('chat', chat, { ...meta, channel: 'other' });
        f.events.publish('chat', chat, { ...meta, source: 'synthetic' });
        f.raw('chat', chat, { ...connected, roomId: '555' });
        f.emit('like', { username: 'fan', likeCount: 20 });
        f.emit('chat', { ...chat, roomId: '555' });
        f.emit('gift', { giftId: '5', giftType: 1, msgId: 'bad' });
        f.emit('gift', { ...gift, repeatCount: -1 });
        assert.deepEqual((await request(owner)).events, []);
        f.raw('chat', chat);
        f.emit('chat', { eventId: String(chat.common.msgId), username: 'fan', message: '1' });
        const like = { ...chat, msgId: 'likes', likeCount: 33 };
        f.raw('like', like);
        f.emit('forza-like', like);
        f.emit('like', { ...like, eventId: 'likes' });
        sendPair(f);
        for (const eventId of ['one', 'two', 'one']) f.emit('gift', { ...gift, giftType: 0, eventId });
        const page = await request(owner, '/state?after=0&portraitAfter=0');
        assert.equal(page.schemaVersion, 1);
        assert.equal(page.status.roomId, roomId);
        assert.deepEqual(page.events.map(row => row.seq), [1, 2, 3, 4, 5, 6]);
        assert.deepEqual(page.events.map(row => row.value.type), ['chat', 'like', 'forza-gift-progress', 'gift', 'gift', 'gift']);
        assert.equal(page.events[0].value.comment, '1');
        assert.equal(page.events[1].value.likeCount, 33);
        for (const {value} of page.events.slice(2))
            for (const key of ['username','nickname','userId','user','avatarUrl']) assert.equal(key in value, false);
        assert.deepEqual((await request(owner)).events, page.events);
        await request(owner, '/state?after=6&sessionId=stale', undefined, 409);
        await request(owner, '/state?after=99', undefined, 409);
        const route = '/state?after=4&sessionId=' + page.sessionId;
        assert.deepEqual((await request(owner, route)).events, page.events.slice(4));
        assert.deepEqual((await request(owner)).events, page.events.slice(4));
        f.set({ status: 'waiting', username: 'player' });
        assert.deepEqual((await request(owner)).events, []);
        f.set(connected);
        sendPair(f);
        assert.equal((await request(owner, route)).events.length, 2);
        f.set({ ...connected, roomId: '555' });
        await request(owner, route, undefined, 409);
        assert.deepEqual((await request(owner)).events, []);
        f.emit('forza-gift-progress', gift);
        assert.equal((await request(owner)).events.length, 1);
        f.set({ ...connected, username: 'other' }, 'other');
        assert.deepEqual((await request(owner)).events, []);
        assert.deepEqual(f.calls, ['player']);
    } finally { release?.(); await Promise.all([owner.close(), owner.close()]); }
    f.clean();
    const restarted = await createOwner(f.options);
    try {
        assert.ok(restarted.token !== owner.token);
        assert.deepEqual((await request(restarted)).events, []);
        assert.equal(f.events.size, 1);
        await Promise.all([...f.session.disposers].map(dispose => dispose()));
    } finally { await restarted.close(); }
    f.clean();
    const bad = fixture();
    await assert.rejects(createOwner({ ...bad.options, subscribeSharedEvents() { throw Error('unavailable'); } }));
    bad.clean();
    bad.session.ensureLive = async () => { throw Error('PRIVATE'); };
    const denied = await createOwner(bad.options);
    try {
        await request(denied, '/connect', { username: 'player' });
        const failure = await request(denied);
        assert.equal(failure.status.status, 'error');
        assert.equal(failure.status.username, 'player');
        bad.set(connected);
        for (let i = 0; i < 251; i++) bad.emit('follow', { username: 'fan', eventId: 'follow-' + i });
        const batch = await request(denied);
        assert.equal(batch.events.length, 250);
        const tail = await request(denied, '/state?after=250&sessionId=' + batch.sessionId);
        assert.deepEqual(tail.events.map(row => row.seq), [251]);
    } finally { await denied.close(); }
    bad.clean();
    console.log('PASS owner authentication, single connection, filtering, replay, cursors, room changes and teardown');
}

async function integration(root) {
    const lib = path.resolve(root, 'lib');
    const { createBridge } = require(path.join(lib, 'server.cjs'));
    const { ownerFromEnvironment, requestJSON } = require(path.join(lib, 'owner.cjs'));
    const f = fixture();
    f.session.ensureLive = name => { f.calls.push(name); f.set(connected); };
    const owner = await createOwner(f.options);
    let bridge, standalone = 0;
    const remote = ownerFromEnvironment({ MNG_LIVE_OWNER_URL: owner.url, MNG_LIVE_OWNER_TOKEN: owner.token });
    const start = async () => {
        bridge = await createBridge({ owner: remote, createConnection() { standalone++; throw Error('unexpected client'); } });
        await requestJSON(bridge.url, '/connect', { token: bridge.token, method: 'POST',
            body: { username: 'player', teamMode: true, supportNotices: false } });
        for (let i = 0; i < 100 && bridge.status().status !== 'connected'; i++) await delay(30);
        assert.equal(bridge.status().roomId, roomId);
    };
    const siege = () => requestJSON(bridge.url, '/siege/events?after=0', { token: bridge.token });
    try {
        await start();
        sendPair(f);
        f.raw('chat', chat);
        for (let i = 0; i < 100 && bridge.pendingCount < 3; i++) await delay(30);
        const page = await siege();
        assert.deepEqual(page.events.map(row => row.value.type), ['gift_effect', 'gift_effect', 'chat']);
        assert.deepEqual(page.events.slice(0, 2).map(row => row.value.repeatCount), [3, 2]);
        assert.ok(page.events.slice(0, 2).every(row => !row.value.username && !row.value.routeKey));
        // Wait for the game's own next poll to acknowledge this batch.
        for (let i = 0; i < 100 && (await request(owner)).events.length; i++) await delay(30);
        assert.deepEqual((await request(owner)).events, []);
        await bridge.close();
        await start();
        sendPair(f);
        f.emit('gift', { eventId: 'fresh', giftId: '5655', repeatCount: 2 });
        for (let i = 0; i < 100 && !bridge.pendingCount; i++) await delay(30);
        assert.deepEqual((await siege()).events.map(row => row.value.repeatCount), [2]);
        assert.deepEqual(f.calls, ['player']);
        assert.equal(standalone, 0);
    } finally { await bridge?.close(); await owner.close(); }
    f.clean();
    console.log('PASS Banner Realm remote owner, siege gift increments 3 + 2, bridge restart and fresh delivery');
}

(async () => {
    await protocol();
    if (process.argv[2]) await integration(process.argv[2]);
})().catch(error => { console.error(error); process.exitCode = 1; });
