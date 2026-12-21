import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {createTournamentController} from '../src/tournament.mjs';
import {createLauncherServer} from '../src/server.mjs';

const require=createRequire(import.meta.url);
const catalog=[{id:'5655',coins:1,name:'Gül'},{id:'5269',coins:1,name:'TikTok'},
  {id:'9901',coins:99,name:'Sol 99'},{id:'9902',coins:99,name:'Sağ 99'}];
const giftConfig={roseGiftIds:['5655','9901'],tiktokGiftIds:['5269','9902']};

test('gift sender never selects a participant or portrait; existing anonymous strike and shield remain',t=>{
  let time=10000,receive;
  const lookups=[];
  const game=createTournamentController({channel:'audit_host',capacity:4,autoStart:false,matchSeconds:30,
    now:()=>time,subscribe(fn){receive=fn;return()=>{};},getGiftConfig:()=>giftConfig,
    getGiftCoins:id=>catalog.find(g=>g.id===id)?.coins||0,
    getProfile(name){lookups.push(name);return null;}});
  t.after(()=>game.close());
  for(const username of ['player_left','player_right'])assert.equal(game.addManual({username}).ok,true);
  game.start();time+=3000;game.tick();
  const before=game.snapshot();lookups.length=0;
  const packet={eventId:'gift-private-marker',giftId:'9901',repeatCount:1,
    user:{uniqueId:before.currentMatch.left.username,nickname:'DO_NOT_ASSIGN_DONOR',avatarUrl:'https://example.com/DO_NOT_ASSIGN_DONOR.png'},
    profile:{username:'DO_NOT_ASSIGN_DONOR'},comment:'katıl'};
  const metadata={channel:'audit_host',roomId:'321',source:'live'};
  const result=receive('gift',packet,metadata);
  assert.equal(result.amount,99);
  const after=game.snapshot();
  assert.deepEqual(lookups,[]);
  assert.deepEqual(after.entrants,before.entrants);
  assert.deepEqual(after.currentMatch.left,before.currentMatch.left);
  assert.deepEqual(after.currentMatch.right,before.currentMatch.right);
  assert.deepEqual(after.giftBar.hp,{left:100,right:1});
  assert.equal(after.phase,'shield');assert.equal(after.shield.side,'right');
  assert.equal(after.shield.remainingMs,7000);
  assert.equal(after.currentMatch.impact.source,'bar');
  assert.equal(after.currentMatch.impact.kind,'strike');
  assert.doesNotMatch(JSON.stringify(after),/DO_NOT_ASSIGN_DONOR|gift-private-marker/);
  assert.deepEqual(Object.keys(after.currentMatch.impact).sort(),['amount','attacker','id','kind','side','source']);
  assert.equal(receive('gift',packet,metadata).duplicate,true);
  assert.deepEqual(game.snapshot(),after);
  const second=receive('gift',{...packet,eventId:'new-gift',giftId:'9902'},metadata);
  assert.equal(second.amount,99);
  assert.deepEqual(game.snapshot().giftBar.hp,{left:1,right:100});
  assert.deepEqual(lookups,[]);
});

async function hostFixture(t){
  let time=10000,receive;
  const host=await createLauncherServer({port:0,channel:'audit_host',autoSelectOwner:false,
    desktopMode:'tournament',standaloneDesktop:true,tournamentNow:()=>time,
    giftConfig:{tournamentSettings:{giftConfig}},getGiftCatalog:()=>catalog,
    subscribeSharedEvents(fn){receive=fn;return()=>{};},
    getCachedProfile:username=>({username,nickname:username}),saveAlltimeChampions(){}});
  t.after(()=>host.close());
  const key=new URL(host.controlUrl).searchParams.get('key');
  const post=async(route,body={})=>{
    const response=await fetch(host.baseUrl+'/api/tournament/'+route+'?key='+key,{method:'POST',
      headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    assert.equal(response.status,200);return response.json();};
  return {host,key,post,advance(ms){time+=ms;},gift(event){return receive('gift',event,{source:'live',channel:'audit_host',roomId:'321'});}};
}

test('actual public bar route has no entrant/sender identities and no generic automatic action',async t=>{
  const f=await hostFixture(t);
  for(const username of ['player_left','player_right'])await f.post('entrant',{username});
  await f.post('start');f.advance(3000);
  f.gift({eventId:'wire-private-marker',giftId:'5655',repeatCount:1,
    user:{uniqueId:'DONOR_MARKER',nickname:'DONOR_MARKER',avatarUrl:'https://example.com/DONOR_MARKER.png'}});
  const response=await fetch(f.host.baseUrl+'/api/state?view=tournament-gifts');
  assert.equal(response.status,200);const view=await response.json();
  assert.equal(view.giftBar.left,1);assert.deepEqual(view.giftBar.hp,{left:100,right:99});
  assert.doesNotMatch(JSON.stringify(view),/DONOR_MARKER|wire-private-marker|player_left|player_right/);
  assert.equal(view.match.left,undefined);assert.equal(view.match.right,undefined);
  assert.equal(view.action,undefined);assert.equal(view.recipient,undefined);
  assert.deepEqual(Object.keys(view.giftBar.activity).sort(),['amount','giftId','giftImage','id','rainUnits','side']);
});

test('Tik MNG sits directly under the clock between gifts in all four themes, local and prepared public',
  {timeout:25000},async t=>{
    const f=await hostFixture(t);
    const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
    const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
    t.after(()=>browser.close());
    const context=await browser.newContext();const errors=[];
    context.on('page',page=>page.on('pageerror',e=>errors.push(e.message)));
    await context.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(['http:','https:'].includes(url.protocol)&&!['127.0.0.1','localhost'].includes(url.hostname))return route.abort();
      return route.continue();});
    const page=await context.newPage({viewport:{width:1000,height:260}});
    const evidence=new URL('../.checks/bar-route-brand/',import.meta.url);await mkdir(evidence,{recursive:true});
    const observations=[];
    for(const publicView of [false,true]){
      if(publicView)await page.route('**/widget/**',route=>{
        const url=new URL(route.request().url());url.searchParams.set('key',f.key);return route.continue({url:url.href});});
      const url=publicView?f.host.baseUrl+'/widget/view/post-vs?view=tournament-gifts&key='+f.key:f.host.widgetUrl+'?view=tournament-gifts';
      await page.goto(url);
      for(const mode of ['normal','holiday','love','ask']){
        await f.post('settings',{holidayMode:mode==='holiday',loveMode:mode==='love',askMode:mode==='ask'});
        await page.waitForFunction(mode=>{
          const s=document.querySelector('.tournament-gifts-stage');
          return s&&['holiday','love','ask'].every(m=>s.classList.contains(m+'-mode')===(m===mode));},mode);
        for(const width of [360,1000]){
          await page.setViewportSize({width,height:260});
          const b=page.locator('.tournament-bar-brand');await b.waitFor({state:'visible'});
          assert.match(await b.textContent(),/^Tik\s+MNG$/);
          const geom=await page.evaluate(()=>{
            const rect=n=>{const r=n.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height};};
            const brand=document.querySelector('.tournament-bar-brand');
            return{brand:rect(brand),clock:rect(document.querySelector('#fight-clock')),
              meters:[...document.querySelectorAll('[data-gift-side]')].map(rect),
              clipped:brand.scrollWidth>brand.clientWidth+1,animation:getComputedStyle(brand).animationName};});
          assert.ok(Math.abs(geom.brand.x+geom.brand.w/2-geom.clock.x-geom.clock.w/2)<1);
          assert.ok(geom.brand.y>=geom.clock.y+geom.clock.h-1);
          assert.ok(geom.brand.x>geom.meters[0].x+geom.meters[0].w);
          assert.ok(geom.brand.x+geom.brand.w<geom.meters[1].x);
          assert.equal(geom.clipped,false);assert.equal(geom.animation,'none');
          observations.push({publicView,mode,width,...geom});
        }
        await page.screenshot({path:new URL(`${publicView?'public':'local'}-${mode}.png`,evidence).pathname.replace(/^\/(\w:)/,'$1')});
      }
    }
    assert.deepEqual(errors,[]);
    await writeFile(new URL('result.json',evidence),JSON.stringify({ok:true,observations,errors,live:false},null,2));
  });
