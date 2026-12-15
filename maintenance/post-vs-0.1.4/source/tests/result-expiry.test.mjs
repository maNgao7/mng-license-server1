import test from 'node:test';
import assert from 'node:assert/strict';
import { createProfileDuelController } from '../src/launcher-adapter.mjs';
import { createLauncherServer } from '../src/server.mjs';
import { createPostFinish } from '../web/post-finish.mjs';

const zero = { left: 0, right: 0 };
const gift = { eventId: 'expiry-gift', username: 'gift_sender', giftId: '5655', coins: 3, repeatEnd: true };
const vote = { eventId: 'expiry-vote', username: 'voter', comment: '1' };

test('manual round scores the first native combo update immediately and never awards it to a profile', t => {
  let clock = 1000, receive;
  const c = createProfileDuelController({ channel: 'host', now: () => clock, voteConfig: { enabled: true },
    subscribe: fn => { receive = fn; return () => {}; } });
  t.after(() => c.close());
  c.choosePlayer('left', { username: 'alice' });
  c.choosePlayer('right', { username: 'bob' });
  c.start(10);
  const combo = { giftId: '5655', username: 'bob', giftType: 1, groupId: '9000', repeatEnd: false };
  assert.equal(receive('gift', {...combo, eventId:'first', repeatCount:1, coins:1}).points, 1);
  assert.equal(receive('gift', {...combo, eventId:'more', repeatCount:4, coins:4}).points, 3);
  assert.equal(receive('gift', {...combo, eventId:'end', repeatCount:4, coins:4, repeatEnd:true}).duplicate, true);
  assert.deepEqual(c.snapshot().scores, {left:4, right:0});
  assert.deepEqual(c.snapshot().postScores, zero);
  assert.equal(c.snapshot().postArena.impact, null);
  receive('chat', {...vote, comment:'2'});
  clock += 10000;
  c.tick();
  assert.equal(c.snapshot().lastResult.winner.username, 'bob');
  assert.equal(c.snapshot().owner, null);
});

function assertClean(state, { owner = null, opponent = null } = {}) {
  assert.equal(state.phase, 'idle');
  assert.equal(state.owner?.username ?? null, owner);
  assert.equal(state.opponent?.username ?? null, opponent);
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
  test(`result expiry holds a winner and preserves tie cleanup (${winnerSide || 'tie'})`, t => {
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
    assert.equal(finished.owner?.username ?? null, winnerSide === 'right' ? null : 'alice');
    assert.equal(finished.opponent?.username ?? null, winnerSide === 'left' ? null : 'bob');
    const resultId = finished.postArena.roundId;
    for (const elapsed of winnerSide ? [0, 3600, 60000] : [0, 3599]) {
      clock = finished.lastResult.endedAt + elapsed;
      c.tick();
      const held = c.snapshot();
      assert.equal(held.phase, 'finished');
      assert.deepEqual(held.lastResult, finished.lastResult);
      assert.deepEqual(held.scores, finished.scores);
      assert.deepEqual(held.voting, finished.voting);
      assert.deepEqual(held.activity, finished.activity);
    }
    if (winnerSide) {
      if (winnerSide === 'left') c.reset();
      else assert.equal(c.nextRound(), true);
      assertClean(c.snapshot(), winnerSide === 'left' ? { owner: 'alice' } : { opponent: 'bob' });
    } else {
      clock++;
      c.tick();
      assertClean(c.snapshot());
    }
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

test('normal HTTP timer publishes a held vote winner and queue start replaces it without losing receipts', async t => {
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
  const { owner: loser, opponent: winner } = started.body.snapshot;
  const remaining = started.body.snapshot.joinQueue.entries.map(row => row.profile.username).sort();
  emit('gift', gift);
  emit('chat', { ...vote, comment: '2' });
  for (const view of ['profiles', 'bar', 'votes']) {
    const widget = await fetch(`${host.widgetUrl}?view=${view}`);
    assert.equal(widget.status, 200);
    await widget.text();
  }
  assert.equal((await request('state?view=profiles')).body.phase, 'running');
  t.mock.timers.tick(10000);
  const profiles = (await request('state?view=profiles')).body;
  assert.equal(profiles.phase, 'finished');
  assert.equal(profiles.remainingMs, 0);
  assert.equal(profiles.owner, null);
  assert.equal(profiles.opponent.username, winner.username);
  assert.equal(profiles.lastResult.winner.username, winner.username);
  assert.equal(profiles.lastResult.winnerSide, 'right');
  assert.equal(Object.hasOwn(profiles.lastResult, 'loser'), false);
  assert.equal(JSON.stringify(profiles).includes(loser.username), false);
  assert.equal(profiles.participation.count, 2);
  assert.doesNotMatch(JSON.stringify(profiles), /expiry-gift|gift_sender|5655|expiry-vote/);
  const bar = (await request('state?view=bar')).body;
  assert.deepEqual(bar.scores, { left: 3, right: 0 });
  assert.equal(bar.activity.length, 1);
  assert.doesNotMatch(JSON.stringify(bar), /expiry-gift|gift_sender/);
  assert.deepEqual((await request('state?view=votes')).body.voting.points, { left: 0, right: 1 });

  t.mock.timers.tick(60000);
  assert.deepEqual((await request('state?view=profiles')).body.lastResult, profiles.lastResult);
  assert.deepEqual(host.getBroadcastState().joinQueue.entries.map(row => row.profile.username).sort(), remaining);
  const next = await request('live/start', { selection: 'queue', durationSeconds: 10 });
  assert.equal(next.status, 200);
  assert.equal(next.body.snapshot.lastResult, null);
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

test('the profile renderer shows just the winner on its first finished snapshot and on a late mount', () => {
  const source = new Map();
  const portrait = { getAttribute: name => source.get(name), removeAttribute: name => source.delete(name),
    set src(url) { source.set('src', url); } };
  const title = {};
  const overlay = { querySelector: selector => selector === 'img' ? portrait : title, appendChild() {}, remove() {} };
  const claw = { setAttribute() {}, remove() {} };
  const attributes = new Map();
  let created = 0;
  const stage = { ownerDocument: { createElement: () => created++ % 2 ? claw : overlay }, append() {},
    setAttribute: (name, value) => attributes.set(name, value), removeAttribute: name => attributes.delete(name) };
  const left = { username: 'alice' };
  const right = { username: 'bob', nickname: 'Bob', avatarUrl: './bob.png' };
  const running = { phase: 'running', owner: left, opponent: right };
  const finished = { ...running, phase: 'finished', lastResult: { winner: right, winnerSide: 'right', endedAt: 1 } };
  let cards;
  const mount = () => createPostFinish(stage, state => { cards = state; });
  const active = mount();
  active.render(running);
  assert.equal(overlay.hidden, true);
  active.render(finished);
  assert.equal(overlay.hidden, false);
  assert.equal(attributes.has('data-post-hero'), true);
  assert.equal(cards.owner, null);
  assert.equal(cards.opponent, right);
  assert.equal(title.textContent, 'Bob');
  assert.equal(source.get('src'), './bob.png');
  active.destroy();

  const late = mount();
  late.render(finished);
  assert.equal(overlay.hidden, false);
  assert.equal(cards.owner, null);
  late.render({ ...running, phase: 'finished', lastResult: { winner: null } });
  assert.equal(overlay.hidden, true);
  assert.equal(attributes.has('data-post-hero'), false);
  assert.equal(cards.owner, left);
  assert.equal(cards.opponent, right);
  late.destroy();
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
