'use strict';
// Real bridge normalization/settings/outgoing jobs, offline and in memory.
// The native queue, vertical launch, cloud and audio are owned by Main.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createActions, validateRules, validateInteractions, LIMITS } = require('../bridge/lib/actions.cjs');
const { createOutgoing } = require('../bridge/lib/outgoing.cjs');
const { normalizeSettings } = require('../desktop.cjs');

const context = { username: 'offline_owner', roomId: '123456789', meta: { source: 'live' } };
const rule = (action, amount = 1, giftId = '1') => ({ giftId, action, amount });
const gift = (eventId, repeatCount = 1, extra = {}) => ({ eventId, giftId: '1', giftType: 0,
  repeatCount, uniqueId: 'offline_viewer', nickname: 'Offline viewer', ...extra });

for (const action of ['fart_small', 'fart_big']) {
  test(`${action}: gift/like/follow counts accept 1..1000 and reject seconds-shaped limits`, () => {
    for (const amount of [1, 17, 1000]) {
      assert.deepEqual(validateRules([rule(action, amount)]).get('1'), rule(action, amount));
      for (const type of ['like', 'follow']) {
        const binding = { enabled: true, action, amount, ...(type === 'like' ? { threshold: 100 } : {}) };
        assert.deepEqual(validateInteractions({ [type]: binding })[type], binding);
      }
    }
    for (const amount of [undefined, null, 0, -1, 1.5, '1', 1001, 3600, Infinity]) {
      assert.throws(() => validateRules([{ giftId: '1', action, amount }]), /integer from 1 to 1000/);
      for (const type of ['like', 'follow']) assert.throws(() => validateInteractions({
        [type]: { enabled: true, action, amount, ...(type === 'like' ? { threshold: 100 } : {}) }
      }), /integer from 1 to 1000/);
    }
  });

  test(`${action}: a 100-gift burst delivers count 100 once with a stable retry ID`, () => {
    const actions = createActions();
    actions.configure([rule(action)]);
    const result = actions.ingest(gift('burst-100', 100), context);
    assert.equal(result.action, action);
    assert.equal(result.amount, 100);
    assert.equal(result.presentation.actionCount, 100);
    assert.equal(result.presentation.giftCount, 100);
    assert.equal(actions.ingest(gift('burst-100', 100), context), null);
    const reopened = createActions();
    reopened.configure([rule(action)]);
    assert.equal(reopened.ingest(gift('burst-100', 100), context).id, result.id);
  });

  test(`${action}: cumulative streak 100 applies only new increments, not duplicate finals`, () => {
    const actions = createActions();
    actions.configure([rule(action)]);
    const combo = (count, final = false) => gift(`combo-${count}-${final}`, count,
      { giftType: 1, groupId: 'series-100', repeatEnd: final });
    const emitted = [combo(1), combo(40), combo(40), combo(12), combo(100), combo(100, true), combo(75)]
      .map(packet => actions.ingest(packet, context)).filter(Boolean);
    assert.deepEqual(emitted.map(item => item.amount), [1, 39, 60]);
    assert.equal(emitted.reduce((sum, item) => sum + item.amount, 0), 100);
    assert.equal(new Set(emitted.map(item => item.id)).size, 3);
    assert.equal(actions.receiptCount, 1);
  });

  test(`${action}: shared-owner deltas multiply configured count without cumulative double counting`, () => {
    const actions = createActions();
    actions.configure([rule(action, 3)]);
    const deltaContext = { ...context, isDelta: true };
    const packet = gift('delta-1', 2, { giftType: 1, groupId: 'shared-series', repeatEnd: false });
    assert.equal(actions.ingest(packet, deltaContext).amount, 6);
    assert.equal(actions.ingest(packet, deltaContext), null);
    assert.equal(actions.ingest({ ...packet, eventId: 'delta-2', repeatCount: 3 }, deltaContext).amount, 9);
  });

  test(`${action}: likes and follows use configured counts, thresholds and existing receipts`, () => {
    const actions = createActions();
    actions.configure([], { like: { enabled: true, threshold: 100, action, amount: 7 },
      follow: { enabled: true, action, amount: 17 } });
    const like = (eventId, likeCount) => ({ eventId, username: 'offline_viewer', likeCount });
    assert.equal(actions.ingestInteraction('like', like('like-1', 99), context), null);
    const result = actions.ingestInteraction('like', like('like-2', 201), context);
    assert.equal(result.action, action);
    assert.equal(result.amount, 21);
    assert.equal(result.presentation.actionCount, 3);
    assert.equal(result.presentation.triggerCount, 300);
    assert.equal(actions.ingestInteraction('like', like('like-2', 201), context), null);
    const follow = { eventId: 'follow-1', username: 'offline_viewer' };
    const followed = actions.ingestInteraction('follow', follow, context);
    assert.equal(followed.action, action);
    assert.equal(followed.amount, 17);
    assert.equal(actions.ingestInteraction('follow', { ...follow, eventId: 'follow-2' }, context), null);
    assert.equal(actions.ingestInteraction('follow', { ...follow, eventId: 'follow-3', username: 'another_viewer' }, context).amount, 17);
  });

  test(`${action}: history/test packets never consume real IDs; unassigned gifts stay consumed`, () => {
    const actions = createActions();
    actions.configure([rule(action)]);
    for (const flag of ['historical', 'replay', 'isTest', 'synthetic'])
      assert.equal(actions.ingest(gift('real', 100, { [flag]: true }), context), null);
    assert.equal(actions.receiptCount, 0);
    assert.equal(actions.ingest(gift('real', 100), context).amount, 100);
    actions.configure([]);
    assert.equal(actions.ingest(gift('unassigned'), context), null);
    actions.configure([rule(action)]);
    assert.equal(actions.ingest(gift('unassigned'), context), null);
  });

  test(`${action}: multiplied counts retain the existing native command bound and fail before receipt`, () => {
    const actions = createActions();
    actions.configure([rule(action, 1000)]);
    assert.equal(actions.ingest(gift('limit', 1000), context).amount, LIMITS.actionAmount);
    assert.throws(() => actions.ingest(gift('overflow', 1001), context), /Action amount exceeds bridge capacity/);
    assert.equal(actions.receiptCount, 1);
    actions.configure([rule(action)]);
    assert.equal(actions.ingest(gift('overflow', 1001), context).amount, 1001);
  });

  test(`${action}: persisted outgoing jobs retain total count and ID above the per-gift rule bound`, () => {
    const actions = createActions();
    actions.configure([rule(action, 1000)]);
    let saved;
    const delivered = [];
    const open = () => createOutgoing('offline-fart-pending.json', {
      io: { existsSync: () => saved !== undefined, statSync: () => ({ size: Buffer.byteLength(saved) }), readFileSync: () => saved },
      write(_, value) { saved = JSON.stringify(value); },
      send(item) { delivered.push(item); }
    });
    const pending = open();
    assert.equal(pending.accept(() => actions.ingest(gift('persisted', 2), context)), true);
    assert.equal(pending.accept(() => actions.ingest(gift('persisted', 2), context)), false);
    const expected = JSON.parse(saved).pending[0];
    assert.equal(expected.amount, 2000);
    const reopened = open();
    reopened.load();
    assert.equal(reopened.count, 1);
    reopened.flush();
    assert.deepEqual(delivered, [expected]);
    assert.deepEqual(JSON.parse(saved).pending, []);
  });
}

test('existing saved actions and indices survive normalization next to both fart actions', () => {
  const old = ['plant', 'collect', 'upgrade_tool', 'downgrade_tool', 'helper_timed', 'creature',
    'plant_creature', 'big_helper_timed', 'giant_helper_timed', 'prison', 'prison_release']
    .map((action, index) => rule(action, 1, String(index + 1)));
  const saved = { schema: 1, rules: [...old, rule('fart_small', 1, '12'), rule('fart_big', 1000, '13')],
    interactions: { like: { enabled: true, threshold: 100, action: 'fart_small', amount: 1 },
      follow: { enabled: true, action: 'fart_big', amount: 1000 } } };
  assert.deepEqual(normalizeSettings(JSON.parse(JSON.stringify(saved))), {...saved, viewerJoin:{enabled:true,seconds:60}});
});
