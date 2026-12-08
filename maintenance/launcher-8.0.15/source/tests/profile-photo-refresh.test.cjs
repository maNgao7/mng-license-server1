'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createWidgetPortraits}=require('../lib/widget-portraits.cjs');
const engine=require('../lib/portrait-engine.cjs');
const sharp=require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
const tick=()=>new Promise(r=>setImmediate(r));
const url=(id,size=720)=>`https://p16.tiktokcdn.com/tos-avt/${id}~c5_${size}x${size}.jpeg?signature=${size}`;
function fixture(t){
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'avatar-refresh-'));let clock=100000,source=[],hold;
 const photos=new Map(),calls=[];
 const fake={...engine,PortraitCache:class{
  async get(urls){calls.push(urls);if(hold&&urls[0].includes('/A~'))await hold;const identity=urls[0].includes('/B~')?'B':'A';const width=Number(/_(\d+)x/.exec(urls[0])?.[1]||720);const file=`./tikmng/media/file/${identity}-${width}`;photos.set(file,{width,height:width});return file;}
  info(file){return photos.get(file)||{width:0,height:0};}close(){}file(){return '';}
 },ProfileSources:class{async get(){return source;}close(){}},VsPortraits:class{cached(){return null;}async get(){return null;}close(){}}};
 const p=createWidgetPortraits({folder,engine:fake,now:()=>clock});
 t.after(()=>{p.close();fs.rmSync(folder,{recursive:true,force:true});});
 return {p,calls,source:value=>source=value,advance:n=>clock+=n,hold:value=>hold=value};
}
test('same user A HD -> smaller B replaces panel/selected/royal/PK 2/3/4 photos while scores/settings remain',async t=>{
 const f=fixture(t),{p}=f;
 p.observe({username:'alice',avatar:url('A',1080)});await p.idle();
 assert.match(p.lookup('alice').avatar,/A-1080/);
 p.observe({username:'alice',avatar:url('A',72)});await p.idle();assert.match(p.row({username:'alice'}).avatar,/A-1080/,'same asset keeps HD');
 p.observe({username:'alice',avatar:url('B',72)});await p.idle();assert.match(p.lookup('alice').avatar,/B-72/,'new asset wins despite lower resolution');
 for(const count of [2,3,4]){
  const selected={username:'alice',avatarWidth:1080,cachedAvatar:'/widget/gift-assets/portrait-old.png'};
  const state={score:19,settings:{gift:'5655',seconds:123},audience:[selected],topGift:selected,studio:{royalLeaders:{racon:selected},pk:{players:Array(count).fill(selected),scores:[7,9]}}};
  const snapshot=p.snapshot(state);
  assert.match(snapshot.audience[0].avatar,/B-72/);assert.match(snapshot.topGift.avatar,/B-72/);assert.match(snapshot.studio.royalLeaders.racon.avatar,/B-72/);
  assert(snapshot.studio.pk.players.every(row=>row.avatar.includes('B-72')));assert.deepEqual(snapshot.studio.pk.scores,[7,9]);assert.deepEqual(snapshot.settings,state.settings);assert.equal(snapshot.score,19);
 }
});
test('late A download cannot undo B; retired candidates from old state cannot undo B',async t=>{
 const f=fixture(t);let finish;f.hold(new Promise(r=>finish=r));
 f.p.observe({username:'alice',avatar:url('A',1080)});await tick();
 f.p.observe({username:'alice',avatar:url('B',72)});await tick();assert.match(f.p.row({username:'alice'}).avatar,/B-72/);
 finish();await f.p.idle();assert.match(f.p.lookup('alice').avatar,/B-72/);
 f.p.observe({username:'alice',avatar:url('A',1080)});await f.p.idle();assert.match(f.p.row({username:'alice'}).avatar,/B-72/);
});
test('forced refresh replaces fresh A and repeated lookups do not poll per state update',async t=>{
 const f=fixture(t);f.source([{rank:4,urls:[url('A',1080)]}]);f.p.lookup('alice');await f.p.idle();assert.match(f.p.lookup('alice').avatar,/A-1080/);
 f.source([{rank:4,urls:[url('B',72)]}]);f.p.lookup('alice',{forceRefresh:true});await f.p.idle();assert.match(f.p.lookup('alice').avatar,/B-72/);
 const count=f.calls.length;for(let i=0;i<100;i++)f.p.lookup('alice');await f.p.idle();assert.equal(f.calls.length,count);
 f.advance(600001);f.source([]);f.p.lookup('alice');await f.p.idle();assert.match(f.p.lookup('alice').avatar,/B-72/,'lookup failure retains last good');
});
test('source forced refresh bypasses fresh TTL, deduplicates and cools down',async()=>{
 let now=100000,id='A',requests=0;
 const source=new engine.ProfileSources({now:()=>now,fetch:async()=>{requests++;return new Response(`<script id="SIGI_STATE">${JSON.stringify({UserModule:{users:{alice:{uniqueId:'alice',avatarLarger:url(id)}}}})}</script>`,{headers:{'content-type':'text/html'}});}});
 try{
  assert.match((await source.get('alice'))[0].urls[0],/\/A~/);id='B';assert.match((await source.get('alice'))[0].urls[0],/\/A~/);
  const a=source.get('alice',{forceRefresh:true}),b=source.get('alice',{forceRefresh:true});assert.equal(a,b);assert.match((await a)[0].urls[0],/\/B~/);assert.equal(requests,2);
  await source.get('alice',{forceRefresh:true});assert.equal(requests,2);now+=5001;await source.get('alice',{forceRefresh:true});assert.equal(requests,3);
 }finally{source.close();}
});
test('URL cache forced refresh while fresh accepts changed bytes and retains B on errors',async t=>{
 let now=100000,bytes=await sharp({create:{width:1080,height:1080,channels:3,background:'red'}}).png().toBuffer(),calls=0,fail=false;
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'url-refresh-'));
 const cache=new engine.PortraitCache(folder,{now:()=>now,download:async()=>{calls++;if(fail)throw Error('offline');return {bytes,extension:'png'};}});t.after(()=>{cache.close();fs.rmSync(folder,{recursive:true,force:true});});
 const source=url('A'),a=await cache.get([source]);await tick();assert.equal(await cache.get([source]),a);assert.equal(calls,1);
 bytes=await sharp({create:{width:72,height:72,channels:3,background:'blue'}}).png().toBuffer();const b=await cache.get([source],{forceRefresh:true});await tick();assert.notEqual(a,b);assert.equal(cache.info(b).width,72);assert.equal(calls,2);
 await cache.get([source],{forceRefresh:true});assert.equal(calls,2);now+=600001;fail=true;assert.equal(await cache.get([source]),b);assert.equal(calls,3);
});
test('VS owner cache is filtered by current asset, not only username',async t=>{
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'vs-refresh-')),bytes=await sharp({create:{width:720,height:720,channels:3,background:'red'}}).png().toBuffer();
 fs.writeFileSync(path.join(folder,'user_alice.bin'),bytes);fs.writeFileSync(path.join(folder,'user_alice.json'),JSON.stringify({url:url('A',720)}));
 const provider=new engine.VsPortraits({folders:[folder]});t.after(()=>{provider.close();fs.rmSync(folder,{recursive:true,force:true});});
 assert(provider.cached('alice',[url('A',72)]));assert.equal(provider.cached('alice',[url('B',72)]),null);
});

test('race fast-path old async download cannot be tagged with the current identity',async t=>{
 const f=fixture(t);let finish;f.hold(new Promise(r=>finish=r));
 const race=f.p.racePortrait('alice',{avatar:url('A',1080)},{priority:true});await tick();
 f.p.observe({username:'alice',avatar:url('B',72)});await tick();
 assert.match(f.p.row({username:'alice'}).avatar,/B-72/);
 finish();await race;await f.p.idle();assert.match(f.p.row({username:'alice'}).avatar,/B-72/);
});

test('TTL refresh actually discovers a new smaller photo without explicit force',async t=>{
 const f=fixture(t);f.source([{rank:4,urls:[url('A',1080)]}]);f.p.lookup('alice');await f.p.idle();
 f.source([{rank:4,urls:[url('B',72)]}]);f.advance(600001);f.p.lookup('alice');await f.p.idle();
 assert.match(f.p.row({username:'alice'}).avatar,/B-72/);
});

test('fresh forced source permits legitimate A -> B -> A while old-state A stays rejected',async t=>{
 const f=fixture(t);f.p.observe({username:'alice',avatar:url('A',1080)});await f.p.idle();
 f.p.observe({username:'alice',avatar:url('B',72)});await f.p.idle();
 f.p.snapshot({topGift:{username:'alice',avatar:url('A',1080)}});await f.p.idle();assert.match(f.p.row({username:'alice'}).avatar,/B-72/);
 f.source([{rank:4,urls:[url('A',72)]}]);f.p.lookup('alice',{forceRefresh:true});await f.p.idle();assert.match(f.p.row({username:'alice'}).avatar,/A-72/);
 f.p.observe({username:'alice',avatar:url('B',1080)});await f.p.idle();assert.match(f.p.row({username:'alice'}).avatar,/A-72/);
});
test('explicit forced event permits a restored asset; TTL fresh source permits restoration too',async t=>{
 const f=fixture(t);for(const id of ['A','B']){f.p.observe({username:'alice',avatar:url(id,1080)});await f.p.idle();}
 f.p.observe({username:'alice',avatar:url('A',72)},{forceRefresh:true});await f.p.idle();assert.match(f.p.row({username:'alice'}).avatar,/A-72/);
 f.advance(600001);f.source([{rank:4,urls:[url('B',72)]}]);f.p.lookup('alice');await f.p.idle();assert.match(f.p.row({username:'alice'}).avatar,/B-72/);
});
