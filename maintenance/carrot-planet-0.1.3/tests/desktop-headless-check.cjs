'use strict';
// Offline contract for the native-only B menu. All app, timer, LIVE and game
// effects are injected. Only a disposable test directory can be written.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const { EventEmitter } = require('node:events');
const { createRequire } = require('node:module');
const project = path.resolve(__dirname, '..');
const file = path.join(project, 'desktop.cjs');
const localRequire = createRequire(file);
const { DEFAULT_CATALOG } = require('../bridge/lib/catalog.cjs');
const { createActions } = require('../bridge/lib/actions.cjs');

async function headless(t, startupEnv = {}, initial = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'carrot-headless-check-'));
  const gameRoot = path.join(root, 'game'), dataRoot = path.join(root, 'data');
  const app = new EventEmitter(), child = new EventEmitter(), timers = new Set();
  let windows = 0, starts = 0, liveStarts = 0;
  const connectedNames = [], externalURLs = [];
  let liveCallbacks;
  t.after(() => {
    app.emit('before-quit');
    assert.equal(timers.size, 0, 'Owner timers must be cleared on shutdown.');
    const real = fs.realpathSync(root);
    assert.equal(path.dirname(real), fs.realpathSync(os.tmpdir()));
    assert.ok(path.basename(real).startsWith('carrot-headless-check-'));
    fs.rmSync(real, { recursive: true });
  });
  Object.assign(app, {
    setName() {}, setPath() {}, getPath: () => root,
    requestSingleInstanceLock: () => true, whenReady: () => Promise.resolve(),
    quit() { app.emit('before-quit'); }
  });
  if (initial.settings || initial.pending) fs.mkdirSync(dataRoot, { recursive: true });
  if (initial.settings) fs.writeFileSync(path.join(dataRoot, 'tikmng-actions-v1.json'), JSON.stringify(initial.settings));
  if (initial.pending) fs.writeFileSync(path.join(dataRoot, 'tikmng-outgoing-v1.json'), JSON.stringify({ schema: 1, pending: initial.pending }));
  if (initial.poster) {
    const folder = path.join(gameRoot, 'TikMnGAssets', 'presentation');
    fs.mkdirSync(folder, { recursive: true });
    fs.copyFileSync(path.join(project, 'assets', 'presentation', 'gift-guide.png'), path.join(folder, 'gift-guide.png'));
  }
  if (initial.status) {
    fs.mkdirSync(path.join(gameRoot, 'control'), { recursive: true });
    fs.writeFileSync(path.join(gameRoot, 'control', 'bridge-status.json'), JSON.stringify(initial.status));
  }
  const module = { exports: {} };
  const context = vm.createContext({
    module, exports: module.exports, __dirname: project, __filename: file,
    process: { env: {}, versions: {}, type: undefined, platform: 'win32' },
    Buffer, structuredClone, console,
    setInterval(fn) { const timer = { fn }; timers.add(timer); return timer; },
    clearInterval(timer) { timers.delete(timer); },
    require(name) {
      if (name === 'electron' || name.endsWith('/live.cjs')) assert.fail('Unexpected real app/LIVE import: ' + name);
      if (name === 'node:child_process') return {
        spawn() { assert.fail('A real game must never be launched.'); },
        execFile() { assert.fail('A real process query must never be launched.'); }
      };
      return localRequire(name);
    }
  });
  vm.runInContext(fs.readFileSync(file, 'utf8'), context, { filename: file, timeout: 1000 });
  const runtime = module.exports.runDesktop({
    app,
    BrowserWindow: class {
      constructor() { windows++; throw new Error('Separate Electron windows are forbidden; use the native panel.'); }
    },
    ipcMain: { handle() {} }
  }, {
    env: { CARROT_GAME_ROOT: gameRoot, CARROT_USER_DATA: dataRoot, ...startupEnv },
    openExternal: async url => { externalURLs.push(url); },
    ensureGame: async () => { starts++; return { attached: false, child }; },
    createLive: callbacks => { liveCallbacks = callbacks; return {
      start(name) { liveStarts++; connectedNames.push(name); if (!startupEnv.MNG_SHARED_LIVE_URL) assert.fail('Standalone preview must connect only on explicit request.'); },
      stop() {}, close() {}
    }; }
  });
  await runtime.ready;
  const inbox = path.join(gameRoot, 'control', 'inbox');
  return { runtime, app, gameRoot, dataRoot, liveCallbacks,
    windows: () => windows, starts: () => starts, liveStarts: () => liveStarts, connectedNames, externalURLs,
    commands: () => fs.readdirSync(inbox).filter(name => name.endsWith('.json'))
      .map(name => JSON.parse(fs.readFileSync(path.join(inbox, name), 'utf8')))
  };
}

test('headless startup exposes the actual local gift catalog without opening a window or LIVE', async t => {
  const h = await headless(t), raw = JSON.parse(fs.readFileSync(DEFAULT_CATALOG, 'utf8'));
  const gifts = h.runtime.state().gifts, actual = new Map(gifts.map(gift => [gift.id, gift]));
  assert.equal(actual.size, new Set(raw.map(gift => String(gift.id))).size);
  assert.equal(gifts.length, actual.size);
  for (const gift of raw) {
    assert.equal(actual.get(String(gift.id)).name, gift.name);
    assert.equal(actual.get(String(gift.id)).coins, gift.coins);
    assert.equal(actual.get(String(gift.id)).icon, true);
  }
  assert.equal(h.windows(), 0);
  assert.equal(h.liveStarts(), 0);
  assert.equal(h.starts(), 1, 'Only one injected game-launch effect is allowed.');
  t.diagnostic('Verified local catalog IDs: ' + actual.size);
});

test('fresh startup replaces a previous connected status before an explicit connection', async t => {
  const h = await headless(t, {}, { status: { status: 'connected', username: 'earlier_room', message: 'Earlier session' } });
  const status = JSON.parse(fs.readFileSync(path.join(h.gameRoot, 'control', 'bridge-status.json'), 'utf8'));
  assert.equal(status.status, 'disconnected');
  assert.equal(status.username, '');
  assert.equal(h.liveStarts(), 0);
});

test('open_rules outbox request writes open_panel to the native inbox without BrowserWindow', async t => {
  const h = await headless(t);
  const outbox = path.join(h.gameRoot, 'control', 'outbox', '000000000001.json');
  fs.writeFileSync(outbox, JSON.stringify({ Action: 'open_rules', Amount: 0, Text: '' }));
  await h.runtime.drain();
  assert.equal(h.windows(), 0, 'B menu must remain inside Unity.');
  assert.equal(h.commands().filter(command => command.Action === 'open_panel').length, 1);
  assert.equal(fs.existsSync(outbox), false);
  assert.equal(h.liveStarts(), 0);
  assert.equal(h.starts(), 1);
});

test('second launcher invocation and activation request native UI without a second game or window', async t => {
  const h = await headless(t);
  for (const name of ['second-instance', 'activate']) {
    assert.doesNotThrow(() => h.app.emit(name));
    assert.equal(h.windows(), 0, name);
  }
  assert.equal(h.commands().filter(command => command.Action === 'open_panel').length, 2);
  assert.equal(h.starts(), 1);
  assert.equal(h.liveStarts(), 0);
});

test('launcher account connects once through its supplied shared owner', async t => {
  const h = await headless(t, {
    MNG_SHARED_LIVE_URL: 'http://127.0.0.1:32123',
    MNG_SHARED_LIVE_TOKEN: 'a'.repeat(64),
    MNG_TIKTOK_USER: '@TheCadyXD'
  });
  assert.deepEqual(h.connectedNames, ['thecadyxd']);
  h.app.emit('second-instance');
  h.app.emit('activate');
  assert.equal(h.liveStarts(), 1);
  assert.equal(h.starts(), 1);
  assert.equal(h.windows(), 0);
});

test('a username alone does not create an independent automatic LIVE connection', async t => {
  const h = await headless(t, { MNG_TIKTOK_USER: 'thecadyxd' });
  assert.equal(h.liveStarts(), 0);
});

test('producer request opens only the user-confirmed TikTok account', async t => {
  const h = await headless(t);
  fs.writeFileSync(path.join(h.gameRoot, 'control', 'outbox', '000000000001.json'),
    JSON.stringify({ Action: 'open_producer', Text: 'https://untrusted.invalid' }));
  await h.runtime.drain();
  assert.deepEqual(h.externalURLs, ['https://www.tiktok.com/@mangao7tv']);
  assert.equal(h.liveStarts(), 0);
});

test('native poster request downloads exact bundled PNG, preserves existing files and never changes rules or opens LIVE', async t => {
  const settings = { schema: 1, rules: [{ giftId: '1', action: 'plant', amount: 10000 }], interactions: {} };
  const h = await headless(t, {}, { settings, poster: true });
  const downloads = path.dirname(h.gameRoot), base = path.join(downloads, 'TikMNG-Havuc-Gezegeni-Hediyeler.png');
  fs.writeFileSync(base, 'existing user file');
  const ruleFile = path.join(h.dataRoot, 'tikmng-actions-v1.json'), saved = fs.readFileSync(ruleFile);
  for (let i = 1; i <= 2; i++) {
    fs.writeFileSync(path.join(h.gameRoot, 'control', 'outbox', String(i).padStart(12, '0') + '.json'),
      JSON.stringify({ Action: 'download_gift_poster', Text: 'https://untrusted.invalid/other-file' }));
    await h.runtime.drain();
  }
  assert.equal(fs.readFileSync(base, 'utf8'), 'existing user file');
  assert.deepEqual(fs.readFileSync(path.join(downloads, 'TikMNG-Havuc-Gezegeni-Hediyeler-2.png')),
    fs.readFileSync(path.join(project, 'assets', 'presentation', 'gift-guide.png')));
  assert.equal(fs.existsSync(path.join(downloads, 'TikMNG-Havuc-Gezegeni-Hediyeler-3.png')), false);
  assert.deepEqual(fs.readFileSync(ruleFile), saved);
  assert.match(h.runtime.state().status.message, /İndirilenler/);
  assert.equal(h.liveStarts(), 0); assert.equal(h.windows(), 0); assert.equal(h.starts(), 1);
});

test('missing bundled poster reports failure without changing connection state or opening another window', async t => {
  const h = await headless(t);
  fs.writeFileSync(path.join(h.gameRoot, 'control', 'outbox', '000000000001.json'), JSON.stringify({ Action: 'download_gift_poster' }));
  await h.runtime.drain();
  assert.equal(h.runtime.state().status.status, 'disconnected');
  assert.match(h.runtime.state().status.message, /görseli kaydedilemedi/);
  assert.equal(h.liveStarts(), 0); assert.equal(h.windows(), 0);
});

test('prison bridge writes total seconds and a partial release to native Command.Amount once', async t => {
  const settings = { schema: 1, rules: [
    { giftId: '1', action: 'prison', amount: 1 },
    { giftId: '2', action: 'prison_release', amount: 7 }
  ], interactions: {} };
  const h = await headless(t, {}, { settings });
  const context = { username: 'offline_owner', roomId: '123456789', meta: { source: 'live' } };
  const packet = (eventId, giftId, repeatCount) => ({ eventId, giftId, giftType: 0, repeatCount, uniqueId: 'offline_viewer' });
  const prison = packet('prison-100', '1', 100), release = packet('release-2', '2', 2);
  for (const gift of [prison, release, prison, release]) h.liveCallbacks.onGift(gift, context);
  const commands = h.commands();
  assert.equal(commands.length, 2);
  const jailed = commands.find(command => command.Action === 'prison');
  const reduced = commands.find(command => command.Action === 'prison_release');
  assert.equal(jailed.Amount, 100);
  assert.equal(jailed.Triggers, 100);
  assert.equal(reduced.Amount, 14, 'Release two seven-second gifts, without releasing all 100 seconds.');
  assert.equal(reduced.Triggers, 2);
  assert.equal(reduced.GiftCount, 2);
  assert.equal(reduced.Source, 'gift');
  assert.notEqual(jailed.Id, reduced.Id);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(h.dataRoot, 'tikmng-outgoing-v1.json'), 'utf8')).pending, []);
  assert.equal(h.windows(), 0);
  assert.equal(h.liveStarts(), 0);
  assert.equal(h.starts(), 1, 'Only the injected game effect runs.');
});

test('prison bridge restores persisted totals above the per-gift cap without changing command IDs', async t => {
  const actions = createActions();
  actions.configure([{ giftId: '1', action: 'prison_release', amount: 3600 }]);
  const pending = actions.ingest({ eventId: 'release-7200', giftId: '1', giftType: 0,
    repeatCount: 2, uniqueId: 'offline_viewer' }, { username: 'offline_owner', roomId: '123456789' });
  const h = await headless(t, {}, { pending: [pending] });
  const commands = h.commands();
  assert.equal(commands.length, 1);
  assert.equal(commands[0].Action, 'prison_release');
  assert.equal(commands[0].Amount, 7200);
  assert.equal(commands[0].Id, pending.id);
  assert.equal(commands[0].Triggers, 2);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(h.dataRoot, 'tikmng-outgoing-v1.json'), 'utf8')).pending, []);
  assert.equal(h.windows(), 0);
  assert.equal(h.liveStarts(), 0);
});
