import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
const {createLauncherServer}=await import(process.env.POST_VS_PACKAGE_ROOT
  ? pathToFileURL(path.join(process.env.POST_VS_PACKAGE_ROOT,'src/server.mjs')).href : '../src/server.mjs');
const require=createRequire(import.meta.url);
const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const sharp=require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');

test('manual queue selection, HD profile, common bear bar, legacy link, recovery and glowing winner work in real browser',
  {timeout:45000},async t=>{
  const image=await sharp({create:{width:1080,height:1080,channels:3,background:'#13888c'}}).png().toBuffer();
  let receive;
  const host=await createLauncherServer({channel:'host',desktopMode:'duel',autoSelectOwner:false,
    subscribeSharedEvents(fn){receive=fn;return()=>{};},
    getLiveStatus:()=>({status:'connected',username:'host',roomId:'123'}),
    getCachedProfile:name=>({username:name,avatarWidth:1080,avatarIdentity:name,
      avatarUrl:'/api/portrait?username='+name+'&v=portrait-12345678-1234-1234-1234-123456789abc.png'}),
    getPortrait:()=>image,getGiftImage:()=>image,
    getGiftCatalog:()=>[{id:'5655',name:'Gül',coins:1},{id:'5269',name:'TikTok',coins:1}],
  });
  t.after(()=>host.close());
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:1100,height:900}});
  const errors=[];
  context.on('page',page=>page.on('pageerror',e=>errors.push(e.message)));
  const key=new URL(host.controlUrl).searchParams.get('key');
  await context.route(host.baseUrl+'/widget/**',route=>{
    const url=new URL(route.request().url());url.searchParams.set('key',key);
    return route.continue({url:url.href});
  });
  const panel=await context.newPage();
  await panel.goto(host.controlUrl);
  for(const name of ['alice','bob']){
    await panel.locator('#queue-entry-username').fill(name);
    await panel.locator('#queue-entry-add').click();
    await panel.locator('li[data-username="'+name+'"]').waitFor();
  }
  const room={source:'live',channel:'host',roomId:'123'};
  receive('chat',{eventId:'join-third',username:'charlie',comment:'KATİL'},room);
  await panel.locator('li[data-username="charlie"]').waitFor();
  await panel.locator('li[data-username="alice"] [data-queue-side="left"]').click();
  await panel.locator('li[data-username="bob"] [data-queue-side="right"]').click();
  assert.equal(await panel.locator('#queue-match-mode').inputValue(),'manual');
  assert.equal(await panel.locator('#queue-enabled').isChecked(),true);
  const bar=await context.newPage(), published=await context.newPage();
  await bar.goto(host.baseUrl+'/widget?view=bar');
  await published.goto(host.baseUrl+'/widget/view/post-vs?view=bar&key='+key);
  await panel.locator('#duration').fill('10');
  await panel.locator('#start-round').click();
  await bar.locator('[data-combined-bar]').waitFor();
  receive('gift',{eventId:'rose',username:'supporter',giftId:'5655',coins:100,repeatCount:100},room);
  receive('chat',{eventId:'vote',username:'viewer',comment:'1'},room);
  receive('chat',{eventId:'vote-right',username:'viewer-right',comment:'2'},room);
  for(const page of [bar,published]){
    await page.waitForFunction(()=>document.querySelector('.balance-left')?.textContent==='101');
    assert.deepEqual(await page.locator('.combined-bar-label').allTextContents(),['1 YAZ','2 YAZ']);
    assert.equal(await page.locator('.balance-gift').count(),2);
    assert.equal(await page.locator('.bear-art').count()>0 || await page.locator('[data-bear-bar]').count()>0,true);
    assert.doesNotMatch(await page.locator('[data-combined-bar]').textContent(),/%/);
  }
  await published.close();
  const alias=await context.newPage();
  await alias.goto(host.baseUrl+'/widget/view/post-vs?view=votes&key='+key);
  await alias.waitForFunction(()=>document.querySelector('.balance-left')?.textContent==='101');
  await alias.close();
  const preview=panel.frameLocator('iframe[data-profile-editor]');
  await preview.locator('.duelist-left img.portrait').evaluate(img=>img.decode());
  assert.equal(await preview.locator('.duelist-left img.portrait').evaluate(img=>img.naturalWidth),1080);
  await preview.locator('.post-win').waitFor({state:'visible',timeout:15000});
  assert.equal(await preview.locator('.post-win-content span').textContent(),'alice');
  assert.equal(await preview.locator('.post-win-light').isVisible(),true);
  await panel.locator('#next-round').click();
  assert.equal(host.getBroadcastState().phase,'idle');
  assert.deepEqual(host.getBroadcastState().totalScores,{left:0,right:0});
  assert.deepEqual(errors,[]);
});
