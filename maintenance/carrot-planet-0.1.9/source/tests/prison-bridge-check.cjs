'use strict';
// Offline only: real normalization, settings and outgoing journal; no game or LIVE.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createActions, validateRules, validateInteractions, LIMITS } = require('../bridge/lib/actions.cjs');
const { createOutgoing } = require('../bridge/lib/outgoing.cjs');
const { normalizeSettings } = require('../desktop.cjs');

const context = { username: 'offline_owner', roomId: '123456789', meta: { source: 'live' } };
const gift = (eventId, repeatCount = 1, extra = {}) => ({
  eventId, giftId: '1', giftType: 0, repeatCount,
  uniqueId: 'offline_viewer', nickname: 'Offline viewer', ...extra
});
const rule = (action, amount = 1, giftId = '1') => ({ giftId, action, amount });

for (const action of ['prison', 'prison_release']) {
  test(`${action}: seconds per gift and interaction are bounded to 1..3600`, () => {
    for (const amount of [1, 17, 3600]) {
      assert.deepEqual(validateRules([rule(action, amount)]).get('1'), rule(action, amount));
      for (const type of ['like', 'follow']) {
        const binding = { enabled: true, action, amount, ...(type === 'like' ? { threshold: 100 } : {}) };
        assert.deepEqual(validateInteractions({ [type]: binding })[type], binding);
      }
    }
    for (const amount of [undefined, null, 0, -1, 1.5, '1', 3601, Infinity]) {
      assert.throws(() => validateRules([{ giftId: '1', action, amount }]), /integer from 1 to 3600/);
      for (const type of ['like', 'follow']) assert.throws(() => validateInteractions({
        [type]: { enabled: true, action, amount, ...(type === 'like' ? { threshold: 100 } : {}) }
      }), /integer from 1 to 3600/);
    }
  });

  test(`${action}: 100 gifts at one second deliver exactly 100 seconds once`, () => {
    const actions = createActions();
    actions.configure([rule(action)]);
    const result = actions.ingest(gift('burst', 100), context);
    assert.equal(result.action, action);
    assert.equal(result.amount, 100);
    assert.equal(result.presentation.actionCount, 100);
    assert.equal(result.presentation.giftCount, 100);
    assert.equal(actions.ingest(gift('burst', 100), context), null);
    const reconnect = createActions();
    reconnect.configure([rule(action)]);
    assert.equal(reconnect.ingest(gift('burst', 100), context).id, result.id,
      'Native receipts must see the same ID after reconnect/restart.');
  });

  test(`${action}: cumulative repeats, duplicate finals and out-of-order packets total 100 seconds`, () => {
    const actions = createActions();
    actions.configure([rule(action)]);
    const combo = (count, repeatEnd = false) => gift(`combo-${count}-${repeatEnd}`, count,
      { giftType: 1, groupId: 'series-1', repeatEnd });
    const delivered = [];
    for (const packet of [combo(1), combo(40), combo(40), combo(12), combo(100), combo(100, true), combo(75)]) {
      const result = actions.ingest(packet, context);
      if (result) delivered.push(result);
    }
    assert.deepEqual(delivered.map(item => item.amount), [1, 39, 60]);
    assert.equal(delivered.reduce((sum, item) => sum + item.amount, 0), 100);
    assert.equal(new Set(delivered.map(item => item.id)).size, 3);
    assert.equal(actions.receiptCount, 1);
  });

  test(`${action}: shared-owner delta gifts use packet counts and deduplicate transport IDs`, () => {
    const actions = createActions();
    actions.configure([rule(action, 7)]);
    const packet = gift('delta-1', 2, { giftType: 1, groupId: 'shared-series', repeatEnd: false });
    const deltaContext = { ...context, isDelta: true };
    assert.equal(actions.ingest(packet, deltaContext).amount, 14);
    assert.equal(actions.ingest(packet, deltaContext), null);
    assert.equal(actions.ingest({ ...packet, eventId: 'delta-2', repeatCount: 3 }, deltaContext).amount, 21);
  });

  test(`${action}: rejected history and unassigned gifts cannot be replayed into new rules`, () => {
    const actions = createActions();
    actions.configure([rule(action)]);
    for (const flag of ['historical', 'replay', 'isTest', 'synthetic'])
      assert.equal(actions.ingest(gift('filtered', 100, { [flag]: true }), context), null);
    assert.equal(actions.ingest(gift('filtered', 100), { ...context, meta: { source: 'test' } }), null);
    assert.equal(actions.receiptCount, 0);
    assert.equal(actions.ingest(gift('filtered', 100), context).amount, 100);
    actions.configure([]);
    assert.equal(actions.ingest(gift('unassigned'), context), null);
    actions.configure([rule(action)]);
    assert.equal(actions.ingest(gift('unassigned'), context), null);
  });

  test(`${action}: total seconds keep the existing command cap and reject overflow before receipt`, () => {
    const actions = createActions();
    actions.configure([rule(action, 1000)]);
    assert.equal(actions.ingest(gift('at-limit', 1000), context).amount, LIMITS.actionAmount);
    assert.throws(() => actions.ingest(gift('overflow', 1001), context), /Action amount exceeds bridge capacity/);
    assert.equal(actions.receiptCount, 1);
    actions.configure([rule(action)]);
    assert.equal(actions.ingest(gift('overflow', 1001), context).amount, 1001);
  });

  test(`${action}: likes and follows retain generic threshold, remainder and dedup behavior`, () => {
    const actions = createActions();
    actions.configure([], {
      like: { enabled: true, threshold: 100, action, amount: 7 },
      follow: { enabled: true, action, amount: 17 }
    });
    const like = (eventId, likeCount) => ({ eventId, username: 'offline_viewer', likeCount });
    assert.equal(actions.ingestInteraction('like', like('like-1', 99), context), null);
    const result = actions.ingestInteraction('like', like('like-2', 201), context);
    assert.equal(result.action, action);
    assert.equal(result.amount, 21);
    assert.equal(result.presentation.actionCount, 3);
    assert.equal(actions.ingestInteraction('like', like('like-2', 201), context), null);
    const follow = { eventId: 'follow-1', username: 'offline_viewer' };
    assert.equal(actions.ingestInteraction('follow', follow, context).amount, 17);
    assert.equal(actions.ingestInteraction('follow', { ...follow, eventId: 'follow-2' }, context), null);
  });
}

test('partial prison release persists its selected seconds and original ID through restart and retry', () => {
  const actions = createActions();
  actions.configure([rule('prison', 1), rule('prison_release', 7, '2')]);
  let saved, full = true, failCleanup = false;
  const sent = [];
  const open = () => createOutgoing('offline-pending.json', {
    io: { existsSync: () => saved !== undefined, statSync: () => ({ size: Buffer.byteLength(saved) }), readFileSync: () => saved },
    write(_, value) {
      if (failCleanup && value.pending.length === 0) throw new Error('offline cleanup failure');
      saved = JSON.stringify(value);
    },
    send(item) { if (full) return false; sent.push(item); }
  });
  const first = open();
  assert.equal(first.accept(() => actions.ingest(gift('prison-100', 100), context)), true);
  assert.equal(first.accept(() => actions.ingest(gift('release-2', 2, { giftId: '2' }), context)), true);
  assert.equal(first.accept(() => actions.ingest(gift('release-2', 2, { giftId: '2' }), context)), false);
  const pending = JSON.parse(saved).pending;
  assert.deepEqual(pending.map(({ action, amount }) => ({ action, amount })), [
    { action: 'prison', amount: 100 }, { action: 'prison_release', amount: 14 }
  ]);
  first.flush();
  assert.deepEqual(sent, []);
  const reopened = open();
  reopened.load();
  assert.equal(reopened.count, 2);
  full = false; failCleanup = true;
  assert.throws(() => reopened.flush(), /kaydedilemedi/);
  assert.deepEqual(sent, pending);
  assert.deepEqual(JSON.parse(saved).pending, [pending[1]]);
  failCleanup = false;
  open().flush();
  assert.deepEqual(sent, [pending[0], pending[1], pending[1]], 'Retry preserves the release ID and 14-second amount.');
  assert.deepEqual(JSON.parse(saved).pending, []);
});

test('existing saved action order and quantities survive normalization beside prison rules', () => {
  const old = ['plant', 'collect', 'upgrade_tool', 'downgrade_tool', 'helper_timed', 'creature',
    'plant_creature', 'big_helper_timed', 'giant_helper_timed'].map((action, i) => rule(action, 1, String(i + 1)));
  const settings = { schema: 1, rules: [...old, rule('prison', 1, '10'), rule('prison_release', 17, '11')],
    interactions: { like: { enabled: true, threshold: 100, action: 'prison', amount: 1 },
      follow: { enabled: true, action: 'prison_release', amount: 17 } } };
  assert.deepEqual(normalizeSettings(JSON.parse(JSON.stringify(settings))), settings);
  const migrated = normalizeSettings({ ...settings, rules: [rule('helper', 2), rule('prison', 1, '2')] });
  assert.deepEqual(migrated.rules, [rule('helper_timed', 30), rule('prison', 1, '2')]);
});
