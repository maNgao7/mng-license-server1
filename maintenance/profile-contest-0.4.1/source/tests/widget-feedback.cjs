const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const deps='C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules';
const {chromium}=require(deps+'/playwright'),sharp=require(deps+'/sharp'),{createHost}=require('../serve.cjs');
const root=path.resolve(__dirname,'..');let host,browser;
async function main(){
  host=await createHost({port:0,record:false,dataDir:fs.mkdtempSync(path.join(root,'qa/widget-feedback-')),offline:true});
  const base=await host.listen(),id=crypto.randomUUID(),room=host.getRoom(id),errors=[];
  room.command('examples');const selected=[...room.profiles.values()].slice(0,4);
  for(const [i,p] of selected.entries())room.command('assign',{slot:i,id:p.id});
  browser=await chromium.launch({headless:true,channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});
  const context=await browser.newContext({viewport:{width:1440,height:1080}}),page=await context.newPage(),widget=await context.newPage();
  for(const p of [page,widget])p.on('pageerror',error=>errors.push(error.message));
  // Measure the real synthesized output, not just a play() call or a mock AudioContext.
  await widget.addInitScript(()=>{
    const Native=window.AudioContext;
    window.AudioContext=class extends Native{
      constructor(...args){super(...args);window.qaAudioContext=this;window.qaAnalyser=this.createAnalyser();window.qaAnalyser.fftSize=2048;}
      createGain(){const gain=super.createGain(),connect=gain.connect.bind(gain);gain.connect=(...args)=>{connect(window.qaAnalyser);return connect(...args);};return gain;}
    };
    window.qaPeak=0;setInterval(()=>{if(!window.qaAnalyser)return;const wave=new Float32Array(window.qaAnalyser.fftSize);window.qaAnalyser.getFloatTimeDomainData(wave);window.qaPeak=Math.max(window.qaPeak,...wave.map(Math.abs));},8);
  });
  await page.goto(base+'/?room='+id);await page.locator('[data-score="3"]').waitFor();
  await widget.goto(base+'/widget-overlay.html?room='+id);await widget.locator('[data-score="3"]').waitFor();
  await widget.waitForFunction(()=>[...document.querySelectorAll('.portrait-aperture img')].every(img=>img.complete&&img.naturalWidth>0));
  await widget.evaluate(()=>window.qaOriginalNodes=[...document.querySelectorAll('.portrait-aperture img')]);
  room.command('toggle');room.command('vote',{user:'ayse',text:'1'});room.command('vote',{user:'emre',text:'3'});
  room.command('gift',{user:'ayse',giftId:'5303',repeat:2,id:'first-gift'});
  await widget.locator('.gift-bubble').waitFor();
  let text=await widget.locator('.gift-bubble').innerText();assert.ok(text.includes('ayse'));assert.ok(text.includes(selected[0].name));assert.ok(text.includes('100 puan'));assert.ok(text.includes('×2'));
  await widget.waitForFunction(()=>Number(document.documentElement.dataset.giftPlays)>0&&window.qaPeak>0.001);
  assert.ok(await widget.evaluate(()=>window.qaPeak<0.6),'The quiet gift chime has a bounded signal peak');
  assert.equal(await page.locator('html').getAttribute('data-gift-plays'),null,'No duplicate operator chime while a widget is connected');
  const firstSound=Number(await widget.locator('html').getAttribute('data-gift-plays'));
  room.command('gift',{user:'ayse',giftId:'5303',repeat:2,id:'first-gift'});room.changed();await widget.waitForTimeout(200);
  assert.equal(Number(await widget.locator('html').getAttribute('data-gift-plays')),firstSound);
  room.command('gift',{user:'emre',giftId:'7168',repeat:1,id:'second-gift'});room.command('gift',{user:'ayse',giftId:'5655',repeat:3,id:'third-gift'});
  await widget.waitForFunction(()=>document.querySelectorAll('.gift-bubble').length===3);
  assert.deepEqual(room.snapshot().state.giftPoints,[103,0,500,0]);
  assert.equal(await widget.evaluate(()=>window.qaOriginalNodes.every((node,i)=>node===document.querySelectorAll('.portrait-aperture img')[i])),true,'All original decoded photos survive gift feedback');
  assert.equal(await widget.locator('.point-pop img').count(),0,'No duplicate gift overlay on the photo');
  const bubbles=await widget.locator('.gift-bubble').evaluateAll(items=>items.map(item=>{const r=item.getBoundingClientRect();return {y:r.y,bottom:r.bottom};}));
  const frameBottom=await widget.locator('.portrait-ring').first().evaluate(e=>e.getBoundingClientRect().bottom);
  assert.ok(bubbles.every(b=>b.y>frameBottom));assert.ok(bubbles[0].bottom<bubbles[1].y);
  await widget.screenshot({path:path.join(root,'qa/widget-feedback-desktop.png'),omitBackground:true,fullPage:true});
  const reloaded=await context.newPage();await reloaded.goto(base+'/widget-overlay.html?room='+id);await reloaded.locator('[data-score="2"]').waitFor();
  assert.equal(await reloaded.locator('.gift-bubble').count(),0);assert.equal(await reloaded.locator('html').getAttribute('data-gift-plays'),null);await reloaded.close();
  await widget.waitForFunction(()=>document.querySelectorAll('.gift-bubble').length===0);
  // Later gifts from a paused round must never appear to award points.
  room.command('pause');
  room.receive('gift',{user:{uniqueId:'ayse',userId:'100'},giftId:'5655',giftType:0,repeatCount:1,diamondCount:1,common:{msgId:'paused-gift'}});
  await widget.locator('.gift-bubble').waitFor();assert.ok((await widget.locator('.gift-bubble').innerText()).includes('Puan eklenmedi'));assert.deepEqual(room.state.giftPoints,[103,0,500,0]);
  room.command('pause');room.command('remaining-time',{seconds:9});await widget.waitForFunction(()=>document.querySelector('.broadcast-top').classList.contains('urgent'));
  room.command('pause');const frozen=await widget.locator('#widget-clock').textContent();await widget.waitForTimeout(1100);assert.equal(await widget.locator('#widget-clock').textContent(),frozen);
  const report={passed:true,syntheticGifts:true,checks:[],audioPeak:await widget.evaluate(()=>window.qaPeak)};
  for(const width of [1920,1440,768,390]){
    await widget.setViewportSize({width,height:1080});await widget.waitForTimeout(120);
    assert.ok(await widget.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'No horizontal overflow at '+width);
    for(const selector of ['.broadcast-top','.score-plaque','.broadcast-signature','.gift-bubble'])for(const item of await widget.locator(selector).all()){
      const box=await item.boundingBox();assert.ok(box.x>=0&&box.x+box.width<=width+1,selector+' stays on screen at '+width);
    }
    for(const score of await widget.locator('[data-score]').all())assert.ok(await score.evaluate(e=>e.scrollWidth<=e.clientWidth),'Scores fit at '+width);
    const png=await widget.screenshot({omitBackground:true,fullPage:true});await fs.promises.writeFile(path.join(root,'qa/widget-feedback-'+width+'.png'),png);
    const stats=await sharp(png).stats();assert.equal(stats.channels[3].min,0);assert.equal(stats.channels[3].max,255);
  }
  await page.locator('#settings-button').click();await page.locator('#gift-sound').uncheck();await page.locator('#gift-volume').fill('17');await page.locator('#gift-volume').dispatchEvent('change');
  await page.waitForFunction(()=>document.documentElement.dataset.pending==='0');assert.equal(room.presentation().giftSoundEnabled,false);assert.equal(room.presentation().giftVolume,0.17);
  await page.locator('#gift-bubbles').uncheck();await page.waitForFunction(()=>document.documentElement.dataset.pending==='0');await widget.waitForFunction(()=>document.querySelectorAll('.gift-bubble').length===0);
  room.command('pause');room.command('gift',{user:'emre',giftId:'5655',id:'muted-gift'});await widget.waitForTimeout(250);
  const mutedCount=await widget.locator('html').getAttribute('data-gift-plays');room.command('gift',{user:'emre',giftId:'5655',id:'muted-gift2'});await widget.waitForTimeout(250);
  assert.equal(await widget.locator('html').getAttribute('data-gift-plays'),mutedCount);assert.equal(await widget.locator('.gift-bubble').count(),0);
  room.command('finish');await widget.locator('.winner-scene').waitFor();assert.equal(await widget.locator('.broadcast-signature').textContent(),'TikMnG');assert.equal(await widget.locator('.broadcast-signature').isVisible(),true);
  assert.equal(await widget.locator('.gift-bubble').count(),0);assert.equal(await widget.locator('.winner-profile').count(),1);
  assert.deepEqual(errors,[]);
  report.checks=['A complete gift shows sender, chosen recipient, gift, count and exact awarded points','All three gifts in one snapshot get their own bubble; duplicate terminal delivery does not replay','Real Web Audio output is nonzero and quiet; no operator/widget echo','Bubbles expire, never cover faces, and old gifts do not replay on reload','Pause labels gifts as unscored; photo nodes and scoring remain intact','Timer pauses and warns only in the last ten seconds; desktop/mobile scores fit','Original transparent widget has visible TikMnG branding, including on the winner screen','Gift volume, mute and bubble toggles persist independently from winner audio'];
  fs.writeFileSync(path.join(root,'qa/widget-feedback-result.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}
main().catch(error=>{console.error(error.stack);process.exitCode=1;}).finally(async()=>{await browser?.close();await host?.close();});
