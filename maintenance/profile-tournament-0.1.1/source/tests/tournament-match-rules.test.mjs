import test from 'node:test';
import assert from 'node:assert/strict';
import { createTournamentController } from '../src/tournament.mjs';
import { createLauncherServer } from '../src/server.mjs';

function fixture(t, options = {}) {
  let time = 10_000, listener, sequence = 0;
  const prices = { 5655: 1, 5269: 1, 9901: 99, 9902: 99, 2001: 20, 2002: 20, 3001: 300 };
  const game = createTournamentController({
    channel: 'host', capacity: 4, autoStart: false, matchSeconds: 30,
    now: () => time,
    subscribe(fn) { listener = fn; return () => {}; },
    getGiftCoins: id => prices[id] || 0,
    getGiftConfig: () => ({ roseGiftIds: ['5655','9901','2001','3001'], tiktokGiftIds: ['5269','9902','2002'] }),
    ...options,
  });
  t.after(() => game.close());
  const state = game.snapshot;
  const send = (type, event) => listener(type, event);
  const advance = (ms, tick = true) => { time += ms; if (tick) game.tick(); };
  const gift = (id, count = 1, event = {}) => send('gift', { eventId: 'gift-' + ++sequence, giftId: String(id), repeatCount: count, ...event });
  const vote = side => send('chat', { eventId: 'chat-' + ++sequence, username: 'voter_' + sequence, comment: side === 'left' ? '1' : '2' });
  const fill = (count = 4) => { for (let i=0; i<count; i++) assert.equal(game.addManual({username:'player_'+i}).ok,true); };
  const start = (count = 4) => { fill(count); game.start(); advance(3000); };
  return { game, state, send, gift, vote, advance, fill, start,
    finish: () => advance(state().currentMatch.remainingMs),
    next: () => advance(state().lastKO.until - state().time),
  };
}

const empty = { left: 0, right: 0 };

test('lobby, countdown and pause consume events without changing the match score', t => {
  const f = fixture(t);
  assert.equal(f.gift(9901).ignored, true);
  assert.equal(f.vote('left').ok, false);
  f.fill();
  f.game.start();
  assert.equal(f.gift(3001, 1, { eventId: 'early-gift' }).ignored, true);
  assert.deepEqual(f.state().giftBar, empty);
  assert.deepEqual(f.state().currentMatch.points, empty);
  f.advance(3000);
  assert.equal(f.gift(3001, 1, { eventId: 'early-gift' }).duplicate, true);

  f.game.pause();
  const paused = f.state();
  assert.equal(f.gift(9901, 1, { eventId: 'paused-gift' }).ignored, true);
  assert.equal(f.vote('left').ok, false);
  f.advance(30_000);
  assert.deepEqual(f.state(), paused);
  f.game.resume();
  assert.equal(f.gift(9901, 1, { eventId: 'paused-gift' }).duplicate, true);
  assert.equal(f.gift(5655).amount, 1);
  assert.deepEqual(f.state().currentMatch.points, { left: 1, right: 0 });
});

test('votes and anonymous gifts add to the same side, with five points per continuing combo vote', t => {
  const f = fixture(t);
  f.start();
  for (let index = 0; index < 4; index++) assert.equal(f.vote('left').amount, 1);

  const packet = {
    eventId: 'large-gift', username: 'gift_sender',
    user: { username: 'gift_sender', avatarUrl: '/sender.png' },
  };
  assert.equal(f.gift(3001, 2, packet).amount, 600);
  const afterGift = f.state();
  assert.deepEqual(afterGift.currentMatch.points, { left: 604, right: 0 });
  assert.deepEqual(afterGift.currentMatch.impact, {
    id: afterGift.revision, side: 'right', attacker: 'left', amount: 600, kind: 'strike', source: 'bar',
  });
  assert.deepEqual(afterGift.giftBar, {
    left: 600, right: 0,
    activity: { id: 1, side: 'left', giftId: '3001', amount: 600, units: 2, coins: 300, rainUnits: 2 },
  });
  assert.equal(f.gift(3001, 2, packet).duplicate, true);
  assert.deepEqual(f.state(), afterGift);

  f.advance(8000);
  assert.equal(f.state().phase, 'fighting');
  for (let index = 0; index < 2; index++) assert.equal(f.vote('left').amount, 5);
  const comboHit = f.state().currentMatch.impact;
  assert.equal(comboHit.kind, 'combo');
  assert.equal(comboHit.amount, 5);
  assert.equal(comboHit.side, 'right');
  assert.equal(comboHit.source, 'vote');
  assert.match(comboHit.voter.username, /^voter_/);
  assert.equal(f.vote('right').amount, 1);
  assert.equal(f.vote('left').amount, 1);
  assert.deepEqual(f.state().currentMatch.points, { left: 615, right: 1 });
  assert.deepEqual(f.state().giftBar, afterGift.giftBar);
  assert.equal(Object.hasOwn(f.state().currentMatch, 'hp'), false);
  assert.equal(Object.hasOwn(f.state(), 'shield'), false);
});

test('the timer chooses the points leader and the gift bar persists through KO', t => {
  const f = fixture(t, { matchSeconds: 5 });
  f.start();
  f.gift(3001);
  f.gift(2002);
  f.advance(4999);
  assert.equal(f.state().phase, 'fighting');

  // The normal event entry must enforce the deadline even before the next clock tick.
  const before = f.state();
  f.advance(1, false);
  assert.equal(f.gift(9902, 10).ignored, true);
  const result = f.state();
  assert.equal(result.phase, 'ko');
  assert.equal(result.lastKO.reason, 'timeout');
  assert.equal(result.lastKO.label, 'Puan üstünlüğü');
  assert.equal(result.lastKO.winner.username, before.currentMatch.left.username);
  assert.equal(result.currentMatch.remainingMs, 0);
  assert.deepEqual(result.currentMatch.points, { left: 300, right: 20 });
  assert.deepEqual(result.giftBar, before.giftBar);
  f.advance(2999);
  assert.deepEqual(f.state().giftBar, before.giftBar);
  f.advance(1);
  assert.equal(f.state().phase, 'countdown');
  assert.deepEqual(f.state().giftBar, empty);
  assert.deepEqual(f.state().currentMatch.points, empty);
});

test('a positive tie uses the last accepted support, and a zero tie produces no champion', t => {
  for (const last of ['left', 'right']) {
    const f = fixture(t);
    f.start(2);
    const giftId = last === 'left' ? 5269 : 5655;
    const gift = { eventId: 'first-support' };
    f.gift(giftId, 1, gift);
    f.vote(last);
    assert.equal(f.gift(giftId, 1, gift).duplicate, true);
    assert.deepEqual(f.state().currentMatch.points, { left: 1, right: 1 });
    const winner = f.state().currentMatch[last].username;
    f.finish();
    assert.equal(f.state().lastKO.winner.username, winner);
    assert.equal(f.state().champion.username, winner);
    const finalGifts = f.state().giftBar;
    f.next();
    assert.equal(f.state().phase, 'champion');
    assert.deepEqual(f.state().giftBar, finalGifts);
  }

  const idle = fixture(t);
  idle.start(2);
  idle.finish();
  assert.equal(idle.state().lastKO.reason, 'inactive-draw');
  assert.equal(idle.state().lastKO.winner, null);
  assert.equal(idle.state().eliminated.length, 2);
  idle.next();
  assert.equal(idle.state().champion, null);
});

test('only fresh active streak units count across match boundaries', t => {
  const f = fixture(t);
  const streak = { groupId: 'series', giftType: 1, userId: '123', repeatEnd: false };
  f.gift(5655, 50, streak);
  f.start();
  f.gift(5655, 51, streak);
  assert.equal(f.state().giftBar.left, 1);
  assert.equal(f.state().currentMatch.points.left, 1);
  assert.equal(f.gift(5655, 51, { ...streak, repeatEnd: true }).duplicate, true);
  f.finish();
  f.next();
  f.gift(5655, 60, streak);
  f.advance(3000);
  f.gift(5655, 61, streak);
  assert.equal(f.state().giftBar.left, 1);
  assert.equal(f.state().currentMatch.points.left, 1);
});

test('the real shared feed routes mapped gift points and gift-only totals after the countdown', async t => {
  let time=10000, receive;
  const host=await createLauncherServer({port:0,channel:'host',autoSelectOwner:false,desktopMode:'tournament',standaloneDesktop:true,
    tournamentNow:()=>time,
    subscribeSharedEvents(fn){receive=fn;return ()=>{};},
    giftConfig:{tournamentSettings:{giftConfig:{roseGiftIds:['5655','9901'],tiktokGiftIds:['5269']}}},
    getGiftCatalog:()=>[{id:'5655',coins:1},{id:'5269',coins:1},{id:'9901',coins:99}],
    saveAlltimeChampions(){},
  });
  t.after(()=>host.close());
  const key=new URL(host.controlUrl).searchParams.get('key');
  const post=async (route,body={})=>{
    const response=await fetch(host.baseUrl+'/api/tournament/'+route+'?key='+key,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    assert.equal(response.status,200,await response.text());
  };
  const gift=id=>receive('gift',{eventId:id,giftId:'9901',repeatCount:1},{source:'live',channel:'host',roomId:'321'});
  gift('before-entrants');
  assert.deepEqual(host.getBroadcastState().tournament.giftBar,empty);
  for(const username of ['player_a','player_b']) await post('entrant',{username});
  await post('start');
  gift('during-countdown');
  assert.deepEqual(host.getBroadcastState().tournament.giftBar,empty);
  time+=3000;
  gift('live-99');
  const response=await fetch(host.baseUrl+'/api/state?view=tournament-gifts');
  assert.equal(response.status,200);
  const view=await response.json();
  assert.equal(view.phase,'fighting');
  assert.equal(view.giftBar.left,99);
  assert.deepEqual(host.getBroadcastState().tournament.currentMatch.points,{ left: 99, right: 0 });
});
