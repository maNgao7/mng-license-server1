'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createOutgoing } = require('../bridge/lib/outgoing.cjs');

const action = (digit, amount = 1) => ({ type: 'action', id: digit.repeat(64), action: 'collect', amount });

function harness() {
  let saved;
  const delivered = [];
  const failures = { send: false, save: false, cleanup: false };
  const io = {
    existsSync: () => saved !== undefined,
    statSync: () => ({ size: Buffer.byteLength(saved) }),
    readFileSync: () => saved
  };
  const open = (limit = 128) => createOutgoing('pending.json', {
    io, limit,
    write(_, data) {
      if (failures.save || failures.cleanup && data.pending.length === 0) throw new Error('disk unavailable');
      saved = JSON.stringify(data);
    },
    send(item) {
      if (failures.send) return false;
      delivered.push(item);
    }
  });
  return { open, failures, delivered, get saved() { return saved; }, set saved(value) { saved = value; } };
}

test('a full inbox preserves accepted commands across restart and retry in order', () => {
  const h = harness();
  const q = h.open(2);
  const first = action('a', 73), second = action('b', 110);
  q.accept(() => first);
  q.accept(() => second);
  assert.throws(() => q.accept(() => assert.fail('Normalization consumes a receipt')), /kuyruğu dolu/);
  h.failures.send = true;
  q.flush();
  assert.deepEqual(h.delivered, []);
  const reopened = h.open(2);
  reopened.load();
  assert.equal(reopened.count, 2);
  h.failures.send = false;
  reopened.flush();
  assert.deepEqual(h.delivered, [first, second]);
  assert.deepEqual(JSON.parse(h.saved).pending, []);
});

test('a failed journal save retains the action in memory until disk recovers', () => {
  const h = harness();
  const q = h.open();
  h.failures.save = true;
  assert.throws(() => q.accept(() => action('c')), /kaydedilemedi/);
  assert.ok(q.unsaved);
  assert.throws(() => q.flush(), /kaydedilemedi/);
  assert.deepEqual(h.delivered, []);
  h.failures.save = false;
  q.flush();
  assert.deepEqual(h.delivered, [action('c')]);
  assert.equal(q.unsaved, false);
});

test('a failed journal cleanup reuses the same command ID after inbox delivery', () => {
  const h = harness();
  const q = h.open();
  q.accept(() => action('d'));
  h.failures.cleanup = true;
  assert.throws(() => q.flush(), /kaydedilemedi/);
  assert.deepEqual(h.delivered, [action('d')]);
  h.failures.cleanup = false;
  h.open().flush();
  assert.deepEqual(h.delivered, [action('d'), action('d')]);
  assert.deepEqual(JSON.parse(h.saved).pending, []);
});

test('malformed pending data is preserved and cannot consume new receipts', () => {
  const h = harness();
  h.saved = '{"schema":1,"pending":[{}]}';
  const q = h.open();
  assert.throws(() => q.accept(() => assert.fail('Do not consume a new receipt')), /kayıt korundu/);
  assert.equal(h.saved, '{"schema":1,"pending":[{}]}');
  assert.deepEqual(h.delivered, []);
});
