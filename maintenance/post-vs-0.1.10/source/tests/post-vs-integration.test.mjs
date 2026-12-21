import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createProfileDuelController} from '../src/launcher-adapter.mjs';
import {createLauncherServer} from '../src/server.mjs';

test('bars run without profiles and only free chat votes determine the final profile',()=>{
 let receive,now=10000;const game=createProfileDuelController({channel:'host',subscribe:fn=>(receive=fn,()=>{}),now:()=>now,voteConfig:{enabled:true}});
 game.choosePlayer('left', null);assert.equal(game.start(10).ok,true);
 const gift={eventId:'gift-1',username:'donor',giftId:'5655',coins:10000};
 receive('gift',gift);receive('gift',gift);
 assert.deepEqual(game.snapshot().scores,{left:10000,right:0});assert.deepEqual(game.snapshot().voting.points,{left:0,right:0});
 const chat={eventId:'chat-1',username:'voter',comment:'2'};assert.equal(receive('chat',chat).ok,true);
 assert.equal(receive('chat',chat).ok,false);assert.equal(receive('chat',{...chat,eventId:'chat-new'}).ok,false);
 assert.deepEqual(game.snapshot().scores,{left:10000,right:0});assert.deepEqual(game.snapshot().postScores,{left:0,right:1});
 assert.deepEqual(game.participants(),[],'gift and vote actors are not added to the profile picker');
 assert.equal(game.snapshot().owner,null);assert.equal(game.snapshot().opponent,null);
 assert.equal(game.choosePlayer('left',{username:'left'}),true);
 assert.equal(game.choosePlayer('right',{username:'right'}),true);
 assert.deepEqual(game.snapshot().scores,{left:10000,right:0});
 game.pause();const remaining=game.snapshot().remainingMs;now+=9000;game.tick();assert.equal(game.snapshot().remainingMs,remaining);
 assert.equal(receive('chat',{eventId:'paused',username:'other',comment:'1'}).ok,false);
 game.configureVoting({enabled:false});assert.equal(receive('chat',{eventId:'disabled',username:'other',comment:'1'}).ok,false);game.configureVoting({enabled:true});
 game.pause();now+=10001;game.tick();assert.equal(game.snapshot().phase,'finished');assert.equal(game.snapshot().lastResult.winner.username,'right');
 assert.equal(game.snapshot().owner,null);assert.equal(game.snapshot().opponent.username,'right');
 assert.equal(game.nextRound(),true);game.choosePlayer('left',{username:'next'});assert.equal(game.start(10).ok,true);
 assert.deepEqual(game.snapshot().scores,{left:0,right:0});assert.equal(game.snapshot().voting.totalVoters,0);
 assert.equal(receive('chat',chat).ok,false);assert.equal(receive('chat',{...chat,eventId:'chat-next-round'}).ok,true);game.close();
});

test('gift points and a tied vote cannot create a profile winner', () => {
 let receive, now = 1;
 const game = createProfileDuelController({ channel:'host', subscribe:fn=>(receive=fn,()=>{}), now:()=>now, voteConfig:{enabled:true} });
 try {
  game.choosePlayers({username:'alpha'}, {username:'beta'});
  game.start(10);
  receive('gift',{eventId:'gift-only',username:'voter',giftId:'5655',coins:400});
  receive('chat',{eventId:'vote-a',username:'a',comment:'1'});
  receive('chat',{eventId:'vote-b',username:'b',comment:'2'});
  now += 10001; game.tick();
  assert.equal(game.snapshot().lastResult.winner, null);
  assert.equal(game.snapshot().owner.username, 'alpha');
  assert.equal(game.snapshot().opponent.username, 'beta');
 } finally { game.close(); }
});

test('inherited desktop LIVE adopts the broker room and preserves its first profile event', async () => {
 let live = { status:'disconnected' }, receive;
 const host = await createLauncherServer({ channel:'tikmng_preview', autoSelectOwner:false,
  getLiveStatus:()=>live, subscribeSharedEvents:fn=>(receive=fn,()=>{}) });
 try {
  live = { status:'connected', username:'fixture_host', roomId:'123' };
  receive('chat',{ msgId:'first-inherited-viewer',username:'viewer',comment:'merhaba' },{ source:'live',channel:'fixture_host' });
  const url = new URL('/api/participants', host.baseUrl);
  url.search = new URL(host.controlUrl).search;
  const result = await (await fetch(url)).json();
  assert.equal(result.liveConnected,true);
  assert.ok(result.participants.some(person=>person.username==='viewer'&&person.commented));
  assert.equal(host.getBroadcastState().owner,null,'attaching does not select a profile');
 } finally { await host.close(); }
});

test('HTTP control keys isolate editing, all three sources work, toggle keeps gifts intact and settings persist',async()=>{
 let receive,saved;const server=await createLauncherServer({channel:'host',autoSelectOwner:false,allowSyntheticTest:true,subscribeSharedEvents:fn=>(receive=fn,()=>{}),getLiveStatus:()=>({status:'connected',username:'host',roomId:'123'}),onVoteConfig:c=>{saved=c;}});
 const key=new URL(server.controlUrl).searchParams.get('key');const request=async(route,body,auth=true)=>{const response=await fetch(server.baseUrl+'/api/live/'+route+(auth?'?key='+key:''),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});return {status:response.status,data:await response.json()};};
 try{
  assert.equal((await request('player',{side:'left',username:'left'},false)).status,403);
  for(const view of ['profiles','bar','votes'])assert.equal((await fetch(server.baseUrl+'/widget?view='+view)).status,200);
  assert.equal((await request('start',{left:'ignored_left',opponent:'ignored_right',durationSeconds:60})).status,200);
  assert.equal(server.getBroadcastState().owner,null);assert.equal(server.getBroadcastState().opponent,null);
  await request('player',{side:'left',username:'left'});await request('player',{side:'right',username:'right'});
  receive('chat',{eventId:'http-chat',username:'voter',comment:'1'},{source:'live',channel:'host'});
  receive('chat',{eventId:'other-room',username:'voter2',comment:'2'},{source:'live',channel:'other'});
  const giftOnly=await fetch(server.baseUrl+'/api/state?view=bar').then(r=>r.json());const voteOnly=await fetch(server.baseUrl+'/api/state?view=votes').then(r=>r.json());const postOnly=await fetch(server.baseUrl+'/api/state?view=profiles').then(r=>r.json());assert.equal(giftOnly.owner,undefined);assert.equal(giftOnly.voting,undefined);assert.equal(voteOnly.owner,undefined);assert.equal(voteOnly.giftConfig,undefined);assert.equal(postOnly.scores,undefined);assert.equal(postOnly.voting,undefined);
  const before=server.getBroadcastState();assert.equal(before.voting.points.left,1);assert.equal(before.voting.points.right,0);
  assert.equal((await request('voting',{pointsPerVote:2})).status,409);
  const off=await request('voting',{enabled:false});assert.equal(off.status,200);assert.equal(saved.enabled,false);
  receive('gift',{username:'donor',giftId:'5269',coins:7,giftType:1,repeatEnd:true,groupId:'one'},{source:'live',channel:'host'});
  const after=server.getBroadcastState();assert.equal(after.scores.right,7);assert.deepEqual(after.voting.points,before.voting.points);assert.equal(after.voting.config.enabled,false);
  const activity=(await fetch(server.baseUrl+'/api/state?view=bar').then(r=>r.json())).activity[0];
  assert.ok(activity.eventId);assert.equal(JSON.stringify(activity).includes('donor'),false);
  assert.equal((await fetch(server.baseUrl+'/api/state?view=profiles').then(r=>r.json())).lastResult,undefined);
  assert.equal((await request('voting',{enabled:true})).status,200);
  assert.equal((await request('voting',{enabled:'yes'})).status,400);
 }finally{await server.close();}
});

test('Gönderi VS opts into bear art while retaining the reusable lion renderer and stylesheet',()=>{
 const original='D:/TikMnG-Korku-Release-20261207/repository/maintenance/profile-duel-0.5.17/web/';
 const arena=fs.readFileSync(new URL('../web/duel-widget-view.mjs',import.meta.url),'utf8');
 const post=fs.readFileSync(new URL('../web/post-widget-view.mjs',import.meta.url),'utf8');
 assert.match(arena,/bearBar = false/);
 assert.match(arena,/: lionArt\(\)/);
 assert.match(post,/viewMode:'bar', bearBar:true/);
 assert.deepEqual(fs.readFileSync(new URL('../web/styles.css',import.meta.url)),fs.readFileSync(original+'styles.css'));
});

test('choosing a profile after a finished vote round prepares a clean manual restart for either winner or a draw', () => {
 for(const vote of ['1','2',null]){
  let receive,now=1000;
  const game=createProfileDuelController({channel:'host',voteConfig:{enabled:true},now:()=>now,
   subscribe:fn=>(receive=fn,()=>{})});
  try{
   game.choosePlayers({username:'left'},{username:'right'});
   assert.equal(game.start(10).ok,true);
   receive('gift',{eventId:'old-gift',giftId:'5655',coins:5});
   if(vote)receive('chat',{eventId:'old-vote',username:'returning_voter',comment:vote});
   now+=10001;game.tick();
   const finished=game.snapshot();assert.equal(finished.phase,'finished');
   const side=vote==='2'?'left':'right';
   const other=side==='left'?finished.opponent:finished.owner;
   assert.equal(game.choosePlayer(side,{username:other.username}),false);
   assert.equal(game.snapshot().phase,'finished','rejected selection keeps the result');
   assert.equal(game.choosePlayer(side,{username:'next_player'}),true);
   const prepared=game.snapshot();
   assert.equal(prepared.phase,'idle');assert.equal(prepared.lastResult,null);
   assert.deepEqual(prepared.scores,{left:0,right:0});
   assert.deepEqual(prepared.postScores,{left:0,right:0});
   assert.equal(prepared.voting.totalVoters,0);assert.equal(prepared.remainingMs,10000);
   assert.equal(prepared[side==='left'?'owner':'opponent'].username,'next_player');
   assert.equal(game.start(10).ok,true);
   assert.equal(receive('chat',{eventId:'new-vote',username:'returning_voter',comment:'1'}).ok,true);
   assert.equal(receive('gift',{eventId:'old-gift',giftId:'5655',coins:5}).duplicate,true);
   assert.deepEqual(game.snapshot().scores,{left:0,right:0});
  }finally{game.close();}
 }
});

test('participation toggle persists independently of gift scoring and rejects unauthenticated edits', async t => {
 let saved, fail=false;
 const options={channel:'host',desktopMode:'duel',autoSelectOwner:false,subscribeSharedEvents:()=>()=>{},
  onGiftConfig:value=>{if(fail)throw Error('write failed');saved=value;}};
 const server=await createLauncherServer(options);t.after(()=>server.close());
 const key=new URL(server.controlUrl).searchParams.get('key');
 const post=(route,body,auth=key)=>fetch(server.baseUrl+'/api/'+route+'?key='+auth,{method:'POST',
  headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 assert.equal((await post('queue/settings',{enabled:false},'invalid')).status,403);
 assert.equal((await post('queue/settings',{enabled:'no'})).status,400);
 assert.equal((await post('queue/settings',{enabled:false})).status,200);
 assert.equal(server.getBroadcastState().joinQueue.enabled,false);
 assert.equal(server.getBroadcastState().giftConfig.enabled,true);
 assert.equal((await post('live/gifts-enabled',{enabled:false})).status,200);
 assert.equal(saved.joinQueueSettings.enabled,false);
 assert.equal(saved.enabled,false);
 fail=true;
 assert.equal((await post('queue/settings',{enabled:true})).status,500);
 assert.equal(server.getBroadcastState().joinQueue.enabled,false);
 const restored=await createLauncherServer({...options,giftConfig:saved});t.after(()=>restored.close());
 assert.equal(restored.getBroadcastState().joinQueue.enabled,false);
 assert.equal(restored.getBroadcastState().giftConfig.enabled,false);
});
