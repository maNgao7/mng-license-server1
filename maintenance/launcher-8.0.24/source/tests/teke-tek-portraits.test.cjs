'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createTekeTekPortraits}=require('../lib/teke-tek-portraits.cjs');
const {selectedPortraitCache}=require('../lib/selected-portrait-cache.cjs');
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve};};
const tick=()=>new Promise(r=>setImmediate(r));
function fixture(read) {
  const calls=[],applied=[],people=new Map(),identities=new Map();
  const cache={lookup:name=>people.get(name)||{username:name,avatarWidth:72,avatar:'small'},
    hasFreshOriginal:name=>(people.get(name)?.avatarWidth||0)>=512,
    observationIdentity:name=>identities.get(name)||'',prioritizeOriginals:()=>{},
    async applyOriginals(name,groups,options){if(!groups.length)return false;applied.push({name,groups,selected:options.selectedPortrait()});people.set(name,{username:name,avatar:'hd',avatarWidth:1080});return true;}};
  const engine={ProfileSources:class{get(name){calls.push(name);return read(name);}close(){}}};
  const service=createTekeTekPortraits({cache,engine});
  return {service,cache,calls,applied,identities,people};
}
const group=name=>[{rank:4,urls:['https://p16.tiktokcdn.com/tos-avt/'+name+'~large.jpg']}];
test('selected match portraits start while visible requests are blocked and keep small images immediately',async t=>{
  const blocked=deferred(),f=fixture(name=>name.startsWith('visible')?blocked.promise:Promise.resolve(group(name)));
  t.after(()=>{blocked.resolve([]);f.service.close();});
  for(let i=0;i<40;i++)f.service.lookup('visible'+i,{visiblePortrait:true});
  assert.equal(f.service.lookup('alice',{selectedPortrait:true,matchPortrait:true}).avatar,'small');
  f.service.lookup('bob',{selectedPortrait:true,matchPortrait:true});
  await Promise.all([f.service.idle('alice'),f.service.idle('bob')]);
  assert.deepEqual(f.calls.slice(0,3),['visible0','alice','bob']);
  assert.equal(f.cache.lookup('alice').avatarWidth,1080);
  assert.equal(f.applied.every(row=>row.selected),true);
});
test('repeated polling and cached reads do not repeat original lookups',async t=>{
  const f=fixture(name=>Promise.resolve(group(name)));t.after(()=>f.service.close());
  f.service.lookup('@Alice',{selectedPortrait:true});await f.service.idle('alice');
  for(let i=0;i<100;i++){f.service.lookup('alice',{selectedPortrait:true});f.service.lookup('bob',{cacheOnly:true});}
  assert.deepEqual(f.calls,['alice']);assert.equal(f.applied.length,1);
});
test('a newly selected failed visible lookup bypasses the ordinary retry cooldown',async t=>{
  let ready=false;const f=fixture(name=>Promise.resolve(ready?group(name):[]));t.after(()=>f.service.close());
  f.service.lookup('alice',{visiblePortrait:true});await f.service.idle('alice');
  ready=true;f.service.lookup('alice',{selectedPortrait:true});await f.service.idle('alice');
  assert.deepEqual(f.calls,['alice','alice']);
  assert.equal(f.cache.lookup('alice').avatarWidth,1080);
});
test('a late original cannot overwrite a newly observed different photo',async t=>{
  const d=deferred(),f=fixture(()=>d.promise);t.after(()=>f.service.close());
  f.service.lookup('alice',{selectedPortrait:true});f.identities.set('alice','new-photo');
  d.resolve(group('old-photo'));await f.service.idle('alice');assert.equal(f.applied.length,0);
});
test('close cancels queued work without closing the shared portrait cache',async()=>{
  const d=deferred(),f=fixture(()=>d.promise);
  f.service.lookup('one',{visiblePortrait:true});f.service.lookup('two',{visiblePortrait:true});
  const pending=f.service.idle('two');f.service.close();await pending;
  d.resolve(group('one'));await f.service.idle('one');
  assert.deepEqual(f.calls,['one']);assert.equal(f.applied.length,0);
});
test('two selected downloads bypass all three occupied ordinary slots with one request per URL',async()=>{
  class Base {
    constructor(){this.active=0;this.activePriority=0;this.activeNormal=0;this.jobs=[];this.pending=new Map();this.closed=false;this.started=[];this.waiting=[];}
    getOne(url,priority){if(this.pending.has(url.href))return this.pending.get(url.href);const d=deferred();this.pending.set(url.href,d.promise);this.jobs.push({key:url.href,url:url.href,priority,done:d.resolve});this.pump();return d.promise;}
    run(job){this.started.push(job.url);const d=deferred();this.waiting.push(()=>{job.done('ok');d.resolve();});return d.promise;}
  }
  const Cache=selectedPortraitCache(Base),cache=new Cache();
  for(const [url,priority] of [['a',true],['b',true],['c',false],['d',true],['left','selected'],['right','selected']])cache.getOne(new URL('https://p16.tiktokcdn.com/'+url),priority);
  assert.deepEqual(cache.started.map(url=>new URL(url).pathname),['/a','/b','/c','/left','/right']);
  assert.equal(cache.active,5);cache.closed=true;for(const done of cache.waiting)done();await tick();
});
