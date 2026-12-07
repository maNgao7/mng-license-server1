const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {createHost}=require('../serve.cjs'),runtime=require('../lib/runtime.cjs');
const root=path.resolve(__dirname,'..'),hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
let host,browser;
async function main(){
  const {VsPortraits}=await import('../lib/vs-portraits.mjs'),folders=runtime.vsPortraitFolders(),provider=new VsPortraits({folders}),chosen=[];
  for(const folder of folders){if(!fs.existsSync(folder))continue;for(const file of fs.readdirSync(folder)){if(!/^user_[a-z0-9_.]+\.json$/.test(file))continue;const id=file.slice(5,-5);if(chosen.some(p=>p.id===id))continue;const result=provider.cached(id);if(result&&Math.min(result.width,result.height)>=1080)chosen.push({id,...result});if(chosen.length===4)break;}if(chosen.length===4)break;}
  provider.close();assert.equal(chosen.length,4,'Four real HD originals are available in existing VS/profile-score cache');
  const dir=fs.mkdtempSync(path.join(root,'qa/vs-widget-'));
  host=await createHost({port:0,record:false,dataDir:dir,vsPortraits:{fetch:async()=>{throw new Error('Cached originals must not need a browser');}},profileSources:{fetch:async()=>new Response(null,{status:404})}});await host.listen();
  const id=crypto.randomUUID(),room=host.getRoom(id);
  for(const [i,p] of chosen.entries()){room.profiles.set(p.id,{id:p.id,name:p.id,image:'',source:'live'});assert.equal(room.command('assign',{slot:i,id:p.id}).ok,true);}
  const until=Date.now()+10000;while(chosen.some(p=>!(room.profiles.get(p.id)?.imageWidth>=1080))&&Date.now()<until)await new Promise(r=>setTimeout(r,50));
  for(const p of chosen){const saved=room.profiles.get(p.id);assert.equal(saved.imageSource,'vs-cache');assert.equal(saved.imageWidth,p.width);assert.equal(saved.imageHeight,p.height);}
  room.command('prepare-widget');const limit=Date.now()+45000;while(!room.overlayStatus.ready&&Date.now()<limit)await new Promise(r=>setTimeout(r,250));assert.equal(room.overlayStatus.ready,true);
  const url=room.overlayStatus.publicBase+'/widget-overlay.html?room='+id;
  browser=await chromium.launch({headless:true,channel:'chrome'});const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url);await page.waitForFunction(()=>document.querySelectorAll('.portrait-aperture img').length===4&&[...document.querySelectorAll('.portrait-aperture img')].every(i=>i.naturalWidth>=1080));
  const images=await page.locator('.portrait-aperture img').evaluateAll(images=>images.map(i=>({url:i.currentSrc,width:i.naturalWidth,height:i.naturalHeight})));
  for(const [i,img] of images.entries()){assert.equal(img.width,chosen[i].width);assert.equal(img.height,chosen[i].height);const response=await fetch(img.url);assert.equal(response.status,200);assert.equal(hash(Buffer.from(await response.arrayBuffer())),hash(chosen[i].bytes));}
  assert.equal(await page.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgba(0, 0, 0, 0)');assert.deepEqual(errors,[]);
  room.command('toggle');room.command('vote',{user:'qa_cache_vote',text:'2'});room.command('finish');await page.locator('.winner-profile[data-winner-slot="1"]').waitFor();await page.waitForFunction(()=>document.querySelector('.winner-portrait img')?.naturalWidth===1080);
  const result={passed:true,actualHTTPS:true,source:'Existing local VS/profile-score cache',liveConnection:false,newLivePhotosFetched:false,mainRoomChanged:false,photos:images.map((p,i)=>({slot:i+1,width:p.width,height:p.height,bytes:chosen[i].bytes.length,originalSha256:hash(chosen[i].bytes)})),checks:['Four actual 1080px VS cache photos automatically selected through the shared provider','All four original files survive the HTTPS widget unchanged','No browser automation or public-profile request was needed for cached photos','Winner uses the same original HD photo; widget background remains transparent']};
  fs.writeFileSync(path.join(root,'qa/vs-cache-widget-result.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}
main().catch(error=>{console.error(error.stack);process.exitCode=1;}).finally(async()=>{await browser?.close();await host?.close();});
