import test from 'node:test';
import assert from 'node:assert/strict';
import {createProfileDuelController} from '../src/launcher-adapter.mjs';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import vm from 'node:vm';
import {createRequire} from 'node:module';
import {createLauncherServer} from '../src/server.mjs';
const require=createRequire(import.meta.url),launcher='D:/TikMnG-Korku-Hotfix-20261207/source';

test('a missing HD source never blocks selection and a ready notification upgrades the chosen profile immediately', async t => {
  const width = new Map([['existing',720],['candidate',72]]);
  const url = (name, size) => `/api/portrait?username=${name}&v=${size}`;
  let sourceRequests = 0;
  let notify;
  const lookup = (name, options = {}) => {
    if (options.forceRefresh) sourceRequests++;
    const size = width.get(name) || 0;
    return {username:name, avatarWidth:size, avatarUrl:size ? url(name,size) : ''};
  };
  const host = await createLauncherServer({
    channel:'host', autoSelectOwner:false, subscribeSharedEvents:()=>()=>{},
    getCachedProfile:lookup,
    subscribePortraits:listener=>{notify=listener;return()=>{notify=null;};},
  });
  t.after(() => host.close());
  const key = new URL(host.controlUrl).searchParams.get('key');
  const choose = username => fetch(host.baseUrl+'/api/live/player?key='+key, {
    method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({side:'left',username}),
  });
  assert.equal((await choose('existing')).status,200);
  const selected = await choose('candidate');
  assert.equal(selected.status,200);
  assert.equal((await selected.json()).snapshot.owner.avatarUrl,url('candidate',72));
  assert.equal(sourceRequests,2);
  width.set('candidate',1080);
  notify('candidate');
  assert.equal(host.getBroadcastState().owner.avatarWidth,1080);
  assert.equal(host.getBroadcastState().owner.avatarUrl,url('candidate',1080));
  width.set('candidate',72);
  await new Promise(resolve=>setTimeout(resolve,1100));
  assert.equal(host.getBroadcastState().owner.avatarUrl,url('candidate',1080));
});

test('selected public photos refresh once per minute while the picker is closed, preserving the round',()=>{
 let time=1000,revision='A';const forced=[];
 const controller=createProfileDuelController({channel:'host',now:()=>time,subscribe:()=>()=>{},getProfile:(username,options)=>{
  if(options?.forceRefresh){forced.push(username);revision='B';}
  return {username,avatarUrl:`/api/portrait?username=${username}&v=${revision}`};
 }});
 try{
  controller.choosePlayers({username:'manual_left'},{username:'manual_right'});
  assert(controller.start(120).ok);
  const before=controller.snapshot();
  for(let n=1;n<=59;n++){time+=1000;controller.tick();}
  assert.deepEqual(forced,[]);
  time+=1000;controller.tick();
  assert.deepEqual(forced,['manual_left','manual_right']);
  assert.match(controller.snapshot().owner.avatarUrl,/v=B$/);
  assert.match(controller.snapshot().opponent.avatarUrl,/v=B$/);
  assert.deepEqual(controller.snapshot().scores,before.scores);
  assert.equal(controller.snapshot().phase,'running');
  for(let n=0;n<20;n++){time+=1000;controller.tick();}
  assert.equal(forced.length,2,'ordinary polling does not repeat forced public lookups');
 }finally{controller.close();}
});

test('a new 72px portrait supersedes old HD during a match and its own HD replaces it in both widget feeds', async t => {
  const portrait = (identity, size, revision) => ({ username: 'candidate',
    avatarIdentity: identity, avatarWidth: size,
    avatarUrl: '/api/portrait?username=candidate&v=portrait-' + revision + '-1234-1234-1234-123456789abc.png' });
  const old = portrait('old', 1024, '12345670');
  const small = portrait('new', 72, '12345671');
  const high = portrait('new', 1080, '12345672');
  let current = old, ready;
  const host = await createLauncherServer({ channel: 'host', desktopMode: 'duel', autoSelectOwner: false,
    subscribeSharedEvents: () => () => {}, subscribePortraits(listener) { ready = listener; return () => {}; },
    getCachedProfile: name => name === current.username ? current : null });
  t.after(() => host.close());
  const key = new URL(host.controlUrl).searchParams.get('key');
  const post = async (route, data) => fetch(host.baseUrl + '/api/live/' + route + '?key=' + key, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  assert.equal((await post('player', { side: 'left', username: 'candidate' })).status, 200);
  assert.equal((await post('player', { side: 'right', username: 'opponent' })).status, 200);
  assert.equal((await post('start', { durationSeconds: 30 })).status, 200);
  const before = host.getBroadcastState();
  const view = async url => (await fetch(host.baseUrl + url)).json();
  let previousAsset;
  for (const profile of [old, small, high, portrait('old', 2048, '12345673')]) {
    current = profile;
    ready('candidate');
    const expected = profile.avatarWidth === 2048 ? high : profile;
    const local = await view('/api/state?view=profiles');
    const published = await view('/widget/state?type=post-vs&view=profiles&key=' + key);
    assert.equal(local.owner.avatarUrl, expected.avatarUrl);
    assert.equal(published.owner.avatarWidth, expected.avatarWidth);
    assert.match(published.owner.avatarUrl, /^\/widget\/gift-assets\/postvs-/);
    if (profile.avatarWidth === 2048) assert.equal(published.owner.avatarUrl, previousAsset);
    else if (previousAsset) assert.notEqual(published.owner.avatarUrl, previousAsset);
    previousAsset = published.owner.avatarUrl;
  }
  const after = host.getBroadcastState();
  assert.equal(after.phase, 'running');
  assert.deepEqual(after.voting.points, before.voting.points);
  assert.deepEqual(after.scores, before.scores);
});

test('manual selections remain eligible for photo retries without joining the observed audience',async t=>{
 let revision='A';const forced=[];
 const host=await createLauncherServer({channel:'host',autoSelectOwner:false,subscribeSharedEvents:()=>()=>{},
  getCachedProfile:(username,options)=>{
   if(options?.forceRefresh){forced.push(username);if(forced.length>1)revision='B';}
   return {username,avatarUrl:`/api/portrait?username=${username}&v=${revision}`};
  }});
 t.after(()=>host.close());
 const key=new URL(host.controlUrl).searchParams.get('key');
 const post=async(route,body)=>{
  const response=await fetch(host.baseUrl+route+'?key='+key,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  assert.equal(response.status,200);return response.json();
 };
 await post('/api/live/player',{side:'left',username:'manual_person'});
 const result=await post('/api/portraits',{usernames:['manual_person','unknown_person']});
 assert.equal(result.count,1);
 assert.deepEqual(forced,['manual_person','manual_person']);
 const people=await(await fetch(host.baseUrl+'/api/participants?key='+key)).json();
 assert.equal(people.participants.some(p=>p.username==='manual_person'),false,'manual choice is not a LIVE audience event');
 const end=Date.now()+2500;
 while(!host.getBroadcastState().owner.avatarUrl.endsWith('v=B')&&Date.now()<end)await new Promise(resolve=>setTimeout(resolve,50));
 assert.match(host.getBroadcastState().owner.avatarUrl,/v=B$/);
 assert.deepEqual(host.getBroadcastState().scores,{left:0,right:0});
});
test('typing a manual handle warms its HD portrait before selection without adding it to the audience',
 {timeout:20000},async t=>{
 const forced=[];
 const host=await createLauncherServer({channel:'host',autoSelectOwner:false,subscribeSharedEvents:()=>()=>{},
  getCachedProfile:(username,options)=>{
   if(options?.forceRefresh)forced.push(username);
   return {username,avatarUrl:`/api/portrait?username=${username}&v=hd`};
  }});
 t.after(()=>host.close());
 const browser=await require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright').chromium.launch({
  executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 t.after(()=>browser.close());
 const page=await browser.newPage();await page.goto(host.controlUrl);
 const frame=page.frameLocator('iframe[data-profile-editor]');
 await frame.getByRole('button',{name:'Sol oyuncu seç'}).click();
 const input=page.locator('.picker-manual input[name="username"]');
 const warmRequest=page.waitForRequest(request=>{
  if(!request.url().includes('/api/portraits')||request.method()!=='POST')return false;
  try{return JSON.parse(request.postData()).manualUsername==='ahgreal';}catch{return false;}
 });
 await input.fill('@ahgreal');
 await warmRequest;
 assert.deepEqual(forced,['ahgreal'],'The public photo lookup starts while the user is still in the picker.');
 assert.equal(host.getBroadcastState().owner,null,'Prefetching must not select the profile.');
 const key=new URL(host.controlUrl).searchParams.get('key');
 const audience=await(await fetch(host.baseUrl+'/api/participants?key='+key)).json();
 assert.equal(audience.participants.some(person=>person.username==='ahgreal'),false,'Prefetching must not invent a LIVE audience event.');
 await page.locator('.picker-manual button[type="submit"]').click();
 await frame.locator('.duelist-left[data-username="ahgreal"]').waitFor();
 assert.equal(host.getBroadcastState().owner.username,'ahgreal');
});
test('same-size content revision refreshes selected portraits and broadcast during a round without resetting gifts or scores',()=>{
 let now=10000,receive,revision='A';const snapshots=[];
 const c=createProfileDuelController({channel:'host',now:()=>now,subscribe:fn=>{receive=fn;return ()=>{};},getProfile:username=>({username,nickname:username,avatarUrl:`./api/portrait?username=${username}&v=${revision}`}),onChange:s=>snapshots.push(s)});
 try{c.choosePlayers({username:'alice'},{username:'bob'});assert(c.start(30).ok);receive('gift',{username:'alice',giftId:'5655',eventId:'one',coins:3});
 const before=c.snapshot();revision='B';now+=1001;c.tick();const after=c.snapshot();assert.match(after.owner.avatarUrl,/v=B/);assert.match(after.opponent.avatarUrl,/v=B/);assert.match(snapshots.at(-1).owner.avatarUrl,/v=B/);assert.deepEqual(after.scores,before.scores);assert.deepEqual(after.giftConfig,before.giftConfig);
 receive('gift',{username:'alice',giftId:'5655',eventId:'one',coins:3});assert.deepEqual(c.snapshot().scores,after.scores);
 receive('gift',{username:'alice',giftId:'5655',eventId:'two',coins:3});assert.equal(c.snapshot().scores.left,6);
 }finally{c.close();}
});

test('mounted picker refreshes only visible people BEFORE selection; chosen B reaches open game and broadcast',{timeout:30000},async t=>{
 const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
 const sharp=require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
 const engine=require(launcher+'/lib/portrait-engine.cjs'),{createWidgetPortraits}=require(launcher+'/lib/widget-portraits.cjs');
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'picker-refresh-')),url=id=>`https://p16.tiktokcdn.com/tos-avt/${id}~c5.jpeg?sig=original`;
 const a=await sharp({create:{width:1080,height:1080,channels:3,background:'red'}}).png().toBuffer(),b=await sharp({create:{width:640,height:640,channels:3,background:'blue'}}).png().toBuffer();let current='A',sourceCalls=0;
 const fake={...engine,PortraitCache:class extends engine.PortraitCache{constructor(folder,options){super(folder,{...options,download:async source=>({bytes:source===url('A')?a:b,extension:'png'})});}},ProfileSources:class{async get(){sourceCalls++;return [{rank:4,urls:[url(current)]}];}close(){}},VsPortraits:class{cached(){return null;}async get(){return null;}close(){}}};
 const p=createWidgetPortraits({folder,engine:fake});t.after(()=>{p.close();fs.rmSync(folder,{recursive:true,force:true});});p.observe({username:'alice',avatar:url('A')});await p.idle();
 const main=fs.readFileSync(launcher+'/main.js','utf8'),start=main.indexOf('getProfile:(name,options)=>{'),end=main.indexOf('\n            getPortrait:',start);
 assert(start>0&&end>start,'real Launcher forwards picker options');const getCachedProfile=vm.runInNewContext('('+main.slice(start+'getProfile:'.length,end).trim().replace(/,$/,'')+')',{widgetPortraits:p,path});
 const profiles=Array.from({length:1500},(_,i)=>({username:i?'viewer'+i:'alice',observed:true,commented:true}));
 const host=await createLauncherServer({channel:'host',autoSelectOwner:false,subscribeSharedEvents:()=>()=>{},getParticipants:()=>profiles,getCachedProfile,getPortrait:()=>{const photo=p.row({username:'alice'}).avatar;return photo?fs.readFileSync(p.file(path.basename(photo))):null;}});t.after(()=>host.close());
 const browser=await chromium.launch({channel:'chrome',headless:true});t.after(()=>browser.close());const page=await browser.newPage({viewport:{width:1152,height:760}}),broadcast=await browser.newPage();
 await page.goto(host.controlUrl);await broadcast.goto(host.widgetUrl);const widget=page.frameLocator('iframe[data-profile-editor]');
 const forced=[];page.on('request',r=>{if(r.url().includes('/api/portraits'))forced.push(JSON.parse(r.postData()));});
 current='B';await widget.getByRole('button',{name:'Sol oyuncu seç'}).click();
 await page.waitForFunction(()=>document.querySelector('[data-person="alice"] img')?.naturalWidth===640);
 assert.equal(host.getBroadcastState().owner,null,'B is shown before any selection');assert(sourceCalls<=14,'1500 audience rows do not trigger 1500 lookups');
 assert(forced.length>0);assert(forced.every(r=>r.usernames.length<=12));
 await page.waitForTimeout(1700);
 const requested=forced.flatMap(request=>request.usernames);
 assert.equal(new Set(requested).size,requested.length,'state polling does not rediscover the same visible portrait');
 assert(sourceCalls<=14,'late layout of the visible rows does not trigger bulk lookups');
 await page.locator('[data-person="alice"]').click();await widget.locator('.duelist-left[data-username="alice"]').waitFor();await broadcast.waitForFunction(()=>document.querySelector('#left-avatar')?.naturalWidth===640);
 assert.match(host.getBroadcastState().owner.avatarUrl,/portrait-/);assert.equal(host.getBroadcastState().phase,'idle');
 fs.mkdirSync(new URL('../qa/',import.meta.url),{recursive:true});await broadcast.screenshot({path:new URL('../qa/picker-selected-current-B.png',import.meta.url).pathname.replace(/^\/(?:([A-Z]:))/,'$1')});
});
