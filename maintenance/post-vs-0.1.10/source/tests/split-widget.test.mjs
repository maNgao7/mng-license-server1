import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const require=createRequire(import.meta.url);
const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {createProfileDuelOverlay}=require('./fixtures/launcher-8.0.2/lib/profile-duel-overlay.cjs');
const {publicCsp}=await import(process.env.PROFILE_DUEL_RELAY_MODULE?pathToFileURL(process.env.PROFILE_DUEL_RELAY_MODULE):'../../../overlay-relay.js');
const sharp=require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
const legacyCsp="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self'; base-uri 'none'; object-src 'none'";
const runtime=process.env.PROFILE_DUEL_PACKAGE_ROOT ? pathToFileURL(process.env.PROFILE_DUEL_PACKAGE_ROOT.replace(/\\/g,'/')+'/') : new URL('../',import.meta.url);
const { createLauncherServer }=await import(new URL('src/server.mjs',runtime));
const directory=runtime.pathname.replace(/^\/([A-Za-z]:)/,'$1');
const portrait=fs.readFileSync(new URL('web/gifts/5655.png',runtime));
const giftImages=new Map(['5655','5269'].map(id=>[id,fs.readFileSync(new URL(`web/gifts/${id}.png`,runtime))]));

async function assertNoVisibleLabels(surface) {
 const labels='.player-caption:visible, .user-handle:visible, .score-label:visible, .timer-label:visible, .phase-label:visible, #gift-flash:visible, .winner-name:visible, .winner-handle:visible';
 assert.equal(await surface.locator(labels).count(),0,'broadcast and embedded preview must hide identity, FPS and status labels');
 assert.doesNotMatch(await surface.locator('body').innerText(),/alice|bob|FPS|puan|HAZIR|CANLI|DURAKLATILDI|KALAN SÜRE|SÜRE BİTTİ/i);
}

async function assertProfileLayout(surface) {
 assert.equal(await surface.locator('.score:visible, .balance-total:visible, .balance-left:visible, .balance-right:visible').count(),0,'profile view contains no visible score');
 const geometry=await surface.locator('.duel-stage').evaluate(stage=>{
  const rect=selector=>stage.querySelector(selector).getBoundingClientRect().toJSON();
  return {
   stage:stage.getBoundingClientRect().toJSON(),clock:rect('.versus-column'),timer:rect('#timer'),
   radius:getComputedStyle(stage.querySelector('.versus-column')).borderRadius,
   portraits:['left','right'].map(side=>{
    const wrap=stage.querySelector(`.duelist-${side} .portrait-wrap`),image=wrap.querySelector('.portrait');
    return {box:wrap.getBoundingClientRect().toJSON(),frame:getComputedStyle(wrap).borderRadius,image:getComputedStyle(image).borderRadius,loaded:!image.hidden&&image.naturalWidth>0};
   }),
  };
 });
 const {stage,clock,timer,portraits}=geometry;
 assert.ok(portraits.every(item=>item.loaded&&item.frame==='12px'&&item.image==='10px'),JSON.stringify(geometry));
 assert.ok(portraits.every(({box})=>box.width>0&&Math.abs(box.width-box.height)<1&&box.left>=stage.left&&box.right<=stage.right));
 assert.equal(geometry.radius,'50%');assert.ok(Math.abs(clock.width-clock.height)<1&&clock.width>=44);
 assert.ok(Math.abs(clock.left+clock.width/2-stage.left-stage.width/2)<1,'clock stays at the horizontal center');
 assert.ok(portraits.every(({box})=>Math.abs(box.top+box.height/2-clock.top-clock.height/2)<1),'clock stays at the portraits’ vertical center');
 assert.ok(clock.left>=portraits[0].box.right&&clock.right<=portraits[1].box.left,'clock never overlaps either profile');
 assert.ok(timer.left>=clock.left&&timer.right<=clock.right&&timer.top>=clock.top&&timer.bottom<=clock.bottom,'timer fits inside its circle');
}

async function assertSourceBlocks(control) {
 const blocks=await control.locator('.widget-source').evaluateAll(nodes=>nodes.map(node=>{
  const parent=node.parentElement,css=getComputedStyle(parent);
  return {
   box:node.getBoundingClientRect().toJSON(),available:parent.clientWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight),
   heading:node.querySelector('h3')?.innerText,code:node.querySelector('code')?.id,button:node.querySelector('button')?.id,
  };
 }));
 assert.equal(blocks.length,2);assert.match(blocks[0].heading,/profil/i);assert.match(blocks[1].heading,/bar/i);
 assert.deepEqual(blocks.map(({code,button})=>({code,button})),[{code:'widget-url',button:'copy-url'},{code:'bar-widget-url',button:'copy-bar-url'}]);
 assert.ok(blocks.every(({box,available})=>box.width>0&&Math.abs(box.width-available)<2),`each labeled copy block uses the full content width: ${JSON.stringify(blocks)}`);
 assert.ok(blocks[0].box.bottom<=blocks[1].box.top,'copy blocks remain separate rows');
 for(const selector of ['#widget-url','#bar-widget-url','#copy-url','#copy-bar-url']) {
  assert.equal(await control.locator(selector).count(),1,`${selector} must be unique`);
  assert.equal(await control.locator(selector).isVisible(),true,`${selector} must stay visible`);
 }
 const widths=await control.locator('.widget-source code').evaluateAll(nodes=>nodes.map(node=>node.clientWidth));
 assert.ok(widths.every(width=>width>=80),'both addresses have readable space beside their copy controls');
}

async function assertBarLayout(bar) {
 await bar.waitForFunction(()=>[...document.querySelectorAll('.duel-balance img')].length===2&&[...document.querySelectorAll('.duel-balance img')].every(image=>!image.hidden&&image.naturalWidth>0));
 await bar.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
 // Geometry/:visible alone passed even when the remote CSP blocked the sprite.
 // Inspect the actual calm face pixels, separately from the flame/glow.
 for(const face of await bar.locator('.lion-face:visible').all()){
  const png=await face.screenshot({omitBackground:true,animations:'disabled'});
  const {data}=await sharp(png).ensureAlpha().raw().toBuffer({resolveWithObject:true});
  let colored=0;for(let i=0;i<data.length;i+=4)if(data[i+3]>50&&(data[i]>20||data[i+1]>20||data[i+2]>20))colored++;
  assert.ok(colored>50,'CSP must allow actual lion sprite pixels, not just an empty visible box');
 }
 const layout=await bar.locator('.duel-balance').evaluate(node=>{
  const rail=node.querySelector('.balance-rail'),box=rail.getBoundingClientRect().toJSON();
  return {rail:box,lions:node.querySelector('.balance-lions').getBoundingClientRect().toJSON(),colors:[getComputedStyle(rail.querySelector('i')).backgroundColor,getComputedStyle(rail).backgroundColor],sides:['left','right'].map(side=>{
   const group=node.querySelector(`.balance-total-${side}`),score=group.querySelector('strong'),image=group.querySelector('img');
   return {group:group.getBoundingClientRect().toJSON(),score:score.getBoundingClientRect().toJSON(),image:image.getBoundingClientRect().toJSON(),font:parseFloat(getComputedStyle(score).fontSize),text:score.textContent,clipped:score.scrollWidth>score.clientWidth,src:image.src};
  })};
 });
 assert.deepEqual(layout.colors,['rgb(89, 230, 0)','rgb(255, 117, 77)']);
 const [left,right]=layout.sides;
 assert.ok(left.image.right<=left.score.left&&right.score.right<=right.image.left,'gifts sit outside the numbers, in opposite reading order');
 assert.ok(Math.abs(left.group.left-layout.rail.left)<1&&Math.abs(right.group.right-layout.rail.right)<1,'totals sit at the two bar ends');
 assert.ok(left.group.right<right.group.left,'score groups cannot overlap');
 assert.ok(layout.lions.left>=left.group.right&&layout.lions.right<=right.group.left,
  'lions and flames stay in the gap between the scores: '+JSON.stringify(layout));
 for(const side of layout.sides) {
  assert.match(side.text,/^\d+$/);
  const minimumFont=layout.rail.width<400&&side.text.length>4?18:26;
  assert.ok(side.font>=minimumFont&&!side.clipped,`scores must be fully readable at this canvas size: ${JSON.stringify(side)}`);
  if(layout.rail.width>=640&&side.text.length<=4) assert.ok(side.font>=38,'short scores retain the large display size');
  assert.ok(side.image.width>=28&&Math.abs(side.image.width-side.image.height)<1);
  assert.ok(layout.rail.top-side.group.bottom>=0&&layout.rail.top-side.group.bottom<=10,`total block must sit at most 10px above the rail: ${JSON.stringify(layout)}`);
  assert.ok(Math.abs(side.image.bottom-side.score.bottom)<1,'gift and score share the row’s bottom edge');
  for(const box of [side.image,side.score]) assert.ok(box.top>=side.group.top&&box.bottom<=layout.rail.top,'gift and score stay above the rail');
 }
 assert.match(left.src,/\/widget\/gift-assets\/5655\.png\?key=read_only_test_key$/);
 assert.match(right.src,/\/widget\/gift-assets\/5269\.png\?key=read_only_test_key$/);
}

test('separate HTTPS-shaped profile/bar views share one round, preserve presentation and animate only the leading lion',async t=>{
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
  res.setHeader('Access-Control-Allow-Origin','*');
  if(url.pathname==='/api/widget/state'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify(overlay.snapshot('host')))}
  if(url.pathname.startsWith('/widget/gift-assets/')){
   const giftId=url.pathname.match(/^\/widget\/gift-assets\/(\d+)\.png$/)?.[1];
   const image=giftId?giftImages.get(giftId):portrait;
   if(!image){res.statusCode=404;return res.end()}
   res.setHeader('Content-Type','image/png');return res.end(image);
  }
  res.setHeader('Content-Type','text/html');res.setHeader('Content-Security-Policy',publicCsp(legacyCsp,{inlineProfileDuelImages:url.pathname==='/widget/view/profile-duel'}));res.end(overlay.document);
 });await new Promise(r=>relay.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>relay.close(r)));
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});t.after(()=>browser.close());
 const context=await browser.newContext({viewport:{width:1000,height:760},permissions:['clipboard-read','clipboard-write']});
 const control=await context.newPage();await control.goto(server.controlUrl);
 const frame=control.frameLocator('.preview-frame iframe');
 const barPreview=control.frameLocator('iframe[data-bar-preview]');
 await barPreview.locator('.balance-left:visible').waitFor();
 assert.deepEqual(await barPreview.locator('.balance-left, .balance-right').allTextContents(),['0','0']);
 assert.equal(await barPreview.locator('.balance-lion:visible').count(),2);
 assert.equal(await barPreview.locator('.profile-dialog, .profile-select').count(),0);
 assert.equal(server.getBroadcastState().owner,null);
 assert.equal(server.getBroadcastState().opponent,null);
 const previewSrc=new URL(await control.locator('iframe[data-bar-preview]').getAttribute('src'),server.controlUrl);
 assert.equal(previewSrc.searchParams.get('view'),'bar');assert.equal(previewSrc.searchParams.get('preview'),'1');
 assert.equal(previewSrc.searchParams.has('key'),false,'bar preview never receives the control key');
 const blankPublic=await context.newPage();await blankPublic.goto(server.widgetUrl+'?view=bar');
 assert.equal(await blankPublic.locator('.duel-stage').isVisible(),false,'copied empty bar remains empty');
 await blankPublic.close();
 const previewPosition=await control.locator('.widget-source-bar').evaluate(section=>{
  const row=section.querySelector('.widget-url-row').getBoundingClientRect(),preview=section.querySelector('iframe').getBoundingClientRect();
  return {below:preview.top>=row.bottom,contained:preview.left>=section.getBoundingClientRect().left&&preview.right<=section.getBoundingClientRect().right};
 });
 assert.deepEqual(previewPosition,{below:true,contained:true});
 await frame.locator('[aria-label="Sol oyuncu seç"]').click();
 await control.locator('[data-person="alice"]').waitFor();
 assert.equal(await control.locator('.picker-search').count(),0);
 assert.equal(await control.locator('.picker-copy').count(),0);
 await control.locator('[data-group="gift"]').click();
 assert.equal(await control.locator('.picker-person').count(),0);
 assert.match(await control.locator('.picker-empty').innerText(),/aktif yayına/);
 await control.locator('[data-group="all"]').click();await control.locator('[data-person="alice"]').click();
 await frame.locator('[aria-label="Sağ oyuncu seç"]').click();await control.locator('[data-person="bob"]').click();
 await assertNoVisibleLabels(frame);await assertProfileLayout(frame);
 live={status:'connected',username:'host',roomId:'room-1'};
 await frame.locator('[aria-label="Sol oyuncu seç"]').click();await control.locator('[data-group="gift"]').click();
 await control.locator('[data-person="alice"]').waitFor();await control.locator('.picker-close').click();
 await assertSourceBlocks(control);
 await control.locator('#copy-url').click();
 const profileLink=new URL(await control.evaluate(()=>navigator.clipboard.readText()));assert.equal(profileLink.searchParams.get('view'),'profiles');assert.equal(profileLink.searchParams.get('key'),'read_only_test_key');
 assert.equal(profileLink.href,await control.locator('#widget-url').textContent());
 await control.locator('#copy-bar-url').click();const barLink=new URL(await control.evaluate(()=>navigator.clipboard.readText()));assert.equal(barLink.searchParams.get('view'),'bar');
 assert.equal(barLink.href,await control.locator('#bar-widget-url').textContent());
 for(const link of [profileLink,barLink]) {assert.equal(link.protocol,'https:');assert.equal(link.searchParams.get('channel'),'host');assert.equal(link.searchParams.get('key'),'read_only_test_key');assert.notEqual(link.searchParams.get('key'),new URL(server.controlUrl).searchParams.get('key'));}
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
 for(const width of [640,320]) {await profiles.setViewportSize({width,height:300});await assertProfileLayout(profiles);}
 await profiles.setViewportSize({width:640,height:300});
 for(const surface of [profiles,bar,frame]) await assertNoVisibleLabels(surface);
 await control.locator('#duration').fill('60');await control.locator('#start-round').click();
 const event={eventId:'split-gift',giftId:'5655',giftType:1,repeatEnd:true,repeatCount:3,coins:3,username:'sender'};
 receive('gift',event,{source:'live',channel:'host'});receive('gift',event,{source:'live',channel:'host'});
 await bar.waitForFunction(()=>document.querySelector('.balance-left').textContent==='3');
 await barPreview.locator('.balance-left').filter({hasText:/^3$/}).waitFor();
 assert.deepEqual(server.getBroadcastState().scores,{left:3,right:0});assert.equal(subscriptions,1);
 const style=await bar.evaluate(()=>({leftFlame:getComputedStyle(document.querySelector('.lion-left .lion-fire')).opacity,rightFlame:getComputedStyle(document.querySelector('.lion-right .lion-fire')).opacity}));
 assert.ok(Number(style.leftFlame)>.5);assert.equal(style.rightFlame,'0');
 for(const width of [640,320]) {await bar.setViewportSize({width,height:110});await assertBarLayout(bar);}
 await bar.setViewportSize({width:640,height:110});
 receive('gift',{...event,eventId:'right-first',giftId:'5269',repeatCount:2,coins:2},{source:'live',channel:'host'});
 await bar.waitForFunction(()=>document.querySelector('.balance-right').textContent==='2');
 await bar.waitForFunction(()=>Math.abs(document.querySelector('.balance-rail i').getBoundingClientRect().width/document.querySelector('.balance-rail').getBoundingClientRect().width-.6)<.015);
 receive('gift',{...event,eventId:'left-large',repeatCount:12342,coins:12342},{source:'live',channel:'host'});
 receive('gift',{...event,eventId:'right-large',giftId:'5269',repeatCount:54319,coins:54319},{source:'live',channel:'host'});
 await bar.waitForFunction(()=>document.querySelector('.balance-left').textContent==='12345'&&document.querySelector('.balance-right').textContent==='54321');
 await barPreview.locator('.balance-right').filter({hasText:/^54321$/}).waitFor();
 assert.match(await barPreview.locator('.balance-gift-left').getAttribute('src'),/5655/);
 assert.match(await barPreview.locator('.balance-gift-right').getAttribute('src'),/5269/);
 assert.deepEqual(server.getBroadcastState().scores,{left:12345,right:54321});
 for(const width of [640,320]) {await bar.setViewportSize({width,height:110});await assertBarLayout(bar);}
 await bar.setViewportSize({width:640,height:110});
 await bar.waitForFunction(()=>Math.abs(document.querySelector('.balance-rail i').getBoundingClientRect().width/document.querySelector('.balance-rail').getBoundingClientRect().width-12345/(12345+54321))<.005);
 fs.mkdirSync(new URL('./artifacts/',import.meta.url),{recursive:true});
 await control.locator('.widget-source-bar').screenshot({path:new URL('./artifacts/bar-control-preview-0515.png',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1')});
 await bar.screenshot({path:new URL('./artifacts/bar-widget-0514.png',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1'),omitBackground:true});
 await profiles.screenshot({path:new URL('./artifacts/profile-widget-0514.png',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1'),omitBackground:true});
 await control.locator('#pause-round').click();
 await bar.waitForFunction(()=>document.querySelector('.duel-stage').dataset.phase==='paused');
 await profiles.locator('.duel-stage[data-phase="paused"]').waitFor();await frame.locator('.duel-stage[data-phase="paused"]').waitFor();
 const frozen=await Promise.all([profiles,bar,frame].map(surface=>surface.locator('#timer').textContent()));
 await profiles.waitForTimeout(2200);
 assert.deepEqual(await Promise.all([profiles,bar,frame].map(surface=>surface.locator('#timer').textContent())),frozen,'pause freezes all three clocks across a relay poll and local timer ticks');
 assert.deepEqual(await bar.locator('.balance-left, .balance-right').allTextContents(),['12345','54321']);
 const pausedGift={eventId:'new-paused-bar-gift',giftId:'5655',giftType:0,coins:5,username:'sender'};
 receive('gift',pausedGift,{source:'live',channel:'host'});receive('gift',pausedGift,{source:'live',channel:'host'});
 await bar.waitForFunction(()=>document.querySelector('.balance-left').textContent==='12350');
 await barPreview.locator('.balance-left').filter({hasText:'12350'}).waitFor();
 assert.deepEqual(await bar.locator('.balance-left, .balance-right').allTextContents(),['12350','54321']);
 assert.deepEqual(await Promise.all([profiles,bar,frame].map(surface=>surface.locator('#timer').textContent())),frozen,'new paused gifts do not spend any clock time');
 await control.locator('#reset-timer').click();
 await profiles.waitForFunction(()=>document.querySelector('#timer').textContent==='01:00');
 assert.equal(server.getBroadcastState().phase,'paused');assert.deepEqual(server.getBroadcastState().scores,{left:12350,right:54321});
 for(const surface of [profiles,bar,frame]) await assertNoVisibleLabels(surface);
 await assertProfileLayout(profiles);await assertProfileLayout(frame);
 assert.ok(Number(await bar.locator('.lion-right .lion-fire').evaluate(e=>getComputedStyle(e).opacity))>0,'the leading lion keeps its flame while the timer is paused');
 live={status:'disconnected',username:'host'};
 await control.locator('#reset-round').click();await frame.locator('[aria-label="Sol oyuncu seç"]').click();await control.locator('[data-group="gift"]').click();
 await control.locator('.picker-empty').waitFor();assert.equal(await control.locator('.picker-person').count(),0);
 await control.locator('[data-group="all"]').click();assert.ok(await control.locator('.picker-person').count()>=2);
 await control.locator('.picker-close').click();
 await control.setViewportSize({width:390,height:760});await assertSourceBlocks(control);
 assert.equal(await control.locator('iframe[data-bar-preview]').evaluate(iframe=>iframe.getBoundingClientRect().right<=innerWidth),true);
});
