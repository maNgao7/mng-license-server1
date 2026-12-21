import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createLauncherServer} from '../src/server.mjs';

const {chromium} = createRequire(import.meta.url)(
  'C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

async function fixture(t, options = {}) {
  let subscriptions = 0;
  const server = await createLauncherServer({channel:'tikmng_preview', autoSelectOwner:false,
    allowSyntheticTest:true, subscribeSharedEvents:() => { subscriptions++; return () => {}; }, ...options});
  t.after(() => server.close());
  const browser = await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true});
  t.after(() => browser.close());
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [], packets = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname === '/api/live/test-event')
      packets.push(request.postDataJSON());
  });
  const open = async (reload = false) => {
    if (reload) await page.reload(); else await page.goto(server.controlUrl);
    await page.locator('#chat-test-panel').waitFor({state:'visible'});
    await page.waitForFunction(config => document.querySelector('#left-keyword').value === config.leftKeyword
      && document.querySelector('#votes-enabled').checked === config.enabled, server.getBroadcastState().voting.config);
  };
  const action = async (selector, route) => {
    const response = page.waitForResponse(response => response.request().method() === 'POST'
      && new URL(response.url()).pathname === '/api/live/' + route);
    await page.locator(selector).click();
    const result = await response;
    assert.equal(result.status(), 200);
    return result.json();
  };
  const vote = async side => {
    const before = server.getBroadcastState().voting.totalVoters;
    const data = await action(`[data-test-vote="${side}"]`, 'test-event');
    assert.equal(data.snapshot.voting.totalVoters, before + 1, 'each click represents a new test viewer, including after reload');
    await page.waitForFunction(() => document.querySelector('#test-result').textContent.startsWith('Yerel sohbet oyu eklendi.'));
    return data.snapshot;
  };
  t.after(() => { assert.deepEqual(errors, []); assert.equal(subscriptions, 1); });
  await open();
  return {server, page, packets, open, action, vote};
}

test('normal vote buttons explain idle/paused states and count both sides only after explicit start/resume', {timeout:30000}, async t => {
  const {server, page, packets, open, action, vote} = await fixture(t);
  for (const side of ['left','right']) {
    await page.locator(`[data-test-vote="${side}"]`).click();
    assert.match(await page.locator('#test-result').textContent(), /Turu başlat/);
  }
  assert.match(await page.locator('#chat-test-hint').textContent(), /Turu başlat/);
  assert.equal(server.getBroadcastState().phase, 'idle');
  assert.equal(packets.length, 0, 'blocked clicks do not submit or auto-start a round');

  await action('#start-round', 'start');
  await vote('left');
  assert.deepEqual((await vote('right')).voting.points, {left:1,right:1});
  await action('#pause-round', 'pause');
  const frozen = server.getBroadcastState().remainingMs;
  for (const reload of [false,true]) {
    if (reload) await open(true);
    for (const side of ['left','right']) {
      await page.locator(`[data-test-vote="${side}"]`).click();
      assert.match(await page.locator('#test-result').textContent(), /Devam et/);
    }
    assert.match(await page.locator('#chat-test-hint').textContent(), /Devam et/);
    assert.equal(server.getBroadcastState().phase, 'paused');
    assert.equal(server.getBroadcastState().remainingMs, frozen);
    assert.deepEqual(server.getBroadcastState().voting.points, {left:1,right:1});
    assert.equal(packets.length, 2);
  }
  await action('#pause-round', 'pause');
  await vote('left');
  assert.deepEqual((await vote('right')).voting.points, {left:2,right:2});
});

test('normal 1/2 buttons keep increasing points on the first clicks after reload', {timeout:15000}, async t => {
  const {server, page, open, action, vote} = await fixture(t);
  const votes = await page.context().newPage();
  await votes.goto(server.widgetUrl + '?view=votes');
  await action('#start-round', 'start');
  await vote('left');
  assert.deepEqual((await vote('right')).voting.points, {left:1,right:1});
  await open(true);
  await vote('left');
  assert.deepEqual((await vote('right')).voting.points, {left:2,right:2});
  await votes.waitForFunction(() => ['left','right'].every(side =>
    document.querySelector(`[data-count="${side}"]`)?.textContent === '2'));
});

test('reloaded vote buttons use new viewers and saved keywords/points without changing gifts, profiles or replay rules', {timeout:30000}, async t => {
  const writes = [];
  const config = {enabled:false,leftKeyword:'evet',rightKeyword:'hayır',pointsPerVote:7};
  const {server, page, packets, open, action, vote} = await fixture(t, {
    voteConfig:config, onVoteConfig:value => writes.push(value),
    giftConfig:{rosePointsPerGift:9,tiktokPointsPerGift:11},
  });
  const gifts = server.getBroadcastState().giftConfig;
  const participantsURL = new URL('/api/participants', server.baseUrl);
  participantsURL.search = new URL(server.controlUrl).search;
  const participantsBefore = (await (await fetch(participantsURL)).json()).participants;
  await page.waitForFunction(() => document.querySelector('#votes-enabled').checked === false);
  await page.locator('#left-keyword').fill('taslak');
  await page.locator('#vote-points').fill('123');
  await action('#start-round', 'start');
  for (const reload of [false,true]) {
    if (reload) await open(true);
    await page.locator('[data-test-vote="left"]').click();
    assert.match(await page.locator('#test-result').textContent(), /oylaması kapalı/);
    assert.equal(server.getBroadcastState().voting.config.enabled, false);
    assert.equal(packets.length, 0);
    assert.deepEqual(writes, []);
  }
  await action('#votes-enabled', 'voting');
  assert.deepEqual(writes, [{...config,enabled:true}]);
  for (let reload = 0; reload < 3; reload++) {
    if (reload) await open(true);
    assert.equal(await page.locator('[data-test-vote="left"]').textContent(), 'evet · Sol bara oy');
    assert.equal(await page.locator('[data-test-vote="right"]').textContent(), 'hayır · Sağ bara oy');
    await vote('left');
    const state = await vote('right');
    assert.deepEqual(state.voting.points, {left:7*(reload+1),right:7*(reload+1)});
    assert.equal(state.voting.totalVoters, 2*(reload+1));
    assert.equal(state.owner, null);
    assert.equal(state.opponent, null);
    assert.deepEqual(state.scores, {left:0,right:0});
    assert.deepEqual(state.giftConfig, gifts);
    assert.deepEqual(state.voting.config, {...config,enabled:true});
  }
  assert.equal(new Set(packets.map(packet => packet.username)).size, 6);
  assert.equal(new Set(packets.map(packet => packet.eventId)).size, 6);
  assert.ok(packets.every(packet => packet.username.length <= 64 && !/\s/.test(packet.username)));

  // Keep the engine's one-vote-per-viewer and duplicate-event protection intact.
  const endpoint = new URL('/api/live/test-event', server.baseUrl);
  endpoint.search = new URL(server.controlUrl).search;
  for (const packet of [packets[0], {...packets[0],eventId:'same-viewer-new-event',comment:'hayır'}]) {
    const response = await fetch(endpoint, {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(packet)});
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).snapshot.voting.points, {left:21,right:21});
  }
  await page.locator('#test-coins').fill('1');
  const afterGift = await action('.gift-test[data-side="right"]', 'test-event');
  assert.deepEqual(afterGift.snapshot.scores, {left:0,right:11});
  assert.deepEqual(afterGift.snapshot.voting.points, {left:21,right:21});
  assert.deepEqual(afterGift.snapshot.giftConfig, gifts);
  assert.deepEqual((await (await fetch(participantsURL)).json()).participants, participantsBefore);
  assert.equal(writes.length, 1, 'test clicks never save or replace voting settings');
});
