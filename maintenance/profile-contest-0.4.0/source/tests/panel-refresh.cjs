const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const sharp=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const {createHost}=require('../serve.cjs');
const root=path.resolve(__dirname,'..');let host,browser;
async function main(){
  const data=fs.mkdtempSync(path.join(root,'qa/panel-refresh-'));
  const original=fs.readFileSync(path.join(root,'dist/assets/photos/4.jpg')),requests=[];
  host=await createHost({port:0,record:false,dataDir:data,offline:true,portraits:{maxEntries:2,download:async url=>{requests.push(url);return {bytes:original,extension:'jpg'};}}});
  const base=await host.listen(),id=crypto.randomUUID(),room=host.getRoom(id);
  for(let i=0;i<5;i++){
    room.receive(i===4?'gift':i===3?'like':'chat',{user:{uniqueId:'panel_person'+i,nickname:'Profil '+(i+1),avatarLarger:{urlList:['https://p16.tiktokcdn.com/panel-'+i+'.jpg']}},comment:'DO_NOT_SHOW_THIS_MESSAGE',giftId:'5303',giftName:'Çay',diamondCount:50,giftType:0,repeatCount:2,likeCount:10,common:{msgId:'panel-'+i}});
  }
  const deadline=Date.now()+5000;while([...room.profiles.values()].some(p=>!p.image)&&Date.now()<deadline)await new Promise(r=>setTimeout(r,30));
  assert.equal([...room.profiles.values()].filter(p=>p.image).length,5,'A full lookup cache never blocks incoming profile photos');
  browser=await chromium.launch({headless:true,channel:'chrome'});
  const page=await browser.newPage({viewport:{width:1440,height:1050},reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'/?room='+id);
  const settle=()=>page.waitForFunction(()=>document.documentElement.dataset.pending==='0');
  await page.waitForFunction(()=>document.querySelectorAll('#audience-list [data-person]').length===3);
  assert.equal(await page.locator('.empty-portrait').count(),4);assert.equal(await page.locator('.empty-portrait').first().innerText(),'Bir izleyici seç');
  assert.ok(!(await page.locator('#audience-list').innerText()).includes('DO_NOT_SHOW'));
  await page.locator('[data-slot="0"]').click();await page.locator('#profile-dialog').waitFor();
  assert.ok((await page.locator('#profile-dialog').boundingBox()).width>=900);
  await page.waitForFunction(()=>[...document.querySelectorAll('#profile-picker-list .viewer-photo img')].every(i=>i.complete&&i.naturalWidth===1080));
  const portrait=await page.locator('#profile-picker-list .viewer-photo').first().boundingBox();assert.ok(portrait.width>=90);
  await page.screenshot({path:path.join(root,'qa/panel-picker-1440.png'),fullPage:true});
  await page.locator('#profile-picker-list [data-person="panel_person0"]').click();await settle();
  await page.locator('[data-slot="1"]').click();await page.locator('#profile-picker-list [data-person="panel_person1"]').click();await settle();
  assert.equal(await page.locator('#start-button').isEnabled(),true);
  const widget=await browser.newPage({viewport:{width:1440,height:900}});let fallbackPolls=0;
  widget.on('pageerror',e=>errors.push(e.message));widget.on('request',r=>{if(r.url().includes('/tikmng/media/poll?'))fallbackPolls++;});
  await widget.route('**/tikmng/media/events?*',route=>route.abort());
  await widget.goto(base+'/widget-overlay.html?room='+id);await widget.waitForFunction(()=>document.querySelectorAll('.contestant').length===2);
  await page.locator('#start-button').click();await settle();assert.equal(room.state.phase,'running');assert.equal(await page.locator('.contestant').count(),2);
  await page.keyboard.press('p');await settle();assert.equal(room.state.phase,'paused');
  const frozen=room.state.remainingMs;await page.waitForTimeout(500);assert.equal(room.state.remainingMs,frozen);
  await page.locator('#quick-minutes').fill('0');await page.locator('#quick-seconds').fill('45');await page.locator('#quick-duration-form button').click();await settle();assert.equal(room.state.remainingMs,45000);
  await page.keyboard.press('p');await settle();assert.equal(room.state.phase,'running');
  room.receive('chat',{user:{uniqueId:'voter'},comment:'2',common:{msgId:'panel-vote'}});
  room.receive('gift',{user:{uniqueId:'voter',userId:'9001'},giftId:'999999',diamondCount:37,giftType:0,repeatCount:3,common:{msgId:'panel-gift'}});
  await widget.waitForFunction(()=>document.querySelector('[data-score="1"]')?.textContent==='112');
  const run=room.state.runId,points=JSON.stringify(room.state.giftPoints);
  await page.locator('[data-duration="180"]').click();await settle();assert.ok(room.state.remainingMs<=180000&&room.state.remainingMs>178000);assert.equal(room.state.runId,run);assert.equal(JSON.stringify(room.state.giftPoints),points);
  await page.locator('#finish-button').click();await settle();await page.locator('#start-button').click();await settle();
  assert.deepEqual(room.state.slots,[null,'panel_person1',null,null]);
  await page.locator('[data-slot="0"]').click();await page.locator('#profile-picker-list [data-person="panel_person0"]').click();await settle();
  await page.locator('[data-slot="3"]').click();await page.locator('#profile-picker-list [data-person="panel_person2"]').click();await settle();
  await widget.waitForFunction(()=>document.querySelectorAll('.contestant').length===3);
  assert.deepEqual(await widget.locator('.slot-number').allTextContents(),['1','2','4']);
  await page.locator('#start-button').click();await settle();assert.equal(room.state.phase,'running');assert.equal(await page.locator('.contestant').count(),3);
  await page.locator('#timer-settings').click();await page.locator('[data-timer-preset="300"]').click();await page.locator('[data-time-adjust="-30"]').click();await page.locator('#timer-form .primary').click();await settle();assert.ok(room.state.remainingMs>268000&&room.state.remainingMs<=270000);
  await page.locator('#pause-button').click();await settle();await page.locator('#settings-button').click();await page.locator('#shortcut-key').selectOption('F8');await settle();await page.locator('[data-close="settings-dialog"]').last().click();
  await page.keyboard.press('F8');await settle();assert.equal(room.state.phase,'running');
  await page.locator('#live-user').focus();await page.keyboard.press('p');assert.equal(room.state.phase,'running');
  await page.locator('#pause-button').click();await settle();
  const imageHash=crypto.createHash('sha256').update(original).digest('hex');
  for(const img of await widget.locator('.portrait-aperture img').all()){
    const response=await fetch(new URL(await img.getAttribute('src'),base));assert.equal(crypto.createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex'),imageHash);
  }
  for(const width of [1920,1440,1024,390]){
    await page.setViewportSize({width,height:1050});await widget.setViewportSize({width,height:900});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Operator overflow at '+width);
    assert.ok(await widget.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Widget overflow at '+width);
    const boxes=await widget.locator('.portrait-ring').evaluateAll(items=>items.map(i=>{const r=i.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,width:r.width,height:r.height};}));
    assert.equal(boxes.length,3);for(let i=0;i<boxes.length;i++){assert.ok(Math.abs(boxes[i].y-boxes[0].y)<1);assert.ok(Math.abs(boxes[i].width-boxes[i].height)<1);if(i)assert.ok(boxes[i-1].right<boxes[i].x);}
    const pixels=await sharp(await widget.screenshot({omitBackground:true})).stats();assert.equal(pixels.channels[3].min,0);assert.equal(pixels.channels[3].max,255);
    await page.screenshot({path:path.join(root,'qa/panel-'+width+'.png'),fullPage:true});await widget.screenshot({path:path.join(root,'qa/panel-widget-three-'+width+'.png'),omitBackground:true});
  }
  await page.setViewportSize({width:390,height:844});await page.locator('#finish-button').click();await settle();await page.locator('#start-button').click();await settle();await page.locator('[data-slot="0"]').click();
  assert.ok((await page.locator('#profile-dialog').boundingBox()).width<=390);assert.ok((await page.locator('#profile-picker-list .viewer-photo').first().boundingBox()).width>=80);
  await page.locator('#profile-dialog [data-profile-group="gift"]').click();await page.locator('#profile-picker-list .last-gift').waitFor();assert.match(await page.locator('#profile-picker-list').innerText(),/Çay/);
  assert.ok(!(await page.locator('#profile-picker-list').innerText()).includes('DO_NOT_SHOW'));
  await page.screenshot({path:path.join(root,'qa/panel-picker-mobile.png'),fullPage:true});
  assert.deepEqual(errors,[]);
  assert.ok(fallbackPolls>0);
  const result={passed:true,cacheCapDoesNotBlockPhotos:true,originalPixels:1080,originalBytesPreserved:true,twoAndThreeSelectedInFourSlots:true,emptySlotsExcludedFromWidget:true,slotNumbersPreserved:true,liveTimerEditsPreservePoints:true,presetsAndAdjustments:true,configurableShortcut:true,messageBodiesOmitted:true,giftArtworkVisible:true,desktopAndMobile:true,transparentWidget:true,scoringSurvivesEventStreamFailure:true,fallbackPolls,network:'isolated SDK-shaped fixtures, no real gifts',errors};
  fs.writeFileSync(path.join(root,'qa/panel-refresh-result.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}
main().catch(e=>{console.error(e.stack);process.exitCode=1;}).finally(async()=>{await browser?.close();await host?.close();});
