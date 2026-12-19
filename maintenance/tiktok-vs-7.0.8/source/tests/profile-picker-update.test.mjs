import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import { createProfilePool } from '../profile-pool.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

test('observed identities merge source flags without scoring, stay bounded and reset cleanly', () => {
  const pool = createProfilePool(2);
  pool.observe({ displayId: 'first', nickname: 'First', profilePictureUrl: '/small.png' }, 'commented');
  pool.observe({ uniqueId: 'first' }, 'liked');
  assert.deepEqual(pool.snapshot().map(p => [p.uniqueId,p.commented,p.liked,p.gifted]), [['first',true,true,false]]);
  assert.equal(pool.snapshot()[0].profilePictureUrl, '/small.png');
  pool.observe({ displayId: 'second' }, 'gifted');
  pool.observe({ displayId: 'third' }, 'entered');
  assert.deepEqual(pool.snapshot().map(p => p.uniqueId), ['third','second']);
  const copy = pool.snapshot(); copy[0].nickname = 'changed';
  assert.notEqual(pool.snapshot()[0].nickname, 'changed');
  pool.clear(); assert.deepEqual(pool.snapshot(), []);
});

test('split picker filters real observed profiles, selects either side and keeps small photo while HD loads', {timeout:20000}, async t => {
  const root = new URL('../public/', import.meta.url);
  const server = http.createServer((req,res) => {
    const pathname = new URL(req.url,'http://localhost').pathname;
    if (pathname === '/') {
      res.setHeader('content-type','text/html');
      return res.end(`<input id="duration"><select id="durationPreset"></select><button class="start-button"></button><div id="splitWidgetPanel"></div><button id="leftRing"><span id="leftPlaceholder"></span></button><button id="rightRing"><span id="rightPlaceholder"></span></button><script>const isPuanlamaModu=false;const seenChatters=new Map();const liveSocket=new EventTarget();liveSocket.readyState=WebSocket.OPEN;window.sent=[];liveSocket.send=value=>sent.push(JSON.parse(value));window.deliver=value=>liveSocket.dispatchEvent(new MessageEvent('message',{data:JSON.stringify(value)}));</script><script src="/portrait-loader.js"></script><script src="/split/profile-picker.js"></script>`);
    }
    if (pathname === '/thumb.png') {
      res.setHeader('content-type','image/png');
      return res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64'));
    }
    if (['/portrait-loader.js','/split/profile-picker.js'].includes(pathname)) {
      res.setHeader('content-type','text/javascript');return res.end(fs.readFileSync(new URL(pathname.slice(1),root)));
    }
    res.writeHead(404).end();
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  let releaseHD;
  const hdGate=new Promise(resolve=>releaseHD=resolve);
  t.after(()=>releaseHD());
  await page.route('**/api/image?**',async route=>{await hdGate;await route.fulfill({status:200,contentType:'image/png',body:fs.readFileSync(new URL('./fixtures/split-portrait-hd.png',import.meta.url))});});
  await page.goto('http://127.0.0.1:'+server.address().port);
  await page.evaluate(()=>deliver({type:'profilePool',entries:[{uniqueId:'writer',nickname:'Writer',commented:true,profilePictureUrl:'/thumb.png'},{uniqueId:'liker',nickname:'Liker',liked:true,profilePictureUrl:'/thumb.png'},{uniqueId:'giver',nickname:'Giver',gifted:true,profilePictureUrl:'/thumb.png'}]}));
  await page.locator('#leftRing').click();
  await page.waitForFunction(()=>document.querySelectorAll('.vs-picker-profile').length===3);
  assert.equal(await page.locator('[data-profile-filter]').count(),6);
  assert.ok((await page.locator('.vs-picker-profile img').first().getAttribute('src')).endsWith('/thumb.png'));
  await page.locator('[data-profile-filter="liked"]').click();
  assert.equal(await page.locator('.vs-picker-profile').count(),1);
  await page.locator('[data-profile-id="liker"]').click();
  assert.deepEqual(await page.evaluate(()=>sent.at(-1).type),'battle-profile-select');
  assert.equal(await page.evaluate(()=>sent.at(-1).side),'left');
  assert.equal(await page.evaluate(()=>sent.at(-1).photoUser),'liker');
  await page.locator('#rightRing').click();
  await page.locator('[data-profile-filter="gifted"]').click();
  await page.locator('[data-profile-id="giver"]').click();
  assert.equal(await page.evaluate(()=>sent.at(-1).side),'right');
  await page.locator('#leftRing').click(); releaseHD();
  await page.waitForFunction(()=>document.querySelector('.vs-picker-profile img')?.src.startsWith('blob:'));
  await page.evaluate(()=>deliver({type:'barState',state:{phase:'running'}}));
  await page.waitForFunction(()=>!document.querySelector('#vsProfilePicker').open);
});
