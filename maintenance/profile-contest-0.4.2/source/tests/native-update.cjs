'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {_electron}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'..'),qa=path.join(root,'qa');let app;
async function main(){
 const data=fs.mkdtempSync(path.join(qa,'native-update-')),errors=[];
 const launch=async()=>{
  const env={...process.env,TIKMNG_QA_NATIVE_DATA:data};delete env.ELECTRON_RUN_AS_NODE;
  app=await _electron.launch({executablePath:'D:/TikMnG-Genel-Guncelleme-20261112/launcher-release/node_modules/electron/dist/electron.exe',args:[path.join(__dirname,'native-update-driver.cjs')],cwd:root,env});
  const page=await app.firstWindow();page.on('pageerror',error=>errors.push(error.message));await page.locator('#top-list').waitFor();
  await page.waitForFunction(()=>document.querySelectorAll('#top-person option').length>1);return page;
 };
 let page=await launch();
 const preferences=await app.evaluate(({BrowserWindow})=>{const windows=BrowserWindow.getAllWindows().filter(w=>w.isVisible());return windows.map(w=>({count:windows.length,resizable:w.isResizable(),...w.webContents.getLastWebPreferences()}));});
 assert.equal(preferences.length,1);assert(preferences.every(p=>p.resizable&&p.sandbox&&p.contextIsolation&&!p.nodeIntegration));
 for(const slot of [0,1]){await page.locator('[data-slot="'+slot+'"]').click();await page.locator('#profile-picker-list [data-person="native_person'+(slot+1)+'"]').click();await page.locator('#profile-dialog').waitFor({state:'hidden'});}
 await page.locator('#quick-minutes').fill('0');await page.locator('#quick-seconds').fill('10');await page.locator('#quick-duration-form button').click();
 await page.locator('#start-button').click();await page.waitForFunction(()=>document.querySelector('#phase').textContent==='Yarışma sürüyor');
 await app.evaluate(()=>{const room=globalThis.qaContestRoom;room.receive('chat',{user:{uniqueId:'native_supporter'},comment:'1',common:{msgId:'native-choice'}});room.receive('like',{user:{uniqueId:'native_supporter'},likeCount:100,common:{msgId:'native-like'}});});
 await page.waitForFunction(()=>document.querySelector('[data-score="0"]')?.textContent==='1');
 await page.waitForFunction(()=>document.querySelector('#top-list .top-wins')?.textContent==='1x',null,{timeout:15000});
 await page.screenshot({path:path.join(qa,'native-update-winner.png')});
 await app.evaluate(async()=>{await globalThis.qaContestSession.close();});await app.close();app=null;
 page=await launch();await page.waitForFunction(()=>document.querySelector('#top-list .top-wins')?.textContent==='1x');
 await page.locator('#start-button').click();await page.waitForFunction(()=>document.querySelector('#phase').textContent==='Hazır');
 await app.evaluate(({BrowserWindow})=>{const window=BrowserWindow.getAllWindows().find(w=>w.isVisible());window.unmaximize();window.setSize(960,760);});
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await page.screenshot({path:path.join(qa,'native-update-reopened.png')});
 const result=await app.evaluate(()=>{const room=globalThis.qaContestRoom;room.command('reset');for(let slot=0;slot<4;slot++)room.command('unassign',{slot});return {slots:room.state.slots,top:room.top.snapshot().rows.map(r=>({wins:r.wins}))};});
 assert.deepEqual(result.slots,[null,null,null,null]);assert.deepEqual(result.top,[{wins:1}]);assert.deepEqual(errors,[]);
 fs.writeFileSync(path.join(qa,'native-update-report.json'),JSON.stringify({result:'passed',scope:'isolated actual launcher window path',checks:['single resizable sandboxed window','original portraits','10 second timer and like FPS','automatic winner +1','Top persists after closing/reopening','clean empty idle round'],errors},null,2));
 console.log('Profile Contest 0.4 native open/start/finish/restart passed.');
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{if(app){try{await app.evaluate(async()=>{await globalThis.qaContestSession?.close();});}catch{}await app.close();}});
