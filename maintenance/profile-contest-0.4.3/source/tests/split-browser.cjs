'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {createHost}=require('../host.cjs');
const root=path.resolve(__dirname,'..'),qa=path.join(root,'qa');let host,browser,proxy;
async function main(){
  fs.mkdirSync(qa,{recursive:true});const errors=[],layouts=[],external=[];let sdkConnections=0;
  host=await createHost({port:0,record:false,dataDir:fs.mkdtempSync(path.join(qa,'split-browser-')),offline:true,createConnection:async()=>{sdkConnections++;throw Error('No real LIVE connection in QA');}});
  const base=await host.listen(),id=randomUUID(),room=host.getRoom(id);
  browser=await chromium.launch({channel:'chrome',headless:true});
  const context=await browser.newContext({viewport:{width:1440,height:1000},permissions:['clipboard-read','clipboard-write'],reducedMotion:'reduce'});
  await context.route('**/*',route=>{const u=new URL(route.request().url());if(u.hostname==='127.0.0.1')return route.continue();external.push(u.origin);return route.abort();});
  context.setDefaultTimeout(8000);
  context.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  const control=await context.newPage(),commands=[];control.on('request',r=>{if(r.url().endsWith('/commands'))commands.push(r.postData());});globalThis.qaDebug={control,room,errors,commands};control.on('response',async r=>{if(r.url().endsWith('/commands')){const data=await r.json();commands.push({result:data.result,phase:data.snapshot?.state?.phase});}});control.setDefaultTimeout(8000);await control.goto(base+'/?room='+id);await control.waitForFunction(()=>document.documentElement.dataset.pending==='0'&&document.querySelector('#scoring-mode')?.disabled===false);
  assert.equal(room.state.scoringMode,'normal');
  async function chooseGift(slot,id){await control.locator('[data-open-gift-slot="'+slot+'"]').click();await control.locator('#slot-gift-search').fill(id);await control.locator('[data-catalog-gift="'+id+'"]').click();}
  await chooseGift(0,'5303');await chooseGift(1,'5303');
  await control.locator('#gift-bar-form button[type="submit"]').click();await control.locator('#gift-bar-status').filter({hasText:'birden fazla'}).waitFor();
  assert.deepEqual(room.state.slotGifts,['5655','5269','5303','7168']);
  for(const [slot,gift] of ['5303','7168','5655','5269'].entries())await chooseGift(slot,gift);
  await control.locator('#gift-bar-form button[type="submit"]').click();await control.locator('#gift-bar-status').filter({hasText:'kaydedildi'}).waitFor();
  assert.equal(room.state.scoringMode,'gift-count','saving valid idle gift settings activates count mode in one step');
  for(const view of ['profiles','bar']){
    const url=await control.locator('#'+view+'-widget-url').inputValue();
    assert.equal(new URL(url).searchParams.get('view'),view);assert.equal(new URL(url).searchParams.get('room'),id);
    assert.equal(await control.locator('#'+view+'-widget-preview').getAttribute('data-source-url'),url);
    await control.locator('#copy-'+view+'-widget').click();assert.equal(await control.evaluate(()=>navigator.clipboard.readText()),url);
  }
  const profiles=await context.newPage(),bar=await context.newPage(),top=await context.newPage();
  await profiles.goto(await control.locator('#profiles-widget-url').inputValue());await bar.goto(await control.locator('#bar-widget-url').inputValue());
  await top.goto(await control.locator('#top-widget-url').inputValue());
  await bar.waitForFunction(()=>document.querySelectorAll('[data-bar-count]').length===4);
  // Change a saved gift while the actual source is already open: no refresh,
  // and the control preview and copied source must show the same image bytes.
  await control.locator('[data-open-gift-slot="2"]').click();
  await control.locator('[data-coins="500"]').click();
  const expensive=await control.locator('[data-catalog-gift]').evaluateAll((nodes,used)=>nodes.map(n=>n.dataset.catalogGift).find(id=>!used.includes(id)),room.state.slotGifts);
  assert(expensive,'500 coin catalog filter must have an available illustrated gift');
  const option=control.locator('[data-catalog-gift="'+expensive+'"]');
  assert.match(await option.innerText(),/500 coin/);await option.locator('img').waitFor();await option.click();
  await control.locator('#gift-bar-form button[type="submit"]').click();
  await control.waitForFunction(id=>document.querySelector('#bar-preview-content [data-bar-slot="2"] img')?.getAttribute('src').includes('/'+id+'.png'),expensive);
  await bar.waitForFunction(id=>document.querySelector('[data-bar-slot="2"] img')?.getAttribute('src').includes('/'+id+'.png'),expensive);
  await bar.waitForFunction(()=>{const i=document.querySelector('[data-bar-slot="2"] img');return i.complete&&i.naturalWidth>0;});
  const previewImage=await control.locator('#bar-preview-content [data-bar-slot="2"] img').evaluate(i=>i.src),sourceImage=await bar.locator('[data-bar-slot="2"] img').evaluate(i=>i.src);
  assert.deepEqual(await (await context.request.get(previewImage)).body(),await (await context.request.get(sourceImage)).body());
  await chooseGift(2,'5655');await control.locator('#gift-bar-form button[type="submit"]').click();
  await bar.waitForFunction(()=>document.querySelector('[data-bar-slot="2"] img').getAttribute('src').includes('/5655.png'));
  assert.equal(await profiles.locator('[data-contestant]').count(),0,'no selected photos means no empty frames');
  assert.equal(await bar.locator('img').count(),4,'bar shows configured catalog images without photos');
  assert.equal(room.widgetClients,1,'inline previews, bar and Top do not claim additional match audio owners');
  await control.locator('#start-button').click();await control.waitForFunction(()=>document.querySelector('#phase').textContent==='Yarışma sürüyor');
  const send=(msg,giftId,repeatCount,extra={})=>room.receive('gift',{giftId,repeatCount,giftType:0,common:{msgId:msg},...extra});
  send('one','7168',7);send('one','7168',7);
  await bar.waitForFunction(()=>document.querySelector('[data-bar-count="1"]').textContent==='7');
  assert.equal(await profiles.locator('[data-contestant]').count(),0);
  await control.locator('#pause-button').click();await control.waitForFunction(()=>document.querySelector('#phase').textContent==='Duraklatıldı');
  send('two','5303',3,{user:{uniqueId:'secret_sender',nickname:'SECRET NICKNAME'},diamondCount:500});
  send('three','7168',2,{user:{uniqueId:'other_sender'}});
  await bar.waitForFunction(()=>document.querySelector('[data-bar-count="0"]').textContent==='3'&&document.querySelector('[data-bar-count="1"]').textContent==='9');
  const before=JSON.stringify([room.state.giftPoints,room.state.slotGifts,room.state.processed]);
  await control.locator('#timer-reset-button').click();await control.waitForFunction(()=>document.documentElement.dataset.pending==='0');
  assert.equal(JSON.stringify([room.state.giftPoints,room.state.slotGifts,room.state.processed]),before);assert.equal(room.state.phase,'paused');
  assert.equal((await bar.locator('body').innerText()).replace(/\s/g,''),'3900');
  await bar.waitForFunction(()=>{const rails=[...document.querySelectorAll('.gift-count-rail')];return Math.abs(rails[1].firstElementChild.getBoundingClientRect().width/rails[1].getBoundingClientRect().width-.75)<.02;});
  const rails=await bar.locator('.gift-count-rail').evaluateAll(nodes=>nodes.map(n=>({rail:n.getBoundingClientRect().width,fill:n.firstElementChild.getBoundingClientRect().width,color:getComputedStyle(n.firstElementChild).backgroundColor})));
  assert(Math.abs(rails[0].fill/rails[0].rail-.25)<.02&&Math.abs(rails[1].fill/rails[1].rail-.75)<.02,JSON.stringify(rails));assert.equal(rails[2].fill,0);assert.notEqual(rails[0].color,rails[1].color);
  const giftGeometry=await bar.locator('.gift-count-position').evaluateAll(nodes=>nodes.map(n=>{const i=n.querySelector('img').getBoundingClientRect(),r=n.querySelector('.gift-count-rail').getBoundingClientRect();return {imageLeft:i.left,railLeft:r.left,imageBottom:i.bottom,railTop:r.top,width:i.width};}));
  assert(giftGeometry.every(g=>Math.abs(g.imageLeft-g.railLeft)<=3&&g.imageBottom<=g.railTop&&g.width<=48),JSON.stringify(giftGeometry));
  assert.equal(await bar.locator('.score-name,.score-caption,.fps-value,.broadcast-top:visible,.portrait-mount').count(),0);
  await bar.screenshot({path:path.join(qa,'split-bar-without-photos.png'),omitBackground:true});
  await control.locator('#pause-button').click();await control.waitForFunction(()=>document.querySelector('#phase').textContent==='Yarışma sürüyor');room.state.endsAt=Date.now()+250;room.changed();
  await bar.waitForFunction(()=>[...document.querySelectorAll('[data-bar-count]')].every(n=>n.textContent==='0'));
  assert.equal(room.state.phase,'finished');assert.deepEqual(room.state.winners,[1]);assert.deepEqual(room.state.lastResult.totals.map(row=>row.total),[3,9,0,0]);
  assert.equal(room.top.rows.size,0,'anonymous/unselected winner is never a sender identity');
  await bar.screenshot({path:path.join(qa,'split-bar-finished-zero.png'),omitBackground:true});
  await control.locator('#timer-reset-button').click();await control.waitForFunction(()=>document.querySelector('#phase').textContent==='Hazır');
  await bar.waitForFunction(()=>document.querySelector('[data-bar-count="1"]').textContent==='9');
  assert.deepEqual(room.state.giftPoints,[3,9,0,0]);
  // Use the original selection and frame controls, with the same photo import/cache pipeline.
  const image=room.portraits.import(fs.readFileSync(path.join(root,'dist/assets/photos/4.jpg')));
  for(let i=1;i<=4;i++)room.profiles.set('selected_'+i,{id:'selected_'+i,name:'SECRET PROFILE '+i,image,source:'live',chatCount:1});
  room.changed();await control.locator('#frame-style-button').click();await control.locator('#frame-style-grid [data-frame-style="sakura"]').click();
  await control.locator('[data-close="frame-style-dialog"]').last().click();
  for(const count of [2,3,4]){
    await control.locator('.frame-capacity [data-mode="'+count+'"]').click();
    await control.waitForFunction(n=>document.querySelectorAll('#board>[data-contestant]').length===n,count);
    for(let slot=0;slot<count;slot++){
      await control.locator('#board [data-slot="'+slot+'"]').click();await control.locator('#profile-picker-list [data-person="selected_'+(slot+1)+'"]').click();await control.locator('#profile-dialog').waitFor({state:'hidden'});
    }
    await profiles.waitForFunction(n=>document.querySelectorAll('[data-contestant]').length===n,count);
    await profiles.waitForFunction(()=>[...document.querySelectorAll('.portrait-aperture>img,.frame-art')].every(i=>i.complete&&i.naturalWidth>0));
    assert.equal(await profiles.locator('#widget-board').getAttribute('data-frame-style'),'sakura');
    assert.equal(await profiles.locator('[data-score],.score-plaque,.score-caption,.score-breakdown').count(),0);
    assert.match((await profiles.locator('body').innerText()).trim(),/^\d{2}:\d{2}$/,'profile view is photos plus clock digits only');
    for(const viewport of [{width:1280,height:720},{width:640,height:800},{width:390,height:800}]){
      await profiles.setViewportSize(viewport);
      const geometry=await profiles.evaluate(()=>{const r=s=>{const b=s.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,bottom:b.bottom,x:b.x+b.width/2,y:b.y+b.height/2};};return {cards:[...document.querySelectorAll('[data-contestant]')].map(r),images:[...document.querySelectorAll('.portrait-aperture>img,.frame-art')].map(r),clock:r(document.querySelector('.broadcast-top')),overflow:document.documentElement.scrollWidth>innerWidth};});
      const {cards,clock,images}=geometry;assert.equal(images.length,count*2);assert(images.every(r=>r.left>=-1&&r.right<=viewport.width+1&&r.top>=0&&r.bottom<=viewport.height),JSON.stringify({count,viewport,images}));assert.equal(geometry.overflow,false);assert(cards.every(r=>r.left>=0&&r.right<=viewport.width+1&&r.bottom<=viewport.height));
      if(count===3){assert(Math.abs(clock.x-cards[2].x)<1,JSON.stringify(geometry));assert(clock.bottom<=cards[2].top+1,JSON.stringify(geometry));}
      else if(count===4){assert(clock.bottom<=cards[0].top+1,JSON.stringify(geometry));assert(Math.abs(clock.x-(cards[0].left+cards[3].right)/2)<1,JSON.stringify(geometry));}
      else {const middle=count/2;assert(clock.left>=cards[middle-1].right-1&&clock.right<=cards[middle].left+1,JSON.stringify(geometry));}
      const profileSize=await profiles.locator('.broadcast-clock-face>strong').evaluate(el=>parseFloat(getComputedStyle(el).fontSize));assert(profileSize<=26,'broadcast timer must stay small');
      if(count===4){const gaps=cards.slice(1).map((c,i)=>c.left-cards[i].right);assert(gaps.every(g=>g<=15),JSON.stringify({viewport,gaps}));if(viewport.width===1280)assert(cards[0].right-cards[0].left>=295);}
      layouts.push({count,viewport,...geometry});
      if(viewport.width===1280)await profiles.screenshot({path:path.join(qa,'split-profiles-'+count+'-wide-1280.png'),omitBackground:true});
    }
    await profiles.screenshot({path:path.join(qa,'split-profiles-'+count+'.png'),omitBackground:true});
    assert.equal(room.state.phase,'idle');assert.equal(room.state.runId,'');
  }
  // A selected positional winner gets credit, even when the sender happens to be another selected profile.
  await control.locator('#start-button').click();await control.waitForFunction(()=>document.querySelector('#phase').textContent==='Yarışma sürüyor');
  send('positional-winner','7168',5,{user:{uniqueId:'selected_1'}});room.command('finish');
  await top.waitForFunction(()=>document.querySelector('[data-top-id]')?.dataset.topId==='selected_2');assert.equal(room.top.rows.has('selected_1'),false);
  // Simulated HTTPS relay-shaped path: src, copied link and actual preview all remain identical.
  const prefix='/overlays/'+'c'.repeat(43);
  proxy=http.createServer(async(req,res)=>{const abort=new AbortController();res.on('close',()=>abort.abort());try{const url=new URL(req.url,'http://fixture');if(!url.pathname.startsWith(prefix+'/')){res.writeHead(404);res.end();return;}const upstream=await fetch(base+url.pathname.slice(prefix.length)+url.search,{headers:{'x-tikmng-overlay-base':prefix},signal:abort.signal});res.writeHead(upstream.status,Object.fromEntries([...upstream.headers].filter(([k])=>!['transfer-encoding','content-encoding','content-length'].includes(k))));if(upstream.body)for await(const chunk of upstream.body)res.write(chunk);res.end();}catch{if(!res.headersSent)res.writeHead(502);res.end();}});
  await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve));
  room.overlayStatus={ready:true,status:'connected',publicBase:'http://127.0.0.1:'+proxy.address().port+prefix};room.changed();
  for(const view of ['profiles','bar']){
    await control.waitForFunction(v=>document.querySelector('#'+v+'-widget-url').value.includes('/overlays/'),view);
    const url=await control.locator('#'+view+'-widget-url').inputValue();assert.equal(await control.locator('#'+view+'-widget-preview').getAttribute('data-source-url'),url);
    await control.locator('#copy-'+view+'-widget').click();assert.equal(await control.evaluate(()=>navigator.clipboard.readText()),url);
    await control.locator('#'+view+'-widget-preview '+(view==='bar'?'[data-bar-count]':'.portrait-aperture>img')).first().waitFor();
    const actual=await context.newPage();await actual.goto(url);await actual.locator(view==='bar'?'[data-bar-count]':'.portrait-aperture>img').first().waitFor();await actual.close();
  }
  assert.equal(sdkConnections,0);assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
  room.command('top-reset');room.command('reset');for(let i=0;i<4;i++)room.command('unassign',{slot:i});
  await context.close();
  fs.writeFileSync(path.join(qa,'split-browser-report.json'),JSON.stringify({result:'passed',scope:'isolated compiled host and browser; synthetic SDK events only; no real LIVE',layouts,checks:['both exact preview/copy URLs locally and through relay-shaped prefix','catalog gift image settings and duplicate errors','photo/sender/coin independent raw count routing','pause, timer reset, exact deadline, visible zero and highest pre-zero winner','normal default compatibility','original frame and portrait selection at 2/3/4 capacities','digits only clock placement at three sizes','Top position identity never sender identity','zero SDK connections, blocked external network, clean shutdown'],errors},null,2));
  console.log('Profile Contest 0.4.2 split browser integration passed.');
}
main().catch(async error=>{console.error(error);const d=globalThis.qaDebug;if(d){console.error({phase:d.room.state.phase,mode:d.room.state.scoringMode,errors:d.errors,commands:d.commands});await d.control.screenshot({path:path.join(qa,'split-browser-failure.png'),fullPage:true}).catch(()=>{});}process.exitCode=1;}).finally(async()=>{await browser?.close();proxy?.closeAllConnections();if(proxy)await new Promise(resolve=>proxy.close(resolve));await host?.close();});
