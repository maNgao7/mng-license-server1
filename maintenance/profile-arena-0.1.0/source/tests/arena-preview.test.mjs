import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {arenaViewOptions, localArenaUrl, createArenaSimulation, mountArenaPreview} from '../web/arena-preview.mjs';
import {mountArenaEntry} from '../web/arena-entry.mjs';

const require = createRequire(import.meta.url);
const {widgetWindowOptions} = require('../tools/desktop.cjs');
const {createDesktopLive} = require('../tools/desktop-live.cjs');
const base = 'http://127.0.0.1:44235';
const control = base + '/control?key=local_test_admin_key';
const read = name => fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8');

test('standalone combined preview carries the existing admin key and Electron permits exactly that local URL', () => {
  const address = localArenaUrl(control);
  const page = new URL(address);
  assert.equal(page.origin, base);
  assert.equal(page.pathname, '/widget');
  assert.deepEqual(Object.fromEntries(page.searchParams), {view: 'preview', preview: '1', key: 'local_test_admin_key'});
  assert.deepEqual(arenaViewOptions(address), {viewMode: 'preview', simulation: false, editor: false, key: 'local_test_admin_key'});
  const result = widgetWindowOptions(address, base, null, 'duel');
  assert.equal(result.action, 'allow');
  assert.equal(result.overrideBrowserWindowOptions.height, 820);
  assert.deepEqual(result.overrideBrowserWindowOptions.webPreferences, {
    nodeIntegration: false, contextIsolation: true, sandbox: true,
    partition: 'profile-arena-widget-preview', backgroundThrottling: false,
  });
});

test('profiles, bar and themed winners keep separate local windows; rehearsal drops the API key', () => {
  for (const view of ['profiles', 'bar', 'winners']) {
    const address = localArenaUrl(control, view, {theme: 'love'});
    assert.equal(new URL(address).searchParams.has('key'), false);
    assert.equal(arenaViewOptions(address).viewMode, view);
    assert.equal(widgetWindowOptions(address, base, null, 'duel').action, 'allow');
  }
  for (const theme of ['default', 'love', 'holiday', 'ko']) {
    const address = localArenaUrl(control, 'winners', {theme});
    assert.equal(new URL(address).searchParams.get('theme'), theme);
    assert.equal(widgetWindowOptions(address + '&preview=1', base, null, 'duel').action, 'allow');
  }
  const rehearsal = localArenaUrl(control, 'preview', {simulation: true});
  assert.equal(new URL(rehearsal).searchParams.has('key'), false);
  assert.equal(arenaViewOptions(rehearsal).simulation, true);
  assert.equal(widgetWindowOptions(rehearsal, base, null, 'duel').action, 'allow');
});

test('Electron rejects external origins, extra/duplicate keys, missing keys and unapproved view/query combinations', () => {
  const preview = localArenaUrl(control);
  const rejected = [
    preview.replace(base, 'https://tikmng.com'), preview.replace('44235', '44236'),
    preview.replace('/widget?', '/control?'), preview + '#extra', preview + '&key=other',
    preview + '&view=profiles', preview + '&redirect=https://example.com',
    preview.replace('preview=1', 'preview=0'), base + '/widget?view=preview&preview=1',
    base + '/widget?view=profiles&effects=1', base + '/widget?view=profiles&key=local_test_admin_key',
    base + '/widget?view=winners&theme=unknown', base + '/widget?view=winners&theme=ko&theme=love',
    preview.replace('http://', 'http://user:secret@'),
  ];
  for (const address of rejected) assert.equal(widgetWindowOptions(address, base, null, 'duel').action, 'deny', address);
  assert.equal(widgetWindowOptions(preview, base, null, 'tournament').action, 'deny');
  const remote = localArenaUrl('https://example.com/control?key=local_test_admin_key', 'preview', {simulation: true});
  assert.equal(arenaViewOptions(remote).simulation, false);
});

function entryFixture() {
  const frames = [], calls = [], handlers = {};
  const win = {addEventListener(name, handler) {handlers[name] = handler;}};
  win.parent = win;
  const options = {doc: {}, win, address: localArenaUrl(control),
    mount(doc, settings) {calls.push(['mount', settings]); return {render: state => frames.push(state), destroy: () => calls.push(['destroy'])};},
    follow(config) {calls.push(['follow', config]); return () => calls.push(['stop']);},
    mountPicker() {assert.fail('A standalone read-only preview must not mount profile editing.');},
  };
  return {options, frames, calls, handlers};
}

test('real standalone preview keeps the admin snapshot stream running and never switches to fixture state', () => {
  const f = entryFixture();
  f.options.mountSimulation = () => assert.fail('Real preview must keep following the game.');
  mountArenaEntry(f.options);
  assert.deepEqual(f.calls[0], ['mount', {viewMode: 'preview', editor: false}]);
  const config = f.calls.find(([name]) => name === 'follow')[1];
  for (const route of [config.stateUrl, config.streamUrl]) {
    const url = new URL(route, base);
    assert.equal(url.searchParams.get('view'), 'admin');
    assert.equal(url.searchParams.get('key'), 'local_test_admin_key');
  }
  const first = {phase: 'running', owner: {username: 'real_left'}, totalScores: {left: 8, right: 4}};
  const second = {...first, totalScores: {left: 9, right: 4}};
  config.render(first); config.render(second);
  assert.deepEqual(f.frames, [first, second], 'Subsequent real snapshots continue reaching the combined renderer.');
  f.handlers.pagehide();
  assert.deepEqual(f.calls.slice(-2), [['stop'], ['destroy']]);
});

test('public profile/bar/winners entry follows only its own projection and mounts no test controls or picker', () => {
  for (const view of ['profiles', 'bar', 'winners']) {
    const f = entryFixture();
    f.options.address = localArenaUrl(control, view);
    f.options.mountSimulation = () => assert.fail('No simulation in a real broadcast view.');
    mountArenaEntry(f.options);
    const config = f.calls.find(([name]) => name === 'follow')[1];
    assert.equal(new URL(config.stateUrl, base).searchParams.get('view'), view);
    assert.equal(new URL(config.stateUrl, base).searchParams.has('key'), false);
    assert.deepEqual(f.calls[0][1], {viewMode: view, editor: false});
    f.handlers.pagehide();
  }
});

test('rehearsal entry has no state/event API subscription and no participant editor', () => {
  const f = entryFixture();
  f.options.address = localArenaUrl(control, 'preview', {simulation: true});
  f.options.mount = () => assert.fail('Rehearsal owns its own isolated render mount.');
  f.options.follow = () => assert.fail('No game snapshot or event subscriptions in the simulation.');
  let closed = false;
  f.options.mountSimulation = () => ({destroy() {closed = true;}});
  mountArenaEntry(f.options);
  f.handlers.pagehide();
  assert.equal(closed, true);
});

test('local simulation produces start, left/right impact and winner frames without changing supplied render frames', () => {
  let time = 10000;
  const frames = [];
  const demo = createArenaSimulation(state => frames.push(state), () => time++);
  demo.start();
  assert.equal(frames[0].phase, 'running');
  assert.equal(frames[0].postArena.startedAt, frames[0].time);
  frames[0].totalScores.left = 9000;
  frames[0].owner.username = 'tampered-render-frame';
  demo.vote('left'); demo.vote('right'); demo.vote('right'); demo.winner();
  assert.deepEqual(frames.slice(1, 4).map(frame => frame.postArena.impact.side), ['left', 'right', 'right']);
  assert.deepEqual(frames[3].totalScores, {left: 1, right: 2});
  assert.equal(frames[3].owner.username, 'deneme_sol');
  const last = frames.at(-1);
  assert.equal(last.phase, 'finished');
  assert.equal(last.lastResult.winnerSide, 'right');
  assert.equal(last.lastResult.winner.username, 'deneme_sag');
  assert.deepEqual(last.joinQueue.entries, []);
  assert.deepEqual(last.activity, []);
  demo.destroy(); demo.start(); demo.vote('left'); demo.winner();
  assert.equal(frames.length, 5, 'Closing the rehearsal prevents further rendering.');
});

test('simulation controls are visibly labelled DENEME and all four buttons render locally then clean up', () => {
  class Element {
    children = []; dataset = {}; handlers = {}; classList = {add() {}, remove() {}};
    append(...items) {this.children.push(...items);}
    before(node) {this.panel = node;}
    setAttribute(name, value) {this[name] = value;}
    addEventListener(name, handler) {this.handlers[name] = handler;}
    removeEventListener(name) {delete this.handlers[name];}
    remove() {this.removed = true;}
  }
  const stage = new Element(), head = new Element(), body = new Element(), frames = [];
  const doc = {head, body, getElementById: () => stage, createElement: () => new Element()};
  let destroyed = false;
  const demo = mountArenaPreview(doc, {mount: (root, options) => {
    assert.deepEqual(options, {viewMode: 'preview', editor: false});
    return {render: state => frames.push(state), destroy() {destroyed = true;}};
  }});
  const panel = stage.panel;
  assert.match(panel.children[0].textContent, /DENEME/);
  const buttons = panel.children.filter(child => child.dataset.arenaDemo);
  assert.deepEqual(buttons.map(button => button.dataset.arenaDemo), ['start', 'left', 'right', 'winner']);
  for (const button of buttons) button.handlers.click();
  assert.equal(frames.at(-1).phase, 'finished');
  assert.match(panel.children.at(-1).textContent, /DENEME.*Kazanan/);
  demo.destroy();
  assert.equal(destroyed, true);
  assert.equal(panel.removed, true);
  assert.equal(head.children[0].removed, true);
  assert.ok(buttons.every(button => !button.handlers.click));
});

test('launcher HTML exposes the combined preview/rehearsal and defaults to manual pairing without random-join copy', () => {
  const html = read('web/launcher.html'), script = read('web/launcher-control.mjs');
  assert.match(html, /data-local-view="preview"[^>]+href="\.\/widget\?view=preview&amp;preview=1"/);
  assert.match(html, /data-animation-preview[^>]+effects=1/);
  assert.match(html, /Animasyonları dene/);
  assert.match(html, /value="manual" selected/);
  assert.doesNotMatch(html, /value="random"|rastgele|Sohbete katıl yazanlar/i);
  assert.match(script, /queueMatchMode\.value = 'manual'/);
  assert.match(script, /localArenaUrl\(location\.href/);
  assert.doesNotMatch(script, /link\.href = widgetViewUrl/);
});

test('desktop default observes 1/2 voters and forwards them synchronously while portrait work remains unresolved', async t => {
  const desktop = read('tools/desktop.cjs');
  assert.doesNotMatch(desktop, /shouldObserveProfile:|voteSideFor/);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'arena-chat-observation-'));
  const observed = [], forwarded = [], warmed = [];
  let callbacks, state;
  const host = createDesktopLive({env: {}, folder, appData: folder, desktopIndependent: true,
    catalogPath: path.join(folder, 'absent-catalog.json'),
    createPortraits: () => ({
      observe(event) {observed.push(event); return new Promise(() => {});},
      warm(name) {warmed.push(name); return new Promise(() => {});},
      lookup: name => ({username: name}), close() {},
    }),
    createLive(config) {
      callbacks = config;
      return {async start(username) {state = {username, status: 'connected', roomId: 'fixture_room'}; config.onStatus(state);},
        status: () => state, close() {}};
    },
  });
  t.after(() => {host.close(); fs.rmSync(folder, {recursive: true, force: true});});
  host.subscribeSharedEvents((type, event) => forwarded.push({type, event}));
  // This injected bridge never calls config.createConnection: no real LIVE,
  // broker, API, network, scores or user data is used by this regression.
  await host.connectLive('fixture_owner');
  for (const comment of ['1', '2']) callbacks.onChat({username: 'voter_' + comment, comment}, {username: 'fixture_owner', roomId: 'fixture_room'});
  assert.deepEqual(observed.map(event => event.comment), ['1', '2']);
  assert.deepEqual(forwarded.map(row => row.event.comment), ['1', '2']);
  assert.deepEqual(warmed, ['voter_1', 'voter_2']);
  assert.deepEqual(host.getParticipants().map(profile => profile.username), ['voter_1', 'voter_2']);
});
