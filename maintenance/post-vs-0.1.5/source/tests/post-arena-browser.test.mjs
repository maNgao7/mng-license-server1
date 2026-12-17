import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createLauncherServer} from '../src/server.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const sharp=require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');

test('editor and bundled broadcast share lobby, random match, intro, anonymous hits and manual mode',async t=>{
  const png=await sharp({create:{width:640,height:640,channels:3,background:'#579bba'}}).png().toBuffer();
  let receive;
  const host=await createLauncherServer({channel:'arena_host',desktopMode:'duel',autoSelectOwner:false,
    subscribeSharedEvents:fn=>{receive=fn;return()=>{};},
    getLiveStatus:()=>({status:'connected',username:'arena_host',roomId:'arena-room'}),
    getCachedProfile:username=>({username,nickname:'İsim '+username,avatarWidth:640,
      avatarUrl:'./api/portrait?username='+username+'&v=portrait-00000000-0000-4000-8000-000000000001.png'}),
    getPortrait:()=>png, getGiftImage:()=>png,
    getGiftCatalog:()=>[{id:'5655',name:'Gül',coins:1},{id:'5269',name:'TikTok',coins:1}],
  });
  t.after(()=>host.close());
  const key=new URL(host.controlUrl).searchParams.get('key');
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless:true,args:['--autoplay-policy=no-user-gesture-required']});
  t.after(()=>browser.close());
  const context=await browser.newContext({viewport:{width:1180,height:820}});
  await context.addInitScript(()=>{
    const start = OscillatorNode.prototype.start;
    window.postOscillators = 0;
    OscillatorNode.prototype.start = function (...args) {
      window.postOscillators++;
      return start.apply(this,args);
    };
  });
  await context.route(host.baseUrl+'/**',route=>{
    const url=new URL(route.request().url());
    if(!url.searchParams.has('key')) url.searchParams.set('key',key);
    return route.continue({url:url.href});
  });
  const errors=[];
  context.on('page',page=>page.on('pageerror',error=>errors.push(error.message)));
  const control=await context.newPage();
  await control.goto(host.controlUrl);
  const editor=control.frameLocator('.preview-frame iframe');
  const broadcast=await context.newPage();
  await broadcast.goto(host.baseUrl+'/widget/view/post-vs?view=profiles&key='+key);
  const gifts=await context.newPage();
  await gifts.goto(host.baseUrl+'/widget/view/post-vs?view=bar&key='+key);
  await gifts.locator('.balance-bear').evaluateAll(async images=>{
    await Promise.all(images.map(image=>image.decode()));
    if (images.length!==2 || images.some(image=>image.naturalWidth<200)) throw Error('Missing bear art');
  });
  const votes=await context.newPage();
  await votes.goto(host.baseUrl+'/widget/view/post-vs?view=votes&key='+key);
  await Promise.all([editor.locator('.post-lobby').waitFor(),broadcast.locator('.post-lobby').waitFor()]);
  assert.equal(await editor.locator('.post-lobby').innerText(),await broadcast.locator('.post-lobby').innerText());
  assert.equal(await control.locator('#start-round').isDisabled(),true);
  assert.equal(await control.locator('#copy-queue-url').count(),0);
  assert.equal(await control.locator('[data-join-queue-preview]').count(),0);
  assert.equal(await editor.locator('.player-select:visible').count(),0);
  await broadcast.screenshot({path:new URL('../qa/post-arena-lobby.png',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1')});
  const emit=(type,event)=>receive(type,event,{source:'live',channel:'arena_host',roomId:'arena-room'});
  for(const username of ['alice','bob','carol','dave']) emit('chat',{username,eventId:'join-'+username,comment:'katıl'});
  await control.waitForFunction(()=>!document.querySelector('#start-round').disabled);
  assert.match(await broadcast.locator('.post-lobby').innerText(),/4 KİŞİ/);
  await Promise.all([editor,broadcast].map(frame=>frame.locator('.post-lobby .join-queue-face img').nth(3).waitFor()));
  for (const frame of [editor,broadcast]) {
    assert.equal(await frame.locator('.post-lobby .join-queue-entry').count(),4);
    assert.deepEqual(await frame.locator('.post-lobby .join-queue-rank').allTextContents(),['1','2','3','4']);
    await frame.locator('.post-lobby .join-queue-face img').evaluateAll(async images=>{
      if(images.length!==4 || images.some(image=>!image.complete || !image.naturalWidth))throw Error('Queued photos are not ready in the main scene');
      await Promise.all(images.map(image=>image.decode()));
    });
  }
  const publicState=await (await fetch(host.baseUrl+'/widget/state?type=post-vs&view=profiles&key='+key)).json();
  assert.equal(publicState.participation.entries.length,4);
  assert.doesNotMatch(JSON.stringify(publicState.participation),/"(?:alice|bob|carol|dave|giftId|eventId|nickname)"/);
  assert.equal(publicState.participation.entries.every(row=>row.profile.avatarUrl.startsWith('/widget/gift-assets/')),true);
  await broadcast.screenshot({path:new URL('../qa/post-queue-integrated.png',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1')});
  await control.locator('#duration').fill('10');
  // The duration's normal seconds selector is retained.
  await control.locator('#duration-unit').selectOption('seconds');
  await control.locator('#start-round').click();
  await Promise.all([editor.locator('.post-arena-intro').waitFor(),broadcast.locator('.post-arena-intro').waitFor()]);
  assert.equal(await editor.locator('.post-lobby').isVisible(),false);
  const names=await editor.locator('.post-username').allTextContents();
  assert.equal(new Set(names).size,2);
  assert.deepEqual(await broadcast.locator('.post-username').allTextContents(),names);
  await fs.mkdir(new URL('../qa/',import.meta.url),{recursive:true});
  await broadcast.screenshot({path:new URL('../qa/post-arena-vs.png',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1')});
  await broadcast.locator('.post-arena-intro').waitFor({state:'hidden'});
  emit('gift',{eventId:'private-gift-event',username:'private_sender',giftId:'5655',coins:10,repeatCount:1,repeatEnd:true});
  assert.equal(host.getBroadcastState().scores.left,10);
  assert.equal(host.getBroadcastState().postArena.impact,null);
  emit('chat',{eventId:'free-vote',username:'a_voter',comment:'2'});
  await Promise.all([editor.locator('.duelist-right[data-post-arena-attack]').waitFor(),broadcast.locator('.duelist-right[data-post-arena-attack]').waitFor()]);
  await broadcast.waitForFunction(()=>parseFloat(getComputedStyle(document.querySelector('.duelist-right')).translate)<-25);
  await editor.locator('.duelist-right').evaluate(node=>{
    if (!node.getAnimations().some(animation=>animation.playState==='running')) throw Error('Preview strike is not moving');
  });
  assert.doesNotMatch(await broadcast.locator('body').innerText(),/private_sender|private-gift-event/);
  await broadcast.waitForFunction(()=>window.postOscillators===3);
  await broadcast.screenshot({path:new URL('../qa/post-arena-hit.png',import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1')});
  await broadcast.locator('[data-post-arena-attack]').waitFor({state:'detached'});
  // Opening another source mid-round must not replay the last strike or intro.
  const late=await context.newPage(); await late.goto(host.baseUrl+'/widget?view=profiles');
  await late.locator('.post-username').first().waitFor();
  assert.equal(await late.locator('[data-post-arena-attack]').count(),0);
  assert.equal(await late.locator('.post-arena-intro').isVisible(),false);
  await late.close();
  await broadcast.locator('.post-win').waitFor({timeout:14000});
  await Promise.all([
    gifts.locator('[data-bear-bar][data-result-side="left"]').waitFor(),
    votes.locator('.chat-vote-bar[data-result-side="right"]').waitFor(),
  ]);
  assert.equal(await broadcast.locator('.post-claw[data-loser="left"] img').count(),1);
  assert.equal(await broadcast.locator('.duelist-left[data-has-profile]').count(),0);
  assert.equal(await broadcast.evaluate(()=>window.postOscillators),8);
  assert.equal(await gifts.evaluate(()=>window.postOscillators),0);
  assert.equal(await votes.evaluate(()=>window.postOscillators),0);
  await Promise.all([gifts.close(), votes.close()]);
  assert.equal(await broadcast.locator('[data-post-arena-attack]').count(),0);
  assert.equal(await broadcast.locator('.post-lobby').isVisible(),false);
  await control.locator('#reset-round').click();
  await broadcast.locator('.post-lobby').waitFor();
  assert.equal(await control.locator('#start-round').isEnabled(),true);
  assert.match(await broadcast.locator('.post-lobby').innerText(),/2 KİŞİ/);
  assert.equal(await broadcast.locator('.post-lobby .join-queue-entry').count(),2);
  await control.locator('#queue-enabled').uncheck();
  await editor.getByRole('button',{name:'Sol oyuncu seç',exact:true}).waitFor();
  assert.equal(await broadcast.locator('.post-lobby').isVisible(),false);
  assert.equal(await control.locator('#start-round').textContent(),'Turu başlat');
  await editor.getByRole('button',{name:'Sol oyuncu seç',exact:true}).click();
  await control.locator('.picker-manual input').fill('manual_left');
  await control.locator('.picker-manual button').click();
  await control.locator('.profile-dialog').waitFor({state:'hidden'});
  assert.equal(await broadcast.locator('.post-username').first().textContent(),'manual_left');
  await control.locator('#queue-enabled').check();
  await broadcast.locator('.post-lobby').waitFor();
  await control.locator('#start-round').click();
  await broadcast.locator('.post-arena-intro').waitFor();
  assert.equal((await broadcast.locator('.post-username').allTextContents()).includes('manual_left'),false);
  await broadcast.emulateMedia({reducedMotion:'reduce'});
  emit('chat',{eventId:'reduced-vote',username:'new_voter',comment:'1'});
  assert.equal(await broadcast.locator('[data-post-arena-attack]').count(),0);
  assert.deepEqual(errors,[]);
});
