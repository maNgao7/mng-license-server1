const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'..'),base=fs.readFileSync(path.join(root,'local-url.txt'),'utf8').trim(),room='a9298f7d-179c-4481-af3c-72c9e58bd690';
let browser;
async function main(){
  const endpoint=base+'/api/sessions/'+room+'/state',initial=await (await fetch(endpoint)).json();
  const baseline=JSON.stringify([initial.state.slots,initial.state.giftPoints,initial.state.votes]);
  browser=await chromium.launch({headless:true,channel:'chrome'});const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'/?room='+room);await page.locator('.contestant').last().waitFor();
  assert.equal(await page.locator('.audience [data-profile-group]').count(),3);
  const address=await page.locator('.widget-address').boundingBox(),stage=await page.locator('.stage-heading').boundingBox();assert.ok(address.y+address.height<=stage.y);
  assert.match(await page.locator('#widget-url').inputValue(),/^https:\/\//);assert.equal(await page.locator('#copy-widget-address').isVisible(),true);assert.equal(await page.locator('#timer-settings').isEnabled(),true);
  await page.locator('.audience [data-profile-group="gift"]').click();
  await page.screenshot({path:path.join(root,'qa/current-desktop.png'),fullPage:true});
  const selected=initial.state.slots.filter(Boolean).map(id=>initial.profiles.find(p=>p.id===id));
  const widget=await browser.newPage({viewport:{width:1440,height:900}});widget.on('pageerror',e=>errors.push(e.message));
  await widget.goto(initial.overlay.publicBase+'/widget-overlay.html?room='+room);await widget.locator('.contestant').last().waitFor();
  await widget.waitForFunction(n=>{const images=[...document.querySelectorAll('.portrait-aperture img')];return images.length===n&&images.every(i=>i.complete&&i.naturalWidth>0);},selected.length);
  const resolutions=await widget.locator('.portrait-aperture img').evaluateAll(items=>items.map(i=>[i.naturalWidth,i.naturalHeight]));
  assert.deepEqual(resolutions,selected.map(p=>[p.imageWidth,p.imageHeight]));assert.equal(await widget.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgba(0, 0, 0, 0)');
  const deadline=Date.now()+15000;while(Date.now()<deadline){await new Promise(r=>setTimeout(r,1000));}
  const final=await (await fetch(endpoint)).json();assert.equal(JSON.stringify([final.state.slots,final.state.giftPoints,final.state.votes]),baseline);assert.deepEqual(errors,[]);
  const result={passed:true,mainSelectionsAndScoresUnchanged:true,actualHTTPS:true,resolutions,live:{status:final.live.status,attempt:final.live.attempt,reason:final.live.reason},gifters:final.profiles.filter(p=>p.giftCount>0).length,readyPhotos:final.profiles.filter(p=>Math.min(p.imageWidth||0,p.imageHeight||0)>=512).length,errors};
  fs.writeFileSync(path.join(root,'qa/current-feature-result.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}
main().catch(e=>{console.error(e.stack);process.exitCode=1;}).finally(async()=>{await browser?.close();});
