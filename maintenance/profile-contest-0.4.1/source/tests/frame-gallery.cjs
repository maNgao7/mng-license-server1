const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const deps='C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules',{chromium}=require(deps+'/playwright'),sharp=require(deps+'/sharp'),{createHost}=require('../serve.cjs');
const root=path.resolve(__dirname,'..');let host,browser;
async function main(){
  const {classicFrameStyles:frameStyles,frameAssetId,awardAssetId}=await import('../dist/frame-styles.mjs');
  host=await createHost({port:0,record:false,dataDir:fs.mkdtempSync(path.join(root,'qa/frame-gallery-')),offline:true});
  const base=await host.listen(),id=crypto.randomUUID(),room=host.getRoom(id);room.command('examples');
  const selected=[...room.profiles.values()].slice(0,4);for(const [i,p] of selected.entries())room.command('assign',{slot:i,id:p.id});
  const original=fs.readFileSync(path.join(root,'dist/assets/photos/4.jpg'));for(const p of selected)assert.ok(room.importPortrait(p.id,original).ok);
  const hashes=[];for(const frame of frameStyles){const response=await fetch(base+'/tikmng/media/file/'+frameAssetId(frame.id));assert.equal(response.status,200);assert.equal(response.headers.get('content-type'),'image/webp');const bytes=Buffer.from(await response.arrayBuffer());hashes.push(crypto.createHash('sha256').update(bytes).digest('hex'));const pixel=await sharp(bytes).extract({left:512,top:512,width:1,height:1}).raw().toBuffer();assert.equal(pixel[3],0,'Every frame aperture is truly transparent');}
  assert.equal(frameStyles.length,15);assert.equal(new Set(hashes).size,15);for(const group of ['women','men','all'])assert.equal(frameStyles.filter(frame=>frame.group===group).length,5);
  assert.equal((await fetch(base+'/tikmng/media/file/'+awardAssetId)).status,200);
  browser=await chromium.launch({headless:true,channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});
  const context=await browser.newContext({viewport:{width:1440,height:1100},reducedMotion:'reduce'}),page=await context.newPage(),widget=await context.newPage(),errors=[];
  for(const p of [page,widget])p.on('pageerror',error=>errors.push(error.message));
  await page.goto(base+'/?room='+id);await page.locator('.frame-art').last().waitFor();
  await widget.goto(base+'/widget-overlay.html?room='+id);await widget.waitForFunction(()=>document.querySelectorAll('.frame-art').length===4&&[...document.querySelectorAll('.portrait-aperture img')].every(image=>image.naturalWidth===1080));
  await widget.evaluate(()=>window.qaPhotoNodes=[...document.querySelectorAll('.portrait-aperture img')]);
  await page.locator('#frame-style-button').click();assert.equal(await page.locator('.frame-option:visible').count(),15);
  await page.waitForFunction(()=>[...document.querySelectorAll('.frame-option:not([hidden]) .frame-sample>img')].every(image=>image.complete&&image.naturalWidth===1024));
  await page.screenshot({path:path.join(root,'qa/frame-gallery-desktop.png'),fullPage:true});
  for(const group of ['women','men','all']){await page.locator('[data-frame-group="'+group+'"]').click();assert.equal(await page.locator('.frame-option:visible').count(),5);}
  await page.locator('[data-frame-group="every"]').click();
  for(const frame of frameStyles){
    await page.locator('button[data-frame-style="'+frame.id+'"]').click();await page.waitForFunction(()=>document.documentElement.dataset.pending==='0');
    await widget.waitForFunction(style=>document.querySelector('#widget-board').dataset.frameStyle===style,frame.id);
    await widget.waitForFunction(()=>[...document.querySelectorAll('.frame-art')].every(image=>image.complete&&image.naturalWidth===1024));
    assert.equal(await widget.evaluate(()=>window.qaPhotoNodes.every((node,i)=>node===document.querySelectorAll('.portrait-aperture img')[i])),true,'Frame changes preserve decoded HD photo nodes');
  }
  await page.locator('button[data-frame-style="deco"]').click();await page.waitForFunction(()=>document.documentElement.dataset.pending==='0');await page.locator('[data-close="frame-style-dialog"]').last().click();
  room.command('toggle');room.command('vote',{user:'viewer_a',text:'3'});room.command('gift',{user:'viewer_a',giftId:'7168',repeat:2});
  await widget.waitForFunction(()=>document.querySelector('[data-score="2"]').textContent==='1.001');
  const clock=await widget.locator('.broadcast-top').evaluate(e=>{const s=getComputedStyle(e);return {background:s.backgroundColor,border:s.borderTopWidth,shadow:s.boxShadow};});assert.equal(clock.background,'rgba(0, 0, 0, 0)');assert.equal(clock.border,'0px');assert.equal(clock.shadow,'none');
  assert.equal(await widget.locator('#widget-phase').isVisible(),false);assert.equal(await widget.locator('#widget-round,.broadcast-time-track').count(),0);
  for(const width of [1920,1440,768,390]){
    await widget.setViewportSize({width,height:1080});await page.setViewportSize({width,height:1100});
    assert.ok(await widget.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const frames=await widget.locator('.portrait-mount').evaluateAll(elements=>elements.map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,width:r.width,height:r.height};}));
    for(const [i,box] of frames.entries()){assert.ok(Math.abs(box.width-box.height)<1);assert.ok(Math.abs(box.y-frames[0].y)<1);if(i)assert.ok(box.x>frames[i-1].right);}
    for(const score of await widget.locator('[data-score]').all())assert.ok(await score.evaluate(e=>e.scrollWidth<=e.clientWidth));
    const png=await widget.screenshot({omitBackground:true,fullPage:true});fs.writeFileSync(path.join(root,'qa/frames-redesign-'+width+'.png'),png);const stats=await sharp(png).stats();assert.equal(stats.channels[3].min,0);assert.equal(stats.channels[3].max,255);
  }
  await page.setViewportSize({width:1440,height:1100});await widget.setViewportSize({width:1440,height:1100});room.command('finish');
  await widget.locator('.award-scene').waitFor();await widget.waitForFunction(()=>document.querySelector('.award-art')?.naturalWidth===1200);assert.equal(await widget.locator('.winner-profile').count(),1);assert.equal(await widget.locator('.winner-heading strong').textContent(),'WINNER');
  assert.equal(await widget.locator('.winner-portrait img').evaluate(image=>image.naturalWidth),1080);assert.equal(await widget.locator('.broadcast-top').isVisible(),false);
  assert.ok((await widget.locator('.winner-portrait').boundingBox()).width>=300,'Large winner profile');
  await widget.waitForFunction(()=>document.documentElement.dataset.winnerPlays==='1');
  await widget.screenshot({path:path.join(root,'qa/winner-redesign-desktop.png'),omitBackground:true,fullPage:true});
  for(const width of [768,390]){await widget.setViewportSize({width,height:1000});const box=await widget.locator('.winner-portrait').boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width);assert.ok(Math.abs(box.width-box.height)<1);await widget.screenshot({path:path.join(root,'qa/winner-redesign-'+width+'.png'),omitBackground:true,fullPage:true});}
  const oldRound=room.state.round;await page.locator('#start-button').click();await page.waitForFunction(()=>document.documentElement.dataset.pending==='0');assert.equal(room.state.phase,'idle');assert.equal(room.state.round,oldRound+1);assert.deepEqual(room.state.slots,[null,null,selected[2].id,null]);
  assert.equal(await page.locator('.empty-portrait').count(),3);assert.equal(await page.locator('#start-button').isDisabled(),true);await widget.waitForFunction(()=>document.querySelectorAll('.contestant').length===1);
  room.command('assign',{slot:0,id:selected[0].id});room.command('toggle');room.command('vote',{user:'b',text:'1'});room.command('finish');
  await widget.locator('.winner-profile[data-winner-slot="0"]').waitFor();room.state.resultEndsAt=Date.now()+300;room.changed();
  await page.waitForFunction(()=>document.querySelector('#phase').textContent==='Hazır');assert.deepEqual(room.state.slots,[selected[0].id,null,null,null]);assert.equal(room.state.phase,'idle');assert.equal(room.state.frameStyle,'deco');
  assert.deepEqual(errors,[]);const report={passed:true,frameCount:15,uniqueArt:15,groups:{women:5,men:5,shared:5},originalPhotosPreserved:true,manualAndAutomaticWinnerRetention:true,transparentTimer:true,largeWinner:true,localOnly:true};fs.writeFileSync(path.join(root,'qa/frame-gallery-result.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}
main().catch(error=>{console.error(error.stack);process.exitCode=1;}).finally(async()=>{await browser?.close();await host?.close();});
