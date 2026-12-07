import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import express from 'express';
import {registerPublicWebsite,servePublicAssets} from '../public-website.js';
const root=path.resolve(import.meta.dirname,'..'),web=path.join(root,'web'),read=file=>JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));
test('website catalogue and inline cards cover every published game and omit unpublished projects',()=>{
 const catalog=read('web/game-catalog.json'),published=read('content-defaults.json'),html=fs.readFileSync(path.join(web,'index.html'),'utf8');
 assert.deepEqual(catalog.games.map(g=>g.id).sort(),published.games.map(g=>g.id).sort());
 const inline=JSON.parse(html.match(/<script id="publicGameCatalog"[^>]*>([\s\S]*?)<\/script>/)[1]);assert.deepEqual(inline,catalog);
 assert.deepEqual([...html.matchAll(/class="catalog-card" data-game="([^"]+)"/g)].map(m=>m[1]),catalog.games.map(g=>g.id));
 for(const game of catalog.games)for(const width of [game.id==='hapisten-kac'?480:500,1000])assert.ok(fs.statSync(path.join(web,'game-covers',game.cover+'-'+width+'.webp')).size>0,game.id);
 for(const id of ['carrot-planet','yukari-bak','lazer-kopru','profile-contest'])assert.ok(html.includes('data-game-open="'+id+'"'),id);
 assert.doesNotMatch(html,/7\.0\.25 · YENİ OYUN/);assert.ok(fs.statSync(path.join(web,'portal-v5.css')).size>1000);
});
test('website refresh renders on desktop/tablet/mobile, searches, filters and opens each new game', {timeout:45000},async t=>{
 const {chromium}=createRequire(import.meta.url)('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
 const app=express();registerPublicWebsite(app,{webRoot:web,checkoutMode:()=> 'closed'});app.use(servePublicAssets(web));
 app.get('/api/version',(_q,r)=>r.json({version:'8.0.5'}));app.get('/api/pricing',(_q,r)=>r.json({plans:[]}));
 const server=await new Promise(r=>{const s=app.listen(0,'127.0.0.1',()=>r(s));}),base='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 t.after(async()=>{await browser.close();server.closeAllConnections();await new Promise(r=>server.close(r));});
 const context=await browser.newContext({reducedMotion:'reduce'});await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
 const errors=[];context.on('page',page=>page.on('pageerror',e=>errors.push(e.message)));
 const qa=path.join(root,'qa/profile-split-20261206');fs.mkdirSync(qa,{recursive:true});
 for(const [width,height]of [[1440,1000],[768,1000],[390,844]]){
  const page=await context.newPage();await page.setViewportSize({width,height});await page.goto(base);await page.locator('.hero-showcase img').first().waitFor();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'no horizontal overflow at '+width);
  await page.screenshot({path:path.join(qa,'website-'+width+'.png')});
  await page.locator('#games').scrollIntoViewIfNeeded();
  for(const image of await page.locator('.catalog-card img').all()){await image.scrollIntoViewIfNeeded();await image.evaluate(i=>i.decode());}
  assert.equal(await page.locator('.catalog-card:visible').count(),read('web/game-catalog.json').games.length);
  await page.locator('#gameSearch').fill('havuç');assert.equal(await page.locator('.catalog-card:visible').count(),1);
  assert.equal(await page.locator('.catalog-card:visible').getAttribute('data-game'),'carrot-planet');
  await page.locator('#gameSearch').fill('bulunmayan-oyun');assert.equal(await page.locator('#catalogEmpty').isVisible(),true);
  await page.locator('#clearGameFilters').click();assert.equal(await page.locator('.catalog-card:visible').count(),read('web/game-catalog.json').games.length);
  await page.locator('[data-filter="İzleyici Oyunları"]').click();assert.ok(await page.locator('.catalog-card:visible').count()>1);await page.locator('[data-filter=""]').click();
  for(const id of ['carrot-planet','yukari-bak','lazer-kopru','profile-contest']){
   await page.locator('.catalog-card[data-game="'+id+'"] a').click();await page.locator('#portalDetail').waitFor({state:'visible'});
   await page.locator('#portalDetail .game-dialog-art').evaluate(i=>i.decode());
   const response=await context.request.get(base+'/oyunlar/'+id);assert.equal(response.status(),200);
   await page.locator('.portal-dialog-close').click();
  }
  await page.locator('#games').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(qa,'catalog-'+width+'.png')});await page.close();
 }
 assert.deepEqual(errors,[]);
});
