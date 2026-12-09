'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createGameLiveServer } = require('../lib/game-live-server.cjs');
const { createGameLiveClient } = require('../lib/game-live-client.cjs');

async function fixture(t) {
    const subscribers = new Set();
    let status = { status: 'connected', username: 'host', roomId: '73213' };
    const starts = [];
    const server = await createGameLiveServer({
        ensureLive: async name => { starts.push(name); return status; },
        observe: observer => { subscribers.add(observer); return () => subscribers.delete(observer); },
        getStatus: () => status
    });
    t.after(() => server.close());
    const client = createGameLiveClient('host', { url: server.url, token: server.token });
    t.after(() => client.disconnect());
    return {
        client, subscribers, starts, server,
        move(value) {
            status = value;
            for (const observer of subscribers) observer.status(status);
        },
        event(type, value) {
            for (const observer of subscribers) observer.event(type, value, status);
        }
    };
}

test('child consumes the owner once, raw payloads survive and child disconnect keeps the owner', async t => {
    const f = await fixture(t);
    const connected = await Promise.all([f.client.connect(), f.client.connect()]);
    assert.deepEqual(f.starts, ['host']);
    assert.equal(connected[0].roomId, '73213');
    const received = once(f.client, 'gift');
    f.event('gift', { user: { uniqueId: 'viewer' }, msgId: 'unique', repeatCount: 2 });
    assert.deepEqual((await received)[0], { user: { uniqueId: 'viewer' }, msgId: 'unique', repeatCount: 2 });
    f.client.disconnect();
    assert.equal(f.client.isConnected, false);
    for (let attempt = 0; attempt < 20 && f.subscribers.size; attempt++) {
        await new Promise(resolve => setTimeout(resolve, 10));
    }
    assert.equal(f.subscribers.size, 0);
    assert.deepEqual(f.starts, ['host']);
});

test('game reports a changed owner and cannot keep stale room data', async t => {
    const f = await fixture(t);
    await f.client.connect();
    const stopped = once(f.client, 'disconnected');
    f.move({ status: 'connected', username: 'other', roomId: '73214' });
    await stopped;
    assert.equal(f.client.isConnected, false);
    assert.equal(f.subscribers.size, 0);
});

test('wrong bearer and unavailable LIVE are explicit failures', async t => {
    const f = await fixture(t);
    const unauthorized = createGameLiveClient('host', { url: f.server.url, token: 'a'.repeat(64) });
    t.after(() => unauthorized.disconnect());
    await assert.rejects(unauthorized.connect(), /akışı/);
    f.move({ status: 'waiting', username: 'host', reason: 'offline', roomId: '' });
    await assert.rejects(f.client.connect(), /not online/);
    assert.equal(f.client.isConnected, false);
});

test('remote addresses and embedded credentials are rejected', () => {
    const token = 'a'.repeat(64);
    for (const url of ['https://127.0.0.1', 'http://example.com', 'http://name:secret@127.0.0.1']) {
        assert.throws(() => createGameLiveClient('host', { url, token }), /adres/);
    }
});

test('complete real-sized SDK profiles flow across socket backpressure without disconnecting', async t => {
    const f = await fixture(t);
    await f.client.connect();
    const received = once(f.client, 'chat');
    const payload = { content: 'test', user: { badges: 'a'.repeat(256 * 1024) } };
    f.event('chat', payload);
    assert.deepEqual((await received)[0], payload);
    assert.equal(f.client.isConnected, true);
    const next = once(f.client, 'like');
    f.event('like', { count: 3 });
    assert.deepEqual((await next)[0], { count: 3 });
});

test('repeated real disconnect and reconnect releases every old stream slot', async t => {
    const f = await fixture(t);
    for (let cycle = 0; cycle < 6; cycle++) {
        f.move({ status: 'connected', username: 'host', roomId: String(73213 + cycle) });
        await f.client.connect();
        const stopped = once(f.client, 'disconnected');
        f.move({ status: 'disconnected', username: 'host', roomId: '' });
        await stopped;
        await new Promise(resolve => setTimeout(resolve, 10));
        assert.equal(f.subscribers.size, 0);
    }
});

test('desktop broker shares the active account and isolates separately selected accounts', { timeout: 5000 }, async t => {
    const fs = require('node:fs/promises');
    const os = require('node:os');
    const path = require('node:path');
    const { createAccountLiveRouter } = require('../lib/account-live-router.cjs');
    const { publishDesktopLiveBroker } = require('../lib/desktop-live-broker.cjs');
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'tikmng-account-test-'));
    const primaryStatus = { status: 'connected', username: 'host', roomId: '123' };
    const primaryObservers = new Set(), sessions = new Map(), primaryStarts = [];
    const router = createAccountLiveRouter({
        primary: {
            getStatus: () => primaryStatus,
            ensureLive: async name => { primaryStarts.push(name); return primaryStatus; },
            observe: observer => { primaryObservers.add(observer); return () => primaryObservers.delete(observer); }
        },
        createSession({ onStatus, onEvent }) {
            let status, closed = false;
            const session = {
                async ensureStarted(username) {
                    assert.equal(closed, false);
                    if (!status) {
                        status = { status: 'connected', username, roomId: '456' };
                        sessions.set(username, session);
                        onStatus(status);
                    }
                    return status;
                },
                status: () => status,
                close() { closed = true; onStatus({ status: 'disconnected', username: '' }); },
                emit: value => onEvent('gift', value)
            };
            return session;
        }
    });
    router.claimPrimary('host');
    const broker = await publishDesktopLiveBroker({
        appData: root, bindAccount: router.bind, getSelection: () => ({ status: 'connected', username: 'host' })
    });
    const filename = path.join(root, 'TikMnG-Live-Broker', 'endpoint-v1.json');
    const descriptor = JSON.parse(await fs.readFile(filename, 'utf8'));
    const clients = ['Host', 'guest.34', 'Guest.34'].map(name => createGameLiveClient(name, descriptor));
    t.after(async () => {
        clients.forEach(client => client.disconnect());
        await broker.close();
        router.close();
        await assert.rejects(fs.access(filename), { code: 'ENOENT' });
        await fs.rm(root, { recursive: true, force: true });
    });
    const authorization = 'Bearer ' + descriptor.token;
    const selection = descriptor.url + '/selection';
    assert.equal((await fetch(selection)).status, 403);
    assert.deepEqual(await (await fetch(selection, { headers: { authorization } })).json(),
        { status: 'connected', username: 'host' });
    const [host, other, same] = clients;
    assert.deepEqual((await Promise.all(clients.map(client => client.connect()))).map(value => value.roomId),
        ['123', '456', '456']);
    assert.deepEqual(primaryStarts, ['host']);
    assert.deepEqual([...sessions.keys()], ['guest.34']);
    const primaryGifts = [], auxiliaryGifts = [];
    host.on('gift', value => primaryGifts.push(value));
    other.on('gift', value => auxiliaryGifts.push(value));
    const secondGift = once(same, 'gift');
    const firstGift = once(host, 'gift');
    for (const observer of primaryObservers) observer.event('gift', { msgId: 'host-gift' }, primaryStatus);
    sessions.get('guest.34').emit({ msgId: 'aux-gift' });
    await Promise.all([firstGift, secondGift]);
    assert.deepEqual(primaryGifts, [{ msgId: 'host-gift' }]);
    assert.deepEqual(auxiliaryGifts, [{ msgId: 'aux-gift' }]);
    assert.equal(primaryStatus.username, 'host');
    const retired = once(other, 'disconnected');
    router.claimPrimary('guest.34');
    await retired;
    assert.equal(host.isConnected, true);
});
