'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {createHost}=require('../host.cjs');
const root=path.resolve(__dirname,'..'),qa=path.join(root,'qa');
fs.mkdirSync(qa,{recursive:true});
let browser,host,proxy;
async function main(){
  host=await createHost({port:0,record:false,dataDir:fs.mkdtempSync(path.join(qa,'update-browser-')),offline:true});
  const base=await host.listen(),id=randomUUID(),room=host.getRoom(id),errors=[];
  const image=room.portraits.import(fs.readFileSync(path.join(root,'dist/assets/photos/4.jpg')));
  for(let n=1;n<=4;n++)room.profiles.set('qa_person'+n,{id:'qa_person'+n,name:n===1?'Uzun Kullanıcı Adı · Profil Yarışması Deneme':'Yarışmacı '+n,image,source:'live',chatCount:1});
  browser=await chromium.launch({channel:'chrome',headless:true});
  const context=await browser.newContext({viewport:{width:1680,height:1050},reducedMotion:'reduce'});
  const page=await context.newPage(),widget=await context.newPage(),top=await context.newPage();
  for(const p of [page,widget,top])p.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/?room='+id);await page.locator('#top-list').waitFor();
  await widget.goto(base+'/widget-overlay.html?room='+id);await widget.locator('[data-contestant]').last().waitFor();
  await top.goto(base+'/widget-overlay.html?room='+id+'&view=top');
  await page.waitForTimeout(200);assert.equal(room.widgetClients,1,'Top widget must not claim the match audio channel');
  const selectedCount=async(view=widget,count=room.state.mode)=>{await view.waitForFunction(n=>document.querySelectorAll('[data-contestant]').length===n,count);assert.equal(await view.locator('[data-contestant]').count(),count);assert.equal(await view.locator('#widget-board').getAttribute('data-mode'),String(count));};
  await selectedCount();assert.equal(await page.locator('.test-area,#load-examples,[data-source="demo"]').count(),0);
  assert.equal(await widget.locator('.brand-footer,.frame-crown').count(),0);
  for(const [slot,person] of [[0,'qa_person1'],[2,'qa_person2']]){
    assert.equal(room.command('assign',{slot,id:person}).ok,true);
    await widget.waitForFunction(n=>document.querySelectorAll('.portrait-aperture>img').length===n,slot===0?1:2);await selectedCount();
  }
  await widget.waitForFunction(()=>[...document.querySelectorAll('.portrait-aperture>img')].every(i=>i.complete&&i.naturalWidth>0));
  const sharp=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
  const better=room.portraits.import(await sharp({create:{width:1100,height:1100,channels:3,background:'#d8a74d'}}).png().toBuffer());
  let release;const held=new Promise(resolve=>release=resolve);
  await widget.route('**/'+better.slice(2),async route=>{await held;await route.continue();});
  room.profiles.get('qa_person1').image=better;room.changed();
  await widget.waitForTimeout(300);
  assert.equal(await widget.locator('[data-profile="frame0"] .portrait-aperture>img').getAttribute('src'),image,'Decoded portrait remains during upgrade');
  assert.equal(await widget.locator('[data-profile="frame0"] .portrait-aperture>img').evaluate(i=>i.naturalWidth>0),true);
  release();await widget.waitForFunction(()=>document.querySelector('[data-profile="frame0"] .portrait-aperture>img')?.naturalWidth===1100);
  await page.locator('#likes-per-fps').fill('5');await page.locator('#fps-per-reward').fill('2');await page.locator('#like-settings-form button').click();
  await page.waitForFunction(()=>document.documentElement.dataset.pending==='0');
  assert.deepEqual(room.engagement(),{likesPerFps:5,fpsPerReward:2});
  await page.locator('#start-button').click();await page.waitForFunction(()=>document.querySelector('#phase').textContent==='Yarışma sürüyor');
  const profile={user:{uniqueId:'qa_supporter',nickname:'Destekçi'}};
  room.receive('chat',{...profile,comment:'1',common:{msgId:'qa-choice'}});
  assert.equal(room.publicSnapshot().state.totals[0].total,0);
  room.receive('like',{...profile,likeCount:10,totalLikeCount:99999,common:{msgId:'qa-like'}});
  room.receive('gift',{...profile,giftId:'5655',diamondCount:1,repeatCount:3,giftType:0,common:{msgId:'qa-gift'}});
  room.receive('like',{...profile,likeCount:10,totalLikeCount:99999,common:{msgId:'qa-like'}});
  room.receive('gift',{...profile,giftId:'5655',diamondCount:1,repeatCount:3,giftType:0,common:{msgId:'qa-gift'}});
  await widget.waitForFunction(()=>document.querySelector('[data-score="0"]')?.textContent==='7');
  assert.equal(await page.locator('[data-score="0"]').textContent(),'7');await selectedCount();
  const geometry=await widget.locator('.score-plaque').evaluateAll(rows=>rows.map(row=>{
    const name=row.querySelector('.score-name'),number=row.querySelector('.score'),fps=row.querySelector('.score-caption');
    return {height:row.getBoundingClientRect().height,width:row.getBoundingClientRect().width,nameLeft:name.getBoundingClientRect().left,scoreLeft:number.getBoundingClientRect().left,numberFont:parseFloat(getComputedStyle(number).fontSize),fpsFont:parseFloat(getComputedStyle(fps).fontSize),overflow:row.scrollWidth>row.clientWidth+2};
  }));
  assert(geometry.every(g=>g.height<=40&&g.nameLeft<g.scoreLeft&&g.fpsFont>g.numberFont&&g.numberFont>=12&&!g.overflow),JSON.stringify(geometry));
  const layout=await page.evaluate(()=>({top:document.querySelector('.top-panel').getBoundingClientRect().toJSON(),stage:document.querySelector('#stage').getBoundingClientRect().toJSON(),overflow:document.documentElement.scrollWidth>innerWidth}));
  assert(layout.top.left>=layout.stage.right&&!layout.overflow,JSON.stringify(layout));
  await page.screenshot({path:path.join(qa,'update-control.png'),fullPage:true});await widget.screenshot({path:path.join(qa,'update-widget.png')});
  room.command('finish');await top.waitForFunction(()=>document.querySelector('.top-wins')?.textContent==='1x');
  await page.locator('#top-list [data-top-add]').click();await top.waitForFunction(()=>document.querySelector('.top-wins')?.textContent==='2x');
  room.command('top-add',{id:'qa_person2'});room.command('top-add',{id:'qa_person2'});room.command('top-add',{id:'qa_person2'});
  await top.waitForFunction(()=>document.querySelector('[data-top-id]')?.dataset.topId==='qa_person2');
  await page.locator('#top-limit').fill('1');await page.locator('#top-limit-form button').click();
  await top.waitForFunction(()=>document.querySelectorAll('.top-row').length===1);
  assert.equal(await page.locator('#top-list .top-row').count(),2);
  await top.screenshot({path:path.join(qa,'update-top-widget.png')});
  await page.locator('#top-list [data-top-remove="qa_person2"]').click();await top.waitForFunction(()=>document.querySelector('[data-top-id]')?.dataset.topId==='qa_person1');
  page.once('dialog',d=>d.accept());await page.locator('#top-reset').click();await top.waitForFunction(()=>document.querySelectorAll('.top-row').length===0);
  room.command('reset');room.command('top-add',{id:'qa_person1'});
  const savedTop=JSON.stringify(room.top.saved()),prefix='/overlays/'+'s'.repeat(43),layouts=[];
  proxy=http.createServer(async(req,res)=>{
    const abort=new AbortController();res.on('close',()=>abort.abort());
    try{const url=new URL(req.url,'http://fixture');if(!url.pathname.startsWith(prefix+'/')){res.writeHead(404);res.end();return;}
      const upstream=await fetch(base+url.pathname.slice(prefix.length)+url.search,{headers:{'x-tikmng-overlay-base':prefix},signal:abort.signal});
      res.writeHead(upstream.status,Object.fromEntries([...upstream.headers].filter(([key])=>!['transfer-encoding','content-encoding','content-length'].includes(key))));
      if(upstream.body)for await(const chunk of upstream.body)res.write(chunk);res.end();
    }catch{if(!res.headersSent)res.writeHead(502);res.end();}
  });
  await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve));
  const relayed=await context.newPage();relayed.on('pageerror',e=>errors.push(e.message));
  await relayed.goto('http://127.0.0.1:'+proxy.address().port+prefix+'/tikmng/media?room='+id);
  for(const count of [2,3,4]){
    await page.locator('.frame-capacity [data-mode="'+count+'"]').click();
    await page.waitForFunction(n=>document.querySelectorAll('#board [data-contestant]').length===n,count);
    await selectedCount(widget,count);await selectedCount(relayed,count);
    assert.equal(room.state.phase,'idle');assert.equal(room.state.runId,'');
    assert(room.state.slots.slice(count).every(id=>id===null),'removed slots must not remain selected');
    for(let slot=0;slot<count;slot++){
      await page.locator('#board [data-slot="'+slot+'"]').click();
      await page.locator('#profile-picker-list [data-person="qa_person'+(slot+1)+'"]').click();
      await page.locator('#profile-dialog').waitFor({state:'hidden'});
    }
    for(const view of [widget,relayed]){
      await view.waitForFunction(n=>{const images=[...document.querySelectorAll('.portrait-aperture>img')];return images.length===n&&images.every(i=>i.complete&&i.naturalWidth>0);},count);
      const dimensions=await view.locator('.portrait-aperture>img').evaluateAll(async images=>Promise.all(images.map(async image=>{await image.decode();return image.naturalWidth;})));
      assert(dimensions.every(width=>width>=512),'all selected original portraits decode');
      await selectedCount(view,count);assert.deepEqual(await view.locator('[data-score]').allTextContents(),Array(count).fill('0'));
      for(const viewport of [{width:1280,height:720},{width:640,height:800},{width:400,height:800}]){
        await view.setViewportSize(viewport);
        const bounds=await view.locator('[data-contestant]').evaluateAll(nodes=>nodes.map(node=>{const r=node.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:innerWidth,height:innerHeight};}));
        assert(bounds.every(r=>r.left>=0&&r.right<=r.width+1&&r.top>=0&&r.bottom<=r.height+1),JSON.stringify({count,viewport,bounds}));
        assert(bounds.every(r=>Math.abs(r.top-bounds[0].top)<1),'all selected slots fit on one row');
        layouts.push({count,proxy:view===relayed,viewport,bounds});
      }
      await view.screenshot({path:path.join(qa,'selected-count-'+count+(view===relayed?'-proxy':'-widget')+'.png'),omitBackground:true});
    }
    assert.equal(JSON.stringify(room.top.saved()),savedTop,'capacity changes cannot award, reset or duplicate persistent wins');
  }
  await page.setViewportSize({width:940,height:800});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(errors,[]);room.command('top-reset');room.command('reset');for(let slot=0;slot<4;slot++)room.command('unassign',{slot});
  fs.writeFileSync(path.join(qa,'update-browser-report.json'),JSON.stringify({result:'passed',scope:'synthetic isolated browser integration and relay-shaped actual game proxy',geometry,layouts,checks:['normal UI clicks 2→3→4 render exact selected count in actual widget and proxied game view','all selected portraits decoded at each capacity','single-row bounds at 1280×720, 640×800 and 400×800','removed slots discarded; no implicit start or win changes','selection 0 FPS','likes config and gift coin FPS; duplicate events score once','compact bar hierarchy and responsive overflow','right Top panel','Top win/manual +1/ranking/remove/reset','separate read-only Top widget limit','clean reset'],errors},null,2));
  console.log('Profile Contest 0.4 browser integration passed.');
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(async()=>{await browser?.close();proxy?.closeAllConnections();if(proxy)await new Promise(resolve=>proxy.close(resolve));await host?.close();});
