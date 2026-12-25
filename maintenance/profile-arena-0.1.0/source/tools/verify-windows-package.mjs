import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {spawn,execFileSync} from 'node:child_process';
const require=createRequire(import.meta.url);
process.env.PW_TEST_SCREENSHOT_NO_FONTS_READY='1';
const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=process.env.ARENA_PACKAGE_ROOT || 'D:/TikMnG-ProfileArena-0.1.0-release';
const stage=process.env.ARENA_SMOKE_STAGE || path.join(root,'Profil-Arenasi-0.1.0-Windows');
const output=path.join(root,'portable-qa');fs.mkdirSync(output,{recursive:true});
const data=path.join(output,'fresh-user-'+Date.now());
const report={at:new Date().toISOString(),stage,errors:[]};
const env={...process.env,PROFILE_ARENA_TEST_DATA_ROOT:data,POST_VS_PORT:'44265'};
delete env.ELECTRON_RUN_AS_NODE;delete env.NODE_PATH;delete env.NODE_OPTIONS;
delete env.PROFILE_ARENA_DATA_ROOT;delete env.POST_VS_DATA_ROOT;
for(const name of Object.keys(env))if(/^(?:MNG_LIVE_OWNER|MNG_FORZA_PUBLISHER|MNG_LIVE_BROKER)/.test(name))delete env[name];
let desktop,browser;
try{
  desktop=spawn(path.join(stage,'ProfilArenasi.exe'),[],{env,cwd:stage,stdio:'ignore',windowsHide:true});
  const readyFile=path.join(data,'desktop-ready.json');
  for(let attempt=0;attempt<200&&!fs.existsSync(readyFile);attempt++){
    if(desktop.exitCode!==null)throw Error('Packaged application exited: '+desktop.exitCode);
    await new Promise(r=>setTimeout(r,100));
  }
  const ready=JSON.parse(fs.readFileSync(readyFile,'utf8'));
  report.nativePid=ready.pid;report.nativeReady=ready.ready;
  assert.equal(ready.pid,desktop.pid);
  browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  const page=await browser.newPage({viewport:{width:1440,height:1100}});page.on('pageerror',e=>report.errors.push(e.message));
  await page.goto(ready.controlUrl);
  await page.waitForSelector('[data-arena-pick="left"]');
  await page.waitForFunction(()=>document.querySelector('.preview-frame iframe')?.contentDocument?.querySelector('.duel-share-track'));
  const key=new URL(ready.controlUrl).searchParams.get('key');
  const state=await fetch(ready.baseUrl+'/api/state?view=admin&key='+encodeURIComponent(key)).then(r=>r.json());
  assert.equal(state.phase,'idle');assert.equal(state.owner,null);assert.equal(state.opponent,null);
  assert.deepEqual(state.totalScores,{left:0,right:0});
  report.freshState={phase:state.phase,emptyProfiles:true,emptyScores:true};
  const [preview]=await Promise.all([page.waitForEvent('popup'),page.locator('a[data-local-view="preview"]:not([data-animation-preview])').click()]);
  await preview.waitForSelector('.duel-share-track');
  report.joinedTracks=await preview.locator('.duel-share-track').count();assert.equal(report.joinedTracks,1);
  await preview.screenshot({path:path.join(output,'portable-preview.png')});await preview.close();
  const [demo]=await Promise.all([page.waitForEvent('popup'),page.locator('#arena-animation-preview').click()]);
  await demo.locator('[data-arena-demo="left"]').click();
  assert.equal(await demo.locator('[data-score="left"]').textContent(),'1');
  await demo.locator('[data-arena-demo="winner"]').click();
  await demo.waitForSelector('.arena-result');
  await demo.screenshot({path:path.join(output,'portable-celebration.png')});
  await demo.close();
  const publicResponse=await fetch(ready.baseUrl+'/widget/view/post-vs?view=bar&key='+encodeURIComponent(key));
  assert.equal(publicResponse.status,200);
  const doc=await publicResponse.text();
  assert.match(doc,/duel-share-track/);assert.match(doc,/data:image\/png;base64/);
  report.bundledApprovedDocument={status:publicResponse.status,bytes:Buffer.byteLength(doc)};
  if(process.env.ARENA_VERIFY_HTTPS==='1'){
    let meta;
    for(let attempt=0;attempt<16;attempt++){
      meta=await fetch(ready.baseUrl+'/api/meta?key='+encodeURIComponent(key)).then(r=>r.json());
      if(meta.broadcastUrl)break;await new Promise(r=>setTimeout(r,500));
    }
    assert.ok(meta.broadcastUrl,'Approved HTTPS widget link is required for this check.');
    report.httpsViews=[];
    for(const view of ['profiles','bar','winners']){
      const address=new URL(meta.broadcastUrl);address.searchParams.set('view',view);
      const widget=await browser.newPage({viewport:{width:1180,height:820}});widget.on('pageerror',e=>report.errors.push(e.message));
      const response=await widget.goto(address.href);assert.equal(response.status(),200);
      await widget.waitForFunction(v=>document.querySelector('.arena-viewport')?.dataset.view===v,view);
      const content=widget.locator(view==='profiles'?'.arena-profiles':view==='bar'?'.duel-share-track':'.arena-winners');
      await content.waitFor({state:'visible',timeout:10000});
      const mounted=await content.isVisible();
      assert.equal(mounted,true);report.httpsViews.push({view,status:response.status(),mounted});await widget.close();
    }
  }
  const after=await fetch(ready.baseUrl+'/api/state?view=admin&key='+encodeURIComponent(key)).then(r=>r.json());
  assert.deepEqual(after.totalScores,{left:0,right:0});assert.equal(after.owner,null);assert.equal(after.opponent,null);
  await page.screenshot({path:path.join(output,'portable-admin.png')});
  assert.deepEqual(report.errors,[]);report.passed=true;
}catch(e){report.passed=false;report.errors.push(e.message);process.exitCode=1;}
finally{
  await browser?.close().catch(()=>{});
  if(desktop?.pid&&desktop.exitCode===null){
    try{execFileSync('powershell.exe',['-NoProfile','-Command',`$p=Get-Process -Id ${desktop.pid} -ErrorAction SilentlyContinue; if($p){$null=$p.CloseMainWindow()}`],{stdio:'ignore',windowsHide:true});}catch{}
    for(let attempt=0;attempt<40&&desktop.exitCode===null;attempt++)await new Promise(r=>setTimeout(r,100));
    if(desktop.exitCode===null){report.closedByTestFallback=true;desktop.kill();}
  }
  fs.writeFileSync(path.join(output,'smoke-report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}
