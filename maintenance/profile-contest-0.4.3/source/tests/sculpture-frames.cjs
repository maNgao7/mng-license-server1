const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const deps='C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const {chromium}=require(deps+'/playwright'),sharp=require(deps+'/sharp'),{createHost}=require('../serve.cjs');
const root=path.resolve(__dirname,'..');let host,browser;
async function main(){
  const {frameStyles,frameURL}=await import('../dist/frame-styles.mjs'),frames=frameStyles.filter(frame=>frame.sculpture);
  assert.equal(frames.length,6);assert.equal(new Set(frames.map(frame=>frame.sculpture)).size,6);
  const data=fs.mkdtempSync(path.join(root,'qa/sculpture-frames-'));
  host=await createHost({port:0,record:false,dataDir:data,offline:true});const base=await host.listen(),id=crypto.randomUUID(),room=host.getRoom(id);
  room.command('examples');const people=[...room.profiles.values()].slice(0,4);
  for(const [slot,person] of people.entries()){
    room.command('assign',{slot,id:person.id});assert.ok(room.importPortrait(person.id,fs.readFileSync(path.join(root,'dist/assets/photos/4.jpg'))).ok);
  }
  browser=await chromium.launch({headless:true,channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});
  const context=await browser.newContext({viewport:{width:1440,height:1080},reducedMotion:'no-preference'}),page=await context.newPage(),widget=await context.newPage(),errors=[];
  for(const surface of [page,widget])surface.on('pageerror',error=>errors.push(error.message));
  await page.goto(base+'/?room='+id);await widget.goto(base+'/widget-overlay.html?room='+id);
  await widget.waitForFunction(()=>document.querySelectorAll('.portrait-aperture img').length===4&&[...document.querySelectorAll('.portrait-aperture img')].every(image=>image.naturalWidth>500));
  await widget.evaluate(()=>window.qaPortraits=[...document.querySelectorAll('.portrait-aperture img')]);
  const checks=[],composites=[];
  for(const frame of frames){
    room.command('frame-style',{id:frame.id});
    await widget.waitForFunction(id=>document.querySelector('#widget-board').dataset.frameStyle===id&&[...document.querySelectorAll('.frame-art')].every(image=>image.complete&&image.naturalWidth===1024),frame.id);
    assert.equal(await widget.locator('#widget-board').getAttribute('data-frame-material'),'sculpture');
    assert.equal(await widget.evaluate(()=>window.qaPortraits.every((image,i)=>image===document.querySelectorAll('.portrait-aperture img')[i])),true);
    const response=await fetch(base+'/'+frameURL(frame.id).replace(/^\.\//,''));assert.equal(response.status,200);const bytes=Buffer.from(await response.arrayBuffer());
    const center=await sharp(bytes).extract({left:512,top:512,width:1,height:1}).raw().toBuffer();assert.equal(center[3],0);
    await widget.evaluate(()=>{for(const animation of document.getAnimations()){animation.pause();animation.currentTime=700;}});
    const first=await widget.locator('.portrait-button').first().screenshot({omitBackground:true});
    await widget.evaluate(()=>{for(const animation of document.getAnimations())animation.currentTime=2600;});
    const second=await widget.locator('.portrait-button').first().screenshot({omitBackground:true});
    const a=await sharp(first).ensureAlpha().raw().toBuffer({resolveWithObject:true}),b=await sharp(second).ensureAlpha().raw().toBuffer();
    let changed=0,photoChanges=0;for(let y=0;y<a.info.height;y++)for(let x=0;x<a.info.width;x++){
      const offset=(y*a.info.width+x)*4;if([0,1,2,3].some(channel=>Math.abs(a.data[offset+channel]-b[offset+channel])>5)){
        changed++;if(x>a.info.width*.4&&x<a.info.width*.6&&y>a.info.height*.4&&y<a.info.height*.6)photoChanges++;
      }
    }
    fs.writeFileSync(path.join(data,frame.id+'-first.png'),first);fs.writeFileSync(path.join(data,frame.id+'-second.png'),second);
    assert.ok(changed>50,frame.name+' must visibly animate: '+JSON.stringify({changed,styles:await widget.locator('.frame-motion').first().evaluate(e=>({mask:getComputedStyle(e).maskImage,display:getComputedStyle(e).display,motion:e.dataset.sculpture,children:[...e.children].map(c=>({type:c.className,animation:getComputedStyle(c).animationName,opacity:getComputedStyle(c).opacity,display:getComputedStyle(c).display})),animations:e.getAnimations({subtree:true}).length})),errors}));assert.equal(photoChanges,0,frame.name+' cannot animate over the face');
    assert.equal(await widget.locator('.frame-motion').first().evaluate(e=>getComputedStyle(e).maskImage.includes('sculpture-1')),true);
    const thumbnail=await sharp(first).resize(400,400).png().toBuffer();composites.push({input:thumbnail,left:(checks.length%3)*400,top:Math.floor(checks.length/3)*400});
    fs.writeFileSync(path.join(data,frame.id+'.png'),first);checks.push({name:frame.name,id:frame.id,bytes:bytes.length,changedPixels:changed,photoChanges});
  }
  await sharp({create:{width:1200,height:800,channels:4,background:'#151920'}}).composite(composites).png().toFile(path.join(root,'qa/sculpture-contact.png'));
  await widget.evaluate(()=>{for(const animation of document.getAnimations())animation.play();});
  const before=await widget.locator('.sculpture-jewels').first().evaluate(e=>getComputedStyle(e).opacity);await widget.waitForTimeout(240);
  assert.notEqual(await widget.locator('.sculpture-jewels').first().evaluate(e=>getComputedStyle(e).opacity),before);
  room.command('toggle');room.command('vote',{user:'viewer',text:'2'});room.command('gift',{user:'viewer',giftId:'5303',repeat:2});
  await widget.waitForFunction(()=>document.querySelector('[data-score="1"]')?.textContent==='101');
  const run=room.state.runId,ends=room.state.endsAt;room.command('frame-style',{id:'cloud-drift'});await widget.waitForFunction(()=>document.querySelector('.frame-motion').dataset.sculpture==='sultan');
  assert.equal(room.state.runId,run);assert.equal(room.state.endsAt,ends);
  for(const width of [1920,1440,768,390]){
    await widget.setViewportSize({width,height:1080});assert.ok(await widget.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    const buffer=await widget.screenshot({omitBackground:true,fullPage:true});fs.writeFileSync(path.join(root,'qa/sculpture-widget-'+width+'.png'),buffer);assert.equal((await sharp(buffer).stats()).channels[3].min,0);
  }
  await page.locator('#frame-style-button').click();await page.locator('#animated-frames-tab').click();
  assert.equal(await page.locator('.frame-option[data-frame-material="sculpture"]:visible').count(),6);
  await page.screenshot({path:path.join(root,'qa/sculpture-gallery-desktop.png'),fullPage:true});
  await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:path.join(root,'qa/sculpture-gallery-mobile.png'),fullPage:true});
  await page.locator('[data-close="frame-style-dialog"]').last().click();
  assert.equal(await page.locator('.frame-option[data-frame-material="sculpture"] .sculpture-sheen').first().evaluate(e=>getComputedStyle(e,'::before').animationPlayState),'paused');
  await widget.emulateMedia({reducedMotion:'reduce'});
  assert.equal(await widget.locator('.sculpture-sheen').first().evaluate(e=>getComputedStyle(e,'::before').animationName),'none');
  room.command('frame-style',{id:'royal'});await widget.waitForFunction(()=>document.querySelector('#widget-board').dataset.frameMaterial==='flat');
  assert.equal(await widget.locator('.portrait-aperture').first().evaluate(e=>getComputedStyle(e).borderRadius),'0px');
  assert.equal(await widget.evaluate(()=>window.qaPortraits.every((image,i)=>image===document.querySelectorAll('.portrait-aperture img')[i])),true);
  room.flush();assert.deepEqual(errors,[]);
  const report={passed:true,sculptedFrames:6,classicFrames:15,otherAnimatedFrames:9,checks,hdNodesPreserved:true,liveScoring:true,transparentWidget:true,reducedMotion:true,errors};
  fs.writeFileSync(path.join(root,'qa/sculpture-frames-result.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}
main().catch(error=>{console.error(error.stack);process.exitCode=1;}).finally(async()=>{await browser?.close();await host?.close();});
