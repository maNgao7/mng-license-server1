'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createActions } = require('./lib/actions.cjs');
const { queueChatAction, nativeChatAction, viewerIsActive } = require('./lib/viewer-join.cjs');
const { createPortraitCache, mergeSources } = require('./lib/portraits.cjs');
const { createSenderProfiles } = require('./lib/sender-profiles.cjs');
let active=false, now=Date.now();
const actions=createActions({isViewerActive:()=>active,now:()=>now});
const context={username:'host',roomId:'123',since:now-1000};
const packet=(word,id,user='777')=>({comment:word,common:{roomId:'123',msgId:id,createTime:Math.floor(now/1000)},user:{id:user,uniqueId:'viewer'+user,nickname:'Viewer'}});
const join=(word,id,user)=>actions.prepareChat(packet(word,id,user),context)?.();
const words=[...new Set(['katıl','katil','KATİL','KATIL','Katil','Katıl'].flatMap(word=>[
 word,word.normalize('NFD'),word.toLowerCase(),word.toLocaleLowerCase('tr'),word.toUpperCase(),word.toLocaleUpperCase('tr')]))];
for(const [i,word] of words.entries()){
 const action=join(' '+word+' ','join-'+i,String(1000+i));
 assert.equal(action.action,'viewer_join');assert.equal(action.amount,60);assert.equal(action.level,0);
 assert.equal(nativeChatAction(queueChatAction(action)),'viewer_join');
 assert.equal(action.joinIssuedAtMs,now);assert.equal(join(word,'join-'+i,String(1000+i)),undefined);
 assert.throws(()=>nativeChatAction(queueChatAction({...action,amount:59})));
 assert.throws(()=>nativeChatAction(queueChatAction({...action,level:20})));
}
assert.equal(join('katıl','first').amount,60);
assert.equal(join('katil','native-not-updated'),null,'Bridge lease suppresses another accepted message before native state updates');
now+=59999;assert.equal(join('KATİL','almost-expired'),null);
const restored=createActions({now:()=>now});restored.restore(actions.snapshot());
assert.equal(restored.prepareChat(packet('Katıl','restarted'),context)(),null,'Bridge restart retains active lease');
now++;
assert.equal(restored.prepareChat(packet('katıl','almost-expired'),context),null,'Suppressed messages remain consumed');
assert.equal(restored.prepareChat(packet('katıl','new-after-expiry'),context)().amount,60);
assert.equal(join('katıl','first'),undefined,'Expiry never makes an old event new');
active=true;assert.equal(join('katıl','active-message'),null);
active=false;assert.equal(join('katıl','active-message'),undefined);
assert.equal(join('katıl','after-expiry').action,'viewer_join');
assert.equal(actions.prepareChat({...packet('katıl','history'),isHistory:true},context),null);
assert.equal(actions.prepareChat(packet('katıl','room-mismatch'),{...context,roomId:'456'}),null);
const renamed=packet('katıl','renamed');renamed.user.uniqueId='renamed';
assert.equal(actions.prepareChat(renamed,context)(),null,'Verified ID keeps its lease after rename');
assert.equal(viewerIsActive({helperState:[{username:'Viewer777',seconds:1}]},'viewer777'),true);
assert.equal(viewerIsActive({helperState:[{username:'viewer777',seconds:0}]},'viewer777'),false);
const legacy=actions.snapshot();delete legacy.joinLeases;
assert.doesNotThrow(()=>createActions().restore(legacy));

// Fake only the image decoder and downloader; no network/Electron/native claim.
const image=(edge,label)=>Buffer.from(JSON.stringify({width:edge,height:edge,label}));
const nativeImage={createFromBuffer(bytes){const value=JSON.parse(bytes);return{getSize:()=>value,isEmpty:()=>false,toPNG:()=>bytes};}};
const url=(photo,variant,sign='1')=>`https://p16.tiktokcdn.com/tos-avt-p/${photo}~${variant}.jpeg?sign=${sign}`;
const settle=async()=>{for(let i=0;i<20;i++)await new Promise(setImmediate);};
async function portraits(root){
 let completeHD;const calls=[],small=url('one','72'),large=url('one','1080'),key='a'.repeat(64);
 const read=(k=key,folder=root)=>JSON.parse(fs.readFileSync(path.join(folder,k+'.png')));
 const sources=[{url:large,rank:4},{url:small,rank:1}];
 const cache=createPortraitCache(root,nativeImage,async source=>{calls.push(source);if(source===large)return new Promise(resolve=>{completeHD=resolve;});return image(72,'small');});
 assert.equal(cache.getFor(key,sources),key);await settle();
 assert.equal(calls[0],small);assert.equal(read().width,72,'Small appears while HD is blocked');
 for(let i=0;i<600;i++)cache.observe(String(i).padStart(64,'0'),sources);
 cache.getFor('b'.repeat(64),[{url:url('two','72'),rank:1}]);await settle();
 assert.equal(read('b'.repeat(64)).width,72,'Accepted preview has capacity while HD is blocked');
 assert.equal(calls.length,3,'Audience observations do not occupy accepted portrait slots');
 completeHD(image(1080,'HD'));await settle();assert.equal(read().width,1080,'Original is not reduced to 128px');
 cache.observe(key,[{url:url('one','72','new-signature'),rank:1}]);await settle();assert.equal(read().width,1080);
 const before=fs.readdirSync(path.join(root,'content')).length;
 cache.getFor('c'.repeat(64),[{url:url('other-user','72'),rank:1}]);await settle();
 assert.equal(fs.readdirSync(path.join(root,'content')).length,before,'Identical bytes share SHA-256 content');
 const restarted=createPortraitCache(root,nativeImage,async()=>{throw new Error('Cached HD must remain ready');});
 restarted.getFor(key,sources);await settle();assert.equal(read().width,1080);
 assert.equal(JSON.parse(fs.readFileSync(path.join(root,'content-index.json'))).profiles[key].edge,1080);
 const timers=[];let tries=0;
 const retryRoot=path.join(root,'retry');
 const retry=createPortraitCache(retryRoot,nativeImage,async source=>source.includes('~large')?(++tries===1?image(72,'not-HD'):image(640,'real-HD')):image(72,'fallback'),
  {timers:{setTimeout(fn){timers.push(fn);return timers.length;},clearTimeout(){}}});
 retry.getFor(key,[{url:url('retry','large'),rank:4},{url:url('retry','small'),rank:1}]);await settle();
 assert.equal(tries,1);assert.equal(read(key,retryRoot).width,72);
 timers.shift()();await settle();assert.equal(tries,2);assert.equal(read(key,retryRoot).width,640);
 let releaseOld;const raceRoot=path.join(root,'race');
 const race=createPortraitCache(raceRoot,nativeImage,async source=>source.includes('/old~')?new Promise(resolve=>{releaseOld=resolve;}):image(72,'new-photo'));
 race.getFor(key,[{url:url('old','large'),rank:4}]);await settle();
 race.observe(key,[{url:url('new','small'),rank:1}]);await settle();
 assert.equal(read(key,raceRoot).label,'new-photo','New thumbnail must not wait for an obsolete HD download');
 releaseOld(image(1080,'obsolete'));await settle();
 assert.equal(read(key,raceRoot).label,'new-photo','Stale in-flight HD cannot overwrite a new photo');
 const mirrors=Array.from({length:8},(_,i)=>({url:url('mirror','large',String(i)),rank:4}));
 assert.ok(mergeSources([...mirrors,{url:small,rank:1}]).some(source=>source.url===small));
 const profiles=createSenderProfiles(()=>{});
 const sender=profiles.resolve({username:'viewer',nickname:'Shown',avatarThumb:{urlList:[small]},avatarLarge:{urlList:[large]}},'123');
 assert.match(sender.portraitKey,/^[a-f0-9]{64}$/);assert.equal(profiles.sources(sender.portraitKey).length,2);
 const verified=profiles.resolve({user:{id:'777',uniqueId:'viewer',avatarThumb:{urlList:[small]},avatarLarge:{urlList:[large]}}},'123');
 const sparse=profiles.resolve({user:{uniqueId:'viewer',avatarLarge:{urlList:[url('intruder','large')]}}},'123');
 assert.equal(sparse.portraitKey,verified.portraitKey);assert.equal(sparse.avatarUrl,large);
 assert.equal(profiles.resolve({user:{id:'777',userId:'888',uniqueId:'viewer'}},'123'),null);
 for(let i=0;i<600;i++)profiles.resolve({user:{id:String(2000+i),uniqueId:'audience'+i}},'123');
 const latest=profiles.resolve({user:{id:'9999',uniqueId:'accepted',avatarThumb:{urlList:[small]},avatarLarge:{urlList:[large]}}},'123');
 assert.equal(profiles.sources(latest.portraitKey).length,2,'A full audience cache must retain the next accepted profile candidates');
 race.observe(key,[{url:url('latest','small'),rank:1},{url:url('old','large'),rank:4}]);await settle();
 assert.equal(read(key,raceRoot).label,'new-photo','Stale outbox fallback must not reselect old HD');

 const retained=createSenderProfiles(()=>{}, {isTracked:candidate=>candidate===verified.portraitKey});
 retained.resolve({user:{id:'777',uniqueId:'viewer',nickname:'Accepted',avatarThumb:{urlList:[small]},avatarLarge:{urlList:[large]}}},'123');
 for(let i=0;i<600;i++)retained.resolve({user:{id:String(3000+i),uniqueId:'roster'+i}},'123');
 assert.equal(retained.sources(verified.portraitKey).length,2,'Audience LRU must retain an accepted owner and both image candidates');
 const retainedSparse=retained.resolve({user:{uniqueId:'viewer',nickname:'Unverified',avatarLarge:{urlList:[url('intruder','large')]}}},'123');
 assert.equal(retainedSparse.portraitKey,verified.portraitKey);assert.equal(retainedSparse.nickname,'Accepted');
 assert.equal(retainedSparse.avatarUrl,large);

 // Native waiting owners retain their key after the outgoing action is gone.
 // Even accepting a profile without a photo must survive bridge restart.
 const lateRoot=path.join(root,'late'),lateKey='d'.repeat(64);
 createPortraitCache(lateRoot,nativeImage).getFor(lateKey,[]);
 let lateHD;const lateCalls=[];
 const late=createPortraitCache(lateRoot,nativeImage,async source=>{
  lateCalls.push(source);return source.includes('~large')?new Promise(resolve=>{lateHD=resolve;}):image(72,'late-thumbnail');
 });
 late.observe('e'.repeat(64),[{url:url('audience','small'),rank:1}]);
 late.observe(lateKey,[{url:url('waiting','large'),rank:4},{url:url('waiting','small'),rank:1}]);await settle();
 assert.equal(read(lateKey,lateRoot).label,'late-thumbnail');assert.equal(lateCalls.length,2);
 lateHD(image(768,'late-HD'));await settle();
 assert.equal(read(lateKey,lateRoot).width,768,'Late HD replaces the exact PNG key native already holds');
 assert.equal(fs.readdirSync(lateRoot).some(name=>name.endsWith('.tmp')),false,'Atomic writes leave no staged portrait');
 let staleReads=0;
 const lateRestart=createPortraitCache(lateRoot,nativeImage,async()=>{staleReads++;return image(1080,'stale-outbox');});
 lateRestart.getFor(lateKey,[{url:url('obsolete-waiting','large'),rank:4}],{fallback:true});await settle();
 assert.equal(read(lateKey,lateRoot).label,'late-HD');assert.equal(staleReads,0,'Restored outbox fallback must not roll back a newer verified photo');

 const blockedRoot=path.join(root,'blocked-HD'),downloads=[];
 const blockedHD=createPortraitCache(blockedRoot,nativeImage,async source=>source.includes('~large')
  ?new Promise(resolve=>downloads.push(resolve)):image(72,'arrived-small'));
 blockedHD.getFor(key,[{url:url('same-photo','large'),rank:4}]);await settle();
 blockedHD.observe(key,[{url:url('same-photo','small'),rank:1}]);await settle();
 assert.equal(read(key,blockedRoot).label,'arrived-small','Late thumbnail of the same photo cannot wait behind its blocked HD request');
 assert.equal(downloads.length,2,'Superseded source retains the bounded second attempt');
 downloads[0](image(1080,'superseded'));downloads[1](image(640,'current-HD'));await settle();
 assert.equal(read(key,blockedRoot).label,'current-HD');

 // Old accepted owners observed in a dense list share one background lane.
 // They cannot take the two preview/two HD slots reserved for current work.
 const priorityRoot=path.join(root,'priority'),oldKeys=['1','2','3'].map(x=>x.repeat(64));
 const seed=createPortraitCache(priorityRoot,nativeImage);for(const oldKey of oldKeys)seed.getFor(oldKey,[]);
 const blocked=[],priorityCalls=[];
 const priority=createPortraitCache(priorityRoot,nativeImage,async source=>{
  priorityCalls.push(source);
  if(source.includes('/old-'))return new Promise(resolve=>blocked.push(resolve));
  return image(source.includes('~large')?1080:72,'accepted');
 });
 oldKeys.forEach((oldKey,i)=>priority.observe(oldKey,[{url:url('old-'+i,'large'),rank:4}]));
 priority.getFor(key,[{url:url('active','large'),rank:4},{url:url('active','small'),rank:1}]);await settle();
 assert.equal(read(key,priorityRoot).width,1080,'A blocked roster cannot delay accepted thumbnail or measured HD');
 assert.equal(priorityCalls.length,3,'Only one background download may run alongside selected work');
 for(let i=0;i<oldKeys.length;i++){assert.equal(blocked.length,1);blocked.shift()(image(640,'old'));await settle();}

 const denseRoot=path.join(root,'dense-roster'),savedProfiles={};fs.mkdirSync(denseRoot);
 for(let i=1;i<=600;i++)savedProfiles[String(i).padStart(64,'0')]={identity:'',edge:0,rank:0,sources:[]};
 fs.writeFileSync(path.join(denseRoot,'content-index.json'),JSON.stringify({schema:1,contents:{},profiles:savedProfiles}));
 const dense=createPortraitCache(denseRoot,nativeImage,async source=>{
  if(source.includes('/roster-'))throw new Error('Roster unavailable');
  return image(source.includes('~large')?1080:72,source.includes('/updated~')?'updated-owner':'active-owner');
 });
 dense.getFor(key,[{url:url('active','large'),rank:4},{url:url('active','small'),rank:1}]);await settle();
 for(let i=1;i<=600;i++)dense.observe(String(i).padStart(64,'0'),[{url:url('roster-'+i,'large'),rank:4}]);
 await settle();assert.equal(dense.has(key),true,'Previously accepted roster observations cannot evict a current native owner');
 dense.observe(key,[{url:url('updated','small'),rank:1}]);await settle();
 assert.equal(read(key,denseRoot).label,'updated-owner','The active same-key portrait keeps accepting updates after the roster flood');
}
async function main(){
 const parent=fs.realpathSync(os.tmpdir()),root=fs.mkdtempSync(path.join(parent,'ant-join-check-'));
 try{await portraits(root);}finally{
  if(path.dirname(root)!==parent||!path.basename(root).startsWith('ant-join-check-'))throw new Error('Unexpected cleanup path');
  fs.rmSync(root,{recursive:true,force:true});
 }
 console.log('PASS join: six spellings and Unicode/case normalization; durable 60s lease, expiry/rejoin/replay; native envelope; small-first measured HD, bounded retry, content sharing, stale-photo guard and accepted preview priority. Offline only.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
