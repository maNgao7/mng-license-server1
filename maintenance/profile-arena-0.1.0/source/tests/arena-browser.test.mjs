import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {createLauncherServer} from '../src/server.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const out='D:/TikMnG-ProfileArena-Preview';
fs.mkdirSync(out,{recursive:true});

test('joined bar, profile selection, mixed votes/gifts, pause and winner work in the real browser',async t=>{
  let receive,now=Date.now();
  const image=fs.readFileSync(new URL('../art/cover-source.png',import.meta.url));
  const profiles=['deniz','arda'].map((username,i)=>({username,nickname:i?'Arda':'Deniz',avatarWidth:800,
    avatarUrl:'/api/portrait?username='+username+'&v=portrait-00000000-0000-4000-8000-00000000000'+i+'.png'}));
  const server=await createLauncherServer({port:0,channel:'local_preview',ownerProfile:{username:'local_preview'},
    autoSelectOwner:false,arenaNow:()=>now,allowSyntheticTest:true,
    subscribeSharedEvents(fn){receive=fn;return()=>{};},getCachedProfile:name=>profiles.find(p=>p.username===name),
    getPortrait:()=>image,getLiveStatus:()=>({username:'local_preview',status:'connected',roomId:'local-browser-only'}),
    getGiftImage:id=>{try{return fs.readFileSync(new URL('../tools/runtime/gifts/'+id+'.png',import.meta.url));}catch{return null;}}});
  t.after(()=>server.close());
  const key=new URL(server.controlUrl).searchParams.get('key');
  const post=async(route,body={})=>{const r=await fetch(server.baseUrl+'/api/live/'+route+'?key='+key,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200,await r.clone().text());return r.json();};
  const event=(type,data)=>receive(type,data,{source:'live',channel:'local_preview',roomId:'local-browser-only'});
  for(const p of profiles)event('chat',{...p,eventId:'join-'+p.username,comment:'katıl'});
  const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1440,height:1100}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(server.controlUrl);
  const [preview]=await Promise.all([page.waitForEvent('popup'),page.locator('a[data-local-view="preview"]:not([data-animation-preview])').click()]);
  await preview.waitForFunction(()=>document.querySelector('.arena-viewport')?.dataset.view==='preview');
  assert.equal(await preview.locator('.arena-score-header').isVisible(),true);
  assert.equal(await preview.locator('.arena-profiles').isVisible(),true);
  await preview.close();
  const [demo]=await Promise.all([page.waitForEvent('popup'),page.locator('#arena-animation-preview').click()]);
  demo.on('pageerror',e=>errors.push(e.message));
  await demo.locator('[data-arena-demo="left"]').click();
  await demo.locator('[data-arena-demo="right"]').click();
  assert.equal(await demo.locator('[data-score="left"]').textContent(),'1');
  assert.equal(await demo.locator('[data-score="right"]').textContent(),'1');
  await demo.locator('[data-arena-demo="winner"]').click();
  assert.equal(await demo.locator('.arena-result').isVisible(),true);
  assert.match(await demo.locator('.arena-preview-controls').innerText(),/DENEME/);
  await demo.locator('[data-arena-demo="start"]').click();
  assert.equal(await demo.locator('.arena-result').isVisible(),false);
  const unchanged=await fetch(server.baseUrl+'/api/state?view=admin&key='+key).then(r=>r.json());
  assert.equal(unchanged.phase,'idle');assert.deepEqual(unchanged.totalScores,{left:0,right:0});
  assert.equal(unchanged.owner,null);assert.equal(unchanged.opponent,null);
  await demo.screenshot({path:out+'/05-animasyon-denemesi.png'});
  await demo.close();
  await page.locator('[data-arena-pick="left"]').click();
  assert.deepEqual(await page.locator('[data-group]').allTextContents(),['Katılanlar','Daha önce katılanlar','Hediye atanlar','Yazanlar']);
  await page.locator('[data-person="deniz"]').click();
  await page.locator('[data-confirm]').click();
  await page.waitForFunction(()=>document.querySelector('#arena-left-name').textContent==='@deniz');
  await page.locator('[data-arena-pick="right"]').click();
  await page.locator('[data-person="arda"]').click();
  await page.locator('[data-confirm]').click();
  await page.waitForFunction(()=>document.querySelector('#arena-right-name').textContent==='@arda');
  assert.equal(await page.locator('#queue-match-mode').inputValue(),'manual');
  await page.locator('#duration').fill('30');
  await page.locator('#duration-unit').selectOption('minutes');
  assert.equal(await page.locator('#duration').inputValue(),'0.5');
  await page.locator('#duration-unit').selectOption('seconds');
  await page.locator('#start-round').click();
  const frame=page.frames().find(f=>f.url().includes('view=preview'));
  await frame.waitForFunction(()=>document.querySelector('[data-clock]').textContent==='30');
  const vote={eventId:'v1',username:'voter',comment:'1'};
  event('chat',vote);event('chat',vote);
  event('gift',{eventId:'g1',username:'supporter',giftId:'5655',repeatCount:9,coins:9});
  event('gift',{eventId:'g1',username:'supporter',giftId:'5655',repeatCount:9,coins:9});
  event('gift',{eventId:'g2',username:'other',giftId:'5269',repeatCount:10,coins:10});
  await frame.waitForFunction(()=>document.querySelector('[data-score="left"]').textContent==='10'&&document.querySelector('[data-score="right"]').textContent==='10');
  assert.equal(await frame.locator('[data-percent="left"]').textContent(),'%50');
  event('chat',{eventId:'v2',username:'voter2',comment:'1'});
  await frame.waitForFunction(()=>document.querySelector('[data-score="left"]').textContent==='11');
  assert.equal(await frame.locator('[data-percent="left"]').textContent(),'%52');
  assert.equal(await frame.locator('.duel-share-track').count(),1);
  assert.equal(await frame.locator('.side-score-track').count(),0);
  assert.equal(await frame.locator('.arena-versus').isVisible(),true);
  assert.doesNotMatch(await frame.locator('.arena-score-header').innerText(),/puan|gül|tiktok|veya/i);
  const geometry=await frame.evaluate(()=>{
    const css=q=>getComputedStyle(document.querySelector(q));
    const gift=s=>{const card=document.querySelector('.duelist-'+s).getBoundingClientRect(),img=document.querySelector('.duelist-'+s+' .profile-gift').getBoundingClientRect();return{width:img.width/card.width,left:img.left-card.left,right:card.right-img.right};};
    return{barHeight:parseFloat(css('.arena-score-header').height),bandHeight:parseFloat(css('.duel-share-track').height),percentageSize:parseFloat(css('[data-percent="left"]').fontSize),left:gift('left'),right:gift('right')};
  });
  assert.ok(geometry.barHeight>=160&&geometry.bandHeight>=70&&geometry.percentageSize>=24);
  assert.ok(geometry.left.width>.15&&geometry.right.width>.15);
  assert.ok(geometry.left.left<25&&geometry.right.right<25);
  const profilesOnly=await fetch(server.baseUrl+'/api/state?view=profiles').then(r=>r.json());
  assert.doesNotMatch(JSON.stringify(profilesOnly),/giftId|giftName|supporter|coins|totalScores|"scores"/);
  const rects=await frame.evaluate(()=>{
    const r=s=>{const b=document.querySelector(s).getBoundingClientRect();return{x:b.x,y:b.y,width:b.width,height:b.height};};
    return{bar:r('.arena-score-header'),profiles:r('.arena-profiles'),title:!!document.querySelector('.arena-top'),queueVisible:getComputedStyle(document.querySelector('.arena-queue')).display!=='none'};
  });
  assert.ok(Math.abs(rects.bar.x-rects.profiles.x)<1);
  assert.ok(Math.abs(rects.bar.width-rects.profiles.width)<1);
  assert.equal(rects.title,false);assert.equal(rects.queueVisible,false);
  // Exercise the actual approved document, whose script is bundled inline in head.
  // Inject the test owner's legitimate key on local transport; no second LIVE is opened.
  const publicContext=await browser.newContext();
  await publicContext.route('**/widget/**',async route=>{
    const u=new URL(route.request().url());if(u.origin===server.baseUrl)u.searchParams.set('key',key);
    await route.continue({url:u.href});
  });
  const broadcast=await publicContext.newPage();broadcast.on('pageerror',e=>errors.push(e.message));
  await broadcast.goto(server.baseUrl+'/widget/view/post-vs?view=profiles&key='+key);
  await broadcast.waitForFunction(()=>{const photos=[...document.querySelectorAll('[data-avatar]')];return photos.length===2&&photos.every(i=>i.complete&&Math.min(i.naturalWidth,i.naturalHeight)>=512);});
  assert.equal(await broadcast.locator('.arena-profiles').isVisible(),true);
  assert.equal(await broadcast.locator('.profile-gift img').evaluateAll(images=>images.every(img=>img.src.startsWith('data:image/png;base64,'))),true);
  await broadcast.goto(server.baseUrl+'/widget/view/post-vs?view=bar&key='+key);
  await broadcast.waitForFunction(()=>document.querySelector('[data-score="left"]')?.textContent==='11');
  assert.equal(await broadcast.locator('.duel-share-track').isVisible(),true);
  assert.equal(await broadcast.locator('.arena-profiles').isVisible(),false);
  await publicContext.close();
  fs.mkdirSync(out,{recursive:true});
  await frame.locator('.arena-score-header').screenshot({path:out+'/03-birlesik-bar.png',animations:'disabled'});
  await frame.locator('.arena-stage').screenshot({path:out+'/04-buyuk-bar-vs.png',animations:'disabled'});
  await post('pause');now+=5000;
  await frame.waitForFunction(()=>document.querySelector('.arena-viewport').dataset.phase==='paused');
  const paused=await frame.locator('[data-clock]').textContent();await page.waitForTimeout(250);
  assert.equal(await frame.locator('[data-clock]').textContent(),paused);
  await post('pause');now+=31000;
  await frame.waitForFunction(()=>!document.querySelector('.arena-result').hidden);
  assert.equal(await frame.locator('[data-winner-name]').textContent(),'Deniz');
  const winners=await fetch(server.baseUrl+'/widget/state?type=post-vs&view=winners&key='+key).then(r=>r.json());
  assert.equal(winners.winners[0].profile.username,'deniz');
  assert.match(winners.winners[0].profile.avatarUrl,/^\/widget\/gift-assets\//);
  const bar=await browser.newPage({viewport:{width:720,height:500}});
  await bar.goto(server.baseUrl+'/widget?view=bar');
  await bar.waitForFunction(()=>document.querySelector('[data-score="left"]').textContent==='11');
  const bounds=await bar.locator('.arena-score-header').boundingBox();assert.ok(bounds.x>=0&&bounds.x+bounds.width<=720);
  assert.deepEqual(errors,[]);
  await post('reset');
});

test('one incumbent badge, centred nickname plaques and brief central winner preserve fixed portraits and fluid bar',async t=>{
  const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1180,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const assets=new Set(['arena-widget.mjs','arena-styles.css','tournament-state-feed.mjs','post-arena-effects.mjs','post-arena-effects.css']);
  await page.route('http://arena-layout.test/**',async route=>{
    const file=new URL(route.request().url()).pathname.slice(1);
    if(!file)return route.fulfill({contentType:'text/html',body:'<!doctype html><html><head><link rel="stylesheet" href="/post-arena-effects.css"><link rel="stylesheet" href="/arena-styles.css"></head><body><main id="duel-stage"></main><script type="module">import {mountDuelWidget} from "/arena-widget.mjs";window.mountArena=mountDuelWidget;window.arenaWidget=mountDuelWidget(document,{viewMode:"preview"});</script></body></html>'});
    if(assets.has(file))return route.fulfill({contentType:file.endsWith('.css')?'text/css':'text/javascript',body:fs.readFileSync(new URL('../web/'+file,import.meta.url))});
    if(/^gifts\/(5655|5269)\.png$/.test(file))return route.fulfill({contentType:'image/png',body:fs.readFileSync(new URL('../tools/runtime/'+file,import.meta.url))});
    return route.fulfill({status:404,body:''});
  });
  await page.clock.install();
  await page.goto('http://arena-layout.test/');
  await page.waitForFunction(()=>!!window.arenaWidget);
  await page.evaluate(()=>{
    const avatar=(background,hair)=>'data:image/svg+xml,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="800" viewBox="0 0 640 800"><rect width="640" height="800" fill="${background}"/><path d="M90 800V660c0-120 100-175 230-175s230 55 230 175v140" fill="#263a58"/><path d="M268 460h104v90c-25 30-79 30-104 0" fill="#dca47e"/><ellipse cx="320" cy="310" rx="137" ry="178" fill="#efc49e"/><path d="M181 303c-20-160 55-226 145-226 119 0 156 92 126 231-17-41-32-107-61-132-59 56-121 73-210 79" fill="${hair}"/><path d="M249 303q23-12 44 0m54 0q23-12 44 0" stroke="${hair}" stroke-width="9" fill="none" stroke-linecap="round"/><ellipse cx="273" cy="326" rx="8" ry="10" fill="#283543"/><ellipse cx="368" cy="326" rx="8" ry="10" fill="#283543"/><path d="M320 339l-9 43 18 1m-46 37q38 25 76-1" fill="none" stroke="#ac725e" stroke-width="6" stroke-linecap="round"/></svg>`);
    window.arenaState={phase:'idle',time:Date.now(),durationSeconds:120,remainingMs:120000,owner:{username:'deniz_user',nickname:'Deniz',avatarUrl:avatar('#426d89','#392c35')},opponent:{username:'arda_user',nickname:'Arda',avatarUrl:avatar('#76596f','#382f2b')},totalScores:{left:60,right:40},arena:{streaks:{left:0,right:0},donors:{left:[],right:[]}}};
    window.arenaPair={left:window.arenaState.owner,right:window.arenaState.opponent};
    window.drawArena=patch=>{Object.assign(window.arenaState,patch);window.arenaWidget.render(structuredClone(window.arenaState));};
    window.drawArena({});
  });
  await page.waitForFunction(()=>[...document.querySelectorAll('[data-avatar]')].every(i=>i.complete&&i.naturalWidth>0));
  assert.equal(await page.locator('[data-clock]').textContent(),'2:00');
  assert.doesNotMatch(await page.locator('.arena-clock').innerText(),/Hazır|—/);
  assert.equal(await page.locator('.clock-icon').isVisible(),true);
  await page.evaluate(()=>window.drawArena({durationSeconds:90}));
  assert.equal(await page.locator('[data-clock]').textContent(),'1:30');
  for(const count of [0,1,3,5,10,9999,0]){
    const data=await page.evaluate(count=>{
      window.drawArena({arena:{...window.arenaState.arena,streaks:{left:count,right:0}}});
      const rect=node=>{const r=node.getBoundingClientRect();return{x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
      return [...document.querySelectorAll('.duelist')].map(card=>{
        const chip=card.querySelector('.streak-chip'),name=card.querySelector('.profile-name'),rim=card.querySelector('.profile-rim');
        return{side:card.dataset.side,hidden:chip.hidden,text:chip.textContent,chip:rect(chip),name:rect(name),rim:rect(rim),icon:chip.querySelector('svg')?.getAttribute('viewBox'),paths:chip.querySelectorAll('svg path').length,countSize:parseFloat(getComputedStyle(chip.querySelector('b')).fontSize),nameSize:parseFloat(getComputedStyle(name.querySelector('strong')).fontSize),photoFilter:getComputedStyle(card.querySelector('.profile-image')).filter};
      });
    },count);
    for(const card of data){
      assert.equal(card.hidden,card.side==='right'||count===0);
      assert.ok(Math.abs((card.name.x+card.name.width/2)-(card.rim.x+card.rim.width/2))<1,'nickname plaque is exactly centred');
      assert.ok(card.rim.bottom-card.name.bottom<=24&&card.rim.bottom>=card.name.bottom,'nameplate sits at the portrait bottom');
      assert.ok(card.nameSize>=32);assert.equal(card.photoFilter,'none');
      if(card.hidden)continue;
      assert.match(card.text,/seri/);assert.doesNotMatch(card.text,/🔥/);assert.equal(card.icon,'0 0 32 48');assert.equal(card.paths,3);assert.ok(card.countSize>=20);
      assert.ok(card.chip.y>card.rim.y+card.rim.height*.65,'pill belongs to the lower portrait');
      assert.ok(card.chip.bottom<=card.name.y+1,'pill sits above the name');
      assert.ok(card.chip.x<card.rim.x+card.rim.width*.1,'independent pill stays at the lower-left');
      assert.ok(card.chip.right<=card.rim.right&&card.chip.bottom<card.rim.bottom);
    }
    assert.equal(await page.locator('.streak-aura,.streak-flame,.streak-reflection,[data-handle]').count(),0);
  }
  for(const [left,right,winnerSide,missing,expected] of [[2,9,null,false,'right'],[2,9,'left',false,'left'],[9,2,'right',false,'right'],[5,5,null,false,'left'],[9,2,'left',true,'right']]){
    await page.evaluate(({left,right,winnerSide,missing})=>window.drawArena({owner:missing?null:window.arenaPair.left,lastResult:winnerSide?{winnerSide}:null,arena:{...window.arenaState.arena,streaks:{left,right}}}),{left,right,winnerSide,missing});
    assert.equal(await page.locator('.streak-chip:not([hidden])').count(),1,'stale dual streaks never produce two badges');
    assert.equal(await page.locator('.streak-chip:not([hidden])').getAttribute('data-streak'),expected);
  }
  await page.evaluate(()=>window.drawArena({owner:window.arenaPair.left,lastResult:null,arena:{...window.arenaState.arena,streaks:{left:10,right:0}}}));
  assert.deepEqual(await page.locator('[data-name]').allTextContents(),['Deniz','Arda']);
  assert.doesNotMatch(await page.locator('.arena-profiles').innerText(),/@|#|deniz_user|arda_user/);
  for(const width of [1180,460]){
    await page.setViewportSize({width,height:900});
    await page.waitForFunction(width=>Math.abs(document.querySelector('.arena-stage').getBoundingClientRect().width-width)<1,width);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    for(const scores of [{left:60,right:40},{left:0,right:100},{left:100,right:0}]){
      await page.evaluate(scores=>window.drawArena({totalScores:scores}),scores);
      await page.clock.runFor(350);
      const band=await page.evaluate(()=>{
        const track=document.querySelector('.duel-share-track'),r=track.getBoundingClientRect(),fills=[...track.querySelectorAll('[data-side-fill]')];
        return{tracks:document.querySelectorAll('.duel-share-track').length,overflow:getComputedStyle(track).overflow,left:fills[0].getBoundingClientRect().right,right:fills[1].getBoundingClientRect().left,x:r.x,end:r.right,highlights:fills.map(n=>({overflow:getComputedStyle(n).overflow,contain:getComputedStyle(n).contain,animation:getComputedStyle(n,'::before').animationName,filter:getComputedStyle(n,'::before').filter})),digits:[...track.querySelectorAll('.arena-score')].every(n=>Number(getComputedStyle(n).zIndex)>Number(getComputedStyle(fills[0]).zIndex))};
      });
      assert.equal(band.tracks,1);assert.equal(band.overflow,'hidden');assert.ok(Math.abs(band.left-band.right)<=1,'fill edges meet without a gap');assert.ok(band.x>=0&&band.end<=width,JSON.stringify({width,...band}));assert.equal(band.digits,true);
      for(const effect of band.highlights){assert.equal(effect.overflow,'hidden');assert.match(effect.contain,/paint/);assert.equal(effect.animation,'slime-drift');assert.equal(effect.filter,'none');}
    }
  }
  await page.setViewportSize({width:1180,height:900});
  await page.waitForFunction(()=>Math.abs(document.querySelector('.arena-stage').getBoundingClientRect().width-1180)<1);
  await page.evaluate(()=>window.drawArena({totalScores:{left:60,right:40}}));
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await page.clock.runFor(100);
  await page.screenshot({path:out+'/06-seri-alev-slime.png',animations:'disabled'});
  await page.emulateMedia({reducedMotion:'reduce'});
  const motion=await page.evaluate(()=>[...document.querySelectorAll('.streak-chip,[data-side-fill]')].every(node=>['', '::before','::after'].every(p=>getComputedStyle(node,p||null).animationName==='none'&&getComputedStyle(node,p||null).transitionDuration==='0s')));
  assert.equal(motion,true,'reduced motion keeps badge and bar still');
  assert.equal(await page.locator('[data-streak="left"]').isVisible(),true);
  assert.equal(await page.locator('[data-score="left"]').textContent(),'60');
  // Backend increments the series; UI reveals it only after the brief celebration.
  await page.evaluate(()=>{const time=Date.now();window.drawArena({phase:'finished',time,remainingMs:0,opponent:null,arena:{...window.arenaState.arena,streaks:{left:11,right:0}},lastResult:{winner:window.arenaPair.left,loser:window.arenaPair.right,winnerSide:'left',endedAt:time}});});
  assert.equal(await page.locator('.arena-result').isVisible(),true);
  assert.equal(await page.locator('.streak-chip:not([hidden])').count(),0,'new series waits for the winner screen');
  const result=await page.locator('.arena-result').boundingBox();assert.ok(result.width>=345&&result.width<=355&&result.height>=245&&result.height<=255);
  assert.ok(Math.abs(result.x+result.width/2-590)<1&&Math.abs(result.y+result.height/2-494)<1);
  assert.ok((await page.locator('[data-winner-avatar]').boundingBox()).width>=100);
  await page.screenshot({path:out+'/07-kisa-kutlama.png',animations:'disabled'});
  await page.clock.runFor(1500);
  await page.evaluate(()=>window.drawArena({}));
  assert.equal(await page.locator('.arena-result').isVisible(),true);
  await page.clock.runFor(550);
  assert.equal(await page.locator('.arena-result').isVisible(),false);
  await page.evaluate(()=>window.drawArena({}));
  assert.equal(await page.locator('.arena-result').isVisible(),false,'same feed result never reopens the celebration');
  assert.equal(await page.locator('[data-name="left"]').textContent(),'Deniz');assert.equal(await page.locator('[data-name="right"]').textContent(),'Oyuncu bekleniyor');
  assert.equal(await page.locator('[data-avatar="left"]').isVisible(),true);assert.equal(await page.locator('[data-avatar="right"]').isVisible(),false);
  assert.equal(await page.locator('[data-avatar="right"]').getAttribute('src'),null,'finished loser is never resurrected from lastResult');
  assert.equal(await page.locator('.streak-chip:not([hidden])').count(),1);
  assert.equal(await page.locator('[data-streak-count="left"]').textContent(),'11');
  assert.equal(await page.locator('[data-streak="left"]').isVisible(),true);
  assert.equal(await page.locator('.arena-viewport').getAttribute('data-phase'),'finished');
  await page.screenshot({path:out+'/09-kutlama-sonrasi-tek-seri.png',animations:'disabled'});
  await page.evaluate(()=>{const time=Date.now();window.drawArena({time,lastResult:{...window.arenaState.lastResult,endedAt:time-5000}});});
  assert.equal(await page.locator('.arena-result').isVisible(),false,'already expired results stay dismissed');
  // A fresh mount ages results from endedAt, rather than granting a full replay.
  await page.evaluate(()=>{window.arenaWidget.destroy();window.arenaWidget=window.mountArena(document,{viewMode:'preview'});window.drawArena({});});
  assert.equal(await page.locator('.arena-result').isVisible(),false);
  await page.evaluate(()=>{const time=Date.now();window.drawArena({time,lastResult:{...window.arenaState.lastResult,endedAt:time-1500}});});
  assert.equal(await page.locator('.arena-result').isVisible(),true);
  await page.clock.runFor(550);assert.equal(await page.locator('.arena-result').isVisible(),false);
  // Winners must remain legible when the admin iframe is only 460px wide.
  await page.setViewportSize({width:460,height:600});
  await page.evaluate(()=>{window.arenaWidget.destroy();window.arenaWidget=window.mountArena(document,{viewMode:'winners'});window.drawArena({winners:[{profile:window.arenaState.owner,wins:10}]});});
  const winnerRow=await page.locator('.arena-winners li').evaluate(row=>({image:row.querySelector('img').getBoundingClientRect().width,font:parseFloat(getComputedStyle(row.querySelector('strong')).fontSize),name:row.querySelector('strong').textContent}));
  assert.ok(winnerRow.image>=40&&winnerRow.font>=36);assert.equal(winnerRow.name,'Deniz');
  await page.screenshot({path:out+'/08-kazananlar-460px.png',animations:'disabled'});
  await page.evaluate(()=>{window.arenaWidget.destroy();window.arenaWidget=window.mountArena(document,{viewMode:'preview'});const time=Date.now();window.drawArena({time,lastResult:{...window.arenaState.lastResult,endedAt:time}});window.arenaWidget.destroy();});
  await page.clock.runFor(2500);
  assert.equal(await page.locator('.arena-stage').count(),0);assert.deepEqual(errors,[]);
});
