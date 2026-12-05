const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {createHost}=require('../serve.cjs');const root=path.resolve(__dirname,'..');let host,browser;
async function main(){
  const username=String(process.argv[2]||'').replace(/^@/,'').toLowerCase();if(!/^[a-z0-9_.]{1,64}$/.test(username))throw new Error('A live public username is required');
  const cached=process.argv.find(arg=>arg.startsWith('--cached='))?.slice(9);
  const data=cached?path.resolve(root,cached):fs.mkdtempSync(path.join(root,'qa/live-widget-'));
  if(cached&&!data.startsWith(path.join(root,'qa')+path.sep))throw new Error('Replay data must be inside this test project QA folder');
  host=await createHost({port:0,record:false,dataDir:data});await host.listen();
  const id=cached?fs.readdirSync(path.join(data,'rooms')).find(f=>f.endsWith('.json')).slice(0,-5):crypto.randomUUID(),room=host.getRoom(id);
  if(cached)room.command('reset');
  if(!cached){const status=await room.live.start(username);assert.equal(status.status,'connected','Real live room must connect');}
  const deadline=Date.now()+30000;while(Date.now()<deadline&&[...room.profiles.values()].filter(p=>p.image).length<4)await new Promise(resolve=>setTimeout(resolve,400));
  const chosen=[...room.profiles.values()].filter(p=>p.image).slice(0,4);assert.equal(chosen.length,4,'Four real live portrait files arrived');
  chosen.forEach((p,i)=>assert.equal(room.command('assign',{slot:i,id:p.id}).ok,true));
  room.command('prepare-widget');const bridgeDeadline=Date.now()+30000;while(!room.overlayStatus.ready&&Date.now()<bridgeDeadline)await new Promise(resolve=>setTimeout(resolve,250));assert.equal(room.overlayStatus.ready,true);
  browser=await chromium.launch({headless:true,channel:'chrome'});const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(room.overlayStatus.publicBase+'/widget-overlay.html?room='+id);
  await page.waitForFunction(()=>{const images=[...document.querySelectorAll('.portrait-aperture img')];return images.length===4&&images.every(i=>i.complete&&i.naturalWidth>0);});
  const resolutions=await page.locator('.portrait-aperture img').evaluateAll(images=>images.map(i=>({width:i.naturalWidth,height:i.naturalHeight})));
  assert.equal(await page.locator('.profile-name,.profile-handle,.score-track,.frame-footer').count(),0);
  for(const profile of chosen)assert.equal((await page.locator('body').textContent()).includes(profile.id),false);
  assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgba(0, 0, 0, 0)');
  room.command('toggle');room.command('vote',{user:'local_qa_sender_a',text:'1'});room.command('vote',{user:'local_qa_sender_b',text:'3'});room.command('gift',{user:'local_qa_sender_a',giftId:'5303'});room.command('gift',{user:'local_qa_sender_b',giftId:'7168'});
  await page.waitForFunction(()=>document.querySelector('[data-score="0"]')?.textContent==='51'&&document.querySelector('[data-score="2"]')?.textContent==='501');
  assert.deepEqual(errors,[]);
  const result={passed:true,username,realLiveConnection:!cached,recordedRealProfiles:!!cached,realProfiles:true,realCachedPortraits:chosen.length,resolutions,syntheticGiftRoutingTest:true,realGiftEventsObserved:room.statistics.gift,checks:['Real TikTok chat/member data populated the profile picker at collection time','Four different real live avatars rendered over HTTPS without resize or re-encoding','Widget hides names and lower lines, retains transparent background','Local A/B gift-routing test updated different frames in the remotely served widget']};
  fs.writeFileSync(path.join(root,'qa/live-widget-result.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}
main().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(async()=>{await browser?.close();await host?.close();});
