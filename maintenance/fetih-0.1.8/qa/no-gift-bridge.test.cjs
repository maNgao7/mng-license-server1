'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { EventEmitter } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
const { test } = require('node:test');
const { normalizeIncoming } = require('../../payload/bridge/runtime/lib/events.cjs');
const { createBridge } = require('../../payload/bridge/runtime/lib/server.cjs');
const { createJournal } = require('../../payload/bridge/runtime/lib/journal.cjs');
const { createSharedGameEvents } = require('../../payload/bridge/runtime/vendor/shared-game-events.cjs');

const runtime = path.resolve(__dirname, '../../payload/bridge/runtime');
const channel = 'fetih_no_gift_qa';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aB1sAAAAASUVORK5CYII=', 'base64');
const giftIds = [...new Set([
    ...JSON.parse(fs.readFileSync(path.join(runtime, 'gift-assets/katalog_tam.json'), 'utf8')).map(row => String(row.id)),
    '99999999999999999999', '', 'invalid', '-1', 0, null
])];

function gift(eventId = 'gift', extra = {}) {
    return { eventId, msgId: eventId, username: 'gift_only', nickname: 'Gift sender',
        user: { uniqueId: 'gift_only', nickname: 'Gift sender', id: '1234567890123456789',
            avatarLarger: { urlList: ['https://p16-sign-va.tiktokcdn.com/gift-only.png'] } },
        avatarUrl: '/portrait/gift_only', bestPortraitUrl: '/portrait/gift_only',
        giftId: '5655', giftName: 'Gül', giftType: 1, groupId: 'combo-1', repeatCount: 1,
        repeatEnd: true, diamondCount: 1, giftCoinValue: 1, coins: 1, ...extra };
}

function* giftPackets() {
    for (const giftId of giftIds) {
        for (const repeatCount of [1, 100, Number.MAX_SAFE_INTEGER, 0, -1, 1.5, null]) {
            for (const repeatEnd of [false, true]) {
                yield gift('same-combo-packet', { giftId, repeatCount, repeatEnd });
            }
        }
    }
    yield gift('unkeyed', { groupId: '0', repeatEnd: false });
    yield gift('', { msgId: '', groupId: '', username: '', user: null });
    yield gift('nested', { giftId: undefined, gift: { id: '5655', giftType: 1, diamondCount: 999999 }, count: 999999 });
    yield gift('alias', { combo_id: 'combo-2', groupId: undefined, repeatCount: NaN });
}

function allowed() {
    return [
        ['chat', { eventId: 'join-1', username: 'joiner', nickname: 'Katılan', comment: 'Katıl' }],
        ['like', { eventId: 'like-1', username: 'liker', nickname: 'Beğenen', likeCount: 100 }],
        ['follow', { eventId: 'follow-1', username: 'follower', nickname: 'Takipçi' }]
    ];
}

function tempDirectory(t) {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fetih-no-gift-'));
    t.after(() => {
        // Only delete this test's resolved, uniquely created temporary directory.
        assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
        assert.match(path.basename(directory), /^fetih-no-gift-/);
        fs.rmSync(directory, { recursive: true, force: true });
    });
    return directory;
}

async function request(bridge, route, body, status = 200) {
    const response = await fetch(bridge.url + route, {
        method: body === undefined ? 'GET' : 'POST', signal: AbortSignal.timeout(3000),
        headers: { Authorization: 'Bearer ' + bridge.token, 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    assert.equal(response.status, status, route);
    return response.json();
}

async function until(check, message) {
    for (let attempt = 0; attempt < 150; attempt++) {
        if (await check()) return;
        await delay(10);
    }
    assert.fail(message);
}

function mockProfiles() {
    const calls = { download: [], source: [], cache: [] };
    return { calls,
        portraitCacheOptions: { download: async url => {
            calls.download.push(String(url));
            return { bytes: png, extension: 'png' };
        } },
        profileSources: { get: async username => { calls.source.push(username); return []; }, close() {} },
        getCachedPortrait: username => { calls.cache.push(username); return null; }
    };
}

function sharedOwner() {
    const bus = createSharedGameEvents();
    const owner = { subscribeSharedEvents: bus.subscribe,
        ensureLive: () => assert.fail('An existing shared session must be reused'),
        getStatus: () => ({ username: channel, status: 'connected' }), getChannel: () => channel };
    return { bus, owner, send: (type, payload) => bus.publish(type, payload, { source: 'live', channel }) };
}

function assertAllowedEvents(packet) {
    assert.deepEqual(packet.events.map(row => row.value.type), ['chat', 'like', 'follow']);
    assert.deepEqual(packet.events.map(row => row.value.username), ['joiner', 'liker', 'follower']);
    assert.equal(packet.events[0].value.comment, 'Katıl');
    assert.equal(packet.events[1].value.likeCount, 100);
    assert.equal(packet.events[1].value.broadcastChannel, channel);
    for (const { value } of packet.events) {
        assert.equal(value.giftId, '');
        assert.equal(value.giftName, '');
        assert.equal(value.repeatCount, 0);
        assert.equal(Object.hasOwn(value, 'giftCoinValue'), false);
    }
}

test('gift normalization exits before payload, identity, catalog or receipts for every catalog ID/count/combo', () => {
    const forbidden = new Proxy({}, { get() { assert.fail('Gift input was inspected'); } });
    assert.equal(normalizeIncoming('gift', forbidden, forbidden, forbidden), null);
    const receipts = new Map([['existing-real-receipt', 7]]);
    for (const packet of giftPackets()) {
        assert.equal(normalizeIncoming('gift', packet, channel, receipts), null);
        assert.equal(normalizeIncoming('gift', packet, channel, receipts), null);
    }
    for (const packet of [null, undefined, [], 'gift', 42]) {
        assert.equal(normalizeIncoming('gift', packet, channel, receipts), null);
    }
    assert.deepEqual([...receipts], [['existing-real-receipt', 7]]);
});

test('shared owner ignores all gifts without profile work, durable receipts or catalog event effects; non-gifts dedupe', async t => {
    const directory = tempDirectory(t), journalFile = path.join(directory, 'events.jsonl');
    const shared = sharedOwner(), mocks = mockProfiles();
    const queries = [], files = [];
    const image = path.join(directory, 'gift.png');
    fs.writeFileSync(image, png);
    const bridge = await createBridge({ journalFile, sharedOwner: shared.owner, ...mocks,
        createConnection: () => assert.fail('A second LIVE connection must not open'),
        catalog: { query: (...args) => { queries.push(args); return { items: [], total: 0 }; },
            file: id => { files.push(id); return image; } } });
    t.after(async () => { await bridge.close(); shared.bus.close(); });
    await request(bridge, '/connect', { username: channel });
    const before = fs.readFileSync(journalFile, 'utf8');
    for (const packet of giftPackets()) {
        shared.send('forza-gift-progress', packet);
        shared.send('gift', packet);
        shared.send('gift', packet);
    }
    let giftReads = 0;
    const forbidden = new Proxy({}, { get() { giftReads++; return undefined; } });
    shared.send('gift', forbidden);
    shared.send('forza-gift-progress', forbidden);
    assert.equal(giftReads, 0, 'The shared bus must not swallow an attempted gift identity read');
    assert.equal(bridge.pendingCount, 0);
    const empty = await request(bridge, '/state?after=0&portraitAfter=0');
    assert.deepEqual(empty.events, []);
    assert.deepEqual(empty.portraitUpdates, []);
    assert.equal(empty.portraitCursor, 0);
    await request(bridge, '/portrait/gift_only', undefined, 404);
    assert.deepEqual(mocks.calls, { download: [], source: [], cache: [] });
    assert.equal(fs.readFileSync(journalFile, 'utf8'), before);
    assert.deepEqual(queries, []);
    assert.deepEqual(files, []);

    // Compatibility catalog routes are read-only and never create game events.
    await request(bridge, '/gifts?search=rose&offset=0&limit=1');
    const response = await fetch(bridge.url + '/gift/5655.png', {
        headers: { Authorization: 'Bearer ' + bridge.token }, signal: AbortSignal.timeout(3000)
    });
    assert.equal(response.status, 200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
    assert.equal(queries.length, 1);
    assert.deepEqual(files, ['5655']);
    assert.equal(fs.readFileSync(journalFile, 'utf8'), before);

    for (const [type, payload] of allowed()) {
        shared.send(type, payload);
        shared.send(type, payload);
    }
    const packet = await request(bridge, '/state?after=0');
    assertAllowedEvents(packet);
    const acknowledged = await request(bridge, '/ack', { sessionId: packet.sessionId, seq: 3 });
    assert.equal(acknowledged.acknowledged, 3);
    const saved = fs.readFileSync(journalFile, 'utf8');
    for (const [type, payload] of allowed()) shared.send(type, payload);
    shared.send('gift', gift('really-new-gift', { repeatCount: 999999999 }));
    assert.deepEqual((await request(bridge, '/state?after=3')).events, []);
    assert.equal(fs.readFileSync(journalFile, 'utf8'), saved);
    const photoWork = structuredClone(mocks.calls);
    shared.send('gift', gift('existing-player-gift', { username: 'liker',
        user: { uniqueId: 'liker', avatarLarger: { urlList: ['https://p16-sign-va.tiktokcdn.com/new-gift-photo.png'] } } }));
    await request(bridge, '/state?after=3&portraitAfter=0');
    assert.deepEqual(mocks.calls, photoWork, 'A gift cannot refresh an existing player portrait either');
    assert.equal(fs.readFileSync(journalFile, 'utf8'), saved);
    assert.equal(bridge.status().status, 'connected');
    await request(bridge, '/disconnect', {});
    assert.equal(bridge.status().status, 'connected', 'The game cannot disconnect its shared owner');
});

test('direct mock SDK completion/progress/replay never becomes a game event or portrait', async t => {
    class MockLive extends EventEmitter {
        isConnected = false;
        async connect() { this.isConnected = true; return { roomId: '792138900000000001' }; }
        disconnect() { this.isConnected = false; }
    }
    const directory = tempDirectory(t), mocks = mockProfiles(), connection = new MockLive();
    const journalFile = path.join(directory, 'events.jsonl');
    const bridge = await createBridge({ journalFile, ...mocks,
        detectOwner: async () => [], createConnection: async () => connection });
    t.after(() => bridge.close());
    await request(bridge, '/connect', { username: channel });
    await until(() => bridge.status().status === 'connected', 'Mock SDK did not connect');
    const before = fs.readFileSync(journalFile, 'utf8');
    for (const packet of giftPackets()) connection.emit('gift', packet);
    const empty = await request(bridge, '/state?after=0&portraitAfter=0');
    assert.deepEqual(empty.events, []);
    assert.deepEqual(empty.portraitUpdates, []);
    assert.deepEqual(mocks.calls, { download: [], source: [], cache: [] });
    assert.equal(fs.readFileSync(journalFile, 'utf8'), before);
    for (const [type, payload] of allowed()) {
        connection.emit(type, payload);
        connection.emit(type, payload);
    }
    assertAllowedEvents(await request(bridge, '/state?after=0'));
});

async function remoteOwner(t, kind, rows, portraits) {
    const calls = [], imageRequests = [];
    let sessionId = randomUUID();
    const portraitSessionId = randomUUID();
    const server = http.createServer((req, res) => {
        assert.equal(req.headers.authorization, 'Bearer mock-owner-token');
        const url = new URL(req.url, 'http://127.0.0.1');
        calls.push(url);
        res.setHeader('Content-Type', 'application/json');
        if (url.pathname === '/connect') return res.end('{}');
        if (url.pathname.startsWith('/portrait/')) {
            imageRequests.push(url.pathname);
            res.setHeader('Content-Type', 'image/png');
            return res.end(png);
        }
        assert.equal(url.pathname, kind === 'forza' ? '/poll' : '/state');
        if (url.searchParams.has('sessionId') && url.searchParams.get('sessionId') !== sessionId) {
            res.writeHead(409); return res.end('{}');
        }
        const after = Number(url.searchParams.get('after') || 0);
        const portraitAfter = Number(url.searchParams.get('portraitAfter') || 0);
        res.end(JSON.stringify({ schemaVersion: 1, sessionId,
            status: { status: 'connected', username: channel }, events: rows.filter(row => row.seq > after),
            portraitSessionId, portraitCursor: portraits.length,
            portraitUpdates: portraits.filter(row => row.cursor > portraitAfter) }));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
    return { calls, imageRequests, restart: () => { sessionId = randomUUID(); },
        config: { kind, url: `http://127.0.0.1:${server.address().port}`, token: 'mock-owner-token' } };
}

for (const kind of ['owner', 'forza']) {
    test(`remote ${kind} filters gift-only portraits/events while advancing upstream cursor and preserving non-gifts`, async t => {
        const directory = tempDirectory(t), journalFile = path.join(directory, 'events.jsonl');
        const rows = [gift('remote-start', { repeatEnd: false }),
            ...allowed().map(([type, payload]) => ({ ...payload, type,
                avatarUrl: '/portrait/' + payload.username, bestPortraitUrl: '/portrait/' + payload.username })),
            gift('remote-extra', { repeatCount: Number.MAX_SAFE_INTEGER }),
            ...allowed().map(([type, payload]) => ({ ...payload, type })),
            gift('remote-end', { repeatCount: Number.MAX_SAFE_INTEGER, repeatEnd: true })]
            .map((value, index) => ({ seq: index + 1, value: value.type ? value : { ...value, type: 'gift' } }));
        const portraits = ['gift_only', 'joiner', 'liker', 'follower'].map((username, index) => ({ username,
            width: 750, height: 750, shortSide: 750, qualityVersion: String(index + 1).repeat(64), cursor: index + 1 }));
        const upstream = await remoteOwner(t, kind, rows, portraits);
        const mocks = mockProfiles();
        const bridge = await createBridge({ journalFile, owner: upstream.config, ...mocks,
            createConnection: () => assert.fail('Remote owner must remain the only connection owner') });
        t.after(() => bridge.close());
        await request(bridge, '/connect', { username: channel });
        await until(() => upstream.calls.some(url => Number(url.searchParams.get('after')) === rows.length),
            'A trailing gift prevented upstream cursor progress');
        const packet = await request(bridge, '/state?after=0&portraitAfter=0');
        assertAllowedEvents(packet);
        assert.equal(bridge.pendingCount, 3);
        assert.equal(packet.portraitUpdates.some(row => row.username === 'gift_only'), false);
        if (kind === 'owner') {
            assert.deepEqual(packet.portraitUpdates.map(row => row.username), ['joiner', 'liker', 'follower']);
            assert.ok(upstream.calls.some(url => url.searchParams.get('portraitAfter') === '4'),
                'Discarded portrait updates must still advance the upstream portrait cursor');
            const response = await fetch(bridge.url + '/portrait/joiner', {
                headers: { Authorization: 'Bearer ' + bridge.token }, signal: AbortSignal.timeout(3000)
            });
            assert.equal(response.status, 200);
            assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
        }
        await request(bridge, '/portrait/gift_only', undefined, 404);
        assert.equal(upstream.imageRequests.includes('/portrait/gift_only'), false);
        assert.equal(mocks.calls.download.some(url => url.includes('gift-only')), false);
        assert.equal(mocks.calls.source.includes('gift_only'), false);
        assert.equal(mocks.calls.cache.includes('gift_only'), false);
        const saved = fs.readFileSync(journalFile, 'utf8');
        if (kind === 'owner') {
            const oldPolls = upstream.calls.length;
            upstream.restart();
            await until(() => upstream.calls.slice(oldPolls).some(url => url.searchParams.get('after') === '0'),
                'Owner restart did not reset the upstream cursor');
            await until(() => upstream.calls.slice(oldPolls).some(url => Number(url.searchParams.get('after')) === rows.length),
                'Owner replay did not progress past the last gift');
            assert.equal(fs.readFileSync(journalFile, 'utf8'), saved);
            assertAllowedEvents(await request(bridge, '/state?after=0'));
        }
        assert.equal(fs.readFileSync(journalFile, 'utf8').includes('gift_only'), false);
    });
}

test('legacy gift journal replay exposes only empty sequence slots, preserves disk data, ACK and non-gift receipts', async t => {
    const directory = tempDirectory(t), journalFile = path.join(directory, 'events.jsonl');
    const journal = createJournal(journalFile);
    // Gift-only first page and gift-only tail must both remain traversable.
    for (let i = 0; i < 251; i++) journal.push({ value: { type: 'gift', ...gift('legacy-' + i) },
        receipt: 'legacy-receipt-' + i, total: 1 });
    for (const [type, payload] of allowed()) journal.push(normalizeIncoming(type, payload, channel, journal.receipts));
    journal.push({ value: { type: 'gift', ...gift('legacy-tail') }, receipt: 'legacy-tail', total: 100 });
    journal.close();
    const original = fs.readFileSync(journalFile, 'utf8'), mocks = mockProfiles(), shared = sharedOwner();
    let bridge = await createBridge({ journalFile, sharedOwner: shared.owner, ...mocks });
    t.after(async () => { await bridge.close(); shared.bus.close(); });
    const first = await request(bridge, '/state?after=0&portraitAfter=0');
    assert.equal(first.events.length, 250);
    assert.deepEqual(first.events, Array.from({ length: 250 }, (_, index) => ({ seq: index + 1, value: {} })));
    assert.deepEqual(first.portraitUpdates, []);
    assert.equal(bridge.pendingCount, 255, 'Reading after=0 must not acknowledge the batch');
    assert.equal(fs.readFileSync(journalFile, 'utf8'), original);
    await request(bridge, '/portrait/gift_only', undefined, 404);
    assert.deepEqual(mocks.calls, { download: [], source: [], cache: [] });

    const next = await request(bridge, '/state?after=250&sessionId=' + first.sessionId);
    assert.deepEqual(next.events[0], { seq: 251, value: {} });
    assertAllowedEvents({ events: next.events.slice(1, 4) });
    assert.deepEqual(next.events.at(-1), { seq: 255, value: {} });
    const ack = await request(bridge, '/ack', { sessionId: first.sessionId, seq: 254 });
    assert.equal(ack.acknowledged, 254);
    assert.deepEqual((await request(bridge, '/state?after=254')).events, [{ seq: 255, value: {} }]);
    await request(bridge, '/ack', { sessionId: first.sessionId, seq: 255 });
    assert.equal(bridge.pendingCount, 0);
    assert.deepEqual((await request(bridge, '/state?after=255')).events, []);
    await request(bridge, '/ack', { sessionId: 'wrong-session', seq: 255 }, 409);
    await request(bridge, '/ack', { sessionId: first.sessionId, seq: 256 }, 400);
    await request(bridge, '/state?after=0&sessionId=wrong-session', undefined, 409);
    assert.ok(fs.readFileSync(journalFile, 'utf8').startsWith(original), 'Legacy records must never be rewritten/deleted');

    await bridge.close();
    bridge = await createBridge({ journalFile, sharedOwner: shared.owner, ...mockProfiles() });
    const saved = fs.readFileSync(journalFile, 'utf8');
    for (const [type, payload] of allowed()) shared.send(type, payload);
    shared.send('gift', gift('new-after-restart'));
    assert.equal(bridge.pendingCount, 0, 'Durable non-gift receipts must survive restart and ACK');
    assert.equal(fs.readFileSync(journalFile, 'utf8'), saved);
    const newLike = { ...allowed()[1][1], eventId: 'like-new-threshold' };
    shared.send('like', newLike);
    const fresh = await request(bridge, '/state?after=255');
    assert.equal(fresh.events.length, 1);
    assert.equal(fresh.events[0].seq, 256);
    assert.equal(fresh.events[0].value.likeCount, 100);
});

test('legacy cached gift-only portraits are hidden without deleting them; acknowledged join portraits survive restart', async t => {
    const directory = tempDirectory(t), journalFile = path.join(directory, 'events.jsonl');
    const portraitDirectory = path.join(directory, 'portraits');
    fs.mkdirSync(portraitDirectory);
    const imageId = randomUUID(), imageFile = path.join(portraitDirectory, imageId + '.png');
    fs.writeFileSync(imageFile, png);
    const indexFile = path.join(portraitDirectory, 'profiles-v1.json');
    fs.writeFileSync(indexFile, JSON.stringify({ schemaVersion: 1, people: ['gift_only', 'joiner'].map(username =>
        [username, { image: './tikmng/media/file/' + imageId }]) }));
    const originalIndex = fs.readFileSync(indexFile, 'utf8');
    const journal = createJournal(journalFile);
    journal.push(normalizeIncoming('chat', allowed()[0][1], channel, journal.receipts));
    journal.ack(1);
    journal.push({ value: { type: 'gift', ...gift('legacy-cached') }, receipt: 'legacy-cached', total: 1 });
    journal.close();
    const originalJournal = fs.readFileSync(journalFile, 'utf8');
    const shared = sharedOwner(), mocks = mockProfiles();
    const bridge = await createBridge({ journalFile, portraitDirectory, sharedOwner: shared.owner, ...mocks });
    t.after(async () => { await bridge.close(); shared.bus.close(); });
    const packet = await request(bridge, '/state?after=0&portraitAfter=0');
    assert.deepEqual(packet.events, [{ seq: 2, value: {} }]);
    assert.deepEqual(packet.portraitUpdates.map(row => row.username), ['joiner']);
    assert.equal(packet.portraitCursor, 2, 'Filtered portrait slots must not stall the portrait cursor');
    await request(bridge, '/portrait/gift_only', undefined, 404);
    assert.deepEqual(mocks.calls, { download: [], source: [], cache: [] });
    const response = await fetch(bridge.url + '/portrait/joiner', {
        headers: { Authorization: 'Bearer ' + bridge.token }, signal: AbortSignal.timeout(3000)
    });
    assert.equal(response.status, 200);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
    assert.equal(fs.readFileSync(indexFile, 'utf8'), originalIndex);
    assert.equal(fs.readFileSync(journalFile, 'utf8'), originalJournal);
    assert.deepEqual(fs.readFileSync(imageFile), png);
});
