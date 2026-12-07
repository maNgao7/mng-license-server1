const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root=path.resolve(__dirname,'..'), output=path.join(root,'qa');
fs.mkdirSync(output,{recursive:true});
let url;const errors=[],checks=[];
let ownedBrowser,ownedHost;
async function main(){
  ownedHost=await require('../serve.cjs').createHost({port:0,record:false,dataDir:fs.mkdtempSync(path.join(output,'browser-state-')),offline:true});url=await ownedHost.listen();
  const browser=await chromium.launch({headless:true,channel:'chrome'});
  ownedBrowser=browser;
  const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
  const page=await context.newPage();
  const settle=()=>page.waitForFunction(()=>document.documentElement.dataset.pending==='0');
  page.on('pageerror',error=>errors.push(error.message));
  const response=await page.goto(url);assert.equal(response.status(),200);
  await page.locator('.contestant').last().waitFor();
  await page.screenshot({path:path.join(output,'desktop-ready.png'),fullPage:true});
  assert.equal(await page.locator('.contestant').count(),4);
  assert.equal(await page.locator('.portrait-ring img').count(),0);
  assert.equal(await page.locator('.empty-portrait').count(),4);
  assert.equal(await page.locator('#start-button').isDisabled(),true);
  const frame=await page.locator('.portrait-button').first().boundingBox();
  assert.ok(frame.width>=300 && frame.height>=300,'The full-width stage gives each portrait a large picture area');
  assert.ok(Math.abs(frame.height/frame.width-1)<0.01,'Wider profile frames use a stable square picture area');
  assert.equal(await page.locator('.portrait-ring').first().evaluate(e=>getComputedStyle(e).borderRadius),'6px');
  assert.equal(await page.locator('.frame-crest svg').count(),4);
  await page.waitForFunction(()=>document.querySelector('#widget-url').value.includes('widget-overlay.html'));
  const link=await page.locator('#widget-url').inputValue();assert.match(link,/widget-overlay\.html\?room=[a-f0-9-]{36}$/);
  const schemaContext=await browser.newContext({viewport:{width:1440,height:750}}), schema=await schemaContext.newPage();
  await schema.goto(link);await schema.waitForFunction(()=>document.querySelector('#widget-phase').textContent==='Hazır');
  assert.equal(await schema.locator('.contestant').count(),0);
  assert.equal(await schema.locator('.portrait-ring img').count(),0);
  await schema.screenshot({path:path.join(output,'empty-widget-four.png'),fullPage:true,omitBackground:true});
  checks.push('Large portrait frames use the full stage width, start empty and have a working transparent widget link');
  await page.locator('#load-examples').click();await settle();await page.waitForFunction(()=>document.querySelectorAll('#audience-list .viewer-row').length===4);
  assert.equal(await page.locator('.audience [data-group-count="chat"]').textContent(),'4');
  assert.equal(await page.locator('.audience [data-group-count="like"]').textContent(),'4');
  assert.equal((await page.locator('#audience-list').textContent()).includes('Merhaba'),false);
  for(const [index,id] of ['_simgergtrk','_emircanonat','_d_o_g_u_s','__yusuf_o6lll'].entries()){
    await page.locator('[data-pick="'+index+'"]').click();await settle();await page.locator('#audience-list [data-person="'+id+'"]').click();await settle();
  }
  await schema.waitForFunction(()=>document.querySelectorAll('.portrait-ring img').length===4);
  await schemaContext.close();
  await page.locator('#start-button').click();await settle();
  async function vote(user,value){await page.selectOption('#test-user',user);await page.fill('#test-comment',value);await page.locator('#comment-form button').click();await settle();}
  async function gift(user,id,repeat='1'){await page.selectOption('#test-user',user);await page.selectOption('#test-gift',id);await page.fill('#test-repeat',repeat);await page.locator('#gift-form button').click();await settle();}
  await vote('izleyici_a','4');await gift('izleyici_a','5303');await gift('izleyici_a','7168');
  await vote('izleyici_b','2');await gift('izleyici_b','7168');
  await vote('izleyici_a','3');await gift('izleyici_a','5303');await vote('izleyici_a','3');
  assert.deepEqual(await page.locator('[data-score]').allTextContents(),['0','501','51','550']);
  await page.screenshot({path:path.join(output,'desktop-voting.png'),fullPage:true});
  checks.push('Real form controls route tea/cash-gun points to each sender’s latest choice and do not farm repeated votes');
  const room=await page.evaluate(()=>localStorage.getItem('tikmng-profile-contest-preview-v1:room'));
  const widgetContext=await browser.newContext({viewport:{width:1200,height:600}});
  const widget=await widgetContext.newPage();widget.on('pageerror',error=>errors.push(error.message));
  await widget.goto(link);await widget.waitForFunction(()=>document.querySelector('[data-score="3"]')?.textContent==='550');
  assert.deepEqual(await widget.locator('[data-score]').allTextContents(),['0','501','51','550']);
  await gift('izleyici_b','5303','2');
  await widget.waitForFunction(()=>document.querySelector('[data-score="1"]')?.textContent==='601');
  assert.equal(await widget.evaluate(()=>getComputedStyle(document.body).backgroundColor),'rgba(0, 0, 0, 0)');
  await widget.screenshot({path:path.join(output,'transparent-widget.png'),omitBackground:true,fullPage:true});
  assert.equal(await widget.locator('.profile-name,.profile-handle,.score-track,.frame-footer').count(),0);
  assert.equal(await widget.locator('body').textContent().then(text=>text.includes('_emircanonat')),false);
  assert.ok(await widget.locator('[data-contestant="1"]').evaluate(e=>parseFloat(e.style.getPropertyValue('--crown-glow')))>0);
  checks.push('A transparent widget in an isolated browser context receives actual score updates over the local SSE server');
  await page.locator('#pause-button').click();await settle();
  assert.equal(await page.locator('#comment-form button').isDisabled(),true);
  const paused=await page.locator('#clock').textContent();await page.waitForTimeout(1200);assert.equal(await page.locator('#clock').textContent(),paused);
  await page.locator('#settings-button').click();await settle();assert.equal(await page.locator('#settings-dialog button[data-mode="2"]').isDisabled(),true);
  await page.locator('[data-close="settings-dialog"]').last().click();await settle();
  await page.locator('#finish-button').click();await settle();assert.equal(await page.locator('.winner-profile[data-winner-slot="1"]').count(),1);assert.equal(await page.locator('.contestant').count(),0);
  await page.locator('#start-button').click();await settle();
  assert.deepEqual(await page.locator('[data-score]').allTextContents(),['0','0','0','0']);
  checks.push('Pause stops the clock and events, locks competitor settings, and finish/new-round produces the correct winner without carrying scores');
  await page.locator('[data-slot="0"]').click();await settle();await page.locator('#profile-dialog').waitFor({state:'visible'});
  await page.locator('#profile-dialog [data-profile-group="like"]').click();
  assert.equal(await page.locator('#profile-picker-list .viewer-row').count(),4);
  assert.equal(await page.locator('#profile-picker-list .viewer-detail[aria-label="Beğenen"]').count(),4);
  assert.equal(await page.locator('#profile-picker-list [data-person="_simgergtrk"]').count(),0);
  await page.locator('#profile-picker-list [data-person="_wanted48"]').click();await settle();
  assert.equal(await page.locator('[data-contestant="0"]').getAttribute('data-profile'),'_wanted48');
  await page.locator('.audience [data-profile-group="chat"]').click();
  await page.locator('[data-pick="1"]').click();await settle();await page.locator('#audience-list [data-person="__yusuf_o6lll"]').click();await settle();
  assert.deepEqual(await page.locator('[data-profile]').evaluateAll(e=>e.map(x=>x.dataset.profile)),['_wanted48','__yusuf_o6lll','','']);
  await page.fill('#viewer-search','simge');assert.equal(await page.locator('#audience-list .viewer-row').count(),1);await page.fill('#viewer-search','');
  await page.locator('#settings-button').click();await settle();await page.locator('#settings-dialog button[data-mode="2"]').click();await settle();
  await page.fill('#minutes','0');await page.locator('#minutes').dispatchEvent('change');
  await page.fill('#seconds','10');await page.locator('#seconds').dispatchEvent('change');
  await settle();
  assert.equal(await page.locator('#test-gift option').count(),905);
  assert.equal(await page.locator('#add-gift,#all-gifts,#gift-settings,#catalog-dialog').count(),0);
  assert.match(await page.locator('#settings-dialog').textContent(),/Tüm hediyeler/);
  await page.locator('[data-close="settings-dialog"]').last().click();await settle();
  await page.reload();await page.locator('.contestant').last().waitFor();
  assert.equal(await page.locator('.contestant').count(),2);assert.equal(await page.locator('#clock').textContent(),'00:10');
  assert.match(await page.locator('#test-gift option[value="5282"]').textContent(),/ · 10 puan$/);
  await page.locator('#settings-button').click();await settle();await page.screenshot({path:path.join(output,'settings.png'),fullPage:true});await page.locator('[data-close="settings-dialog"]').last().click();await settle();
  checks.push('Profiles and duration persist; all 905 gifts are available for manual testing with no selection requirement or point override');
  checks.push('Commenters and likers have separate searchable lists, shared with the frame picker; chosen profiles remain unique');
  await page.locator('#start-button').click();await settle();await vote('izleyici_a','3');assert.equal(await page.locator('[data-score="0"]').textContent(),'0');
  await vote('izleyici_a','1');await page.waitForTimeout(10500);assert.match(await page.locator('#phase').textContent(),/Tur bitti/);
  checks.push('Two-person mode rejects votes for frame three, and the actual timer ends at its configured deadline');

  for(const [width,height,label] of [[1440,1000,'desktop'],[1024,900,'tablet'],[390,844,'mobile']]){
    await page.setViewportSize({width,height});
    await page.locator('#settings-button').click();await settle();await page.locator('#settings-dialog button[data-mode="2"]').click();await settle();await page.locator('[data-close="settings-dialog"]').last().click();await settle();
    await page.screenshot({path:path.join(output,label+'-two.png'),fullPage:true});
    const overflow=await page.evaluate(()=>({window:innerWidth,document:document.documentElement.scrollWidth}));
    assert.ok(overflow.document<=overflow.window,'No horizontal page overflow at '+width);
    await page.locator('#settings-button').click();await settle();await page.locator('#settings-dialog button[data-mode="4"]').click();await settle();await page.locator('[data-close="settings-dialog"]').last().click();await settle();
    await page.screenshot({path:path.join(output,label+'-four.png'),fullPage:true});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Four-person layout at '+width);
    const row=await page.locator('.portrait-button').evaluateAll(elements=>elements.map(e=>{
      const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right};
    }));
    assert.equal(row.length,4);
    for(let i=0;i<row.length;i++){
      assert.ok(Math.abs(row[i].y-row[0].y)<1,'All four frames stay on the same horizontal row at '+width);
      if(i)assert.ok(row[i].x>row[i-1].right,'Frames have clear horizontal separation');
    }
    const unloaded=await page.locator('.portrait-ring img').evaluateAll(images=>images.filter(i=>!i.complete||i.naturalWidth===0).length);assert.equal(unloaded,0);
  }
  checks.push('Two/four-person desktop, tablet and mobile layouts have no page overflow and all profile images load');
  await page.setViewportSize({width:1440,height:1000});
  for(const index of [0,1,2,3]){
    await page.locator('[data-pick="'+index+'"]').click();await settle();
    const button=page.locator('[data-clear-slot="'+index+'"]');if(await button.count()){await button.focus();await button.click();await settle();}
  }
  await page.reload();await page.locator('.empty-portrait').last().waitFor();
  assert.equal(await page.locator('.portrait-ring img').count(),0);assert.equal(await page.locator('.empty-portrait').count(),4);
  assert.equal(await page.locator('#start-button').isDisabled(),true);
  const blankWidget=await context.newPage();await blankWidget.goto(url+'/widget.html');
  await blankWidget.locator('.empty-portrait').last().waitFor();
  assert.equal(await blankWidget.locator('.empty-portrait').count(),4);
  for(const [width,height,label] of [[1440,1000,'desktop'],[768,900,'tablet'],[390,844,'mobile']]){
    await blankWidget.setViewportSize({width,height});
    await blankWidget.screenshot({path:path.join(output,'frames-'+label+'-four.png'),fullPage:true,omitBackground:true});
    const boxes=await blankWidget.locator('.portrait-button').evaluateAll(elements=>elements.map(e=>{
      const r=e.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};
    }));
    for(let i=0;i<boxes.length;i++){
      const a=boxes[i];assert.ok(Math.abs(a.height/a.width-1)<0.01);assert.ok(a.width>=(width>=768?135:70));
      assert.ok(Math.abs(a.y-boxes[0].y)<1,'All four widget frames stay side by side at '+width);
      assert.ok(a.x>=0&&a.right<=width,'All four frames are visible together without horizontal scrolling');
      for(const b of boxes.slice(i+1))assert.ok(a.right<=b.x||b.right<=a.x||a.bottom<=b.y||b.bottom<=a.y,'Frames never overlap');
    }
    assert.ok(await blankWidget.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await blankWidget.goto(url+'/widget.html?mode=2');await blankWidget.locator('.empty-portrait').last().waitFor();
  assert.equal(await blankWidget.locator('.empty-portrait').count(),2);
  await blankWidget.screenshot({path:path.join(output,'frames-mobile-two.png'),fullPage:true,omitBackground:true});
  checks.push('All four empty portrait frames remain visible together in one horizontal row on desktop, tablet and mobile');
  const liveRoom=ownedHost.getRoom(room);
  liveRoom.receive('member',{user:{uniqueId:'qa_join_only',nickname:'Giriş'}});
  liveRoom.receive('chat',{user:{uniqueId:'qa_chat',nickname:'Mesaj Testi'},comment:'Merhaba',common:{msgId:'qa-chat-1'}});
  liveRoom.receive('like',{user:{uniqueId:'qa_like',nickname:'Beğeni Testi'},likeCount:23,common:{msgId:'qa-like-1'}});
  await page.locator('.audience [data-source="live"]').click();await settle();
  await page.waitForFunction(()=>document.querySelectorAll('#audience-list [data-person="qa_chat"]').length===1);
  assert.equal(await page.locator('#audience-list [data-person="qa_like"],#audience-list [data-person="qa_join_only"]').count(),0);
  await page.locator('.audience [data-profile-group="chat"]').focus();await page.keyboard.press('ArrowRight');
  await page.locator('#audience-list [data-person="qa_like"]').waitFor();
  assert.equal(await page.locator('#audience-list [data-person="qa_chat"]').count(),0);
  assert.equal(await page.locator('#audience-list .viewer-detail[aria-label="Beğenen"]').count(),1);
  liveRoom.receive('gift',{user:{uniqueId:'qa_gifter',nickname:'Hediye Testi'},giftId:'5303',giftType:0,diamondCount:50,repeatCount:3,common:{msgId:'qa-gift-list-1'}});
  await page.keyboard.press('ArrowRight');await page.locator('#audience-list [data-person="qa_gifter"]').waitFor();
  assert.match(await page.locator('#audience-list').textContent(),/Çay · 3×/);
  assert.equal(await page.locator('#audience-list [data-person="qa_chat"],#audience-list [data-person="qa_like"]').count(),0);
  await page.locator('.audience [data-profile-group="like"]').click();
  await page.locator('[data-slot="0"]').click();await page.locator('#profile-dialog').waitFor({state:'visible'});
  await page.locator('#profile-picker-list [data-person="qa_like"]').click();await settle();
  assert.equal(await page.locator('[data-contestant="0"]').getAttribute('data-profile'),'qa_like');
  await page.screenshot({path:path.join(output,'audience-likers.png'),fullPage:true});
  checks.push('SDK-shaped comments and likes update only their own tabs over SSE; keyboard navigation and direct frame selection work');
  const migration=await browser.newContext();
  await migration.addInitScript(()=>localStorage.setItem('tikmng-profile-contest-preview-v1',JSON.stringify({
    schema:1,mode:2,duration:75,slots:['_simgergtrk','_emircanonat','_d_o_g_u_s','__yusuf_o6lll'],gifts:[{id:'5303',points:80}],allGifts:false
  })));
  const migrated=await migration.newPage();await migrated.goto(url);await migrated.locator('.empty-portrait').last().waitFor();
  assert.equal(await migrated.locator('.empty-portrait').count(),2);
  assert.equal(await migrated.locator('.portrait-ring img').count(),0);
  assert.equal(await migrated.locator('#clock').textContent(),'01:15');
  assert.equal(await migrated.locator('#test-gift option').count(),905);
  assert.match(await migrated.locator('#test-gift option[value="5303"]').textContent(),/50 puan/);
  await migration.close();
  checks.push('Old automatic photos and gift restrictions are cleared without losing saved mode or duration');
  assert.deepEqual(errors,[]);
  await browser.close();
  fs.writeFileSync(path.join(output,'browser-result.json'),JSON.stringify({passed:true,checks,errors},null,2));
  console.log(JSON.stringify({passed:true,checks}));
}
main().catch(error=>{fs.writeFileSync(path.join(output,'browser-result.json'),JSON.stringify({passed:false,checks,errors,error:error.stack},null,2));console.error(error);process.exitCode=1;}).finally(async()=>{await ownedBrowser?.close();await ownedHost?.close();});
