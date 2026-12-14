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
const { createBridge } = require('../../payload/bridge/runtime/lib/server.cjs');
const { createPrivateGiftReceiver, BLANK_HTML } = require('../../payload/bridge/runtime/lib/private-gift-receiver.cjs');

const channel = 'fetih_private_qa';
const otherChannel = 'another_publisher';
const catalog = { query: () => ({ items: [], total: 0 }), file: () => null };

async function until(check, message) {
    for (let attempt = 0; attempt < 200; attempt++) {
        if (await check()) return;
        await delay(10);
    }
    assert.fail(message);
}

function isolatedFiles(t) {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'fetih-private-gifts-'));
    t.after(() => {
        assert.equal(path.dirname(path.resolve(directory)), path.resolve(os.tmpdir()));
        assert.match(path.basename(directory), /^fetih-private-gifts-/);
        fs.rmSync(directory, { recursive: true, force: true });
    });
    return { directory, journalFile: path.join(directory, 'events.jsonl') };
}

function diskSnapshot(directory) {
    const files = [];
    function visit(current) {
        for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
            const file = path.join(current, entry.name);
            if (entry.isDirectory()) visit(file);
            else files.push([path.relative(directory, file), fs.readFileSync(file).toString('base64')]);
        }
    }
    visit(directory);
    return files.sort(([a], [b]) => a.localeCompare(b));
}

function profileSpies() {
    const calls = [];
    return { calls, options: {
        profileSources: { get: async username => { calls.push(['source', username]); return []; }, close() {} },
        getCachedPortrait: username => { calls.push(['cache', username]); return null; },
        portraitCacheOptions: { download: async url => { calls.push(['download', url]); throw new Error('no-network'); } }
    } };
}

function forbiddenGift(allowed = {}) {
    const reads = [];
    const packet = new Proxy({}, { get(_target, key) {
        if (Object.hasOwn(allowed, key)) return allowed[key];
        reads.push(String(key));
        throw new Error('Gift field must not be read: ' + String(key));
    } });
    return { packet, reads };
}

function sharedOwner(initial = { status: 'connected', username: channel }) {
    let state = { ...initial }, ownerChannel = initial.username, callback;
    const requests = [], stops = [];
    const owner = {
        getStatus: () => ({ ...state }), getChannel: () => ownerChannel,
        subscribeSharedEvents(listener) { callback = listener; return () => { callback = null; }; },
        ensureLive(username) { requests.push(username); },
        disconnect() { stops.push('disconnect'); }, stop() { stops.push('stop'); }, close() { stops.push('close'); }
    };
    return { owner, requests, stops,
        set(status, username = channel, currentChannel = username) {
            state = { status, username }; ownerChannel = currentChannel;
        },
        send(type, payload, meta = {}) {
            // Do not swallow errors as a bus might; throwing accessors must fail
            // the test even if the production event broadcaster catches errors.
            callback?.(type, payload, { source: 'live', channel: ownerChannel, ...meta });
        }
    };
}

async function request(bridge, route, body, authorization = 'Bearer ' + bridge.token) {
    const response = await fetch(bridge.url + route, {
        method: body === undefined ? 'GET' : 'POST', signal: AbortSignal.timeout(3000),
        headers: { ...(authorization ? { Authorization: authorization } : {}), 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body)
    });
    const text = await response.text();
    return { status: response.status, headers: response.headers, text,
        json: () => JSON.parse(text) };
}

function assertReceiver(bridge, active, receivedPackets) {
    const snapshot = bridge.status().privateGiftReceiver;
    assert.deepEqual(snapshot, { active, receivedPackets });
    assert.deepEqual(Object.keys(snapshot).sort(), ['active', 'receivedPackets']);
    return snapshot;
}

const chat = { eventId: 'chat-original', username: 'real_joiner', nickname: 'Gerçek Katılan', comment: 'Katıl' };

async function assertNoGiftEffects(bridge, spies) {
    const result = await request(bridge, '/state?after=0&portraitAfter=0');
    assert.equal(result.status, 200);
    assert.deepEqual(result.json().events, []);
    assert.deepEqual(result.json().portraitUpdates, []);
    assert.equal(result.json().portraitCursor, 0);
    assert.equal(bridge.pendingCount, 0);
    assert.deepEqual(spies.calls, []);
}

test('private receiver holds only anonymous process memory and never inspects a payload', () => {
    const receiver = createPrivateGiftReceiver();
    const forbidden = forbiddenGift();
    assert.equal(receiver.receive.length, 0);
    receiver.receive(forbidden.packet);
    assert.deepEqual(receiver.status(), { active: false, receivedPackets: 0 });
    receiver.setActive(true);
    receiver.receive(forbidden.packet);
    receiver.receive();
    const snapshot = receiver.status();
    snapshot.receivedPackets = 999;
    receiver.setActive(false);
    receiver.receive();
    assert.deepEqual(receiver.status(), { active: false, receivedPackets: 2 });
    assert.deepEqual(forbidden.reads, []);
    assert.deepEqual(createPrivateGiftReceiver().status(), { active: false, receivedPackets: 0 });
});

test('shared owner gifts require an explicit matching connection, detach locally and never touch profiles or journal', async t => {
    const files = isolatedFiles(t), shared = sharedOwner(), spies = profileSpies();
    let bridge = await createBridge({ journalFile: files.journalFile, catalog,
        sharedOwner: shared.owner, ...spies.options,
        createConnection: () => assert.fail('A shared owner must remain the only LIVE owner') });
    t.after(() => bridge.close());
    const forbidden = forbiddenGift(), before = diskSnapshot(files.directory);
    for (const type of ['gift', 'forza-gift-progress']) shared.send(type, forbidden.packet);
    assertReceiver(bridge, false, 0);
    await bridge.connect(channel);
    assertReceiver(bridge, true, 0);
    shared.send('gift', forbidden.packet);
    shared.send('forza-gift-progress', forbidden.packet);
    // The receiver counts incoming callbacks, never gifts, units or event IDs.
    shared.send('gift', forbidden.packet);
    assertReceiver(bridge, true, 3);
    for (const status of ['connecting', 'waiting', 'error', 'disconnected']) {
        shared.set(status);
        shared.send('gift', forbidden.packet);
        assertReceiver(bridge, false, 3);
    }
    shared.set('connected', otherChannel);
    shared.send('gift', forbidden.packet);
    assertReceiver(bridge, false, 3);
    shared.set('connected', channel, otherChannel);
    shared.send('gift', forbidden.packet, { channel });
    assertReceiver(bridge, false, 3);
    shared.set('connected', '');
    shared.send('gift', forbidden.packet);
    assertReceiver(bridge, false, 3);
    shared.set('connected');
    for (const meta of [{ channel: otherChannel }, { source: 'test' }, { source: 'replay' }]) {
        shared.send('gift', forbidden.packet, meta);
    }
    assertReceiver(bridge, true, 3);
    shared.send('gift', forbidden.packet);
    assertReceiver(bridge, true, 4);
    await bridge.disconnect();
    assert.equal(shared.owner.getStatus().status, 'connected');
    shared.send('gift', forbidden.packet);
    shared.send('forza-gift-progress', forbidden.packet);
    assertReceiver(bridge, false, 4);
    shared.set('disconnected');
    shared.set('connected');
    shared.send('gift', forbidden.packet);
    assertReceiver(bridge, false, 4);
    await bridge.connect(channel);
    shared.send('forza-gift-progress', forbidden.packet);
    assertReceiver(bridge, true, 5);
    assert.deepEqual(shared.requests, [], 'Reuse the already connected owner');
    assert.deepEqual(shared.stops, [], 'Detaching a game must not stop its owner');
    assert.deepEqual(forbidden.reads, []);
    await assertNoGiftEffects(bridge, spies);
    assert.deepEqual(diskSnapshot(files.directory), before);

    // Actual chat still enters the existing normalizer, journal and roster
    // boundary exactly once, with its original text and nickname.
    shared.send('chat', chat);
    shared.send('chat', chat);
    const actual = (await request(bridge, '/state?after=0')).json();
    assert.equal(actual.events.length, 1);
    assert.equal(actual.events[0].value.type, 'chat');
    assert.equal(actual.events[0].value.username, chat.username);
    assert.equal(actual.events[0].value.nickname, chat.nickname);
    assert.equal(actual.events[0].value.comment, chat.comment);
    await request(bridge, '/ack', { sessionId: actual.sessionId, seq: actual.events[0].seq });
    await delay(0);
    const afterChat = diskSnapshot(files.directory), afterCalls = [...spies.calls];
    const selectedProfileGift = { type: 'gift', eventId: 'gift-only-id', username: chat.username,
        user: { uniqueId: chat.username, avatarLarger: { urlList: ['https://example.invalid/gift.png'] } },
        selectedProfile: chat.username, giftId: '5655', army: 999999, score: 999999 };
    shared.send('gift', selectedProfileGift);
    shared.send('forza-gift-progress', selectedProfileGift);
    assertReceiver(bridge, true, 7);
    assert.equal(bridge.pendingCount, 0);
    assert.deepEqual(spies.calls, afterCalls, 'Gifts cannot refresh even an existing game profile');
    assert.deepEqual(diskSnapshot(files.directory), afterChat);
    await bridge.close();
    assertReceiver(bridge, false, 7);
    bridge = await createBridge({ journalFile: files.journalFile, catalog, sharedOwner: shared.owner });
    assertReceiver(bridge, false, 0);
    assert.deepEqual(diskSnapshot(files.directory), afterChat, 'Receiver has no durable state to restore');
});

test('late shared ensureLive failures cannot reactivate or fault a detached or replaced receiver', async t => {
    const shared = sharedOwner({ status: 'disconnected', username: '' });
    const pending = [];
    shared.owner.ensureLive = username => new Promise((_resolve, reject) => pending.push({ username, reject }));
    const bridge = await createBridge({ catalog, sharedOwner: shared.owner });
    t.after(() => bridge.close());
    await bridge.connect(channel);
    await until(() => pending.length === 1, 'Shared ensureLive was not called');
    await bridge.disconnect();
    pending[0].reject(new Error('retired request'));
    await delay(0);
    shared.set('connected');
    assert.equal(bridge.status().status, 'connected');
    assertReceiver(bridge, false, 0);
    shared.set('disconnected');
    await bridge.connect(channel);
    await until(() => pending.length === 2, 'Shared reconnect was not requested');
    await bridge.connect(otherChannel);
    await until(() => pending.length === 3, 'Replacement publisher was not requested');
    shared.set('connected', otherChannel);
    pending[1].reject(new Error('replaced request'));
    await delay(0);
    assert.equal(bridge.status().status, 'connected');
    shared.send('gift', forbiddenGift().packet);
    assertReceiver(bridge, true, 1);
    assert.deepEqual(shared.stops, []);
});

function manualTimers() {
    let next = 0;
    const callbacks = new Map();
    return {
        setTimeout(fn, ms) { const id = ++next; callbacks.set(id, { fn, ms }); return id; },
        clearTimeout(id) { callbacks.delete(id); },
        retry() {
            const [id, entry] = [...callbacks].sort((a, b) => a[1].ms - b[1].ms)[0] || [];
            assert.ok(entry && entry.ms < 10000, 'A short reconnect timer must be pending');
            callbacks.delete(id); entry.fn();
        }
    };
}

test('standalone SDK progress and completion each feed once; retired callbacks and disconnected sessions do not', async t => {
    class MockLive extends EventEmitter {
        isConnected = false;
        async connect() { this.isConnected = true; return { roomId: '792138900000000001' }; }
        disconnect() { this.isConnected = false; }
    }
    const files = isolatedFiles(t), spies = profileSpies(), timers = manualTimers(), connections = [];
    const bridge = await createBridge({ journalFile: files.journalFile, catalog, ...spies.options,
        liveOptions: { timers, random: () => 0.5 }, detectOwner: async () => [],
        createConnection: async () => { const connection = new MockLive(); connections.push(connection); return connection; } });
    t.after(() => bridge.close());
    assertReceiver(bridge, false, 0);
    await bridge.connect(channel);
    await until(() => bridge.status().privateGiftReceiver.active, 'Standalone SDK did not connect');
    const before = diskSnapshot(files.directory), first = connections[0];
    const progress = forbiddenGift({ giftType: 1, repeatEnd: false });
    const complete = forbiddenGift({ giftType: 1, repeatEnd: true });
    first.emit('gift', progress.packet);
    assertReceiver(bridge, true, 1);
    first.emit('gift', complete.packet);
    assertReceiver(bridge, true, 2);
    const retiredGift = first.listeners('gift')[0];
    first.isConnected = false;
    first.emit('disconnected');
    assertReceiver(bridge, false, 2);
    first.emit('gift', progress.packet);
    retiredGift(complete.packet);
    assertReceiver(bridge, false, 2);
    timers.retry();
    await until(() => connections.length === 2 && bridge.status().privateGiftReceiver.active, 'SDK retry did not reconnect');
    retiredGift(complete.packet);
    connections[1].emit('gift', complete.packet);
    assertReceiver(bridge, true, 3);
    assert.deepEqual(progress.reads, []);
    assert.deepEqual(complete.reads, []);
    await assertNoGiftEffects(bridge, spies);
    assert.deepEqual(diskSnapshot(files.directory), before);
    connections[1].emit('chat', chat);
    connections[1].emit('chat', chat);
    const actual = (await request(bridge, '/state?after=0')).json();
    assert.equal(actual.events.length, 1);
    assert.equal(actual.events[0].value.comment, chat.comment);
    await bridge.disconnect();
    connections[1].emit('gift', complete.packet);
    assertReceiver(bridge, false, 3);
});

async function remoteOwner(t, kind) {
    let status = { status: 'connecting', username: channel }, sessionId = randomUUID(), rows = [];
    const polls = [], calls = [];
    const server = http.createServer((req, res) => {
        assert.equal(req.headers.authorization, 'Bearer offline-owner-token');
        const url = new URL(req.url, 'http://127.0.0.1');
        calls.push(url.pathname);
        res.setHeader('Content-Type', 'application/json');
        if (url.pathname === '/connect') return res.end('{}');
        assert.equal(url.pathname, kind === 'forza' ? '/poll' : '/state');
        polls.push(url);
        if (url.searchParams.has('sessionId') && url.searchParams.get('sessionId') !== sessionId) {
            res.writeHead(409); return res.end('{}');
        }
        const after = Number(url.searchParams.get('after') || 0);
        const events = rows.filter(row => row.seq > after);
        res.end(JSON.stringify({ schemaVersion: 1, sessionId, status, events }));
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
    return { calls, polls,
        set(value) { status = value; },
        append(type, extra = {}) {
            rows.push({ seq: rows.length + 1, value: { type, eventId: 'owner-packet-' + rows.length,
                username: 'gift_sender_only', nickname: 'Gift Sender', giftId: '5655', ...extra } });
        },
        restart() { sessionId = randomUUID(); rows = []; },
        config: { kind, url: `http://127.0.0.1:${server.address().port}`, token: 'offline-owner-token' }
    };
}

for (const kind of ['owner', 'forza']) {
    test(`remote ${kind} only feeds connected requested publisher packets and survives owner reconnect`, async t => {
        const files = isolatedFiles(t), spies = profileSpies(), remote = await remoteOwner(t, kind);
        const bridge = await createBridge({ journalFile: files.journalFile, catalog, owner: remote.config, ...spies.options,
            createConnection: () => assert.fail('Polling must not create a second LIVE connection') });
        t.after(() => bridge.close());
        const before = diskSnapshot(files.directory);
        remote.append('gift');
        await bridge.connect(channel);
        await until(() => remote.polls.some(url => url.searchParams.get('after') === '1'), 'Connecting packet cursor did not advance');
        assertReceiver(bridge, false, 0);
        remote.set({ status: 'connected', username: otherChannel });
        await until(() => bridge.status().status === 'error', 'Mismatched publisher was not rejected');
        remote.append('forza-gift-progress');
        assertReceiver(bridge, false, 0);
        remote.set({ status: 'connected', username: '' });
        await until(() => remote.polls.some(url => url.searchParams.get('after') === '2'), 'Missing-publisher packet cursor did not advance');
        assertReceiver(bridge, false, 0);
        remote.set({ status: 'connected', username: channel });
        remote.append('forza-gift-progress');
        await until(() => bridge.status().privateGiftReceiver.receivedPackets === 1, 'Matching owner gift progress was not received');
        assertReceiver(bridge, true, 1);
        remote.append('gift');
        await until(() => bridge.status().privateGiftReceiver.receivedPackets === 2, 'New owner gift was not received');
        await until(() => remote.polls.some(url => url.searchParams.get('after') === '4'), 'Gift-only owner tail cursor did not advance');
        assertReceiver(bridge, true, 2);
        remote.set({ status: 'disconnected', username: channel });
        await until(() => !bridge.status().privateGiftReceiver.active, 'Owner disconnect left receiver active');
        remote.append('gift');
        await until(() => remote.polls.some(url => url.searchParams.get('after') === '5'), 'Disconnected owner cursor did not advance');
        assertReceiver(bridge, false, 2);
        remote.set({ status: 'connected', username: channel });
        remote.append('forza-gift-progress');
        await until(() => bridge.status().privateGiftReceiver.receivedPackets === 3, 'Owner reconnect did not resume receiver');
        assertReceiver(bridge, true, 3);
        await assertNoGiftEffects(bridge, spies);
        assert.deepEqual(diskSnapshot(files.directory), before);

        if (kind === 'owner') {
            remote.restart();
            remote.append('gift');
            await until(() => bridge.status().privateGiftReceiver.receivedPackets === 4, 'Restarted owner session did not reset polling cursor');
            assertReceiver(bridge, true, 4);
            assert.deepEqual(diskSnapshot(files.directory), before);
        }
        remote.append('chat', chat);
        await until(() => bridge.pendingCount === 1, 'Polling no longer forwards actual chat');
        const actual = (await request(bridge, '/state?after=0')).json();
        assert.equal(actual.events[0].value.comment, chat.comment);
        assert.equal(actual.events[0].value.username, chat.username);
        const count = bridge.status().privateGiftReceiver.receivedPackets;
        await bridge.disconnect();
        remote.append('gift');
        assertReceiver(bridge, false, count);
        assert.equal(remote.calls.includes('/disconnect'), false, 'Game disconnect must not disconnect the remote owner');
        assert.equal(remote.calls.includes('/private-gift-widget'), false, 'Private widget is never relayed to the owner');
    });
}

test('blank endpoint requires the existing loopback bearer token and never advertises a public link', async t => {
    const shared = sharedOwner();
    const bridge = await createBridge({ catalog, sharedOwner: shared.owner });
    t.after(() => bridge.close());
    for (const authorization of [null, 'Bearer wrong-token', 'Basic ' + bridge.token]) {
        assert.equal((await request(bridge, '/private-gift-widget', undefined, authorization)).status, 401);
    }
    assert.equal((await request(bridge, '/private-gift-widget?token=' + bridge.token, undefined, null)).status, 401);
    const initial = await request(bridge, '/private-gift-widget');
    assert.equal(initial.status, 200);
    assert.match(initial.headers.get('content-type'), /^text\/html/);
    assert.equal(initial.headers.get('cache-control'), 'no-store');
    assert.match(initial.headers.get('content-security-policy'), /default-src 'none'/);
    assert.equal(initial.headers.get('referrer-policy'), 'no-referrer');
    assert.equal(initial.text, BLANK_HTML);
    assert.match(initial.text, /background:transparent/);
    assert.match(initial.text, /<body><\/body>/);
    assert.doesNotMatch(initial.text, /script|iframe|\bsrc\s*=|\bhref\s*=|https?:|url\(|username|avatar|giftId|eventId/i);
    await bridge.connect(channel);
    shared.send('gift', forbiddenGift().packet);
    const afterGift = await request(bridge, '/private-gift-widget');
    assert.equal(afterGift.text, initial.text, 'Blank output never reflects receiver state or packets');
    const state = (await request(bridge, '/state?after=0')).json();
    assert.deepEqual(state.status.privateGiftReceiver, { active: true, receivedPackets: 1 });
    const capabilities = await request(bridge, '/capabilities');
    const gifts = await request(bridge, '/gifts');
    for (const text of [JSON.stringify(bridge.status()), capabilities.text, gifts.text]) {
        assert.equal(text.includes('/private-gift-widget'), false);
        assert.equal(text.includes(bridge.token), false);
        assert.equal(text.includes(bridge.url), false);
    }
    assert.equal((await request(bridge, '/private-gift-widget', {})).status, 404);
    assert.equal((await request(bridge, '/widgets/private-gift-widget')).status, 404);
    await bridge.disconnect();
    assert.equal((await request(bridge, '/private-gift-widget')).text, initial.text);
});
