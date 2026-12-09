'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createLiveSession } = require('../lib/live-session.cjs');

const flush = () => new Promise(resolve => setImmediate(resolve));
const ROOM_ID = '7381234567890123456';
const EVENTS = {
    CHAT: 'chat', GIFT: 'gift', LIKE: 'like', FOLLOW: 'follow', SHARE: 'share',
    MEMBER: 'member', ROOM_USER: 'roomUser', SOCIAL: 'social', STREAM_END: 'streamEnd',
    SUB_NOTIFY: 'subNotify'
};

test('launcher can finish slow room discovery without being retired at the old 25-second deadline', async t => {
    const pending = deferred();
    const f = fixture(t, { connectTimeoutMs: 60000, createConnection: () => new FakeConnection(() => pending.promise) });
    const first = f.session.start('host');
    await f.time.advance(30000);
    assert.equal(f.session.status().status, 'connecting');
    pending.resolve({ roomId: ROOM_ID, isConnected: true });
    assert.equal((await first).status, 'connected');
    assert.equal(f.connections.length, 1);
});

test('wrapped SDK room errors expose DNS diagnostics and recover on a fresh attempt', async t => {
    const error = Object.assign(new Error('all sources failed PRIVATE'), {
        config: { routeId: 'fetchRoomIdRoute', requestErrs: [
            Object.assign(new Error('lookup PRIVATE'), { code: 'ENOTFOUND' }),
            Object.assign(new Error('lookup PRIVATE'), { code: 'EAI_AGAIN' })
        ] }
    });
    let count = 0;
    const f = fixture(t, { createConnection: () => new FakeConnection(() => {
        if (++count === 1) throw error;
        return { roomId: ROOM_ID, isConnected: true };
    }) });
    const failed = await f.session.start('host');
    assert.equal(failed.reason, 'dns');
    assert.ok(failed.diagnostic.codes.includes('ENOTFOUND'));
    failed.diagnostic.codes.push('PRIVATE');
    assert.equal(JSON.stringify(f.session.status()).includes('PRIVATE'), false);
    await f.time.advance(2000);
    assert.equal(f.session.status().status, 'connected');
    assert.equal(f.session.status().diagnostic, null);
});

test('service rate limiting waits instead of immediately retrying every two seconds', async t => {
    const f = fixture(t, { createConnection: () => new FakeConnection(() => { throw new Error('429 rate limit'); }) });
    const failed = await f.session.start('host');
    assert.equal(failed.reason, 'rate-limit');
    assert.ok(failed.nextRetryAt - f.time.now() >= 30000);
    await f.time.advance(25000);
    assert.equal(f.connections.length, 1);
});

test('repeated rejected WebSocket handshakes do not continuously spend signing requests, and recover automatically', async t => {
    let attempts = 0;
    const rejection = Object.assign(new Error('WebSocket handshake rejected'), {
        stage: 'websocket', statusCode: 200, code: 'ERR_LIVE_WS_REJECTED',
        handshakeStatus: 417, handshakeReason: 'illegal-app-id'
    });
    const f = fixture(t, { createConnection: () => new FakeConnection(() => {
        if (++attempts <= 3) throw rejection;
        return { roomId: ROOM_ID, isConnected: true };
    }) });
    await f.session.start('host');
    await f.time.advance(2000);
    await f.time.advance(4000);
    assert.equal(attempts, 3);
    assert.equal(f.session.status().nextRetryAt - f.time.now(), 300000);
    assert.equal(f.session.status().diagnostic.handshakeReason, 'illegal-app-id');
    const retryAt = f.session.status().nextRetryAt;
    await f.session.start('@HOST');
    assert.equal(attempts, 3, 'explicit reconnect respects the same account recovery pause');
    assert.equal(f.session.status().nextRetryAt, retryAt);
    await f.time.advance(299999);
    assert.equal(attempts, 3);
    await f.time.advance(1);
    assert.equal(attempts, 4);
    assert.equal(f.session.status().status, 'connected');
});

function deferred() {
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    return { promise, resolve, reject };
}

class ControlledTimers {
    constructor() { this.time = 1700000000000; this.next = 0; this.pending = new Map(); }
    now() { return this.time; }
    setTimeout(callback, delay) {
        const id = this.next++;
        this.pending.set(id, { callback, at: this.time + delay });
        return id;
    }
    clearTimeout(id) { this.pending.delete(id); }
    async advance(ms) {
        const target = this.time + ms;
        for (;;) {
            const due = [...this.pending].filter(([, timer]) => timer.at <= target)
                .sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
            if (!due) break;
            this.time = due[1].at;
            this.pending.delete(due[0]);
            due[1].callback();
            await flush();
        }
        this.time = target;
        await flush();
    }
}

class FakeConnection extends EventEmitter {
    constructor(connectImpl = () => ({ roomId: ROOM_ID, isConnected: true })) {
        super();
        this.connectImpl = connectImpl;
        this.isConnected = false;
        this.connectCalls = this.disconnectCalls = this.terminateCalls = 0;
        this.wsClient = { terminate: () => { this.terminateCalls++; } };
    }
    connect() {
        this.connectCalls++;
        return Promise.resolve(this.connectImpl()).then(result => {
            this.isConnected = result?.isConnected !== false;
            return result;
        });
    }
    disconnect() {
        this.disconnectCalls++;
        this.isConnected = false;
        this.emit('disconnected', { code: 1000 });
        return Promise.resolve();
    }
}

function fixture(t, options = {}) {
    const time = new ControlledTimers();
    const statuses = [], received = [], calls = [], connections = [];
    const session = createLiveSession({
        clock: time, timers: time, random: () => 0.5, events: EVENTS,
        ...options,
        createConnection: async username => {
            calls.push(username);
            const connection = options.createConnection ? await options.createConnection(username) : new FakeConnection();
            connections.push(connection);
            return connection;
        },
        onStatus: snapshot => { statuses.push(snapshot); return options.onStatus?.(snapshot); },
        onEvent: (type, payload) => { received.push({ type, payload }); return options.onEvent?.(type, payload); }
    });
    t.after(async () => { session.close(); await flush(); assert.equal(time.pending.size, 0); });
    return { session, time, statuses, received, calls, connections };
}

test('contract exposes independent status snapshots without importing the SDK', t => {
    assert.throws(() => createLiveSession(), /createConnection/);
    const f = fixture(t);
    assert.deepEqual(Object.keys(f.session).sort(), ['close', 'ensureStarted', 'start', 'status', 'stop']);
    const snapshot = f.session.status();
    assert.deepEqual(snapshot, {
        status: 'disconnected', reason: 'idle', username: '', roomId: '', attempt: 0,
        lastConnectedAt: null, lastEventAt: null, nextRetryAt: null,
        message: 'Yay\u0131nc\u0131 hesab\u0131 bekleniyor.'
    });
    snapshot.status = 'connected';
    assert.equal(f.session.status().status, 'disconnected');
    assert.equal(f.time.pending.size, 0);
});

test('connected room seeds the exact host ID and highest-quality portrait after session setup', async t => {
    const connection = new FakeConnection();
    const ownerId = '7381234567890123459';
    connection.roomInfo = { data: { owner_user_id_str: ownerId, owner: {
        id: Number(ownerId), id_str: ownerId, nickname: 'Host',
        avatar_large: { url_list: ['https://images.example/large.webp'] },
        avatar_thumb: { url_list: ['https://images.example/small.webp'] }
    } } };
    const order = [];
    const f = fixture(t, { createConnection: () => connection,
        onStatus: value => { if (value.status === 'connected') order.push('connected'); },
        onEvent: type => order.push(type)
    });
    await f.session.start('test.host');
    assert.deepEqual(order, ['connected', 'pk']);
    assert.deepEqual(f.received[0], { type: 'pk', payload: { profileUsers: [
        { userId: ownerId, displayId: 'test.host',
            nickName: 'Host', avatarLarge: { urlList: ['https://images.example/large.webp'] } }
    ] } });
});

test('initial SDK data restores only PK packets from the room verified by connect', async t => {
    const pending = deferred(), connection = new FakeConnection(() => pending.promise), order = [];
    const f = fixture(t, { createConnection: () => connection,
        onStatus: value => { if (value.status === 'connected' && value.lastEventAt === null) order.push('connected'); },
        onEvent: (type, packet) => order.push(packet.common.msgId)
    });
    const start = f.session.start('test.host');
    await flush();
    const packet = (msgId, roomId = ROOM_ID) => ({ common: { msgId, roomId } });
    connection.emit('linkMicBattleTask', packet('config'));
    connection.emit('gift', packet('old-gift'));
    connection.emit('chat', packet('old-chat'));
    connection.emit('linkMicBattleTask', packet('other-room', '111'));
    const glove = packet('glove');
    glove.common.method = 'WebcastLinkMicBattleItemCard';
    connection.emit('linkMicBattleItemCard', glove);
    connection.emit('linkMicBattle', packet('roster'));
    assert.deepEqual(order, []);
    pending.resolve({ roomId: ROOM_ID, isConnected: true });
    await start;
    assert.deepEqual(order, ['connected', 'config', 'roster', 'glove']);
    connection.emit('gift', packet('live-gift'));
    assert.deepEqual(order, ['connected', 'config', 'roster', 'glove', 'live-gift']);
});

test('entering a username, loading the SDK and SDK connected events cannot assert connected', async t => {
    const factory = deferred(), connected = deferred();
    const connection = new FakeConnection(() => connected.promise);
    const f = fixture(t, { createConnection: () => factory.promise });
    const result = f.session.start('  @Test.Host  ');
    assert.equal(f.session.status().status, 'connecting');
    assert.equal(f.session.status().username, 'Test.Host');
    assert.equal(f.session.status().attempt, 1);
    assert.equal(f.session.status().lastConnectedAt, null);
    factory.resolve(connection);
    await flush();
    connection.emit('connected', { roomId: ROOM_ID });
    connection.emit('websocketConnected', {});
    connection.emit('chat', { comment: 'too early' });
    assert.equal(f.session.status().status, 'connecting');
    assert.equal(f.received.length, 0);
    connected.resolve({ roomId: ROOM_ID, isConnected: true });
    const snapshot = await result;
    assert.equal(snapshot.status, 'connected');
    assert.equal(snapshot.roomId, ROOM_ID);
    assert.equal(snapshot.lastConnectedAt, f.time.now());
    assert.equal(snapshot.nextRetryAt, null);
    assert.deepEqual(f.calls, ['Test.Host']);
    assert.deepEqual(f.statuses.map(value => value.status), ['connecting', 'connected']);
});

test('missing, malformed, unsafe and zero room IDs never become connected', async t => {
    for (const value of [undefined, null, {}, { roomId: '' }, { roomId: '   ' }, { roomId: '0' },
        { roomId: '000' }, { roomId: 0 }, { roomId: -1 }, { roomId: true },
        { roomId: 'invalid' }, { roomId: '123?signApiKey=SECRET' }, { roomId: {} },
        { roomId: 1.5 }, { roomId: Infinity }, { roomId: Number(ROOM_ID) },
        { roomId: ROOM_ID, isConnected: false }]) {
        await t.test(String(value?.roomId), async sub => {
            const connection = new FakeConnection(() => value);
            const f = fixture(sub, { createConnection: () => connection });
            const snapshot = await f.session.start('host');
            assert.equal(snapshot.status, 'error');
            assert.equal(snapshot.reason, 'invalid-room');
            assert.equal(snapshot.roomId, '');
            assert.equal(snapshot.lastConnectedAt, null);
            assert.equal(snapshot.nextRetryAt, f.time.now() + 2000);
            assert.equal(f.statuses.some(item => item.status === 'connected'), false);
            assert.ok(connection.disconnectCalls >= 1);
        });
    }
});

test('safe numeric, bigint and string room IDs are preserved as decimal strings', async t => {
    for (const roomId of [123, 7381234567890123456n, ROOM_ID]) await t.test(String(roomId), async sub => {
        const f = fixture(sub, { createConnection: () => new FakeConnection(() => ({ roomId })) });
        assert.equal((await f.session.start('host')).roomId, String(roomId));
    });
});

test('a false documented isConnected getter vetoes a successful-looking connect result', async t => {
    const connection = new FakeConnection();
    connection.connect = async () => ({ roomId: ROOM_ID, isConnected: true });
    const f = fixture(t, { createConnection: () => connection });
    assert.equal((await f.session.start('host')).reason, 'invalid-room');
});

test('empty and invalid usernames do not invoke the factory or echo untrusted input', async t => {
    const f = fixture(t);
    for (const username of ['', ' ', '@', null, undefined, {}, 'bad name', 'https://user:SECRET@host/live', 'host?token=SECRET']) {
        const snapshot = await f.session.start(username);
        assert.equal(snapshot.status, 'disconnected');
        assert.equal(snapshot.username, '');
        assert.equal(JSON.stringify(snapshot).includes('SECRET'), false);
        assert.equal(f.time.pending.size, 0);
    }
    assert.equal(f.calls.length, 0);
});

test('SDK event names map to normalized types while payload objects and viewer counts remain raw', async t => {
    const custom = { ...EVENTS, CHAT: 'sdk-chat', ROOM_USER: 'sdk-room-users' };
    const f = fixture(t, { events: custom });
    await f.session.start('host');
    const connection = f.connections[0];
    const entries = [
        ['sdk-chat', 'chat'], ['gift', 'gift'], ['like', 'like'], ['follow', 'follow'],
        ['share', 'share'], ['member', 'member'], ['subscribe', 'subscribe'],
        ['subNotify', 'subscribe'], ['sdk-room-users', 'viewer']
    ];
    const payloads = entries.map(([event], index) => ({ event, user: { uniqueId: 'viewer' }, viewerCount: index === 8 ? 0 : 12 }));
    await f.time.advance(500);
    entries.forEach(([event], index) => connection.emit(event, payloads[index]));
    assert.deepEqual(f.received.map(item => item.type), entries.map(([, type]) => type));
    f.received.forEach((item, index) => assert.equal(item.payload, payloads[index]));
    assert.equal(f.received.at(-1).payload.viewerCount, 0);
    assert.equal(f.session.status().lastEventAt, f.time.now());
    assert.equal(f.statuses.at(-1).lastEventAt, f.time.now());
    assert.equal(f.session.status().lastConnectedAt, f.time.now() - 500);
    for (const payload of [undefined, null, [], 'text', 1]) connection.emit('sdk-chat', payload);
    connection.emit('unknown', {});
    assert.equal(f.received.length, entries.length);
});

test('social legacy labels and SDK display keys become follow/share only', async t => {
    const f = fixture(t);
    await f.session.start('host');
    const payloads = [
        { label: 'follow' }, { displayType: 'share' }, { event: 'takip' },
        { common: { displayText: { key: 'pm_mt_guidance_share' } } },
        { common: { displayText: { key: 'pm_main_follow_message' } } }
    ];
    for (const payload of payloads) f.connections[0].emit('social', payload);
    f.connections[0].emit('social', { label: 'unknown' });
    assert.deepEqual(f.received.map(item => item.type), ['follow', 'share', 'follow', 'share', 'follow']);
    f.received.forEach((item, index) => assert.equal(item.payload, payloads[index]));
});

test('native battle-item-card listener forwards raw PK packets and retires with its session', async t => {
    const f = fixture(t, { events: { ...EVENTS, LINK_MIC_BATTLE_ITEM_CARD: 'sdk-item-card' } });
    await f.session.start('first');
    const connection = f.connections[0], payload = { common: { method: 'WebcastLinkMicBattleItemCard' }, battleId: '900', msgType: 12 };
    connection.emit('sdk-item-card', payload);
    assert.deepEqual(f.received.map(row => row.type), ['pk']);
    assert.equal(f.received[0].payload, payload);
    for (const bad of [null, undefined, [], 'glove']) connection.emit('sdk-item-card', bad);
    assert.equal(f.received.length, 1);
    await f.session.start('second');
    connection.emit('sdk-item-card', payload);
    assert.equal(f.received.length, 1);
    assert.equal(connection.listenerCount('sdk-item-card'), 0);
    f.connections[1].emit('sdk-item-card', payload);
    assert.equal(f.received.length, 2);
    f.session.stop();
    f.connections[1].emit('sdk-item-card', payload);
    assert.equal(f.received.length, 2);
});

test('native item-card fallback matches the pinned SDK event name without extra polling', async t => {
    const f = fixture(t);
    await f.session.start('host');
    const timersBefore = f.time.pending.size;
    f.connections[0].emit('linkMicBattleItemCard', { battleId: '900', msgType: 12 });
    assert.equal(f.received[0].type, 'pk');
    assert.equal(f.time.pending.size, timersBefore);
});

test('native bonus tasks use the existing publisher and retire when its account changes', async t => {
    const f=fixture(t,{events:{...EVENTS,LINK_MIC_BATTLE_TASK:'sdk-battle-task'}});
    await f.session.start('host');
    const first=f.connections[0], before=f.time.pending.size;
    const payload={common:{method:'WebcastLinkmicBattleTaskMessage',msgId:'task-1'},battleId:'900',taskMessageType:2};
    first.emit('sdk-battle-task',payload);
    assert.equal(f.received.length,1);assert.equal(f.received[0].type,'pk');assert.equal(f.received[0].payload,payload);
    assert.equal(f.time.pending.size,before);assert.equal(f.connections.length,1);
    await f.session.start('second');first.emit('sdk-battle-task',payload);
    assert.equal(first.listenerCount('sdk-battle-task'),0);assert.equal(f.received.length,1);
    f.connections[1].emit('sdk-battle-task',payload);assert.equal(f.received.length,2);
    f.session.stop();f.connections[1].emit('sdk-battle-task',payload);assert.equal(f.received.length,2);
});

test('bonus task fallback forwards unmodified native config and settlement packets', async t => {
    const f=fixture(t);await f.session.start('host');
    const packet={common:{method:'WebcastLinkmicBattleTaskMessage'},battleId:'900',taskMessageType:0,start:{config:{rewardConfig:{duration:45,rewardMultiple:3}}}};
    f.connections[0].emit('linkMicBattleTask',packet);
    assert.equal(f.received[0].type,'pk');assert.equal(f.received[0].payload,packet);
});

test('streak progress is suppressed for legacy and current SDK gift types', async t => {
    const f = fixture(t);
    await f.session.start('host');
    const flags = [false, 0, '0', 'false', undefined, null, true, 1, '1', 'true'];
    for (const gift of [{ giftType: 1 }, { giftType: '1' }, { giftDetails: { giftType: 1 } }, { extendedGiftInfo: { giftType: 1 } }]) {
        for (const repeatEnd of flags) f.connections[0].emit('gift', { ...gift, repeatEnd });
    }
    assert.equal(f.received.length, 16);
    assert.ok(f.received.every(item => [true, 1, '1', 'true'].includes(item.payload.repeatEnd)));
    f.connections[0].emit('gift', { giftDetails: { giftType: 2 }, repeatEnd: false });
    assert.equal(f.received.length, 17);
});

test('nested SDK offline errors enter waiting and repeat near 10 seconds', async t => {
    class UserOfflineError extends Error {}
    const f = fixture(t, { createConnection: () => new FakeConnection(function () {
        const exception = new UserOfflineError("The requested user isn't online :(");
        this.emit('error', { info: 'Error while connecting', exception });
        return Promise.reject(exception);
    }) });
    const first = await f.session.start('host');
    assert.equal(first.status, 'waiting');
    assert.equal(first.reason, 'offline');
    assert.equal(first.nextRetryAt, f.time.now() + 10000);
    assert.equal(f.time.pending.size, 1);
    await f.time.advance(9999);
    assert.equal(f.calls.length, 1);
    await f.time.advance(1);
    assert.equal(f.calls.length, 2);
    assert.equal(f.session.status().attempt, 2);
    assert.equal(f.session.status().nextRetryAt, f.time.now() + 10000);
    assert.equal(f.statuses.filter(item => item.status === 'waiting').length, 2);
});

test('SDK loading failures retry with a sanitized explicit reason and can recover', async t => {
    let count = 0;
    const f = fixture(t, { createConnection: () => {
        if (++count === 1) throw new Error('ERR_MODULE_NOT_FOUND signApiKey=SECRET');
        return new FakeConnection();
    } });
    const failed = await f.session.start('host');
    assert.equal(failed.status, 'error');
    assert.equal(failed.reason, 'sdk-load');
    assert.match(failed.message, /mod\u00fcl\u00fc/);
    assert.equal(JSON.stringify(f.statuses).includes('SECRET'), false);
    await f.time.advance(2000);
    assert.equal(f.session.status().status, 'connected');
    assert.equal(f.session.status().attempt, 2);
});

test('factories returning no SDK connection retry instead of silently returning', async t => {
    const f = fixture(t, { createConnection: () => undefined });
    assert.equal((await f.session.start('host')).reason, 'invalid-connection');
    await f.time.advance(2000);
    assert.equal(f.calls.length, 2);
    assert.equal(f.session.status().reason, 'invalid-connection');
});

test('transient failures back off exponentially and cap the jittered delay at 60 seconds', async t => {
    const f = fixture(t, { createConnection: () => new FakeConnection(() => { throw new Error('ECONNRESET'); }) });
    await f.session.start('host');
    for (const delay of [2000, 4000, 8000, 16000, 32000, 60000, 60000]) {
        assert.equal(f.session.status().reason, 'network');
        assert.equal(f.session.status().nextRetryAt - f.time.now(), delay);
        assert.equal(f.time.pending.size, 1);
        await f.time.advance(delay);
    }
    assert.equal(f.calls.length, 8);
});

test('jitter changes retry delays within bounds for offline and transient failures', async t => {
    for (const [sample, offline, expected] of [[0, false, 1600], [1, false, 2400], [0, true, 8000], [1, true, 12000]]) {
        await t.test(`${sample}/${offline}`, async sub => {
            const f = fixture(sub, { random: () => sample,
                createConnection: () => new FakeConnection(() => { throw new Error(offline ? 'not live' : 'ECONNRESET'); }) });
            const snapshot = await f.session.start('host');
            assert.equal(snapshot.nextRetryAt - f.time.now(), expected);
            for (let i = 0; i < 7; i++) {
                const delay = f.session.status().nextRetryAt - f.time.now();
                assert.ok(delay > 0 && delay <= 60000);
                await f.time.advance(delay);
            }
        });
    }
});

test('errors expose useful allowlisted reasons without exception text or credentials', async t => {
    for (const [message, reason] of [
        ['401 Authorization: Bearer PRIVATE-TOKEN', 'auth'],
        ['429 rate limit apiKey=PRIVATE-TOKEN', 'rate-limit'],
        ['ETIMEDOUT https://user:PRIVATE-TOKEN@server/', 'timeout'],
        ['ECONNREFUSED Cookie: sessionid=PRIVATE-TOKEN', 'network'],
        ['unrecognized failure PRIVATE-TOKEN', 'connection']
    ]) await t.test(reason, async sub => {
        const f = fixture(sub, { createConnection: () => new FakeConnection(() => { throw new Error(message); }) });
        const snapshot = await f.session.start('host');
        assert.equal(snapshot.reason, reason);
        assert.equal(JSON.stringify(f.statuses).includes('PRIVATE-TOKEN'), false);
        assert.match(snapshot.message, /yeniden denenecek/);
        assert.equal(Object.hasOwn(snapshot, 'error'), false);
    });
});

test('25-second connect timeout aborts the old transport and ignores its late success and errors', async t => {
    const pending = deferred();
    const old = new FakeConnection(() => pending.promise);
    let count = 0;
    const f = fixture(t, { createConnection: () => ++count === 1 ? old : new FakeConnection() });
    const first = f.session.start('host');
    await flush();
    await f.time.advance(24999);
    assert.equal(f.session.status().status, 'connecting');
    await f.time.advance(1);
    assert.equal((await first).reason, 'timeout');
    assert.equal(old.disconnectCalls, 1);
    assert.equal(old.terminateCalls, 1);
    assert.equal(f.time.pending.size, 1);
    await f.time.advance(2000);
    const active = f.session.status();
    pending.resolve({ roomId: '999', isConnected: true });
    await flush();
    assert.ok(old.disconnectCalls >= 2);
    assert.equal(old.isConnected, false);
    assert.doesNotThrow(() => old.emit('error', new Error('late PRIVATE-TOKEN')));
    old.emit('streamEnd', {});
    old.emit('chat', { comment: 'stale' });
    assert.deepEqual(f.session.status(), active);
    assert.equal(f.received.length, 0);
    assert.equal(f.calls.length, 2);
});

test('25-second deadline also covers SDK loading and disposes factories resolving after timeout', async t => {
    const factory = deferred();
    const f = fixture(t, { createConnection: () => factory.promise });
    const result = f.session.start('host');
    await f.time.advance(25000);
    assert.equal((await result).reason, 'timeout');
    const late = new FakeConnection();
    factory.resolve(late);
    await flush();
    assert.equal(late.connectCalls, 0);
    assert.equal(late.disconnectCalls, 1);
    assert.equal(f.session.status().reason, 'timeout');
});

test('streamEnd/disconnected pairs schedule exactly one reconnect in either order', async t => {
    for (const first of ['streamEnd', 'disconnected']) await t.test(first, async sub => {
        const f = fixture(sub);
        await f.session.start('host');
        const connection = f.connections[0];
        connection.emit(first, {});
        const snapshot = f.session.status();
        connection.emit(first === 'streamEnd' ? 'disconnected' : 'streamEnd', {});
        connection.emit('error', new Error('also failed'));
        assert.deepEqual(f.session.status(), snapshot);
        assert.equal(snapshot.reason, first === 'streamEnd' ? 'stream-ended' : 'disconnected');
        assert.equal(snapshot.status, first === 'streamEnd' ? 'waiting' : 'error');
        assert.equal(f.time.pending.size, 1);
        assert.equal(connection.disconnectCalls, 1);
        await f.time.advance(snapshot.nextRetryAt - f.time.now());
        assert.equal(f.calls.length, 2);
        assert.equal(f.session.status().status, 'connected');
        assert.equal(f.session.status().attempt, 2);
    });
});

test('error event, disconnect and rejected connect promise count as one failed attempt', async t => {
    const pending = deferred();
    const connection = new FakeConnection(() => pending.promise);
    const f = fixture(t, { createConnection: () => connection });
    const first = f.session.start('host');
    await flush();
    connection.emit('error', { exception: new Error('ECONNRESET') });
    connection.emit('disconnected', {});
    connection.emit('streamEnd', {});
    pending.reject(new Error('ECONNRESET again'));
    await flush();
    assert.equal((await first).reason, 'network');
    assert.equal(f.statuses.filter(item => item.status === 'error').length, 1);
    assert.equal(f.session.status().nextRetryAt - f.time.now(), 2000);
    assert.equal(f.time.pending.size, 1);
});

test('a quiet connected stream stays connected; only actual SDK state triggers health recovery', async t => {
    const f = fixture(t);
    await f.session.start('host');
    const connectedAt = f.session.status().lastConnectedAt;
    await f.time.advance(600000);
    assert.equal(f.session.status().status, 'connected');
    assert.equal(f.session.status().lastEventAt, null);
    assert.equal(f.session.status().lastConnectedAt, connectedAt);
    assert.equal(f.calls.length, 1);
    f.connections[0].isConnected = false;
    await f.time.advance(10000);
    assert.equal(f.session.status().reason, 'disconnected');
    await f.time.advance(2000);
    assert.equal(f.session.status().status, 'connected');
    assert.equal(f.calls.length, 2);
});

test('health checks do not invent a missing SDK connectivity flag or rely on getState', async t => {
    const f = fixture(t);
    await f.session.start('host');
    delete f.connections[0].isConnected;
    f.connections[0].getState = () => { throw new Error('must not call'); };
    await f.time.advance(120000);
    assert.equal(f.session.status().status, 'connected');
    assert.equal(f.calls.length, 1);
});

test('timestamps survive automatic retries and reset when the user starts another account', async t => {
    const f = fixture(t);
    await f.session.start('first');
    const lastConnectedAt = f.time.now();
    await f.time.advance(100);
    f.connections[0].emit('chat', { comment: 'hello' });
    const lastEventAt = f.time.now();
    f.connections[0].emit('disconnected', {});
    assert.equal(f.session.status().lastConnectedAt, lastConnectedAt);
    assert.equal(f.session.status().lastEventAt, lastEventAt);
    await f.time.advance(2000);
    assert.equal(f.session.status().lastConnectedAt, f.time.now());
    assert.equal(f.session.status().lastEventAt, lastEventAt);
    const next = f.session.start('second');
    assert.equal(f.session.status().lastConnectedAt, null);
    assert.equal(f.session.status().lastEventAt, null);
    await next;
    assert.equal(f.session.status().attempt, 1);
});

test('success and offline waiting reset transient backoff', async t => {
    const f = fixture(t);
    await f.session.start('host');
    f.connections[0].emit('error', new Error('network'));
    await f.time.advance(2000);
    f.connections[1].emit('error', new Error('network'));
    assert.equal(f.session.status().nextRetryAt - f.time.now(), 2000);
    f.session.stop();
    let count = 0;
    const other = fixture(t, { createConnection: () => new FakeConnection(() => {
        count++;
        throw new Error(count === 2 ? 'not online' : 'network');
    }) });
    await other.session.start('host');
    await other.time.advance(2000);
    assert.equal(other.session.status().status, 'waiting');
    await other.time.advance(10000);
    assert.equal(other.session.status().nextRetryAt - other.time.now(), 2000);
});

test('stop cancels connecting, retrying and connected sessions and permits a subsequent start', async t => {
    for (const mode of ['connecting', 'retrying', 'connected']) await t.test(mode, async sub => {
        const pending = deferred();
        const connection = new FakeConnection(() => mode === 'connecting' ? pending.promise
            : mode === 'retrying' ? Promise.reject(new Error('network')) : { roomId: ROOM_ID });
        const f = fixture(sub, { createConnection: () => connection });
        const first = f.session.start('host');
        await flush();
        const snapshot = f.session.stop();
        assert.equal(snapshot.status, 'disconnected');
        assert.equal(snapshot.reason, 'stopped');
        assert.equal(snapshot.username, '');
        assert.equal(snapshot.roomId, '');
        assert.equal(snapshot.nextRetryAt, null);
        assert.equal(f.time.pending.size, 0);
        await first;
        await f.time.advance(120000);
        assert.equal(f.calls.length, 1);
        if (mode === 'connecting') {
            pending.resolve({ roomId: ROOM_ID });
            await flush();
            assert.equal(connection.isConnected, false);
        }
        connection.emit('error', new Error('late'));
        connection.emit('chat', { comment: 'late' });
        assert.deepEqual(f.session.status(), snapshot);
        assert.equal(f.received.length, 0);
        await f.session.start('next');
        assert.equal(f.calls.length, 2);
    });
});

test('close settles pending start and permanently disables restarts and retries', async t => {
    const factory = deferred();
    const f = fixture(t, { createConnection: () => factory.promise });
    const first = f.session.start('host');
    const snapshot = f.session.close();
    assert.equal((await first).reason, 'closed');
    assert.equal(f.time.pending.size, 0);
    assert.deepEqual(f.session.close(), snapshot);
    assert.deepEqual(await f.session.start('another'), snapshot);
    const late = new FakeConnection();
    factory.resolve(late);
    await flush();
    await f.time.advance(120000);
    assert.equal(f.calls.length, 1);
    assert.equal(late.connectCalls, 0);
    assert.equal(late.disconnectCalls, 1);
});

test('switching accounts guards against late connection results, rejection and stale SDK events', async t => {
    for (const outcome of ['resolve', 'reject']) await t.test(outcome, async sub => {
        const pending = deferred();
        const old = new FakeConnection(() => pending.promise);
        const f = fixture(sub, { createConnection: username => username === 'old' ? old : new FakeConnection() });
        const first = f.session.start('old');
        await flush();
        await f.session.start('new');
        assert.equal((await first).reason, 'replaced');
        const snapshot = f.session.status();
        pending[outcome](outcome === 'resolve' ? { roomId: '999', isConnected: true } : new Error('late offline'));
        await flush();
        for (const event of ['error', 'disconnected', 'streamEnd', 'chat', 'gift']) old.emit(event, {});
        assert.deepEqual(f.session.status(), snapshot);
        assert.equal(f.received.length, 0);
        assert.equal(old.isConnected, false);
        assert.ok(old.disconnectCalls >= 2);
        assert.equal(old.listenerCount('chat'), 0);
        assert.equal(old.listenerCount('error'), 1);
    });
});

test('late SDK factories never connect after replacement, including repeated same-user starts', async t => {
    const factory = deferred();
    let count = 0;
    const f = fixture(t, { createConnection: () => ++count === 1 ? factory.promise : new FakeConnection() });
    const first = f.session.start('host');
    await f.session.start('host');
    assert.equal((await first).reason, 'replaced');
    const late = new FakeConnection();
    factory.resolve(late);
    await flush();
    assert.equal(late.connectCalls, 0);
    assert.equal(late.disconnectCalls, 1);
    assert.equal(f.session.status().status, 'connected');
    assert.equal(f.session.status().attempt, 1);
});

test('callbacks throwing or rejecting cannot escape SDK events or break the session', async t => {
    for (const asynchronous of [false, true]) await t.test(String(asynchronous), async sub => {
        const fail = () => {
            if (asynchronous) return Promise.reject(new Error('callback failed'));
            throw new Error('callback failed');
        };
        const f = fixture(sub, { onStatus: fail, onEvent: fail });
        await f.session.start('host');
        assert.doesNotThrow(() => f.connections[0].emit('chat', { comment: 'hello' }));
        await flush();
        assert.equal(f.session.status().status, 'connected');
        assert.equal(f.received.length, 1);
    });
});

test('callback mutation cannot change internal status or the snapshot returned by start', async t => {
    const f = fixture(t, { onStatus: snapshot => { snapshot.status = 'corrupted'; snapshot.roomId = 'bad'; } });
    const snapshot = await f.session.start('host');
    assert.equal(snapshot.status, 'connected');
    assert.equal(snapshot.roomId, ROOM_ID);
    assert.deepEqual(f.session.status(), snapshot);
});

test('callbacks may stop during connecting or replace an account during a retry notification', async t => {
    let f;
    f = fixture(t, { onStatus: snapshot => { if (snapshot.status === 'connecting') f.session.stop(); } });
    assert.equal((await f.session.start('host')).reason, 'stopped');
    assert.equal(f.calls.length, 0);
    assert.equal(f.time.pending.size, 0);
    let next;
    next = fixture(t, {
        createConnection: username => new FakeConnection(() => {
            if (username === 'old') throw new Error('network');
            return { roomId: ROOM_ID };
        }),
        onStatus: snapshot => { if (snapshot.status === 'error') void next.session.start('new'); }
    });
    await next.session.start('old');
    await flush();
    assert.equal(next.session.status().username, 'new');
    assert.equal(next.session.status().status, 'connected');
    await next.time.advance(5000);
    assert.deepEqual(next.calls, ['old', 'new']);
});

test('foreign disconnect callbacks can start another session during failure or explicit cleanup', async t => {
    for (const action of ['error', 'stop', 'start']) await t.test(action, async sub => {
        const f = fixture(sub);
        await f.session.start('old');
        f.connections[0].once('disconnected', () => { void f.session.start('new'); });
        if (action === 'error') f.connections[0].emit('error', new Error('network'));
        else if (action === 'stop') f.session.stop();
        else await f.session.start('middle');
        await flush();
        assert.equal(f.session.status().username, 'new');
        assert.equal(f.session.status().status, 'connected');
        await f.time.advance(5000);
        assert.equal(f.calls.filter(username => username === 'old').length, 1);
        assert.equal(f.calls.filter(username => username === 'new').length, 1);
    });
});

test('stopping from event telemetry prevents event forwarding and cancels health checks', async t => {
    let f;
    f = fixture(t, { onStatus: snapshot => { if (snapshot.lastEventAt !== null) f.session.stop(); } });
    await f.session.start('host');
    f.connections[0].emit('chat', { comment: 'hello' });
    assert.equal(f.session.status().status, 'disconnected');
    assert.equal(f.received.length, 0);
    assert.equal(f.time.pending.size, 0);
});

test('cleanup does not await a stuck disconnect, absorbs rejection, and preserves foreign listeners', async t => {
    for (const cleanup of ['reject', 'throw', 'hang']) await t.test(cleanup, async sub => {
        const connection = new FakeConnection();
        const external = () => {};
        connection.on('chat', external);
        connection.disconnect = () => {
            if (cleanup === 'throw') throw new Error('cleanup');
            return cleanup === 'hang' ? new Promise(() => {}) : Promise.reject(new Error('cleanup'));
        };
        const f = fixture(sub, { createConnection: () => connection });
        await f.session.start('host');
        const snapshot = f.session.stop();
        assert.equal(snapshot.status, 'disconnected');
        assert.equal(f.time.pending.size, 0);
        assert.deepEqual(connection.listeners('chat'), [external]);
        assert.equal(connection.terminateCalls, 1);
        assert.doesNotThrow(() => connection.emit('error', new Error('late cleanup error')));
        await flush();
    });
});


test('auto-connect callers reuse the same pending and established publisher session', async () => {
    const { EventEmitter } = require('node:events');
    let calls = 0, open;
    const sdk = new EventEmitter();
    sdk.connect = () => new Promise(resolve => { open = resolve; });
    sdk.disconnect = () => {};
    const session = createLiveSession({ createConnection: () => { calls++; return sdk; } });
    const first = session.ensureStarted('@demo_host');
    const concurrent = session.ensureStarted('DEMO_HOST');
    assert.equal(first, concurrent);
    await new Promise(resolve => setImmediate(resolve));
    sdk.isConnected = true;
    open({ roomId:'7381234567890123456' });
    assert.equal((await concurrent).status, 'connected');
    assert.equal((await session.ensureStarted('demo_host')).status, 'connected');
    assert.equal(calls, 1);
    session.close();
});

test('Launcher monitors a confirmed offline account every three seconds and connects once it is live', async t => {
    let live = false;
    const f = fixture(t, { offlineRetryMs: 3000, createConnection: () => new FakeConnection(() => {
        if (!live) throw new Error('The requested user is not online');
        return { roomId: ROOM_ID, isConnected: true };
    }) });
    const first = await f.session.start('host');
    assert.equal(first.status, 'waiting');
    assert.equal(first.nextRetryAt - f.time.now(), 3000);
    await f.time.advance(2999);
    assert.equal(f.calls.length, 1);
    live = true;
    await f.time.advance(1);
    assert.equal(f.calls.length, 2);
    assert.equal(f.session.status().status, 'connected');
    assert.equal(f.session.status().roomId, ROOM_ID);
    await f.time.advance(3000);
    assert.equal(f.calls.length, 2);
});

test('temporary room-info failure preserves an already verified live socket and its event stream', async t => {
    let roomChecks = 0;
    const f = fixture(t, { createConnection: () => {
        const connection = new FakeConnection();
        connection.fetchRoomInfo = async () => {
            roomChecks++;
            if (roomChecks === 1) return { data: { id_str: ROOM_ID, status: 2 } };
            throw Object.assign(new Error('temporary room lookup outage'), { code: 'ECONNRESET' });
        };
        return connection;
    } });
    await f.session.start('host');
    await f.time.advance(60000);
    assert.equal(f.session.status().status, 'connected');
    assert.equal(f.calls.length, 1);
    f.connections[0].emit('chat', { comment: 'still flowing' });
    assert.equal(f.received.length, 1);
    await f.time.advance(120000);
    assert.equal(f.calls.length, 1);
    f.connections[0].emit('streamEnd');
    assert.equal(f.session.status().reason, 'stream-ended');
});

test('an unavailable room lookup cannot stall socket health monitoring', async t => {
    let roomChecks = 0;
    const f = fixture(t, { createConnection: () => {
        const connection = new FakeConnection();
        connection.fetchRoomInfo = () => ++roomChecks === 1
            ? Promise.resolve({ data: { id_str: ROOM_ID, status: 2 } }) : new Promise(() => {});
        return connection;
    } });
    await f.session.start('host');
    await f.time.advance(300000);
    assert.equal(f.session.status().status, 'connected');
    assert.equal(f.calls.length, 1);
    assert.equal(roomChecks, 2, 'A hung HTTP lookup must not accumulate more requests');
    f.connections[0].isConnected = false;
    await f.time.advance(5000);
    assert.equal(f.session.status().reason, 'disconnected');
});

test('a confirmed ended room still disconnects the transport and resumes monitoring', async t => {
    let checks = 0;
    const f = fixture(t, { createConnection: () => {
        const connection = new FakeConnection();
        connection.fetchRoomInfo = async () => ({ data: { id_str: ROOM_ID, status: ++checks === 1 ? 2 : 4 } });
        return connection;
    } });
    await f.session.start('host');
    await f.time.advance(59000);
    assert.equal(checks, 1);
    await f.time.advance(1000);
    assert.equal(f.session.status().reason, 'stream-ended');
    assert.equal(f.connections[0].isConnected, false);
});

test('real SDK room-info error events keep the verified socket while WebSocket errors still recover', async t => {
    const sdk = await import('tiktok-live-connector');
    let checks = 0;
    const f = fixture(t, { createConnection: () => {
        const connection = new sdk.TikTokLiveConnection('host', {});
        connection.connect = async () => {
            connection._connectState = 'CONNECTED';
            return { roomId: ROOM_ID, isConnected: true };
        };
        connection.webClient.getJsonObjectFromWebcastApi = async () => {
            if (++checks === 1) return { data: { id_str: ROOM_ID, status: 2 } };
            throw Object.assign(new Error('temporary room lookup outage'), { code: 'ECONNRESET' });
        };
        return connection;
    } });
    const initial = await f.session.start('host');
    assert.equal(initial.status, 'connected', JSON.stringify(initial));
    await f.time.advance(60000);
    assert.equal(f.calls.length, 1);
    assert.equal(f.session.status().status, 'connected');
    f.connections[0].emit('chat', { comment: 'room query failure did not close the socket' });
    assert.equal(f.received.length, 1);
    f.connections[0].emit('error', { info: 'WebSocket Error after connecting', exception: new Error('socket lost') });
    assert.equal(f.session.status().status, 'error');
});

test('late room-query errors after timeout do not retire the live connection', async t => {
    let query;
    let checks = 0;
    const f = fixture(t, { createConnection: () => {
        const connection = new FakeConnection();
        connection.fetchRoomInfo = () => ++checks === 1
            ? Promise.resolve({ data: { id_str: ROOM_ID, status: 2 } }) : new Promise((_resolve, reject) => { query = reject; });
        return connection;
    } });
    await f.session.start('host');
    await f.time.advance(70000);
    f.connections[0].emit('error', { info: 'Failed to fetch room info.', exception: new Error('late HTTP failure') });
    query(new Error('late HTTP failure'));
    await flush();
    assert.equal(f.session.status().status, 'connected');
    assert.equal(f.calls.length, 1);
    f.connections[0].isConnected = false;
    await f.time.advance(5000);
    assert.equal(f.session.status().reason, 'disconnected');
});
