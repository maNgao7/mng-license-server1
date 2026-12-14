import test from 'node:test';
import assert from 'node:assert/strict';
import {createLauncherServer, projectSnapshot} from '../src/server.mjs';
import {createJoinQueue} from '../src/join-queue.mjs';
import {createProfileDuelController} from '../src/launcher-adapter.mjs';

export async function arenaFixture(t, overrides={}) {
  let receive;
  const saved=[];
  const host=await createLauncherServer({channel:'arena_host',desktopMode:'duel',autoSelectOwner:false,
    subscribeSharedEvents:fn=>{receive=fn;return()=>{};},
    getCachedProfile:username=>({username,nickname:'İsim '+username,avatarWidth:640,avatarUrl:'https://example.com/'+username+'.jpg'}),
    getLiveStatus:()=>({status:'connected',username:'arena_host',roomId:'arena-room'}),
    onGiftConfig:config=>{saved.push(config);}, ...overrides});
  t.after(()=>host.close());
  const key=new URL(host.controlUrl).searchParams.get('key');
  async function request(path,body) {
    const response=await fetch(host.baseUrl+'/api/'+path+(path.includes('?')?'&':'?')+'key='+encodeURIComponent(key),
      body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    return {status:response.status,body:await response.json()};
  }
  const emit=(type,event)=>receive(type,event,{source:'live',channel:'arena_host',roomId:'arena-room'});
  const join=name=>emit('chat',{eventId:'join-'+name,username:name,content:'katıl'});
  return {host,request,emit,join,saved};
}

test('a queue draw picks two distinct people without mutating it until consumed',()=>{
  const q=createJoinQueue();
  for (const username of ['alice','bob','carol']) q.receive({username,eventId:username,comment:'katıl'});
  assert.deepEqual(q.pickPair(()=>0).map(p=>p.username),['alice','bob']);
  assert.deepEqual(q.pickPair(()=>.999999).map(p=>p.username),['carol','bob']);
  assert.equal(q.snapshot().entries.length,3);
  q.removeMany(['alice','bob']);
  assert.equal(q.pickPair(),null);
  q.configure({enabled:false});
  assert.equal(q.pickPair(),null);
});

test('explicit start draws from the shared queue exactly once; gifts never select entrants',async t=>{
  const f=await arenaFixture(t);
  const empty=await f.request('live/start',{selection:'queue',durationSeconds:20});
  assert.equal(empty.status,409);
  for(const name of ['alice','bob','carol','dave']) f.join(name);
  let q=(await f.request('queue')).body;
  assert.equal(q.entries.length,4);
  const start=await f.request('live/start',{selection:'queue',durationSeconds:20});
  assert.equal(start.status,200);
  const s=start.body.snapshot;
  const names=[s.owner.username,s.opponent.username];
  assert.equal(new Set(names).size,2);
  assert.ok(names.every(name=>q.entries.some(row=>row.profile.username===name)));
  assert.equal(s.joinQueue.entries.length,2);
  assert.equal(s.postArena.roundId>0,true);
  assert.equal(Number.isFinite(s.postArena.startedAt),true);
  assert.equal((await f.request('live/start',{selection:'queue'})).status,409);
  assert.equal((await f.request('queue')).body.entries.length,2);

  f.emit('gift',{eventId:'secret-gift-code',username:'outside_sender',giftId:'5655',coins:50,repeatCount:1,repeatEnd:true});
  let state=(await f.request('state')).body;
  assert.deepEqual([state.owner.username,state.opponent.username],names);
  assert.deepEqual(state.postArena.impact,{sequence:1,side:'left',at:state.postArena.impact.at});
  const profiles=(await f.request('state?view=profiles')).body;
  assert.equal(profiles.participation.enabled,true);
  assert.equal(profiles.participation.count,2);
  assert.deepEqual(profiles.participation.entries.map(row=>row.profile.username),s.joinQueue.entries.map(row=>row.profile.username));
  assert.equal(Object.keys(profiles).some(k=>['scores','activity','giftConfig','voting','joinQueue'].includes(k)),false);
  assert.doesNotMatch(JSON.stringify(profiles),/outside_sender|secret-gift-code|5655/);
  const bar=(await f.request('state?view=bar')).body;
  assert.equal(bar.owner,undefined); assert.equal(bar.postArena,undefined);
  assert.doesNotMatch(JSON.stringify(bar),/outside_sender|secret-gift-code/);
  f.emit('gift',{eventId:'secret-gift-code',username:'outside_sender',giftId:'5655',coins:50,repeatCount:1,repeatEnd:true});
  assert.equal((await f.request('state')).body.postArena.impact.sequence,1);
  f.emit('chat',{eventId:'vote-code',username:'voter_person',content:'2'});
  state=(await f.request('state')).body;
  assert.equal(state.postArena.impact.sequence,2);
  assert.equal(state.postArena.impact.side,'right');
  assert.equal(state.voting.points.right,1);
  assert.equal(state.joinQueue.entries.length,2);
  await f.request('live/reset',{});
  const next=await f.request('live/start',{selection:'queue',durationSeconds:20});
  assert.equal(next.status,200);
  assert.ok(!names.includes(next.body.snapshot.owner.username));
  assert.ok(!names.includes(next.body.snapshot.opponent.username));
  assert.equal(next.body.snapshot.joinQueue.entries.length,0);
});

test('closing participation preserves the queue and enables manual selection, with persisted setting',async t=>{
  const f=await arenaFixture(t);
  f.join('alice'); f.join('bob');
  assert.equal((await f.request('queue/settings',{enabled:false})).status,200);
  assert.equal(f.saved.at(-1).joinQueueSettings.enabled,false);
  f.join('carol');
  assert.equal((await f.request('queue')).body.entries.length,2);
  assert.equal((await f.request('live/start',{selection:'queue'})).status,409);
  for(const [side,username] of [['left','manual_left'],['right','manual_right']])
    assert.equal((await f.request('live/player',{side,username})).status,200);
  const start=await f.request('live/start',{selection:'manual',durationSeconds:20});
  assert.equal(start.status,200);
  assert.deepEqual([start.body.snapshot.owner.username,start.body.snapshot.opponent.username],['manual_left','manual_right']);
  const projected=projectSnapshot(start.body.snapshot,'profiles');
  assert.equal(projected.participation.enabled,false);
  assert.equal(projected.participation.count,2);
  assert.deepEqual(projected.participation.entries.map(row=>row.profile.username),['alice','bob']);
  assert.equal(start.body.snapshot.joinQueue.entries.length,2);
});

test('anonymous impacts reset per round; gifts remain independent of the post winner',()=>{
  let receive, clock=1000;
  const c=createProfileDuelController({channel:'arena_host',subscribe:fn=>{receive=fn;return()=>{};},voteConfig:{enabled:true},now:()=>clock});
  c.choosePlayers({username:'alice'},{username:'bob'}); c.start(10);
  receive('gift',{eventId:'gift',username:'bob',giftId:'5269',coins:100,repeatEnd:true});
  receive('chat',{eventId:'vote',username:'someone',comment:'1'});
  assert.equal(c.snapshot().postArena.impact.side,'left');
  clock+=10000; c.tick();
  assert.equal(c.snapshot().lastResult.winner.username,'alice');
  c.reset();
  assert.equal(c.snapshot().postArena.impact,null);
  assert.equal(c.snapshot().postArena.startedAt,null);
  c.close();
});
