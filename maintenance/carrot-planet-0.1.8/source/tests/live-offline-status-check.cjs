'use strict';
// The normal native outbox -> desktop -> LIVE -> status/inbox path. Only the
// app, game, SDK, owner HTTP responses and timers are fixtures. No real account.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const { createRequire } = require('node:module');
const { EventEmitter } = require('node:events');
const project = path.resolve(__dirname, '..'), desktopFile = path.join(project, 'desktop.cjs');
const liveFile = path.join(project, 'bridge/lib/live.cjs'), roomId = '7560000000000000001';
const flush = () => new Promise(setImmediate);
const chosen = { schema: 1, rules: [{ giftId: '1', action: 'plant', amount: 13 }], interactions: {}, viewerJoin: { enabled: false, seconds: 60 } };
function timeouts() {
  let now = 0, serial = 0;
  const jobs = new Map();
  return { jobs,
    setTimeout(fn, ms) { const id = ++serial; jobs.set(id, { fn, at: now + ms }); return id; },
    clearTimeout(id) { jobs.delete(id); },
    async advance(ms) {
      const target = now + ms;
      for (;;) {
        const next = [...jobs].filter(([, job]) => job.at <= target).sort((a,b) => a[1].at - b[1].at)[0];
        if (!next) break;
        now = next[1].at; jobs.delete(next[0]); next[1].fn(); await flush();
      }
      now = target; await flush();
    }
  };
}
function load(file, extra = {}) {
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), { module, exports: module.exports, __dirname: path.dirname(file),
    process: { env: {}, versions: {}, platform: 'win32' }, Buffer, structuredClone, setTimeout, clearTimeout, setInterval, clearInterval,
    require(name) {
      if (name === 'electron') assert.fail('No actual Electron');
      if (name === 'node:child_process') return { spawn() { assert.fail('No real game'); }, execFile() { assert.fail('No process scan'); } };
      return createRequire(file)(name);
    }, ...extra }, { filename: file });
  return module.exports;
}
async function desktop(t, { roomStatus = 2, owner, shared, connectAttempt } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'carrot-offline-status-'));
  const gameRoot = path.join(root, 'game'), dataRoot = path.join(root, 'data'), io = path.join(gameRoot, 'control');
  fs.mkdirSync(dataRoot, { recursive: true });
  const settingsFile = path.join(dataRoot, 'tikmng-actions-v1.json'); fs.writeFileSync(settingsFile, JSON.stringify(chosen));
  const saved = fs.readFileSync(settingsFile), intervals = new Set(), time = timeouts();
  let source = { data: { status: roomStatus } }, live, liveCallbacks, starts = 0, probes = 0, commands = 0;
  const sdk = Object.assign(new EventEmitter(), {
    isConnected: false,
    async connect() { starts++; await connectAttempt?.(starts); sdk.isConnected = true; return { roomId, isConnected: true }; },
    disconnect() { sdk.isConnected = false; },
    async fetchRoomInfo(id) { probes++; assert.equal(id, roomId); if (source instanceof Error) throw source; return source; }
  });
  const app = Object.assign(new EventEmitter(), { setName() {}, setPath() {}, getPath: () => root,
    requestSingleInstanceLock: () => true, whenReady: async () => {}, quit() { app.emit('before-quit'); } });
  const { runDesktop } = load(desktopFile, {
    setInterval(fn) { const id = { fn }; intervals.add(id); return id; }, clearInterval(id) { intervals.delete(id); }
  });
  const createLive = load(liveFile, { setTimeout: time.setTimeout, clearTimeout: time.clearTimeout }).createLive;
  const env = shared ? { MNG_SHARED_LIVE_URL: shared.url, MNG_SHARED_LIVE_TOKEN: shared.token }
    : owner ? { MNG_LIVE_OWNER_URL: 'http://127.0.0.1:1', MNG_LIVE_OWNER_TOKEN: 'fixture-only' } : {};
  const runtime = runDesktop({ app, ipcMain: { handle() {} }, BrowserWindow: class { constructor() { assert.fail('Native B menu only'); } } }, {
    env: { ...env, CARROT_GAME_ROOT: gameRoot, CARROT_USER_DATA: dataRoot, BALLOON_NODE_MODULES: root },
    ensureGame: async () => ({ child: new EventEmitter() }),
    createLive(options) {
      liveCallbacks = options;
      live = createLive({ ...options, sessionTimers: time,
        ownerGuard: async () => [],
        createConnection: async () => { if (owner || shared) assert.fail('Shared owner must stay sole publisher'); return sdk; },
        request: async (_url, route) => route === '/connect' ? {} : owner()
      });
      return live;
    }
  });
  await runtime.ready;
  t.after(async () => {
    app.quit(); await flush(); assert.equal(time.jobs.size, 0); assert.equal(intervals.size, 0);
    assert.deepEqual(fs.readFileSync(settingsFile), saved, 'Status changes must not change chosen settings');
    const real = fs.realpathSync(root); assert.equal(path.dirname(real), fs.realpathSync(os.tmpdir()));
    assert.ok(path.basename(real).startsWith('carrot-offline-status-')); fs.rmSync(real, { recursive: true });
  });
  return { sdk, app, runtime, live, time, liveCallbacks, starts: () => starts, probes: () => probes,
    respond(value) { source = value; },
    status: () => JSON.parse(fs.readFileSync(path.join(io, 'bridge-status.json'))),
    inbox: () => fs.readdirSync(path.join(io, 'inbox')).map(name => JSON.parse(fs.readFileSync(path.join(io, 'inbox', name)))),
    async request(Action, Text = '') {
      fs.writeFileSync(path.join(io, 'outbox', String(++commands).padStart(12, '0') + '.json'), JSON.stringify({ Action, Text }));
      await runtime.drain();
    }
  };
}
test('normal B connect reports offline for numeric or string ended-room status despite open transport', async t => {
  for (const status of [4, '4']) {
    const h = await desktop(t, { roomStatus: status }); await h.request('connect', 'fixture_host');
    assert.equal(h.status().status, 'disconnected'); assert.match(h.status().message, /canlı yayında değil/);
    assert.equal(h.sdk.isConnected, false); assert.equal(h.starts(), 1); assert.deepEqual(h.inbox(), []);
  }
});
test('normal B connection rechecks the existing SDK room; a quiet LIVE stays connected and offline ends actions', async t => {
  const h = await desktop(t); await h.request('connect', 'fixture_host');
  assert.equal(h.status().status, 'connected'); await h.time.advance(10000);
  assert.equal(h.status().status, 'connected'); assert.equal(h.starts(), 1); assert.equal(h.probes(), 2);
  const gift = eventId => ({ giftId: '1', giftType: 0, repeatCount: 1, eventId, uniqueId: 'viewer' });
  h.sdk.emit('gift', gift('first')); h.sdk.emit('gift', gift('first')); h.sdk.emit('gift', gift('second'));
  assert.deepEqual(h.inbox().map(command => command.Amount), [13, 13]);
  h.respond({ data: { status: '4' } }); await h.time.advance(10000);
  assert.equal(h.status().status, 'disconnected'); assert.match(h.status().message, /sona erdi/);
  h.sdk.emit('gift', gift('after-end')); assert.equal(h.inbox().length, 2);
});

test('fresh matching room verification overrides a stale offline SDK snapshot', async t => {
  for (const [cachedStatus, freshStatus] of [[4, 2], ['4', '2']]) {
    const h = await desktop(t);
    h.sdk.roomInfo = { data: { status: cachedStatus, id_str: '7560000000000000002' } };
    h.respond({ data: { status: freshStatus, id_str: roomId } });
    await h.request('connect', 'fixture_host');
    assert.equal(h.status().status, 'connected', 'Cached offline metadata must not bypass the fresh SDK room query');
    assert.equal(h.status().roomId, roomId);
    assert.equal(h.probes(), 1);
    await h.time.advance(10000);
    assert.equal(h.status().status, 'connected');
    assert.equal(h.probes(), 2, 'A stale cache must not end a room that fresh checks still verify');
    assert.equal(h.starts(), 1);
  }
});

test('offline metadata for another room is unverified rather than proof the selected broadcast ended', async t => {
  const h = await desktop(t);
  h.respond({ data: { status: 4, id_str: '7560000000000000002' } });
  await h.request('connect', 'fixture_host');
  assert.equal(h.status().status, 'error');
  assert.doesNotMatch(h.status().message, /canlı yayında değil|sona erdi/);
  assert.deepEqual(h.inbox(), []);
});
test('unverified and failed room checks report error rather than claiming an active or offline LIVE', async t => {
  const h = await desktop(t, { roomStatus: undefined });
  for (const response of [null, { data: {} }]) {
    h.respond(response);
    await h.request('connect', 'fixture_host'); assert.equal(h.status().status, 'error');
    assert.doesNotMatch(h.status().message, /canlı yayında değil|sona erdi/);
  }
  h.respond({ data: { status: 2 } }); await h.request('connect', 'fixture_host');
  assert.equal(h.status().status, 'connected');
  h.respond(new Error('room query failed')); await h.time.advance(10000);
  assert.equal(h.status().status, 'error');
  assert.doesNotMatch(h.status().message, /canlı yayında değil|sona erdi/);
});
test('a stalled room check times out, and its late result cannot restore stopped status', async t => {
  const h = await desktop(t); await h.request('connect', 'fixture_host');
  let resolve; h.respond(new Promise(done => { resolve = done; }));
  await h.time.advance(10000); await h.time.advance(5000);
  assert.equal(h.status().status, 'error'); assert.doesNotMatch(h.status().message, /canlı yayında değil|sona erdi/);
  await h.request('disconnect');
  resolve({ data: { status: 2 } }); await flush();
  assert.equal(h.status().status, 'disconnected'); assert.equal(h.time.jobs.size, 0);
});

test('native disconnect cancels a pending B connection before the SDK attempt settles', async t => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const h = await desktop(t, { connectAttempt: () => gate });
  const pending = h.request('connect', 'fixture_host');
  await flush();
  try {
    assert.equal(h.status().status, 'connecting');
    assert.equal(h.starts(), 1);
    await h.request('disconnect');
    assert.equal(h.status().status, 'disconnected', 'Native disconnect must not wait for the SDK or its timeout');
    assert.equal(h.time.jobs.size, 0, 'The canceled attempt must not keep a timeout or reconnect timer');
  } finally {
    release();
    await pending;
    await flush();
  }
  assert.equal(h.status().status, 'disconnected', 'A late successful SDK response cannot reconnect after disconnect');
  assert.equal(h.sdk.isConnected, false);
  assert.deepEqual(h.inbox(), []);
});
test('shared owner distinguishes uncertain flags from verified offline/end without a separate SDK connection', async t => {
  let snapshot = { status: 'connected', username: 'fixture_host', roomId, isLive: false };
  const h = await desktop(t, { owner: () => ({ schemaVersion: 1, sessionId: 'fixture-journal', status: snapshot, events: [] }) });
  await h.request('connect', 'fixture_host'); await flush();
  assert.equal(h.status().status, 'error', 'An advisory false flag conflicts with connected; it does not prove offline');
  assert.doesNotMatch(h.status().message, /canlı yayında değil|sona erdi/);
  snapshot = { status: 'connected', username: 'fixture_host', roomId };
  await h.time.advance(200); assert.equal(h.status().status, 'connected');
  snapshot = { ...snapshot, reason: 'offline' }; await h.time.advance(200);
  assert.equal(h.status().status, 'disconnected'); assert.match(h.status().message, /canlı yayında değil/);
  snapshot = { ...snapshot, status: 'waiting', reason: 'stream-ended' }; await h.time.advance(200);
  assert.equal(h.status().status, 'disconnected'); assert.match(h.status().message, /sona erdi/); assert.equal(h.starts(), 0);
});
test('shared owner IPC without a verified room or transport cannot claim LIVE', async t => {
  let snapshot = { status: 'connected', username: 'fixture_host' };
  let envelopeRoom;
  const h = await desktop(t, { owner: () => ({ schemaVersion: 1, sessionId: 'fixture-journal', status: snapshot, roomId: envelopeRoom, events: [] }) });
  await h.request('connect', 'fixture_host'); await flush(); assert.equal(h.status().status, 'error');
  snapshot = { ...snapshot, roomId, isConnected: false }; await h.time.advance(200); assert.equal(h.status().status, 'error');
  snapshot = { status: 'connected', username: 'fixture_host' }; envelopeRoom = roomId;
  await h.time.advance(200); assert.equal(h.status().status, 'connected'); assert.equal(h.status().roomId, roomId);
  assert.equal(h.starts(), 0);
});
test('normal shutdown clears persisted connected status and ignores late publisher callbacks', async t => {
  const h = await desktop(t); await h.request('connect', 'fixture_host'); assert.equal(h.status().status, 'connected');
  h.app.quit(); assert.equal(h.status().status, 'disconnected');
  h.liveCallbacks.onStatus({ status: 'connected', username: 'fixture_host', roomId });
  assert.equal(h.status().status, 'disconnected');
});
test('Launcher 8.0.6 room verification reaches the normal B status through the real loopback broker', async t => {
  const { createLiveSession } = require(path.resolve(project, '../../outputs/carrot-016-launcher-8.0.6/lib/live-session.cjs'));
  const { createGameLiveServer } = require(path.resolve(project, '../../outputs/carrot-016-launcher-8.0.6/lib/game-live-server.cjs'));
  const time = timeouts(), observers = new Set(); let roomStatus = 2, starts = 0;
  const sdk = Object.assign(new EventEmitter(), {
    isConnected: false,
    async connect() { starts++; sdk.isConnected = true; return { roomId }; },
    disconnect() { sdk.isConnected = false; },
    async fetchRoomInfo() { return { data: { status: roomStatus } }; }
  });
  const session = createLiveSession({ createConnection: async () => sdk, timers: time,
    onStatus(status) { for (const observer of [...observers]) observer.status(status); }
  });
  const broker = await createGameLiveServer({ ensureLive: name => session.ensureStarted(name), getStatus: session.status,
    observe(observer) { observers.add(observer); return () => observers.delete(observer); }
  });
  t.after(async () => { session.close(); await broker.close(); assert.equal(time.jobs.size, 0); });
  const h = await desktop(t, { shared: broker }); await h.request('connect', 'fixture_host');
  assert.equal(h.status().status, 'connected'); assert.equal(starts, 1); assert.equal(h.starts(), 0);
  roomStatus = '4'; await time.advance(10000);
  for (let n = 0; n < 100 && h.status().status === 'connected'; n++) await flush();
  assert.equal(h.status().status, 'disconnected'); assert.match(h.status().message, /sona erdi/);
  assert.equal(starts, 1); assert.equal(h.starts(), 0); h.app.quit();
});
