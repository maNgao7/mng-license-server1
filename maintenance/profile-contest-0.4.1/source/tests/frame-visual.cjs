const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const sharp=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const {createHost}=require('../serve.cjs'),root=path.resolve(__dirname,'..');let host,browser;
async function main(){
  host=await createHost({port:0,record:false,dataDir:fs.mkdtempSync(path.join(root,'qa/frame-visual-')),offline:true});const base=await host.listen();
  const id=crypto.randomUUID(),room=host.getRoom(id);for(let i=0;i<4;i++)room.state.slots[i]='visual'+i;room.state.giftPoints=[50,9999999,501,1000000000];
  browser=await chromium.launch({headless:true,channel:'chrome'});const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'}),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/widget-overlay.html?room='+id);await page.locator('[data-score="3"]').waitFor();
  for(const mode of [4,2])for(const width of [1440,768,390]){
    room.state.mode=mode;room.changed();await page.setViewportSize({width,height:900});await page.waitForFunction(n=>document.querySelectorAll('.contestant').length===n,mode);
    const boxes=await page.locator('.contestant').evaluateAll(items=>items.map(article=>{
      const rect=selector=>{const r=article.querySelector(selector).getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
      const label=article.querySelector('[data-score]'),range=document.createRange();range.selectNodeContents(label);const text=range.getBoundingClientRect();
      return {frame:rect('.portrait-ring'),crown:rect('.frame-crest'),number:rect('.slot-number'),plaque:rect('.score-plaque'),score:rect('[data-score]'),text:{x:text.x,width:text.width},overflow:label.scrollWidth>label.clientWidth,scoreColor:getComputedStyle(label).color,plaqueColor:getComputedStyle(article.querySelector('.score-plaque')).backgroundColor};
    }));
    for(const [i,b] of boxes.entries()){
      assert.ok(Math.abs(b.frame.width-b.frame.height)<1);assert.ok(Math.abs(b.frame.y-boxes[0].frame.y)<1);
      assert.ok(b.crown.y>=0&&b.frame.x>=0&&b.frame.right<=width);assert.ok(!b.overflow,'Score text fits at '+width);
      assert.ok(Math.abs((b.text.x+b.text.width/2)-(b.plaque.x+b.plaque.width/2))<2,'Score is centered');
      assert.ok(b.crown.bottom<=b.frame.y+6,'Crown never covers a face');
      if(i)assert.ok(boxes[i-1].frame.right<b.frame.x,'Frames never overlap');
      assert.equal(b.scoreColor,'rgb(255, 255, 255)');assert.equal(b.plaqueColor,'rgb(18, 26, 31)');
    }
    assert.equal(await page.locator('.profile-name,.profile-handle,.score-track,.frame-footer').count(),0);
    const buffer=await page.screenshot({omitBackground:true});const stats=await sharp(buffer).stats();assert.equal(stats.channels[3].min,0);assert.equal(stats.channels[3].max,255);
    fs.writeFileSync(path.join(root,'qa/frame-'+mode+'-'+width+'.png'),buffer);
  }
  await page.setViewportSize({width:1440,height:900});room.state.mode=4;room.changed();await page.waitForFunction(()=>document.querySelectorAll('.contestant').length===4);
  for(const [name,color] of [['light','#fff'],['dark','#080b0d']]){await page.evaluate(c=>document.documentElement.style.backgroundColor=c,color);await page.screenshot({path:path.join(root,'qa/frame-'+name+'.png')});}
  assert.deepEqual(errors,[]);const report={passed:true,checks:['Four/two square portraits stay side by side at desktop/tablet/mobile sizes','Large score values fit and remain centered','Crown never obscures the profile photo','Score plaques have high contrast on light and dark footage','True transparency and nonblank pixel checks','No names, competitor labels or lower decorative lines']};
  fs.writeFileSync(path.join(root,'qa/frame-visual-result.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{await browser?.close();await host?.close();});
