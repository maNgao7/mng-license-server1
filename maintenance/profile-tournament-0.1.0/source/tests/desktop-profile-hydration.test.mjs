import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const require = createRequire(import.meta.url);
const { createDesktopPortraits } = require('../tools/portrait-cache/desktop-sources.cjs');
const username = 'hydration_fixture';
const original = 'https://p16.tiktokcdn.com/tos-avt/hydration-fixture~original1080.png';
const thumbnail = 'https://p16.tiktokcdn.com/tos-avt/hydration-fixture~thumb72.png';
const originalGroups = [{ rank: 4, urls: [original] }];
const thumbnailGroups = [{ rank: 1, urls: [thumbnail] }];
const flush = () => new Promise(setImmediate);

async function advance(t, milliseconds) {
  for (let remaining = milliseconds; remaining > 0;) {
    const step = Math.min(100, remaining);
    t.mock.timers.tick(step);
    await flush();
    remaining -= step;
  }
}

// No browser, network, image download or disk cache is used. Execute the
// adapter's actual inspection script against a page that hydrates over time.
function fixture(t, {
  selected = true, timeout = 7000, hydrateAt = Infinity,
  profileReader, account = username, blocked = false, load,
} = {}) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_000_000 });
  const started = Date.now(), windows = [], logs = [];
  const partition = Object.assign(new EventEmitter(), {
    setPermissionRequestHandler(handler) { this.permissionRequest = handler; },
    setPermissionCheckHandler(handler) { this.permissionCheck = handler; },
    webRequest: { onBeforeRequest(handler) { partition.beforeRequest = handler; } },
  });
  class Window {
    constructor(options) {
      this.options = options;
      this.number = windows.push(this);
      const document = {
        readyState: 'complete', images: [],
        getElementById(id) {
          if (id !== '__UNIVERSAL_DATA_FOR_REHYDRATION__' || Date.now() - started < hydrateAt) return null;
          return { textContent: JSON.stringify({ __DEFAULT_SCOPE__: {
            'webapp.user-detail': { userInfo: { user: { uniqueId: account, avatarLarger: original } } },
          } }) };
        },
        querySelector(selector) { return blocked && selector.includes('captcha') ? {} : null; },
      };
      this.webContents = Object.assign(new EventEmitter(), {
        setWindowOpenHandler: handler => { this.openWindow = handler; },
        getURL: () => this.url,
        isLoadingMainFrame: () => false,
        executeJavaScript: async source => structuredClone(vm.runInNewContext(source, { document, URL })),
      });
    }
    loadURL(url) {
      this.url = url;
      if (load) return load(this);
      queueMicrotask(() => this.webContents.emit('dom-ready'));
      return Promise.resolve();
    }
    isDestroyed() { return !!this.destroyed; }
    destroy() { this.destroyed = true; }
  }
  const sources = createDesktopPortraits({
    BrowserWindow: Window, session: { fromPartition: name => {
      assert.equal(name, 'tikmng-profile-portraits');
      return partition;
    } },
    timeout, isSelected: () => selected, profileReader, log: message => logs.push(message),
  });
  t.after(() => sources.close());
  function start(name = username) {
    const state = { settled: false };
    state.promise = sources.get(name).then(result => {
      state.settled = true; state.result = result; state.elapsed = Date.now() - started;
      return result;
    });
    return state;
  }
  return { sources, windows, partition, logs, start };
}

test('a selected completed shell can hydrate after 2300ms within its original deadline', async t => {
  const f = fixture(t, { hydrateAt: 2600 });
  const result = f.start();
  await flush();
  await advance(t, 2300);
  assert.equal(result.settled, false, 'An empty completed shell is not terminal for a selected profile.');
  await advance(t, 500);
  assert.equal(result.settled, true);
  assert.deepEqual(result.result, originalGroups);
  assert.equal(f.windows.length, 1, 'Hydrate the existing page rather than restarting navigation.');
  assert.equal(f.windows[0].destroyed, true);
});

test('a permanently empty background shell releases its slot in less than three seconds', async t => {
  const f = fixture(t, { selected: false, timeout: 18000 });
  const result = f.start();
  await flush();
  await advance(t, 2800);
  assert.equal(result.settled, true);
  assert.deepEqual(result.result, []);
  assert.ok(result.elapsed >= 1600 && result.elapsed < 3000);
  assert.equal(f.windows.length, 1);
  assert.equal(f.windows[0].destroyed, true);
});

test('a permanently empty selected shell stops at its existing deadline', async t => {
  const f = fixture(t, { timeout: 3600 });
  const result = f.start();
  await flush();
  await advance(t, 3500);
  assert.equal(result.settled, false);
  await advance(t, 100);
  assert.equal(result.settled, true);
  assert.deepEqual(result.result, []);
  assert.equal(result.elapsed, 3600);
  assert.equal(f.windows[0].destroyed, true);
});

test('a bounded verified reader can finish after the background empty-shell grace', async t => {
  const profileReader = { read: () => new Promise(resolve => setTimeout(() => resolve(originalGroups), 2500)) };
  const f = fixture(t, { selected: false, profileReader });
  const result = f.start();
  await flush();
  await advance(t, 2300);
  assert.equal(result.settled, false);
  await advance(t, 300);
  assert.equal(result.settled, true);
  assert.deepEqual(result.result, originalGroups);
  assert.equal(f.windows[0].destroyed, true);
});

test('a rank-1 reader cannot preempt the actual HD profile DOM', async t => {
  const f = fixture(t, { hydrateAt: 2600, profileReader: { read: async () => thumbnailGroups } });
  const result = f.start();
  await flush();
  assert.equal(result.settled, false);
  await advance(t, 2800);
  assert.equal(result.settled, true);
  assert.deepEqual(result.result, originalGroups);
  assert.equal(f.windows.length, 1);
});

test('a rank-1 reader remains available as a background fallback when no HD arrives', async t => {
  const f = fixture(t, { selected: false, profileReader: { read: async () => thumbnailGroups } });
  const result = f.start();
  await flush();
  assert.equal(result.settled, false);
  await advance(t, 2800);
  assert.equal(result.settled, true);
  assert.deepEqual(result.result, thumbnailGroups);
  assert.equal(f.windows[0].destroyed, true);
});

test('a reader that never resolves cannot hold a selected renderer past its deadline', async t => {
  const f = fixture(t, { timeout: 3200, profileReader: { read: () => new Promise(() => {}) } });
  const result = f.start();
  await flush();
  await advance(t, 3200);
  assert.equal(result.settled, true);
  assert.deepEqual(result.result, []);
  assert.equal(result.elapsed, 3200);
  assert.equal(f.windows[0].destroyed, true);
});

test('the warmed-session fast read is bounded even when its reader never resolves', async t => {
  const profileReader = { read: name => name === username ? Promise.resolve(originalGroups) : new Promise(() => {}) };
  const f = fixture(t, { timeout: 9000, profileReader });
  const first = f.start();
  await flush();
  assert.deepEqual(first.result, originalGroups);
  const second = f.start('next_fixture');
  await flush();
  await advance(t, 6400);
  assert.equal(second.settled, false);
  await advance(t, 200);
  assert.equal(f.windows.length, 2, 'The reader releases after its own 6500ms bound, before the 9000ms job deadline.');
  await advance(t, 2400);
  assert.equal(second.settled, true);
  assert.deepEqual(second.result, []);
  assert.ok(f.windows.every(window => window.destroyed));
});

test('hydrated data for another account is never accepted', async t => {
  const f = fixture(t, { hydrateAt: 0, account: 'different_fixture', timeout: 1200 });
  const result = f.start();
  await flush();
  await advance(t, 1200);
  assert.equal(result.settled, true);
  assert.deepEqual(result.result, []);
});

test('a recoverable load failure preserves an already loaded verified profile document', async t => {
  const f = fixture(t, { hydrateAt: 0, load(window) {
    window.webContents.emit('dom-ready');
    return Promise.reject(Object.assign(new Error('late load failure'), { code: 'ERR_ABORTED' }));
  } });
  const result = f.start();
  await flush();
  assert.equal(result.settled, true);
  assert.deepEqual(result.result, originalGroups);
  assert.equal(f.windows.length, 1);
  assert.equal(f.windows[0].destroyed, true);
});

test('closing releases a pending reader and renderer without waiting for their deadlines', async t => {
  const f = fixture(t, { profileReader: { read: () => new Promise(() => {}) } });
  const result = f.start();
  await flush();
  assert.equal(result.settled, false);
  f.sources.close();
  await flush();
  assert.equal(result.settled, true);
  assert.deepEqual(result.result, []);
  assert.equal(f.windows[0].destroyed, true);
});

for (const failure of ['rejected-load', 'main-frame', 'renderer-crashed']) {
  test(`hard ${failure} does not wait for a stalled profile reader and retries only once`, async t => {
    const f = fixture(t, {
      profileReader: { read: () => new Promise(() => {}) },
      load(window) {
        if (failure === 'rejected-load') return Promise.reject(Object.assign(new Error('load failed'), { code: 'ERR_FAILED' }));
        if (failure === 'main-frame') window.webContents.emit('did-fail-load', {}, -105, 'failed', window.url, true);
        else {
          window.webContents.emit('dom-ready');
          window.webContents.emit('render-process-gone', {}, { reason: 'crashed', exitCode: 1 });
        }
        return new Promise(() => {});
      },
    });
    const result = f.start();
    await flush();
    assert.equal(result.settled, true);
    assert.deepEqual(result.result, []);
    assert.equal(f.windows.length, 2);
    assert.ok(f.windows.every(window => window.destroyed));
  });
}

test('a denied navigation stops immediately without retrying', async t => {
  let prevented = false;
  const f = fixture(t, { load(window) {
    window.webContents.emit('will-redirect', { preventDefault() { prevented = true; } }, 'https://example.com/');
    return new Promise(() => {});
  } });
  const result = f.start();
  await flush();
  assert.equal(result.settled, true);
  assert.deepEqual(result.result, []);
  assert.equal(prevented, true);
  assert.equal(f.windows.length, 1);
  assert.equal(f.windows[0].destroyed, true);
});

test('a CAPTCHA stops immediately even with a stalled reader', async t => {
  const f = fixture(t, { blocked: true, profileReader: { read: () => new Promise(() => {}) } });
  const result = f.start();
  await flush();
  assert.equal(result.settled, true);
  assert.deepEqual(result.result, []);
  assert.equal(f.windows.length, 1);
  assert.equal(f.windows[0].destroyed, true);
});

test('isolated session, denied permissions, popups/downloads and media blocking are preserved', async t => {
  const f = fixture(t, { hydrateAt: 0 });
  const result = f.start();
  await flush();
  assert.deepEqual(result.result, originalGroups);
  const window = f.windows[0], prefs = window.options.webPreferences;
  assert.equal(window.options.show, false);
  assert.equal(prefs.session, f.partition);
  assert.equal(prefs.sandbox, true);
  assert.equal(prefs.contextIsolation, true);
  assert.equal(prefs.nodeIntegration, false);
  assert.equal(prefs.backgroundThrottling, false);
  assert.equal(prefs.autoplayPolicy, 'user-gesture-required');
  assert.deepEqual(window.openWindow(), { action: 'deny' });
  assert.equal(f.partition.permissionCheck(), false);
  f.partition.permissionRequest(null, 'camera', granted => assert.equal(granted, false));
  let prevented = false;
  f.partition.emit('will-download', { preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  for (const resourceType of ['media', 'script', 'xhr']) {
    f.partition.beforeRequest({ resourceType }, result => assert.deepEqual(result, { cancel: resourceType === 'media' }));
  }
});

// Optional native proof: an existing clean Electron runs its normal main
// process, real sandboxed BrowserWindows and real delayed page scripts. Only
// synthetic HTTPS fixture documents are served; no remote profile is fetched.
async function cleanElectronProof(config) {
  const { app, BrowserWindow, session } = require('electron');
  const Module = require('node:module');
  const path = require('node:path');
  app.setPath('userData', config.userData);
  app.on('window-all-closed', () => {});
  const watchdog = setTimeout(() => app.exit(1), 12000);
  await app.whenReady();
  const baseline = new Module(config.beforePath);
  baseline.filename = config.beforePath;
  baseline.paths = Module._nodeModulePaths(path.dirname(config.beforePath));
  baseline._compile(config.beforeSource, config.beforePath);
  const before = baseline.exports.createDesktopPortraits;
  const after = require(config.afterPath).createDesktopPortraits;
  const original = 'https://p16.tiktokcdn.com/tos-avt/native-fixture~original1080.png';
  const thumb = 'https://p16.tiktokcdn.com/tos-avt/native-fixture~thumb72.png';
  const cases = [
    { name: 'before_hydration', create: before }, { name: 'after_hydration', create: after },
    { name: 'before_rank_one', create: before, rankOne: true },
    { name: 'after_rank_one', create: after, rankOne: true },
    { name: 'after_empty_background', create: after, empty: true },
  ];
  const byName = new Map(cases.map(item => [item.name, item]));
  const partition = session.fromPartition('tikmng-profile-portraits');
  const requests = [];
  await partition.protocol.handle('https', request => {
    const url = new URL(request.url), name = url.pathname.replace(/^\/@/, '');
    requests.push(request.url);
    const item = byName.get(name);
    if (url.origin !== 'https://www.tiktok.com' || !item) return new Response('', { status: 404 });
    const state = JSON.stringify({ __DEFAULT_SCOPE__: {
      'webapp.user-detail': { userInfo: { user: { uniqueId: name, avatarLarger: original } } },
    } });
    const script = item.empty ? '' : `window.addEventListener('load',()=>setTimeout(()=>{
      const data=document.createElement('script');data.id='__UNIVERSAL_DATA_FOR_REHYDRATION__';
      data.type='application/json';data.textContent=${JSON.stringify(state)};document.body.append(data);
    },2700));`;
    return new Response(`<!doctype html><html><head><title>Local hydration fixture</title>
      <script>${script}</script></head><body></body></html>`, { headers: { 'Content-Type': 'text/html' } });
  });
  const results = await Promise.all(cases.map(async item => {
    let completedAt = null, count = 0;
    const started = Date.now();
    class FixtureWindow extends BrowserWindow {
      constructor(options) {
        super(options); count++;
        this.webContents.once('did-finish-load', () => { completedAt = Date.now() - started; });
      }
    }
    const source = item.create({ BrowserWindow: FixtureWindow, session, timeout: 5000,
      isSelected: () => !item.empty,
      ...(item.rankOne ? { profileReader: { read: async () => [{ rank: 1, urls: [thumb] }] } } : {}),
    });
    try {
      const groups = await source.get(item.name);
      return { name: item.name, elapsedMs: Date.now() - started, completedAt, windows: count, groups };
    } finally { source.close(); }
  }));
  clearTimeout(watchdog);
  require('node:fs').writeFileSync(config.resultFile, JSON.stringify({ electron: process.versions.electron,
    chrome: process.versions.chrome, original, results, requests, remainingWindows: BrowserWindow.getAllWindows().length }));
  app.exit(0);
}

test('clean Electron reproduces before and after hydration and rank-1 discovery without external network', {
  skip: !process.env.POST_VS_HYDRATION_ELECTRON,
  timeout: 25000,
}, async t => {
  const electron = process.env.POST_VS_HYDRATION_ELECTRON;
  for (const entry of ['app', 'app.asar']) {
    assert.equal(fs.existsSync(path.join(path.dirname(electron), 'resources', entry)), false,
      'Use a clean Electron runtime; never launch the installed game app.');
  }
  const beforePath = process.env.POST_VS_HYDRATION_BASELINE;
  assert.ok(beforePath, 'Provide the pre-fix source adapter for the native comparison.');
  const beforeSource = fs.readFileSync(beforePath, 'utf8');
  assert.match(beforeSource, /emptyProfile&&Date\.now\(\)-inspectionStarted>=1600/);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'post-vs-electron-hydration-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const userData = path.join(folder, 'clean-user-data');
  fs.mkdirSync(userData);
  const resultFile = path.join(folder, 'result.json'), errorFile = path.join(folder, 'error.txt');
  const config = { beforePath, beforeSource, userData, resultFile,
    afterPath: fileURLToPath(new URL('../tools/portrait-cache/desktop-sources.cjs', import.meta.url)) };
  const main = path.join(folder, 'main.cjs');
  fs.writeFileSync(main, `(${cleanElectronProof.toString()})(${JSON.stringify(config)}).catch(error=>{
    try{require('node:fs').writeFileSync(${JSON.stringify(errorFile)},String(error.stack||error));}
    finally{require('electron').app.exit(1);}
  });`);
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  const exitCode = await new Promise((resolve, reject) => {
    const child = spawn(electron, [main], { env, windowsHide: true, stdio: 'ignore' });
    let expired = false;
    const timer = setTimeout(() => { expired = true; child.kill(); }, 20000);
    child.once('error', error => { clearTimeout(timer); reject(error); });
    child.once('close', code => {
      clearTimeout(timer);
      if (expired) reject(new Error('Native fixture did not exit within its deadline.'));
      else resolve(code);
    });
  });
  assert.equal(exitCode, 0, fs.existsSync(errorFile) ? fs.readFileSync(errorFile, 'utf8') : 'Native fixture failed.');
  const proof = fs.existsSync(resultFile) ? JSON.parse(fs.readFileSync(resultFile, 'utf8')) : null;
  assert.ok(proof, 'The native app must produce its completion proof.');
  const results = new Map(proof.results.map(item => [item.name, item]));
  assert.deepEqual(results.get('before_hydration').groups, []);
  assert.equal(results.get('before_rank_one').groups[0].rank, 1);
  for (const name of ['after_hydration', 'after_rank_one']) {
    const result = results.get(name);
    assert.deepEqual(result.groups, [{ rank: 4, urls: [proof.original] }]);
    assert.ok(result.elapsedMs >= 2700 && result.elapsedMs < 5000);
    assert.ok(result.completedAt !== null && result.completedAt < 2300);
    assert.equal(result.windows, 1);
  }
  const empty = results.get('after_empty_background');
  assert.deepEqual(empty.groups, []);
  assert.ok(empty.elapsedMs < 3000);
  assert.equal(proof.remainingWindows, 0);
  assert.ok(proof.requests.every(request => {
    const url = new URL(request);
    return url.origin === 'https://www.tiktok.com' && results.has(url.pathname.slice(2));
  }));
  t.diagnostic(JSON.stringify(proof));
});
