import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import {createLauncherServer} from '../src/server.mjs';

const require = createRequire(import.meta.url);
const {chromium} = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const sharp = require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');

test('read-only relay documents render lions, gifts, votes and HD photos on separate sources', {timeout:20000}, async t => {
  const portrait = await sharp({ create:{width:640,height:640,channels:3,background:'#273b64'} }).jpeg().toBuffer();
  const version = 'portrait-11111111-1111-4111-8111-111111111111.png';
  let portraitAvailable = true, receive, clock = 10_000;
  const host = await createLauncherServer({channel:'test_host',autoSelectOwner:false,allowSyntheticTest:true,
    tournamentNow: () => clock, subscribeSharedEvents: fn => { receive = fn; return () => {}; },
    getParticipants:()=>[{username:'test_left',observed:true}],
    getCachedProfile:username=>({username,avatarUrl:'/api/portrait?username='+username+'&v='+version}),
    getPortrait:()=>portraitAvailable ? portrait : null, getGiftImage:id=>fs.readFileSync(new URL('../web/gifts/'+id+'.png',import.meta.url))});
  t.after(()=>host.close());
  const key = new URL(host.controlUrl).searchParams.get('key');
  const api = async (route,body) => (await (await fetch(host.baseUrl+'/api/live/'+route+'?key='+key,
    {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})).json());
  await api('player',{side:'right',username:'test_right'});
  const prefix = '/overlays/'+'t'.repeat(43);
  const requests = [];
  // The publisher receives only authenticated GET/HEAD requests through the relay.
  const proxy = http.createServer(async (req,res) => {
    requests.push(req.url);
    const target = new URL(req.url.slice(prefix.length),host.baseUrl);
    target.searchParams.set('key',key);
    const abort = new AbortController();
    res.on('close',()=>abort.abort());
    try {
      const upstream = await fetch(target,{headers:{'x-tikmng-overlay-base':prefix},signal:abort.signal});
      res.writeHead(upstream.status,{'Content-Type':upstream.headers.get('content-type'),
        'Content-Security-Policy':upstream.headers.get('content-security-policy') || "default-src 'self' data: 'unsafe-inline'"});
      for await (const chunk of upstream.body) res.write(chunk);
      res.end();
    } catch {res.end();}
  });
  await new Promise(resolve=>proxy.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{proxy.closeAllConnections();await new Promise(resolve=>proxy.close(resolve));});
  const origin='http://127.0.0.1:'+proxy.address().port+prefix;
  const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  t.after(()=>browser.close());
  const context=await browser.newContext();
  const errors=[];
  const pages=await Promise.all(['bar','votes','profiles'].map(async view=>{
    const page=await context.newPage({viewport:{width:1280,height:view==='profiles'?720:240}});
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(origin+'/widget/view/post-vs?view='+view);
    return page;
  }));
  const [bar,votes,profiles]=pages;
  const editor = await browser.newPage();
  await editor.goto(host.controlUrl);
  const example = editor.frameLocator('iframe[data-profile-editor]');
  await example.getByRole('button',{name:'Sol oyuncu seç'}).click();
  const player = editor.getByRole('button',{name:'@test_left profilini seç'});
  await player.getByText('HD',{exact:true}).waitFor();
  const pickerPhoto = await player.locator('img').evaluate(img => img.currentSrc);
  await player.click();
  const preview = example.locator('#left-avatar');
  await preview.waitFor({state:'visible'});
  assert.equal(await preview.evaluate(img => img.currentSrc), pickerPhoto);
  await profiles.waitForFunction(()=>document.querySelector('#left-avatar')?.naturalWidth===640);
  const widgetPhoto = await profiles.locator('#left-avatar').evaluate(img => img.currentSrc);
  const localResponse = await fetch(pickerPhoto);
  assert.equal(localResponse.headers.get('content-type'),'image/jpeg');
  assert.match(localResponse.headers.get('cache-control'),/immutable/);
  const assetPath = new URL(widgetPhoto).pathname.slice(prefix.length);
  const assetUrl = host.baseUrl + assetPath + '?key=' + key;
  const widgetResponse = await fetch(assetUrl);
  assert.equal(widgetResponse.headers.get('content-type'),'image/jpeg');
  assert.deepEqual(Buffer.from(await widgetResponse.arrayBuffer()),portrait);
  portraitAvailable = false;
  const missing = await fetch(assetUrl);
  assert.equal(missing.status,404);
  assert.equal(missing.headers.get('cache-control'),'no-store');
  portraitAvailable = true;
  await bar.waitForFunction(()=>[...document.querySelectorAll('img.balance-gift')].filter(i=>i.naturalWidth>0).length===2);
  assert.equal(await bar.locator('.balance-lions').isVisible(),true);
  assert.equal(await bar.locator('.lion-rig').count(),2);
  assert.equal(await votes.locator('.lion-rig').count(),0);
  assert.equal(await votes.locator('.vote-heart').count(),2);
  assert.equal(await profiles.locator('.post-username').first().textContent(),'test_left');
  await api('start',{durationSeconds:120});
  await api('test-event',{eventId:'relay-gift',giftId:'5655',giftType:1,repeatEnd:true,repeatCount:3,coins:3});
  await api('test-event',{type:'chat',eventId:'relay-chat',username:'vote_only',content:'2'});
  await bar.waitForFunction(()=>document.querySelector('.balance-left')?.textContent==='3');
  await votes.waitForFunction(()=>document.querySelector('[data-count="right"]')?.textContent==='1');
  assert.equal(await profiles.locator('.balance-lions:visible,.vote-heart:visible').count(),0);
  const adminPost = async (route, body) => {
    const response = await fetch(host.baseUrl+'/api/'+route+'?key='+key,
      {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    assert.equal(response.status, 200);
  };
  const queue = await context.newPage({ viewport: { width: 720, height: 400 } });
  queue.on('pageerror', e => errors.push(e.message));
  let transientPortraitFailures = 0;
  await queue.route('**/widget/gift-assets/postvs-*.png', route => {
    if (!transientPortraitFailures++) return route.fulfill({status:503,body:'Try again'});
    return route.continue();
  });
  await queue.goto(origin+'/widget/view/post-vs?view=queue');
  await queue.locator('#join-queue-stage').waitFor();
  const queueState = () => fetch(origin+'/widget/state?type=post-vs&view=queue').then(r => r.json());
  const join = (id, username, comment) => receive('chat', { eventId: id, username, comment }, { source:'live', channel:'test_host' });
  for (const [i, word] of ['katıl','katil','KATİL','KATIL','Katil','Katıl'].entries()) join('queue-'+i, 'queued_'+i, word);
  join('queue-duplicate', 'queued_0', 'KATIL');
  const joined = await queueState();
  assert.equal(joined.entries.length, 6);
  assert.doesNotMatch(JSON.stringify(joined), /queued_|giftId|giftConfig|5655|5269/);
  await queue.waitForFunction(() => [...document.querySelectorAll('#join-queue-stage img')].filter(i=>i.naturalWidth>0).length === 6);
  assert.ok(transientPortraitFailures >= 7, 'the failed portrait retries without a queue edit');
  await adminPost('queue/settings', { enabled:false });
  await queue.locator('#join-queue-stage').waitFor({state:'hidden'});
  join('queue-closed', 'closed_entrant', 'Katıl');
  assert.equal((await queueState()).entries.length, 6);
  await adminPost('queue/settings', { enabled:true });
  await queue.locator('#join-queue-stage').waitFor({state:'visible'});
  await adminPost('live/player', {side:'right',username:'queued_0'});
  assert.equal((await queueState()).entries.length, 5);
  await adminPost('queue/remove', {username:'queued_1'});
  assert.equal((await queueState()).entries.length, 4);
  await Promise.all([queue, editor, bar, votes, profiles].map(page => page.close()));

  await adminPost('play-mode', {mode:'tournament'});
  await adminPost('tournament/settings', {capacity:4, autoStart:false, championsEnabled:true});
  const tournament = await context.newPage({viewport:{width:440,height:780}});
  tournament.on('pageerror',e=>errors.push(e.message));
  await tournament.goto(origin+'/widget/view/post-vs?view=tournament');
  await tournament.locator('.lobby-slot').last().waitFor();
  await tournament.getByRole('heading', { name: 'TURNUVA', exact: true }).waitFor();
  for (let i=0;i<4;i++) await adminPost('tournament/entrant', {username:'anonymous_fixture_'+i});
  await adminPost('tournament/start', {});
  await tournament.locator('#fight-countdown').waitFor();
  assert.equal(await tournament.locator('#tournament-lobby').isVisible(), false);
  assert.equal(await tournament.locator('.arena-queue-pair').count(), 1);
  await tournament.locator('.fighter-photo > img:visible').last().waitFor();
  assert.equal(await tournament.locator('.fighter-choice img').count(), 0);
  const frame = await tournament.locator('#tournament-fight').evaluate(node => {
    const style = getComputedStyle(node);
    return { fill: style.backgroundColor, border: style.borderTopWidth, radius: parseFloat(style.borderTopLeftRadius),
      shadow: style.boxShadow, opacity: style.opacity, page: getComputedStyle(document.body).backgroundColor };
  });
  assert.equal(frame.fill, 'rgba(16, 25, 50, 0.85)');
  assert.equal(frame.border, '1px');
  assert.ok(frame.radius > 0);
  assert.notEqual(frame.shadow, 'none');
  assert.equal(frame.opacity, '1');
  assert.equal(frame.page, 'rgba(0, 0, 0, 0)');
  const publicMatch = await (await fetch(origin+'/widget/state?type=post-vs&view=tournament')).text();
  assert.doesNotMatch(publicMatch, /anonymous_fixture_|test_host/);
  await adminPost('tournament/settings', { volume: 0 });
  const publicAudio = await (await fetch(origin+'/widget/state?type=post-vs&view=tournament')).json();
  assert.equal(publicAudio.volume, 0);
  assert.match(await tournament.locator('#tournament-alive').textContent(), /4 KİŞİ • 3 MAÇ/);
  assert.ok(await tournament.evaluate(async () => (await document.fonts.load('14px ArenaPixel'))[0]?.status === 'loaded'));
  const leaders = await context.newPage({ viewport: { width: 420, height: 510 } });
  leaders.on('pageerror', e => errors.push(e.message));
  await leaders.goto(origin+'/widget/view/post-vs?view=tournament-leaders');
  await leaders.getByRole('heading', { name: 'Şampiyonlar' }).waitFor();
  const matchRoom = { source: 'live', channel: 'test_host', roomId: '42' };
  const giftWidget = await context.newPage({ viewport: { width: 800, height: 220 } });
  giftWidget.on('pageerror', e => errors.push(e.message));
  await giftWidget.goto(origin+'/widget/view/post-vs?view=tournament-gifts');
  const getView = view => fetch(origin+'/widget/state?type=post-vs&view='+view).then(r => r.json());
  clock += 3000;
  await tournament.locator('#fight-countdown').waitFor({ state: 'hidden' });
  for (const label of ['1 YAZ', '2 YAZ', 'P1', 'P2']) {
    await giftWidget.getByText(label, { exact: true }).waitFor();
    assert.equal(await tournament.getByText(label, { exact: true }).count(), 0);
  }
  assert.deepEqual((await getView('tournament-gifts')).match.hp, { left: 100, right: 100 });
  const beforeGift = await getView('tournament');
  receive('gift', { eventId: 'rain', giftId: '5269', repeatCount: 50, user: {
    uniqueId: 'unlisted_gift_sender', nickname: 'Gift Sender Private', avatarUrl: 'https://example.org/private-avatar.png',
  } }, matchRoom);
  const afterGift = await getView('tournament');
  assert.deepEqual(afterGift.currentMatch.left, beforeGift.currentMatch.left);
  assert.deepEqual(afterGift.currentMatch.right, beforeGift.currentMatch.right);
  assert.equal(afterGift.currentMatch.impact, null);
  assert.equal(afterGift.currentMatch.hp, undefined);
  assert.deepEqual(afterGift.giftImpact, { id: 1, damage: 50, blocked: false });
  assert.doesNotMatch(JSON.stringify(afterGift), /giftBar|giftConfig|giftsEnabled|giftId/);
  const giftState = await getView('tournament-gifts');
  assert.deepEqual(giftState.match.hp, { left: 50, right: 100 });
  assert.deepEqual(giftState.match.points, { left: 0, right: 0 });
  assert.equal(giftState.giftBar.right, 50);
  assert.equal(giftState.giftBar.activity.giftImage, prefix+'/widget/gift-assets/5269.png');
  assert.doesNotMatch(JSON.stringify(giftState), /unlisted_gift_sender|Gift Sender Private|private-avatar|avatarUrl|currentMatch|username|owner|fighter/);
  assert.equal(await giftWidget.locator('.fighter-photo').count(), 0);
  for (const side of ['left', 'right']) {
    await giftWidget.waitForFunction(side => document.querySelector('#fighter-' + side + '-gift')?.naturalWidth > 0,
      side, { timeout: 2500 });
  }
  assert.doesNotMatch(await giftWidget.locator('#tournament-gifts-stage').innerText(), /TikTok|Gül/i);
  await giftWidget.getByText('50', { exact: true }).first().waitFor();
  receive('chat', { eventId: 'deciding-vote', username: 'test_viewer', comment: '1' }, matchRoom);
  const afterVote = await getView('tournament-gifts');
  assert.deepEqual(afterVote.match.hp, { left: 50, right: 99 });
  assert.deepEqual(afterVote.match.points, { left: 1, right: 0 });
  assert.deepEqual(afterVote.giftBar, giftState.giftBar);
  clock += 15_000;
  receive('chat', { eventId: 'end-first', username: 'test_viewer', comment: 'tick' }, matchRoom);
  const leadersState = async () => (await fetch(origin+'/widget/state?type=post-vs&view=tournament-leaders')).text();
  assert.deepEqual(JSON.parse(await leadersState()), { enabled: true, winners: [] });
  for (const match of ['second', 'final']) {
    clock += 6000;
    receive('chat', { eventId: 'point-' + match, username: 'test_viewer', comment: '1' }, matchRoom);
    // The first message advances the previous result to the next countdown.
    clock += 3000;
    receive('chat', { eventId: 'vote-' + match, username: 'test_viewer', comment: '1' }, matchRoom);
    clock += 15_000;
    receive('chat', { eventId: 'end-' + match, username: 'test_viewer', comment: 'tick' }, matchRoom);
  }
  await leaders.getByText('1×', { exact: true }).waitFor();
  const publicLeaders = await leadersState();
  assert.doesNotMatch(publicLeaders, /anonymous_fixture_|test_host/);
  assert.deepEqual(JSON.parse(publicLeaders).winners.map(row => row.wins), [1]);
  const noKey=await fetch(host.baseUrl+'/widget/view/post-vs');
  assert.equal(noKey.status,403);
  assert.ok(requests.every(url=>!url.includes('key=')&&!url.includes('/api/')));
  assert.deepEqual(errors,[]);
});
