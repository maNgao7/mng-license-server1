import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const require=createRequire(import.meta.url);
const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {createProfileDuelOverlay}=require('./fixtures/launcher-8.0.2/lib/profile-duel-overlay.cjs');
const runtime=process.env.PROFILE_DUEL_PACKAGE_ROOT ? pathToFileURL(process.env.PROFILE_DUEL_PACKAGE_ROOT.replace(/\\/g,'/')+'/') : new URL('../',import.meta.url);
const { createLauncherServer }=await import(new URL('src/server.mjs',runtime));
const directory=runtime.pathname.replace(/^\/([A-Za-z]:)/,'$1');
const portrait=fs.readFileSync(new URL('web/gifts/5655.png',runtime));

test('separate HTTPS-shaped profile/bar views share one round, preserve colors and animate only the leading lion',async t=>{
 let receive,subscriptions=0,live={status:'disconnected',username:'host'};
 const server=await createLauncherServer({channel:'host',autoSelectOwner:false,getLiveStatus:()=>live,
  subscribeSharedEvents:listener=>{subscriptions++;receive=listener;return()=>{}},
  getParticipants:()=>[{username:'alice',observed:true,gifted:true,coins:5},{username:'bob',observed:true,commented:true,totalLikes:10}],
  getPortrait:()=>portrait,getCachedProfile:username=>({username,avatarUrl:'./api/portrait?username='+username}),
  getBroadcastURL:()=> 'https://example.test/widget/view/profile-duel?channel=host&key=read_only_test_key'
 });t.after(()=>server.close());
 const overlay=createProfileDuelOverlay({directory,host:server,getPortraitPath:()=>'/widget/gift-assets/portrait-11111111-1111-4111-8111-111111111111.png'});
 const relay=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://localhost');
  if(url.pathname==='/api/widget/state'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(overlay.snapshot('host')))}
  if(url.pathname.startsWith('/widget/gift-assets/')){res.setHeader('Content-Type','image/png');return res.end(portrait)}
  res.setHeader('Content-Type','text/html');res.end(overlay.document);
 });await new Promise(r=>relay.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>relay.close(r)));
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:1000,height:760},permissions:['clipboard-read','clipboard-write']});
 const control=await context.newPage();await control.goto(server.controlUrl);
 const frame=control.frameLocator('.preview-frame iframe');
 await frame.locator('[aria-label="Sol oyuncu seç"]').click();
 await control.locator('[data-person="alice"]').waitFor();
 assert.equal(await control.locator('.picker-search').count(),0);
 assert.equal(await control.locator('.picker-copy').count(),0);
 await control.locator('[data-group="gift"]').click();
 assert.equal(await control.locator('.picker-person').count(),0);
 assert.match(await control.locator('.picker-empty').innerText(),/aktif yayına/);
 await control.locator('[data-group="all"]').click();await control.locator('[data-person="alice"]').click();
 await frame.locator('[aria-label="Sağ oyuncu seç"]').click();await control.locator('[data-person="bob"]').click();
 assert.equal(await frame.locator('.user-handle:visible').count(),0);
 live={status:'connected',username:'host',roomId:'room-1'};
 await frame.locator('[aria-label="Sol oyuncu seç"]').click();await control.locator('[data-group="gift"]').click();
 await control.locator('[data-person="alice"]').waitFor();await control.locator('.picker-close').click();
 await control.locator('#copy-url').click();
 const profileLink=new URL(await control.evaluate(()=>navigator.clipboard.readText()));assert.equal(profileLink.searchParams.get('view'),'profiles');assert.equal(profileLink.searchParams.get('key'),'read_only_test_key');
 await control.locator('#copy-bar-url').click();assert.equal(new URL(await control.evaluate(()=>navigator.clipboard.readText())).searchParams.get('view'),'bar');
 const base=`http://127.0.0.1:${relay.address().port}`;
 const profiles=await context.newPage(),bar=await context.newPage();
 await profiles.setViewportSize({width:640,height:300});await bar.setViewportSize({width:640,height:110});
 await profiles.goto(base+'/widget/view/profile-duel?view=profiles&key=read_only_test_key');
 await bar.goto(base+'/widget/view/profile-duel?view=bar&key=read_only_test_key');
 await profiles.locator('.duel-stage[data-broadcast-view="profiles"][data-left-player][data-right-player]').waitFor();
 await bar.locator('.duel-stage[data-broadcast-view="bar"][data-left-player][data-right-player]').waitFor();
 assert.equal(await profiles.locator('.player-caption:visible').count(),0);assert.equal(await profiles.locator('.duel-balance:visible').count(),0);
 assert.equal(await bar.locator('.duelist:visible').count(),0);assert.equal(await bar.locator('.balance-lion:visible').count(),2);
 assert.equal(await profiles.locator('.profile-dialog').count(),0);
 await control.locator('#duration').fill('60');await control.locator('#start-round').click();
 const event={eventId:'split-gift',giftId:'5655',giftType:1,repeatEnd:true,repeatCount:3,coins:3,username:'sender'};
 receive('gift',event,{source:'live',channel:'host'});receive('gift',event,{source:'live',channel:'host'});
 await bar.waitForFunction(()=>document.querySelector('.balance-left').textContent==='3');
 assert.deepEqual(server.getBroadcastState().scores,{left:3,right:0});assert.equal(subscriptions,1);
 const style=await bar.evaluate(()=>({leftColor:getComputedStyle(document.querySelector('.duel-stage')).getPropertyValue('--bar-red').trim(),rightColor:getComputedStyle(document.querySelector('.duel-stage')).getPropertyValue('--bar-green').trim(),leftFlame:getComputedStyle(document.querySelector('.lion-left .lion-fire')).opacity,rightFlame:getComputedStyle(document.querySelector('.lion-right .lion-fire')).opacity,text:document.body.innerText}));
 assert.equal(style.leftColor,'#ef4b57');assert.equal(style.rightColor,'#39d887');assert.ok(Number(style.leftFlame)>.5);assert.equal(style.rightFlame,'0');assert.doesNotMatch(style.text,/FPS|puan|alice|bob/i);
 receive('gift',{...event,eventId:'right-first',giftId:'5269',repeatCount:2,coins:2},{source:'live',channel:'host'});
 await bar.waitForFunction(()=>document.querySelector('.balance-right').textContent==='2');
 await bar.waitForFunction(()=>Math.abs(document.querySelector('.balance-rail i').getBoundingClientRect().width/document.querySelector('.balance-rail').getBoundingClientRect().width-.6)<.015);
 fs.mkdirSync(new URL('./artifacts/',import.meta.url),{recursive:true});
 await bar.screenshot({path:new URL('./artifacts/bar-widget-0513.png',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1'),omitBackground:true});
 await profiles.screenshot({path:new URL('./artifacts/profile-widget-0513.png',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1'),omitBackground:true});
 await control.locator('#pause-round').click();
 await bar.waitForFunction(()=>document.querySelector('.duel-stage').dataset.phase==='paused');
 assert.equal(await bar.locator('.lion-left .lion-fire').evaluate(e=>getComputedStyle(e).opacity),'0');
 live={status:'disconnected',username:'host'};
 await control.locator('#reset-round').click();await frame.locator('[aria-label="Sol oyuncu seç"]').click();await control.locator('[data-group="gift"]').click();
 await control.locator('.picker-empty').waitFor();assert.equal(await control.locator('.picker-person').count(),0);
 await control.locator('[data-group="all"]').click();assert.ok(await control.locator('.picker-person').count()>=2);
});
