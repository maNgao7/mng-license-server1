import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
const {chromium}=createRequire(import.meta.url)('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const sharp=createRequire(import.meta.url)('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
const sourceRoot=fileURLToPath(new URL('../',import.meta.url));
const root=process.env.MNG_TEST_RUNTIME_ROOT ? path.resolve(process.env.MNG_TEST_RUNTIME_ROOT)+path.sep : sourceRoot;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn) { for(let i=0;i<300;i++){if(await fn())return;await delay(50);}throw Error('Condition timed out: '+fn.toString()); }
async function freePort(){const s=net.createServer();await new Promise(r=>s.listen(0,'127.0.0.1',r));const p=s.address().port;await new Promise(r=>s.close(r));return p;}

test('real shared runtime: single-gift controls, independent count bar, legacy credit/replay, portraits and two VS/Puanlama rounds',{timeout:90000},async t=>{
  const clients=new Set(), paths=[], messages=[];
  let portraitRequests=0;
  const portraitPng=async size=>{
    let seed=12345;const raw=Buffer.alloc(size*size*3);
    for(let i=0;i<raw.length;i++){seed=(Math.imul(seed,1664525)+1013904223)>>>0;raw[i]=seed>>>24;}
    return sharp(raw,{raw:{width:size,height:size,channels:3}}).png().toBuffer();
  };
  const smallPortrait=await portraitPng(32),portrait=await portraitPng(128);
  const bridge=http.createServer((req,res)=>{
    const u=new URL(req.url,'http://localhost');paths.push(u.pathname);
    if(u.pathname==='/events'){res.writeHead(200,{'Content-Type':'text/event-stream'});res.write('data: {"ready":true}\n\n');clients.add(res);req.on('close',()=>clients.delete(res));return;}
    if(u.pathname==='/connect'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:true,roomId:'fixture-room',gifts:[]}));return;}
    if(u.pathname.startsWith('/portrait')){
      if(u.pathname==='/portrait-delayed' && ++portraitRequests<3){res.writeHead(503);res.end();return;}
      res.writeHead(200,{'Content-Type':'image/png'});res.end(u.pathname==='/portrait-delayed'?smallPortrait:portrait);return;
    }
    res.writeHead(404);res.end();
  });
  await new Promise(r=>bridge.listen(0,'127.0.0.1',r));
  let child,browser,socket;let logs='';
  const dataRoot=fs.mkdtempSync(sourceRoot+'tests/.runtime-');
  t.after(async()=>{
    if(browser)await browser.close();
    socket?.terminate();
    if(child && child.exitCode===null){child.kill();await once(child,'exit');}
    for(const res of clients)res.end();bridge.closeAllConnections();await new Promise(r=>bridge.close(r));
    assert.ok(path.resolve(dataRoot).startsWith(path.resolve(sourceRoot,'tests')+path.sep+'.runtime-'));
    fs.rmSync(dataRoot,{recursive:true,force:true});
    fs.mkdirSync(sourceRoot+'tests/artifacts',{recursive:true});fs.writeFileSync(sourceRoot+'tests/artifacts/runtime.log',logs);
  });
  fs.writeFileSync(dataRoot+'/.gift-catalog.json',JSON.stringify([{id:'5655',name:'Gül',coins:1,image:'/catalog-assets/gift-images/5655.png',tiktokIds:['fixture-rose']}]))
  const port=await freePort(),base=`http://127.0.0.1:${port}`;
  child=spawn(process.execPath,['server.js'],{cwd:root,windowsHide:true,env:{...process.env,PORT:String(port),MNG_SHARED_LIVE_URL:`http://127.0.0.1:${bridge.address().port}`,MNG_SHARED_LIVE_TOKEN:'a'.repeat(64),MNG_GAME_DATA_DIR:dataRoot,MNG_PROFILE_LOOKUP:'0',MNG_WIDGET_PORT:'',MNG_WIDGET_ACCESS_KEY:''},stdio:['ignore','pipe','pipe']});
  child.stdout.on('data',c=>logs+=c);child.stderr.on('data',c=>logs+=c);
  await until(async()=>{try{return(await fetch(base+'/api/gift-catalog')).ok}catch{return false}});
  const bundled=JSON.parse(fs.readFileSync(path.join(root,'public/assets/gift-images/katalog_tam.json')));
  const catalog=await fetch(base+'/api/gift-catalog').then(r=>r.json());assert.equal(catalog.length,bundled.length);
  assert.deepEqual(catalog.map(g=>g.id).sort(),bundled.map(g=>String(g.id)).sort());
  assert.deepEqual(catalog.find(g=>g.id==='5655').tiktokIds,['fixture-rose']);
  socket=new WebSocket(base.replace('http:','ws:'));socket.on('message',s=>messages.push(JSON.parse(s)));await once(socket,'open');
  const send=msg=>socket.send(JSON.stringify(msg));
  const latest=type=>messages.filter(m=>m.type===type).at(-1);
  await until(()=>latest('timerState'));assert.equal(latest('timerState').state.calisiyorMu,false);
  browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  const context=await browser.newContext({viewport:{width:1440,height:1000}});
  await context.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base);
  await page.waitForFunction(()=>typeof liveSocket!=='undefined'&&liveSocket.readyState===1);
  await until(async()=>await page.locator('#splitLeftSelect option').count()===catalog.length);
  assert.equal(await page.locator('#splitRightSelect option').count(),catalog.length);
  assert.equal(await page.locator('#leftQuickGiftRow').isVisible(),false);
  assert.equal(await page.locator('#rightQuickGiftRow').isVisible(),false);
  assert.equal(await page.locator('.single-bar-gift').count(),0);
  assert.equal(await page.locator('.battle .score-input:visible').count(),0);
  assert.equal(await page.locator('.battle .link-area:visible').count(),0);
  await page.locator('#splitRightSelect').selectOption('5994');
  await page.locator('#splitLeftSelect').selectOption('5319');
  assert.equal(await page.locator('#splitRightSelect').inputValue(),'5994');
  await page.locator('#splitSaveGifts').click();
  await until(async()=>((await fetch(base+'/api/bar-config').then(r=>r.json())).left.giftId)==='5319');
  assert.deepEqual(await fetch(base+'/api/bar-config').then(r=>r.json()),{left:{giftId:'5319'},right:{giftId:'5994'}});
  await page.locator('#splitLeftSelect').selectOption('5655');
  assert.equal(await page.locator('#splitRightSelect').inputValue(),'5994');
  await page.locator('#splitRightSelect').selectOption('5269');
  await page.locator('#splitSaveGifts').click();
  const barConfig={left:{giftId:'5655'},right:{giftId:'5269'}};
  await until(async()=>((await fetch(base+'/api/bar-config').then(r=>r.json())).left.giftId)==='5655');
  assert.deepEqual(await fetch(base+'/api/bar-config').then(r=>r.json()),barConfig);
  // Legacy slot commands remain available independently of the new selectors.
  assert.deepEqual(await fetch(base+'/api/gift-slots').then(r=>r.json()),{left:Array(6).fill(null),right:Array(6).fill(null)});
  send({type:'gift-slot-set',side:'left',index:0,giftId:'5655'});
  send({type:'gift-slot-set',side:'right',index:0,giftId:'5269'});
  await until(()=>latest('giftSlots')?.slots.right[0]?.id==='5269');
  const before=await fetch(base+'/api/gift-slots').then(r=>r.json());
  send({type:'gift-slot-set',side:'left',index:1,giftId:'5269'});await until(()=>latest('giftSlotError'));
  assert.deepEqual(await fetch(base+'/api/gift-slots').then(r=>r.json()),before);
  send({type:'gift-slot-set',side:'left',index:1.5,giftId:'5593'});await delay(60);
  assert.deepEqual(await fetch(base+'/api/gift-slots').then(r=>r.json()),before);
  await page.locator('#liveUsername').fill('fixture_host');await page.locator('button[onclick="connectLive()"]').click();
  await until(()=>paths.includes('/connect'));
  const emit=(event,data)=>{for(const res of clients)res.write(`data: ${JSON.stringify({event,data})}\n\n`);};
  const gift=(id,eventId,extra={})=>({user:{displayId:'audience',nickname:'Audience'},giftId:id,eventId,giftType:0,diamondCount:1,repeatCount:3,...extra});
  // Neither selected profile is the sender. Do not invoke the avatar downloader.
  send({type:'battle-assign',side:'left',username:'left-player'});send({type:'battle-assign',side:'right',username:'right-player'});
  emit('gift',gift('5655','before-start'));await delay(100);
  assert.equal(latest('battleState').state.leftScore,0);
  await page.locator('.start-button').click();await until(()=>latest('timerState').state.calisiyorMu);
  emit('gift',gift('5655','rose'));emit('gift',gift('5655','rose'));
  await until(()=>latest('battleState').state.leftScore===3);
  emit('gift',gift('5269','tiktok'));await until(()=>latest('battleState').state.rightScore===3);
  emit('gift',gift('fixture-rose','alias'));await until(()=>latest('battleState').state.leftScore===6);
  emit('gift',gift('5655','combo',{giftType:1,repeatEnd:false}));await delay(80);assert.equal(latest('battleState').state.leftScore,6);
  emit('gift',gift('5655','combo',{giftType:1,repeatEnd:true,repeatCount:4}));await until(()=>latest('battleState').state.leftScore===10);
  send({type:'credit-gift',side:'left',uniqueId:'audience'});await delay(100);
  // Only the pre-start gift is still manually creditable; mapped gifts are already credited.
  assert.equal(latest('battleState').state.leftScore,13);
  send({type:'credit-gift',side:'left',uniqueId:'audience'});await delay(60);assert.equal(latest('battleState').state.leftScore,13);
  const widget=await context.newPage();await widget.goto(base+'/widget-vs.html');await widget.locator('#leftScore').filter({hasText:'13 FPS'}).waitFor();
  const profiles=await context.newPage();await profiles.goto(base+'/widget-split.html?view=profiles');
  const bar=await context.newPage();await bar.goto(base+'/widget-split.html?view=bar');
  await bar.locator('#leftBarCount').filter({hasText:/^10$/}).waitFor();
  assert.equal(await bar.locator('#rightBarCount').textContent(),'3');
  assert.equal(await bar.locator('#leftBarGift').getAttribute('src'),catalog.find(g=>g.id==='5655').image);
  assert.equal(await bar.locator('#rightBarGift').getAttribute('src'),catalog.find(g=>g.id==='5269').image);
  assert.equal(await bar.locator('.player:visible').count(),0);
  assert.equal(await profiles.locator('.split-scores').isVisible(),false);
  assert.equal(await bar.locator('.slots').isVisible(),false);
  const barPreview=page.frames().find(frame=>frame.url().includes('widget-split.html?view=bar'));
  await barPreview.locator('#leftBarCount').filter({hasText:/^10$/}).waitFor();
  assert.equal(await barPreview.locator('#rightBarCount').textContent(),'3');
  assert.doesNotMatch(await bar.locator('body').innerText(),/FPS|left-player|right-player/);
  fs.mkdirSync(sourceRoot+'tests/artifacts',{recursive:true});await bar.screenshot({path:sourceRoot+'tests/artifacts/vs-runtime-count-bar.png',omitBackground:true});
  await page.screenshot({path:sourceRoot+'tests/artifacts/vs-runtime-single-gifts.png'});
  // Automatic SSE reconnect retains receipts and the running score.
  for(const stream of [...clients])stream.end();
  await until(()=>paths.filter(p=>p==='/connect').length===2);
  emit('gift',gift('5655','rose'));await delay(150);assert.equal(latest('battleState').state.leftScore,13);
  assert.deepEqual(latest('barState').state.scores,{left:10,right:3});
  send({type:'gift-slot-set',side:'left',index:1,giftId:'5319'});
  send({type:'gift-slot-set',side:'right',index:1,giftId:'5994'});
  await until(()=>latest('giftSlots')?.slots.right[1]?.id==='5994');
  // Third-party normal gift: 5 coins x 3 = 15 FPS to LEFT.
  emit('gift',gift('5319','third-party-left',{diamondCount:5,repeatCount:3}));
  await until(()=>latest('battleState').state.leftScore===28);
  // Third-party combo: intermediate packets score zero; final 5 x 4 = 20 FPS to RIGHT once.
  emit('gift',gift('5994','combo-part',{diamondCount:5,giftType:1,repeatEnd:false,repeatCount:2,groupId:'right-combo'}));
  await delay(100);assert.equal(latest('battleState').state.rightScore,3);
  emit('gift',gift('5994','combo-final',{diamondCount:5,giftType:1,repeatEnd:true,repeatCount:4,groupId:'right-combo'}));
  await until(()=>latest('battleState').state.rightScore===23);
  emit('gift',gift('5994','combo-final-replay',{diamondCount:5,giftType:1,repeatEnd:true,repeatCount:4,groupId:'right-combo'}));
  emit('gift',gift('5319','third-party-left',{diamondCount:5,repeatCount:3}));
  send({type:'credit-gift',side:'left',uniqueId:'audience'});await delay(150);
  assert.equal(latest('battleState').state.leftScore,28);assert.equal(latest('battleState').state.rightScore,23);
  assert.deepEqual(latest('barState').state.scores,{left:10,right:3});
  // A delayed portrait is retried by both the normal game and standalone widget.
  const portraitUrl=`http://127.0.0.1:${bridge.address().port}/portrait-delayed`;
  send({type:'battle-assign',side:'left',username:'Delayed',photoUser:'delayed',photoUrl:portraitUrl});
  await page.waitForFunction(()=>portraitLoads.get(document.getElementById('leftProfileImage'))?.good);
  await widget.waitForFunction(()=>portraitLoads.get(document.getElementById('leftAvatar'))?.good);
  await profiles.waitForFunction(()=>portraitLoads.get(document.getElementById('leftAvatar'))?.good);
  assert.ok(portraitRequests>=3);
  assert.equal(await page.locator('#leftProfileImage').evaluate(img=>img.naturalWidth),32);
  assert.equal(await widget.locator('#leftAvatar').evaluate(img=>img.naturalWidth),32);
  assert.equal(await profiles.locator('#leftAvatar').evaluate(img=>img.naturalWidth),32);
  assert.deepEqual(latest('barState').state.scores,{left:10,right:3});
  const oldPhoto=await page.locator('#leftProfileImage').getAttribute('src');
  send({type:'battle-assign',side:'left',username:'Delayed',photoUser:'delayed',photoUrl:''});
  await delay(150);assert.equal(await page.locator('#leftProfileImage').getAttribute('src'),oldPhoto);
  // Same-identity live events enrich selected portraits without resetting the score.
  emit('gift',gift('5655','profile-score'));await until(()=>latest('battleState').state.leftScore===3);
  const upgraded=`http://127.0.0.1:${bridge.address().port}/portrait-upgraded`;
  emit('chat',{user:{displayId:'delayed',nickname:'Delayed',profilePictureUrl:upgraded},comment:'hello'});
  await until(()=>latest('battleState').state.leftPhotoUrl===upgraded);
  assert.equal(latest('battleState').state.leftScore,3);
  assert.deepEqual(latest('barState').state.scores,{left:13,right:3});
  await page.waitForFunction(url=>portraitLoads.get(document.getElementById('leftProfileImage'))?.source.includes(encodeURIComponent(url)),upgraded);
  await page.waitForFunction(()=>document.getElementById('leftProfileImage').naturalWidth===128);
  await widget.waitForFunction(()=>document.getElementById('leftAvatar').naturalWidth===128);
  await profiles.waitForFunction(()=>document.getElementById('leftAvatar').naturalWidth===128);
  send({type:'battle-score',side:'left',value:0});send({type:'battle-score',side:'right',value:0});emit('gift',gift('5655','rose'));await delay(100);assert.equal(latest('battleState').state.leftScore,0);
  assert.deepEqual(latest('barState').state.scores,{left:13,right:3});
  send({type:'bar-reset-scores'});await until(()=>latest('barState').state.scores.left===0&&latest('barState').state.scores.right===0);
  send({type:'battle-start',duration:5});await until(()=>latest('timerState').state.duration===5);await until(()=>!latest('timerState').state.calisiyorMu);await until(()=>latest('battleFinished')?.sonuc==='draw');
  const drawFinishedIndex=messages.indexOf(latest('battleFinished'));
  assert.deepEqual(latest('battleFinished').result.scores,{left:0,right:0});
  assert.equal(latest('battleFinished').result.winnerSide,null);
  assert.deepEqual(latest('barState').state.scores,{left:0,right:0});
  // A draw publishes its cleared state after the existing 3-second result presentation.
  // Do not mistake the previous null result snapshot for that clean-round broadcast.
  await until(()=>messages.indexOf(latest('battleState'))>drawFinishedIndex && latest('battleState').state.sonuc===null);
  assert.equal(latest('battleState').state.leftScore,0);assert.equal(latest('timerState').state.calisiyorMu,false);
  emit('gift',gift('5655','waiting-next'));await delay(150);assert.equal(latest('battleState').state.leftScore,0);
  await page.locator('#duration').fill('5');await page.locator('.start-button').click();
  await until(()=>latest('timerState').state.calisiyorMu);
  emit('gift',gift('5269','winning-right'));await until(()=>latest('battleState').state.rightScore===3);
  await until(()=>latest('barState').state.scores.right===3);
  send({type:'battle-score',side:'left',value:999999});await until(()=>latest('battleState').state.leftScore===999999);
  await until(()=>latest('battleFinished')?.sonuc==='right').catch(error=>{throw Error(error.message+' '+JSON.stringify({timer:latest('timerState'),battle:latest('battleState'),finished:latest('battleFinished')}));});
  assert.equal(latest('battleState').state.rightTally.length,1);
  assert.deepEqual(latest('battleFinished').result.scores,{left:0,right:3});
  assert.equal(messages.filter(m=>m.type==='battleFinished').length,2);
  assert.deepEqual(latest('barState').state.scores,{left:0,right:0});
  await bar.locator('#rightBarCount').filter({hasText:/^0$/}).waitFor();
  await until(()=>latest('battleState').state.sonuc===null);
  assert.equal(latest('battleState').state.leftPhotoUser,'');
  assert.equal(latest('battleState').state.leftScore,0);assert.equal(latest('battleState').state.rightScore,0);
  assert.equal(latest('timerState').state.calisiyorMu,false);
  // Reopen the editor state via a real WebSocket reconnect.
  await page.evaluate(()=>liveSocket.close());await page.waitForFunction(()=>liveSocket?.readyState===1);
  assert.equal((await fetch(base+'/api/gift-slots').then(r=>r.json())).left[0].id,'5655');
  assert.deepEqual(await fetch(base+'/api/bar-config').then(r=>r.json()),barConfig);
  const rating=await context.newPage();await rating.goto(base+'/?app=puanlama');await rating.locator('#ratingPage').waitFor();
  const ratingWidget=await context.newPage();await ratingWidget.goto(base+'/widget.html');
  const malicious='<img src=x onerror="window.balloonInjected=true">';
  await ratingWidget.evaluate(nickname=>spawnVoteBalloon({uniqueId:'safe-balloon',nickname,puan:'<script>bad</script>'}),malicious);
  assert.equal(await ratingWidget.locator('.vote-balloon .balloon-user').textContent(),'@'+malicious);
  assert.equal(await ratingWidget.locator('.vote-balloon .balloon-score').textContent(),'+0');
  assert.equal(await ratingWidget.locator('.vote-balloon img').count(),1);
  assert.equal(await ratingWidget.evaluate(()=>window.balloonInjected),undefined);
  // Exact reported Puanlama regression: first 503 must retry without another state update.
  let ratingPortraitRequests=0;
  await ratingWidget.route('**/api/image?regression=first503*',route=>{
    ratingPortraitRequests++;
    return ratingPortraitRequests===1 ? route.fulfill({status:503,body:'pending'}) :
      route.fulfill({status:200,contentType:'image/png',body:smallPortrait});
  });
  send({type:'puanlama-goster',uniqueId:'first503',profilePictureUrl:'/api/image?regression=first503'});
  await ratingWidget.waitForFunction(()=>document.getElementById('profileAvatar').naturalWidth===32);
  assert.equal(ratingPortraitRequests,2);
  await ratingWidget.route('**/api/image?regression=upgrade128',route=>route.fulfill({status:200,contentType:'image/png',body:portrait}));
  send({type:'puanlama-goster',uniqueId:'first503',profilePictureUrl:'/api/image?regression=upgrade128'});
  await ratingWidget.waitForFunction(()=>document.getElementById('profileAvatar').naturalWidth===128);
  const leaderboard=await context.newPage();
  let leaderboardRequests=0;
  let leaders=[{username:'board-user',nickname:'Display Name',avatar:'/api/image?regression=leader32',coins:15}];
  await leaderboard.route('**/widget/leaderboard/state*',route=>route.fulfill({json:{entries:leaders}}));
  await leaderboard.route('**/api/image?regression=leader32*',route=>{
    leaderboardRequests++;
    return leaderboardRequests===1 ? route.fulfill({status:503,body:'pending'}) : route.fulfill({status:200,contentType:'image/png',body:smallPortrait});
  });
  await leaderboard.route('**/api/image?regression=leader128*',route=>route.fulfill({status:200,contentType:'image/png',body:portrait}));
  await leaderboard.goto(base+'/widget-leaderboard.html');
  await leaderboard.waitForFunction(()=>document.querySelector('.avatar-img')?.naturalWidth===32);
  assert.equal(leaderboardRequests,2);assert.equal(await leaderboard.locator('.user-name').textContent(),'@board-user');
  leaders=[{...leaders[0],avatar:'/api/image?regression=leader128'}];
  await leaderboard.waitForFunction(()=>document.querySelector('.avatar-img')?.naturalWidth===128);
  leaders=[{...leaders[0],avatar:''}];await delay(1000);
  assert.equal(await leaderboard.locator('.avatar-img').evaluate(img=>img.naturalWidth),128);
  await rating.locator('#ratingUsername').fill('fixture_host');await rating.locator('button[onclick="puanlamaBaglanButon()"]').click();
  await until(()=>clients.size===2);
  emit('chat',{user:{displayId:'rated-profile',nickname:'Rated'},comment:'hello'});
  await rating.locator('.rating-viewer-show-btn').click();
  await until(()=>latest('puanlamaState').state.gosterilenKullanici?.uniqueId==='rated-profile');
  assert.equal(latest('puanlamaState').state.calisiyorMu,false);
  emit('chat',{user:{displayId:'rated-profile',nickname:'Rated',profilePictureUrl:upgraded},comment:'hello'});
  await rating.waitForFunction(()=>portraitLoads.get(document.getElementById('ratingShownPhoto'))?.good);
  await ratingWidget.waitForFunction(()=>portraitLoads.get(document.getElementById('profileAvatar'))?.good);
  await rating.locator('#ratingDuration').fill('2');await rating.locator('.rating-start-btn').click();
  await until(()=>latest('puanlamaState').state.calisiyorMu);
  emit('chat',{user:{displayId:'voter-one',nickname:'Voter'},comment:'8'});
  emit('chat',{user:{displayId:'voter-one',nickname:'Voter'},comment:'10'});
  await until(()=>latest('puanlamaState').state.oylar[0]?.puan===10);
  assert.equal(latest('puanlamaState').state.oylar.length,1);
  await ratingWidget.locator('#profileName').filter({hasText:'@rated-profile'}).waitFor();
  await ratingWidget.screenshot({path:sourceRoot+'tests/artifacts/puanlama-original.png',omitBackground:true});
  await until(()=>latest('puanlamaState')?.state.liste?.length===1);
  assert.equal(latest('puanlamaState').state.gosterilenKullanici,null);
  assert.equal(latest('puanlamaState').state.liste[0].ortalama,10);
  assert.equal(latest('puanlamaState').state.liste[0].profilePictureUrl,upgraded);
  assert.equal(errors.length,0,errors.join('\n'));
  assert.ok(paths.every(p=>['/events','/connect'].includes(p)||p.startsWith('/portrait')));
});
