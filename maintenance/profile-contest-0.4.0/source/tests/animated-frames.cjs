const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const deps='C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules',{chromium}=require(deps+'/playwright'),sharp=require(deps+'/sharp'),{createHost}=require('../serve.cjs');
const root=path.resolve(__dirname,'..');let host,browser;
async function difference(a,b,sculpture=false){
  const left=await sharp(a).ensureAlpha().raw().toBuffer({resolveWithObject:true}),right=await sharp(b).ensureAlpha().raw().toBuffer();
  let border=0,center=0;for(let y=0;y<left.info.height;y++)for(let x=0;x<left.info.width;x++){
    const index=(y*left.info.width+x)*4;if([0,1,2,3].some(channel=>Math.abs(left.data[index+channel]-right[index+channel])>5)){
      const inset=sculpture?.4:.15;
      if(x>left.info.width*inset&&x<left.info.width*(1-inset)&&y>left.info.height*inset&&y<left.info.height*(1-inset))center++;else border++;
    }
  }return {border,center};
}
async function main(){
  const {frameStyles,classicFrameStyles,animatedFrameStyles,frameAssetId}=await import('../dist/frame-styles.mjs');
  assert.equal(classicFrameStyles.length,15);assert.equal(animatedFrameStyles.length,15);assert.equal(frameStyles.length,30);
  assert.equal(new Set(animatedFrameStyles.map(frame=>frame.pattern)).size,15);assert.equal(new Set(animatedFrameStyles.map(frame=>frame.motion)).size,15);
  assert.equal(new Set(frameStyles.map(frame=>frameAssetId(frame.id))).size,30);
  const data=fs.mkdtempSync(path.join(root,'qa/animated-frames-'));host=await createHost({port:0,record:false,dataDir:data,offline:true});
  const base=await host.listen(),id=crypto.randomUUID(),room=host.getRoom(id);room.command('examples');
  const people=[...room.profiles.values()].slice(0,4),original=fs.readFileSync(path.join(root,'dist/assets/photos/4.jpg'));
  for(const [slot,p] of people.entries()){room.command('assign',{slot,id:p.id});assert.ok(room.importPortrait(p.id,original).ok);}
  const artHashes=[];for(const frame of frameStyles){const bytes=fs.readFileSync(path.join(root,'dist/assets/frames',frame.id+'.webp'));artHashes.push(crypto.createHash('sha256').update(bytes).digest('hex'));const pixel=await sharp(bytes).extract({left:512,top:512,width:1,height:1}).raw().toBuffer();assert.equal(pixel[3],0);}
  assert.equal(new Set(artHashes).size,30);
  browser=await chromium.launch({headless:true,channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});
  const context=await browser.newContext({viewport:{width:1440,height:1100},reducedMotion:'no-preference'}),page=await context.newPage(),widget=await context.newPage(),errors=[];
  for(const p of [page,widget])p.on('pageerror',error=>errors.push(error.message));
  await page.goto(base+'/?room='+id);await page.locator('#frame-style-button').waitFor();
  await widget.goto(base+'/widget-overlay.html?room='+id);await widget.waitForFunction(()=>document.querySelectorAll('.portrait-aperture img').length===4&&[...document.querySelectorAll('.portrait-aperture img')].every(image=>image.naturalWidth===1080));
  await widget.evaluate(()=>window.qaPhotoNodes=[...document.querySelectorAll('.portrait-aperture img')]);
  await page.locator('#frame-style-button').click();assert.equal(await page.locator('.frame-option:visible').count(),15);
  await page.locator('#animated-frames-tab').click();assert.equal(await page.locator('.frame-option:visible').count(),15);
  assert.equal(await page.locator('#animated-frames-tab').getAttribute('aria-selected'),'true');
  for(const group of ['women','men','all']){await page.locator('[data-frame-group="'+group+'"]').click();assert.equal(await page.locator('.frame-option:visible').count(),5);}
  await page.locator('[data-frame-group="every"]').click();
  await page.waitForFunction(()=>[...document.querySelectorAll('.frame-option:not([hidden]) .frame-sample>img')].every(image=>image.naturalWidth===1024));
  await page.screenshot({path:path.join(root,'qa/animated-gallery-desktop.png'),fullPage:true});
  const checks=[];
  for(const frame of animatedFrameStyles){
    await page.locator('button[data-frame-style="'+frame.id+'"]').click();await page.waitForFunction(()=>document.documentElement.dataset.pending==='0');
    await widget.waitForFunction(style=>document.querySelector('#widget-board').dataset.frameStyle===style&&[...document.querySelectorAll('.frame-art')].every(image=>image.complete&&image.naturalWidth===1024),frame.id);
    assert.equal(await widget.evaluate(()=>window.qaPhotoNodes.every((node,i)=>node===document.querySelectorAll('.portrait-aperture img')[i])),true);
    const layer=widget.locator('.frame-motion').first();assert.equal(await layer.getAttribute('data-motion'),frame.motion);
    assert.ok(await layer.evaluate(e=>e.getAnimations({subtree:true}).length)>=8);
    await widget.evaluate(()=>{for(const a of document.getAnimations()){a.pause();a.currentTime=700;}});
    const first=await widget.locator('.portrait-button').first().screenshot({omitBackground:true});
    await widget.evaluate(()=>{for(const a of document.getAnimations())a.currentTime=1950;});
    const second=await widget.locator('.portrait-button').first().screenshot({omitBackground:true}),pixels=await difference(first,second,!!frame.sculpture);
    assert.ok(pixels.border>8,frame.id+' has real changing rendered pixels');assert.equal(pixels.center,0,'Animation never paints over the portrait: '+frame.id);
    fs.writeFileSync(path.join(data,frame.id+'-a.png'),first);fs.writeFileSync(path.join(data,frame.id+'-b.png'),second);checks.push({id:frame.id,motion:frame.motion,changedBorderPixels:pixels.border,changedPhotoPixels:pixels.center});
  }
  // Verify one model really advances with wall time, not just manually seeking animations.
  await widget.evaluate(()=>{for(const a of document.getAnimations())a.play();});
  const before=await widget.locator('.frame-motion .motion-piece').first().evaluate(e=>getComputedStyle(e).transform);await widget.waitForTimeout(220);
  assert.notEqual(await widget.locator('.frame-motion .motion-piece').first().evaluate(e=>getComputedStyle(e).transform),before);
  await page.setViewportSize({width:700,height:700});await page.locator('#frame-style-grid').evaluate(e=>e.scrollTop=e.scrollHeight);await page.waitForTimeout(150);
  const firstPreview=page.locator('.frame-option[data-frame-set="animated"]').first();
  await page.waitForFunction(()=>!document.querySelector('.frame-option[data-frame-set="animated"]').classList.contains('preview-visible'));
  assert.equal(await firstPreview.locator('.motion-piece').first().evaluate(e=>getComputedStyle(e).animationPlayState),'paused',await firstPreview.evaluate(e=>JSON.stringify({className:e.className,top:e.getBoundingClientRect().top,bottom:e.getBoundingClientRect().bottom,rootTop:e.parentElement.getBoundingClientRect().top,rootBottom:e.parentElement.getBoundingClientRect().bottom,scroll:e.parentElement.scrollTop,height:e.parentElement.scrollHeight})));
  await page.locator('[data-close="frame-style-dialog"]').last().click();
  assert.equal(await page.locator('.frame-option[data-frame-set="animated"]').last().locator('.motion-piece').first().evaluate(e=>getComputedStyle(e).animationPlayState),'paused');
  await widget.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});
  assert.equal(await widget.locator('.motion-piece').first().evaluate(e=>getComputedStyle(e).animationPlayState),'paused');
  await widget.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
  room.command('toggle');room.command('vote',{user:'viewer',text:'2'});room.command('gift',{user:'viewer',giftId:'5303',repeat:2});
  await widget.waitForFunction(()=>document.querySelector('[data-score="1"]')?.textContent==='101');
  const run=room.state.runId,ends=room.state.endsAt;room.command('frame-style',{id:'fairy-wings'});await widget.waitForFunction(()=>document.querySelector('.frame-motion').dataset.motion==='wings');
  assert.equal(room.state.runId,run);assert.equal(room.state.endsAt,ends);assert.equal(room.state.giftPoints[1],100);
  for(const width of [1920,1440,768,390]){
    await widget.setViewportSize({width,height:1080});assert.ok(await widget.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const buffer=await widget.screenshot({omitBackground:true,fullPage:true});fs.writeFileSync(path.join(root,'qa/animated-widget-'+width+'.png'),buffer);const stats=await sharp(buffer).stats();assert.equal(stats.channels[3].min,0);
    assert.equal(await widget.evaluate(()=>window.qaPhotoNodes.every((node,i)=>node===document.querySelectorAll('.portrait-aperture img')[i])),true);
  }
  await page.setViewportSize({width:390,height:844});await page.locator('#frame-style-button').click();assert.equal(await page.locator('#animated-frames-tab').getAttribute('aria-selected'),'true');
  assert.ok((await page.locator('#frame-style-dialog').boundingBox()).width<=390);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:path.join(root,'qa/animated-gallery-mobile.png'),fullPage:true});
  await page.locator('#static-frames-tab').focus();await page.keyboard.press('ArrowRight');assert.equal(await page.locator('#animated-frames-tab').getAttribute('aria-selected'),'true');
  await page.keyboard.press('ArrowLeft');assert.equal(await page.locator('#static-frames-tab').getAttribute('aria-selected'),'true');assert.equal(await page.locator('.frame-option:visible').count(),15);
  await page.locator('button[data-frame-style="royal"]').click();await page.waitForFunction(()=>document.documentElement.dataset.pending==='0');await widget.waitForFunction(()=>document.querySelector('.frame-motion').dataset.motion==='none');assert.equal(await widget.locator('.frame-motion:visible').count(),0);
  room.command('frame-style',{id:'heart-beat'});await widget.waitForFunction(()=>document.querySelector('.frame-motion').dataset.motion==='hearts');
  await widget.emulateMedia({reducedMotion:'reduce'});assert.equal(await widget.locator('.motion-piece').first().evaluate(e=>getComputedStyle(e).animationName),'none');
  room.flush();assert.equal(JSON.parse(fs.readFileSync(path.join(data,'rooms',id+'.json'),'utf8')).state.frameStyle,'heart-beat');
  assert.deepEqual(errors,[]);const report={passed:true,classicFrames:15,animatedFrames:15,allUniqueArtwork:true,checks,hdPhotoNodesPreserved:true,liveScoringUnchanged:true,reducedMotion:true,offscreenPreviewsPaused:true,desktopAndMobile:true,errors};fs.writeFileSync(path.join(root,'qa/animated-frames-result.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}
main().catch(error=>{console.error(error.stack);process.exitCode=1;}).finally(async()=>{await browser?.close();await host?.close();});
