import test from 'node:test';
import assert from 'node:assert/strict';
import {createDuelState,startRound,pauseRound,applyGift,remainingMs,resetTimer} from '../src/core.mjs';
import {createProfileDuelController} from '../src/launcher-adapter.mjs';
import {createLauncherServer,createPreviewServer} from '../src/server.mjs';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
test('paused timer keeps accepting new gifts exactly once without spending remaining time',()=>{
 const state=createDuelState({owner:{username:'left'},opponent:{username:'right'}});
 startRound(state,{durationSeconds:60,now:1000});pauseRound(state,11000);
 assert.equal(state.phase,'paused');assert.equal(remainingMs(state,999000),50000);
 const gift={eventId:'while-paused',giftId:'5655',coins:5};
 assert.equal(applyGift(state,gift,999000).ok,true);
 assert.equal(applyGift(state,gift,999100).duplicate,true);
 assert.equal(applyGift(state,{eventId:'new-while-paused',giftId:'5269',coins:7},999200).ok,true);
 assert.deepEqual(state.scores,{left:5,right:7});assert.equal(remainingMs(state,999300),50000);
 pauseRound(state,999500);assert.equal(remainingMs(state,999500),50000);
 assert.equal(applyGift(state,gift,999501).duplicate,true);
});
test('every new gift keeps filling the paused bar, including five and then one hundred deliveries',()=>{
 const state=createDuelState({owner:{username:'left'},opponent:{username:'right'}});
 startRound(state,{durationSeconds:60,now:1000});pauseRound(state,11000);
 for(let i=1;i<=100;i++){
  const gift={eventId:'continuous-paused-'+i,giftId:'5655',coins:1};
  assert.equal(applyGift(state,gift,900000+i).ok,true);
  assert.equal(applyGift(state,gift,900000+i).duplicate,true);
  assert.equal(state.scores.left,i);assert.equal(remainingMs(state,999999),50000);
  if(i===5)assert.equal(state.scores.left,5);
 }
 assert.equal(state.scores.left,100);
});
test('clock reset preserves scores, profiles, gifts and replay protection in paused and running states',()=>{
 const state=createDuelState({owner:{username:'left'},opponent:{username:'right'}});
 startRound(state,{durationSeconds:60,now:1000});const gift={eventId:'kept',giftId:'5655',coins:8};applyGift(state,gift,2000);
 const profiles=[state.owner,state.opponent],settings=state.giftConfig;
 pauseRound(state,11000);resetTimer(state,{durationSeconds:90,now:900000});
 assert.equal(state.phase,'paused');assert.equal(remainingMs(state,999000),90000);
 assert.deepEqual(state.scores,{left:8,right:0});assert.deepEqual([state.owner,state.opponent],profiles);assert.deepEqual(state.giftConfig,settings);assert.equal(applyGift(state,gift,999000).duplicate,true);
 pauseRound(state,999000);resetTimer(state,{now:1000000});assert.equal(state.phase,'running');assert.equal(remainingMs(state,1001000),89000);assert.deepEqual(state.scores,{left:8,right:0});
});
test('launcher shared feed keeps scoring while paused without a second LIVE subscription',()=>{
 let receive,now=1000,subscriptions=0;
 const c=createProfileDuelController({channel:'host',now:()=>now,subscribe:fn=>{subscriptions++;receive=fn;return()=>{}}});
 try{c.chooseOpponent({username:'guest'});c.start(60);now=5000;c.pause();
 const packet={type:'gift',eventId:'paused-live',username:'viewer',giftId:'5269',coins:20};receive(packet);receive(packet);now=999000;
 assert.equal(c.snapshot().remainingMs,56000);assert.deepEqual(c.snapshot().scores,{left:0,right:20});c.resetTimer(120);assert.equal(c.snapshot().remainingMs,120000);assert.deepEqual(c.snapshot().scores,{left:0,right:20});assert.equal(subscriptions,1);
 }finally{c.close();}
});
test('both timer reset buttons preserve paused scores through their authenticated server paths',async t=>{
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});t.after(()=>browser.close());
 for(const mode of ['preview','launcher'])await t.test(mode,async t=>{
  let receive;const host=mode==='preview'?await createPreviewServer({port:0}):await createLauncherServer({channel:'host',subscribeSharedEvents:fn=>{receive=fn;return()=>{}}});t.after(()=>host.close());
  const key=mode==='launcher'?new URL(host.controlUrl).searchParams.get('key'):'';
  const post=(route,body={})=>fetch(host.baseUrl+route+(mode==='launcher'?'?key='+key:''),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(mode==='preview')assert.equal((await post('/api/preview/start',{owner:{username:'host'},opponent:{username:'guest'},durationSeconds:60})).status,200);
  else {await post('/api/live/player',{side:'right',username:'guest'});assert.equal((await post('/api/live/start',{opponent:'guest',durationSeconds:60})).status,200);}
  await post('/api/'+(mode==='launcher'?'live':'preview')+'/pause');
  if(mode==='launcher')receive('gift',{eventId:'paused-browser',username:'viewer',giftId:'5655',coins:9},{source:'live',channel:'host'});
  else await post('/api/preview/event',{eventId:'paused-browser',username:'viewer',giftId:'5655',coins:9});
  const page=await browser.newPage({viewport:{width:1100,height:800}});t.after(()=>page.close());await page.goto(mode==='launcher'?host.controlUrl:host.baseUrl);
  await page.locator('#duration').fill('90');await page.locator(mode==='launcher'?'#reset-timer':'#reset-timer-button').click();
  await page.waitForFunction(()=>document.querySelector('#test-result').textContent.includes('Süre sıfırlandı'));
  const state=await fetch(host.baseUrl+'/api/state').then(r=>r.json());assert.equal(state.phase,'paused');assert.equal(state.remainingMs,90000);assert.deepEqual(state.scores,{left:9,right:0});assert.equal(state.owner.username,'host');assert.equal(state.opponent.username,'guest');
  const invalid=await post('/api/'+(mode==='launcher'?'live':'preview')+'/reset-timer',{durationSeconds:0});assert.equal(invalid.status,400);
  if(mode==='launcher'){const denied=await fetch(host.baseUrl+'/api/live/reset-timer',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});assert.equal(denied.status,403);}
 });
});
