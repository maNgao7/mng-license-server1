'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter, once } = require('node:events');
const http = require('node:http');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { setTimeout: delay } = require('node:timers/promises');
const { createBridge, portFrom, MAX_BUFFER } = require('../bridge/server.cjs');
const { createActions, validateRules, validateInteractions, LIMITS } = require('../bridge/lib/actions.cjs');
const { createLive } = require('../bridge/lib/live.cjs');
const { installed } = require('../bridge/lib/dependencies.cjs');
const WebSocket = require(installed('ws'));
const binding = { giftId: '5655', action: 'add_balloons', amount: 2 };
const context = { username: 'preview_channel', roomId: '700001' };
const gift = patch => ({ msgId: 'packet-1', giftId: 5655, giftType: 0, repeatCount: 1,
  user: { userId: '12345', uniqueId: 'sender_one', nickname: 'Sender One',
    avatarLarge: { urlList: ['https://example.invalid/large.png'] } }, ...patch });

test('applied gifts carry truthful notification context without altering combo or receipt counting', () => {
  const actions = createActions(); actions.configure([{...binding, amount:100}]);
  const a = actions.ingest(gift({giftName:'Gül',giftType:1,groupId:'notice-streak',repeatCount:10}),context);
  assert.equal(a.amount,1000);
  assert.deepEqual(a.presentation,{source:'gift',giftId:'5655',giftName:'Gül',giftCount:10});
  assert.equal(a.sender.avatarUrl,'https://example.invalid/large.png');
  assert.equal(actions.ingest(gift({giftName:'Gül',giftType:1,groupId:'notice-streak',repeatCount:10,msgId:'final-notice'}),context),null);
  const b = actions.ingest(gift({giftName:'Gül',giftType:1,groupId:'notice-streak',repeatCount:11,msgId:'more'}),context);
  assert.equal(b.amount,100);
  assert.equal(b.presentation.giftCount,1);
});

test('rules validate atomically: duplicates, missing IDs, actions and bounded integer amounts', () => {
  const actions = createActions();
  actions.configure([binding]);
  for (const rules of [null, {}, [null], [{}], [{ ...binding, giftId: '' }], [{ ...binding, giftId: 0 }],
    [{ ...binding, giftId: {} }], [{ ...binding, giftId: -1 }], [{ ...binding, giftId: 1.5 }],
    [{ ...binding, giftId: '1e3' }], [{ ...binding, action: 'unknown' }], [{ ...binding, action: '__proto__' }],
    [binding, { ...binding, giftId: '05655' }], Array(LIMITS.rules + 1).fill(binding),
    ...[undefined, null, '2', true, -1, 0, 0.5, NaN, Infinity, 1000001, Number.MAX_SAFE_INTEGER].map(amount => [{ ...binding, amount }])]) {
    assert.throws(() => actions.configure(rules));
  }
  assert.equal(actions.ingest(gift(), context).amount, 2, 'invalid configure preserves the last valid rules');
  assert.equal(validateRules([{ ...binding, giftId: 5655, amount: 1000 }]).size, 1);
  assert.equal(validateRules([]).size, 0);
});

test('default has no bindings; no retroactive gifts; event IDs deduplicate within channel/room', () => {
  const actions = createActions();
  assert.equal(actions.ingest(gift(), context), null);
  actions.configure([binding]);
  assert.equal(actions.ingest(gift(), context), null);
  const first = actions.ingest(gift({ msgId: 'new' }), context);
  assert.equal(first.amount, 2);
  assert.deepEqual(first.sender, { username: 'sender_one', nickname: 'Sender One', userId: '12345', avatarUrl: 'https://example.invalid/large.png' });
  assert.match(first.id, /^[a-f0-9]{64}$/);
  assert.equal(actions.ingest(gift({ msgId: 'new', repeatCount: 99 }), context), null);
  assert.equal(actions.ingest(gift({ msgId: 'new', user: { uniqueId: 'renamed_sender' } }), context), null);
  assert.ok(actions.ingest(gift({ msgId: 'new' }), { ...context, roomId: '700002' }));
});

test('combos emit positive deltas only despite duplicate, reordered and changed final message IDs', () => {
  const actions = createActions(); actions.configure([binding]);
  const receive = (count, msgId, repeatEnd = false) => actions.ingest(gift({
    giftType: 1, groupId: 'combo-a', repeatCount: count, msgId, repeatEnd }), context);
  assert.equal(receive(1, 'a').amount, 2);
  assert.equal(receive(3, 'b').amount, 4);
  assert.equal(receive(3, 'final', true), null);
  assert.equal(receive(2, 'late'), null);
  assert.equal(receive(5, 'final-2', '1').amount, 4);
  assert.equal(receive(5, 'reconnect-final', true), null);
  assert.equal(actions.ingest(gift({ giftType: 1, repeatEnd: true, repeatCount: 5 }), context), null, 'ambiguous streak without group is unsafe');
  const independent = actions.ingest(gift({ groupId: 'combo-a', giftType: 0, msgId: 'non-streak-1' }), context);
  assert.equal(independent.amount, 2, 'non-streak gifts do not share cumulative group counters');
});

test('verified owner deltas are never reinterpreted as cumulative combos', () => {
  const actions = createActions(); actions.configure([binding]);
  const receive = id => actions.ingest(gift({ eventId: id, giftType: 1, groupId: 'same', repeatCount: 3 }), { ...context, isDelta: true });
  assert.equal(receive('delta-1').amount, 6);
  assert.equal(receive('delta-2').amount, 6);
  assert.equal(receive('delta-1'), null);
});

test('historical, synthetic, malformed or unidentified gifts cannot create game actions', () => {
  const actions = createActions(); actions.configure([binding]);
  for (const flag of ['isTest', 'test', 'synthetic', 'initial', 'isInitial', 'replay', 'isReplay', 'historical', 'isHistorical']) {
    assert.equal(actions.ingest(gift({ [flag]: true }), context), null);
    assert.equal(actions.ingest(gift(), { ...context, meta: { [flag]: true } }), null);
  }
  for (const payload of [null, [], {}, gift({ msgId: undefined }), gift({ user: {} }),
    gift({ giftId: 'invalid' }), gift({ repeatCount: 0 }), gift({ repeatCount: 1.2 }), gift({ repeatCount: -4 })]) {
    assert.equal(actions.ingest(payload, context), null);
  }
  assert.equal(actions.ingest(gift(), { ...context, meta: { source: 'test' } }), null);
  assert.equal(actions.ingest(gift(), { ...context, roomId: '' }), null);
  assert.equal(actions.ingest(gift(), context).amount, 2, 'rejected packets do not consume receipts');
});

test('bounded receipts fail closed without eviction; action amount never overflows', () => {
  const actions = createActions({ maxReceipts: 2 }); actions.configure([binding]);
  actions.ingest(gift(), context); actions.ingest(gift({ msgId: 'b' }), context);
  assert.throws(() => actions.ingest(gift({ msgId: 'c' }), context), /capacity/);
  assert.equal(actions.receiptCount, 2);
  assert.equal(actions.ingest(gift(), context), null);
  assert.throws(() => createActions().ingest(gift({ repeatCount: 1000001 }), context), /capacity/);
  const huge = createActions(); huge.configure([{ ...binding, amount: 1000 }]);
  assert.equal(huge.ingest(gift({ repeatCount: 1001 }), context).amount, 1000000);
});

function fakeSdk() {
  const connections = [];
  return { connections, createConnection: async () => {
    const connection = new EventEmitter();
    connection.disconnectCount = 0; connection.isConnected = false;
    connection.connect = async () => { connection.isConnected = true; return { roomId: context.roomId }; };
    connection.disconnect = () => { connection.disconnectCount++; connection.isConnected = false; };
    connections.push(connection); return connection;
  } };
}
async function client(t, bridge) {
  const socket = new WebSocket(bridge.url);
  const messages = [], waiters = new Set();
  socket.on('message', bytes => { messages.push(JSON.parse(bytes)); for (const notify of waiters) notify(); });
  t.after(() => socket.terminate());
  await once(socket, 'open');
  function take(predicate) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { waiters.delete(check); reject(new Error('Timed out waiting for protocol response: ' + JSON.stringify(messages))); }, 3000);
      function check() {
        const index = messages.findIndex(predicate);
        if (index < 0) return;
        clearTimeout(timer); waiters.delete(check); resolve(messages.splice(index, 1)[0]);
      }
      waiters.add(check); check();
    });
  }
  return { socket, messages, take, send: message => socket.send(JSON.stringify(message)),
    status: status => take(message => message.type === 'status' && message.status === status),
    async barrier() { socket.send(JSON.stringify({ type: 'configure', rules: [binding] })); await take(m => m.type === 'status' && /rules applied/.test(m.message)); } };
}
async function fixture(t, options = {}) {
  const sdk = fakeSdk();
  const bridge = await createBridge({ port: 0, env: {}, liveOptions: { createConnection: sdk.createConnection, ownerGuard: async () => [], ...options.liveOptions }, ...options });
  t.after(() => bridge.close());
  return { bridge, sdk, game: await client(t, bridge) };
}

test('real WebSocket entry stays idle, configures, connects, emits deltas, disconnects and dedups on reattach', async t => {
  const { bridge, sdk, game } = await fixture(t);
  assert.equal(bridge.address().address, '127.0.0.1');
  await game.status('disconnected');
  assert.deepEqual(await game.take(m => m.type === 'gifts'), { type: 'gifts', gifts: [] });
  assert.equal(sdk.connections.length, 0, 'startup does not create a LIVE connection');
  await game.barrier();
  game.send({ type: 'connect', username: '@Preview_Channel' }); await game.status('connected');
  const firstConnection = sdk.connections[0];
  firstConnection.emit('gift', gift({ giftType: 1, groupId: 'combo', repeatCount: 1 }));
  assert.equal((await game.take(m => m.type === 'action')).amount, 2);
  firstConnection.emit('gift', gift({ giftType: 1, groupId: 'combo', msgId: 'higher', repeatCount: 4 }));
  assert.equal((await game.take(m => m.type === 'action')).amount, 6);
  firstConnection.emit('gift', gift({ giftType: 1, groupId: 'combo', msgId: 'final', repeatCount: 4, repeatEnd: true }));
  game.send({ type: 'connect', username: 'preview_channel' }); await game.barrier();
  assert.equal(sdk.connections.length, 1, 'repeated connect shares the existing session');
  assert.equal(game.messages.filter(m => m.type === 'action').length, 0);
  game.send({ type: 'disconnect' }); await game.status('disconnected');
  assert.ok(firstConnection.disconnectCount > 0); assert.equal(firstConnection.listenerCount('gift'), 0);
  firstConnection.emit('gift', gift({ msgId: 'after-disconnect' }));
  game.send({ type: 'connect', username: 'preview_channel' }); await game.status('connected');
  sdk.connections[1].emit('gift', gift({ giftType: 1, groupId: 'combo', msgId: 'reconnected', repeatCount: 4, repeatEnd: true }));
  await game.barrier(); assert.equal(game.messages.filter(m => m.type === 'action').length, 0);
  const ended = once(game.socket, 'close'); game.socket.close(); await ended;
  const next = await client(t, bridge); await next.status('disconnected');
  next.send({ type: 'connect', username: 'preview_channel' }); await next.status('connected');
  sdk.connections[2].emit('gift', gift({ msgId: 'no-rules-after-new-socket' }));
  await next.barrier(); assert.equal(next.messages.filter(m => m.type === 'action').length, 0);
});

test('protocol rejects invalid rules, unsolicited action packets and extra game clients', async t => {
  const { bridge, sdk, game } = await fixture(t); await game.status('disconnected');
  for (const message of [{ type: 'configure' }, { type: 'configure', rules: [binding, binding] },
    { type: 'action', action: 'add_balloons', amount: 10 }, { type: 'connect', username: '' }, []]) {
    game.send(message); await game.status('error');
  }
  game.socket.send('{bad JSON'); await game.status('error');
  game.socket.send(Buffer.from('{}')); await game.status('error');
  const second = await client(t, bridge); await second.status('error');
  assert.equal(sdk.connections.length, 0);
  await game.barrier();
  const hostile = new WebSocket(bridge.url, { origin: 'https://external.invalid' });
  const rejected = await once(hostile, 'error'); assert.match(rejected[0].message, /401/);
});

test('disconnect while connect is pending retires late SDK results', async t => {
  let release, calls = 0;
  const pending = new Promise(resolve => { release = resolve; });
  const connection = new EventEmitter(); let disconnected = 0;
  connection.disconnect = () => { disconnected++; }; connection.connect = async () => ({ roomId: '123' });
  const { game } = await fixture(t, { liveOptions: { ownerGuard: async () => [], createConnection: async () => { calls++; return pending; } } });
  await game.status('disconnected'); game.send({ type: 'connect', username: 'preview_channel' }); await game.status('connecting');
  while (!calls) await delay(1);
  game.send({ type: 'disconnect' }); await game.status('disconnected'); release(connection);
  await delay(10); await game.barrier();
  assert.ok(disconnected > 0); assert.equal(connection.listenerCount('gift'), 0);
  assert.equal(game.messages.some(m => m.status === 'connected'), false);
});

test('a timed-out factory resolving after retry cannot remove the active gift listener', async t => {
  const scheduled = new Map(); let timerId = 0, calls = 0, release;
  const sessionTimers = { setTimeout(callback, ms) { const id = ++timerId; scheduled.set(id, { callback, ms }); return id; },
    clearTimeout(id) { scheduled.delete(id); } };
  const sdk = fakeSdk(); const stale = await sdk.createConnection(), current = await sdk.createConnection();
  const pending = new Promise(resolve => { release = resolve; });
  const received = [], statuses = [];
  const live = createLive({ env: {}, sessionTimers, ownerGuard: async () => [],
    createConnection: async () => ++calls === 1 ? pending : current,
    onGift: payload => received.push(payload), onStatus: status => statuses.push(status) });
  t.after(() => live.close());
  const starting = live.start('preview_channel');
  while (!calls) await delay(1);
  const timeout = [...scheduled.entries()].find(([, value]) => value.ms === 25000);
  assert.ok(timeout); scheduled.delete(timeout[0]); timeout[1].callback(); await starting;
  const retry = [...scheduled.entries()].find(([, value]) => value.ms < 25000);
  assert.ok(retry); scheduled.delete(retry[0]); retry[1].callback();
  for (let attempt = 0; statuses.at(-1).status !== 'connected' && attempt < 100; attempt++) await delay(1);
  assert.equal(current.listenerCount('gift'), 2, 'raw and verified-session listeners are attached');
  release(stale); await delay(2);
  assert.ok(stale.disconnectCount > 0); assert.equal(stale.listenerCount('gift'), 0);
  assert.equal(current.listenerCount('gift'), 2, 'late result leaves the current listener intact');
  current.emit('gift', gift()); assert.equal(received.length, 1);
});

test('existing launcher or malformed shared environment never falls back to independent SDK', async t => {
  for (const options of [
    { liveOptions: { ownerGuard: async () => [31975], createConnection: () => { throw new Error('must not call SDK'); } } },
    { env: { MNG_SHARED_LIVE_URL: 'http://127.0.0.1:1' } },
    { env: { MNG_LIVE_OWNER_URL: 'http://remote.invalid', MNG_LIVE_OWNER_TOKEN: 'hidden' } }
  ]) {
    const { game, sdk } = await fixture(t, options); await game.status('disconnected');
    game.send({ type: 'connect', username: 'preview_channel' }); await game.status('error');
    assert.equal(sdk.connections.length, 0);
  }
});

test('shared launcher SSE protocol reuses verified client and detaches without stopping owner', async t => {
  const { createGameLiveServer } = require('../../../work/ring-release-7038/launcher/lib/game-live-server.cjs');
  const observers = new Set(); let ensures = 0, direct = 0;
  const state = { status: 'connected', username: 'preview_channel', roomId: context.roomId };
  const owner = await createGameLiveServer({ ensureLive: async () => { ensures++; return state; }, getStatus: () => state,
    observe(observer) { observers.add(observer); return () => observers.delete(observer); } });
  t.after(() => owner.close());
  const { game } = await fixture(t, { env: { MNG_SHARED_LIVE_URL: owner.url, MNG_SHARED_LIVE_TOKEN: owner.token },
    liveOptions: { createConnection() { direct++; throw new Error('independent SDK forbidden'); } } });
  await game.status('disconnected'); await game.barrier();
  game.send({ type: 'connect', username: 'preview_channel' }); await game.status('connected');
  assert.equal(ensures, 1); assert.equal(direct, 0);
  for (const observer of observers) observer.event('gift', gift(), state);
  assert.equal((await game.take(m => m.type === 'action')).amount, 2);
  game.send({ type: 'disconnect' }); await game.status('disconnected');
  for (let attempt = 0; observers.size && attempt < 50; attempt++) await delay(2);
  assert.equal(observers.size, 0); assert.equal(state.status, 'connected');
});

test('normalized owner polling skips history, counts deltas, dedups reconnects and never disconnects launcher', async t => {
  const rows = [{ seq: 1, value: { ...gift({ eventId: 'old' }), type: 'gift' } }];
  const routes = []; let reads = 0, journal = 'test-journal', baselineRead = false;
  const owner = http.createServer((req, res) => {
    routes.push(req.url); assert.equal(req.headers.authorization, 'Bearer private-test-token');
    res.setHeader('Content-Type', 'application/json');
    if (req.url === '/connect') { req.resume(); res.end('{}'); return; }
    const query = new URL(req.url, 'http://127.0.0.1').searchParams;
    if (query.get('sessionId') && query.get('sessionId') !== journal) { res.statusCode = 409; res.end('{}'); return; }
    const after = Number(query.get('after'));
    if (journal === 'restarted-journal' && query.get('sessionId') === journal) baselineRead = true;
    reads++;
    res.end(JSON.stringify({ schemaVersion: 1, sessionId: journal, status: { status: 'connected', username: 'preview_channel' },
      events: rows.filter(row => row.seq > after) }));
  });
  await new Promise(resolve => owner.listen(0, '127.0.0.1', resolve));
  t.after(() => { owner.closeAllConnections(); return new Promise(resolve => owner.close(resolve)); });
  const { game, sdk } = await fixture(t, { env: { MNG_LIVE_OWNER_URL: `http://127.0.0.1:${owner.address().port}`, MNG_LIVE_OWNER_TOKEN: 'private-test-token' },
    liveOptions: { pollMs: 5 } });
  await game.status('disconnected'); await game.barrier(); game.send({ type: 'connect', username: 'preview_channel' });
  await game.status('connected'); assert.equal(reads, 1); assert.equal(game.messages.some(m => m.type === 'action'), false);
  rows.push({ seq: 2, value: { ...gift({ eventId: 'delta-a', repeatCount: 3 }), type: 'gift' } });
  assert.equal((await game.take(m => m.type === 'action')).amount, 6);
  rows.push({ seq: 3, value: { ...gift({ eventId: 'delta-a', repeatCount: 3 }), type: 'gift' } });
  rows.push({ seq: 4, value: { ...gift({ eventId: 'delta-b', repeatCount: 2 }), type: 'gift' } });
  assert.equal((await game.take(m => m.type === 'action')).amount, 4);
  journal = 'restarted-journal'; rows.length = 0;
  for (let attempt = 0; !baselineRead && attempt < 100; attempt++) await delay(2);
  assert.ok(baselineRead, 'new journal baselines before accepting new events');
  rows.push({ seq: 1, value: { ...gift({ eventId: 'delta-a', repeatCount: 3 }), type: 'gift' } });
  rows.push({ seq: 2, value: { ...gift({ eventId: 'delta-c', repeatCount: 1 }), type: 'gift' } });
  assert.equal((await game.take(m => m.type === 'action')).amount, 2, 'old normalized ID cannot replay after owner restart');
  game.send({ type: 'disconnect' }); await game.status('disconnected');
  game.send({ type: 'connect', username: 'preview_channel' }); await game.status('connected');
  await game.barrier(); assert.equal(game.messages.some(m => m.type === 'action'), false);
  assert.equal(sdk.connections.length, 0); assert.equal(routes.some(route => route === '/disconnect'), false);
});

test('legacy Forza publisher remains read-only and does not require a journal session field', async t => {
  const routes = [], states = [], received = []; let count = 0;
  const live = createLive({ env: { MNG_FORZA_PUBLISHER_URL: 'http://127.0.0.1:44181', MNG_FORZA_PUBLISHER_TOKEN: 'private' },
    onStatus: status => states.push(status), onGift: (value, context) => received.push({ value, context }), pollMs: 1,
    request: async (_base, route) => {
      routes.push(route); count++;
      return { schemaVersion: 1, status: { status: 'connected', username: 'preview_channel' },
        events: count === 2 ? [{ seq: 1, value: { ...gift({ eventId: 'legacy-delta' }), type: 'gift' } }] : [] };
    } });
  t.after(() => live.close()); await live.start('preview_channel');
  for (let attempt = 0; !received.length && attempt < 100; attempt++) await delay(2);
  live.stop();
  assert.equal(received.length, 1); assert.equal(received[0].context.isDelta, true);
  assert.equal(states.some(state => state.status === 'error'), false);
  assert.ok(routes.every(route => route.startsWith('/poll?')));
});

test('new launcher owner appearing stops only the bridge direct session', async t => {
  const sdk = fakeSdk(); const statuses = []; let occupied = false;
  const live = createLive({ env: {}, onStatus: status => statuses.push(status), onGift() {},
    createConnection: sdk.createConnection, ownerGuard: async () => occupied ? [31975] : [], guardMs: 5 });
  t.after(() => live.close()); await live.start('preview_channel'); occupied = true;
  for (let attempt = 0; !statuses.some(s => s.status === 'error') && attempt < 100; attempt++) await delay(2);
  assert.equal(statuses.at(-1).status, 'error'); assert.ok(sdk.connections[0].disconnectCount > 0);
});

test('receipt exhaustion at WebSocket entry stops the source and retains previous dedup', async t => {
  const { game, sdk } = await fixture(t, { maxReceipts: 1 });
  await game.status('disconnected'); await game.barrier();
  game.send({ type: 'connect', username: 'preview_channel' }); await game.status('connected');
  sdk.connections[0].emit('gift', gift()); await game.take(m => m.type === 'action');
  sdk.connections[0].emit('gift', gift({ msgId: 'too-many' }));
  assert.match((await game.status('error')).message, /capacity/);
  assert.ok(sdk.connections[0].disconnectCount > 0);
  game.send({ type: 'connect', username: 'preview_channel' }); await game.status('connected');
  sdk.connections[1].emit('gift', gift()); await game.barrier();
  assert.equal(game.messages.some(m => m.type === 'action'), false);
});

test('bounded output backlog stops the owned source and closes the slow game with explicit reason', async t => {
  let server;
  class LocalServer extends EventEmitter {
    constructor() { super(); server = this; this.clients = new Set(); queueMicrotask(() => this.emit('listening')); }
    address() { return { port: 21984, address: '127.0.0.1' }; }
    close(callback) { callback(); }
  }
  const sdk = fakeSdk();
  const bridge = await createBridge({ WebSocketServer: LocalServer, env: {},
    liveOptions: { createConnection: sdk.createConnection, ownerGuard: async () => [] } });
  t.after(() => bridge.close());
  const peer = new EventEmitter(); peer.readyState = 1; peer.bufferedAmount = 0;
  const messages = [];
  peer.send = (bytes, callback) => { messages.push(JSON.parse(bytes)); callback?.(); };
  peer.close = (code, reason) => { peer.closeCode = code; peer.reason = reason; peer.readyState = 3; peer.emit('close'); };
  peer.terminate = () => { peer.readyState = 3; peer.emit('close'); };
  server.clients.add(peer); server.emit('connection', peer);
  const command = value => peer.emit('message', Buffer.from(JSON.stringify(value)), false);
  command({ type: 'configure', rules: [binding] }); command({ type: 'connect', username: 'preview_channel' });
  for (let attempt = 0; !messages.some(m => m.status === 'connected') && attempt < 100; attempt++) await delay(1);
  assert.equal(sdk.connections.length, 1);
  peer.bufferedAmount = MAX_BUFFER + 1; sdk.connections[0].emit('gift', gift());
  assert.equal(peer.closeCode, 1013); assert.match(peer.reason, /backlog/);
  assert.ok(sdk.connections[0].disconnectCount > 0);
});

test('port validation and actual CLI startup keep LIVE disconnected without SDK/network account access', async t => {
  assert.equal(portFrom(), 21984); assert.equal(portFrom('21985'), 21985);
  for (const value of [0, -1, 1.5, 65536, '', '0x5555', 'all']) assert.throws(() => portFrom(value));
  const reservation = http.createServer(); await new Promise(resolve => reservation.listen(0, '127.0.0.1', resolve));
  const port = reservation.address().port; await new Promise(resolve => reservation.close(resolve));
  const child = spawn(process.execPath, [path.resolve(__dirname, '../bridge/server.cjs')], {
    env: { ...process.env, BALLOON_BRIDGE_PORT: String(port), MNG_SHARED_LIVE_URL: '', MNG_SHARED_LIVE_TOKEN: '',
      MNG_LIVE_OWNER_URL: '', MNG_LIVE_OWNER_TOKEN: '', MNG_FORZA_PUBLISHER_URL: '', MNG_FORZA_PUBLISHER_TOKEN: '' }, windowsHide: true });
  t.after(() => { child.kill(); });
  let output = '';
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('CLI startup timeout')), 3000);
    child.stdout.on('data', bytes => { output += bytes; if (/LIVE disconnected/.test(output)) { clearTimeout(timer); resolve(); } });
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('exit', code => { clearTimeout(timer); reject(new Error('CLI exited early: ' + code)); });
  });
  assert.match(output, new RegExp('ws://127.0.0.1:' + port));
  const game = await client(t, { url: `ws://127.0.0.1:${port}` }); await game.status('disconnected');
  await game.barrier();
});

const interactionRules = () => ({
  like: { enabled: true, threshold: 100, action: 'pop_balloons', amount: 2 },
  follow: { enabled: true, action: 'add_balloons', amount: 10 }
});
const engagement = (id, patch = {}) => ({ msgId: id, likeCount: 1, user: gift().user, ...patch });

test('interaction bindings validate atomically with gifts and preserve legacy weapon gift amounts', () => {
  const actions = createActions(); const valid = interactionRules();
  actions.configure([binding], valid);
  assert.equal(actions.ingestInteraction('like', engagement('pending', { likeCount: 90 }), context), null);
  const invalid = [null, [], 'like', { share: valid.follow }, { like: null }, { follow: [] },
    ...[undefined, 0, 1, 'true'].map(enabled => ({ follow: { ...valid.follow, enabled } })),
    ...['other', '__proto__', 'constructor'].map(action => ({ follow: { ...valid.follow, action } })),
    ...[0, -1, 1.5, '100', 100001, Infinity, NaN].map(threshold => ({ like: { ...valid.like, threshold } })),
    ...[0, -1, 0.5, '2', 1001, Infinity].map(amount => ({ like: { ...valid.like, amount } })),
    { follow: { ...valid.follow, action: 'upgrade_weapon', amount: 10 } },
    { like: valid.like, follow: { ...valid.follow, amount: 0 } }];
  for (const value of invalid) {
    assert.throws(() => actions.configure([], value));
    assert.throws(() => actions.configureInteractions(value));
  }
  assert.throws(() => actions.configure([binding, binding], { like: { ...valid.like, threshold: 1 } }));
  assert.equal(actions.ingest(gift(), context).amount, 2, 'invalid interactions cannot clear gifts');
  assert.equal(actions.ingestInteraction('like', engagement('complete', { likeCount: 10 }), context).amount, 2,
    'failed validation preserves the rule and its remainder');
  assert.equal(actions.interactionCount, 2);
  for (const threshold of [1, 100000]) assert.equal(validateInteractions({ like: { ...valid.like, threshold } }).like.threshold, threshold);
  for (const action of ['add_balloons', 'pop_balloons', 'upgrade_weapon', 'downgrade_weapon']) {
    const amount = action.endsWith('_weapon') ? 5 : 1000;
    assert.equal(validateInteractions({ follow: { ...valid.follow, action, amount } }).follow.amount, amount);
  }
  assert.equal(validateInteractions({}).like.enabled, false);
  assert.equal(validateInteractions({ like: valid.like }).follow.enabled, false);
  actions.configure([{ ...binding, action: 'upgrade_weapon', amount: 1000 }]);
  assert.equal(actions.ingest(gift({ msgId: 'legacy-weapon' }), context).amount, 1000);
});

test('disabled interactions consume receipts without banking likes or replaying follows after assignment', () => {
  const actions = createActions();
  const like = engagement('disabled-like', { likeCount: 199 });
  assert.equal(actions.interactionCount, 0);
  assert.equal(actions.ingestInteraction('like', like, context), null);
  assert.equal(actions.ingestInteraction('follow', engagement('disabled-follow'), context), null);
  actions.configureInteractions(interactionRules());
  assert.equal(actions.ingestInteraction('like', like, context), null);
  assert.equal(actions.ingestInteraction('like', engagement('enabled-like', { likeCount: 1 }), context), null);
  assert.equal(actions.ingestInteraction('follow', engagement('disabled-follow'), context), null);
  assert.equal(actions.ingestInteraction('follow', engagement('fresh-id-same-user'), context), null);
  assert.equal(actions.ingestInteraction('like', engagement('next', { likeCount: 99 }), context).amount, 2);
  actions.clearRules();
  assert.equal(actions.interactionCount, 0);
  actions.configureInteractions(interactionRules());
  assert.equal(actions.ingestInteraction('follow', engagement('still-consumed'), context), null);
  assert.equal(actions.ingestInteraction('follow', engagement('disabled-follow'), { ...context, roomId: '700002' }).amount, 10);
});

test('likes apply each sender packet delta immediately, aggregate multiple thresholds and retain only the remainder', () => {
  const actions = createActions(); actions.configureInteractions(interactionRules());
  const like = (id, likeCount, patch) => actions.ingestInteraction('like', engagement(id, { likeCount, ...patch }), context);
  assert.equal(like('l1', 40, { totalLikeCount: 999999 }), null);
  assert.equal(like('other', 99, { user: { uniqueId: 'other_sender' } }), null, 'senders cannot share a remainder');
  const batch = like('l2', 275, { totalLikeCount: 1000000, repeatEnd: false });
  assert.equal(batch.amount, 6); assert.equal(batch.action, 'pop_balloons');
  assert.deepEqual(batch.sender, { username: 'sender_one', nickname: 'Sender One', userId: '12345', avatarUrl: 'https://example.invalid/large.png' });
  assert.match(batch.id, /^[a-f0-9]{64}$/);
  assert.equal(like('l2', 9999), null);
  assert.equal(like('l2', 100, { user: { uniqueId: 'changed_sender' } }), null, 'receipt keys do not depend on sender claims');
  assert.equal(like('l3', 85, { repeatEnd: false }).amount, 2);
  assert.equal(like('other-2', 1, { user: { uniqueId: 'other_sender' } }).amount, 2);
  const sameEvent = engagement('l3', { likeCount: 100 });
  assert.equal(actions.ingestInteraction('like', sameEvent, { ...context, roomId: '700002' }).amount, 2);
  assert.equal(actions.ingestInteraction('like', sameEvent, { ...context, username: 'other_channel' }).amount, 2);
});

test('likes preserve 9+1 through compatible identity upgrades without merging conflicting users', () => {
  const config = { like: { enabled: true, threshold: 10, action: 'add_balloons', amount: 1 } };
  const actions = createActions(); actions.configure([], config);
  const like = (id, count, user, extra = {}) => actions.ingestInteraction('like', engagement(id,
    { likeCount: count, user, ...extra }), context);
  const anonymous = { unique_id: 'same_viewer' };
  const identified = { userId: '12345', uniqueId: 'same_viewer' };
  assert.equal(like('anonymous-nine', 9, anonymous), null);
  const upgraded = like('identified-one', 1, identified);
  assert.equal(upgraded?.amount, 1, 'a compatible ID enriches the existing nine likes');
  assert.equal(upgraded.sender.userId, '12345');
  assert.equal(like('anonymous-nine', 9, identified), null, 'identity enrichment cannot replay old events');
  assert.equal(like('identified-nine', 9, identified), null);
  assert.equal(like('anonymous-one', 1, anonymous)?.amount, 1, 'later sparse packets retain the verified alias');
  const renamed = { userId: '12345', uniqueId: 'renamed_viewer' };
  assert.equal(like('renamed-nine', 9, renamed), null);
  assert.equal(like('renamed-one', 1, { uniqueId: 'renamed_viewer' })?.amount, 1);

  const separate = createActions(); separate.configure([], config);
  const contribute = (id, count, user, extra = {}) => separate.ingestInteraction('like', engagement(id,
    { likeCount: count, user, ...extra }), context);
  const first = { userId: '12345', uniqueId: 'reused_handle' };
  const second = { userId: '67890', uniqueId: 'reused_handle' };
  assert.equal(contribute('first-nine', 9, first), null);
  assert.equal(contribute('invalid-profile', 1, first, { userId: '67890' }), null,
    'conflicting normalized profile IDs cannot poison aliases');
  assert.equal(contribute('second-one', 1, second), null, 'different verified IDs never share a remainder');
  assert.equal(contribute('ambiguous-name', 9, { uniqueId: 'reused_handle' }), null,
    'an ambiguous username cannot choose either verified ID');
  assert.equal(contribute('unrelated-one', 1, { uniqueId: 'unrelated_viewer' }), null);
  assert.equal(contribute('first-one', 1, first)?.amount, 1);
  assert.equal(contribute('second-eight', 8, second), null);
  assert.equal(contribute('second-last', 1, second)?.amount, 1);
  assert.equal(contribute('other-name-nine', 9, { uniqueId: 'other_name' }), null);
  assert.equal(contribute('different-name-one', 1, { uniqueId: 'different_name', userId: '98765' }), null);
  assert.equal(contribute('other-name-upgrade', 1, { uniqueId: 'other_name', userId: '54321' })?.amount, 1);
});

test('socket suspension restores only unchanged like rules and never banks disabled or replayed packets', () => {
  const config = { like: { enabled: true, threshold: 10, action: 'add_balloons', amount: 1 } };
  const actions = createActions(); actions.configure([], config);
  const like = (id, count) => actions.ingestInteraction('like', engagement(id, { likeCount: count }), context);
  assert.equal(like('nine', 9), null);
  actions.clearRules({ preserveProgress: true });
  actions.clearRules({ preserveProgress: true });
  assert.equal(actions.interactionCount, 0, 'a detached game cannot leave active rules behind');
  assert.equal(like('disabled', 100), null);
  assert.throws(() => actions.configure([], { like: { ...config.like, threshold: 0 } }));
  actions.configure([], config);
  assert.equal(like('nine', 9), null);
  assert.equal(like('disabled', 100), null);
  assert.equal(like('one', 1)?.amount, 1, 'same configuration restores only previously earned partial likes');
  for (const patch of [{ enabled: false }, { threshold: 11 }, { action: 'pop_balloons' }, { amount: 2 }]) {
    const changed = createActions(); changed.configure([], config);
    assert.equal(changed.ingestInteraction('like', engagement('before-change', { likeCount: 9 }), context), null);
    changed.clearRules({ preserveProgress: true });
    changed.configure([], { like: { ...config.like, ...patch } });
    assert.equal(changed.ingestInteraction('like', engagement('after-change'), context), null,
      'a changed or disabled binding discards prior progress: ' + JSON.stringify(patch));
  }
  const reset = createActions(); reset.configure([], config);
  reset.ingestInteraction('like', engagement('before-reset', { likeCount: 9 }), context);
  reset.clearRules({ preserveProgress: true }); reset.clearRules(); reset.configure([], config);
  assert.equal(reset.ingestInteraction('like', engagement('after-reset'), context), null,
    'ordinary clearRules clears even suspended progress');
});

test('unchanged or gift-only config retains like remainder; changed like rules discard old progress without replay', () => {
  const actions = createActions(); const config = interactionRules();
  const like = (id, likeCount) => actions.ingestInteraction('like', engagement(id, { likeCount }), context);
  actions.configureInteractions(config); assert.equal(like('a', 80), null);
  actions.configure([binding], interactionRules()); actions.configure([binding]);
  assert.equal(like('b', 20).amount, 2);
  assert.equal(like('c', 90), null);
  actions.configureInteractions({ ...config, like: { ...config.like, threshold: 10 } });
  assert.equal(like('c', 90), null); assert.equal(like('d', 1), null);
  assert.equal(like('e', 9).amount, 2);
  assert.equal(like('f', 9), null);
  actions.configureInteractions({ ...config, like: { ...config.like, threshold: 10, amount: 3 } });
  assert.equal(like('g', 1), null);
  actions.configureInteractions({ ...config, like: { ...config.like, enabled: false } });
  assert.equal(like('h', 1000), null);
  actions.configureInteractions(config);
  assert.equal(like('i', 99), null); assert.equal(like('j', 1).amount, 2);
});

test('follows reward each real user once per room/channel across ID changes, renamed handles and richer profiles', () => {
  const actions = createActions(); actions.configureInteractions(interactionRules());
  const follow = (id, patch, scope = context) => actions.ingestInteraction('follow', engagement(id, patch), scope);
  assert.equal(follow('f1').amount, 10);
  assert.equal(follow('f1'), null); assert.equal(follow('f2'), null);
  assert.equal(follow('f3', { user: { userId: '12345', uniqueId: 'renamed_user' } }), null);
  assert.equal(follow('f4', { user: { uniqueId: 'renamed_user' } }), null);
  assert.equal(follow('f5', { user: { uniqueId: 'new_sender' } }).amount, 10);
  assert.equal(follow('f6', { user: { userId: '45678', uniqueId: 'new_sender' } }), null);
  assert.equal(follow('f7', { user: { userId: '45678', uniqueId: 'another_handle' } }), null);
  actions.configureInteractions({ follow: { enabled: true, action: 'upgrade_weapon', amount: 5 } });
  assert.equal(follow('f8'), null, 'rule edits never reauthorize an earlier follow');
  assert.equal(follow('f1', {}, { ...context, roomId: '700002' }).amount, 5);
  assert.equal(follow('f1', {}, { ...context, username: 'new_channel' }).amount, 5);
  assert.equal(follow('f1', { user: { uniqueId: 'impostor' } }), null);
});

test('interactions reject history, tests, invalid scope, identities and ambiguous counts without consuming receipts', () => {
  const actions = createActions(); actions.configureInteractions({ ...interactionRules(), like: { ...interactionRules().like, threshold: 1 } });
  for (const type of ['like', 'follow']) {
    for (const flag of ['initial', 'isInitial', 'history', 'isHistory', 'historical', 'isHistorical', 'replay', 'isReplay', 'isTest', 'test', 'synthetic']) {
      assert.equal(actions.ingestInteraction(type, engagement('reject', { [flag]: true }), context), null);
      assert.equal(actions.ingestInteraction(type, engagement('reject'), { ...context, meta: { [flag]: 'true' } }), null);
    }
    for (const scope of [{}, { ...context, roomId: '' }, { ...context, roomId: 'shared-owner:preview_channel' },
      { ...context, roomId: 'journal-id' }, { ...context, username: '' }, { ...context, meta: { source: 'test' } },
      { ...context, meta: { channel: 'different_account', source: 'live' } }])
      assert.equal(actions.ingestInteraction(type, engagement('reject'), scope), null);
    for (const value of [null, [], {}, engagement('reject', { user: {} }), engagement('reject', { userId: '777' }),
      engagement('reject', { user: { userId: 1.5, uniqueId: 'sender_one' } }), engagement('reject', { roomId: '700002' }),
      engagement('reject', { common: { roomId: '0' } }), engagement('reject', { broadcastChannel: 'another_account' })])
      assert.equal(actions.ingestInteraction(type, value, context), null);
    assert.ok(actions.ingestInteraction(type, engagement('reject'), context));
  }
  assert.equal(actions.ingestInteraction('share', engagement('share'), context), null);
  for (const likeCount of [undefined, 0, -1, 1.2, Infinity, 'invalid'])
    assert.equal(actions.ingestInteraction('like', engagement('bad-count', { likeCount }), context), null);
  assert.equal(actions.ingestInteraction('like', engagement('ambiguous', { isDelta: false, likeCount: 20 }), context), null);
  assert.equal(actions.ingestInteraction('like', engagement('total-only', { likeCount: undefined, totalLikeCount: 1000 }), context), null);
  assert.equal(actions.ingestInteraction('follow', engagement(undefined), context), null);
});

test('likes reuse shared snake-case and room-total batch IDs without treating room totals as sender contributions', () => {
  const actions = createActions(); actions.configureInteractions({ like: { enabled: true, threshold: 10, action: 'add_balloons', amount: 1 } });
  const packet = { like_count: '25', total_like_count: '999999', userInfo: { unique_id: 'sender_one' } };
  assert.equal(actions.ingestInteraction('like', packet, context).amount, 2);
  assert.equal(actions.ingestInteraction('like', packet, context), null);
  assert.equal(actions.ingestInteraction('like', { ...packet, like_count: 5, total_like_count: '1000000' }, context).amount, 1);
  const common = { common: { msg_id: 'snake-id', room_id: context.roomId }, user: { unique_id: 'sender_one' }, like_count: 10 };
  assert.equal(actions.ingestInteraction('like', common, context).amount, 1);
  assert.equal(actions.ingestInteraction('like', common, context), null);
});

test('interaction receipt and amount caps fail closed with no eviction or partially consumed packet', () => {
  const actions = createActions({ maxReceipts: 2 }); actions.configureInteractions(interactionRules());
  assert.throws(() => actions.ingestInteraction('follow', engagement('full'), context), /capacity/);
  assert.equal(actions.receiptCount, 0, 'both follow aliases and event receipt must fit atomically');
  actions.ingestInteraction('like', engagement('one'), context); actions.ingestInteraction('like', engagement('two'), context);
  assert.throws(() => actions.ingestInteraction('like', engagement('three'), context), /capacity/);
  assert.equal(actions.ingestInteraction('like', engagement('one'), context), null);
  const huge = createActions(); huge.configureInteractions({ like: { enabled: true, threshold: 1, action: 'add_balloons', amount: 1000 } });
  assert.throws(() => huge.ingestInteraction('like', engagement('count-overflow', { likeCount: 1000001 }), context), /capacity/);
  assert.throws(() => huge.ingestInteraction('like', engagement('amount-overflow', { likeCount: 1001 }), context), /capacity/);
  assert.equal(huge.receiptCount, 0);
  assert.equal(huge.ingestInteraction('like', engagement('max', { likeCount: 1000 }), context).amount, 1000000);
});

test('WebSocket SDK engagement stays opt-in, configures atomically, reuses one owner and dedups reconnects/reattach', async t => {
  const { bridge, sdk, game } = await fixture(t); await game.status('disconnected');
  await game.barrier(); assert.equal(sdk.connections.length, 0);
  game.send({ type: 'connect', username: 'preview_channel' }); await game.status('connected');
  const first = sdk.connections[0];
  first.emit('like', engagement('before-enable', { likeCount: 199 }));
  first.emit('follow', engagement('follow-before-enable'));
  await game.barrier(); assert.equal(game.messages.some(m => m.type === 'action'), false);
  game.send({ type: 'configure', rules: [binding], interactions: interactionRules() });
  assert.equal((await game.take(m => /2 interactions enabled/.test(m.message))).status, 'connected');
  first.emit('like', engagement('before-enable', { likeCount: 199 }));
  first.emit('follow', engagement('new-follow-id-same-user'));
  first.emit('like', engagement('pending', { likeCount: 80 }));
  await game.barrier(); assert.equal(game.messages.some(m => m.type === 'action'), false);
  game.send({ type: 'configure', rules: [], interactions: { follow: { enabled: true, action: 'upgrade_weapon', amount: 10 } } });
  await game.status('error');
  first.emit('gift', gift()); assert.equal((await game.take(m => m.type === 'action')).amount, 2);
  first.emit('like', engagement('batch', { likeCount: 275, repeatEnd: false }));
  assert.equal((await game.take(m => m.type === 'action')).amount, 6);
  first.emit('like', engagement('batch', { likeCount: 275 }));
  const other = { user: { uniqueId: 'follow_sender' } };
  first.emit('follow', engagement('social-follow', other));
  assert.equal((await game.take(m => m.type === 'action')).amount, 10);
  first.emit('social', engagement('social-follow', { ...other, label: 'follow' }));
  first.emit('social', engagement('another-follow-id', { ...other, label: 'follow' }));
  first.emit('social', engagement('share', { user: { uniqueId: 'share_sender' }, label: 'share' }));
  first.emit('like', engagement('wrong-room', { likeCount: 100, common: { roomId: '700002' } }));
  first.emit('like', engagement('test-packet', { likeCount: 100 }), { source: 'test' });
  game.send({ type: 'connect', username: 'preview_channel' }); await game.barrier();
  assert.equal(sdk.connections.length, 1); assert.equal(game.messages.some(m => m.type === 'action'), false);
  game.send({ type: 'disconnect' }); await game.status('disconnected');
  for (const name of ['gift', 'like', 'follow', 'social']) assert.equal(first.listenerCount(name), 0);
  game.send({ type: 'connect', username: 'preview_channel' }); await game.status('connected');
  const second = sdk.connections[1];
  second.emit('like', engagement('batch', { likeCount: 275 }));
  second.emit('follow', engagement('reconnected-follow', other));
  second.emit('like', engagement('reconnected-like', { likeCount: 45 }));
  assert.equal((await game.take(m => m.type === 'action')).amount, 2, '55 remainder survives explicit reconnect');
  await game.barrier(); assert.equal(game.messages.some(m => m.type === 'action'), false);
  const closed = once(game.socket, 'close'); game.socket.close(); await closed;
  const next = await client(t, bridge); await next.status('disconnected');
  next.send({ type: 'connect', username: 'preview_channel' }); await next.status('connected');
  sdk.connections[2].emit('like', engagement('socket-disabled', { likeCount: 100 }));
  sdk.connections[2].emit('follow', engagement('socket-disabled-follow', { user: { uniqueId: 'third_sender' } }));
  await next.barrier(); assert.equal(next.messages.some(m => m.type === 'action'), false);
  next.send({ type: 'configure', rules: [], interactions: interactionRules() }); await next.take(m => /2 interactions enabled/.test(m.message));
  sdk.connections[2].emit('like', engagement('socket-disabled', { likeCount: 100 }));
  sdk.connections[2].emit('follow', engagement('reassigned-follow', { user: { uniqueId: 'third_sender' } }));
  await next.barrier(); assert.equal(next.messages.some(m => m.type === 'action'), false);
});

test('game socket reattach preserves 9+1 only in the same confirmed room and retains dedup receipts', async t => {
  const sdk = fakeSdk(); let roomId = context.roomId;
  const bridge = await createBridge({ port: 0, env: {}, liveOptions: { ownerGuard: async () => [],
    createConnection: async () => {
      const connection = await sdk.createConnection();
      connection.connect = async () => { connection.isConnected = true; return { roomId }; };
      return connection;
    } } });
  t.after(() => bridge.close());
  let game = await client(t, bridge); await game.status('disconnected');
  const config = { like: { enabled: true, threshold: 10, action: 'add_balloons', amount: 1 },
    follow: { enabled: true, action: 'add_balloons', amount: 10 } };
  async function connect() {
    game.send({ type: 'configure', rules: [], interactions: config });
    await game.take(m => /2 interactions enabled/.test(m.message));
    game.send({ type: 'connect', username: context.username }); await game.status('connected');
    return sdk.connections.at(-1);
  }
  async function reattach() {
    const source = sdk.connections.at(-1);
    const closed = once(game.socket, 'close'); game.socket.close(); await closed;
    await until(() => source.disconnectCount > 0);
    game = await client(t, bridge); await game.status('disconnected');
    return connect();
  }
  async function changeRoom(nextRoom) {
    game.send({ type: 'disconnect' }); await game.status('disconnected');
    roomId = nextRoom; return connect();
  }
  let source = await connect();
  source.emit('like', engagement('socket-nine', { likeCount: 9 }));
  source.emit('follow', engagement('follow-before-socket'));
  assert.equal((await game.take(m => m.type === 'action')).amount, 10);
  await game.barrier(); assert.equal(game.messages.some(m => m.type === 'action'), false);
  source = await reattach();
  source.emit('like', engagement('socket-nine', { likeCount: 9 }));
  source.emit('follow', engagement('follow-after-socket'));
  source.emit('like', engagement('socket-one'));
  assert.equal((await game.take(m => m.type === 'action')).amount, 1, 'same-room socket reattach restores nine likes');
  source.emit('like', engagement('socket-one'));
  await game.barrier(); assert.equal(game.messages.some(m => m.type === 'action'), false);
  source.emit('like', engagement('room-nine', { likeCount: 9 }));
  await game.barrier();
  await changeRoom('700002'); // No packets: the verified connected status itself must reset pending counts.
  source = await changeRoom(context.roomId);
  source.emit('like', engagement('back-to-room-one'));
  source.emit('like', engagement('socket-nine', { likeCount: 9 }));
  source.emit('follow', engagement('follow-after-room-return'));
  await game.barrier(); assert.equal(game.messages.some(m => m.type === 'action'), false,
    'returning to an old room restores neither old progress nor old event/follow eligibility');
  source.emit('like', engagement('back-to-room-eight', { likeCount: 8 }));
  await game.barrier();
  roomId = '700002'; source = await reattach();
  source.emit('like', engagement('new-room-one'));
  await game.barrier(); assert.equal(game.messages.some(m => m.type === 'action'), false);
  source.emit('like', engagement('new-room-nine', { likeCount: 9 }));
  assert.equal((await game.take(m => m.type === 'action')).amount, 1);
});

test('SDK retry ignores retired attempt callbacks and keeps current like/follow listeners on the same session', async t => {
  const scheduled = new Map(); let timerId = 0;
  const sessionTimers = { setTimeout(callback, ms) { const id = ++timerId; scheduled.set(id, { callback, ms }); return id; },
    clearTimeout(id) { scheduled.delete(id); } };
  const sdk = fakeSdk(), received = [], statuses = [];
  const live = createLive({ env: {}, sessionTimers, ownerGuard: async () => [], createConnection: sdk.createConnection,
    onGift() {}, onLike: (payload, scope) => received.push({ type: 'like', payload, scope }),
    onFollow: (payload, scope) => received.push({ type: 'follow', payload, scope }), onStatus: value => statuses.push(value) });
  t.after(() => live.close()); await live.start('preview_channel');
  const old = sdk.connections[0], lateLike = old.listeners('like')[0], lateFollow = old.listeners('follow')[0];
  old.emit('disconnected');
  const retry = [...scheduled.entries()].find(([, value]) => value.ms < 10000);
  assert.ok(retry); scheduled.delete(retry[0]); retry[1].callback();
  for (let attempt = 0; statuses.at(-1).status !== 'connected' && attempt < 100; attempt++) await delay(1);
  assert.equal(sdk.connections.length, 2);
  lateLike(engagement('stale-like')); lateFollow(engagement('stale-follow'));
  assert.equal(received.length, 0);
  const current = sdk.connections[1]; current.emit('like', engagement('current-like'));
  current.emit('social', engagement('current-follow', { label: 'follow' }));
  assert.deepEqual(received.map(value => value.type), ['like', 'follow']);
  for (const value of received) assert.deepEqual(value.scope, { ...context, meta: undefined });
  live.stop();
  for (const connection of sdk.connections) for (const name of ['like', 'follow', 'social']) assert.equal(connection.listenerCount(name), 0);
});

test('interaction overflow at normal WebSocket entry reports error, stops SDK and retains accepted receipts', async t => {
  const { game, sdk } = await fixture(t); await game.status('disconnected');
  game.send({ type: 'configure', rules: [], interactions: { like: { enabled: true, threshold: 1, action: 'pop_balloons', amount: 1000 } } });
  await game.take(m => /1 interactions enabled/.test(m.message));
  game.send({ type: 'connect', username: 'preview_channel' }); await game.status('connected');
  sdk.connections[0].emit('like', engagement('accepted', { likeCount: 1 }));
  assert.equal((await game.take(m => m.type === 'action')).amount, 1000);
  sdk.connections[0].emit('like', engagement('overflow', { likeCount: 1001 }));
  assert.match((await game.status('error')).message, /capacity/); assert.ok(sdk.connections[0].disconnectCount > 0);
  game.send({ type: 'connect', username: 'preview_channel' }); await game.status('connected');
  sdk.connections[1].emit('like', engagement('accepted', { likeCount: 1 }));
  await game.barrier(); assert.equal(game.messages.some(m => m.type === 'action'), false);
});

test('shared SSE dispatches optional likes/follows through the current owner and scopes reconnect receipts to the real room', async t => {
  const { createGameLiveServer } = require('../../../work/ring-release-7038/launcher/lib/game-live-server.cjs');
  const observers = new Set(); let ensures = 0, direct = 0;
  const state = { status: 'connected', username: 'preview_channel', roomId: context.roomId };
  const owner = await createGameLiveServer({ ensureLive: async () => { ensures++; return state; }, getStatus: () => state,
    observe(observer) { observers.add(observer); return () => observers.delete(observer); } });
  t.after(() => owner.close());
  const { game } = await fixture(t, { env: { MNG_SHARED_LIVE_URL: owner.url, MNG_SHARED_LIVE_TOKEN: owner.token },
    liveOptions: { createConnection() { direct++; throw new Error('independent SDK forbidden'); } } });
  await game.status('disconnected');
  game.send({ type: 'configure', rules: [], interactions: interactionRules() }); await game.take(m => /2 interactions enabled/.test(m.message));
  assert.equal(ensures, 0);
  const publish = (type, payload) => { for (const observer of observers) observer.event(type, payload, state); };
  const like = engagement('sse-like', { likeCount: 250 }); const follow = engagement('sse-follow');
  for (let round = 0; round < 3; round++) {
    if (round === 2) state.roomId = '700002';
    game.send({ type: 'connect', username: 'preview_channel' }); await game.status('connected');
    publish('like', like); publish('follow', follow);
    if (round !== 1) {
      assert.equal((await game.take(m => m.type === 'action')).amount, 4);
      assert.equal((await game.take(m => m.type === 'action')).amount, 10);
    }
    publish('like', like); publish('follow', engagement('sse-follow-new-id'));
    // A fresh ordered owner event serves as the SSE delivery barrier.
    publish('like', engagement('sse-barrier-' + round, { likeCount: round === 1 ? 100 : 50 }));
    assert.equal((await game.take(m => m.type === 'action')).amount, 2);
    assert.equal(game.messages.some(m => m.type === 'action'), false);
    game.send({ type: 'disconnect' }); await game.status('disconnected');
    for (let attempt = 0; observers.size && attempt < 100; attempt++) await delay(1);
    assert.equal(observers.size, 0); assert.equal(state.status, 'connected');
  }
  assert.equal(ensures, 3); assert.equal(direct, 0);
  assert.equal(JSON.stringify(game.messages).includes(owner.token), false);
});

async function until(predicate) {
  for (let attempt = 0; !predicate() && attempt < 200; attempt++) await delay(2);
  assert.ok(predicate(), 'fixture did not reach the expected owner cursor');
}
for (const kind of ['owner', 'forza']) test(`${kind} HTTP dispatches room-scoped engagement, skips attach history and dedups journal/reconnect replays`, async t => {
  const rows = [
    { seq: 1, value: { type: 'like', ...engagement('attach-like', { likeCount: 999 }) } },
    { seq: 2, value: { type: 'follow', ...engagement('attach-follow') } }
  ];
  const routes = []; let journal = 'engagement-journal', afterSeen = -1, baselineReads = 0;
  const state = { status: 'connected', username: context.username, roomId: context.roomId };
  const env = kind === 'owner' ? { MNG_LIVE_OWNER_URL: 'http://127.0.0.1:31975', MNG_LIVE_OWNER_TOKEN: 'private-fixture-token' }
    : { MNG_FORZA_PUBLISHER_URL: 'http://127.0.0.1:44181', MNG_FORZA_PUBLISHER_TOKEN: 'private-fixture-token' };
  const { game, sdk } = await fixture(t, { env, liveOptions: { pollMs: 1,
    request: async (_base, route) => {
      routes.push(route); if (route === '/connect') return {};
      const after = Number(new URL(route, 'http://fixture.invalid').searchParams.get('after'));
      afterSeen = after;
      if (!rows.length) baselineReads++;
      return { schemaVersion: 1, ...(kind === 'owner' ? { sessionId: journal } : {}), status: { ...state },
        events: rows.filter(row => row.seq > after) };
    } } });
  await game.status('disconnected');
  game.send({ type: 'configure', rules: [], interactions: interactionRules() }); await game.take(m => /2 interactions enabled/.test(m.message));
  game.send({ type: 'connect', username: context.username }); await game.status('connected'); await until(() => afterSeen === 2);
  await game.barrier(); assert.equal(game.messages.some(m => m.type === 'action'), false);
  const append = (type, id, patch = {}, meta = {}) => rows.push({ seq: (rows.at(-1)?.seq || 0) + 1, ...meta, value: { type, ...engagement(id, patch) } });
  append('like', 'delta-like', { likeCount: 250, totalLikeCount: 999999 }); append('follow', 'delta-follow');
  assert.equal((await game.take(m => m.type === 'action')).amount, 4);
  assert.equal((await game.take(m => m.type === 'action')).amount, 10);
  append('like', 'delta-like', { likeCount: 250 }); append('follow', 'new-follow-id');
  append('like', 'history-like', { likeCount: 100, isReplay: true });
  append('like', 'test-like', { likeCount: 100 }, { source: 'test' });
  append('follow', 'test-follow', { user: { uniqueId: 'test_sender' } }, { isTest: true });
  await until(() => afterSeen === rows.at(-1).seq); await game.barrier();
  assert.equal(game.messages.some(m => m.type === 'action'), false);
  if (kind === 'owner') {
    journal = 'new-engagement-journal'; rows.length = 0; const before = baselineReads;
    await until(() => baselineReads >= before + 2);
    append('like', 'delta-like', { likeCount: 250 }); append('follow', 'follow-after-journal-restart');
  }
  append('like', 'fresh-after-journal', { likeCount: 50 });
  assert.equal((await game.take(m => m.type === 'action')).amount, 2);
  await until(() => afterSeen === rows.at(-1).seq);
  game.send({ type: 'disconnect' }); await game.status('disconnected');
  game.send({ type: 'connect', username: context.username }); await game.status('connected');
  await until(() => afterSeen === rows.at(-1).seq);
  append('like', 'delta-like', { likeCount: 250 }); append('follow', 'follow-after-reconnect');
  append('like', 'same-room-fresh', { likeCount: 100 });
  assert.equal((await game.take(m => m.type === 'action')).amount, 2);
  await until(() => afterSeen === rows.at(-1).seq);
  state.roomId = '700002'; append('like', 'delta-like', { likeCount: 100 }); append('follow', 'delta-follow');
  assert.equal((await game.take(m => m.type === 'action')).amount, 2);
  assert.equal((await game.take(m => m.type === 'action')).amount, 10);
  await until(() => afterSeen === rows.at(-1).seq); await game.barrier();
  assert.equal(game.messages.some(m => m.type === 'action'), false);
  assert.equal(sdk.connections.length, 0); assert.equal(routes.includes('/disconnect'), false);
  if (kind === 'forza') assert.ok(routes.every(route => route.startsWith('/poll?')));
  assert.equal(JSON.stringify(game.messages).includes('private-fixture-token'), false);
});

test('legacy HTTP owners without real room metadata cannot invent per-room engagement scopes', async t => {
  const received = []; let reads = 0;
  const live = createLive({ env: { MNG_LIVE_OWNER_URL: 'http://127.0.0.1:31975', MNG_LIVE_OWNER_TOKEN: 'private' },
    onStatus() {}, onGift: value => received.push(value), onLike: value => received.push(value), onFollow: value => received.push(value), pollMs: 1,
    request: async (_base, route) => {
      if (route === '/connect') return {};
      return { schemaVersion: 1, sessionId: 'legacy-journal', status: { status: 'connected', username: context.username },
        events: ++reads === 2 ? ['like', 'follow', 'gift'].map((type, index) => ({ seq: index + 1,
          value: { ...gift({ eventId: 'legacy-' + type, likeCount: 100 }), type } })) : [] };
    } });
  t.after(() => live.close()); await live.start(context.username); await until(() => reads >= 3);
  live.stop(); assert.deepEqual(received.map(value => value.type), ['gift']);
});

test('standalone copied desktop bridge starts and emits interactions with no workspace source imports', async t => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'balloon-bridge-standalone-'));
  const bridgeRoot = path.join(temporary, 'Desktop', 'Balonlu Ev', 'bridge');
  fs.cpSync(path.resolve(__dirname, '../bridge'), bridgeRoot, { recursive: true });
  assert.equal(fs.existsSync(path.resolve(bridgeRoot, '../../../work/ring-release-7038')), false);
  const script = String.raw`
    const path = require('node:path');
    const { EventEmitter } = require('node:events');
    const { createBridge } = require(path.join(process.argv[1], 'server.cjs'));
    createBridge({ port: 0, liveOptions: { ownerGuard: async () => [], createConnection: async () => {
      const connection = new EventEmitter(); connection.disconnect = () => {};
      connection.connect = async () => {
        setImmediate(() => {
          const user = { uniqueId: 'desktop_sender' };
          connection.emit('like', { msgId: 'desktop-like', likeCount: 250, user });
          connection.emit('follow', { msgId: 'desktop-follow', user });
        });
        return { roomId: '700001' };
      };
      return connection;
    } } }).then(bridge => process.stdout.write(JSON.stringify({ url: bridge.url }) + '\n'))
      .catch(error => { process.stderr.write(error.stack); process.exitCode = 1; });
  `;
  const child = spawn(process.execPath, ['-e', script, bridgeRoot], { cwd: temporary, windowsHide: true,
    env: { BALLOON_NODE_MODULES: path.dirname(path.dirname(installed('ws'))) } });
  let stderr = ''; child.stderr.on('data', bytes => { stderr += bytes; });
  t.after(async () => {
    if (child.exitCode === null && child.signalCode === null) { const stopped = once(child, 'exit'); child.kill(); await stopped; }
    const target = path.resolve(temporary), root = path.resolve(os.tmpdir());
    assert.ok(target.startsWith(root + path.sep) && path.basename(target).startsWith('balloon-bridge-standalone-'));
    fs.rmSync(target, { recursive: true, force: true });
  });
  const address = await new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => reject(new Error('Standalone bridge startup timeout: ' + stderr)), 3000);
    child.stdout.on('data', bytes => {
      output += bytes;
      if (!output.includes('\n')) return;
      clearTimeout(timer);
      try { resolve(JSON.parse(output.split('\n')[0])); } catch (error) { reject(error); }
    });
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('exit', code => { clearTimeout(timer); reject(new Error(`Standalone bridge exited ${code}: ${stderr}`)); });
  });
  const game = await client(t, address); await game.status('disconnected');
  game.send({ type: 'configure', rules: [], interactions: interactionRules() }); await game.take(m => /2 interactions enabled/.test(m.message));
  game.send({ type: 'connect', username: context.username }); await game.status('connected');
  assert.equal((await game.take(m => m.type === 'action')).amount, 4);
  assert.equal((await game.take(m => m.type === 'action')).amount, 10);
  assert.equal(stderr, '');
});
