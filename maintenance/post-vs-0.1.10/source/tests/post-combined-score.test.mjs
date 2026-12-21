import test from 'node:test';
import assert from 'node:assert/strict';
import { createProfileDuelController } from '../src/launcher-adapter.mjs';
import { createLauncherServer } from '../src/server.mjs';

function gameFor(t) {
  let receive, time = 1000;
  const game = createProfileDuelController({ channel:'host', combinedScoring:true, voteConfig:{enabled:true},
    now:()=>time, subscribe(fn){receive=fn;return()=>{};} });
  t.after(()=>game.close());
  game.choosePlayers({username:'alice'}, {username:'bob'});
  const gift = (id, side, count=1) => receive('gift', {
    eventId:id, username:'anonymous_supporter', giftId:side==='left'?'5655':'5269', repeatCount:count, coins:count,
  });
  const vote = (id, side, username=id) => receive('chat', {eventId:id, username, comment:side==='left'?'1':'2'});
  return {game,gift,vote,setTime(value){time=value;}};
}

test('100 roses and chat votes share one score and decide the winning profile', t=>{
  const f=gameFor(t);
  assert.equal(f.gift('before','left',500).ok,false);
  f.game.start(10);
  assert.deepEqual(f.game.snapshot().totalScores,{left:0,right:0});
  assert.equal(f.gift('before','left',500).duplicate,true);
  assert.equal(f.gift('hundred','left',100).ok,true);
  assert.equal(f.gift('hundred','left',100).duplicate,true);
  assert.equal(f.vote('left-vote','left').ok,true);
  assert.equal(f.vote('right-vote','right').ok,true);
  assert.equal(f.vote('another-packet','right','right-vote').duplicate,true);
  assert.deepEqual(f.game.snapshot().totalScores,{left:101,right:1});
  assert.equal(f.game.snapshot().postArena.impact.side,'right');
  f.setTime(11000);
  assert.equal(f.gift('too-late','right',999).ok,false);
  const result=f.game.snapshot().lastResult;
  assert.equal(result.winner.username,'alice');
  assert.deepEqual(result.scores,{left:101,right:1});
  assert.doesNotMatch(JSON.stringify(result),/anonymous_supporter|hundred/);
  f.game.nextRound();
  f.game.choosePlayers({username:'charlie'}, {username:'deniz'});
  f.game.start(10);
  assert.deepEqual(f.game.snapshot().totalScores,{left:0,right:0});
});

test('gifts can defeat a chat leader, paused input and disabled inputs add nothing, ties stay tied', t=>{
  const f=gameFor(t); f.game.start(10);
  f.vote('a','left'); f.vote('b','left');
  f.game.pause();
  assert.equal(f.gift('paused','right',50).ok,false);
  assert.equal(f.vote('paused-chat','right').ok,false);
  f.game.pause();
  assert.equal(f.gift('paused','right',50).duplicate,true);
  f.game.configureGifts({enabled:false});
  assert.equal(f.gift('closed','right',50).ok,false);
  f.game.configureVoting({enabled:false});
  assert.equal(f.vote('closed-chat','right').ok,false);
  f.game.configureGifts({enabled:true});
  f.gift('real','right',3);
  f.setTime(11000); f.game.tick();
  assert.equal(f.game.snapshot().lastResult.winner.username,'bob');
  assert.deepEqual(f.game.snapshot().lastResult.scores,{left:2,right:3});
});

test('cumulative gift deliveries add only fresh units to the shared total', t=>{
  let receive;
  const game=createProfileDuelController({channel:'host',combinedScoring:true,voteConfig:{enabled:true},
    subscribe(fn){receive=fn;return()=>{};}});
  t.after(()=>game.close());
  game.choosePlayers({username:'alice'}, {username:'bob'}); game.start(60);
  for(const count of [1,2,2,5,5])
    receive('gift',{eventId:'packet-'+count,username:'sender',giftId:'5655',giftType:1,
      groupId:'combo',repeatCount:count,repeatEnd:count===5,coins:count},{roomId:'123'});
  assert.deepEqual(game.snapshot().totalScores,{left:5,right:0});
});

test('a tie has no winner and resetting only the timer preserves the combined score and prior voters', t=>{
  const f=gameFor(t);f.game.start(10);
  f.gift('gift-left','left',1);f.vote('vote-right','right');
  assert.deepEqual(f.game.snapshot().totalScores,{left:1,right:1});
  f.game.resetTimer(10);
  assert.deepEqual(f.game.snapshot().totalScores,{left:1,right:1});
  assert.equal(f.vote('fresh-packet','right','vote-right').duplicate,true);
  f.setTime(11000);f.game.tick();
  assert.equal(f.game.snapshot().lastResult.winner,null);
  assert.deepEqual(f.game.snapshot().lastResult.scores,{left:1,right:1});
});

test('gift aliases and an unselected gift stay consumed through reset and remapping', t=>{
  const event={eventId:'primary',msgId:'alias',giftId:'5655',coins:3};
  let receive;
  const game=createProfileDuelController({channel:'host',combinedScoring:true,voteConfig:{enabled:true},
    subscribe(fn){receive=fn;return()=>{};}});
  t.after(()=>game.close());
  game.choosePlayers({username:'alice'},{username:'bob'});game.start(30);
  receive('gift',event);
  assert.equal(receive('gift',{msgId:'alias',giftId:'5655',coins:3}).duplicate,true);
  receive('gift',{eventId:'unselected',giftId:'123456',coins:7});
  game.reset();game.configureGifts({roseGiftIds:['123456']});game.start(30);
  assert.equal(receive('gift',{msgId:'alias',giftId:'5655',coins:3}).duplicate,true);
  assert.equal(receive('gift',{eventId:'unselected',giftId:'123456',coins:7}).duplicate,true);
  assert.deepEqual(game.snapshot().totalScores,{left:0,right:0});
});

test('one combined bar is served under both saved bar links while the profile scene stays anonymous', async t=>{
  let receive;
  const host=await createLauncherServer({channel:'host',desktopMode:'duel',autoSelectOwner:false,
    subscribeSharedEvents(fn){receive=fn;return()=>{};}});
  t.after(()=>host.close());
  const key=new URL(host.controlUrl).searchParams.get('key');
  const post=async(route,body)=>{
    const response=await fetch(host.baseUrl+'/api/'+route+'?key='+key,{method:'POST',
      headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    assert.equal(response.status,200,route); return response.json();
  };
  await post('live/player',{side:'left',username:'alice'});
  await post('live/player',{side:'right',username:'bob'});
  await post('live/start',{durationSeconds:60});
  receive('chat',{eventId:'vote',username:'voter',comment:'1'},{source:'live',channel:'host'});
  receive('gift',{eventId:'rose',username:'unrelated',giftId:'5655',coins:100,repeatCount:100},
    {source:'live',channel:'host'});
  for (const view of ['bar','votes']) {
    const state=await fetch(host.baseUrl+'/widget/state?type=post-vs&view='+view+'&key='+key).then(r=>r.json());
    assert.equal(state.scoreMode,'combined');
    assert.deepEqual(state.scores,{left:101,right:0});
    assert.equal(state.owner,undefined);
    assert.doesNotMatch(JSON.stringify(state),/unrelated|voter/);
  }
  const profiles=await fetch(host.baseUrl+'/widget/state?type=post-vs&view=profiles&key='+key).then(r=>r.json());
  assert.equal(profiles.scores,undefined);
  assert.doesNotMatch(JSON.stringify(profiles),/unrelated|rose|5655|voter/);
});
