'use strict';
// Pure JS regression tests: actual controls.js + current HTML IDs in a VM.
// DOM and bridge effects are stubs; no Electron, UI, game or LIVE is started.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const project = path.resolve(__dirname, '..');
const copy = value => JSON.parse(JSON.stringify(value));
const rule = (amount = 10, action = 'plant', giftId = '5655') => ({ giftId, action, amount });
const settings = (rules = [rule()]) => ({ schema: 1, rules, interactions: {
  like: { enabled: false, threshold: 100, action: 'collect', amount: 1 },
  follow: { enabled: false, action: 'plant', amount: 10 }
} });
const gifts = [{ id: '5655', name: 'Gül', coins: 1 }, { id: '2', name: 'Sürpriz', coins: 9 }];
const state = (saved = settings()) => ({ settings: saved, gifts,
  status: { message: 'offline' }, launcher: { message: 'test-only' } });
function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
class Element {
  constructor(tag) {
    this.tagName = tag.toUpperCase(); this.children = []; this.dataset = {};
    this.attributes = {}; this.hidden = false; this.checked = false;
    this.disabled = false; this.textContent = ''; this._value = '';
  }
  get value() { return this._value; }
  set value(value) { this._value = String(value); }
  append(...nodes) {
    if (this.tagName === 'SELECT' && !this.children.length && nodes.length) this.value = nodes[0].value;
    this.children.push(...nodes);
  }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  setAttribute(name, value) { this.attributes[name] = String(value); }
  focus() { this.focused = true; }
}
async function editor({ save, initial = state(), initialRequest } = {}) {
  const elements = new Map(), events = new Map(), calls = [], iconCalls = [];
  for (const match of fs.readFileSync(path.join(project, 'controls.html'), 'utf8')
    .matchAll(/<([a-z][a-z0-9]*)\b([^>]*)>/gi)) {
    const id = /\bid="([^"]+)"/.exec(match[2])?.[1];
    if (!id) continue;
    const element = new Element(match[1]);
    element.value = /\bvalue="([^"]*)"/.exec(match[2])?.[1] || '';
    element.hidden = /\bhidden\b/.test(match[2]);
    elements.set(id, element);
  }
  let receive;
  const context = vm.createContext({
    document: { getElementById(id) { assert.ok(elements.has(id), 'Unknown current HTML ID: ' + id); return elements.get(id); },
      createElement: tag => new Element(tag), addEventListener(name, fn) { events.set(name, fn); } },
    Option: function(label, value) { const option = new Element('option'); option.textContent = label; option.value = value; return option; },
    window: { carrot: {
      state(fn) { receive = fn; },
      getState: () => initialRequest || Promise.resolve(copy(initial)),
      icon(id) { iconCalls.push(id); return Promise.resolve('data:image/png;base64,aWNvbg=='); },
      save(value) {
        // Keep the actual reference as well as the serialized IPC snapshot.
        calls.push({ reference: value, snapshot: copy(value) });
        return save ? save(copy(value)) : Promise.resolve(copy(value));
      },
      test() { assert.fail('Editor tests must not send a game command.'); },
      connect() { assert.fail('Editor tests must not open LIVE.'); },
      disconnect() { assert.fail('Editor tests must not change LIVE.'); },
      close() { assert.fail('Editor tests must not operate a real window.'); }
    } }
  });
  vm.runInContext(fs.readFileSync(path.join(project, 'controls.js'), 'utf8'), context,
    { filename: 'controls.js', timeout: 1000 });
  await Promise.resolve();
  const get = id => { assert.ok(elements.has(id), id); return elements.get(id); };
  return { get, receive, calls, iconCalls, events,
    input(id, value) {
      const element = get(id);
      if (typeof value === 'boolean') element.checked = value; else element.value = value;
      assert.equal(typeof element.oninput, 'function', id + ' must mark input immediately');
      element.oninput({ target: element });
    },
    add(amount = 42, giftId = '5655') {
      get('giftId').value = giftId; get('action').value = 'collect'; get('amount').value = amount;
      get('add').onclick();
    },
    rows: () => get('rules').children,
    save: () => get('save').onclick()
  };
}
const rowDetail = row => row.children[1].children[1].textContent;
const remove = row => row.children.at(-1).onclick();

test('number typing and checkbox input protect all interaction drafts before blur', async () => {
  for (const [id, value] of [['threshold', '777'], ['likeAmount', '7'], ['followAmount', '8'], ['likes', true], ['follow', true]]) {
    const e = await editor();
    e.input(id, value);
    e.receive({ ...state(settings([rule(999)])), status: { message: 'connecting' } });
    assert.equal(typeof value === 'boolean' ? e.get(id).checked : e.get(id).value, value, id);
    assert.match(rowDetail(e.rows()[0]), /10 havuç/);
    assert.equal(e.get('status').textContent, 'connecting');
    assert.equal(e.get('save').textContent, 'Değişiklikleri Kaydet');
  }
});

test('partially typed invalid input also survives remote settings updates', async () => {
  const e = await editor();
  e.input('threshold', '');
  e.receive(state(settings([rule(999)])));
  assert.equal(e.get('threshold').value, '');
});

test('interaction action input marks dirty and keeps the four-tool amount cap', async () => {
  for (const prefix of ['like', 'follow']) {
    const e = await editor();
    e.input(prefix + 'Amount', '100');
    e.input(prefix + 'Action', 'upgrade_tool');
    assert.equal(e.get(prefix + 'Amount').value, '3');
    assert.equal(Number(e.get(prefix + 'Amount').max), 3);
    e.receive(state(settings([rule(999)])));
    assert.equal(e.get(prefix + 'Action').value, 'upgrade_tool');
    await e.save();
    assert.deepEqual(e.calls[0].snapshot.interactions[prefix], {
      enabled: false, action: 'upgrade_tool', amount: 3,
      ...(prefix === 'like' ? { threshold: 100 } : {})
    });
  }
});

test('added/replaced/removed gift bindings remain dirty across state updates', async () => {
  const e = await editor();
  e.add(42); e.add(43);
  e.receive(state(settings([rule(999)])));
  assert.equal(e.rows().length, 1);
  assert.match(rowDetail(e.rows()[0]), /Havuç topla.*43 havuç/);
  remove(e.rows()[0]);
  e.receive(state());
  assert.equal(e.rows().length, 0);
  assert.equal(e.get('empty').hidden, false);
  await e.save();
  assert.deepEqual(e.calls[0].snapshot.rules, []);
});

test('state updates cannot overwrite interaction typing before the first snapshot arrives', async () => {
  const initial = deferred();
  const e = await editor({ initialRequest: initial.promise });
  e.input('threshold', '777');
  initial.resolve(state());
  await Promise.resolve();
  assert.equal(e.get('threshold').value, '777');
});

test('save completion keeps newer gift and interaction edits dirty, ready for a second save', async () => {
  const first = deferred();
  let saves = 0;
  const e = await editor({ save: value => ++saves === 1 ? first.promise : Promise.resolve(value) });
  e.add(42);
  const pending = e.save();
  e.add(43); e.add(9, '2');
  e.input('threshold', '777');
  e.receive(state(settings([rule(42, 'collect')])));
  first.resolve({ schema: 1, ...e.calls[0].snapshot });
  await pending;
  assert.equal(e.get('save').textContent, 'Değişiklikleri Kaydet');
  assert.equal(e.get('save').disabled, false);
  assert.match(e.get('notice').textContent, /yeni değişiklik|Yeni değişiklik/);
  assert.equal(e.calls[0].reference.rules.length, 1, 'In-flight request must own a snapshot.');
  e.receive(state(settings([rule(999)])));
  assert.equal(e.get('threshold').value, '777');
  assert.equal(e.rows().length, 2);
  assert.match(rowDetail(e.rows()[0]), /43 havuç/);
  await e.save();
  assert.deepEqual(e.calls[1].snapshot.rules, [rule(43, 'collect'), rule(9, 'collect', '2')]);
  assert.equal(e.calls[1].snapshot.interactions.like.threshold, 777);
  assert.equal(e.get('save').textContent, 'Ayarlar Kaydedildi');
});

test('removing a binding while saving is preserved after the save response and poll', async () => {
  const response = deferred(), e = await editor({ save: () => response.promise });
  const pending = e.save();
  remove(e.rows()[0]);
  response.resolve({ schema: 1, ...e.calls[0].snapshot }); await pending;
  e.receive(state());
  assert.equal(e.rows().length, 0);
  assert.equal(e.get('save').textContent, 'Değişiklikleri Kaydet');
});

test('successful unchanged saves become clean, and clean editors accept later settings updates', async () => {
  const response = deferred(), e = await editor({ save: () => response.promise });
  const pending = e.save();
  // Even a save with no edits must not import another snapshot mid-flight.
  e.receive(state(settings([rule(999)])));
  assert.match(rowDetail(e.rows()[0]), /10 havuç/);
  response.resolve({ schema: 1, ...e.calls[0].snapshot }); await pending;
  assert.equal(e.get('save').textContent, 'Ayarlar Kaydedildi');
  e.receive(state(settings([rule(999)])));
  assert.match(rowDetail(e.rows()[0]), /999 havuç/);
});

test('pending save ignores duplicate submits; failure preserves latest edits and permits retry', async () => {
  const first = deferred();
  let saves = 0;
  const e = await editor({ save: value => ++saves === 1 ? first.promise : Promise.resolve(value) });
  e.add(42);
  const pending = e.save();
  assert.equal(e.get('save').disabled, true);
  await e.save();
  assert.equal(e.calls.length, 1);
  e.input('followAmount', '8'); e.add(43);
  first.reject(new Error('disk full')); await pending;
  e.receive(state(settings([rule(999)])));
  assert.match(rowDetail(e.rows()[0]), /43 havuç/);
  assert.equal(e.get('followAmount').value, '8');
  assert.equal(e.get('save').disabled, false);
  assert.match(e.get('notice').textContent, /disk full/);
  await e.save();
  assert.equal(e.calls.length, 2);
  assert.equal(e.calls[1].snapshot.interactions.follow.amount, 8);
});

test('gift search, cached icons, composer fields and separate test tab retain their behavior', async () => {
  const e = await editor();
  e.get('chooseGift').onclick();
  assert.equal(e.get('giftModal').hidden, false);
  e.get('giftSearch').value = 'gül'; e.get('giftSearch').oninput();
  assert.equal(e.get('giftGrid').children.length, 1);
  e.get('giftGrid').children[0].onclick();
  await new Promise(setImmediate);
  assert.equal(e.get('selectedName').textContent, 'Gül');
  assert.equal(e.get('giftModal').hidden, true);
  assert.ok(e.get('selectedIcon').src.startsWith('data:image/png;base64,'));
  assert.equal(e.iconCalls.filter(id => id === '5655').length, 1);
  e.get('giftId').value = '56';
  e.get('action').value = 'helper'; e.get('action').onchange();
  e.get('amount').value = '2';
  e.receive(state(settings([rule(999)])));
  assert.equal(e.get('giftId').value, '56');
  assert.equal(e.get('action').value, 'helper');
  assert.equal(e.get('amount').value, '2');
  e.get('testsTab').onclick();
  assert.equal(e.get('actionsPane').hidden, true);
  assert.equal(e.get('testsPane').hidden, false);
  e.get('actionsTab').onclick();
  assert.equal(e.get('actionsPane').hidden, false);
  assert.equal(e.get('testsPane').hidden, true);
  assert.equal(e.calls.length, 0);
});
