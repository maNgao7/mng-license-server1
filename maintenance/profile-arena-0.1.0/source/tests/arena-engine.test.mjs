import test from 'node:test';
import assert from 'node:assert/strict';
import {createProfileDuelController} from '../src/launcher-adapter.mjs';
import {projectSnapshot,createLauncherServer} from '../src/server.mjs';
function fixture(t){let receive,time=1000;const game=createProfileDuelController({channel:'host',now:()=>time,voteConfig:{enabled:true},subscribe(fn){receive=fn;return()=>{};}});t.after(()=>game.close());game.choosePlayers({username:'alice'},{username:'bob'});return{game,setTime:v=>time=v,gift:(eventId,side,count=1,sender='supporter')=>receive('gift',{eventId,username:sender,giftId:side==='left'?'5655':'5269',giftName:side==='left'?'Gül':'TikTok',repeatCount:count,coins:count},{roomId:'r1'}),vote:(id,side)=>receive('chat',{eventId:id,username:id,comment:side==='left'?'1':'2'},{roomId:'r1'})};}
test('combined coins and votes decide the winner; duplicate events do not add points',t=>{const f=fixture(t);assert.equal(f.gift('pre','left',100).ok,false);f.game.start(10);assert.equal(f.gift('pre','left',100).duplicate,true);f.gift('gift','left',100);f.gift('gift','left',100);f.vote('v1','right');f.vote('v2','right');f.vote('v2','right');assert.deepEqual(f.game.snapshot().totalScores,{left:100,right:2});f.setTime(11000);f.game.tick();const s=f.game.snapshot();assert.equal(s.lastResult.winner.username,'alice');assert.equal(s.arena.streaks.left,1);assert.equal(s.arena.winners[0].wins,1);assert.equal(s.owner.username,'alice');assert.equal(s.opponent,null);});
test('pause rejects scoring and equal totals produce no winner',t=>{const f=fixture(t);f.game.start(10);f.gift('l','left',4);f.gift('r','right',4);f.game.pause();f.gift('paused','left',10);f.vote('pausedvote','left');assert.deepEqual(f.game.snapshot().totalScores,{left:4,right:4});f.game.pause();f.setTime(12000);f.game.tick();assert.equal(f.game.snapshot().lastResult.winner,null);});
test('a configured gift awards its configured points per new item, while donor totals stay in coins',t=>{const f=fixture(t);f.game.configureGifts({rosePointsPerGift:5,tiktokPointsPerGift:10});f.game.start(10);f.gift('five','left',3);f.gift('ten','right',2);f.vote('one','left');assert.deepEqual(f.game.snapshot().totalScores,{left:16,right:20});assert.equal(f.game.snapshot().arena.donors.left[0].coins,3);});
test('donor data stays on the bar and admin; profiles receive anonymous impact only',t=>{const f=fixture(t);f.game.start(10);f.gift('g1','left',10,'secret_sender');f.gift('g2','left',20,'top_sender');f.gift('g3','right',3,'right_sender');const s=f.game.snapshot(),bar=projectSnapshot(s,'bar');assert.equal(bar.arena.donors.left[0].profile.username,'top_sender');assert.equal(bar.arena.donors.right[0].profile.username,'right_sender');assert.equal(s.arena.giftSenders.length,3);const p=projectSnapshot(s,'profiles');assert.doesNotMatch(JSON.stringify(p),/secret_sender|top_sender|right_sender|giftId|giftName|donors|coins/);assert.equal(p.postArena.impact,null);f.vote('anonymous-vote','right');assert.equal(projectSnapshot(f.game.snapshot(),'profiles').postArena.impact.side,'right');assert.deepEqual(Object.keys(p.arena),['streaks']);});
test('same-room reconnect keeps totals; a verified new broadcast resets donor lists and scores',async t=>{
  let receive;let live={status:'connected',username:'host',roomId:'room-a'};
  const server=await createLauncherServer({port:0,channel:'host',ownerProfile:{username:'host'},autoSelectOwner:false,subscribeSharedEvents(fn){receive=fn;return()=>{};},getLiveStatus:()=>live});t.after(()=>server.close());
  const key=new URL(server.controlUrl).searchParams.get('key'),post=async(route,body)=>{const r=await fetch(server.baseUrl+'/api/'+route+'?key='+key,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200);return r.json();};
  await post('live/player',{side:'left',username:'alice'});await post('live/player',{side:'right',username:'bob'});await post('live/start',{durationSeconds:60,matchMode:'manual'});
  const event={eventId:'real-a',username:'donor_a',giftId:'5655',giftName:'Gül',coins:7,repeatCount:7};receive('gift',event,{source:'live',channel:'host',roomId:'room-a'});
  assert.equal(server.getBroadcastState().totalScores.left,7);live={...live,status:'connecting'};await fetch(server.baseUrl+'/api/meta?key='+key);live={...live,status:'connected'};await fetch(server.baseUrl+'/api/meta?key='+key);assert.equal(server.getBroadcastState().arena.giftSenders.length,1);
  live={...live,roomId:'room-b'};await fetch(server.baseUrl+'/api/meta?key='+key);assert.equal(server.getBroadcastState().arena.giftSenders.length,0);assert.deepEqual(server.getBroadcastState().totalScores,{left:0,right:0});
  const denied=await fetch(server.baseUrl+'/api/state?view=admin');assert.equal(denied.status,403);
});

function replayFixture(t) {
  let receive, time = 1000;
  const game = createProfileDuelController({channel:'host', now:()=>time,
    giftConfig:{rosePointsPerGift:5}, subscribe(fn){receive=fn;return()=>{};}});
  t.after(()=>game.close());
  game.choosePlayers({username:'alice'}, {username:'bob'});
  game.start(10);
  return {game, setTime(value){time=value;},
    gift:event=>receive('gift', {username:'donor', giftId:'5655', giftName:'Gül', ...event}, {roomId:'r1'})};
}

for (const side of ['left', 'right']) {
  test(`${side} winner stays in place across opponents, counts each round once, and loses its streak only on defeat`, t => {
    const f = fixture(t);
    const other = side === 'left' ? 'right' : 'left';
    const slot = side === 'left' ? 'owner' : 'opponent';
    const otherSlot = side === 'left' ? 'opponent' : 'owner';
    const username = side === 'left' ? 'alice' : 'bob';
    for (let round = 1; round <= 2; round++) {
      if (round > 1) {
        assert.equal(f.game.nextRound(), true);
        assert.equal(f.game.snapshot().lastResult, null);
        assert.equal(f.game.choosePlayer(other, {username:`challenger${round}`}), true);
        assert.equal(f.game.choosePlayer(side, {username:`@${username.toUpperCase()}`, nickname:'Updated portrait'}), true);
      }
      assert.equal(f.game.start(10).ok, true);
      assert.equal(f.gift(`streak-gift-${round}`, side).ok, true);
      assert.equal(f.vote(`streak-vote-${round}`, side).ok, true);
      assert.equal(f.gift(`streak-gift-${round}`, side).duplicate, true);
      assert.equal(f.vote(`streak-vote-${round}`, side).duplicate, true);
      f.setTime(1000 + round * 10000);
      assert.equal(f.game.tick(), true);
      assert.equal(f.game.tick(), false);
      assert.equal(f.vote(`late-${round}`, other).ok, false);
      assert.equal(f.gift(`late-gift-${round}`, other).ok, false);
      const s = f.game.snapshot();
      assert.equal(s.phase, 'finished');
      assert.equal(s[slot].username, username);
      assert.equal(s[otherSlot], null);
      assert.equal(s.arena.streaks[side], round);
      assert.equal(s.arena.streaks[other], 0);
      const winner = s.arena.winners.find(row => row.profile.username === username);
      assert.equal(winner.wins, round);
      assert.equal(winner.streak, round);
      assert.equal(f.game.start(10).ok, false);
    }
    assert.equal(f.game.choosePlayer(other, {username:'defeater'}), true);
    assert.equal(f.game.start(10).ok, true);
    assert.equal(f.gift('defeat', other, 3).ok, true);
    f.setTime(31000);
    assert.equal(f.game.tick(), true);
    const s = f.game.snapshot();
    assert.equal(s[slot], null);
    assert.equal(s[otherSlot].username, 'defeater');
    assert.equal(s.arena.streaks[side], 0);
    assert.equal(s.arena.streaks[other], 1);
    assert.equal(s.arena.winners.find(row => row.profile.username === username).wins, 2);
    assert.equal(s.arena.winners.find(row => row.profile.username === username).streak, 0);
  });

  test(`${side} incumbent keeps its streak and place through a tie; manual replacement or removal clears it`, t => {
    const f = fixture(t);
    const other = side === 'left' ? 'right' : 'left';
    const slot = side === 'left' ? 'owner' : 'opponent';
    const otherSlot = side === 'left' ? 'opponent' : 'owner';
    const username = side === 'left' ? 'alice' : 'bob';
    assert.equal(f.game.start(10).ok, true);
    f.gift('incumbent', side);
    f.setTime(11000);
    f.game.tick();
    assert.equal(f.game.choosePlayer(other, {username:'challenger'}), true);
    assert.equal(f.game.start(10).ok, true);
    f.gift('tie-gift', side);
    f.vote('tie-vote', other);
    f.setTime(21000);
    assert.equal(f.game.tick(), true);
    let s = f.game.snapshot();
    assert.equal(s.lastResult.winner, null);
    assert.equal(s.lastResult.loser, null);
    assert.deepEqual(s.lastResult.scores, {left:1, right:1});
    assert.equal(s[slot].username, username);
    assert.equal(s[otherSlot].username, 'challenger');
    assert.equal(s.arena.streaks[side], 1);
    assert.equal(s.arena.winners[0].wins, 1);
    assert.equal(s.arena.winners[0].streak, 1);
    assert.equal(f.game.tick(), false);
    assert.equal(f.game.nextRound(), true);
    s = f.game.snapshot();
    assert.equal(s.phase, 'idle');
    assert.equal(s.lastResult, null);
    assert.equal(s[slot].username, username);
    assert.equal(s[otherSlot].username, 'challenger');
    assert.equal(s.arena.streaks[side], 1);
    assert.equal(f.game.start(10).ok, true);
    f.gift('after-tie-win', side);
    f.setTime(31000);
    f.game.tick();
    s = f.game.snapshot();
    assert.equal(s[slot].username, username);
    assert.equal(s[otherSlot], null);
    assert.equal(s.arena.streaks[side], 2);
    assert.equal(s.arena.winners[0].wins, 2);
    assert.equal(f.game.choosePlayer(side, {username:'replacement'}), true);
    s = f.game.snapshot();
    assert.equal(s.phase, 'idle');
    assert.equal(s.lastResult, null);
    assert.equal(s.arena.streaks[side], 0);
    assert.equal(s.arena.winners[0].streak, 0);
    assert.equal(s.arena.winners[0].wins, 2);
    assert.equal(f.game.start(10).ok, false);
    assert.equal(f.game.choosePlayer(other, {username:'next-opponent'}), true);
    assert.equal(f.game.start(10).ok, true);
    f.gift('replacement-win', side);
    f.setTime(41000);
    f.game.tick();
    assert.equal(f.game.snapshot().arena.streaks[side], 1);
    assert.equal(f.game.choosePlayer(side, null), true);
    s = f.game.snapshot();
    assert.equal(s[slot], null);
    assert.equal(s.arena.streaks[side], 0);
    assert.equal(s.arena.winners.find(row => row.profile.username === 'replacement').streak, 0);
  });
}

test('selecting a pair after a result clears round votes and resets a winner moved to another side', t => {
  const f = fixture(t);
  assert.equal(f.game.start(10).ok, true);
  assert.equal(f.vote('pair-vote', 'right').ok, true);
  f.setTime(11000);
  f.game.tick();
  assert.equal(f.game.snapshot().arena.streaks.right, 1);
  assert.equal(f.game.choosePlayers({username:'bob'}, {username:'charlie'}), true);
  const s = f.game.snapshot();
  assert.equal(s.phase, 'idle');
  assert.equal(s.lastResult, null);
  assert.equal(s.owner.username, 'bob');
  assert.equal(s.opponent.username, 'charlie');
  assert.deepEqual(s.totalScores, {left:0, right:0});
  assert.deepEqual(s.voting.points, {left:0, right:0});
  assert.equal(s.postArena.impact, null);
  assert.deepEqual(s.arena.streaks, {left:0, right:0});
  assert.equal(s.arena.winners[0].wins, 1);
  assert.equal(s.arena.winners[0].streak, 0);
  assert.equal(f.game.start(10).ok, true);
  assert.equal(f.vote('pair-vote', 'right').duplicate, true);
  assert.deepEqual(f.game.snapshot().totalScores, {left:0, right:0});
  assert.equal(f.vote('new-pair-vote', 'left').ok, true);
  f.setTime(21000);
  f.game.tick();
  assert.equal(f.game.snapshot().arena.streaks.left, 1);
  assert.equal(f.game.snapshot().arena.winners[0].wins, 2);
});

test('duplicate gift deliveries consume every new alias without changing points, coins or impact', t=>{
  const f = replayFixture(t);
  assert.equal(f.gift({eventId:'original', repeatCount:2, coins:6}).ok, true);
  const original = f.game.snapshot();
  assert.deepEqual(original.totalScores, {left:10, right:0});
  assert.equal(original.arena.donors.left[0].coins, 6);
  for (const event of [
    {eventId:'wrapper', msgId:'original'},
    {eventId:'wrapper'},
    {eventId:'next-wrapper', eventAliases:['wrapper']},
    {eventId:'next-wrapper'},
  ]) {
    assert.equal(f.gift({...event, repeatCount:2, coins:6}).duplicate, true);
    assert.deepEqual(f.game.snapshot(), original);
  }
  f.game.reset();
  f.game.start(10);
  const nextRound = f.game.snapshot();
  assert.equal(f.gift({eventId:'next-wrapper', repeatCount:2, coins:6}).duplicate, true);
  assert.deepEqual(f.game.snapshot(), nextRound);
});

test('raw combo receipts block delta replays while real cumulative increments keep configured points and donor coins', t=>{
  const f = replayFixture(t);
  const first = {eventId:'raw-packet', msgId:'native-packet', giftType:1,
    groupId:'combo', repeatCount:1, repeatEnd:false, coins:7};
  assert.equal(f.gift(first).ok, true);
  const afterFirst = f.game.snapshot();
  assert.equal(f.gift({...first, isDelta:true}).duplicate, true);
  assert.deepEqual(f.game.snapshot(), afterFirst);
  // Native cumulative packets may keep their message ID as the count increases.
  assert.equal(f.gift({...first, repeatCount:2, coins:14}).ok, true);
  const afterSecond = f.game.snapshot();
  assert.deepEqual(afterSecond.totalScores, {left:10, right:0});
  assert.equal(afterSecond.arena.donors.left[0].coins, 14);
  assert.equal(afterSecond.arena.donors.left[0].gifts[0].count, 2);
  const closing = {...first, eventId:'closing-packet', msgId:'closing-native',
    repeatCount:2, repeatEnd:true, coins:14};
  assert.equal(f.gift(closing).duplicate, true);
  assert.equal(f.gift({...closing, isDelta:true}).duplicate, true);
  assert.equal(f.gift({...first, eventId:'delta-wrapper', isDelta:true}).duplicate, true);
  assert.equal(f.gift({...first, eventId:'delta-wrapper', msgId:undefined, isDelta:true}).duplicate, true);
  assert.deepEqual(f.game.snapshot(), afterSecond);
  assert.equal(f.gift({...first, eventId:'third-packet', msgId:'third-native', repeatCount:3, coins:21}).ok, true);
  assert.equal(f.gift({eventId:'new-gift', isDelta:true, repeatCount:1, coins:7}).ok, true);
  const final = f.game.snapshot();
  assert.deepEqual(final.totalScores, {left:20, right:0});
  assert.equal(final.arena.donors.left[0].coins, 28);
  assert.equal(final.arena.giftSenders[0].gifts[0].count, 4);
  assert.equal(final.postArena.impact, null);
  f.setTime(11000);
  f.game.tick();
  assert.equal(f.game.snapshot().lastResult.winner.username, 'alice');
  assert.deepEqual(f.game.snapshot().lastResult.scores, {left:20, right:0});
});
