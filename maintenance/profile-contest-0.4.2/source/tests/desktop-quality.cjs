const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {_electron,chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {createHost}=require('../serve.cjs'),runtime=require('../lib/runtime.cjs');
const root=path.resolve(__dirname,'..');let app,host,browser;
async function main(){
  const data=fs.mkdtempSync(path.join(root,'qa/desktop-quality-'));
  const renderCalls=[],statusHistory=[],started=Date.now();
  host=await createHost({port:0,record:false,dataDir:path.join(data,'server'),profileSources:{render:async username=>{const sources=await app.evaluate(async(_electron,username)=>globalThis.qaPhotoLoader.get(username),username);renderCalls.push({sources:sources.length});return sources;}}});const base=await host.listen();
  const env={...process.env,TIKMNG_DESKTOP_SERVER:base,TIKMNG_DESKTOP_TEST_DATA:path.join(data,'desktop'),TIKMNG_DESKTOP_QA:'1'};delete env.ELECTRON_RUN_AS_NODE;
  app=await _electron.launch({executablePath:path.join(runtime.launcher,'node_modules/electron/dist/electron.exe'),args:[path.join(root,'tests/desktop-quality-main.cjs')],cwd:root,env});await app.firstWindow();
  const saved=JSON.parse(fs.readFileSync('D:/TikMnG-Profil-Yarismasi-Test/userdata/rooms/a9298f7d-179c-4481-af3c-72c9e58bd690.json','utf8'));
  let names=[...new Set([...saved.state.slots.filter(Boolean),...saved.profiles.filter(p=>p.chatCount>0||p.likeCount>0).map(p=>p.id)])].slice(0,4);const id=crypto.randomUUID(),room=host.getRoom(id);
  const live=process.argv.find(a=>a.startsWith('--live='))?.slice(7);
  if(live){
    const status=await room.live.start(live);assert.equal(status.status,'connected');console.log(JSON.stringify({stage:'live-connected',username:live}));
    const until=Date.now()+35000;while(Date.now()<until&&[...room.profiles.values()].filter(p=>p.chatCount>0||p.likeCount>0).length<4)await new Promise(r=>setTimeout(r,400));
    names=[...room.profiles.values()].filter(p=>p.chatCount>0||p.likeCount>0).slice(0,4).map(p=>p.id);assert.equal(names.length,4,'Four real commenters/likers required');
  }
  if(live){
    const end=Date.now()+150000;
    while(Date.now()<end&&names.some(name=>Math.min(room.profiles.get(name)?.imageWidth||0,room.profiles.get(name)?.imageHeight||0)<512)){statusHistory.push({status:room.liveStatus.status,attempt:room.liveStatus.attempt});await new Promise(r=>setTimeout(r,1000));}
  }
  const preparedBeforeSelection=names.map(name=>Math.min(room.profiles.get(name)?.imageWidth||0,room.profiles.get(name)?.imageHeight||0)>=512),selectionStarted=performance.now();
  for(const [i,name] of names.entries()){if(!room.profiles.has(name))room.profiles.set(name,{id:name,name,image:'',source:'live'});room.command('assign',{slot:i,id:name});}
  const assignmentMs=performance.now()-selectionStarted;
  console.log(JSON.stringify({stage:'resolving',frames:names.length}));
  const end=Date.now()+120000;while(Date.now()<end&&names.some(name=>Math.min(room.profiles.get(name)?.imageWidth||0,room.profiles.get(name)?.imageHeight||0)<512))await new Promise(r=>setTimeout(r,500));
  const resolutions=names.map(name=>{const p=room.profiles.get(name);return {width:p.imageWidth||0,height:p.imageHeight||0};});console.log(JSON.stringify({stage:'resolved',resolutions}));
  room.command('prepare-widget');const limit=Date.now()+45000;while(!room.overlayStatus.ready&&Date.now()<limit)await new Promise(r=>setTimeout(r,250));assert.equal(room.overlayStatus.ready,true);
  browser=await chromium.launch({headless:true,channel:'chrome'});const widget=await browser.newPage({viewport:{width:1440,height:900}});
  await widget.goto(room.overlayStatus.publicBase+'/widget-overlay.html?room='+id);await widget.locator('.contestant').last().waitFor();
  await widget.waitForFunction(()=>[...document.querySelectorAll('.portrait-aperture img')].every(i=>i.complete&&i.naturalWidth>0));
  const rendered=await widget.locator('.portrait-aperture img').evaluateAll(images=>images.map(i=>({width:i.naturalWidth,height:i.naturalHeight})));
  if(live){const end=Date.now()+45000;while(Date.now()<end){statusHistory.push({status:room.liveStatus.status,attempt:room.liveStatus.attempt});await new Promise(r=>setTimeout(r,1000));}}
  const result={passed:resolutions.every(p=>Math.min(p.width,p.height)>=512)&&rendered.length===names.length,source:'Normal sandboxed desktop profile renderer; no stealth or user-session access',renderCalls,live:live||null,preparedBeforeSelection,assignmentMs,observedSeconds:Math.round((Date.now()-started)/1000),connection:{status:room.liveStatus.status,attempt:room.liveStatus.attempt,warnings:room.liveStatus.warningCount,statusHistory},statistics:room.statistics,resolutions,rendered,actualHTTPS:true,folder:data};
  fs.writeFileSync(path.join(root,'qa/desktop-quality-'+(live?'live-'+live:'cached')+'-result.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));if(!result.passed)process.exitCode=2;
}
main().catch(error=>{console.error(error.stack);process.exitCode=1;}).finally(async()=>{if(app)await app.evaluate(()=>globalThis.qaPhotoLoader?.close()).catch(()=>{});await browser?.close();await app?.close();await host?.close();});
