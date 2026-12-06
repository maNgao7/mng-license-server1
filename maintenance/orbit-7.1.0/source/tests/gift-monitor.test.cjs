'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createGiftMonitor } = require('../gift-monitor.cjs');

const catalog = [
  { id: '5269', name: 'TikTok', coins: 1, image: '/gift-assets/5269.png' },
  { id: '5319', name: 'Blue Bead', coins: 5, image: '/gift-assets/5319.png' },
  { id: '5658', name: 'Perfume', coins: 20, image: '/gift-assets/5658.png' },
  { id: '5303', name: 'Tea', coins: 50, image: '/gift-assets/5303.png' },
  { id: '5655', name: 'Rose', coins: 1, image: '/gift-assets/5655.png' },
];
const context = { roomId: '800001', username: 'fixture.channel' };
const ids = catalog.slice(0, 4).map(row => row.id);
const counts = monitor => monitor.snapshot().slots.map(row => row.count);
const packet = (msgId = 'fixture-message-1', extra = {}) => ({
  common: { msgId }, giftId: 5269, repeatCount: 1, giftType: 0,
  user: { id: '123456789', uniqueId: 'fixture.sender', nickname: 'FIXTURE_PRIVATE_NICKNAME',
    avatarLarge: { urlList: ['https://example.invalid/FIXTURE_PRIVATE_PORTRAIT.png'] } },
  ...extra,
});

function fixture(t, options = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'mng-orbit-gift-monitor-'));
  t.after(() => {
    assert.equal(path.dirname(path.resolve(root)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(root).startsWith('mng-orbit-gift-monitor-'));
    fs.rmSync(root, { recursive: true, force: true });
  });
  const file = path.join(root, 'monitor.json');
  const open = () => createGiftMonitor({ file, catalog, ...options });
  return { file, root, open, monitor: open() };
}

function fault(t, method, replacement) {
  const original = fs[method];
  fs[method] = replacement(original);
  t.after(() => { fs[method] = original; });
  return () => { fs[method] = original; };
}

test('default four slots use catalog metadata, with a schema-1 atomic mirror', t => {
  const { monitor, file } = fixture(t);
  assert.deepEqual(monitor.snapshot(), {
    schemaVersion: 1, revision: 0,
    slots: catalog.slice(0, 4).map((row, slot) => ({ slot, ...row, count: 0 })), recent: [],
  });
  assert.equal(fs.readFileSync(file, 'utf8'), fs.readFileSync(file + '.bak', 'utf8'));
  assert.equal(JSON.parse(fs.readFileSync(file)).schemaVersion, 1);
});

test('the supplied local catalog contains the requested default gifts and coin amounts', t => {
  const { file } = fixture(t);
  const local = require('../catalog/gifts.json');
  const monitor = createGiftMonitor({ file: file + '.local', catalog: local });
  assert.deepEqual(monitor.snapshot().slots.map(row => [row.id, row.coins]),
    [['5269', 1], ['5319', 5], ['5658', 20], ['5303', 50]]);
});

test('one-slot Rose default supports configure, restart and replay protection', t => {
  const { monitor, open, file } = fixture(t, { defaultGiftIds: ['5655'] });
  assert.deepEqual(monitor.snapshot().slots, [{ slot: 0, ...catalog[4], count: 0 }]);
  const rose = packet('rose-one', { giftId: 5655, repeatCount: 3 });
  assert.equal(monitor.ingest(rose, context).count, 3);
  const saved = monitor.snapshot();
  assert.deepEqual(monitor.configure([{ slot: 0, giftId: 5655 }]), saved);
  assert.deepEqual(open().snapshot(), saved);
  // Omitting the new option must not replace a saved single slot with four.
  const restarted = createGiftMonitor({ file, catalog });
  assert.deepEqual(restarted.snapshot(), saved);
  assert.equal(restarted.ingest(rose, context), null);
  assert.deepEqual(counts(restarted), [3]);
  restarted.configure(['5269']);
  assert.deepEqual(counts(restarted), [0]);
  const configured = open();
  assert.equal(configured.snapshot().slots[0].id, '5269');
  configured.configure(['5655']);
  assert.equal(configured.ingest(rose, context), null);
  assert.equal(configured.ingest(packet('rose-new', { giftId: 5655 }), context).count, 1);
  assert.deepEqual(counts(open()), [1]);
});

test('a new Rose default never overwrites existing four-slot selections, counts or receipts', t => {
  const { monitor, file } = fixture(t);
  monitor.ingest(packet('existing-four', { repeatCount: 4 }), context);
  const saved = monitor.snapshot(), bytes = fs.readFileSync(file, 'utf8');
  const reopened = createGiftMonitor({ file, catalog, defaultGiftIds: ['5655'] });
  assert.deepEqual(reopened.snapshot(), saved);
  assert.equal(reopened.ingest(packet('existing-four', { repeatCount: 4 }), context), null);
  assert.equal(fs.readFileSync(file, 'utf8'), bytes);
  assert.equal(fs.readFileSync(file + '.bak', 'utf8'), bytes);
});

test('manual slot shrinking and expansion preserve unchanged counts at every supported size', t => {
  const { monitor, open } = fixture(t);
  monitor.ingest(packet('keep', { repeatCount: 2 }), context);
  for (const size of [3, 1, 2, 4]) {
    const next = monitor.configure(ids.slice(0, size));
    assert.equal(next.slots.length, size);
    assert.deepEqual(counts(monitor), [2, ...Array(size - 1).fill(0)]);
    assert.deepEqual(open().snapshot(), next);
  }
  assert.equal(monitor.ingest(packet('keep', { repeatCount: 2 }), context), null);
});

test('distinct second deliveries count; repeating a message does not', t => {
  const { monitor } = fixture(t);
  const first = monitor.ingest(packet(), context);
  assert.deepEqual(Object.keys(first).sort(), ['at', 'count', 'giftId', 'id']);
  assert.equal(first.giftId, '5269');
  assert.equal(first.count, 1);
  assert.match(first.id, /^[a-f0-9-]{36}$/);
  assert.equal(monitor.ingest(packet(), context), null);
  assert.equal(monitor.ingest(packet('second'), context).count, 1);
  assert.deepEqual(counts(monitor), [2, 0, 0, 0]);
});

test('SDK cumulative combos count only increases, including alternate final IDs', t => {
  const { monitor, open } = fixture(t);
  const combo = (msg, count, end = false) => packet(msg, {
    giftType: 1, groupId: 'fixture-streak', repeatCount: count, repeatEnd: end,
  });
  assert.equal(monitor.ingest(combo('combo-1', 1), context).count, 1);
  // The SDK can retain its message ID as the cumulative count increases.
  assert.equal(monitor.ingest(combo('combo-1', 4), context).count, 3);
  assert.equal(monitor.ingest(combo('combo-final', 4, true), context), null);
  assert.equal(monitor.ingest(combo('combo-late', 2), context), null);
  assert.equal(monitor.ingest(combo('combo-next', 6), context).count, 2);
  const restarted = open();
  assert.equal(restarted.ingest(combo('combo-final', 6, true), context), null);
  assert.deepEqual(counts(restarted), [6, 0, 0, 0]);
});

test('a genuinely new combo from the same sender counts separately', t => {
  const { monitor } = fixture(t);
  monitor.ingest(packet('a', { giftType: 1, groupId: 'combo-a', repeatCount: 3 }), context);
  monitor.ingest(packet('b', { giftType: 1, groupId: 'combo-b', repeatCount: 2 }), context);
  assert.equal(counts(monitor)[0], 5);
});

test('combo scope distinguishes senders sharing a transport group', t => {
  const { monitor } = fixture(t);
  const gift = packet('a', { giftType: 1, groupId: 'group', repeatCount: 2 });
  monitor.ingest(gift, context);
  monitor.ingest({ ...gift, common: { msgId: 'b' },
    user: { id: '987654321', uniqueId: 'fixture.other' } }, context);
  assert.equal(counts(monitor)[0], 4);
});

test('non-combo gifts with shared group IDs remain independent', t => {
  const { monitor } = fixture(t);
  monitor.ingest(packet('a', { groupId: 'same-group', repeatCount: 2 }), context);
  monitor.ingest(packet('b', { groupId: 'same-group', repeatCount: 2 }), context);
  assert.equal(counts(monitor)[0], 4);
});

test('owner isDelta packets use their distinct event IDs, not cumulative totals or source aliases', t => {
  const { monitor, open } = fixture(t);
  const delta = (id, count) => packet('shared-source', {
    eventId: id, giftType: 1, groupId: 'shared-combo', repeatCount: count,
  });
  const ctx = { ...context, isDelta: true };
  assert.equal(monitor.ingest(delta('owner-delta-1', 2), ctx).count, 2);
  assert.equal(monitor.ingest(delta('owner-delta-2', 3), ctx).count, 3);
  assert.equal(monitor.ingest(delta('owner-delta-1', 2), ctx), null);
  assert.equal(open().ingest(delta('owner-delta-2', 3), ctx), null);
  assert.equal(counts(monitor)[0], 5);
});

test('direct transport aliases are learned even from retransmissions', t => {
  const { monitor, open } = fixture(t);
  monitor.ingest(packet('original'), context);
  assert.equal(monitor.ingest(packet('original', { eventId: 'wrapper-1' }), context), null);
  assert.equal(monitor.ingest(packet('wrapper-1', { eventId: 'wrapper-2' }), context), null);
  assert.equal(open().ingest(packet('wrapper-2'), context), null);
  assert.equal(counts(monitor)[0], 1);
});

test('room and channel scoping survives restarts without persisting either value', t => {
  const { monitor, open, file } = fixture(t);
  monitor.ingest(packet(), context);
  const restarted = open();
  assert.equal(restarted.ingest(packet(), context), null);
  assert.ok(restarted.ingest(packet(), { ...context, roomId: '800002' }));
  assert.ok(restarted.ingest(packet(), { ...context, username: 'fixture.otherchannel' }));
  assert.equal(counts(restarted)[0], 3);
  const text = fs.readFileSync(file, 'utf8');
  assert.ok(!text.includes(context.username));
  assert.ok(!text.includes(context.roomId));
});

test('only public gift fields cross the API or disk boundary; input is unchanged', t => {
  const { monitor, file } = fixture(t);
  const gift = packet('FIXTURE_PRIVATE_MESSAGE', {
    groupId: 'FIXTURE_PRIVATE_GROUP', giftType: 1,
    giftName: 'FIXTURE_UNTRUSTED_NAME', target: 'FIXTURE_PRIVATE_TARGET', mass: 999,
    avatarUrl: 'https://example.invalid/FIXTURE_PRIVATE_AVATAR',
  });
  const before = JSON.stringify(gift);
  const display = monitor.ingest(gift, context);
  assert.equal(JSON.stringify(gift), before);
  assert.deepEqual(Object.keys(monitor.snapshot()).sort(), ['recent', 'revision', 'schemaVersion', 'slots']);
  assert.deepEqual(Object.keys(monitor.snapshot().slots[0]).sort(), ['coins', 'count', 'id', 'image', 'name', 'slot']);
  for (const text of [JSON.stringify(display), JSON.stringify(monitor.snapshot()),
    fs.readFileSync(file, 'utf8'), fs.readFileSync(file + '.bak', 'utf8')]) {
    for (const privateValue of ['fixture.sender', '123456789', 'FIXTURE_PRIVATE_', 'FIXTURE_UNTRUSTED_NAME'])
      assert.ok(!text.includes(privateValue), privateValue);
    for (const privateKey of ['userId', 'nickname', 'profile', 'avatar', 'target', 'mass', 'player', 'action'])
      assert.ok(!text.includes('"' + privateKey), privateKey);
  }
});

test('snapshot and returned events cannot mutate stored counts or recent entries', t => {
  const { monitor, open } = fixture(t);
  const event = monitor.ingest(packet(), context);
  event.count = 1000;
  const view = monitor.snapshot();
  view.slots[0].count = 2000;
  view.slots[0].name = 'edited';
  view.recent[0].count = 3000;
  view.recent.push({ count: 4000 });
  assert.equal(counts(monitor)[0], 1);
  assert.equal(monitor.snapshot().recent[0].count, 1);
  assert.deepEqual(open().snapshot(), monitor.snapshot());
});

test('test gifts and historical packets do not write or consume live receipts', t => {
  const { monitor, file } = fixture(t);
  const before = fs.readFileSync(file, 'utf8');
  assert.equal(monitor.ingest(packet(), { ...context, isTest: true }), null);
  for (const key of ['isTest', 'test', 'synthetic', 'isReplay', 'historical', 'initial'])
    assert.equal(monitor.ingest(packet('test', { [key]: true }), context), null);
  assert.equal(monitor.ingest(packet('nested', { common: { msgId: 'nested', isTest: true } }), context), null);
  assert.equal(fs.readFileSync(file, 'utf8'), before);
  assert.equal(monitor.snapshot().revision, 0);
  assert.equal(monitor.ingest(packet(), context).count, 1);
});

test('invalid payloads fail without changing the ledger', t => {
  const { monitor, file } = fixture(t);
  const before = fs.readFileSync(file, 'utf8');
  for (const payload of [null, [], {}, packet('', {}), packet('no-gift', { giftId: 0 }),
    packet('no-user', { user: null }), packet('unsafe', { repeatCount: Number.MAX_SAFE_INTEGER + 1 }),
    packet('fraction', { repeatCount: 1.5 }), packet('zero', { repeatCount: 0 }),
    packet('ambiguous', { giftType: 1 }), packet('badtype', { giftType: -1 })])
    assert.equal(monitor.ingest(payload, context), null);
  assert.equal(monitor.ingest(packet()), null);
  assert.equal(fs.readFileSync(file, 'utf8'), before);
});

test('configure validates one to four unique positive catalog IDs without partial writes', t => {
  const { monitor, file } = fixture(t);
  const before = fs.readFileSync(file, 'utf8');
  for (const slots of [null, [], [...ids, '5655'], [0, ...ids.slice(1)],
    [-1, ...ids.slice(1)], ['missing', ...ids.slice(1)], ['99999', ...ids.slice(1)],
    [5269, '05269', '5658', '5303'], [{ slot: 3, id: '5269' }, ...ids.slice(1)]])
    assert.throws(() => monitor.configure(slots), TypeError);
  assert.equal(fs.readFileSync(file, 'utf8'), before);
  assert.equal(monitor.configure(ids).revision, 0);
});

test('configuration persists; only changed slots reset their counts', t => {
  const { monitor, open } = fixture(t);
  monitor.ingest(packet('one', { repeatCount: 3 }), context);
  monitor.ingest(packet('two', { giftId: 5319, repeatCount: 4 }), context);
  const next = monitor.configure([{ slot: 0, giftId: 5269, target: 'ignored' },
    { id: '5655' }, { id: '5658' }, { id: '5303' }]);
  assert.deepEqual(next.slots.map(row => row.id), ['5269', '5655', '5658', '5303']);
  assert.deepEqual(counts(monitor), [3, 0, 0, 0]);
  assert.deepEqual(open().snapshot(), next);
  monitor.configure(['5655', '5269', '5658', '5303']);
  assert.deepEqual(counts(monitor), [0, 0, 0, 0]);
  assert.equal(monitor.ingest(packet('one', { repeatCount: 3 }), context), null);
});

test('unselected gifts are consumed and cannot be applied retroactively', t => {
  const { monitor, open } = fixture(t);
  assert.equal(monitor.ingest(packet('unselected', { giftId: 5655, repeatCount: 3 }), context), null);
  monitor.configure(['5655', ...ids.slice(1)]);
  assert.equal(open().ingest(packet('unselected', { giftId: 5655, repeatCount: 3 }), context), null);
  assert.deepEqual(counts(monitor), [0, 0, 0, 0]);
  assert.equal(monitor.ingest(packet('new', { giftId: 5655, repeatCount: 2 }), context).count, 2);
});

test('reset clears display counts/recent, retains selections and all replay/streak protection', t => {
  const { monitor, open } = fixture(t);
  const combo = count => packet('combo', { giftType: 1, groupId: 'combo', repeatCount: count });
  monitor.ingest(packet('single'), context);
  monitor.ingest(combo(4), context);
  monitor.reset();
  assert.deepEqual(counts(monitor), [0, 0, 0, 0]);
  assert.deepEqual(monitor.snapshot().recent, []);
  const restarted = open();
  assert.equal(restarted.ingest(packet('single'), context), null);
  assert.equal(restarted.ingest(combo(4), context), null);
  assert.equal(restarted.ingest(combo(6), context).count, 2);
  assert.equal(restarted.ingest(packet('new-single'), context).count, 1);
  assert.equal(counts(restarted)[0], 3);
});

test('counts represent gift units, not coin value', t => {
  const { monitor } = fixture(t);
  assert.equal(monitor.ingest(packet('tea', { giftId: 5303, repeatCount: 3 }), context).count, 3);
  assert.equal(monitor.snapshot().slots[3].coins, 50);
  assert.equal(counts(monitor)[3], 3);
});

test('capacity fails closed and keeps old receipts even after reset and restart', t => {
  const { monitor, open, file } = fixture(t, { maxReceipts: 2 });
  monitor.ingest(packet('one'), context);
  monitor.ingest(packet('two'), context);
  const before = fs.readFileSync(file, 'utf8');
  assert.throws(() => monitor.ingest(packet('three'), context), { code: 'GIFT_MONITOR_CAPACITY' });
  assert.equal(fs.readFileSync(file, 'utf8'), before);
  assert.equal(monitor.ingest(packet('one'), context), null);
  monitor.reset();
  const restarted = open();
  assert.equal(restarted.ingest(packet('two'), context), null);
  assert.throws(() => restarted.ingest(packet('three'), context), { code: 'GIFT_MONITOR_CAPACITY' });
  assert.deepEqual(counts(restarted), [0, 0, 0, 0]);
});

test('alias and combo growth is bounded without eviction or replay', t => {
  const { monitor, file } = fixture(t, { maxReceipts: 2 });
  const combo = count => packet('combo', { giftType: 1, groupId: 'group', repeatCount: count });
  monitor.ingest(combo(1), context);
  monitor.ingest(combo(2), context);
  const before = fs.readFileSync(file, 'utf8');
  assert.throws(() => monitor.ingest(combo(3), context), { code: 'GIFT_MONITOR_CAPACITY' });
  assert.throws(() => monitor.ingest(packet('combo', { eventId: 'new-alias', giftType: 1,
    groupId: 'group', repeatCount: 2 }), context), { code: 'GIFT_MONITOR_CAPACITY' });
  assert.equal(fs.readFileSync(file, 'utf8'), before);
  assert.equal(counts(monitor)[0], 2);
  const state = JSON.parse(before);
  assert.equal(state.receipts.length, 2);
  assert.equal(state.streaks.length, 1);
});

test('recent display history is bounded while old receipt protection remains intact', t => {
  const { monitor, open } = fixture(t);
  for (let i = 0; i < 110; i++) monitor.ingest(packet('history-' + i), context);
  assert.equal(monitor.snapshot().recent.length, 100);
  const restarted = open();
  assert.equal(restarted.ingest(packet('history-0'), context), null);
  assert.equal(counts(restarted)[0], 110);
});

test('primary rename failure rolls back counts, revision, receipts and backup before retry', t => {
  const { monitor, open, file } = fixture(t);
  const before = monitor.snapshot(), bytes = fs.readFileSync(file, 'utf8');
  const restore = fault(t, 'renameSync', original => (source, target) => {
    if (target === file) throw new Error('injected primary rename failure');
    return original(source, target);
  });
  assert.throws(() => monitor.ingest(packet(), context), { code: 'GIFT_MONITOR_WRITE_FAILED' });
  assert.deepEqual(monitor.snapshot(), before);
  assert.equal(fs.readFileSync(file, 'utf8'), bytes);
  assert.equal(fs.readFileSync(file + '.bak', 'utf8'), bytes);
  restore();
  assert.deepEqual(open().snapshot(), before);
  assert.equal(monitor.ingest(packet(), context).count, 1);
  assert.equal(open().ingest(packet(), context), null);
});

test('configuration and reset writes also roll back before becoming visible', t => {
  const { monitor, file, open } = fixture(t);
  monitor.ingest(packet(), context);
  const before = monitor.snapshot();
  const restore = fault(t, 'renameSync', original => (source, target) => {
    if (target === file + '.bak') throw new Error('injected backup rename failure');
    return original(source, target);
  });
  assert.throws(() => monitor.configure(['5655', ...ids.slice(1)]), { code: 'GIFT_MONITOR_WRITE_FAILED' });
  assert.throws(() => monitor.reset(), { code: 'GIFT_MONITOR_WRITE_FAILED' });
  assert.deepEqual(monitor.snapshot(), before);
  restore();
  assert.deepEqual(open().snapshot(), before);
  assert.equal(monitor.ingest(packet(), context), null);
});

test('partial writes and flush failures clean owned temp files and allow safe retry', t => {
  for (const method of ['writeFileSync', 'fsyncSync']) {
    const { monitor, file, open } = fixture(t);
    const bytes = fs.readFileSync(file, 'utf8');
    const restore = fault(t, method, original => (...args) => {
      if (method === 'writeFileSync') original(args[0], 'partial');
      throw new Error('injected ' + method + ' failure');
    });
    assert.throws(() => monitor.ingest(packet(), context), { code: 'GIFT_MONITOR_WRITE_FAILED' });
    assert.deepEqual(counts(monitor), [0, 0, 0, 0]);
    assert.equal(monitor.snapshot().revision, 0);
    assert.equal(fs.readFileSync(file, 'utf8'), bytes);
    assert.equal(fs.readFileSync(file + '.bak', 'utf8'), bytes);
    assert.equal(fs.existsSync(file + '.tmp'), false);
    assert.equal(fs.existsSync(file + '.bak.tmp'), false);
    restore();
    assert.deepEqual(open().snapshot(), monitor.snapshot());
    assert.equal(monitor.ingest(packet(), context).count, 1);
  }
});

test('a failure while preparing the backup also leaves no visible or durable increment', t => {
  const { monitor, file, open } = fixture(t);
  const bytes = fs.readFileSync(file, 'utf8');
  let writes = 0;
  const restore = fault(t, 'writeFileSync', original => (...args) => {
    if (++writes === 2) throw new Error('injected backup preparation failure');
    return original(...args);
  });
  assert.throws(() => monitor.ingest(packet(), context), { code: 'GIFT_MONITOR_WRITE_FAILED' });
  assert.equal(fs.readFileSync(file, 'utf8'), bytes);
  assert.equal(fs.readFileSync(file + '.bak', 'utf8'), bytes);
  assert.equal(fs.existsSync(file + '.tmp'), false);
  assert.equal(fs.existsSync(file + '.bak.tmp'), false);
  restore();
  assert.deepEqual(open().snapshot(), monitor.snapshot());
  assert.equal(monitor.ingest(packet(), context).count, 1);
});

test('a failed backup rollback blocks further mutations and restart', t => {
  const { monitor, file, open } = fixture(t);
  const before = monitor.snapshot();
  let primaryFailed = false;
  const restore = fault(t, 'renameSync', original => (source, target) => {
    if (target === file) { primaryFailed = true; throw new Error('primary failure'); }
    if (primaryFailed && target === file + '.bak') throw new Error('rollback failure');
    return original(source, target);
  });
  assert.throws(() => monitor.ingest(packet(), context), { code: 'GIFT_MONITOR_WRITE_FAILED' });
  assert.deepEqual(monitor.snapshot(), before);
  restore();
  assert.throws(() => monitor.ingest(packet('retry'), context), { code: 'GIFT_MONITOR_RECOVERY_REQUIRED' });
  assert.throws(open, { code: 'GIFT_MONITOR_RECOVERY_REQUIRED' });
});

test('malformed primary cannot silently fall back to a valid backup and replay', t => {
  const { monitor, open, file } = fixture(t);
  monitor.ingest(packet(), context);
  const backup = fs.readFileSync(file + '.bak', 'utf8');
  fs.writeFileSync(file, '{broken');
  assert.throws(open, { code: 'GIFT_MONITOR_RECOVERY_REQUIRED' });
  assert.equal(fs.readFileSync(file, 'utf8'), '{broken');
  assert.equal(fs.readFileSync(file + '.bak', 'utf8'), backup);
});

test('missing primary, damaged backup, stale backup and interrupted temp all fail closed', t => {
  for (const damage of ['missing-primary', 'missing-backup', 'bad-backup', 'stale-backup', 'temp', 'backup-temp']) {
    const { monitor, open, file } = fixture(t);
    const old = fs.readFileSync(file, 'utf8');
    monitor.ingest(packet(), context);
    if (damage === 'missing-primary') fs.unlinkSync(file);
    if (damage === 'missing-backup') fs.unlinkSync(file + '.bak');
    if (damage === 'bad-backup') fs.writeFileSync(file + '.bak', '{broken');
    if (damage === 'stale-backup') fs.writeFileSync(file + '.bak', old);
    if (damage === 'temp') fs.writeFileSync(file + '.tmp', '{interrupted');
    if (damage === 'backup-temp') fs.writeFileSync(file + '.bak.tmp', '{interrupted');
    assert.throws(open, { code: 'GIFT_MONITOR_RECOVERY_REQUIRED' }, damage);
  }
});

test('valid JSON with invalid schemas, counts or receipt state also fails closed', t => {
  for (const mutate of [state => { state.schemaVersion = 2; }, state => { delete state.receipts; },
    state => { state.slots[0].count = -1; }, state => { state.slots[0].id = '999999'; },
    state => { state.slots = []; }, state => { state.slots.push({ id: '5655', count: 0 }); },
    state => { state.receipts = ['not-a-hash']; }, state => { state.streaks = [['bad', 1]]; },
    state => { state.userId = 'unexpected'; }, state => { state.recent = [{ count: 1 }]; }]) {
    const { open, file } = fixture(t);
    const state = JSON.parse(fs.readFileSync(file, 'utf8'));
    mutate(state);
    for (const target of [file, file + '.bak']) fs.writeFileSync(target, JSON.stringify(state));
    assert.throws(open, { code: 'GIFT_MONITOR_RECOVERY_REQUIRED' });
  }
});

test('a stale instance cannot overwrite a newer owner ledger', t => {
  const { monitor, open } = fixture(t);
  const stale = open();
  monitor.ingest(packet(), context);
  assert.throws(() => stale.ingest(packet('stale'), context), { code: 'GIFT_MONITOR_RECOVERY_REQUIRED' });
  assert.equal(counts(open())[0], 1);
});

test('safe integer overflow cannot wrap totals or consume the failed receipt', t => {
  const { monitor, file } = fixture(t);
  monitor.ingest(packet('max', { repeatCount: Number.MAX_SAFE_INTEGER }), context);
  const bytes = fs.readFileSync(file, 'utf8');
  assert.throws(() => monitor.ingest(packet('overflow'), context), { code: 'GIFT_MONITOR_OVERFLOW' });
  assert.equal(fs.readFileSync(file, 'utf8'), bytes);
  monitor.reset();
  assert.equal(monitor.ingest(packet('overflow'), context).count, 1);
});
