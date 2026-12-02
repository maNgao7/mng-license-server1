'use strict';
// Real SDK-shaped local fixtures only; no connection or portrait downloads.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createActions, validateRules, validateInteractions } = require('../bridge/lib/actions.cjs');
const specials = ['pop_all', 'restart_round', 'grant_win'];
const context = { username: 'preview_channel', roomId: '700001' };
const user = { userId: '7384629012345678901', uniqueId: 'sender_one', nickname: 'Sender One',
  avatarThumb: { urlList: ['https://example.invalid/thumb.webp'] },
  avatarLarge: { urlList: ['https://example.invalid/large.webp'] } };
const sender = { userId: user.userId, username: user.uniqueId, nickname: user.nickname,
  avatarUrl: user.avatarLarge.urlList[0] };
const gift = patch => ({ msgId: 'packet-1', giftId: 5655, giftName: 'Rose', giftType: 0, repeatCount: 1, user, ...patch });
const rules = action => [{ giftId: '5655', action, amount: 1 }];
const interactions = action => ({ like: { enabled: true, threshold: 10, action, amount: 1 },
  follow: { enabled: true, action, amount: 1 } });

for (const action of specials) {
  test(`${action}: validators enforce exactly one without replacing valid saved rules`, () => {
    assert.equal(validateRules(rules(action)).get('5655').amount, 1);
    assert.equal(validateInteractions(interactions(action)).follow.amount, 1);
    const actions = createActions(); actions.configure(rules(action), interactions(action));
    for (const amount of [0, 2, 3, 100, -1, 1.5, '1', null, NaN, Infinity]) {
      assert.throws(() => actions.configure([{ ...rules(action)[0], amount }]));
      for (const type of ['like', 'follow']) {
        const invalid = interactions(action); invalid[type].amount = amount;
        assert.throws(() => actions.configureInteractions(invalid));
      }
    }
    assert.equal(actions.ingest(gift(), context).action, action);
    assert.equal(actions.ingestInteraction('follow', { msgId: 'follow-1', user }, context).action, action);
  });

  test(`${action}: cumulative and delta gifts deliver once per increment with original count and source profile`, () => {
    const actions = createActions(); actions.configure(rules(action));
    const receive = (repeatCount, msgId) => actions.ingest(gift({ giftType: 1, groupId: 'streak-1', repeatCount, msgId }), context);
    const first = receive(100, 'start');
    assert.equal(first.amount, 1); assert.equal(first.presentation.giftCount, 100);
    assert.deepEqual(first.sender, sender);
    assert.equal(receive(100, 'start'), null);
    assert.equal(receive(100, 'final'), null);
    assert.equal(receive(99, 'late'), null);
    const next = receive(140, 'increment');
    assert.equal(next.amount, 1); assert.equal(next.presentation.giftCount, 40);
    assert.notEqual(first.id, next.id);
    actions.clearRules({ preserveProgress: true }); actions.configure(rules(action));
    assert.equal(receive(140, 'reconnect'), null);
    for (const isDelta of [false, true]) {
      const packet = gift({ msgId: `batch-${isDelta}`, repeatCount: 100 });
      const result = actions.ingest(packet, { ...context, isDelta });
      assert.equal(result.amount, 1); assert.equal(result.presentation.giftCount, 100);
      assert.deepEqual(result.sender, sender);
      assert.equal(actions.ingest(packet, { ...context, isDelta }), null);
    }
  });

  test(`${action}: like/follow receipts remain disabled by default and retain source identity/replay guards`, () => {
    const actions = createActions(); actions.configure(rules(action));
    assert.equal(actions.interactionCount, 0);
    assert.equal(actions.ingestInteraction('like', { msgId: 'off', likeCount: 100, user }, context), null);
    actions.configureInteractions(interactions(action));
    assert.equal(actions.ingestInteraction('like', { msgId: 'off', likeCount: 100, user }, context), null);
    const packet = { msgId: 'like-1', likeCount: 1000, user };
    const result = actions.ingestInteraction('like', packet, context);
    assert.equal(result.amount, 1); assert.equal(result.presentation.triggerCount, 1000);
    assert.deepEqual(result.sender, sender);
    assert.equal(actions.ingestInteraction('like', packet, context), null);
    assert.equal(actions.ingestInteraction('follow', { msgId: 'follow-1', user }, context).amount, 1);
    assert.equal(actions.ingestInteraction('follow', { msgId: 'follow-2', user }, context), null);
    assert.equal(actions.ingestInteraction('follow', { msgId: 'conflict', userId: '99999', user }, context), null);
    for (const flag of ['replay', 'historical', 'isTest', 'synthetic']) {
      assert.equal(actions.ingest(gift({ msgId: flag, [flag]: true }), context), null);
      assert.equal(actions.ingestInteraction('like', { msgId: flag, likeCount: 10, user, [flag]: true }, context), null);
    }
  });
}

test('all five legacy saved bindings keep their quantities and native gift multiplication', () => {
  for (const [action, amount] of [['add_balloons', 1000], ['pop_balloons', 1000],
    ['upgrade_weapon', 5], ['downgrade_weapon', 5], ['summon_helper', 3]]) {
    const actions = createActions(); actions.configure([{ giftId: '5655', action, amount }]);
    assert.equal(actions.ingest(gift({ repeatCount: 2 }), context).amount, action === 'summon_helper' ? 3 : amount * 2);
    assert.equal(actions.ingest(gift({ repeatCount: 2 }), context), null);
  }
});

test('configured balloon quantities match the one-million manual control', () => {
  for (const action of ['add_balloons', 'pop_balloons']) {
    assert.equal(validateRules([{giftId:'5655',action,amount:1000000}]).get('5655').amount,1000000);
    assert.throws(() => validateRules([{giftId:'5655',action,amount:1000001}]));
  }
});

test('valid dense balloon gifts clamp at physical capacity without losing receipt metadata', () => {
  for (const action of ['add_balloons','pop_balloons']) {
    const actions=createActions(); actions.configure([{giftId:'5655',action,amount:1000000}]);
    const packet=gift({msgId:'million-pair',repeatCount:2});
    const value=actions.ingest(packet, context);
    assert.equal(value.amount,1000000); assert.equal(value.presentation.giftCount,2);
    assert.equal(actions.ingest(packet,context),null);
  }
});
