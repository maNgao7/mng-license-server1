const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const sharp=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const {createHost}=require('../serve.cjs');
const root=path.resolve(__dirname,'..');let host,browser;
async function main(){
  const username=String(process.argv[2]||'').replace(/^@/,'').toLowerCase();
  if(!/^[a-z0-9_.]{1,64}$/.test(username))throw new Error('A live public username is required');
  const data=fs.mkdtempSync(path.join(root,'qa/live-audience-'));
  host=await createHost({port:0,record:false,dataDir:data});const base=await host.listen();
  const id=crypto.randomUUID(),room=host.getRoom(id),status=await room.live.start(username);
  assert.equal(status.status,'connected','Real live room connected');
  console.log(JSON.stringify({stage:'connected',username}));
  const eligible=()=>[...room.profiles.values()].filter(p=>p.image&&(p.chatCount>0||p.likeCount>0));
  const until=Date.now()+30000;
  while(Date.now()<until&&(eligible().length<4||!room.statistics.like))await new Promise(resolve=>setTimeout(resolve,400));
  assert.ok(room.statistics.chat>0,'Real chat events arrived');assert.ok(room.statistics.like>0,'Real like events arrived');
  const chosen=eligible().slice(0,4);assert.equal(chosen.length,4,'Four real selectable portraits arrived');
  browser=await chromium.launch({headless:true,channel:'chrome'});
  const operator=await browser.newContext({viewport:{width:1440,height:1000}}),control=await operator.newPage(),errors=[];
  control.on('pageerror',e=>errors.push(e.message));
  await control.goto(base+'/?room='+id);await control.locator('.contestant').last().waitFor();
  const settle=()=>control.waitForFunction(()=>document.documentElement.dataset.pending==='0');await settle();
  for(const group of ['chat','like']){
    const expected=[...room.profiles.values()].filter(p=>p[group+'Count']>0).map(p=>p.id);
    await control.locator('.audience [data-profile-group="'+group+'"]').click();
    const visible=await control.locator('#audience-list [data-person]').evaluateAll(rows=>rows.map(row=>row.dataset.person));
    assert.equal(new Set(visible).size,visible.length,'No duplicate profile rows');
    assert.ok(expected.every(name=>visible.includes(name)),'Observed '+group+' profiles appear in their own tab');
    assert.ok(visible.every(name=>room.profiles.get(name)?.[group+'Count']>0),'No unrelated profiles in '+group+' list');
  }
  for(const [slot,person] of chosen.entries()){
    await control.locator('[data-slot="'+slot+'"]').click();
    await control.locator('#profile-dialog').waitFor({state:'visible'});
    await control.locator('#profile-dialog [data-profile-group="'+(person.chatCount>0?'chat':'like')+'"]').click();
    await control.locator('#profile-picker-list [data-person="'+person.id+'"]').click();await settle();
    assert.equal(await control.locator('#profile-dialog').evaluate(dialog=>dialog.open),false);
    assert.equal(await control.locator('[data-contestant="'+slot+'"]').getAttribute('data-profile'),person.id);
  }
  assert.equal(new Set(room.state.slots).size,4);
  console.log(JSON.stringify({stage:'profiles-selected',frames:4}));
  const qualityDeadline=Date.now()+90000;
  const highResolution=()=>room.state.slots.filter(id=>{const p=room.profiles.get(id);return Math.min(p?.imageWidth||0,p?.imageHeight||0)>=512;}).length;
  while(highResolution()<4&&Date.now()<qualityDeadline)await new Promise(resolve=>setTimeout(resolve,500));
  const bridgeDeadline=Date.now()+30000;
  while(!room.overlayStatus.ready&&Date.now()<bridgeDeadline)await new Promise(resolve=>setTimeout(resolve,300));
  assert.equal(room.overlayStatus.ready,true,'HTTPS bridge ready');
  const viewer=await browser.newContext({viewport:{width:1440,height:900}}),widget=await viewer.newPage();
  widget.on('pageerror',e=>errors.push(e.message));
  await widget.goto(room.overlayStatus.publicBase+'/widget-overlay.html?room='+id);
  await widget.waitForFunction(()=>{const images=[...document.querySelectorAll('.portrait-aperture img')];return images.length===4&&images.every(i=>i.complete&&i.naturalWidth>0);});
  const resolutions=await widget.locator('.portrait-aperture img').evaluateAll(images=>images.map(i=>({width:i.naturalWidth,height:i.naturalHeight})));
  const operatorResolutions=await control.locator('.portrait-aperture img').evaluateAll(images=>images.map(i=>({width:i.naturalWidth,height:i.naturalHeight})));
  assert.deepEqual(operatorResolutions,resolutions,'Operator and HTTPS widget receive identical original resolutions');
  assert.equal(await widget.locator('.profile-name,.profile-handle,.score-track,.frame-footer').count(),0);
  assert.equal(await widget.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgba(0, 0, 0, 0)');
  const pixels=await sharp(await widget.screenshot({omitBackground:true})).stats(),alpha=pixels.channels[3];
  assert.ok(alpha&&alpha.min===0&&alpha.max===255,'Widget is nonblank and has a truly transparent background');
  assert.deepEqual(errors,[]);
  const qualityPassed=resolutions.every(p=>Math.min(p.width,p.height)>=512);
  const result={passed:qualityPassed,functionalPassed:true,qualityPassed,username,realLiveConnection:true,syntheticEvents:false,actualEvents:room.statistics,
    observedProfiles:room.profiles.size,commenters:[...room.profiles.values()].filter(p=>p.chatCount>0).length,
    likers:[...room.profiles.values()].filter(p=>p.likeCount>0).length,selectedFrames:4,resolutions,operatorResolutions,highResolutionFrames:highResolution(),actualHTTPS:true,
    checks:['Real chat and like profiles appear in separate lists without duplicates','Four distinct profiles selected by clicking frames and the live profile picker','Original photos load over the actual HTTPS relay','Widget remains transparent with no usernames or lower lines']};
  fs.writeFileSync(path.join(root,'qa/live-audience-'+username+'.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
  if(!qualityPassed)process.exitCode=2;
}
main().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(async()=>{await browser?.close();await host?.close();});
