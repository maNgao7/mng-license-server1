'use strict';
// Offline only. Every process effect is injected; Electron, LIVE, PowerShell
// and Game.exe are never invoked. The editor runs in a minimal in-memory DOM.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { createRequire } = require('node:module');
const desktop = require('../desktop.cjs');
const { DEFAULT_CATALOG, canonicalId, normalizeCatalog, mergeCatalog, loadCatalog } = require('../bridge/lib/catalog.cjs');
const { installed } = require('../bridge/lib/dependencies.cjs');
const project = path.resolve(__dirname, '..');
const clone = value => JSON.parse(JSON.stringify(value));
const settings = (rules = []) => ({ schema: 1, rules, interactions: {
  like: { enabled: false, threshold: 100, action: 'collect', amount: 1 },
  follow: { enabled: false, action: 'plant', amount: 10 }
}, viewerJoin: { enabled: true, seconds: 60 } });
const binding = (action = 'collect', amount = 100) => ({ giftId: '5655', action, amount });

function temporary(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'carrot-desktop-check-'));
  t.after(() => {
    // Delete only this test's resolved, freshly created temp directory.
    const real = fs.realpathSync(root);
    assert.equal(path.dirname(real), fs.realpathSync(os.tmpdir()));
    assert.ok(path.basename(real).startsWith('carrot-desktop-check-'));
    fs.rmSync(real, { recursive: true });
  });
  return root;
}

test('catalog matches every ID/name/coin/icon in the actual local dataset', t => {
  const raw = JSON.parse(fs.readFileSync(DEFAULT_CATALOG, 'utf8'));
  const catalog = loadCatalog();
  const actual = new Map(catalog.entries.map(g => [g.id, g]));
  const ids = new Set(raw.map(g => canonicalId(g.id)));
  assert.ok(raw.length >= 905, 'Expected the existing vetted catalog, not a placeholder.');
  assert.equal(actual.size, ids.size);
  assert.equal(catalog.entries.length, actual.size);
  assert.ok(!ids.has(''));
  let iconCount = 0;
  for (const gift of raw) {
    const id = canonicalId(gift.id), row = actual.get(id);
    assert.equal(row.name, gift.name, id);
    assert.equal(row.coins, gift.coins, id);
    assert.equal(gift.icon, 'res://mod/art/gifts/' + id + '.png');
    const file = path.join(path.dirname(DEFAULT_CATALOG), 'gifts', id + '.png');
    const data = catalog.icon(id);
    assert.ok(data.startsWith('data:image/png;base64,'), id);
    assert.deepEqual(Buffer.from(data.split(',')[1], 'base64'), fs.readFileSync(file), id);
    assert.equal(row.icon, true, id);
    iconCount++;
  }
  assert.equal(catalog.icon('../../desktop.cjs'), '');
  assert.equal(catalog.icon('https://example.invalid/icon.png'), '');
  assert.equal(catalog.icon('99999999999999999999'), '');
  assert.ok(new Set(catalog.entries.map(g => g.name)).size < actual.size,
    'Different gift IDs sharing a name must remain distinct.');
  const hash = crypto.createHash('sha256').update(fs.readFileSync(DEFAULT_CATALOG)).digest('hex');
  t.diagnostic('local rows=' + raw.length + ', unique IDs=' + actual.size + ', verified PNGs=' + iconCount + ', sha256=' + hash);
});

test('catalog IDs remain exact and duplicate aliases collapse by actual ID', () => {
  const rows = normalizeCatalog([
    { id: '005655', name: 'Gül', coins: 1, icon: true },
    { giftId: 5655, giftName: 'Rose', diamondCount: 9 },
    { gift_id: '5656', gift_name: 'Gül', diamond_count: 1 },
    { id: '18446744073709551615', name: 'Large ID', coins: 0 },
    null, {}, { id: 0 }, { id: -1 }, { id: 1.5 }, { id: Number.MAX_SAFE_INTEGER + 1 },
    { id: '1e3' }, { id: '123456789012345678901' }
  ]);
  assert.deepEqual(rows, [
    { id: '5655', name: 'Gül', coins: 1, icon: true },
    { id: '5656', name: 'Gül', coins: 1, icon: false },
    { id: '18446744073709551615', name: 'Large ID', coins: 0, icon: false }
  ]);
  assert.equal(canonicalId(' 005655 '), '5655');
  assert.equal(canonicalId({ toString: () => '5655' }), '');
  assert.deepEqual(normalizeCatalog(null), []);
});

test('live metadata supersedes cached names/coins while icons remain local', () => {
  const local = [
    { id: '5655', name: 'Gül', coins: 1, icon: true },
    { id: '2', name: 'Cached', coins: 9, icon: true }
  ];
  const live = [
    { giftId: '005655', giftName: 'Güncel Gül', diamondCount: 5, icon: 'https://example.invalid/remote.png' },
    { id: '5655', name: '', coins: null },
    { id: '2', name: ' ', coins: -1, icon: false },
    { id: '3', name: 'Live only', coins: 0, icon: true }
  ];
  const before = clone({ local, live });
  const merged = mergeCatalog(local, live), byId = new Map(merged.map(g => [g.id, g]));
  assert.equal(merged.length, 3);
  assert.deepEqual(byId.get('5655'), { id: '5655', name: 'Güncel Gül', coins: 5, icon: true });
  assert.deepEqual(byId.get('2'), { id: '2', name: 'Cached', coins: 9, icon: true });
  assert.deepEqual(byId.get('3'), { id: '3', name: 'Live only', coins: 0, icon: false });
  assert.deepEqual(merged.map(g => g.coins), [0, 5, 9]);
  assert.deepEqual({ local, live }, before);
  assert.deepEqual(mergeCatalog(local, []), mergeCatalog(local, null));
  assert.deepEqual(mergeCatalog(null, live).map(g => g.icon), [false, false, false]);
});

test('sparse live fields keep verified local values and zero coins is current data', () => {
  const local = [{ id: '1', name: 'Known', coins: 10, icon: true }];
  assert.deepEqual(mergeCatalog(local, [{ id: '1', name: ' ', diamond_count: 0 }]),
    [{ id: '1', name: 'Known', coins: 0, icon: true }]);
  assert.deepEqual(mergeCatalog(local, [{ id: '1', coins: '0' }]), local);
});

test('catalog loader rejects missing/empty/malformed data without remote fallback', t => {
  const root = temporary(t), file = path.join(root, 'gifts.json');
  assert.throws(() => loadCatalog(file));
  for (const value of ['{bad', '{}', '[]']) {
    fs.writeFileSync(file, value);
    assert.throws(() => loadCatalog(file));
  }
});

test('catalog icons are allowlisted PNGs; forged paths and oversized files are refused', t => {
  const root = temporary(t), file = path.join(root, 'gifts.json'), iconRoot = path.join(root, 'gifts');
  fs.mkdirSync(iconRoot);
  fs.writeFileSync(path.join(iconRoot, '1.png'), Buffer.from('89504e470d0a1a0a', 'hex'));
  fs.writeFileSync(path.join(iconRoot, '2.png'), 'not a PNG');
  fs.writeFileSync(path.join(iconRoot, '3.png'), Buffer.alloc(131073));
  fs.writeFileSync(path.join(root, 'outside.png'), 'private');
  fs.writeFileSync(file, JSON.stringify([
    { id: '1', name: 'Valid', coins: 1, icon: 'res://mod/art/gifts/1.png' },
    { id: '2', name: 'Bad bytes', coins: 2, icon: 'res://mod/art/gifts/2.png' },
    { id: '3', name: 'Too large', coins: 3, icon: 'res://mod/art/gifts/3.png' },
    { id: '4', name: 'Traversal', coins: 4, icon: '../outside.png' },
    { id: '5', name: 'URL', coins: 5, icon: 'https://example.invalid/5.png' }
  ]));
  const catalog = loadCatalog(file);
  assert.ok(catalog.icon('1').startsWith('data:image/png;base64,'));
  for (const id of ['2', '3', '4', '5', '../outside.png', '']) assert.equal(catalog.icon(id), '');
  assert.equal(catalog.entries.find(g => g.id === '4').icon, false);
  assert.equal(catalog.entries.find(g => g.id === '5').icon, false);
});

test('settings preserve saved five-step bindings and accept all eleven upgrade steps', () => {
  for (const action of ['upgrade_tool', 'downgrade_tool']) {
    for (const amount of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) {
      assert.deepEqual(desktop.checkedAction(action, amount), { action, amount });
      const next = settings([binding(action, amount)]);
      next.interactions.like = { enabled: true, threshold: 1, action, amount };
      next.interactions.follow = { enabled: true, action, amount };
      assert.deepEqual(desktop.normalizeSettings(next), next);
    }
    assert.throws(() => desktop.checkedAction(action, 12));
    const legacy = settings([binding(action, 5)]);
    legacy.interactions.like = { enabled:true, threshold:1, action, amount:5 };
    legacy.interactions.follow = { enabled:true, action, amount:5 };
    const migrated = desktop.normalizeSettings(legacy);
    assert.equal(migrated.rules[0].amount,5);
    assert.equal(migrated.interactions.like.amount,5);
    assert.equal(migrated.interactions.follow.amount,5);
    assert.equal(legacy.rules[0].amount,5);
    for (const amount of [0, 12, 1000, -1, 1.5, '3', NaN, Infinity]) {
      assert.throws(() => desktop.checkedAction(action, amount));
      for (const channel of ['gift', 'like', 'follow']) {
        const next = settings(channel === 'gift' ? [binding(action, amount)] : []);
        if (channel !== 'gift') Object.assign(next.interactions[channel], { action, amount });
        assert.throws(() => desktop.normalizeSettings(next), channel + ':' + String(amount));
      }
    }
  }
  assert.throws(() => desktop.checkedAction('equip', 4));
  assert.throws(() => desktop.checkedAction('unknown', 1));
});

test('normalization canonicalizes IDs and rejects duplicate gift rules and invalid action amounts', () => {
  const input = settings([{ giftId: '005655', action: 'plant', amount: 1000000, ignored: true }]);
  assert.deepEqual(desktop.normalizeSettings(input).rules, [binding('plant', 1000000)]);
  assert.equal(input.rules[0].giftId, '005655');
  assert.throws(() => desktop.normalizeSettings(settings([binding(), { ...binding(), giftId: '005655' }])));
  for (const [action, maximum] of [['plant', 1000000], ['collect', 1000000], ['helper_timed', 3600], ['creature', 1], ['plant_creature', 1000000]]) {
    assert.doesNotThrow(() => desktop.checkedAction(action, maximum));
    assert.throws(() => desktop.checkedAction(action, maximum + 1));
  }
});

test('settings store writes atomically before activating and reloads canonical saved rules', t => {
  const file = path.join(temporary(t), 'settings', 'actions.json'), order = [];
  const store = desktop.createSettingsStore(file, {
    write(target, value) { order.push('write'); desktop.atomic(target, value); },
    configure(rules, interactions) {
      order.push('configure');
      const disk = JSON.parse(fs.readFileSync(file, 'utf8'));
      assert.deepEqual({ rules, interactions }, { rules: disk.rules, interactions: disk.interactions });
    }
  });
  const source = settings([binding()]);
  const saved = store.save(source);
  assert.deepEqual(order, ['write', 'configure']);
  assert.deepEqual(saved, source);
  source.rules[0].amount = 999;
  saved.rules[0].amount = 888;
  const copy = store.current; copy.rules[0].amount = 777;
  assert.equal(store.current.rules[0].amount, 100);
  assert.deepEqual(fs.readdirSync(path.dirname(file)), ['actions.json']);
  assert.deepEqual(desktop.createSettingsStore(file).load(), store.current);
});

test('failed persistence neither activates new bindings nor changes current settings', t => {
  const file = path.join(temporary(t), 'actions.json');
  let active = [], fail = false;
  const store = desktop.createSettingsStore(file, {
    write(target, value) { if (fail) throw new Error('disk full'); desktop.atomic(target, value); },
    configure(rules) { active = clone(rules); }
  });
  store.save(settings([binding('plant', 10)])); fail = true;
  assert.throws(() => store.save(settings([binding('collect', 20)])), /disk full/);
  assert.deepEqual(active, [binding('plant', 10)]);
  assert.deepEqual(store.current, settings(active));
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), settings(active));
});

test('invalid settings never reach persistence or activation', () => {
  let effects = 0;
  const store = desktop.createSettingsStore('never-written', {
    write() { effects++; }, configure() { effects++; }
  });
  const before = store.current;
  assert.throws(() => store.save(settings([binding('upgrade_tool', 12)])));
  assert.equal(effects, 0);
  assert.deepEqual(store.current, before);
});

test('atomic write failures preserve the previous file and remove temporary files', t => {
  const root = temporary(t), file = path.join(root, 'actions.json');
  desktop.atomic(file, { schema: 1, old: true });
  const before = fs.readFileSync(file);
  for (const operation of ['writeFileSync', 'fsyncSync', 'renameSync']) {
    const io = Object.create(fs);
    io[operation] = () => { throw new Error('injected ' + operation); };
    assert.throws(() => desktop.atomic(file, { schema: 1, newer: true }, io), /injected/);
    assert.deepEqual(fs.readFileSync(file), before);
    assert.deepEqual(fs.readdirSync(root), ['actions.json']);
  }
});

test('invalid saved schemas or broken JSON preserve bundled defaults and the saved evidence', t => {
  const file = path.join(temporary(t), 'actions.json');
  for (const text of ['{bad', JSON.stringify({ ...settings(), schema: 2 }),
    JSON.stringify(settings([binding('upgrade_tool', 12)]))]) {
    fs.writeFileSync(file, text);
    let activated = false;
    const store = desktop.createSettingsStore(file, { configure() { activated = true; } });
    const before = store.current;
    assert.throws(() => store.load());
    assert.deepEqual(store.current, before);
    assert.equal(activated, false);
    assert.equal(fs.readFileSync(file, 'utf8'), text);
  }
});

const gameRoot = 'D:\\Games\\Carrot Planet';
const executable = path.win32.join(gameRoot, 'Game.exe');
const gameOptions = () => ({ executable, gameRoot, dataRoot: 'test-data', platform: 'win32' });
function noStart() { assert.fail('A real or duplicate game process must never be started.'); }

test('ensureGame attaches to the same exact executable, independent of Windows case/separators', async () => {
  const before = [{ ProcessId: 41, ExecutablePath: executable.toUpperCase().replaceAll('\\', '/') }];
  const result = await desktop.ensureGame({ ...gameOptions(), readProcesses: async () => before, start: noStart });
  assert.deepEqual(result, { attached: true, pids: [41] });
  assert.deepEqual(before, [{ ProcessId: 41, ExecutablePath: executable.toUpperCase().replaceAll('\\', '/') }]);
  const prefixed = [{ ProcessId: 42, ExecutablePath: '\\\\?\\' + executable }];
  assert.deepEqual(desktop.matchingProcesses(prefixed, executable), [42]);
});

test('a different folder Game.exe does not block one requested launch', async () => {
  const calls = [], child = Object.freeze({ fakeChild: true });
  const result = await desktop.ensureGame({ ...gameOptions(),
    readProcesses: async () => [{ ProcessId: 43, ExecutablePath: 'D:\\Other\\Game.exe' }],
    start(...args) { calls.push(args); return child; }
  });
  assert.deepEqual(result, { attached: false, child });
  assert.equal(calls.length, 1);
  const [file, args, options] = calls[0];
  assert.equal(file, executable);
  assert.equal(options.cwd, gameRoot);
  assert.equal(options.env.CARROT_USER_DATA, 'test-data');
  assert.equal(options.stdio, 'ignore');
  assert.equal(options.shell, undefined);
  assert.deepEqual(args.slice(0, 7), ['-force-d3d11', '-screen-fullscreen', '0', '-screen-width', '1280', '-screen-height', '720']);
});

test('an empty verified process list permits exactly one spawn effect', async () => {
  let starts = 0;
  await desktop.ensureGame({ ...gameOptions(), readProcesses: async () => [], start() { starts++; return {}; } });
  assert.equal(starts, 1);
});

test('unreadable/ambiguous process paths and process-query failures block duplicate launch', async () => {
  for (const rows of [null, {}, [{ ProcessId: 1, ExecutablePath: null }],
    [{ ProcessId: 2, ExecutablePath: 'relative/Game.exe' }],
    [{ ProcessId: '3', ExecutablePath: executable }]]) {
    await assert.rejects(desktop.ensureGame({ ...gameOptions(), readProcesses: async () => rows, start: noStart }));
  }
  await assert.rejects(desktop.ensureGame({ ...gameOptions(),
    readProcesses: async () => { throw new Error('access denied'); }, start: noStart
  }), /access denied/);
});

test('Windows query uses only a fixed encoded read-only script with hidden bounded execution', async () => {
  let calls = 0;
  const rows = await desktop.readGameProcesses({ env: { SystemRoot: 'C:\\Windows' },
    run(file, args, options, callback) {
      calls++;
      assert.equal(file, 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe');
      assert.ok(args.includes('-NonInteractive'));
      assert.ok(args.includes('-NoProfile'));
      const script = Buffer.from(args.at(-1), 'base64').toString('utf16le');
      assert.match(script, /Get-CimInstance Win32_Process/);
      assert.match(script, /Name = 'Game\.exe'/);
      assert.match(script, /ProcessId,ExecutablePath/);
      assert.doesNotMatch(script, /Stop-Process|Start-Process|Invoke-Expression|taskkill|Remove-Item|GameRoot/i);
      assert.equal(options.windowsHide, true);
      assert.equal(options.timeout, 5000);
      assert.equal(options.shell, undefined);
      callback(null, '\uFEFF' + JSON.stringify([{ ProcessId: 10, ExecutablePath: executable }]));
    }
  });
  assert.equal(calls, 1);
  assert.deepEqual(rows, [{ ProcessId: 10, ExecutablePath: executable }]);
  for (const output of ['', '{bad', '{}', 'null']) {
    await assert.rejects(desktop.readGameProcesses({ run: (_f, _a, _o, cb) => cb(null, output) }));
  }
  await assert.rejects(desktop.readGameProcesses({ run: (_f, _a, _o, cb) => cb(new Error('timeout'), '') }));
});

test('launcher 8 dependencies resolve read-only through the existing bridge resolver', t => {
  const env = {}, root = desktop.configureDependencies(env);
  assert.equal(root, desktop.LAUNCHER_MODULES);
  assert.ok(root.endsWith(path.join('outputs', 'launcher-update-8.0.0', 'launcher', 'node_modules')));
  assert.ok(fs.statSync(root).isDirectory());
  const realRoot = fs.realpathSync(root);
  const resolver = createRequire(path.join(root, '__desktop_check.cjs'));
  for (const name of ['tiktok-live-connector', 'ws']) {
    const resolved = resolver.resolve(name);
    assert.equal(installed(name, env), resolved);
    // Launcher 8 reuses the already installed node_modules through a directory
    // junction. Verify the real target instead of assuming duplicate packages.
    const relative = path.relative(realRoot, fs.realpathSync(resolved));
    assert.ok(!relative.startsWith('..') && !path.isAbsolute(relative), resolved);
    assert.ok(fs.statSync(resolved).isFile());
    t.diagnostic(name + ': ' + relative);
  }
  const explicit = { BALLOON_NODE_MODULES: 'existing-approved-override' };
  assert.equal(desktop.configureDependencies(explicit), explicit.BALLOON_NODE_MODULES);
});

// Small DOM substitute: no browser, event loop timer, Electron or rendering.
class Element {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase(); this.children = []; this.dataset = {};
    this.attributes = {}; this._value = ''; this.hidden = false; this.checked = false;
    this.textContent = '';
  }
  get value() { return this._value; }
  set value(value) { this._value = String(value); }
  append(...nodes) {
    if (this.tagName === 'SELECT' && !this.children.length && nodes.length) this.value = nodes[0].value;
    this.children.push(...nodes);
  }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  focus() {}
}
async function editor({ save: saveEffect } = {}) {
  const html = fs.readFileSync(path.join(project, 'controls.html'), 'utf8');
  const elements = new Map();
  for (const match of html.matchAll(/<([a-z][a-z0-9]*)\b([^>]*)>/gi)) {
    const id = /\bid="([^"]+)"/.exec(match[2])?.[1];
    if (!id) continue;
    const element = new Element(match[1]);
    element.value = /\bvalue="([^"]*)"/.exec(match[2])?.[1] || '';
    elements.set(id, element);
  }
  const saved = settings([binding('plant', 10)]), calls = [];
  const initial = { settings: saved, gifts: [{ id: '5655', name: 'Gül', coins: 1, icon: true }],
    status: { message: 'offline' }, launcher: { message: 'test-only' } };
  let receive;
  const context = vm.createContext({
    document: { getElementById(id) { assert.ok(elements.has(id), id); return elements.get(id); },
      createElement: tag => new Element(tag), addEventListener() {} },
    Option: function(label, value) { const e = new Element('option'); e.textContent = label; e.value = value; return e; },
    window: { carrot: {
      state(callback) { receive = callback; },
      getState: async () => clone(initial),
      icon: async () => '',
      save(value) { const snapshot = clone(value); calls.push(snapshot); return saveEffect ? saveEffect(snapshot) : Promise.resolve(snapshot); },
      test: () => { assert.fail('Editor review must never request a game action.'); },
      connect: () => { assert.fail('Editor review must never connect LIVE.'); },
      disconnect: () => { assert.fail('Editor review must never disconnect LIVE.'); }
    } }
  });
  vm.runInContext(fs.readFileSync(path.join(project, 'controls.js'), 'utf8'), context,
    { filename: 'controls.js (read-only)', timeout: 1000 });
  await Promise.resolve();
  return { elements, calls, initial, receive,
    snapshot: () => JSON.parse(vm.runInContext('JSON.stringify({rules,dirty,selected,lastSettings})', context)),
    add(amount) {
      elements.get('giftId').value = '5655'; elements.get('action').value = 'collect';
      elements.get('amount').value = amount; elements.get('add').onclick();
    }
  };
}

test('editor preserves added/removed gift rules, selection and confirmed interaction edits on state updates', async () => {
  const e = await editor();
  e.elements.get('giftId').value = '5655'; e.elements.get('giftId').onchange();
  e.add(42);
  e.elements.get('threshold').value = 777; e.elements.get('threshold').onchange();
  e.receive({ ...e.initial, settings: settings([binding('plant', 900)]), status: { message: 'new status' } });
  assert.deepEqual(e.snapshot().rules, [binding('collect', 42)]);
  assert.equal(e.snapshot().dirty, true);
  assert.equal(e.snapshot().selected, '5655');
  assert.equal(e.elements.get('threshold').value, '777');
  assert.equal(e.elements.get('status').textContent, 'new status');
  const row = e.elements.get('rules').children[0];
  assert.equal(row.children[1].children[0].textContent, 'Gül');
  assert.match(row.children[1].children[1].textContent, /Havuç topla.*42.*havuç/);
  row.children.at(-1).onclick();
  e.receive(e.initial);
  assert.deepEqual(e.snapshot().rules, []);
});

test('editor save success/failure keeps the appropriate draft and never sends a test or LIVE effect', async () => {
  const ok = await editor(); ok.add(42);
  await ok.elements.get('save').onclick();
  assert.equal(ok.snapshot().dirty, false);
  assert.deepEqual(ok.calls[0].rules, [binding('collect', 42)]);
  const failed = await editor({ save: async () => { throw new Error('disk full'); } });
  failed.add(43); await failed.elements.get('save').onclick(); failed.receive(failed.initial);
  assert.equal(failed.snapshot().dirty, true);
  assert.deepEqual(failed.snapshot().rules, [binding('collect', 43)]);
  assert.match(failed.elements.get('notice').textContent, /disk full/);
});

test('read-only review: typed interaction values survive a state update before blur', async t => {
  const e = await editor();
  e.elements.get('threshold').value = '777';
  e.elements.get('threshold').oninput?.();
  e.receive({ ...e.initial, settings: settings([binding('plant', 99)]) });
  if (e.elements.get('threshold').value !== '777')
    t.todo('Outside owned files: controls.js marks number edits only on change, so a changed settings poll can overwrite typing.');
  assert.equal(e.elements.get('threshold').value, '777');
});

test('read-only review: a completed save does not clear edits made while it was pending', async t => {
  let resolve;
  const e = await editor({ save: () => new Promise(done => { resolve = done; }) });
  e.add(42);
  const pending = e.elements.get('save').onclick();
  e.add(43);
  resolve(e.calls[0]); await pending;
  if (!e.snapshot().dirty)
    t.todo('Outside owned files: controls.js clears dirty after save even when the draft changed during the await.');
  assert.equal(e.snapshot().dirty, true);
  assert.deepEqual(e.snapshot().rules, [binding('collect', 43)]);
});
