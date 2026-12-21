import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {createLauncherServer} from '../src/server.mjs';
const require=createRequire(import.meta.url);
const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const out='D:/TikMnG-Post-VS-20261208/qa';
test('real browser: manual profile choice, three sources, independent bars, off/on, pause, HD refresh, result and clean next round',async()=>{
 fs.mkdirSync(out,{recursive:true});let portraitVersion=1;const png=fs.readFileSync(new URL('../web/brand-logo.png',import.meta.url));
 const server=await createLauncherServer({ giftConfig:{joinQueueSettings:{enabled:false}},channel:'tikmng_preview',autoSelectOwner:false,allowSyntheticTest:true,subscribeSharedEvents:()=>()=>{},getCachedProfile:name=>({username:name,avatarUrl:`./api/portrait?username=${name}&v=${portraitVersion}`}),getPortrait:()=>png,getGiftCatalog:()=>[{id:'5655',name:'Gül',coins:1},{id:'5269',name:'TikTok',coins:1}],getGiftImage:()=>png,getLiveStatus:()=>({status:'disconnected',message:'Yerel test — gerçek yayın değil.'})});
 const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});const page=await browser.newPage({viewport:{width:1280,height:900}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const key=new URL(server.controlUrl).searchParams.get('key');const state=()=>fetch(server.baseUrl+'/api/state').then(r=>r.json());
 try{
  await page.addInitScript(() => {
    globalThis.copiedWidgets = [];
    Object.defineProperty(navigator,'clipboard',{value:{async writeText(address){copiedWidgets.push(address);}}});
  });
  await page.goto(server.controlUrl);const frame=page.frameLocator('.preview-frame iframe');
  await frame.getByRole('button',{name:'Sol oyuncu seç',exact:true}).waitFor();
  assert.equal(await frame.locator('.post-footer:visible').count(),2);
  assert.equal(await frame.locator('.portrait-fallback:visible').count(),2);
  assert.equal(await page.getByText(/hediye alındı|hediye akışı kontrol ediliyor/i).count(),0);
  const profiles=await browser.newPage({viewport:{width:1280,height:720}});profiles.on('pageerror',e=>errors.push(e.message));await profiles.goto(server.baseUrl+'/widget?view=profiles');
  await profiles.locator('.post-win').waitFor({state:'attached'});
  assert.equal(await profiles.locator('.duelist:visible,.versus-column:visible').count(),0,'no visible post or clock before a profile is selected');
  assert.equal(await profiles.locator('[data-preview-post]').count(),0,'broadcast contains no editor-only example data');
  for(const [side,name]of [['Sol','demo_left'],['Sağ','demo_right']]){
   await frame.getByRole('button',{name:side+' oyuncu seç',exact:true}).click();
   await page.locator('.picker-manual input').fill(name);await page.locator('.picker-manual button').click();await page.locator('.profile-dialog').waitFor({state:'hidden'});
  }
  await frame.locator('#left-avatar').waitFor({state:'visible'});await frame.locator('#right-avatar').waitFor({state:'visible'});
  await profiles.waitForFunction(()=>document.querySelector('#left-avatar')?.naturalWidth>100&&!document.querySelector('#left-avatar').hidden);
  assert.equal(await profiles.locator('.post-username').first().textContent(),'demo_left');
  assert.equal(await profiles.locator('.portrait-fallback').first().isVisible(),false);
  const boxes=await profiles.locator('.duelist,.versus-column').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return{x:r.x,right:r.right,y:r.y,bottom:r.bottom};}));
  assert.ok(boxes[0].right<boxes[1].x&&boxes[1].right<boxes[2].x,'posts and central timer never overlap');
  assert.ok(boxes.every(b=>b.y>=0&&b.bottom<=720),'all cards fit');
  const photoBox = await profiles.locator('.portrait-wrap').first().boundingBox();
  const timerBox = await profiles.locator('.versus-column').boundingBox();
  assert.ok(photoBox.width >= 535, '1280px broadcast uses larger post photos');
  assert.ok(Math.abs(timerBox.x + timerBox.width / 2 - 640) < 1, 'timer remains centered between posts');
  await profiles.setViewportSize({width:1920,height:1080});
  assert.ok((await profiles.locator('.portrait-wrap').first().boundingBox()).width >= 595, 'full HD source uses the wider 600px cards');
  await profiles.setViewportSize({width:1280,height:720});
  assert.equal(await profiles.locator('.player-select').count(),0,'copied source cannot edit profiles');
  assert.equal(await page.locator('#source-scope').count(),0);
  assert.equal(await page.getByRole('link',{name:'TikMnG widget kataloğu ↗'}).count(),0);
  const sources=await page.locator('#widget-url,#bar-widget-url,#votes-widget-url').allTextContents();assert.equal(new Set(sources).size,3);for(const url of sources)assert.equal(new URL(url).searchParams.has('key'),false);
  for (const id of ['copy-url','copy-bar-url','copy-votes-url']) await page.locator('#'+id).click();
  assert.deepEqual(await page.evaluate(()=>copiedWidgets),sources);
  const href = async name => new URL(await page.getByRole('link',{name}).getAttribute('href'),server.baseUrl).href;
  assert.equal(await href("Gönderi widget'ını aç"),sources[0]);
  assert.equal(await href("Hediye widget'ını aç"),sources[1]);
  assert.equal(await href("Sohbet widget'ını aç"),sources[2]);
  const votes=await browser.newPage({viewport:{width:960,height:180}});await votes.goto(sources[2]);
  const gifts=await browser.newPage({viewport:{width:960,height:250}});await gifts.goto(sources[1]);
  await votes.locator('.chat-vote-bar').waitFor({state:'visible'});
  await gifts.locator('.duel-balance').waitFor({state:'visible'});
  assert.equal(await votes.locator('.post-header').count(),0);assert.equal(await gifts.locator('.post-header,.chat-vote-bar').count(),0);
  assert.equal(await votes.locator('.balance-lion').count(),0);
  assert.equal(await gifts.locator('.balance-lion').count(),2);
  assert.equal(await votes.locator('.vote-heart').count(),2);
  assert.deepEqual(await votes.locator('.balance-vote-key').allTextContents(), ['1', '2']);
  assert.deepEqual(await votes.locator('.balance-vote-key').evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node).color)),
    ['rgb(255, 255, 255)','rgb(255, 255, 255)']);
  assert.equal(await votes.locator('.balance-left').evaluate(node=>getComputedStyle(node).color),'rgb(98, 180, 255)');
  assert.equal(await votes.locator('.balance-right').evaluate(node=>getComputedStyle(node).color),'rgb(246, 138, 181)');
  const voteRail = await votes.locator('.balance-rail').boundingBox();
  const giftRail = await gifts.locator('.balance-rail').boundingBox();
  assert.ok(voteRail.width >= 700 && voteRail.width === giftRail.width && voteRail.height === giftRail.height);
  assert.notEqual(await votes.locator('.balance-rail').evaluate(node=>getComputedStyle(node).backgroundColor),
    await gifts.locator('.balance-rail').evaluate(node=>getComputedStyle(node).backgroundColor));
  await votes.setViewportSize({width:450,height:150});
  const narrow = await votes.locator('.balance-rail').boundingBox();
  assert.ok(narrow.width >= 350 && narrow.x >= 0 && narrow.x + narrow.width <= 450);
  await votes.setViewportSize({width:960,height:180});
  await page.locator('#duration').fill('10');await page.locator('#start-round').click();
  const emptyHeart = await votes.locator('.vote-heart-left').evaluate(node=>parseFloat(node.style.getPropertyValue('--heart-position')));
  const counters = await profiles.locator('[data-post-counter]').allTextContents();
  assert.equal(counters.length,6);assert.ok(counters.every(value=>Number(value.replaceAll('.','')) > 0));
  await page.locator('[data-test-vote="left"]').click();await votes.waitForFunction(()=>document.querySelector('[data-count="left"]')?.textContent==='1');
  const positions = await votes.locator('.vote-heart').evaluateAll(nodes=>nodes.map(node=>[
    parseFloat(node.style.getPropertyValue('--heart-position')), parseFloat(node.style.getPropertyValue('--heart-scale'))]));
  assert.ok(positions[0][0] > emptyHeart && positions[0][0] < positions[1][0] && positions[0][1] > positions[1][1]);
  await page.locator('#test-coins').fill('100');await page.locator('.gift-test[data-side="right"]').click();await gifts.waitForFunction(()=>document.querySelector('.balance-right')?.textContent==='100');
  assert.deepEqual((await state()).voting.points,{left:1,right:0});
  assert.deepEqual(await profiles.locator('[data-post-counter]').allTextContents(),counters);
  await page.locator('#pause-round').click();await page.waitForTimeout(250);const frozen=(await state()).remainingMs;await page.waitForTimeout(350);assert.equal((await state()).remainingMs,frozen);
  await page.locator('#votes-enabled').uncheck();await votes.locator('.chat-vote-bar').waitFor({state:'hidden'});assert.equal(await gifts.locator('.duel-balance').isVisible(),true);
  await page.locator('[data-test-vote="right"]').click();assert.deepEqual((await state()).voting.points,{left:1,right:0});
  await page.locator('#votes-enabled').check();await votes.locator('.chat-vote-bar').waitFor({state:'visible'});
  portraitVersion=2;await profiles.waitForFunction(()=>document.querySelector('#left-avatar')?.dataset.original?.includes('v=2'));
  await profiles.screenshot({path:out+'/posts-desktop.png',omitBackground:true});await gifts.screenshot({path:out+'/gift-bar.png',omitBackground:true});await votes.screenshot({path:out+'/vote-bar.png',omitBackground:true});
  await profiles.setViewportSize({width:450,height:700});await profiles.screenshot({path:out+'/posts-phone.png',omitBackground:true});
  assert.equal(await profiles.locator('#phase').textContent(),'');
  await page.locator('#pause-round').click();await page.waitForFunction(()=>document.getElementById('next-round')?.disabled===false,{},{timeout:15000});
  const final=await state();assert.equal(final.lastResult.winner.username,'demo_left');
  assert.equal(final.owner.username,'demo_left');assert.equal(final.opponent,null);
  await profiles.locator('.post-win').waitFor({state:'visible'});
  assert.equal(await profiles.locator('.post-win-content span').textContent(),'demo_left');
  await profiles.screenshot({path:out+'/post-win.png',omitBackground:true});
  assert.equal(await profiles.locator('.duelist-right').isVisible(),false);
  await page.locator('#next-round').click();
  await profiles.locator('.post-win').waitFor({state:'hidden'});
  await frame.getByRole('button',{name:'Sağ oyuncu seç',exact:true}).click();
  await page.locator('.picker-manual input').fill('demo_next');
  await page.locator('.picker-manual button').click();
  await page.locator('.profile-dialog').waitFor({state:'hidden'});
  await page.waitForFunction(()=>document.querySelector('#start-round')?.disabled===false);
  const next=await state();assert.equal(next.phase,'idle');assert.equal(next.voting.totalVoters,0);assert.deepEqual(next.scores,{left:0,right:0});
  assert.equal(next.owner.username,'demo_left');assert.equal(next.opponent.username,'demo_next');
  await gifts.waitForFunction(()=>document.querySelector('.balance-right')?.textContent==='0');
  await page.locator('#start-round').click();
  await page.waitForFunction(()=>document.querySelector('#pause-round')?.disabled===false);
  assert.equal((await state()).phase,'running');
  await page.locator('#reset-round').click();await page.screenshot({path:out+'/control-tested.png',fullPage:true});
  assert.deepEqual(errors,[]);fs.writeFileSync(out+'/browser-result.json',JSON.stringify({passed:true,realLive:false,checks:['selection','source-isolation','timer','gift-idempotency','vote-off-on','hd-refresh','result','clean-round'],errors},null,2));
 }finally{await browser.close();await server.close();}
});
test('desktop connect shows waiting during an attempt and the real failure while an automatic retry waits', { timeout: 12000 }, async t => {
  let live = { status: 'disconnected' };
  let connections = 0, release;
  const guard = new Promise(resolve => { release = resolve; });
  const host = await createLauncherServer({ giftConfig:{joinQueueSettings:{enabled:false}}, channel: 'tikmng_preview', autoSelectOwner: false,
    subscribeSharedEvents: () => () => {}, getLiveStatus: () => live,
    async connectLive(username) {
      connections++;
      live = { status: 'connecting', username };
      await guard;
      live = { status: 'error', reason:'connection', nextRetryAt: Date.now() + 3000,
        username, message:'Bağlanamadı. Yeniden denenecek.' };
      return live;
    },
  });
  const browser = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true });
  t.after(async () => { release(); await browser.close(); await host.close(); });
  const page = await browser.newPage();
  await page.goto(host.controlUrl);
  await page.locator('#live-username').fill('@luthiertr');
  await page.locator('#connect-live').click();
  await page.locator('#live-state').getByText('Yayına bağlanılıyor, lütfen bekleyin…').waitFor();
  assert.equal(await page.locator('#connect-live').isDisabled(), true);
  release();
  await page.waitForFunction(()=>!document.querySelector('#connect-live').disabled);
  assert.equal(await page.locator('#live-state').textContent(), 'Bağlanamadı. Yeniden denenecek.');
  live = {status:'error',reason:'room-discovery',username:'luthiertr',nextRetryAt:Date.now()+30000,
    message:'TikTok yayın odası bulunamadı.'};
  await page.waitForFunction(()=>document.querySelector('#live-state').textContent==='TikTok yayın odası bulunamadı.');
  live = {status:'error',reason:'rate-limit',username:'luthiertr',nextRetryAt:Date.now()+60000,
    message:'Yayın bağlantı sağlayıcısı istekleri geçici olarak sınırladı.'};
  await page.waitForFunction(()=>document.querySelector('#live-state').textContent==='Yayın bağlantı sağlayıcısı istekleri geçici olarak sınırladı.');
  live = {status:'connecting',username:'luthiertr'};
  await page.waitForFunction(()=>document.querySelector('#live-state').textContent==='Yayına bağlanılıyor, lütfen bekleyin…');
  live = { status:'connected', username:'luthiertr', roomId:'123' };
  await page.waitForFunction(()=>document.querySelector('#live-state').textContent.includes('@luthiertr yayınına bağlanıldı'));
  assert.equal(connections,1);
});

test('real desktop portrait adapter displays fresh HD bytes in the picker and both post images', { timeout: 24000 }, async t => {
  const os = await import('node:os');
  const path = await import('node:path');
  const { createDesktopLive } = require('../tools/desktop-live.cjs');
  const sharp = require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
  const library = 'D:/TikMnG-Startup-Hotfix-20261208/launcher/source/lib/';
  const engine = require(library + 'portrait-engine.cjs');
  const { createWidgetPortraits } = require(library + 'widget-portraits.cjs');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'post-vs-hd-'));
  const image = (size, color) => sharp({ create: { width: size, height: size, channels: 3, background: color } }).png().toBuffer();
  const [old, hd, replacement] = await Promise.all([image(96, '#4471a7'), image(640, '#d5638d'), image(640, '#2b866f')]);
  const url = id => 'https://p16.tiktokcdn.com/tos-avt/' + id + '~c5.jpeg';
  const bytes = new Map([[url('before'), old], [url('fresh'), hd], [url('replaced'), replacement]]);
  let source = 'before', callbacks, bridgeStatus, cache;
  const portraitEngine = {
    ...engine,
    PortraitCache: class extends engine.PortraitCache {
      constructor(location, options) { super(location, { ...options, download: async url => ({ bytes: bytes.get(url), extension: 'png' }) }); }
    },
    ProfileSources: class {
      async get(name) { return name === 'demo_viewer' ? [{ rank: 4, urls: [url(source)] }] : []; }
      close() {}
    },
    VsPortraits: class { async get() { return null; } close() {} },
  };
  const desktop = createDesktopLive({ env: {}, folder, catalogPath: path.join(folder, 'catalog.json'),
    createPortraits(options) { return cache = createWidgetPortraits({ ...options, engine: portraitEngine }); },
    createLive(options) {
      callbacks = options;
      return {
        async start(username) {
          bridgeStatus = { status: 'connected', username, roomId: '123' };
          options.onStatus(bridgeStatus);
        },
        status: () => bridgeStatus, stop() {}, close() {},
      };
    },
  });
  const host = await createLauncherServer({ giftConfig:{joinQueueSettings:{enabled:false}}, ...desktop, channel: 'host', autoSelectOwner: false });
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  t.after(async () => { await browser.close(); await host.close(); desktop.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  await desktop.connectLive('host');
  const chat = (id, photo, rank) => callbacks.onChat({
    user: { displayId: 'demo_viewer', nickname: 'Test viewer', [rank]: { urlList: [url(photo)] } },
    msgId: id, comment: 'merhaba',
  }, { username: 'host', roomId: '123' });
  chat('first', 'before', 'avatarThumb');
  await cache.idle('demo_viewer');
  assert.equal(desktop.getCachedProfile('demo_viewer', { cacheOnly: true }).avatarWidth, 96);
  const page = await browser.newPage({ viewport: { width: 1120, height: 780 } });
  const output = await browser.newPage();
  await page.goto(host.controlUrl);
  await output.goto(host.widgetUrl);
  const frame = page.frameLocator('iframe[data-profile-editor]');
  source = 'fresh';
  await frame.getByRole('button', { name: 'Sağ oyuncu seç' }).click();
  await page.getByRole('tab', { name: 'Yazanlar' }).click();
  const card = page.getByRole('button', { name: '@demo_viewer profilini seç' });
  await card.getByText('HD', { exact: true }).waitFor();
  assert.equal(await card.locator('img').evaluate(img => img.naturalWidth), 640);
  assert.equal(host.getBroadcastState().opponent, null);
  await card.click();
  await output.waitForFunction(() => ['#right-avatar', '.duelist-right .post-mini-avatar']
    .every(selector => document.querySelector(selector)?.naturalWidth === 640));
  const firstUrl = host.getBroadcastState().opponent.avatarUrl;
  source = 'replaced';
  chat('second', 'replaced', 'avatarLarge');
  await cache.idle('demo_viewer');
  chat('delayed', 'before', 'avatarThumb');
  await output.waitForFunction(previous => {
    const image = document.querySelector('#right-avatar');
    return image?.naturalWidth === 640 && image.getAttribute('src') !== previous;
  }, new URL(firstUrl, host.baseUrl).href);
  const nextUrl = host.getBroadcastState().opponent.avatarUrl;
  assert.notEqual(firstUrl, nextUrl);
  const served = Buffer.from(await (await fetch(new URL(nextUrl, host.baseUrl))).arrayBuffer());
  assert.deepEqual(served, replacement);
  await output.waitForFunction(url => ['#right-avatar','.duelist-right .post-mini-avatar'].every(selector => {
    const image = document.querySelector(selector);
    return image?.currentSrc === url && image.naturalWidth === 640;
  }), new URL(nextUrl, host.baseUrl).href);
});

test('the selected photo appears in the post and widget before HD and stays visible during the upgrade', async t => {
  const sharp=require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
  const small=await sharp({create:{width:72,height:72,channels:3,background:'#604040'}}).png().toBuffer();
  const hd=await sharp({create:{width:640,height:640,channels:3,background:'#406040'}}).png().toBuffer();
  let ready=false;
  const download = Promise.withResolvers();
  t.after(() => download.resolve(hd));
  const host=await createLauncherServer({ giftConfig:{joinQueueSettings:{enabled:false}},channel:'host',autoSelectOwner:false,subscribeSharedEvents:()=>()=>{},
    getLiveStatus:()=>({status:'connected',username:'host'}),getParticipants:()=>[{username:'quality_viewer',observed:true,commented:true}],
    getCachedProfile:username=>({username,avatarUrl:`/api/portrait?username=${username}&v=${ready?'hd':'thumb'}`}),
    getPortrait:(_username, version)=>version==='hd' ? download.promise : small});
  t.after(()=>host.close());
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  t.after(()=>browser.close());
  const page=await browser.newPage();const output=await browser.newPage();
  await page.goto(host.controlUrl);await output.goto(host.widgetUrl);
  const frame=page.frameLocator('iframe[data-profile-editor]');
  await frame.getByRole('button',{name:'Sol oyuncu seç'}).click();
  const person=page.locator('[data-person="quality_viewer"]');
  await person.getByText('HD hazırlanıyor',{exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('[data-person="quality_viewer"] img')?.naturalWidth===72);
  assert.equal(await person.locator('img[data-ready]').count(),1);
  await person.click();
  for (const view of [frame, output]) {
    const photo = view.locator('.duelist-left #left-avatar');
    await photo.waitFor({state:'visible'});
    assert.equal(await photo.evaluate(img=>img.naturalWidth),72);
    const photoWidth = (await photo.boundingBox()).width;
    const cardWidth = (await view.locator('.duelist-left .portrait-wrap').boundingBox()).width;
    assert.equal(photoWidth,cardWidth,'the chosen photo fills the post while HD loads');
    assert.equal(await view.locator('.duelist-left .portrait-fallback').isVisible(),false);
  }
  ready=true;
  for (const view of [frame, output]) {
    const backup = view.locator('.duelist-left .post-photo-backup');
    await backup.waitFor({state:'visible'});
    assert.match(await backup.getAttribute('src'),/v=thumb/);
  }
  download.resolve(hd);
  await output.waitForFunction(()=>['#left-avatar','.duelist-left .post-mini-avatar'].every(s=>document.querySelector(s)?.naturalWidth===640));
  const preview = frame.locator('.duelist-left #left-avatar');
  await preview.waitFor({state:'visible'});
  assert.equal(await preview.evaluate(img=>img.naturalWidth),640);
  assert.equal(await output.locator('#left-avatar').isVisible(),true);
  assert.equal(await output.locator('.duelist-left .portrait-fallback').isVisible(),false);
});

test('native window allows each read-only widget and blocks control or external links', () => {
  const {widgetWindowOptions}=require('../tools/desktop.cjs');
  const base='http://127.0.0.1:44231';
  for(const view of ['profiles','bar','votes']){
    const decision=widgetWindowOptions(base+'/widget?view='+view,base);
    assert.equal(decision.action,'allow');assert.equal(decision.overrideBrowserWindowOptions.webPreferences.sandbox,true);
  }
  const external = [];
  for (const address of ['https://tikmng.com/widgetlar','https://tikmng.com/widgetlar?key=test','https://example.com/widgetlar']) {
    assert.equal(widgetWindowOptions(address,base,url=>external.push(url)).action,'deny');
  }
  assert.deepEqual(external,['https://tikmng.com/widgetlar']);
  for(const url of [base+'/control',base+'/widget?view=profiles&key=fixture',base+'/widget?view=bar&view=votes','https://example.com/widget?view=bar'])
    assert.equal(widgetWindowOptions(url,base).action,'deny');
});

test('native window allows the tournament animation rehearsal query and rejects extra query state', () => {
  const { widgetWindowOptions } = require('../tools/desktop.cjs');
  const base = 'http://127.0.0.1:44232';
  const rehearsal = widgetWindowOptions(base + '/widget?preview=1&view=tournament', base, undefined, 'tournament');
  assert.equal(rehearsal.action, 'allow');
  assert.equal(rehearsal.overrideBrowserWindowOptions.title, 'Turnuva · Efekt provası');
  assert.equal(widgetWindowOptions(base + '/widget?view=tournament&preview=1&key=fixture', base, undefined, 'tournament').action, 'deny');
  assert.equal(widgetWindowOptions(base + '/widget?view=tournament&preview=1&preview=1', base, undefined, 'tournament').action, 'deny');
});

test('Launcher relay readiness controls the three branded broadcast links', async t => {
  let relayUrl = '';
  const server = await createLauncherServer({ giftConfig:{joinQueueSettings:{enabled:false}},
    channel: 'tikmng_preview', autoSelectOwner: false, subscribeSharedEvents: () => () => {},
    getBroadcastURL: () => relayUrl,
  });
  t.after(() => server.close());
  const browser = await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(server.controlUrl);
  await page.locator('#widget-url').filter({hasText:'HTTPS widget bağlantısı hazırlanıyor…'}).waitFor();
  const buttons = page.locator('.widget-source button');
  assert.equal(await buttons.evaluateAll(items => items.every(item => item.disabled)), true);
  relayUrl = 'https://tikmng.com/overlays/test-session/widget/view/post-vs';
  await page.locator('#widget-url').filter({hasText:relayUrl}).waitFor();
  assert.deepEqual(await page.locator('.widget-source code').allTextContents(),
    ['profiles','bar','votes'].map(view => relayUrl + '?view=' + view));
  assert.equal(await buttons.evaluateAll(items => items.every(item => !item.disabled)), true);
});
