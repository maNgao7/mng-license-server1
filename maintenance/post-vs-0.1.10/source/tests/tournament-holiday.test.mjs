import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createTournamentController } from '../src/tournament.mjs';
import { createLauncherServer } from '../src/server.mjs';
import { tournamentKoStyle } from '../web/tournament-ko-style.mjs';
const require = createRequire(import.meta.url);

test('holiday mode preserves bracket rules; Santa alternates with the original final and normal mode never uses it', () => {
  let time=10000, receive;
  const game=createTournamentController({channel:'host',now:()=>time,autoStart:false,
    subscribe(fn){receive=fn;return()=>{};},matchSeconds:5});
  let seq=0;
  const step=ms=>{time+=ms;game.tick();};
  const final=()=>{
    for(const username of ['alice','bob']) assert.equal(game.addManual({username}).ok,true);
    assert.equal(game.start().ok,true);step(3000);
    receive('chat',{msgId:'v'+(++seq),username:'viewer',comment:'1'},{channel:'host',roomId:'123'});
    step(11000);
    const ko=game.snapshot();
    assert.equal(ko.lastKO.final,true);assert.equal(ko.lastKO.champion.username,ko.currentMatch.winner.username);
    const style=tournamentKoStyle(ko);
    step(3000);assert.equal(game.snapshot().phase,'champion');game.reset();
    return style;
  };
  assert.equal(final(),'duel');
  assert.equal(game.configure({holidayMode:true}).ok,true);
  assert.equal(final(),'santa');assert.equal(final(),'duel');assert.equal(final(),'santa');
  assert.equal(game.configure({holidayMode:false}).ok,true);assert.equal(final(),'duel');
  assert.equal(game.configure({loveMode:true}).ok,true);assert.equal(final(),'heart');
  assert.equal(game.configure({holidayMode:'true'}).ok,false);
  game.close();
});

test('holiday switch persists and syncs control, gift and portrait widgets; finale renders and resets in Chrome', {timeout:20000}, async t=>{
  let saved, time=10000, receive;
  const host=await createLauncherServer({channel:'host',autoSelectOwner:false,tournamentNow:()=>time,
    subscribeSharedEvents(fn){receive=fn;return()=>{};},onGiftConfig(value){saved=value;},
    getCachedProfile:username=>({username,avatarUrl:'/brand-logo.png',avatarWidth:512})});
  t.after(()=>host.close());
  const key=new URL(host.controlUrl).searchParams.get('key');
  const post=async(route,body)=>{const r=await fetch(host.baseUrl+'/api/'+route+'?key='+key,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});assert.equal(r.status,200);return r.json()};
  const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  t.after(()=>browser.close());
  const page=await browser.newPage({viewport:{width:1100,height:950}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(host.baseUrl+'/tournament?key='+key);
  const button=page.locator('#tournament-holiday');
  await button.waitFor();
  await button.click();
  await page.waitForFunction(()=>document.querySelector('#tournament-holiday').getAttribute('aria-pressed')==='true');
  assert.equal(saved.tournamentSettings.holidayMode,true);
  await page.frameLocator('#tournament-gifts-preview').locator('.tournament-gifts-stage.holiday-mode').waitFor();
  const arena=await browser.newPage({viewport:{width:1000,height:760}});
  arena.on('pageerror',e=>errors.push(e.message));
  await arena.goto(host.widgetUrl+'?view=tournament');
  await arena.locator('.tournament-stage.holiday-mode .holiday-snow').waitFor();
  assert.equal(await arena.locator('.holiday-snow i').count(),36);
  assert.equal(await arena.locator('.holiday-snow .holiday-snowflake').count(),6);
  assert.equal(await arena.locator('#tournament-lobby > .holiday-landscape svg').count(),1);
  assert.equal((await (await fetch(host.baseUrl+'/api/state?view=tournament-gifts')).json()).holidayMode,true);
  await post('tournament/settings',{matchSeconds:5});
  await post('tournament/entrant',{username:'alice'});await post('tournament/entrant',{username:'bob'});
  await arena.locator('.lobby-slot.has-entrant').nth(1).waitFor();
  assert.equal(await arena.locator('.holiday-landscape').count(),1);
  assert.equal(await arena.locator('.holiday-snow').evaluate(el=>getComputedStyle(el).zIndex),'-1');
  assert.equal(await arena.locator('.holiday-snow').evaluate(el=>getComputedStyle(el).pointerEvents),'none');
  if(process.env.HOLIDAY_QA_IMAGE)await arena.screenshot({path:process.env.HOLIDAY_QA_IMAGE.replace('final-preview','lobby-preview')});
  await post('tournament/start',{});time+=3000;
  await arena.locator('#tournament-fight[data-phase=fighting]').waitFor();
  await arena.waitForFunction(()=>[...document.querySelectorAll('.fighter-photo>img')].every(i=>i.complete&&i.naturalWidth&&!i.hidden));
  assert.equal(await arena.locator('#tournament-fight > .holiday-landscape').count(),1);
  assert.equal(await arena.locator('#tournament-lobby > .holiday-landscape').count(),0);
  const bars=await browser.newPage({viewport:{width:1000,height:220}});
  await bars.goto(host.widgetUrl+'?view=tournament-gifts');
  await bars.locator('.tournament-gifts-stage.holiday-mode').waitFor();
  const fillBefore=await bars.locator('#fighter-left-hp-fill').evaluate(el=>getComputedStyle(el).backgroundImage);
  assert.match(fillBefore,/49b58e|73, 181, 142/i);
  assert.equal(await bars.locator('.fighter-choice strong').allTextContents().then(v=>v.join(',')),'P1,P2');
  assert.equal(await bars.locator('#fighter-left-hp-bar').textContent(),'100');
  if(process.env.HOLIDAY_QA_IMAGE)await bars.screenshot({path:process.env.HOLIDAY_QA_IMAGE.replace('final-preview','bars-preview')});
  await arena.waitForTimeout(850);
  if(process.env.HOLIDAY_QA_IMAGE)await arena.screenshot({path:process.env.HOLIDAY_QA_IMAGE.replace('final-preview','theme-preview')});
  receive('chat',{username:'viewer',comment:'1',msgId:'one'},{source:'live',channel:'host',roomId:'123'});
  time+=2000;
  for (const view of [arena, bars]) {
    const clock = view.locator('#fight-clock[data-closing]');
    await clock.waitFor({ state: view === arena ? 'attached' : 'visible', timeout: 4000 });
    assert.equal(await clock.textContent(), '03');
    assert.equal(await clock.evaluate(node=>getComputedStyle(node).animationName), 'tournament-clock-warning');
  }
  time+=9000;
  await arena.locator('#tournament-fight[data-ko-style=santa] .holiday-finale').waitFor();
  assert.equal(await arena.locator('.holiday-deer').count(),2);
  assert.equal(await arena.locator('.holiday-finale .holiday-paper i').count(),20);
  await arena.waitForTimeout(1750);
  assert.equal(await arena.locator('.holiday-sleigh-winner img').isVisible(),true);
  if(process.env.HOLIDAY_QA_IMAGE)await arena.screenshot({path:process.env.HOLIDAY_QA_IMAGE});
  time+=3000;
  // The launcher auto-resets the champion phase to the next lobby.
  await arena.locator('#tournament-lobby').waitFor();
  assert.equal(await arena.locator('.holiday-finale:visible').count(),0);
  await button.click();
  await page.waitForFunction(()=>document.querySelector('#tournament-holiday').getAttribute('aria-pressed')==='false');
  await arena.waitForFunction(()=>!document.querySelector('.tournament-stage').classList.contains('holiday-mode'));
  assert.equal(await arena.locator('.holiday-snow').count(),0);
  assert.equal(await arena.locator('.holiday-landscape').count(),0);
  await bars.waitForFunction(()=>!document.querySelector('.tournament-gifts-stage').classList.contains('holiday-mode'));
  assert.notEqual(await bars.locator('#fighter-left-hp-fill').evaluate(el=>getComputedStyle(el).backgroundImage),fillBefore);
  assert.equal(saved.tournamentSettings.holidayMode,false);
  // Third theme is independent: preserve both existing looks and no new scoring path.
  const loveButton=page.locator('#tournament-love');
  await loveButton.click();
  await page.waitForFunction(()=>document.querySelector('#tournament-love').getAttribute('aria-pressed')==='true');
  assert.equal(saved.tournamentSettings.loveMode,true);
  assert.equal(saved.tournamentSettings.holidayMode,false);
  await arena.locator('#tournament-lobby>.love-landscape svg').waitFor();
  assert.equal(await arena.locator('.love-air i').count(),26);
  assert.equal(await arena.locator('.love-flow').count(),8);
  assert.equal(await arena.locator('.love-flow').first().evaluate(el=>getComputedStyle(el).animationName),'love-lava-flow');
  const publicState = async view => {
    const r=await fetch(host.baseUrl+'/widget/state?type=post-vs&view='+view+'&key='+key);
    assert.equal(r.status,200);
    return r.json();
  };
  for (const view of ['tournament','tournament-gifts','tournament-winners','tournament-leaders','tournament-alltime']) {
    assert.equal((await publicState(view)).loveMode,true,view);
  }
  const publicArena=await browser.newPage({viewport:{width:1000,height:760}});
  publicArena.on('pageerror',e=>errors.push(e.message));
  // The production relay attaches its own authorization on each request.
  // Route the local test through that same authenticated server path.
  await publicArena.route('**/widget/**',route=>{
    const url=new URL(route.request().url());
    url.searchParams.set('key',key);
    return route.continue({url:url.href});
  });
  await publicArena.goto(host.baseUrl+'/widget/view/post-vs?view=tournament&key='+key);
  await publicArena.locator('.love-landscape').waitFor();
  assert.match(await publicArena.locator('.love-landscape image').getAttribute('href'),/^data:image\/webp;base64,/);
  assert.equal(await arena.locator('.love-air').evaluate(el=>getComputedStyle(el).zIndex),'-1');
  await page.frameLocator('#tournament-gifts-preview').locator('.tournament-gifts-stage.love-mode').waitFor();
  await bars.locator('.tournament-gifts-stage.love-mode').waitFor();
  assert.equal(await bars.locator('.fighter-choice strong').allTextContents().then(v=>v.join(',')),'P1,P2');
  assert.equal(await bars.locator('#fighter-left-hp-bar').textContent(),'100');
  if(process.env.HOLIDAY_QA_IMAGE)await arena.screenshot({path:process.env.HOLIDAY_QA_IMAGE.replace('final-preview','love-lobby')});
  if(process.env.HOLIDAY_QA_IMAGE)await bars.screenshot({path:process.env.HOLIDAY_QA_IMAGE.replace('final-preview','love-bars')});
  await post('tournament/entrant',{username:'alice'});await post('tournament/entrant',{username:'bob'});
  await post('tournament/start',{});time+=3000;
  await arena.locator('#tournament-fight[data-phase=fighting]>.love-landscape').waitFor();
  await arena.waitForTimeout(850);
  if(process.env.HOLIDAY_QA_IMAGE)await arena.screenshot({path:process.env.HOLIDAY_QA_IMAGE.replace('final-preview','love-fight')});
  assert.equal(await arena.locator('.love-landscape').count(),1);
  await button.click();
  await page.waitForFunction(()=>document.querySelector('#tournament-holiday').getAttribute('aria-pressed')==='true');
  await arena.locator('#tournament-fight>.holiday-landscape').waitFor();
  assert.equal(await arena.locator('.love-landscape').count(),0);
  assert.equal(saved.tournamentSettings.loveMode,false);
  assert.equal(saved.tournamentSettings.holidayMode,true);
  await publicArena.locator('#tournament-fight>.holiday-landscape').waitFor();
  assert.equal(await publicArena.locator('.love-landscape').count(),0);
  for (const view of ['tournament','tournament-gifts','tournament-winners','tournament-leaders','tournament-alltime']) {
    assert.equal((await publicState(view)).holidayMode,true,view);
  }
  assert.equal(await arena.locator('#tournament-fight[data-phase=fighting]').count(),1);
  await button.click();
  await arena.waitForFunction(()=>!document.querySelector('.tournament-stage').classList.contains('holiday-mode'));
  assert.equal(await arena.locator('.holiday-landscape,.love-landscape').count(),0);
  assert.deepEqual(errors,[]);
});
