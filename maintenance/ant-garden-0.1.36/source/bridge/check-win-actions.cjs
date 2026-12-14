'use strict';
// Narrow offline WIN regression: real normalization and outgoing persistence,
// with JSON storage and delivery held in memory. No network, native or disk IO.
const assert = require('node:assert/strict');
const { createActions, validateRules, validateInteractions } = require('./lib/actions.cjs');
const { createOutgoing } = require('./lib/outgoing.cjs');

const rules = [
  { giftId: '5655', action: 'add_win', amount: 7 },
  { giftId: '5269', action: 'remove_win', amount: 1000000000 }
];
const interactions = {
  like: { enabled: true, threshold: 100, action: 'add_win', amount: 3 },
  follow: { enabled: true, action: 'remove_win', amount: 5 }
};
for (const { action } of rules) {
  for (const amount of [1, 1000000000]) {
    assert.equal(validateRules([{ giftId: '1', action, amount }]).get('1').amount, amount);
    for (const type of ['like', 'follow']) {
      const rule = { ...interactions[type], action, amount };
      assert.equal(validateInteractions({ [type]: rule })[type].amount, amount);
    }
  }
  for (const amount of [0, -1, 1.5, 1000000001, NaN, Infinity, '2', null, undefined, true]) {
    assert.throws(() => validateRules([{ giftId: '1', action, amount }]), /amount must be an integer/);
    for (const type of ['like', 'follow']) {
      assert.throws(() => validateInteractions({ [type]: { ...interactions[type], action, amount } }),
        /amount must be an integer/);
    }
  }
}

const context = { username: 'host', roomId: '123' };
const user = { uniqueId: 'viewer', nickname: 'Viewer', id: '777' };
const gifts = rules.map(({ giftId, action }) => ({ common: { msgId: 'win-' + action },
  giftId, giftType: 0, repeatCount: 1, user }));
let stored;
const delivered = [];
function fixture() {
  const actions = createActions();
  assert.equal(actions.configure(rules, interactions), 2);
  actions.confirmRoom(context);
  const outgoing = createOutgoing('win-outgoing-fixture.json', {
    io: {
      existsSync: () => stored !== undefined,
      statSync: () => ({ size: Buffer.byteLength(stored) }),
      readFileSync: () => stored
    },
    write: (_file, value) => { stored = JSON.stringify(value); },
    send: action => { delivered.push(action); },
    snapshotState: () => actions.snapshot(), restoreState: value => actions.restore(value),
    stateVersion: () => actions.revision
  });
  outgoing.load();
  return { actions, outgoing };
}
const first = fixture(), accepted = [];
for (const [index, gift] of gifts.entries()) {
  let normalized;
  assert.equal(first.outgoing.accept(() => (normalized = first.actions.ingest(gift, context))), true);
  assert.equal(normalized.type, 'action');
  assert.equal(normalized.action, rules[index].action);
  assert.equal(normalized.amount, rules[index].amount, 'One gift preserves the configured WIN count');
  assert.match(normalized.id, /^[a-f0-9]{64}$/);
  assert.equal(normalized.presentation.source, 'gift');
  assert.equal(normalized.presentation.giftCount, 1);
  accepted.push(normalized);
  assert.equal(first.outgoing.accept(() => first.actions.ingest(gift, context)), false);
  assert.equal(first.actions.ingest(gift, context), null, 'Duplicate gifts produce no action');
}
assert.equal(new Set(accepted.map(action => action.id)).size, 2);
assert.equal(first.outgoing.count, 2);
assert.deepEqual(JSON.parse(stored), { schema: 1, pending: accepted, normalization: first.actions.snapshot() });

const replay = fixture();
assert.deepEqual(replay.actions.snapshot(), first.actions.snapshot(), 'Outgoing envelope restores normalization receipts');
assert.equal(replay.outgoing.count, 2);
for (const gift of gifts) assert.equal(replay.outgoing.accept(() => replay.actions.ingest(gift, context)), false);
replay.outgoing.flush();
assert.deepEqual(delivered, accepted, 'Pending WIN actions replay with their original IDs and amounts');
assert.equal(replay.outgoing.count, 0);
assert.deepEqual(JSON.parse(stored), { schema: 1, pending: [], normalization: replay.actions.snapshot() });

const drained = fixture();
for (const [index, gift] of gifts.entries()) {
  assert.equal(drained.actions.ingest(gift, context), null, 'Delivered gifts stay consumed after restart');
  const next = { ...gift, common: { msgId: gift.common.msgId + '-new' } };
  assert.equal(drained.outgoing.accept(() => drained.actions.ingest(next, context)), true);
  const pending = JSON.parse(stored).pending[index];
  assert.equal(pending.action, rules[index].action);
  assert.equal(pending.amount, rules[index].amount);
  assert.notEqual(pending.id, accepted[index].id, 'A genuinely new gift still earns its own action');
}
drained.outgoing.flush();
assert.equal(delivered.length, 4);

const like = { user, common: { msgId: 'win-like-1' }, likeCount: 100 };
const likeAction = drained.actions.ingestInteraction('like', like, context);
assert.equal(likeAction.action, 'add_win'); assert.equal(likeAction.amount, 3);
assert.equal(drained.actions.ingestInteraction('like', like, context), null);
const nextLike = drained.actions.ingestInteraction('like', { ...like, common: { msgId: 'win-like-2' } }, context);
assert.equal(nextLike.action, 'add_win'); assert.equal(nextLike.amount, 3);
assert.notEqual(nextLike.id, likeAction.id, 'Each new like threshold earns another action');
const follow = { user, common: { msgId: 'win-follow-1' } };
const followAction = drained.actions.ingestInteraction('follow', follow, context);
assert.equal(followAction.action, 'remove_win'); assert.equal(followAction.amount, 5);
assert.equal(drained.actions.ingestInteraction('follow', follow, context), null);
assert.equal(drained.actions.ingestInteraction('follow', { ...follow, common: { msgId: 'win-follow-2' } }, context), null,
  'A second follow packet for the same viewer in the same room earns nothing');

console.log('PASS: WIN counts 1..1e9, gift/like/follow normalization, duplicate suppression and outgoing envelope replay');
