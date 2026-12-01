'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {_electron,chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'..'),qa=path.join(root,'qa'),report={scope:'live profile and HTTPS widgets',account:process.env.TIKMNG_QA_LIVE_ACCOUNT||'vnextr',parallelSdkConnections:0,realGiftRouting:'not observed',realLikeRouting:'not observed'};
let app,browser;
async function main(){
 const env={...process.env,TIKMNG_QA_NATIVE_DATA:fs.mkdtempSync(path.join(qa,'live-update-')),TIKMNG_QA_LIVE_ACCOUNT:report.account};delete env.ELECTRON_RUN_AS_NODE;delete env.TIKMNG_DISABLE_NETWORK;
 app=await _electron.launch({executablePath:'D:/TikMnG-Genel-Guncelleme-20261112/launcher-release/node_modules/electron/dist/electron.exe',args:[path.join(__dirname,'live-update-driver.cjs')],cwd:root,env});
 const page=await app.firstWindow(),errors=[];page.on('pageerror',e=>errors.push(e.message));await page.locator('#live-status').waitFor();
 const base=new URL(page.url()).origin,id=new URL(page.url()).searchParams.get('room');
 const state=async()=>await(await fetch(base+'/api/sessions/'+id+'/state')).json();
 const deadline=Date.now()+60000;
 let snapshot;
 while(Date.now()<deadline){snapshot=await state();if(snapshot.live.status==='connected'&&snapshot.profiles.filter(p=>p.source==='live'&&(p.chatCount||p.likeCount||p.giftCount)).length>=2)break;await new Promise(r=>setTimeout(r,500));}
 assert.equal(snapshot.live.status,'connected',snapshot.live.message);
 report.connection='connected';
 const people=snapshot.profiles.filter(p=>p.source==='live'&&(p.chatCount||p.likeCount||p.giftCount));assert(people.length>=2,'Two interacting live participants required');
 const command=async(action,args={})=>(await(await fetch(base+'/api/sessions/'+id+'/commands',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,args})})).json()).result;
 const selectedCount=Math.min(4,people.length);
 for(let slot=0;slot<selectedCount;slot++)assert.equal((await command('assign',{slot,id:people[slot].id})).ok,true);
 await page.waitForFunction(count=>[...document.querySelectorAll('.portrait-aperture>img')].length===count&&[...document.querySelectorAll('.portrait-aperture>img')].every(i=>i.complete&&i.naturalWidth>0),selectedCount,{timeout:30000});
 report.nativePortraits=await page.locator('.portrait-aperture>img').evaluateAll(imgs=>imgs.map(i=>({width:i.naturalWidth,height:i.naturalHeight})));
 let publicURL='';for(let i=0;i<60;i++){const s=await state();if(s.overlay.ready){publicURL=s.overlay.publicBase;break;}if(s.overlay.status==='license-required')break;await new Promise(r=>setTimeout(r,500));}
 assert(publicURL,'HTTPS bridge not ready');
 browser=await chromium.launch({channel:'chrome',headless:true});
 const widget=await browser.newPage({viewport:{width:1256,height:720}}),top=await browser.newPage({viewport:{width:480,height:720}});
 for(const p of [widget,top])p.on('pageerror',e=>errors.push(e.message));
 await widget.goto(publicURL+'/widget-overlay.html?room='+id);await top.goto(publicURL+'/widget-overlay.html?room='+id+'&view=top');
 await widget.waitForFunction(count=>document.querySelectorAll('[data-contestant]').length===4&&[...document.querySelectorAll('.portrait-aperture>img')].length===count&&[...document.querySelectorAll('.portrait-aperture>img')].every(i=>i.complete&&i.naturalWidth>0),selectedCount,{timeout:30000});
 report.httpsPortraits=await widget.locator('.portrait-aperture>img').evaluateAll(imgs=>imgs.map(i=>({width:i.naturalWidth,height:i.naturalHeight})));
 report.nativePortraits=await page.locator('.portrait-aperture>img').evaluateAll(imgs=>imgs.map(i=>({width:i.naturalWidth,height:i.naturalHeight})));assert(report.httpsPortraits.length===selectedCount&&report.nativePortraits.length===selectedCount);assert(report.httpsPortraits.every(i=>i.width>0));
 await command('top-add',{id:people[0].id});await top.waitForFunction(()=>document.querySelector('.top-wins')?.textContent==='1x',null,{timeout:20000});
 await command('duration',{seconds:10});await command('toggle');
 await widget.waitForFunction(()=>document.querySelector('#widget-phase')?.textContent==='Yarışma sürüyor',null,{timeout:15000});
 await page.screenshot({path:path.join(qa,'live-update-control.png'),fullPage:true});await widget.screenshot({path:path.join(qa,'live-update-widget.png')});await top.screenshot({path:path.join(qa,'live-update-top.png')});
 await page.waitForFunction(()=>document.querySelector('#phase')?.textContent==='Tur bitti',null,{timeout:15000});
 const final=await state();
 report.observedProfiles=final.profiles.length;
 report.observedKinds={chat:final.profiles.reduce((n,p)=>n+(p.chatCount||0),0),likes:final.profiles.reduce((n,p)=>n+(p.likeCount||0),0),gifts:final.profiles.reduce((n,p)=>n+(p.giftCount||0),0)};
 report.realGiftRouting=final.state.activity.some(e=>e.kind==='gift'&&e.source==='live')?'observed':'not observed';report.realLikeRouting=final.state.activity.some(e=>e.kind==='like'&&e.source==='live'&&e.points>0)?'observed':'not observed';
 await command('reset');for(let slot=0;slot<4;slot++)await command('unassign',{slot});await command('top-reset');assert.deepEqual((await state()).state.slots,[null,null,null,null]);
 assert.deepEqual(errors,[]);report.result='passed';report.errors=errors;console.log(JSON.stringify(report));
}
main().catch(error=>{report.result='failed';report.error=error.message;console.error(error.message);process.exitCode=1;}).finally(async()=>{fs.writeFileSync(path.join(qa,'live-update-report.json'),JSON.stringify(report,null,2));await browser?.close();if(app){try{await app.evaluate(async()=>{await globalThis.qaContestSession?.close();});}catch{}await app.close();}});
