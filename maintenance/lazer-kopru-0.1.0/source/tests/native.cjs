const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {_electron}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'..'),qa=process.env.LASER_QA_DIR||path.join(root,'qa');let app;
async function main(){
 fs.mkdirSync(qa,{recursive:true});
 const data=fs.mkdtempSync(path.join(qa,'native-')),env={...process.env,LASER_USER_DATA:data};delete env.ELECTRON_RUN_AS_NODE;
 const executablePath=process.env.LASER_TEST_EXE||'D:/TikMnG-Genel-Guncelleme-20261112/launcher-release/node_modules/electron/dist/electron.exe';
 const readySignals=[];
 const launch=async()=>{
  app=await _electron.launch({executablePath,args:process.env.LASER_TEST_EXE?[]:[path.join(root,'desktop.cjs')],cwd:qa,env});
  let stdout='';app.process().stdout.on('data',chunk=>{stdout+=chunk;});
  let pages=app.windows();for(let i=0;i<40&&pages.length<2;i++){await new Promise(r=>setTimeout(r,100));pages=app.windows();}
  const output=pages.find(p=>new URL(p.url()).pathname==='/show'),control=pages.find(p=>new URL(p.url()).pathname==='/');assert(output&&control,'One clean output and one control window');
  await output.waitForFunction(()=>document.documentElement.dataset.ready==='true');
  for(let i=0;i<100&&!stdout.includes('TIKMNG_GAME_READY lazer-kopru');i++)await new Promise(r=>setTimeout(r,50));
  assert.equal(stdout.split(/\r?\n/).filter(line=>line==='TIKMNG_GAME_READY lazer-kopru').length,1,'One stdout readiness marker per real launch');
  assert(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().length===2&&BrowserWindow.getAllWindows().every(w=>w.isVisible())));
  readySignals.push('TIKMNG_GAME_READY lazer-kopru');return {output,control};
 };
 let {output,control}=await launch();const errors=[];for(const p of [output,control])p.on('pageerror',e=>errors.push(e.message));
 const windows=await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().map(w=>({title:w.getTitle(),resizable:w.isResizable(),preferences:w.webContents.getLastWebPreferences()})));assert.equal(windows.length,2);assert(windows.every(w=>w.resizable&&w.preferences.sandbox&&w.preferences.contextIsolation&&!w.preferences.nodeIntegration));
 const paths=await app.evaluate(({app})=>({userData:app.getPath('userData'),appPath:app.getAppPath(),isPackaged:app.isPackaged,versions:process.versions}));assert.equal(paths.userData,data);if(process.env.LASER_TEST_EXE)assert.equal(paths.isPackaged,true);
 assert.equal((await app.evaluate(()=>globalThis.laserDesktop.host.controller.snapshot())).queue.length,0);await output.waitForTimeout(300);assert.equal((await app.evaluate(()=>globalThis.laserDesktop.host.controller.snapshot())).queue.length,0);
 const {spawn}=require('node:child_process');
 const second=spawn(executablePath,process.env.LASER_TEST_EXE?[]:[path.join(root,'desktop.cjs')],{cwd:qa,env,windowsHide:true,stdio:'ignore'});
 const secondExit=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{second.kill();reject(Error('Second instance did not exit'));},10000);second.once('error',e=>{clearTimeout(timer);reject(e);});second.once('exit',(code,signal)=>{clearTimeout(timer);resolve({code,signal});});});assert.equal(secondExit.code,0);assert.equal((await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().length)),2);
 assert.equal(await output.locator('button,textarea,input,dialog').count(),0);assert.equal(await output.locator('body').innerText(),'');
 await control.locator('#show-text').fill('AYŞE');await control.locator('#show-text').evaluate(f=>f.setSelectionRange(4,4));await control.locator('#insert-heart').click();await control.locator('#show-text').pressSequentially(' DENİZ');await control.locator('#duration').fill('10');await control.locator('#write-name').click();await output.waitForTimeout(2200);
 await output.screenshot({path:path.join(qa,'native-clean-name.png')});await control.screenshot({path:path.join(qa,'native-control.png'),fullPage:true});const metrics=await output.evaluate(()=>laserDiagnostics());
 await control.locator('[data-effect="butterfly"]').click();await control.locator('#skip').click();await output.waitForTimeout(2200);await output.screenshot({path:path.join(qa,'native-butterflies.png')});
 await app.evaluate(()=>{globalThis.laserDesktop.control.hide();});await output.bringToFront();await output.keyboard.press('b');await control.waitForFunction(()=>document.visibilityState==='visible');
 await app.evaluate(()=>{const w=globalThis.laserDesktop.output;w.setContentSize(390,694);});assert.equal(await output.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 await control.locator('#clear').click();await control.locator('#duration').fill('2');await control.locator('#write-name').click();await output.waitForTimeout(2300);assert.equal((await app.evaluate(()=>globalThis.laserDesktop.host.controller.snapshot())).queue.length,0);
 await control.locator('[data-tab="atmosphere"]').click();await control.locator('#rocking').fill('35');await control.waitForTimeout(400);
 const saved=await app.evaluate(()=>globalThis.laserDesktop.host.controller.snapshot());assert.equal(saved.settings.rocking,.35);assert.equal(saved.queue.length,0);await app.close();app=null;
 ({output,control}=await launch());const reopened=await app.evaluate(()=>globalThis.laserDesktop.host.controller.snapshot());assert.equal(reopened.settings.text,'AYŞE ♡ DENİZ');assert.equal(reopened.settings.rocking,.35);assert.equal(reopened.queue.length,0);assert.equal(app.windows().length,2);assert.deepEqual(errors,[]);
 fs.writeFileSync(path.join(qa,'native-report.json'),JSON.stringify({result:'passed',executablePath,paths,secondExit,readySignals,checks:['two separate owned windows','stdout ready marker after both windows ready','second instance exits without duplicate windows','clean output without controls','idle until manual start','manual text/heart/animation','B restores hidden controls','compact resizable output','natural finish returns to empty stage','preferences survive restart','no automatic queued replay'],metrics,errors},null,2));console.log(JSON.stringify({result:'passed',packaged:paths.isPackaged,metrics,windows:windows.map(w=>w.title)}));
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{await app?.close();});
