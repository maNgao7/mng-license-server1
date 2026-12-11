'use strict';

const { EventEmitter } = require('node:events');
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const { createBridge } = require('../../payload/bridge/runtime/lib/server.cjs');
const { createSharedGameEvents } = require('../../payload/bridge/runtime/vendor/shared-game-events.cjs');

const channel = 'fetih_qa';

function gift(id, count, repeatEnd, groupId = '792138901122511122') {
    return { msgId: id, username: 'viewer', giftId: '5655', giftType: 1,
        giftName: 'Gül', diamondCount: 1, groupId, repeatCount: count, repeatEnd };
}

async function request(bridge, route, body) {
    const response = await fetch(bridge.url + route, {
        method: body ? 'POST' : 'GET', headers: {
            Authorization: 'Bearer ' + bridge.token, 'Content-Type': 'application/json'
        }, body: body ? JSON.stringify(body) : undefined
    });
    assert.equal(response.status, 200);
    return response.json();
}

async function assertProgress(bridge, send) {
    send(gift('unkeyed', 1, false, '0'));
    send(gift('first', 1, false));
    const first = await request(bridge, '/state?after=0');
    assert.deepEqual(first.events.map(({ value }) => [value.repeatCount, value.giftCoinValue, value.giftName]), [[1, 1, 'Gül']]);

    send(gift('second', 3, false));
    send(gift('late', 2, false));
    send(gift('finished', 3, true));
    send(gift('finished-replay', 3, true));
    send(gift('finished-extra', 4, true));
    const rest = await request(bridge, '/state?after=1');
    assert.deepEqual(rest.events.map(({ value }) => value.repeatCount), [2, 1]);
    assert.equal(new Set([first.events[0], ...rest.events].map(({ value }) => value.eventId)).size, 3);
}

test('Fetih direct connection credits cumulative gift progress before completion', async t => {
    class MockLive extends EventEmitter {
        isConnected = false;
        async connect() { this.isConnected = true; return { roomId: '792138900000000001' }; }
        disconnect() { this.isConnected = false; }
    }
    const connection = new MockLive();
    const bridge = await createBridge({ detectOwner: async () => [], createConnection: async () => connection });
    t.after(() => bridge.close());
    await request(bridge, '/connect', { username: channel });
    for (let attempt = 0; bridge.status().status !== 'connected' && attempt < 40; attempt++) await delay(10);
    assert.equal(bridge.status().status, 'connected');
    await assertProgress(bridge, payload => connection.emit('gift', payload));
});

test('Fetih shared launcher credits progress and completion as one cumulative gift', async t => {
    const bus = createSharedGameEvents();
    const bridge = await createBridge({ sharedOwner: { subscribeSharedEvents: bus.subscribe,
        ensureLive: () => assert.fail('A second LIVE connection must not open'), getChannel: () => channel,
        getStatus: () => ({ username: channel, status: 'connected' }) } });
    t.after(async () => { await bridge.close(); bus.close(); });
    await request(bridge, '/connect', { username: channel });
    await assertProgress(bridge, payload => bus.publish(payload.repeatEnd ? 'gift' : 'forza-gift-progress',
        payload, { channel, source: 'live' }));
});

test('Fetih launcher adapter sends progress into the game relay before the combo ends', async t => {
    const { createLauncherOwner } = require('../../payload/bridge/runtime/owner-helper.cjs');
    const runtime = require('node:path').resolve(__dirname, '../../payload/bridge/runtime');
    const bus = createSharedGameEvents();
    const adapter = await createLauncherOwner({ catalogDirectory: runtime + '/gift-assets',
        subscribeSharedEvents: bus.subscribe, ensureLive: () => assert.fail('Connection must be reused'),
        getChannel: () => channel, getStatus: () => ({ username: channel, status: 'connected' }) });
    const bridge = await createBridge({ owner: { kind: 'owner', url: adapter.url, token: adapter.token },
        createConnection: () => assert.fail('Game must use the shared owner') });
    t.after(async () => { await bridge.close(); await adapter.close(); bus.close(); });
    await request(bridge, '/connect', { username: channel });

    const progress = gift('relay-start', 2, false);
    delete progress.diamondCount;
    progress.coins = 2;
    bus.publish('forza-gift-progress', progress, { channel, source: 'live' });
    for (let attempt = 0; bridge.pendingCount < 1 && attempt < 60; attempt++) await delay(10);
    assert.deepEqual((await request(bridge, '/state?after=0')).events.map(({ value }) =>
        [value.repeatCount, value.giftCoinValue]), [[2, 1]]);

    bus.publish('gift', gift('relay-final', 2, true), { channel, source: 'live' });
    bus.publish('gift', gift('relay-extra', 3, true), { channel, source: 'live' });
    for (let attempt = 0; bridge.pendingCount < 2 && attempt < 60; attempt++) await delay(10);
    assert.deepEqual((await request(bridge, '/state?after=1')).events.map(({ value }) =>
        [value.repeatCount, value.giftCoinValue]), [[1, 1]]);
});
