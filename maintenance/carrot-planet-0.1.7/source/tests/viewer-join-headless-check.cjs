'use strict';
// Real desktop entry / actions / atomic files. App, SDK, native process, images
// and timers are fixtures; this never opens LIVE or writes normal user settings.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const { EventEmitter } = require('node:events');
const { createHash } = require('node:crypto'), { createRequire } = require('node:module');
const { createSettingsStore, atomic } = require('../desktop.cjs');
const { createLive } = require('../bridge/lib/live.cjs');
const project = path.resolve(__dirname, '..'), file = path.join(project, 'desktop.cjs'), localRequire = createRequire(file);
const closers = new Map();
const room = '7560000000000000001', userId = '7300000000000000001';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9ZkAAAAASUVORK5CYII=', 'base64');
const packet = (msgId, content = 'katıl') => ({ common: { msgId, roomId: room, createTime: String(Date.now()) }, content,
  user: { id: userId, uniqueId: '@ViEwEr', nickname: 'Görünen Ad', avatarLarge: { urlList: ['https://p16.tiktokcdn.com/fixture.png'] } } });
function temporary(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'carrot-viewer-join-'));
  closers.set(root, []);
  t.after(async () => {
    for (const close of closers.get(root)) close();
    closers.delete(root);
    await new Promise(setImmediate); // Finish fixture-only portrait publications before removing their root.
    const real = fs.realpathSync(root);
    assert.equal(path.dirname(real), fs.realpathSync(os.tmpdir())); assert.ok(path.basename(real).startsWith('carrot-viewer-join-'));
    fs.rmSync(real, { recursive: true });
  });
  return root;
}
const custom = () => ({ schema: 1, rules: [{ giftId: '1', action: 'plant', amount: 113 }], interactions: {
  like: { enabled: true, threshold: 200, action: 'collect', amount: 27 }, follow: { enabled: false, action: 'plant', amount: 37 }
}, viewerJoin: { enabled: false, seconds: 127 } });

async function headless(t, { root = temporary(t), settings, factory, effects = {}, env = {} } = {}) {
  const gameRoot = path.join(root, 'game'), dataRoot = path.join(root, 'data'), io = path.join(gameRoot, 'control');
  fs.mkdirSync(dataRoot, { recursive: true });
  const settingsFile = path.join(dataRoot, 'tikmng-actions-v1.json');
  if (settings) fs.writeFileSync(settingsFile, JSON.stringify(settings));
  const app = Object.assign(new EventEmitter(), { setName() {}, setPath() {}, getPath: () => root,
    requestSingleInstanceLock: () => true, whenReady: async () => {}, quit() { app.emit('before-quit'); } });
  const timers = new Set(); let callbacks, factories = 0, starts = 0, closed = false;
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), { module, exports: module.exports, __dirname: project, __filename: file,
    process: { env: {}, versions: {}, platform: 'win32' }, Buffer, structuredClone,
    setInterval(fn) { const timer = { fn }; timers.add(timer); return timer; }, clearInterval(timer) { timers.delete(timer); },
    require(name) {
      if (name === 'electron') assert.fail('No real Electron');
      if (name === 'node:child_process') return { spawn() { assert.fail('No real process'); }, execFile() { assert.fail('No process query'); } };
      return localRequire(name);
    }
  }, { filename: file, timeout: 1000 });
  const runtime = module.exports.runDesktop({ app, ipcMain: { handle() {} }, BrowserWindow: class { constructor() { assert.fail('No external panel'); } },
    nativeImage: { createFromBuffer: () => ({ getSize: () => ({ width: 1, height: 1 }), isEmpty: () => false, resize: () => ({ toPNG: () => png }) }) }
  }, { env: { CARROT_GAME_ROOT: gameRoot, CARROT_USER_DATA: dataRoot, BALLOON_NODE_MODULES: root, ...env },
    ensureGame: async () => { starts++; return { child: new EventEmitter() }; },
    loadPortrait: async () => png,
    createLive(options) { factories++; callbacks = options; return factory ? factory(options) : { start() {}, stop() {}, close() {} }; }, ...effects });
  const close = () => { if (closed) return; closed = true; app.quit(); assert.equal(timers.size, 0); };
  closers.get(root).push(close);
  await runtime.ready;
  let sequence = 0;
  return { root, app, runtime, io, dataRoot, settingsFile, close, callbacks, factories: () => factories, starts: () => starts,
    context: () => ({ username: 'owner', roomId: room, since: Date.now() - 1000 }),
    commands: () => fs.readdirSync(path.join(io, 'inbox')).map(name => JSON.parse(fs.readFileSync(path.join(io, 'inbox', name)))),
    async request(Action, Text = '') { fs.writeFileSync(path.join(io, 'outbox', String(++sequence).padStart(12, '0') + '.json'), JSON.stringify({ Action, Text })); await runtime.drain(); }
  };
}

test('old settings gain only the absent viewer default, and custom disabled duration survives reopen', t => {
  const root = temporary(t), file = path.join(root, 'settings.json'), chosen = custom();
  const old = structuredClone(chosen); delete old.viewerJoin;
  fs.writeFileSync(file, JSON.stringify(old, null, 2)); const bytes = fs.readFileSync(file);
  const loaded = createSettingsStore(file).load();
  assert.deepEqual(loaded.viewerJoin, { enabled: true, seconds: 60 });
  assert.deepEqual(loaded.rules, old.rules); assert.deepEqual(loaded.interactions, old.interactions);
  assert.deepEqual(fs.readFileSync(file), bytes, 'Loading old settings does not mutate the user file');
  createSettingsStore(file).save(chosen);
  for (let n = 0; n < 3; n++) assert.deepEqual(createSettingsStore(file).load(), chosen);
  let activated = 0;
  const store = createSettingsStore(file, { configure() { activated++; }, write() { throw Error('disk'); } });
  assert.throws(() => store.save({ ...chosen, viewerJoin: { enabled: true, seconds: 60 } }), /disk/);
  assert.equal(activated, 0); assert.deepEqual(JSON.parse(fs.readFileSync(file)), chosen);
});

test('native reload_rules applies viewer enable/duration without altering gift or engagement bindings', async t => {
  const chosen = custom(), h = await headless(t, { settings: chosen });
  h.callbacks.onChat(packet('disabled'), h.context()); assert.equal(h.commands().length, 0);
  chosen.viewerJoin = { enabled: true, seconds: 127 }; atomic(h.settingsFile, chosen);
  await h.request('reload_rules');
  h.callbacks.onChat(packet('disabled'), h.context()); assert.equal(h.commands().length, 0);
  h.callbacks.onChat(packet('enabled'), h.context());
  assert.equal(h.commands()[0].Action, 'viewer_join'); assert.equal(h.commands()[0].Amount, 127);
  h.callbacks.onGift({ giftId: '1', giftType: 0, eventId: 'gift-shape', repeatCount: 1, uniqueId: 'viewer' }, h.context());
  const gift = h.commands().find(command => command.Action === 'plant');
  assert.ok(gift); assert.equal(Object.hasOwn(gift, 'IssuedAtMs'), false, 'Gift command shape stays unchanged');
  assert.deepEqual(JSON.parse(fs.readFileSync(h.settingsFile)), chosen);
  assert.equal(h.factories(), 1); assert.equal(h.starts(), 1);
});

test('normal headless chat entry writes native identity/avatar hash, suppresses active and admits fresh post-expiry joins', async t => {
  let finishImage, loads = 0; const image = new Promise(resolve => { finishImage = resolve; });
  const h = await headless(t, { effects: { loadPortrait() { loads++; return image; } } });
  const context = h.context(); h.callbacks.onChat(packet('first'), context);
  const first = h.commands()[0];
  const key = createHash('sha256').update(JSON.stringify(['carrot-live-portrait-v1', room, userId])).digest('hex');
  assert.equal(first.Action, 'viewer_join'); assert.equal(first.Amount, 60); assert.equal(first.SenderHandle, 'viewer');
  assert.equal(first.Sender, 'Görünen Ad'); assert.equal(first.Avatar, key); assert.equal(first.Source, 'chat'); assert.equal(first.Triggers, 1);
  assert.ok(Number.isSafeInteger(first.IssuedAtMs) && first.IssuedAtMs > 0);
  assert.equal(fs.existsSync(path.join(h.io, 'portraits', key + '.png')), false, 'Join never waits on the portrait');
  atomic(path.join(h.io, 'state.json'), { viewerRabbits: [{ username: 'VIEWER', remaining: 0.1, sender: 'another display name' }] });
  h.callbacks.onChat(packet('active'), context); assert.equal(h.commands().length, 1);
  atomic(path.join(h.io, 'state.json'), { viewerRabbits: [] });
  for (const id of ['first', 'active']) h.callbacks.onChat(packet(id), context);
  assert.equal(h.commands().length, 1);
  h.callbacks.onChat(packet('expired'), context); assert.equal(h.commands().length, 2);
  atomic(path.join(h.io, 'state.json'), { viewerRabbits: [{ username: 'other', sender: 'viewer', remaining: 60 }] });
  h.callbacks.onChat(packet('nickname'), context); assert.equal(h.commands().length, 3);
  const manga = packet('producer', ' manga '); manga.user.uniqueId = 'mangao7tv';
  h.callbacks.onChat(manga, context);
  assert.ok(h.commands().some(command => command.Action === 'giant_helper_timed' && command.Triggers === 2 && command.Amount === 60));
  assert.equal(Object.hasOwn(h.commands().find(command => command.Action === 'giant_helper_timed'), 'IssuedAtMs'), false);
  assert.equal(h.factories(), 1); assert.equal(loads, 1);
  finishImage(png); await new Promise(setImmediate);
  assert.deepEqual(fs.readFileSync(path.join(h.io, 'portraits', key + '.png')), png);
});

test('bounded inbox waits durably and restart preserves join ID and consumed messages', async t => {
  const root = temporary(t), h = await headless(t, { root });
  for (let n = 0; n < 128; n++) fs.writeFileSync(path.join(h.io, 'inbox', `busy-${n}.json`), '{}');
  h.callbacks.onChat(packet('backpressure'), h.context());
  const journal = path.join(h.dataRoot, 'tikmng-outgoing-v1.json');
  const saved = JSON.parse(fs.readFileSync(journal)); assert.equal(saved.pending.length, 1);
  const id = saved.pending[0].id; assert.ok(saved.normalization.receipts.length);
  const issuedAt = saved.pending[0].joinIssuedAtMs;
  assert.ok(Number.isSafeInteger(issuedAt) && issuedAt > 0);
  h.close(); fs.unlinkSync(path.join(h.io, 'inbox', 'busy-0.json'));
  const reopened = await headless(t, { root });
  const native = reopened.commands().filter(command => command.Action === 'viewer_join');
  assert.equal(native.length, 1); assert.equal(native[0].Id, id);
  assert.equal(native[0].IssuedAtMs, issuedAt, 'Actual persisted pending/restart retains the normalization timestamp');
  assert.equal(JSON.parse(fs.readFileSync(journal)).pending.length, 0);
  fs.unlinkSync(path.join(h.io, 'inbox', 'busy-1.json'));
  reopened.callbacks.onChat(packet('backpressure'), reopened.context());
  assert.equal(reopened.commands().filter(command => command.Action === 'viewer_join').length, 1);
});

test('one normal LIVE owner/SDK connection serves joins, manga and history filtering', async t => {
  const sdk = new EventEmitter(), transport = new EventEmitter(); let connects = 0;
  sdk.connect = async () => { connects++; sdk.isConnected = true; sdk.emit('websocketConnected', transport); return { roomId: room }; };
  sdk.disconnect = () => { sdk.isConnected = false; };
  const h = await headless(t, { factory: options => createLive({ ...options, ownerGuard: async () => [], createConnection: async () => sdk }) });
  await h.request('connect', 'owner');
  // The verified session already has a status observer plus one action route.
  assert.equal(sdk.listenerCount('chat'), 2); assert.equal(connects, 1); assert.equal(h.factories(), 1);
  const history = packet('history');
  transport.emit('protoMessageFetchResult', { messages: [{ isHistory: true, decodedData: { type: 'WebcastChatMessage', data: history } }] });
  sdk.emit('chat', history); sdk.emit('chat', packet('normal'));
  const manga = packet('manga', 'manga'); manga.user.uniqueId = 'mangao7tv'; sdk.emit('chat', manga);
  assert.deepEqual(h.commands().map(command => command.Action).sort(), ['giant_helper_timed', 'viewer_join']);
  await h.request('connect', 'owner');
  assert.equal(connects, 1); assert.equal(sdk.listenerCount('chat'), 2);
  h.close(); assert.equal(sdk.listenerCount('chat'), 0);
  await new Promise(setImmediate);
});
