import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {EventEmitter} from 'node:events';
import {ContestRoom} from '../lib/room.mjs';
import {scores} from '../dist/core.mjs';
import {catalog} from '../dist/data.mjs';
import {peopleInGroup} from '../dist/people.mjs';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{createHost}=require('../serve.cjs');
const qa=path.resolve('qa');fs.mkdirSync(qa,{recursive:true});
const flush=()=>new Promise(resolve=>setImmediate(resolve));
class FakeConnection extends EventEmitter{
  isConnected=false;
  async connect(){this.isConnected=true;return {isConnected:true,roomId:'7381234567890123456'};}
  disconnect(){this.isConnected=false;this.emit('disconnected');}
}
function fixture(t){
  const folder=fs.mkdtempSync(path.join(qa,'room-test-')),connections=[],avatars=[];
  const options={id:randomUUID(),folder,offline:true,portraits:{get:async urls=>{avatars.push(urls);return './tikmng/media/file/11111111-1111-4111-8111-111111111111';}},createConnection:async()=>{const c=new FakeConnection();connections.push(c);return c;}};
  const room=new ContestRoom(options);t.after(()=>room.close());return {room,options,connections,avatars};
}
const profile=(id,extra={})=>({user:{uniqueId:id,userId:String(1000+id.length),nickname:id,avatarLarge:{urlList:['https://p16.tiktokcdn.com/high.png']},...extra}});
async function configure(t){const f=fixture(t);await f.room.live.start('host');for(let i=1;i<=4;i++){f.connections[0].emit('member',profile('person'+i));assert.equal(f.room.command('assign',{slot:i-1,id:'person'+i}).ok,true);}await flush();assert.equal(f.room.command('toggle').ok,true);return f;}
function chat(c,user,text,id=randomUUID()){c.emit('chat',{...profile(user),comment:text,common:{msgId:id}});}
function gift(c,user,id='5303',extra={}){c.emit('gift',{...profile(user),giftId:id,giftType:0,repeatCount:1,diamondCount:id==='7168'?500:50,common:{msgId:String(Date.now())+String(Math.floor(Math.random()*100000))},...extra});}

test('Actual SDK-shaped messages route A and B gifts to their own last selected profiles',async t=>{
  const {room,connections}=await configure(t),c=connections[0];
  chat(c,'viewer_a','1');chat(c,'viewer_b','3');gift(c,'viewer_a','5303');gift(c,'viewer_b','7168');
  assert.deepEqual(scores(room.state).map(s=>s.total),[50,0,500,0]);
  chat(c,'viewer_a','4');gift(c,'viewer_a','7168');
  assert.deepEqual(scores(room.state).map(s=>s.total),[50,0,500,500]);
  gift(c,'no_choice','7168');assert.deepEqual(scores(room.state).map(s=>s.total),[50,0,500,500]);
});
test('All gifts use coin points without a configured gift list',async t=>{
  const {room,connections}=await configure(t),c=connections[0];chat(c,'viewer_a','2');
  gift(c,'viewer_a','999999',{diamondCount:20});assert.equal(scores(room.state)[1].total,20);
  gift(c,'viewer_a','999998',{diamondCount:0});assert.equal(scores(room.state)[1].total,20);
  assert.equal(room.command('all-gifts',{enabled:false}).ok,false);
  assert.equal(room.command('set-gift',{id:'5303',points:999}).ok,false);
});

test('Every catalogued gift scores without setup, including coin fallback and repeat multiplication',async t=>{
  const {room,connections}=await configure(t),c=connections[0];chat(c,'viewer_a','2');let expected=0;
  for(const item of catalog.filter(g=>g.coins>0)){
    gift(c,'viewer_a',item.id,{diamondCount:undefined,repeatCount:2});expected+=item.coins*2;
    assert.equal(scores(room.state)[1].total,expected,'Gift '+item.id);
  }
});

test('New uncatalogued gifts accept coin metadata from every supported SDK location',async t=>{
  const {room,connections}=await configure(t),c=connections[0];chat(c,'viewer_a','1');let expected=0;
  for(const details of [{diamond_count:'17'},{gift:{diamondCount:17}},{giftDetails:{diamond_count:'17'}},{extendedGiftInfo:{diamondCount:'17'}}]){
    gift(c,'viewer_a','999997',{diamondCount:undefined,...details});expected+=17;
    assert.equal(scores(room.state)[0].total,expected);
  }
  gift(c,'viewer_a','5303',{diamondCount:57});assert.equal(scores(room.state)[0].total,expected+57);
});
test('Streak progress is ignored and a completed 20-gift group is counted once across duplicate terminal IDs',async t=>{
  const {room,connections}=await configure(t),c=connections[0];chat(c,'viewer_a','1');
  gift(c,'viewer_a','5303',{giftType:1,repeatEnd:false,repeatCount:10,groupId:'9001'});
  assert.equal(scores(room.state)[0].total,0);
  gift(c,'viewer_a','5303',{giftType:1,repeatEnd:true,repeatCount:20,groupId:'9001'});
  gift(c,'viewer_a','5303',{giftType:1,repeatEnd:true,repeatCount:20,groupId:'9001'});
  assert.equal(scores(room.state)[0].total,1000);
});
test('Retired connections cannot replay events or overwrite the active viewers list',async t=>{
  const {room,connections}=await configure(t),old=connections[0];chat(old,'viewer_a','1');
  await room.live.start('host');gift(old,'viewer_a','7168');assert.equal(scores(room.state)[0].total,0);
  gift(connections[1],'viewer_a','5303');assert.equal(scores(room.state)[0].total,50);
});
test('Profiles are distinct, selected from observed live users, and request larger avatars first',async t=>{
  const {room,connections,avatars}=await configure(t);
  connections[0].emit('member',profile('another',{avatarLarger:{urlList:['https://p16.tiktokcdn.com/same-asset~1080.png']}}));
  assert.equal(avatars.at(-1)[0],'https://p16.tiktokcdn.com/same-asset~1080.png');
  assert.equal(room.command('assign',{slot:0,id:'missing'}).ok,false);
  assert.equal(room.command('assign',{slot:0,id:'person2'}).ok,false);
  room.command('finish');room.command('assign',{slot:0,id:'person2'});
  assert.equal(new Set(room.state.slots).size,4);assert.equal(room.state.slots[0],'person2');
});

test('SDK chat/like events create separate unique lists; duplicate messages do not inflate activity',async t=>{
  const {room,connections}=await configure(t),c=connections[0];
  assert.equal(peopleInGroup([...room.profiles.values()],'live','chat').length,0);
  chat(c,'person1','Merhaba','chat-1');chat(c,'person1','Yeni mesaj','chat-2');chat(c,'person1','Yeni mesaj','chat-2');
  const event={...profile('person2'),likeCount:25,common:{msgId:'like-1'}};c.emit('like',event);c.emit('like',event);
  c.emit('like',{...profile('person1'),likeCount:5,common:{msgId:'like-2'}});
  const all=[...room.profiles.values()];
  assert.deepEqual(peopleInGroup(all,'live','chat').map(p=>p.id),['person1']);
  assert.equal(room.profiles.get('person1').chatCount,2);
  assert.deepEqual(new Set(peopleInGroup(all,'live','like').map(p=>p.id)),new Set(['person1','person2']));
  assert.equal(room.profiles.get('person2').likeCount,25);
});

test('An arriving thumbnail cannot overwrite a larger cached portrait, even when downloads finish out of order',async t=>{
  const {room,options}=fixture(t),pending=new Map(),calls=[];
  options.portraits.get=urls=>{calls.push(urls[0]);return new Promise(resolve=>pending.set(urls[0],resolve));};
  room.observe({user:{uniqueId:'quality',avatarLarger:{urlList:['https://p16.tiktokcdn.com/same-asset~1080.png']}}},'chat');
  room.observe({user:{uniqueId:'quality',avatarThumb:{urlList:['https://p16.tiktokcdn.com/same-asset~72.png']}}},'like');
  pending.get('https://p16.tiktokcdn.com/same-asset~72.png')('./tikmng/media/file/11111111-1111-4111-8111-111111111111');await flush();
  pending.get('https://p16.tiktokcdn.com/same-asset~1080.png')('./tikmng/media/file/22222222-2222-4222-8222-222222222222');await flush();
  room.observe({user:{uniqueId:'quality',avatarThumb:{urlList:['https://p16.tiktokcdn.com/same-asset~72.png']}}},'like');await flush();
  assert.equal(room.profiles.get('quality').imageRank,4);
  assert.match(room.profiles.get('quality').image,/22222222-2222-4222-8222-222222222222$/);
  assert.equal(calls.length,2);
});

test('Actual pixel dimensions beat a misleading larger field and can never be downgraded',async t=>{
  const {room,options}=fixture(t);
  options.portraits.get=async urls=>urls[0].includes('1080')?'large-image':'small-image';
  options.portraits.info=image=>image==='large-image'?{width:1080,height:1080}:image==='small-image'?{width:72,height:72}:{width:0,height:0};
  const data={user:{uniqueId:'quality',avatarLarger:{urlList:['https://p16.tiktokcdn.com/same-asset~72.png']},avatarMedium:{urlList:['https://p16.tiktokcdn.com/same-asset~1080.png']}}};
  room.observe(data,'chat');await flush();assert.equal(room.profiles.get('quality').imageWidth,72);
  await room.updatePortrait('quality',room.sources.get('quality'),room.profileEpoch,100,true);
  assert.equal(room.profiles.get('quality').imageWidth,1080);
  room.observe({user:{uniqueId:'quality',avatarLarger:{urlList:['https://p16.tiktokcdn.com/same-asset~72.png']}}},'like');await flush();
  assert.equal(room.profiles.get('quality').image,'large-image');
});

test('An interacting viewer prepares the HD photo before selection; assignment reuses it and preserves points',async t=>{
  const {room,options}=fixture(t);let requests=0;
  options.portraits.get=async urls=>urls[0].includes('1080')?'large-image':'small-image';
  options.portraits.info=image=>image==='large-image'?{width:1080,height:1080}:{width:72,height:72};
  room.offline=false;room.profileSources={get:async()=>{requests++;return [{rank:4,urls:['https://p16.tiktokcdn.com/same-asset~1080.png']}];}};
  room.observe(profile('quality'),'chat');await flush();assert.equal(requests,1);assert.equal(room.profiles.get('quality').image,'large-image');
  room.command('assign',{slot:0,id:'quality'});room.state.giftPoints[0]=123;await flush();
  assert.equal(requests,1);assert.equal(room.profiles.get('quality').image,'large-image');assert.equal(scores(room.state)[0].total,123);
});

test('Live remaining-time edits preserve scores, selections and phase, and pause/resume remain available',async t=>{
  const {room,connections}=await configure(t);chat(connections[0],'viewer_a','1');gift(connections[0],'viewer_a');
  const before=JSON.stringify([room.state.slots,room.state.votes,room.state.giftPoints,room.state.runId]);
  assert.equal(room.command('remaining-time',{seconds:17}).ok,true);
  assert.ok(Math.abs(room.state.endsAt-Date.now()-17000)<100);assert.equal(room.state.phase,'running');
  assert.equal(JSON.stringify([room.state.slots,room.state.votes,room.state.giftPoints,room.state.runId]),before);
  room.command('pause');room.command('remaining-time',{seconds:29});assert.equal(room.state.remainingMs,29000);assert.equal(room.state.phase,'paused');
  room.command('pause');assert.equal(room.state.phase,'running');assert.deepEqual(scores(room.state).map(s=>s.total),[50,0,0,0]);
  room.command('finish');assert.equal(room.command('remaining-time',{seconds:20}).ok,false);
});

test('Gift senders are listed even without a vote or during pause; terminal duplicates survive a restart',async t=>{
  const {room,connections,options}=await configure(t),c=connections[0];room.command('pause');
  const event={giftType:1,repeatEnd:true,repeatCount:20,groupId:'gift-list-1',common:{msgId:'gift-list-msg'}};
  gift(c,'gifter','5303',{...event,repeatEnd:false});assert.equal(room.profiles.has('gifter'),false);
  gift(c,'gifter','5303',event);gift(c,'gifter','5303',{...event,common:{msgId:'gift-list-replayed'}});
  assert.equal(room.profiles.get('gifter').giftCount,20);assert.equal(room.profiles.get('gifter').coinTotal,1000);
  assert.deepEqual(peopleInGroup([...room.profiles.values()],'live','gift').map(p=>p.id),['gifter']);
  assert.deepEqual(scores(room.state).map(s=>s.total),[0,0,0,0]);room.flush();
  const restored=new ContestRoom(options);t.after(()=>restored.close());await restored.live.start('host');
  restored.receive('gift',{...profile('gifter'),giftId:'5303',diamondCount:50,...event});
  assert.equal(restored.profiles.get('gifter').coinTotal,1000);
});

test('Background HD work is bounded and selected profiles jump ahead of queued viewers',async t=>{
  const {room}=fixture(t),pending=new Map(),started=[];room.offline=false;
  room.profileSources={get:async id=>{started.push(id);await new Promise(resolve=>pending.set(id,resolve));return [];}};
  for(let i=0;i<40;i++)room.observe(profile('waiting'+i),'chat');await flush();
  assert.equal(room.upgrades.size,2);assert.equal(started.length,2);assert.ok(room.portraitQueue.length<=24);
  room.command('assign',{slot:0,id:'waiting39'});pending.get('waiting0')();await flush();
  // Empty public metadata falls back to the same provider's rendered lookup.
  pending.get('waiting0')();await flush();assert.equal(started.at(-1),'waiting39');
  room.close();for(const release of pending.values())release();
});

test('Connecting twice to the same active broadcaster does not tear down the working connection',async t=>{
  const {room,connections}=await configure(t);room.command('connect',{username:'@host'});await flush();assert.equal(connections.length,1);assert.equal(room.liveStatus.status,'connected');
});
test('The widget exposes selected names while keeping voter choices and private connection metadata private',async t=>{
  const {room,connections}=await configure(t);chat(connections[0],'viewer_a','1');gift(connections[0],'viewer_a');
  const snapshot=room.publicSnapshot(),{giftReceipts,...board}=snapshot,serialized=JSON.stringify(board);
  assert.equal('votes' in snapshot.state,false);assert.equal('live' in snapshot,false);
  assert.equal(serialized.includes('viewer_a'),false);assert.equal(snapshot.profiles[0].name,'person1');assert.equal(snapshot.profiles[0].username,'person1');
  assert.equal(giftReceipts[0].sender,'viewer_a');assert.equal(giftReceipts[0].target,'person1');
  assert.equal(Object.hasOwn(giftReceipts[0],'userId'),false);assert.equal(Object.hasOwn(giftReceipts[0],'image'),false);
  assert.deepEqual(snapshot.state.totals.map(s=>s.total),[50,0,0,0]);
});

test('Gift receipts include every distinct terminal event in a burst, with the correct sender and recipient',async t=>{
  const {room,connections}=await configure(t),c=connections[0];chat(c,'viewer_a','1');chat(c,'viewer_b','4');
  gift(c,'viewer_a','5303',{common:{msgId:'receipt-a'},repeatCount:2});
  gift(c,'viewer_b','7168',{common:{msgId:'receipt-b'}});
  gift(c,'viewer_a','5303',{common:{msgId:'receipt-a'},repeatCount:2});
  gift(c,'viewer_a','5303',{giftType:1,repeatEnd:false,repeatCount:2,groupId:'receipt-combo'});
  gift(c,'viewer_a','5303',{giftType:1,repeatEnd:true,repeatCount:3,groupId:'receipt-combo'});
  gift(c,'viewer_a','5303',{giftType:1,repeatEnd:true,repeatCount:3,groupId:'receipt-combo'});
  assert.deepEqual(room.receipts().map(e=>[e.sender,e.slot,e.target,e.repeat,e.points]),[['viewer_a',0,'person1',2,100],['viewer_b',3,'person4',1,500],['viewer_a',0,'person1',3,150]]);
  assert.equal(new Set(room.receipts().map(e=>e.id)).size,3);
  assert.equal(room.publicSnapshot().giftReceipts.length,3);
});

test('Unscored gifts notify honestly without assigning random points; receipts expire and never replay after restart',async t=>{
  const {room,connections,options}=await configure(t),c=connections[0];
  gift(c,'no_choice');assert.equal(room.receipts().at(-1).status,'no-choice');assert.equal(room.receipts().at(-1).slot,null);
  chat(c,'viewer_a','2');room.command('pause');gift(c,'viewer_a');
  assert.equal(room.receipts().at(-1).status,'paused');assert.equal(room.receipts().at(-1).points,0);assert.equal(room.receipts().at(-1).target,'person2');
  assert.equal(scores(room.state)[1].total,0);
  room.giftReceipts[0].at=Date.now()-21000;assert.equal(room.receipts().length,1);
  room.command('gift-feedback',{enabled:false,volume:0.23,bubbles:false});room.flush();
  const saved=JSON.parse(fs.readFileSync(path.join(options.folder,options.id+'.json'),'utf8'));assert.equal(Object.hasOwn(saved,'giftReceipts'),false);
  const restored=new ContestRoom(options);t.after(()=>restored.close());assert.deepEqual(restored.receipts(),[]);
  assert.equal(restored.presentation().giftSoundEnabled,false);assert.equal(restored.presentation().giftVolume,0.23);assert.equal(restored.presentation().giftBubbles,false);
});

test('Gift notification memory stays bounded and repeated test deliveries never duplicate bubbles',async t=>{
  const {room,connections}=await configure(t),c=connections[0];chat(c,'viewer_a','1');
  const event={user:'viewer_a',giftId:'5655',id:'same-test-receipt'};
  room.command('gift',event);room.command('gift',event);assert.equal(room.receipts().length,1);
  for(let i=0;i<110;i++)gift(c,'viewer_a','5655',{common:{msgId:'bounded-'+i}});
  assert.equal(room.receipts().length,96);
});

test('Frame selection is validated, persisted, shared with the widget and never resets live points or photos',async t=>{
  const {room,options,connections}=await configure(t);chat(connections[0],'viewer_a','2');gift(connections[0],'viewer_a');
  const before={slots:[...room.state.slots],points:[...room.state.giftPoints],run:room.state.runId,endsAt:room.state.endsAt,photos:[...room.profiles].map(([id,p])=>[id,p.image])};
  for(const id of ['pearl','titan','deco','tikmng']){assert.equal(room.command('frame-style',{id}).ok,true);assert.equal(room.publicSnapshot().state.frameStyle,id);}
  assert.equal(room.command('frame-style',{id:'../../secret'}).ok,false);
  assert.deepEqual(room.state.slots,before.slots);assert.deepEqual(room.state.giftPoints,before.points);assert.equal(room.state.endsAt,before.endsAt);assert.equal(room.state.runId,before.run);
  assert.deepEqual([...room.profiles].map(([id,p])=>[id,p.image]),before.photos);
  room.flush();const restored=new ContestRoom(options);t.after(()=>restored.close());assert.equal(restored.state.frameStyle,'tikmng');
});
test('A restart preserves selected profiles, votes and gifts and pauses the running timer',async t=>{
  const {room,connections,options}=await configure(t);chat(connections[0],'viewer_a','3');gift(connections[0],'viewer_a','7168');room.flush();
  const file=path.join(options.folder,options.id+'.json'),legacy=JSON.parse(fs.readFileSync(file,'utf8'));
  legacy.state.allGifts=false;legacy.state.gifts=[{id:'5303',points:999}];fs.writeFileSync(file,JSON.stringify(legacy));
  const restored=new ContestRoom(options);t.after(()=>restored.close());
  assert.deepEqual(restored.state.slots,room.state.slots);assert.equal(restored.state.phase,'paused');assert.equal(scores(restored.state)[2].total,500);
  assert.equal(Object.hasOwn(restored.state,'allGifts'),false);assert.equal(Object.hasOwn(restored.state,'gifts'),false);
  assert.equal(restored.command('toggle').ok,true);assert.equal(restored.state.phase,'running');
});
test('Two-player rounds reject third/fourth choices; pause blocks real chat and real gifts',async t=>{
  const {room,connections}=await configure(t),c=connections[0];room.command('finish');room.command('mode',{mode:2});room.command('toggle');
  chat(c,'viewer_a','3');gift(c,'viewer_a','7168');assert.equal(scores(room.state)[2].total,0);
  chat(c,'viewer_a','2');room.command('toggle');gift(c,'viewer_a','7168');assert.equal(scores(room.state)[1].total,0);
});
test('Local HTTP rejects foreign origins and state replacement; commands use server-owned scores',async t=>{
  const folder=fs.mkdtempSync(path.join(qa,'host-test-'));
  const host=await createHost({port:0,record:false,dataDir:folder,offline:true});await host.listen();t.after(()=>host.close());
  const base='http://127.0.0.1:'+host.port,id=randomUUID(),endpoint=base+'/api/sessions/'+id;
  assert.equal((await fetch(base+'/api/health')).status,200);
  assert.equal((await fetch(endpoint+'/state',{headers:{Origin:'https://evil.invalid'}})).status,403);
  assert.equal((await fetch(endpoint+'/state',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'})).status,405);
  const result=await (await fetch(endpoint+'/commands',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'examples'})})).json();
  assert.equal(result.result.ok,true);assert.equal(result.snapshot.profiles.length,8);
  assert.equal((await fetch(base+'/tikmng/media/poll?room='+id)).status,200);
});
test('Changing minutes to zero clamps to ten seconds instead of restoring two minutes',t=>{
  const {room}=fixture(t);assert.equal(room.command('duration',{seconds:0}).ok,true);assert.equal(room.state.duration,10);
  room.command('duration',{seconds:130});assert.equal(room.state.duration,130);
});

test('The shared VS source upgrades selected portraits without resetting scores and is never overwritten by thumbnails',async t=>{
  const {room,options}=fixture(t);let calls=0;
  options.portraits.info=image=>image==='vs-photo'?{width:1080,height:1080}:{width:72,height:72};options.portraits.import=()=> 'vs-photo';
  room.profiles.set('quality',{id:'quality',name:'Quality',image:'small-photo',source:'live',imageWidth:72,imageHeight:72});
  room.vsPortraits={get:async()=>{calls++;return {bytes:Buffer.from('original bytes'),width:1080,height:1080,source:'vs-service',url:'https://p16.tiktokcdn.com/shared~1080.png'};}};
  room.offline=false;room.command('assign',{slot:0,id:'quality'});room.state.giftPoints[0]=321;await flush();
  assert.equal(calls,1);assert.equal(room.profiles.get('quality').image,'vs-photo');assert.equal(room.profiles.get('quality').imageSource,'vs-service');assert.equal(scores(room.state)[0].total,321);
  room.observe({user:{uniqueId:'quality',avatarThumb:{urlList:['https://p16.tiktokcdn.com/shared~72.png']}}},'chat');await flush();assert.equal(room.profiles.get('quality').image,'vs-photo');
});
test('A selected low-resolution portrait is retried after restart; uploaded originals remain untouched',async t=>{
  const {room}=fixture(t);let calls=0;
  room.offline=false;room.profiles.set('quality',{id:'quality',name:'Quality',image:'small-photo',source:'live',imageWidth:72,imageHeight:72});room.state.slots[0]='quality';room.vsPortraits={get:async()=>{calls++;return null;}};
  room.tick();room.tick();await flush();assert.equal(calls,1);room.tick();assert.equal(calls,1);
  room.portraitRetry.clear();room.profiles.get('quality').photoOverride=true;room.tick();assert.equal(calls,1);
});


test('Live likes use per-viewer deltas, selection only, configured thresholds and replay-safe restart',async t=>{
 const {room,connections,options}=await configure(t),c=connections[0];
 chat(c,'viewer_a','1');assert.equal(scores(room.state)[0].total,0);
 const like=(count,id)=>c.emit('like',{...profile('viewer_a'),likeCount:count,totalLikeCount:999999,common:{msgId:id}});
 like(99,'like-a');like(99,'like-a');like(1,'like-b');assert.equal(scores(room.state)[0].total,1);
 room.command('like-settings',{likesPerFps:5,fpsPerReward:2});like(12,'like-c');assert.equal(scores(room.state)[0].total,5);
 room.flush();room.close();const restored=new ContestRoom(options);t.after(()=>restored.close());
 assert.equal(scores(restored.state)[0].total,5);assert.equal(restored.state.likeRemainders.viewer_a,2);
 assert.deepEqual(restored.engagement(),{likesPerFps:5,fpsPerReward:2});
 await restored.live.start('host');restored.command('toggle');restored.receive('like',{...profile('viewer_a'),likeCount:12,common:{msgId:'like-c'}});
 assert.equal(scores(restored.state)[0].total,5);
 assert.equal(room.command('like-settings',{likesPerFps:0,fpsPerReward:1}).ok,false);
});

test('Top awards once per finished round, survives restart/next round and retains removed participants',async t=>{
 const {room,connections,options}=await configure(t),c=connections[0];chat(c,'viewer_a','1');gift(c,'viewer_a');
 room.command('finish');room.tick();room.command('finish');assert.equal(room.snapshot().top.rows[0].wins,1);
 room.flush();room.close();const restored=new ContestRoom(options);t.after(()=>restored.close());restored.tick();assert.equal(restored.snapshot().top.rows[0].wins,1);
 restored.command('toggle');assert.equal(restored.state.phase,'idle');assert.equal(restored.snapshot().top.rows[0].wins,1);
 restored.profiles.delete('person1');assert.equal(restored.publicSnapshot().top.rows[0].name,'person1');
 assert.equal(restored.command('top-add',{id:'person1'}).ok,true);assert.equal(restored.snapshot().top.rows[0].wins,2);
 restored.command('top-limit',{limit:3});restored.flush();assert.equal(restored.snapshot().top.limit,3);
 restored.command('top-remove',{id:'person1'});assert.equal(restored.snapshot().top.rows.length,0);
 restored.command('top-add',{id:'person2'});restored.command('top-reset');assert.equal(restored.snapshot().top.rows.length,0);
});

test('Zero FPS and synthetic test rounds do not pollute the durable Top; ties award each real winner once',async t=>{
 const {room,connections}=await configure(t),c=connections[0];chat(c,'viewer_a','1');room.command('finish');assert.equal(room.snapshot().top.rows.length,0);
 room.command('reset');room.command('toggle');chat(c,'viewer_a','1');chat(c,'viewer_b','2');gift(c,'viewer_a');gift(c,'viewer_b');room.command('finish');
 assert.deepEqual(room.snapshot().top.rows.map(r=>[r.id,r.wins]),[['person1',1],['person2',1]]);
 room.command('reset');room.command('toggle');room.command('vote',{user:'tester',text:'1'});room.command('gift',{user:'tester',giftId:'5303'});room.command('finish');
 assert.equal(room.snapshot().top.rows.find(r=>r.id==='person1').wins,1);
 room.offline=false;assert.equal(room.command('examples').ok,false);assert.equal(room.command('vote',{user:'test',text:'1'}).ok,false);
});

test('Version 2 saves migrate without losing settings; corrupt Top data fails safely',t=>{
 const {room,options}=fixture(t);room.flush();room.close();const file=path.join(options.folder,options.id+'.json');
 const saved=JSON.parse(fs.readFileSync(file,'utf8'));saved.version=2;saved.settings.soundVolume=0.23;delete saved.top;
 fs.writeFileSync(file,JSON.stringify(saved));const migrated=new ContestRoom(options);t.after(()=>migrated.close());
 assert.equal(migrated.presentation().soundVolume,0.23);assert.deepEqual(migrated.snapshot().top,{rows:[],limit:10});
 migrated.flush();const next=JSON.parse(fs.readFileSync(file,'utf8'));assert.equal(next.version,4);assert.equal(next.state.scoringMode,'normal');
 next.top={schema:1,rows:[{id:'bad',wins:-1},{id:'valid',wins:3,name:'Valid',image:'https://evil.invalid'}],awarded:['old'],limit:999};
 fs.writeFileSync(file,JSON.stringify(next));const repaired=new ContestRoom(options);t.after(()=>repaired.close());assert.equal(repaired.top.rows.size,1);assert.equal(repaired.top.rows.get('valid').image,'');assert.equal(repaired.top.limit,10);
});
