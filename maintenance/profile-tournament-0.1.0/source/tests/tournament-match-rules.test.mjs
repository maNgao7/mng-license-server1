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
  const advance = ms => { time += ms; game.tick(); };
  const gift = (id, count = 1, event = {}) => send('gift', { eventId: 'gift-' + ++sequence, giftId: String(id), repeatCount: count, ...event });
  const vote = side => send('chat', { eventId: 'chat-' + ++sequence, username: 'voter_' + sequence, comment: side === 'left' ? '1' : '2' });
  const fill = (count = 4) => { for (let i=0; i<count; i++) assert.equal(game.addManual({username:'player_'+i}).ok,true); };
  const start = (count = 4) => { fill(count); game.start(); advance(3000); };
  return { game, state, send, gift, vote, advance, fill, start,
    finish: () => advance(state().currentMatch.remainingMs),
    next: () => advance(state().lastKO.until - state().time),
  };
}

const empty = { left: 0, right: 0, hp: { left: 100, right: 100 } };

test('no participants, lobby, countdown and pause never score or carry gifts into DÖVÜŞ', t => {
  const f = fixture(t);
  assert.equal(f.gift(9901).ignored, true);
  assert.equal(f.vote('left').ok, false);
  f.fill();
  f.gift(5655,100);
  f.game.start();
  f.gift(3001);
  assert.deepEqual(f.state().giftBar, empty);
  assert.deepEqual(f.state().currentMatch.hp, {left:100,right:100});
  f.advance(3000);
  assert.deepEqual(f.state().giftBar, empty);
  assert.deepEqual(f.state().currentMatch.points, {left:0,right:0});
  f.game.pause();
  assert.equal(f.gift(9901).ignored,true);
  f.game.resume();
  assert.deepEqual(f.state().giftBar,empty);
  f.gift(5655);
  assert.equal(f.state().currentMatch.hp.right,99);
  assert.equal(f.state().currentMatch.impact.source,'bar');
});

test('99-coin, 100 roses and 300 damage all leave exactly one HP with a seven-second shield', t => {
  for (const [id,count] of [[9901,1],[5655,100],[3001,1]]) {
    const f=fixture(t); f.start();
    f.gift(id,count);
    const guarded=f.state();
    assert.equal(guarded.phase,'shield');
    assert.equal(guarded.shield.side,'right');
    assert.equal(guarded.shield.remainingMs,7000);
    assert.deepEqual(guarded.currentMatch.hp,{left:100,right:1});
    assert.deepEqual(guarded.giftBar.hp,guarded.currentMatch.hp);
    f.advance(6999);
    assert.equal(f.gift(3001).kind,'blocked');
    assert.equal(f.state().shield.remainingMs,1);
    assert.equal(f.state().currentMatch.hp.right,1);
    f.advance(1);
    assert.equal(f.state().phase,'ko');
    assert.equal(f.state().currentMatch.hp.right,1);
    assert.equal(f.state().lastKO.winner.username,guarded.currentMatch.left.username);
    assert.equal(f.state().giftBar.left,0);
    assert.equal(f.state().giftBar.right,0);
  }
});

test('shielded support heals its own side, strikes the opponent and preserves the shield animation state', t => {
  const f=fixture(t); f.start();
  f.gift(9901);
  f.vote('right');
  assert.deepEqual(f.state().currentMatch.hp,{left:99,right:2});
  assert.equal(f.state().currentMatch.impact.heal.amount,1);
  assert.equal(f.state().shield.side,'right');
  f.advance(7000);
  assert.equal(f.state().phase,'fighting');
  assert.equal(f.state().shield,null);
  f.gift(3001);
  assert.equal(f.state().currentMatch.hp.right,1);
  assert.equal(f.state().shield.remainingMs,7000);
});

test('a 99-coin counter during a shield still leaves one HP and grants the other side its last chance', t => {
  const f=fixture(t); f.start(); f.gift(9901); f.gift(9902);
  assert.deepEqual(f.state().currentMatch.hp,{left:1,right:100});
  assert.equal(f.state().shield.side,'left');
  assert.equal(f.state().shield.remainingMs,7000);
  assert.deepEqual(f.state().giftBar.hp,f.state().currentMatch.hp);
});

test('equal HP is decided by the last actual hit in either direction, including the championship', t => {
  for (const last of ['left','right']) {
    const f=fixture(t); f.start(2);
    const ids=last==='right'?[2001,2002]:[2002,2001];
    ids.forEach(id=>f.gift(id));
    assert.deepEqual(f.state().currentMatch.hp,{left:80,right:80});
    const winner=f.state().currentMatch[last].username;
    f.finish();
    assert.equal(f.state().lastKO.label,'Son darbe');
    assert.equal(f.state().lastKO.winner.username,winner);
    assert.equal(f.state().champion.username,winner);
    f.next();
    assert.equal(f.state().phase,'champion');
  }
});

test('higher health wins at the deadline and gifts arriving on the deadline cannot damage the finished match', t => {
  const f=fixture(t,{matchSeconds:5}); f.start();
  f.gift(9901);
  assert.equal(f.state().shield.remainingMs,5000);
  f.advance(5000);
  assert.equal(f.gift(9902).ignored,true);
  assert.deepEqual(f.state().currentMatch.hp,{left:100,right:1});
  assert.equal(f.state().lastKO.winner.username,f.state().currentMatch.left.username);
});

test('each match resets score, health and shield and winners advance through the final', t => {
  const f=fixture(t); f.start();
  const winners=[];
  for(let match=0;match<3;match++) {
    assert.equal(f.state().phase,'fighting');
    assert.deepEqual(f.state().giftBar,empty);
    assert.deepEqual(f.state().currentMatch.hp,{left:100,right:100});
    assert.deepEqual(f.state().currentMatch.points,{left:0,right:0});
    assert.equal(f.state().shield,null);
    if(match===2) assert.deepEqual(new Set([f.state().currentMatch.left.username,f.state().currentMatch.right.username]),new Set(winners));
    f.gift(2001); winners.push(f.state().currentMatch.left.username); f.finish();
    assert.equal(f.gift(3001).ignored,true);
    assert.equal(f.state().giftBar.left,0);
    f.next();
    if(match<2) { assert.equal(f.state().phase,'countdown'); f.gift(9901); f.advance(3000); }
  }
  assert.equal(f.state().phase,'champion');
  assert.equal(f.state().champion.username,winners.at(-1));
  assert.equal(f.gift(3001).ignored,true);
  assert.deepEqual(f.state().giftBar.hp,{left:100,right:80});
  assert.equal(f.state().giftBar.left,0);
});

test('an inactive streak is consumed once and only fresh active units apply across match boundaries', t => {
  const f=fixture(t);
  const streak={groupId:'series',giftType:1,userId:'123',repeatEnd:false};
  f.gift(5655,50,streak);
  f.start();
  f.gift(5655,51,streak);
  assert.equal(f.state().giftBar.left,1);
  assert.equal(f.state().currentMatch.hp.right,99);
  assert.equal(f.gift(5655,51,{...streak,repeatEnd:true}).duplicate,true);
  f.finish(); f.next();
  f.gift(5655,60,streak); f.advance(3000); f.gift(5655,61,streak);
  assert.equal(f.state().giftBar.left,1);
  assert.equal(f.state().currentMatch.hp.right,99);
});

test('the real shared feed and public gift widget show one HP, the shield side and no pre-start score', async t => {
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
  assert.equal(view.phase,'shield');
  assert.equal(view.shieldSide,'right');
  assert.deepEqual(view.giftBar.hp,{left:100,right:1});
  assert.equal(view.giftBar.left,99);
  assert.equal(host.getBroadcastState().tournament.currentMatch.hp.right,1);
});
