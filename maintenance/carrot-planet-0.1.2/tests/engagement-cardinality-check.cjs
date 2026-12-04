'use strict';

// Offline production-module regressions. No LIVE, native processes or disk writes.
const test = require('node:test');
const assert = require('node:assert/strict');
const { createActions } = require('../bridge/lib/actions.cjs');
const { createOutgoing } = require('../bridge/lib/outgoing.cjs');

const context = { username: 'owner', roomId: '7560000000000000001', meta: { source: 'live' } };
const gift = (msgId, extra = {}) => ({ username: 'viewer', giftId: '5269', giftType: 0,
  repeatCount: 1, common: { msgId }, eventId: 'wrapper-' + msgId, ...extra });

function configured(action = 'plant', amount = 1, options = {}) {
  const actions = createActions(options);
  actions.configure([{ giftId: '5269', action, amount }], {
    like: { enabled: true, threshold: 100, action: 'collect', amount: 7 },
    follow: { enabled: true, action: 'plant', amount: 11 }
  });
  return actions;
}

function expectAction(value, action, amount, count) {
  assert.ok(value, 'expected an action');
  assert.equal(value.action, action);
  assert.equal(value.amount, amount);
  assert.equal(value.presentation.actionCount, count);
}

function ingest(actions, type, payload) {
  return type === 'gift' ? actions.ingest(payload, context) : actions.ingestInteraction(type, payload, context);
}

function aliasPackets(type) {
  const original = type === 'gift' ? gift('original-message', { eventId: 'wrapper-a' })
    : { username: 'viewer', likeCount: 100, common: { msgId: 'original-message' }, eventId: 'wrapper-a' };
  const mirror = { ...original, eventId: 'wrapper-b' };
  const { common, ...wrapperOnly } = mirror;
  return { original, mirror, wrapperOnly };
}

function outgoingFixture(options = {}) {
  let disk, failWrite = false, writes = 0;
  const io = {
    existsSync: () => disk !== undefined,
    statSync: () => ({ size: Buffer.byteLength(disk) }),
    readFileSync: () => disk
  };
  return {
    get disk() { return disk; },
    get writes() { return writes; },
    set failWrite(value) { failWrite = value; },
    open() {
      const actions = configured();
      const queue = createOutgoing('memory-only-cardinality-fixture', {
        ...options, io,
        write(file, value) {
          if (failWrite) throw new Error('fixture disk unavailable');
          disk = JSON.stringify(value); writes++;
        },
        send: () => false,
        snapshotState: () => actions.snapshot(),
        restoreState: value => actions.restore(value),
        stateVersion: () => actions.revision
      });
      queue.load();
      return { actions, queue };
    }
  };
}

test('non-combo: two original message IDs remain two gifts; mirrored wrappers add zero', () => {
  for (const action of ['plant', 'collect', 'plant_creature']) {
    for (const count of [1, 2, 5, 31]) {
      const actions = configured(action);
      const ids = [];
      for (const msg of ['original-a', 'original-b']) {
        const payload = gift(msg, { repeatCount: count, groupId: 'shared-transport-group' });
        const result = actions.ingest(payload, context);
        expectAction(result, action, count, count);
        assert.equal(result.presentation.giftCount, count);
        ids.push(result.id);
        const revision = actions.revision;
        assert.equal(actions.ingest(payload, context), null);
        assert.equal(actions.revision, revision, 'an exact replay must not mutate receipts');
        assert.equal(actions.ingest({ ...payload, eventId: 'mirror-' + msg }, context), null);
      }
      assert.notEqual(ids[0], ids[1]);
    }
  }
});

test('combo 1..5 and end5 yield exactly five units; lower counts and replays add zero', () => {
  for (const action of ['plant', 'collect']) {
    const actions = configured(action, 10000);
    let total = 0;
    const ids = new Set();
    for (let count = 1; count <= 5; count++) {
      const payload = gift('combo-' + count, {
        giftType: 1, groupId: 'series-one', repeatCount: count, repeatEnd: false
      });
      const result = actions.ingest(payload, context);
      expectAction(result, action, 10000, 1);
      total += result.amount; ids.add(result.id);
      assert.equal(actions.ingest({ ...payload, eventId: 'mirror-' + count }, context), null);
    }
    for (const [msg, count, end] of [['final-a', 5, true], ['final-b', 5, true], ['late', 3, false]]) {
      assert.equal(actions.ingest(gift(msg, {
        giftType: 1, groupId: 'series-one', repeatCount: count, repeatEnd: end
      }), context), null);
    }
    assert.equal(total, 50000);
    assert.equal(ids.size, 5);
    expectAction(actions.ingest(gift('new-series', {
      giftType: 1, groupId: 'series-two'
    }), context), action, 10000, 1);
  }
});

test('shared-owner delta IDs count independently despite a shared source message and combo', () => {
  const actions = configured('collect');
  const shared = { ...context, roomId: 'shared-owner:owner', profileRoomId: context.roomId, isDelta: true };
  const ids = new Set();
  for (const count of [1, 2, 5]) {
    const payload = gift('same-sdk-message', {
      eventId: 'owner-delta-' + count, giftType: 1, groupId: 'series', repeatCount: count
    });
    const result = actions.ingest(payload, shared);
    expectAction(result, 'collect', count, count);
    ids.add(result.id);
    const revision = actions.revision;
    assert.equal(actions.ingest({ ...payload, common: { msgId: 'new-transport-' + count } }, shared), null);
    assert.equal(actions.revision, revision, 'source message changes must not create shared delta aliases');
  }
  assert.equal(ids.size, 3);
  assert.equal(actions.receiptCount, 3, 'only authoritative shared delta IDs consume receipts');
});

test('same viewer earns on 100 likes and next 100; room totals and wrappers add no rewards', () => {
  const actions = configured();
  const ids = [];
  for (const batch of [1, 2]) {
    const packet = { username: 'viewer', likeCount: 100, totalLikeCount: String(1000000 + batch * 100),
      common: { msgId: 'like-' + batch }, eventId: 'like-wrapper-' + batch };
    const result = actions.ingestInteraction('like', packet, context);
    expectAction(result, 'collect', 7, 1);
    assert.equal(result.presentation.triggerCount, 100);
    ids.push(result.id);
    for (const duplicate of [packet, { ...packet, eventId: 'another-wrapper-' + batch },
      { username: 'viewer', likeCount: 100, eventId: 'like-' + batch },
      { username: 'viewer', likeCount: 100, eventId: 'like-wrapper-' + batch }]) {
      assert.equal(actions.ingestInteraction('like', duplicate, context), null);
    }
  }
  assert.notEqual(ids[0], ids[1]);
  expectAction(actions.ingestInteraction('like', {
    username: 'viewer', likeCount: 200, eventId: 'next-200'
  }, context), 'collect', 14, 2);
});

test('follow replays and new messages from the same viewer earn zero; a different viewer earns', () => {
  const actions = configured();
  const packet = { username: 'viewer', common: { msgId: 'follow-original' }, eventId: 'follow-wrapper' };
  expectAction(actions.ingestInteraction('follow', packet, context), 'plant', 11, 1);
  for (const duplicate of [packet, { ...packet, eventId: 'follow-mirror' },
    { username: 'viewer', eventId: 'follow-another-message' },
    { user: { id: '123456789123456789', uniqueId: 'viewer' }, eventId: 'follow-richer' },
    { user: { id: '123456789123456789', uniqueId: 'renamed_viewer' }, eventId: 'follow-renamed' }]) {
    assert.equal(actions.ingestInteraction('follow', duplicate, context), null);
  }
  expectAction(actions.ingestInteraction('follow', {
    user: { id: '223456789123456789', uniqueId: 'different_viewer' }, eventId: 'follow-different'
  }, context), 'plant', 11, 1);
});

for (const type of ['gift', 'like']) {
  test(`${type}: M/A -> M/B -> B earns once and records the alias-only revision`, () => {
    const actions = configured();
    const { original, mirror, wrapperOnly } = aliasPackets(type);
    assert.equal(ingest(actions, type, original)?.amount, type === 'gift' ? 1 : 7);
    const revision = actions.revision, receipts = actions.receiptCount;
    assert.equal(ingest(actions, type, mirror), null);
    assert.equal(actions.revision, revision + 1);
    assert.equal(actions.receiptCount, receipts + 1);
    assert.equal(ingest(actions, type, wrapperOnly), null);
    assert.equal(actions.revision, revision + 1, 'a known alias alone must not mutate state');
  });

  test(`${type}: snapshot/restore preserves aliases learned without an action`, () => {
    const actions = configured();
    const { original, mirror, wrapperOnly } = aliasPackets(type);
    assert.ok(ingest(actions, type, original));
    assert.equal(ingest(actions, type, mirror), null);
    const saved = JSON.parse(JSON.stringify(actions.snapshot()));
    const restored = configured();
    restored.restore(saved);
    for (const duplicate of [wrapperOnly, original, mirror]) assert.equal(ingest(restored, type, duplicate), null);
    assert.deepEqual(restored.snapshot(), saved);
    assert.equal(ingest(restored, type, { ...wrapperOnly, eventId: 'genuine-new-event' })?.amount,
      type === 'gift' ? 1 : 7);
  });

  test(`${type}: outgoing persists alias-only updates and retains unsaved status on write failure`, () => {
    const fixture = outgoingFixture();
    let session = fixture.open();
    const { original, mirror, wrapperOnly } = aliasPackets(type);
    const accept = payload => session.queue.accept(() => ingest(session.actions, type, payload));
    assert.equal(accept(original), true);
    const pending = JSON.parse(fixture.disk).pending;
    assert.equal(accept(mirror), false);
    assert.equal(fixture.writes, 2, 'an ignored action with new aliases still needs a commit');
    assert.deepEqual(JSON.parse(fixture.disk).pending, pending);
    assert.deepEqual(JSON.parse(fixture.disk).normalization, session.actions.snapshot());
    assert.equal(session.queue.unsaved, false);

    session = fixture.open();
    assert.equal(session.queue.count, 1);
    assert.equal(accept(wrapperOnly), false);
    assert.equal(fixture.writes, 2, 'a restored known alias needs no additional commit');

    const committed = fixture.disk;
    fixture.failWrite = true;
    assert.throws(() => accept({ ...mirror, eventId: 'wrapper-c' }), /kaydedilemedi/);
    assert.equal(session.queue.unsaved, true);
    assert.equal(session.queue.count, 1);
    assert.equal(fixture.disk, committed, 'a failed write must preserve the previous commit');
    fixture.failWrite = false;
    session.queue.save();
    assert.equal(session.queue.unsaved, false);
    assert.deepEqual(JSON.parse(fixture.disk).pending, pending);
    assert.deepEqual(JSON.parse(fixture.disk).normalization, session.actions.snapshot());
    session = fixture.open();
    assert.equal(accept({ ...wrapperOnly, eventId: 'wrapper-c' }), false);
    assert.equal(session.queue.count, 1);
    assert.equal(fixture.writes, 3);
  });

  test(`${type}: receipt capacity rejects alias overflow atomically without evicting known events`, () => {
    for (const capacity of [2, 3, 4]) {
      const actions = configured('plant', 1, { maxReceipts: capacity });
      const { original, mirror, wrapperOnly } = aliasPackets(type);
      assert.ok(ingest(actions, type, original));
      const saved = actions.snapshot(), revision = actions.revision;
      const twoNewAliases = { ...mirror, msgId: 'transport-extra' };
      if (capacity < 4) {
        assert.throws(() => ingest(actions, type, twoNewAliases), /receipt capacity/i);
        assert.deepEqual(actions.snapshot(), saved, 'overflow must not partially add aliases or change progress');
        assert.equal(actions.revision, revision);
      } else {
        assert.equal(ingest(actions, type, twoNewAliases), null);
        assert.equal(actions.receiptCount, capacity);
        assert.equal(ingest(actions, type, wrapperOnly), null);
        assert.equal(ingest(actions, type, { ...wrapperOnly, eventId: 'transport-extra' }), null);
      }
      assert.equal(ingest(actions, type, original), null, 'known events remain consumed at capacity');
      const beforeFresh = actions.snapshot(), beforeRevision = actions.revision;
      assert.throws(() => ingest(actions, type, { ...original,
        common: { msgId: 'fresh-source' }, eventId: 'fresh-wrapper'
      }), /receipt capacity/i);
      assert.deepEqual(actions.snapshot(), beforeFresh);
      assert.equal(actions.revision, beforeRevision);
    }
  });
}
