import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {EventEmitter} from 'node:events';
import * as e from '../dist/core.mjs';
import {catalog} from '../dist/data.mjs';
import {ContestRoom} from '../lib/room.mjs';
import {widgetLink} from '../dist/widget-links.mjs';
const counts=()=>{const s=e.createState([],catalog);s.scoringMode='gift-count';return s;};
function fixture(t){
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),'contest-split-')),connections=[];
  const options={id:randomUUID(),folder,offline:true,portraits:{get:async()=>''},createConnection:async()=>{
    const c=new EventEmitter();c.isConnected=false;c.connect=async()=>{c.isConnected=true;return {isConnected:true,roomId:'7381234567890123456'};};c.disconnect=()=>{c.isConnected=false;};connections.push(c);return c;
  }};
  const room=new ContestRoom(options);t.after(()=>{room.close();fs.rmSync(folder,{recursive:true,force:true});});
  return {room,options,connections};
}
const payload=(id='one',extra={})=>({giftId:'5655',giftType:0,repeatCount:3,common:{msgId:id},...extra});

test('2/3/4 positions route raw final gift counts without photos, votes, sender identity or coins',()=>{
  for(const mode of [2,3,4]){
    const s=counts();e.setMode(s,mode);assert.equal(e.start(s,0).ok,true);
    for(let i=0;i<mode;i++)assert.equal(e.gift(s,{giftId:s.slotGifts[i],repeat:i+1,coinValue:99999,id:'g'+i},1).slot,i);
    assert.deepEqual(e.scores(s).slice(0,mode).map(row=>row.total),Array.from({length:mode},(_,i)=>i+1));
    assert.equal(e.vote(s,{user:'sender',text:'1'},2).ok,false);assert.equal(e.like(s,{user:'sender',count:100000},null,2).ok,false);
    e.finish(s,3);assert.deepEqual(s.winners,[mode-1]);assert.equal(s.lastResult.totals[mode-1].total,mode);
    assert.deepEqual(s.slots,[null,null,null,null]);
  }
});
test('duplicate gift assignments fail atomically; unknown IDs and malformed repeats never count',()=>{
  const s=counts(),before=JSON.stringify(s);
  assert.equal(e.configureGifts(s,['5655','5655',null,null],catalog).ok,false);assert.equal(JSON.stringify(s),before);
  assert.equal(e.configureGifts(s,['5303','7168','5269','5655'],catalog).ok,true);e.start(s,0);
  assert.equal(e.gift(s,{giftId:'unknown',id:'x'},1).ok,false);
  for(const repeat of [0,-1,1.5,Infinity,'bad'])assert.equal(e.gift(s,{giftId:'5303',id:'x',repeat},1).ok,false);
  assert.equal(e.gift(s,{giftId:'5303',id:'x'},2).points,1);assert.equal(e.gift(s,{giftId:'5303',id:'x'},2).ok,false);
  assert.equal(e.gift(s,{giftId:'5303',id:'x2',repeat:20001},2).points,20001);
});

test('four saved slot gifts survive a two-person round and inactive gifts cannot score',t=>{
  const {room,options}=fixture(t),gifts=['5303','7168','5269','5655'];
  assert.equal(room.command('gift-settings',{giftIds:gifts,activate:true}).ok,true);
  assert.equal(room.command('mode',{mode:2}).ok,true);
  assert.deepEqual(room.state.slotGifts,gifts);
  room.flush();const restored=new ContestRoom(options);t.after(()=>restored.close());
  assert.equal(restored.state.mode,2);assert.deepEqual(restored.state.slotGifts,gifts);
  assert.equal(e.start(restored.state,0).ok,true);
  assert.equal(e.gift(restored.state,{id:'inactive-3',giftId:gifts[2],repeat:9},1).ok,false);
  assert.equal(e.gift(restored.state,{id:'inactive-4',giftId:gifts[3],repeat:9},1).ok,false);
  assert.equal(e.gift(restored.state,{id:'active-2',giftId:gifts[1],repeat:3},1).points,3);
  assert.deepEqual(restored.state.giftPoints,[0,3,0,0]);
  e.finish(restored.state,2);e.nextRound(restored.state);e.setMode(restored.state,4);
  assert.deepEqual(restored.state.slotGifts,gifts);assert.equal(e.start(restored.state,3).ok,true);
  assert.equal(e.gift(restored.state,{id:'now-active-4',giftId:gifts[3],repeat:2},4).slot,3);
});
test('pause counts gifts; timer reset retains gifts, scores and replay IDs; deadline settles pre-zero winners',()=>{
  const s=counts();e.start(s,0);e.pause(s,1000);
  e.gift(s,{giftId:'5655',repeat:5,id:'a'},2000);e.gift(s,{giftId:'5269',repeat:2,id:'b'},2000);
  const before=JSON.stringify([s.giftPoints,s.slotGifts,s.processed]);e.resetTimer(s,3000);
  assert.equal(s.phase,'paused');assert.equal(s.remainingMs,s.duration*1000);assert.equal(JSON.stringify([s.giftPoints,s.slotGifts,s.processed]),before);
  assert.equal(e.gift(s,{giftId:'5655',repeat:5,id:'a'},4000).ok,false);
  e.pause(s,4000);assert.equal(e.gift(s,{giftId:'5269',repeat:99,id:'late'},s.endsAt).ok,false);
  assert.equal(s.phase,'finished');assert.deepEqual(s.winners,[0]);assert.deepEqual(s.lastResult.totals.map(row=>row.total),[5,2,0,0]);
  assert.equal(e.tick(s,999999),false);e.resetTimer(s,999999);assert.equal(s.phase,'idle');assert.equal(JSON.stringify([s.giftPoints,s.slotGifts,s.processed]),before);
  e.start(s,1000000);assert.deepEqual(s.giftPoints,[5,2,0,0]);e.reset(s);assert.deepEqual(s.giftPoints,[0,0,0,0]);assert.deepEqual(s.slotGifts,e.defaultGifts);
});
test('old records stay normal; coin scores are never reinterpreted as raw counts',t=>{
  const {room,options}=fixture(t);assert.equal(room.state.scoringMode,'normal');
  const saved={version:3,state:{...room.state,giftPoints:[500,0,0,0]},settings:{likesPerFps:7},profiles:[]};
  delete saved.state.scoringMode;delete saved.state.slotGifts;fs.writeFileSync(path.join(options.folder,options.id+'.json'),JSON.stringify(saved));
  const restored=new ContestRoom(options);t.after(()=>restored.close());
  assert.equal(restored.state.scoringMode,'normal');assert.equal(restored.state.giftPoints[0],500);assert.equal(restored.engagement().likesPerFps,7);
  assert.equal(restored.command('gift-settings',{giftIds:['5655','5655',null,null],activate:true}).ok,false);assert.equal(restored.state.giftPoints[0],500);assert.equal(restored.state.scoringMode,'normal');
  restored.command('gift-settings',{giftIds:['5303','7168','5269','5655'],activate:true});assert.equal(restored.state.giftPoints[0],0);assert.equal(restored.state.scoringMode,'gift-count');
});
test('one LIVE owner: anonymous final streaks, replay, genuinely new gifts, pause and restart',async t=>{
  const {room,options,connections}=fixture(t);room.command('scoring-mode',{mode:'gift-count'});
  room.command('gift-settings',{giftIds:['5655','5303','5269','7168']});await room.live.start('host');
  room.command('connect',{username:'host'});assert.equal(connections.length,1);room.command('toggle');room.command('pause');
  const send=p=>connections[0].emit('gift',p);
  send(payload('progress',{giftType:1,repeatEnd:false,groupId:'combo1',repeatCount:2}));assert.equal(room.state.giftPoints[0],0);
  send(payload('final',{giftType:1,repeatEnd:true,groupId:'combo1',repeatCount:20}));
  send(payload('replay',{giftType:1,repeatEnd:true,groupId:'combo1',repeatCount:20}));
  send(payload('second',{user:{uniqueId:'unrelated'},giftId:'5303',repeatCount:4}));
  send(payload('second',{user:{uniqueId:'unrelated'},giftId:'5303',repeatCount:4}));
  assert.deepEqual(room.state.giftPoints,[20,4,0,0]);assert(room.state.slots.every(id=>id===null));room.flush();
  const restored=new ContestRoom(options);t.after(()=>restored.close());
  assert.equal(restored.state.scoringMode,'gift-count');assert.deepEqual(restored.state.slotGifts,['5655','5303','5269','7168']);assert.deepEqual(restored.state.giftPoints,[20,4,0,0]);
  await restored.live.start('host');
  restored.receive('gift',payload('final-again',{giftType:1,repeatEnd:true,groupId:'combo1',repeatCount:20}));
  restored.receive('gift',payload('truly-new',{repeatCount:2}));assert.deepEqual(restored.state.giftPoints,[22,4,0,0]);
  restored.command('import-settings',{saved:{schema:1,slotGifts:e.defaultGifts}});assert.deepEqual(restored.state.slotGifts,['5655','5303','5269','7168']);
  restored.command('finish');assert.deepEqual(restored.state.winners,[0]);assert.equal(restored.top.rows.size,0,'a gift sender cannot become a winning identity');
});
test('legacy duplicate gifts migrate safely and URLs retain the relay path and room',()=>{
  const s=counts();s.slotGifts=['5655','5655','bad','5303'];assert.deepEqual(e.restore(s,[],catalog).slotGifts,['5655',null,null,'5303']);
  for(const view of ['profiles','bar','top']){const u=new URL(widgetLink('https://example.invalid/overlays/token/widget-overlay.html?room=old','same-room',view));assert.equal(u.pathname,'/overlays/token/widget-overlay.html');assert.equal(u.searchParams.get('room'),'same-room');assert.equal(u.searchParams.get('view'),view);}
});
