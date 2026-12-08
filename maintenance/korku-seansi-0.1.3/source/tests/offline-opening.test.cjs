'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { createBridge } = require('../bridge/main.cjs');
const { atomicJSON, readJSON } = require('../bridge/storage.cjs');
// Read-only imports from the supported Launcher; no Electron or SDK is started.
const launcherSource = process.env.TIKMNG_MARKET_TEST_LAUNCHER_SOURCE || 'D:/TikMnG-Korku-Hotfix-20261207/source';
const { createGameLiveServer } = require(path.join(launcherSource, 'lib/game-live-server.cjs'));
const { waitForReady } = require(path.join(launcherSource, 'lib/market-package.cjs'));
const verification = path.resolve(__dirname, '../../verification');

async function until(check, message) {
  const deadline = Date.now() + 4000;
  while (!check()) {
    if (Date.now() > deadline) assert.fail(message);
    await new Promise(resolve => setTimeout(resolve, 20));
  }
}

async function fixture(t, { launchUsername = '@saved.owner', failure = 'offline', corrupt = false } = {}) {
  fs.mkdirSync(verification, { recursive: true });
  const root = fs.mkdtempSync(path.join(verification, 'offline-runtime-'));
  const game = path.join(root, 'game'), data = path.join(root, 'data');
  const runtimeDir = path.join(game, 'TikMnGLauncher');
  fs.mkdirSync(runtimeDir, { recursive: true });
  fs.mkdirSync(data);
  // Reproduce the package's owner/bridge layout, using the exact isolated files.
  fs.copyFileSync(path.resolve(__dirname, '../distribution/owner.cjs'), path.join(runtimeDir, 'owner.cjs'));
  fs.cpSync(path.resolve(__dirname, '../bridge'), path.join(runtimeDir, 'bridge'), { recursive: true });
  const { startRuntime } = require(path.join(runtimeDir, 'owner.cjs'));
  const settings = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/published-default-actions-v1.json'), 'utf8'));
  assert.equal(settings.rules.length, 12);
  settings.account = 'saved.owner';
  const protectedFiles = new Map();
  function protect(relative, content) {
    const file = path.join(data, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
    protectedFiles.set(file, fs.readFileSync(file));
  }
  protect('tikmng-actions-v1.json', corrupt ? '{broken-user-settings' : JSON.stringify(settings, null, 2));
  protect('survival-wins-v1.json', '{"schema":4,"campaignWins":3,"stage":4}');
  protect('story-voice/selected.json', 'existing user selection, even malformed, wins');
  protect('story-voice/custom.wav', 'user story audio');
  protect('announcer-voice/selected.json', 'existing user silence wins');
  protect('user-sounds/catalog-v1.json', '{"schema":1,"entries":[]}');
  protect('microphone-v1.json', '{"enabled":false}');
  protect('window-v1.json', '{"width":1280,"height":800}');
  const modules = path.join(root, 'node_modules');
  for (const name of ['ws', 'tiktok-live-connector']) {
    const directory = path.join(modules, name);
    fs.mkdirSync(directory, { recursive: true });
    fs.writeFileSync(path.join(directory, 'index.js'), 'throw Error("SDK execution forbidden in offline regression");');
  }
  const calls = [], observers = new Set(), deferredTimers = new Map();
  let liveStatus = { status: 'disconnected', username: 'saved.owner', roomId: '' };
  let succeed = false, runtime, bridge, spawnCount = 0;
  const server = await createGameLiveServer({
    async ensureLive(name) {
      calls.push(name);
      liveStatus = succeed
        ? { status: 'connected', username: name, roomId: '7560000000000000001' }
        : { status: 'error', username: name, reason: failure, roomId: '' };
      return liveStatus;
    },
    getStatus: () => liveStatus,
    observe(observer) { observers.add(observer); return () => observers.delete(observer); },
    getGifts: () => []
  });
  t.after(async () => {
    runtime?.close();
    bridge?.close();
    await server.close();
    for (const [file, before] of protectedFiles) assert.deepEqual(fs.readFileSync(file), before, file);
    assert.equal(path.dirname(fs.realpathSync(root)), fs.realpathSync(verification));
    fs.rmSync(root, { recursive: true });
  });
  const env = { MARKET_GAME_ROOT: game, MARKET_USER_DATA: data, MARKET_LAUNCH_USERNAME: launchUsername,
    MNG_SHARED_LIVE_URL: server.url, MNG_SHARED_LIVE_TOKEN: server.token, BALLOON_NODE_MODULES: modules };
  const child = Object.assign(new EventEmitter(), { pid: 424242, exitCode: null, signalCode: null });
  const executable = path.join(game, 'LastCallMarket.exe');
  const startedAt = Date.now();
  async function open() {
    runtime = await startRuntime({ env, readProcesses: async () => [],
      bridgeFactory(options) {
        bridge = createBridge({ ...options, liveOptions: { ...options.liveOptions,
          // Keep automatic LIVE backoff inert. The explicit second request must retry.
          sessionTimers: {
            setTimeout(callback, delay) { const id = {}; deferredTimers.set(id, { callback, delay }); return id; },
            clearTimeout(id) { deferredTimers.delete(id); }
          }
        } });
        return bridge;
      },
      start(file, args, options) {
        spawnCount++;
        assert.equal(file, executable);
        assert.ok(args.includes('-offline') && args.includes('-autohost'));
        assert.equal(options.env.MARKET_QA, '0');
        // Only Unity is injected: these are readiness fixtures, not real game QA.
        atomicJSON(path.join(game, 'control/state.json'), { ready: true, at: new Date().toISOString(), phase: 'title' });
        atomicJSON(path.join(game, 'control/diagnostics.json'), { at: new Date().toISOString() });
        return child;
      }
    });
    return runtime;
  }
  const heartbeat = () => readJSON(path.join(game, 'control/market-owner-ready.json'));
  const request = id => {
    const row = { id, action: 'connect', account: 'saved.owner' };
    atomicJSON(path.join(game, 'control/outbox/request-' + id + '.json'), row);
    bridge.tick();
  };
  return { game, data, calls, open, request, heartbeat, child, observers,
    succeed() { succeed = true; },
    get spawnCount() { return spawnCount; }, get bridge() { return bridge; },
    ready: () => waitForReady({ game, executable, child: { ...child, pid: process.pid }, session: { closed: false }, startedAt,
      readProcesses: async () => [{ ProcessId: child.pid, ExecutablePath: executable }], timeoutMs: 1500 }) };
}

for (const launchUsername of ['@saved.owner', '']) {
  test('saved 12-action account opens offline without LIVE; launch selection=' + JSON.stringify(launchUsername), async t => {
    const f = await fixture(t, { launchUsername });
    await f.open();
    await new Promise(resolve => setTimeout(resolve, 60));
    assert.deepEqual(f.calls, [], 'opening must never ensure LIVE');
    assert.equal(f.bridge.status.status, 'disconnected');
    assert.equal(f.heartbeat().error, '');
    assert.equal(await f.ready(), f.child.pid);
    assert.equal(f.spawnCount, 1);
    assert.deepEqual(fs.readdirSync(path.join(f.game, 'control/outbox')), []);
  });
}

for (const failure of ['offline', 'network']) {
  test('explicit B connect ' + failure + ' stays game-ready; explicit retry connects once and replays zero requests', async t => {
    const f = await fixture(t, { launchUsername: '', failure });
    await f.open();
    assert.deepEqual(f.calls, [], 'saved username cannot create a connection intent');
    f.request('explicit-first');
    await until(() => f.calls.length === 1 && ['error', 'waiting', 'connecting'].includes(f.bridge.status.status)
      && Boolean(f.bridge.status.reason), 'first shared LIVE failure was not published');
    const failedAt = f.heartbeat().at;
    await until(() => f.heartbeat().at > failedAt, 'owner heartbeat did not refresh after failed LIVE');
    assert.equal(f.heartbeat().error, '', 'LIVE failure must stay in B status, not abort native readiness');
    assert.equal(await f.ready(), f.child.pid);
    f.request('explicit-first');
    assert.equal(f.calls.length, 1, 'same request ID must not retry');
    f.succeed();
    f.request('explicit-second');
    await until(() => f.bridge.status.status === 'connected', 'explicit retry did not attach to Launcher owner');
    assert.deepEqual(f.calls, ['saved.owner', 'saved.owner']);
    assert.equal(f.observers.size, 1, 'only one shared subscription');
    f.request('explicit-second');
    assert.equal(f.calls.length, 2);
    assert.equal(f.spawnCount, 1);
    assert.equal(await f.ready(), f.child.pid);
  });
}

test('corrupt user settings still fail visibly and remain untouched; no native spawn or LIVE', async t => {
  const f = await fixture(t, { corrupt: true });
  await assert.rejects(f.open(), /JSON|property|Unexpected|Expected/i);
  assert.equal(f.spawnCount, 0);
  assert.deepEqual(f.calls, []);
});

test('durable bridge faults still reach the owner heartbeat and reject launch readiness', async t => {
  const f = await fixture(t);
  await f.open();
  fs.writeFileSync(path.join(f.data, 'tikmng-actions-v1.json'), '{temporary-corruption');
  f.bridge.tick();
  assert.equal(f.bridge.status.status, 'error');
  await until(() => Boolean(f.heartbeat().error), 'durable fault was hidden from launch readiness');
  await assert.rejects(f.ready(), /Market bridge:/);
  // Restore this test fixture only, allowing the preservation assertion to run.
  const saved = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures/published-default-actions-v1.json'), 'utf8'));
  saved.account = 'saved.owner';
  fs.writeFileSync(path.join(f.data, 'tikmng-actions-v1.json'), JSON.stringify(saved, null, 2));
});
