'use strict';
// No accounts, SDK, network or saved configuration. The owner/broker use the
// same public entry points as the Launcher; only the transport and clock vary.
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createLiveSession } = require('../lib/live-session.cjs');
const { createSharedLiveConnection } = require('../lib/shared-live-connection.cjs');
const roomId = '7560000000000000001';
const flush = () => new Promise(setImmediate);
function deferred() {
    let resolve;
    const promise = new Promise(done => { resolve = done; });
    return { promise, resolve };
}
function fixture(t, initial = 2) {
    const jobs = new Map(), statuses = [], events = [], observers = new Set();
    let time = 1800000000000, serial = 0, response = { data: { status: initial } }, connects = 0, probes = 0;
    const connection = Object.assign(new EventEmitter(), {
        isConnected: false,
        async connect() { connects++; this.isConnected = true; return { roomId, isConnected: true }; },
        disconnect() { this.isConnected = false; },
        async fetchRoomInfo(id) { assert.equal(id, roomId); probes++; if (response instanceof Error) throw response; return response; }
    });
    const session = createLiveSession({
        clock: () => time, random: () => 0.5,
        timers: { setTimeout(fn, ms) { const id = ++serial; jobs.set(id, { fn, at: time + ms }); return id; }, clearTimeout(id) { jobs.delete(id); } },
        createConnection: async () => connection,
        onStatus(status) { statuses.push(status); for (const observer of [...observers]) observer.status(status); },
        onEvent(type, data) { events.push(type); for (const observer of [...observers]) observer.event(type, data, session.status()); }
    });
    t.after(() => { session.close(); assert.equal(jobs.size, 0); });
    return { session, connection, statuses, events, observers,
        connects: () => connects, probes: () => probes,
        respond(value) { response = value; },
        async advance(ms) {
            const target = time + ms;
            for (;;) {
                const next = [...jobs].filter(([, job]) => job.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
                if (!next) break;
                time = next[1].at; jobs.delete(next[0]); next[1].fn(); await flush();
            }
            time = target; await flush();
        }
    };
}
for (const status of [4, '4']) test(`transport plus old room cannot establish LIVE with room status ${JSON.stringify(status)}`, async t => {
    const h = fixture(t, status);
    const result = await h.session.start('fixture_host');
    assert.equal(result.status, 'waiting'); assert.equal(result.reason, 'offline'); assert.equal(result.roomId, '');
    assert.equal(h.statuses.some(value => value.status === 'connected'), false);
    assert.equal(h.connection.isConnected, false); assert.equal(h.connects(), 1);
});
for (const status of [undefined, 0, 1, 'unknown']) test(`unverified room status ${JSON.stringify(status)} cannot claim LIVE`, async t => {
    const h = fixture(t); h.respond({ data: { status } });
    const result = await h.session.start('fixture_host');
    assert.equal(result.status, 'error'); assert.equal(result.reason, 'unverified-live');
    assert.equal(h.statuses.some(value => value.status === 'connected'), false);
});
test('connection and actions wait for positive room verification; lack of events is not offline', async t => {
    const h = fixture(t), pending = deferred(); h.respond(pending.promise);
    const started = h.session.start('fixture_host'); await flush();
    assert.equal(h.session.status().status, 'connecting');
    h.connection.emit('like', { likeCount: 1 }); assert.deepEqual(h.events, []);
    pending.resolve({ data: { status: '2' } }); assert.equal((await started).status, 'connected');
    await h.advance(10000); assert.equal(h.session.status().status, 'connected');
    assert.equal(h.connects(), 1); assert.equal(h.probes(), 2);
});
test('health verification ends a stale socket and notifies the shared owner without a second connection', async t => {
    const h = fixture(t); await h.session.start('fixture_host');
    const shared = createSharedLiveConnection('fixture_host', {
        ensureLive: name => h.session.ensureStarted(name), getStatus: h.session.status,
        observe(observer) { h.observers.add(observer); return () => h.observers.delete(observer); }
    });
    t.after(() => shared.disconnect()); await shared.connect();
    let ends = 0; shared.on('streamEnd', () => ends++);
    h.respond({ data: { status: '4' } }); assert.equal(h.connection.isConnected, true);
    await h.advance(10000);
    assert.equal(h.session.status().status, 'waiting'); assert.equal(h.session.status().reason, 'stream-ended');
    assert.equal(shared.isConnected, false); assert.equal(ends, 1); assert.equal(h.connects(), 1);
    h.connection.emit('gift', { giftId: 1 }); assert.deepEqual(h.events, []);
});
test('failed or hung verification clears connected; failure is not evidence the broadcaster is offline', async t => {
    const h = fixture(t); await h.session.start('fixture_host');
    h.respond(new Error('room verification failed')); await h.advance(10000);
    assert.equal(h.session.status().status, 'error'); assert.notEqual(h.session.status().reason, 'offline');
    h.respond({ data: { status: 2 } }); await h.session.start('fixture_host');
    const pending = deferred(); h.respond(pending.promise); await h.advance(10000); await h.advance(5000);
    assert.equal(h.session.status().status, 'error'); assert.equal(h.session.status().reason, 'timeout');
    pending.resolve({ data: { status: 2 } }); await flush(); assert.equal(h.session.status().status, 'error');
});
test('stop and streamEnd cannot be overwritten by late room verification', async t => {
    for (const end of ['stop', 'streamEnd']) {
        const h = fixture(t), pending = deferred(); h.respond(pending.promise);
        const started = h.session.start('fixture_host'); await flush();
        if (end === 'stop') h.session.stop(); else h.connection.emit('streamEnd');
        const result = await started;
        pending.resolve({ data: { status: 2 } }); await flush();
        assert.equal(h.session.status().status, result.status);
        assert.equal(h.statuses.some(value => value.status === 'connected'), false);
    }
});
test('room info for another room is never accepted as this session', async t => {
    const h = fixture(t); h.respond({ data: { status: 2, id_str: '7560000000000000002' } });
    const result = await h.session.start('fixture_host');
    assert.equal(result.status, 'error'); assert.equal(result.reason, 'invalid-room');
    assert.equal(h.statuses.some(value => value.status === 'connected'), false);
});
