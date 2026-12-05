'use strict';
// Deterministic owner polls: no sockets, SDK, app, game, writes or wallclock waits.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const { createActions } = require('../bridge/lib/actions.cjs');

const room = '7560000000000000001', otherRoom = '7560000000000000002';
const channel = 'offline_owner';
const file = path.resolve(__dirname, '../bridge/lib/live.cjs');
const source = fs.readFileSync(file, 'utf8');
const batch = (sessionId, roomId, events = [], status = 'connected') => ({
  schemaVersion: 1, sessionId, status: { status, username: channel, roomId }, events
});
const row = (seq, type, eventId, extra = {}) => ({ seq, value: {
  type, eventId, username: 'viewer', giftId: '5269', repeatCount: 1, likeCount: 100, ...extra
} });
const trio = (start, prefix) => ['gift', 'like', 'follow'].map((type, index) =>
  row(start + index, type, prefix + '-' + type));

async function owner(t, initial) {
  const timers = new Set(), requests = [], received = [], applied = [], statuses = [];
  let response = initial, actions;
  const configure = () => {
    const next = createActions();
    next.configure([{ giftId: '5269', action: 'plant', amount: 10 }], {
      like: { enabled: true, threshold: 100, action: 'collect', amount: 3 },
      follow: { enabled: true, action: 'plant', amount: 4 }
    });
    return next;
  };
  actions = configure();
  const module = { exports: {} };
  vm.runInNewContext(source, {
    module, exports: module.exports, require: createRequire(file),
    setTimeout(fn) { const timer = { fn }; timers.add(timer); return timer; },
    clearTimeout(timer) { timers.delete(timer); }, clearInterval() {},
    Date: { now: () => 1800000000000 }
  }, { filename: file });
  const accept = type => (payload, context) => {
    received.push(payload.eventId);
    const action = type === 'gift' ? actions.ingest(payload, context)
      : actions.ingestInteraction(type, payload, context);
    if (action) applied.push({ eventId: payload.eventId, amount: action.amount });
  };
  const live = module.exports.createLive({
    env: { MNG_LIVE_OWNER_URL: 'http://127.0.0.1:1', MNG_LIVE_OWNER_TOKEN: 'fixture' },
    ownerGuard() { assert.fail('Must use the supplied owner.'); },
    createConnection() { assert.fail('Must never open an independent connection.'); },
    async request(_url, route) {
      requests.push(route);
      if (route === '/connect') return {};
      assert.ok(response, 'Every owner poll must have a supplied response.');
      const next = response; response = undefined;
      if (next instanceof Error) throw next;
      return next;
    },
    onStatus(value) { statuses.push(value.status); },
    onGift: accept('gift'), onLike: accept('like'), onFollow: accept('follow')
  });
  t.after(() => { live.close(); assert.equal(timers.size, 0); });
  await live.start(channel);
  assert.equal(timers.size, 1, 'Initial poll must finish and schedule exactly one successor.');
  return {
    received, applied, requests, statuses,
    hydrate() { const saved = actions.snapshot(); actions = configure(); actions.restore(saved); },
    async step(next) {
      assert.equal(timers.size, 1);
      const timer = timers.values().next().value;
      timers.delete(timer); response = next;
      await timer.fn();
      assert.equal(timers.size, 1, 'Each completed poll schedules one successor.');
    }
  };
}

test('initial pages are skipped; same-room journal restart preserves B and hydrated receipts suppress replay', async t => {
  const backlog = Array.from({ length: 250 }, (_, i) => row(i + 1, 'gift', 'backlog-' + i));
  const h = await owner(t, batch('first', room, backlog));
  await h.step(batch('first', room, trio(251, 'last-backlog')));
  assert.deepEqual(h.received, [], 'All initial backlog pages must stay outside action normalization.');
  await h.step(batch('first', room, [
    row(254, 'gift', 'A'), row(255, 'like', 'like-A', { likeCount: 70 }), row(256, 'follow', 'follow-A')
  ]));
  h.hydrate();
  await h.step(batch('second', room, [
    row(1, 'gift', 'A'), row(2, 'gift', 'B'), row(3, 'like', 'like-A', { likeCount: 70 }),
    row(4, 'like', 'like-B', { likeCount: 30 }), row(5, 'follow', 'follow-A'),
    row(6, 'follow', 'follow-B', { username: 'other_viewer' }),
    row(7, 'gift', 'stale-history', { historical: true })
  ]));
  await h.step(batch('second', room, [
    row(2, 'gift', 'stale-sequence'), row(8, 'gift', 'B'), row(9, 'like', 'like-B', { likeCount: 30 }),
    row(10, 'gift', 'C')
  ]));
  assert.deepEqual(h.applied, [
    { eventId: 'A', amount: 10 }, { eventId: 'follow-A', amount: 4 },
    { eventId: 'B', amount: 10 }, { eventId: 'like-B', amount: 3 },
    { eventId: 'follow-B', amount: 4 }, { eventId: 'C', amount: 10 }
  ]);
  assert.equal(h.received.filter(id => id === 'B').length, 2, 'Actions, not sequence IDs, deduplicate replayed B.');
  assert.equal(h.received.includes('stale-sequence'), false);
});

for (const restart of [false, true]) {
  test(`changed real room skips gift/like/follow baseline ${restart ? 'with' : 'without'} journal restart`, async t => {
    const h = await owner(t, batch('first', room));
    await h.step(batch('first', room, trio(1, 'A')));
    const journal = restart ? 'second' : 'first', start = restart ? 1 : 4;
    await h.step(batch(journal, otherRoom, trio(start, 'new-room-backlog')));
    assert.deepEqual(h.received, trio(1, 'A').map(entry => entry.value.eventId));
    await h.step(batch(journal, otherRoom, trio(start + 3, 'B')));
    assert.deepEqual(h.applied.map(action => action.eventId), ['A-gift', 'A-like', 'A-follow', 'B-gift', 'B-like', 'B-follow']);
  });
}

for (const changedRoom of [false, true]) {
  test(`${changedRoom ? 'changed-room' : 'initial'} baseline IDs stay skipped when a replacement journal replays them`, async t => {
    const original = trio(1, 'baseline');
    const h = await owner(t, batch('first', room, original));
    let currentRoom = room, journal = 'first';
    if (changedRoom) {
      currentRoom = otherRoom; journal = 'second';
      await h.step(batch(journal, currentRoom, trio(1, 'changed-baseline')));
    }
    const prefix = changedRoom ? 'changed-baseline' : 'baseline';
    h.hydrate();
    await h.step(new Error('owner-http-409'));
    await h.step(batch('replacement', currentRoom, [
      ...trio(1, 'baseline'), ...(changedRoom ? trio(4, prefix) : []), ...trio(7, 'B')
    ]));
    assert.deepEqual(h.received, ['B-gift', 'B-like', 'B-follow'], 'Neither original nor changed-room backlog may reach actions.');
    assert.deepEqual(h.applied, [
      { eventId: 'B-gift', amount: 10 }, { eventId: 'B-like', amount: 3 }, { eventId: 'B-follow', amount: 4 }
    ]);
  });
}

for (const error of ['owner-http-409', 'owner-http-503']) {
  test(`${error} preserves same-room eligibility for the first replacement-journal events`, async t => {
    const h = await owner(t, batch('first', room));
    await h.step(batch('first', room, trio(1, 'A')));
    h.hydrate();
    await h.step(new Error(error));
    assert.equal(h.statuses.at(-1), 'error');
    await h.step(batch('second', undefined, [], 'connecting'));
    await h.step(batch('second', room, [
      row(1, 'gift', 'A-gift'), row(2, 'gift', 'B'), row(3, 'like', 'B-like'),
      row(4, 'follow', 'B-follow', { username: 'other_viewer' })
    ]));
    assert.deepEqual(h.applied.map(action => action.eventId), ['A-gift', 'A-like', 'A-follow', 'B', 'B-like', 'B-follow']);
    const afterError = h.requests[4];
    assert.equal(afterError, error === 'owner-http-409' ? '/state?after=0' : '/state?after=3&sessionId=first');
  });
}

test('an unverified room cannot vouch for freshness or a later return to the prior real room', async t => {
  const h = await owner(t, batch('first', room));
  await h.step(batch('first', room, trio(1, 'A')));
  await h.step(new Error('owner-http-409'));
  // Packet-supplied room IDs cannot replace independent owner verification.
  await h.step(batch('second', undefined, trio(1, 'no-room-backlog').map(entry => ({
    ...entry, value: { ...entry.value, roomId: room }
  }))));
  await h.step(batch('third', room, trio(1, 'returned-room-backlog')));
  assert.deepEqual(h.received, trio(1, 'A').map(entry => entry.value.eventId));
  await h.step(batch('third', room, trio(4, 'B').map(entry => entry.value.type === 'follow'
    ? { ...entry, value: { ...entry.value, username: 'other_viewer' } } : entry)));
  assert.deepEqual(h.applied.map(action => action.eventId), ['A-gift', 'A-like', 'A-follow', 'B-gift', 'B-like', 'B-follow']);
});

test('baseline ID capacity fails closed instead of evicting old IDs or accepting replacement-journal events', async t => {
  const page = start => Array.from({ length: 250 }, (_, i) => row(start + i, 'gift', 'backlog-' + (start + i)));
  const h = await owner(t, batch('first', room, page(1)));
  for (let start = 251; start <= 50000; start += 250) await h.step(batch('first', room, page(start)));
  await h.step(batch('first', room, [row(50001, 'gift', 'overflow')]));
  assert.equal(h.statuses.at(-1), 'error');
  const reads = h.requests.length;
  await h.step(batch('replacement', room, [row(1, 'gift', 'backlog-1'), row(2, 'gift', 'B')]));
  assert.equal(h.requests.length, reads, 'A full guard must remain closed until the bridge is replaced.');
  assert.deepEqual(h.received, []);
  assert.deepEqual(h.applied, []);
});
