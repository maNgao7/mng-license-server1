'use strict';
// Fixtures stay local: no server, socket, LIVE connection or profile download.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createActions, validateRules, validateInteractions } = require('../bridge/lib/actions.cjs');
const context = { username: 'preview_channel', roomId: '700001' };
const rule = { giftId: '5655', action: 'summon_helper', amount: 2 };
const user = { userId: '12345', uniqueId: 'sender_one', nickname: 'Sender One',
  avatarLarge: { urlList: ['https://example.invalid/large.png'] } };
const gift = patch => ({ msgId: 'packet-1', giftId: 5655, giftType: 0, repeatCount: 1, user, ...patch });
const interaction = patch => ({ msgId: 'interaction-1', user, ...patch });
const enabled = amount => ({ like: { enabled: true, threshold: 10, action: 'summon_helper', amount },
  follow: { enabled: true, action: 'summon_helper', amount } });

test('native validators accept helper 1..3, reject malformed amounts atomically, retain legacy rules', () => {
  for (const amount of [1, 2, 3]) {
    assert.equal(validateRules([{ ...rule, amount }]).get('5655').amount, amount);
    assert.equal(validateInteractions(enabled(amount)).like.amount, amount);
  }
  const actions = createActions(); actions.configure([rule], enabled(2));
  for (const amount of [0, 4, 1000, -1, 1.5, '3', null, NaN, Infinity]) {
    assert.throws(() => actions.configure([{ ...rule, amount }], enabled(2)));
    assert.throws(() => actions.configure([rule], enabled(amount)));
  }
  assert.equal(actions.ingest(gift(), context).amount, 2);
  assert.equal(actions.ingestInteraction('follow', interaction(), context).amount, 2);
  assert.equal(validateRules([{ ...rule, action: 'pop_balloons', amount: 1000 }]).get('5655').amount, 1000);
  assert.equal(validateInteractions({ like: { enabled: false, threshold: 100, action: 'upgrade_weapon', amount: 5 } }).like.amount, 5);
});

test('gift multiplier is applied before helper cap; native sender, schema and combo receipts survive', () => {
  const actions = createActions(); actions.configure([rule]);
  const receive = (repeatCount, msgId) => actions.ingest(gift({ giftType: 1, groupId: 'combo-a', repeatCount, msgId }), context);
  const first = receive(10, 'start');
  assert.equal(first.action, 'summon_helper'); assert.equal(first.amount, 3);
  assert.equal(first.presentation.giftCount, 10);
  assert.deepEqual(first.sender, { username: 'sender_one', nickname: 'Sender One', userId: '12345', avatarUrl: 'https://example.invalid/large.png' });
  assert.equal(receive(10, 'final'), null);
  assert.equal(receive(9, 'late'), null);
  assert.equal(receive(11, 'next').amount, 2, 'one additional gift times two, not three');
  actions.clearRules({ preserveProgress: true }); actions.configure([rule]);
  assert.equal(receive(11, 'reconnect'), null);
  assert.equal(actions.ingest(gift({ msgId: 'large', repeatCount: 1000000 }), context).amount, 3);
  assert.throws(() => actions.ingest(gift({ msgId: 'too-large', repeatCount: 1000001 }), context), /capacity/);
});

test('verified deltas, defaults and legacy actions never gain a second receipt path', () => {
  const actions = createActions();
  assert.equal(actions.ingest(gift(), context), null);
  actions.configure([rule]); assert.equal(actions.ingest(gift(), context), null);
  const packet = gift({ msgId: 'delta', giftType: 1, groupId: 'delta-group', repeatCount: 3 });
  assert.equal(actions.ingest(packet, { ...context, isDelta: true }).amount, 3);
  assert.equal(actions.ingest(packet, { ...context, isDelta: true }), null);
  actions.configure([{ ...rule, action: 'add_balloons', amount: 1000 }]);
  assert.equal(actions.ingest(packet, { ...context, isDelta: true }), null);
  assert.equal(actions.ingest(gift({ msgId: 'legacy', repeatCount: 3 }), context).amount, 3000);
  assert.equal(actions.ingest(gift({ msgId: 'legacy', repeatCount: 3 }), context), null);
});

test('likes and follows share existing identity/history guards while helper batches cap at three', () => {
  const actions = createActions(); actions.configure([], enabled(2));
  assert.equal(actions.ingestInteraction('like', interaction({ likeCount: 9 }), context), null);
  const packet = interaction({ msgId: 'threshold', likeCount: 21 });
  const result = actions.ingestInteraction('like', packet, context);
  assert.equal(result.amount, 3); assert.equal(result.presentation.triggerCount, 30);
  assert.equal(result.sender.avatarUrl, 'https://example.invalid/large.png');
  assert.equal(actions.ingestInteraction('like', packet, context), null);
  assert.equal(actions.ingestInteraction('like', interaction({ msgId: 'next', likeCount: 10 }), context).amount, 2);
  assert.equal(actions.ingestInteraction('follow', interaction({ msgId: 'follow' }), context).amount, 2);
  assert.equal(actions.ingestInteraction('follow', interaction({ msgId: 'follow-again' }), context), null);
  for (const flag of ['synthetic', 'isTest', 'historical', 'replay']) {
    assert.equal(actions.ingest(gift({ msgId: flag, [flag]: true }), context), null);
    assert.equal(actions.ingestInteraction('like', interaction({ msgId: flag, likeCount: 10, [flag]: true }), context), null);
  }
  assert.equal(actions.ingestInteraction('follow', interaction({ msgId: 'conflict', userId: '99999' }), context), null);
});
