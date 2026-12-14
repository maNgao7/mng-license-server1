import test from 'node:test';
import assert from 'node:assert/strict';
import { createProfileDuelController } from '../src/launcher-adapter.mjs';
import { createLauncherServer } from '../src/server.mjs';

const zero = { left: 0, right: 0 };
const gift = { eventId: 'expiry-gift', username: 'gift_sender', giftId: '5655', coins: 3, repeatEnd: true };
const vote = { eventId: 'expiry-vote', username: 'voter', comment: '1' };

function assertClean(state) {
  assert.equal(state.phase, 'idle');
  assert.equal(state.owner, null);
  assert.equal(state.opponent, null);
  assert.equal(state.lastResult, null);
  assert.deepEqual(state.scores, zero);
  assert.deepEqual(state.postScores, zero);
  assert.deepEqual(state.activity, []);
  assert.deepEqual(state.voting.counts, zero);
  assert.deepEqual(state.voting.points, zero);
  assert.equal(state.voting.totalVoters, 0);
  assert.equal(state.postArena.startedAt, null);
  assert.equal(state.postArena.impact, null);
  assert.equal(state.remainingMs, 10000);
}

for (const winnerSide of ['left', 'right', null]) {
  test(`result expiry keeps the full animation then clears at 3600ms (${winnerSide || 'tie'})`, t => {
    let clock = 1000, receive, subscriptions = 0;
    const c = createProfileDuelController({ channel: 'host', now: () => clock, voteConfig: { enabled: true },
      subscribe: fn => { receive = fn; subscriptions++; return () => {}; } });
    t.after(() => c.close());
    c.choosePlayers({ username: 'alice' }, { username: 'bob' });
    assert.equal(c.start(10).ok, true);
    receive('gift', gift);
    receive('chat', { ...vote, comment: winnerSide === 'right' ? '2' : '1' });
    if (!winnerSide) receive('chat', { eventId: 'tie-vote', username: 'second_voter', comment: '2' });
    clock += 10000;
    c.tick();
    const finished = c.snapshot();
    assert.equal(finished.phase, 'finished');
    assert.equal(finished.lastResult.winnerSide, winnerSide);
    const resultId = finished.postArena.roundId;
    for (const elapsed of [0, 3419, 3420, 3599]) {
      clock = finished.lastResult.endedAt + elapsed;
      c.tick();
      const held = c.snapshot();
      assert.equal(held.phase, 'finished', 'Do not recycle during the 3420ms result animation.');
      assert.deepEqual(held.lastResult, finished.lastResult);
      assert.deepEqual(held.scores, finished.scores);
      assert.deepEqual(held.voting, finished.voting);
      assert.deepEqual(held.activity, finished.activity);
    }
    clock++;
    c.tick();
    assertClean(c.snapshot());
    assert.equal(c.snapshot().postArena.roundId, resultId + 1);
    c.tick();
    assert.equal(c.snapshot().postArena.roundId, resultId + 1, 'Recycle only once.');
    assert.equal(c.choosePlayers({ username: 'carol' }, { username: 'dave' }), true);
    assert.equal(c.start(10).ok, true);
    assert.equal(receive('gift', gift).duplicate, true);
    assert.equal(receive('chat', vote).duplicate, true);
    assert.deepEqual(c.snapshot().scores, zero);
    assert.deepEqual(c.snapshot().postScores, zero);
    assert.equal(receive('gift', { ...gift, eventId: 'new-gift' }).ok, true);
    assert.equal(receive('chat', { ...vote, eventId: 'new-vote' }).ok, true);
    assert.deepEqual(c.snapshot().scores, { left: 3, right: 0 });
    assert.deepEqual(c.snapshot().postScores, { left: 1, right: 0 });
    assert.equal(subscriptions, 1);
  });
}

test('normal HTTP queue start works after automatic expiry without reset/next and retains replay receipts', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setInterval'], now: 100000 });
  let receive, subscriptions = 0;
  const host = await createLauncherServer({ channel: 'host', desktopMode: 'duel', autoSelectOwner: false,
    subscribeSharedEvents: fn => { receive = fn; subscriptions++; return () => {}; },
    getLiveStatus: () => ({ status: 'connected', username: 'host', roomId: 'expiry-room' }),
  });
  t.after(() => host.close());
  const key = new URL(host.controlUrl).searchParams.get('key');
  const request = async (route, body) => {
    const res = await fetch(`${host.baseUrl}/api/${route}${route.includes('?') ? '&' : '?'}key=${key}`,
      body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  const emit = (type, event, channel = 'host') => receive(type, event, { source: 'live', channel, roomId: 'expiry-room' });
  for (const username of ['alice', 'bob', 'carol', 'dave'])
    emit('chat', { username, eventId: 'join-' + username, comment: 'katıl' });
  const started = await request('live/start', { selection: 'queue', durationSeconds: 10 });
  assert.equal(started.status, 200);
  const remaining = started.body.snapshot.joinQueue.entries.map(row => row.profile.username).sort();
  emit('gift', gift);
  emit('chat', vote);
  t.mock.timers.tick(10000);
  assert.equal(host.getBroadcastState().phase, 'finished');
  t.mock.timers.tick(3599);
  assert.equal(host.getBroadcastState().phase, 'finished');
  t.mock.timers.tick(1);
  assertClean(host.getBroadcastState());
  assert.deepEqual(host.getBroadcastState().joinQueue.entries.map(row => row.profile.username).sort(), remaining);
  const profiles = (await request('state?view=profiles')).body;
  assert.equal(profiles.owner, null);
  assert.equal(profiles.opponent, null);
  assert.equal(profiles.lastResult, undefined);
  assert.equal(profiles.participation.count, 2);
  assert.doesNotMatch(JSON.stringify(profiles), /expiry-gift|gift_sender|5655|expiry-vote/);
  const bar = (await request('state?view=bar')).body;
  assert.deepEqual(bar.scores, zero);
  assert.deepEqual(bar.activity, []);
  const next = await request('live/start', { selection: 'queue', durationSeconds: 10 });
  assert.equal(next.status, 200);
  assert.deepEqual([next.body.snapshot.owner.username, next.body.snapshot.opponent.username].sort(), remaining);
  assert.equal(next.body.snapshot.joinQueue.entries.length, 0);
  emit('gift', gift);
  emit('chat', vote);
  emit('chat', { eventId: 'join-alice', username: 'alice', comment: 'katıl' });
  emit('gift', { ...gift, eventId: 'foreign-gift' }, 'other_host');
  assert.deepEqual(host.getBroadcastState().scores, zero);
  assert.deepEqual(host.getBroadcastState().voting.points, zero);
  assert.equal(host.getBroadcastState().joinQueue.entries.length, 0);
  emit('gift', { ...gift, eventId: 'new-gift' });
  emit('chat', { ...vote, eventId: 'new-vote' });
  assert.deepEqual(host.getBroadcastState().scores, { left: 3, right: 0 });
  assert.deepEqual(host.getBroadcastState().voting.points, { left: 1, right: 0 });
  assert.equal(host.getChannel(), 'host');
  assert.equal(subscriptions, 1);
});

test('non-voting adapter keeps the existing winner flow', t => {
  let clock = 1000, receive;
  const c = createProfileDuelController({ channel: 'host', now: () => clock,
    subscribe: fn => { receive = fn; return () => {}; } });
  t.after(() => c.close());
  c.chooseOpponent({ username: 'bob' });
  c.start(10);
  receive('gift', gift);
  clock += 10000;
  c.tick();
  clock += 3600;
  c.tick();
  assert.equal(c.snapshot().phase, 'finished');
  assert.equal(c.snapshot().owner.username, 'host');
  assert.equal(c.snapshot().lastResult.winner.username, 'host');
});
