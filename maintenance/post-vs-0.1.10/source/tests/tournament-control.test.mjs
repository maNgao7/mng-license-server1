import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import { createLauncherServer } from '../src/server.mjs';
import { tournamentKoStyle } from '../web/tournament-ko-style.mjs';

const catalog = [{ id: '5655', name: 'Gül', coins: 1 }, { id: '5269', name: 'TikTok', coins: 1 },
  { id: '1001', name: 'Alkış', coins: 99 }];

async function fixture(t, options = {}) {
  let receive, saved, time = 10_000, subscriptions = 0;
  const host = await createLauncherServer({ channel: 'host', autoSelectOwner: false,
    tournamentNow: () => time, getGiftCatalog: () => catalog,
    subscribeSharedEvents: fn => { receive = fn; subscriptions++; return () => {}; },
    onGiftConfig: value => { saved = value; }, ...options });
  t.after(() => host.close());
  const key = new URL(host.controlUrl).searchParams.get('key');
  const post = async (route, body = {}, auth = true) => {
    const response = await fetch(host.baseUrl + '/api/' + route + (auth ? '?key=' + key : ''), {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    return { status: response.status, ...await response.json() };
  };
  return { host, key, post, saved: () => saved, subscriptions: () => subscriptions,
    state: () => host.getBroadcastState().tournament,
    advance: ms => { time += ms; },
    chat: (id, name, comment = 'katıl', extra = {}) => receive('chat', { eventId: id, username: name, comment, ...extra }, { source: 'live', channel: 'host', roomId: '321' }),
    gift: (eventId, giftId, repeatCount) => receive('gift', { eventId, giftId, repeatCount },
      { source: 'live', channel: 'host', roomId: '321' }),
  };
}

test('chat join switch persists, keeps manual seats and votes, suppresses replay after reopening', async t => {
  const f = await fixture(t);
  await f.post('play-mode', {mode:'tournament'});
  assert.equal(f.state().chatJoinOpen,true);
  assert.equal((await f.post('tournament/settings',{chatJoinOpen:'false'})).status,400);
  assert.equal((await f.post('tournament/settings',{chatJoinOpen:false},false)).status,403);
  await f.post('tournament/settings',{chatJoinOpen:false});
  const restored = await fixture(t,{giftConfig:f.saved()});
  assert.equal(restored.state().chatJoinOpen,false);
  const aliases = ['katıl','katil','KATİL','KATIL','Katil','Katıl'];
  const join = prefix => aliases.forEach((word,i)=>f.chat(prefix+i,'viewer_'+i,word));
  join('closed');
  assert.equal(f.state().entrants.length,0);
  for (const username of ['a1','a2']) await f.post('tournament/entrant',{username});
  await f.post('tournament/start');
  f.advance(3100);
  await until(()=>f.state().phase==='fighting');
  f.chat('vote','voter','1');
  assert.equal(f.state().currentMatch.hp.right,99);
  join('closedMatch');
  await f.post('tournament/settings',{chatJoinOpen:true});
  join('closed');
  join('closedMatch');
  assert.equal(f.state().nextEntrants.length,0);
  join('new');
  assert.equal(f.state().nextEntrants.length,6);
});

async function until(predicate) {
  for (let i = 0; i < 100; i++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  assert.fail('Timed out waiting for tournament state');
}

test('HTTP manual start, capacity persistence, shared feed, bounded manual/chat next queue and clean reset', async t => {
  const f = await fixture(t);
  assert.equal(f.state().capacity, 16);
  assert.equal(f.state().autoStart, false);
  assert.equal((await f.post('tournament/settings', { capacity: 4 }, false)).status, 403);
  await f.post('play-mode', { mode: 'tournament' });
  assert.equal((await f.post('tournament/settings', { capacity: 4, autoStart: true })).status, 200);
  assert.equal(f.saved().tournamentSettings.capacity, 4);
  assert.equal(f.saved().tournamentSettings.autoStart, false);
  await f.post('tournament/entrant', { username: 'manual' });
  for (let i = 0; i < 3; i++) f.chat('join-' + i, 'player_' + i);
  f.advance(100_000);
  assert.equal(f.state().phase, 'lobby');
  assert.equal((await f.post('tournament/start')).status, 200);
  assert.equal(f.state().matchesLeft, 3);
  assert.equal((await f.post('tournament/settings', { capacity: 8 })).status, 409);
  assert.equal((await f.post('tournament/entrant', { username: 'next_manual' })).queued, true);
  f.chat('next-alias', 'next_chat', 'katıl', { msgId: 'original-next' });
  f.chat('new-wrapper', 'replayed_identity', 'katıl', { msgId: 'original-next' });
  f.chat('alien', 'alien', 'katıl', { roomId: '777' });
  for (let i = 0; i < 5; i++) f.chat('queue-' + i, 'queued_' + i);
  assert.deepEqual(f.state().nextEntrants.map(p => p.username), ['next_manual', 'next_chat', 'queued_0', 'queued_1']);
  assert.equal((await f.post('tournament/entrant', { username: 'overflow' })).status, 409);
  assert.equal((await f.post('tournament/remove', { username: 'next_chat', queue: 'next' }, false)).status, 403);
  assert.equal((await f.post('tournament/remove', { username: 'manual', queue: 'current' })).status, 409);
  assert.equal((await f.post('tournament/remove', { username: 'next_chat', queue: 'next' })).count, 3);
  assert.equal((await f.post('tournament/entrant', { username: 'replacement' })).queued, true);
  assert.equal(f.subscriptions(), 1);
  // Complete the real HTTP-driven bracket on the injected tournament clock.
  for (let i = 0; i < 3; i++) {
    f.advance(3000); await until(() => f.state().phase === 'fighting');
    f.chat('result-' + i, 'scorer', '1');
    f.advance(45_000); await until(() => f.state().phase === 'ko');
    f.advance(2999);
    assert.equal(f.state().phase, 'ko');
    f.advance(1); await until(() => f.state().phase === (i === 2 ? 'lobby' : 'countdown'));
  }
  assert.equal(f.state().winners.reduce((sum, entry) => sum + entry.wins, 0), 3);
  assert.equal(f.state().phase, 'lobby');
  assert.equal(f.state().entrants.length, 4);
  assert.equal(f.state().currentMatch, null);
  assert.equal(f.state().nextEntrants.length, 0);
  assert.ok(!f.state().entrants.some(entry => entry.profile.username === 'next_chat'));
  assert.equal((await f.post('tournament/remove', { username: 'replacement', queue: 'next' })).status, 409);
  assert.ok(f.state().entrants.some(entry => entry.profile.username === 'replacement'));
  await f.post('tournament/reset');
  f.chat('next-alias', 'next_chat');
  assert.equal(f.state().entrants.length, 0, 'replayed queued join cannot repopulate a reset lobby');
  const restored = await fixture(t, { giftConfig: f.saved() });
  assert.equal(restored.state().capacity, 4);
  assert.equal(restored.state().autoStart, false);
});

test('tournament gift choices persist separately from regular duel and disk failures leave settings intact', async t => {
  const f = await fixture(t);
  const regular = f.host.getBroadcastState().giftConfig;
  assert.equal((await f.post('tournament/gift-settings', { roseGiftIds: ['1001'], tiktokGiftIds: ['5269'] })).status, 200);
  assert.deepEqual(f.state().giftConfig.roseGiftIds, ['1001']);
  assert.deepEqual(f.host.getBroadcastState().giftConfig, regular);
  assert.equal((await f.post('tournament/gift-settings', { roseGiftIds: ['1001'], tiktokGiftIds: ['1001'] })).status, 400);
  await f.post('tournament/gifts', { enabled: false });
  const restored = await fixture(t, { giftConfig: f.saved() });
  assert.deepEqual(restored.state().giftConfig.roseGiftIds, ['1001']);
  assert.equal(restored.state().giftsEnabled, false);
  const broken = await fixture(t, { onGiftConfig() { throw new Error('disk unavailable'); } });
  assert.equal((await broken.post('tournament/settings', { capacity: 4, autoStart: false })).status, 500);
  assert.equal(broken.state().capacity, 16);
  assert.equal(broken.state().autoStart, false);
});

test('single-round mode skips advancement, restores the queue and keeps leaderboard wins', async t => {
  const f = await fixture(t);
  await f.post('play-mode', { mode: 'tournament' });
  assert.equal((await f.post('tournament/settings', { capacity: 4, autoStart: false, advanceWinners: false })).status, 200);
  assert.equal(f.saved().tournamentSettings.advanceWinners, false);
  for (let i = 0; i < 4; i++) f.chat('first-' + i, 'p' + i);
  assert.equal((await f.post('tournament/start')).status, 200);
  assert.equal(f.state().matchesLeft, 2);
  assert.equal((await f.post('tournament/settings', { advanceWinners: true })).status, 409);
  for (let i = 0; i < 2; i++) {
    f.advance(3000); await until(() => f.state().phase === 'fighting');
    f.chat('point-' + i, 'viewer', '2');
    f.advance(f.state().currentMatch.remainingMs); await until(() => f.state().phase === 'ko');
    assert.equal(f.state().champion, null);
    assert.deepEqual(f.state().advancing, []);
    f.advance(3000); await until(() => f.state().phase === (i ? 'lobby' : 'countdown'));
  }
  const leaders = await fetch(f.host.baseUrl + '/api/state?view=tournament-leaders').then(r => r.json());
  assert.deepEqual(leaders, { enabled: false, winners: [] });
  const standings = await fetch(f.host.baseUrl + '/api/state?view=tournament-winners').then(r => r.json());
  assert.deepEqual(standings.winners.map(row => row.wins), [1, 1]);
  const winner = standings.winners[0].profile.username;
  f.chat('returning', winner);
  f.chat('other', 'another');
  await f.post('tournament/start');
  f.advance(3000); await until(() => f.state().phase === 'fighting');
  const leftSide = f.state().currentMatch.left.username === winner;
  f.chat('third-point', 'viewer', leftSide ? '1' : '2');
  f.advance(f.state().currentMatch.remainingMs); await until(() => f.state().phase === 'ko');
  assert.equal(f.state().winners[0].profile.username, winner);
  assert.equal(f.state().winners[0].wins, 2);
  f.advance(3000); await until(() => f.state().phase === 'lobby');
  assert.equal(f.state().winners[0].wins, 2);
  const restored = await fixture(t, { giftConfig: f.saved() });
  assert.equal(restored.state().advanceWinners, true);
});

test('normal control page and real embedded widget share SSE, manual start, pause/resume and sound lifecycle', async t => {
  const { chromium } = createRequire(import.meta.url)('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  const f = await fixture(t);
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // Exercise the agreed control-only helper contract without editing its owner's file.
  await page.route('**/tournament-sfx.mjs', route => route.fulfill({ contentType: 'text/javascript', body:
    `export function mountTournamentSound({button}) { window.soundMounts=(window.soundMounts||0)+1; window.soundButton=button.id; return {render(s){window.soundSnapshot=s;},destroy(){window.soundDestroys=(window.soundDestroys||0)+1;}}; }` }));
  const streams = [];
  page.on('request', request => { if (request.url().includes('/api/events?view=tournament')) streams.push(request); });
  await page.goto(f.host.baseUrl + '/tournament?key=' + f.key);
  await page.waitForFunction(() => !document.querySelector('#tournament-capacity').disabled);
  assert.equal(new URL(await page.locator('iframe.tournament-preview').getAttribute('src'), f.host.baseUrl)
    .searchParams.get('view'), 'tournament');
  assert.equal(await page.locator('iframe.tournament-winners-preview').getAttribute('src'), './widget?view=tournament-winners&preview=1');
  const toggle = page.locator('#tournament-chat-join');
  const preview = page.locator('iframe.tournament-preview').contentFrame();
  await toggle.click();
  await preview.locator('#tournament-lobby .arena-join-closed').waitFor();
  assert.equal(await preview.locator('#tournament-lobby .arena-join').isVisible(),false);
  await toggle.click();
  await preview.locator('#tournament-lobby .arena-join').waitFor();
  await page.locator('#tournament-capacity').fill('4');
  assert.equal(await page.locator('#tournament-advance-label').textContent(), 'Kazananlar otomatik olarak üst tura çıkar.');
  const champions = page.getByRole('switch', { name: 'Şampiyonlukları say' });
  assert.equal(await champions.isChecked(), false);
  await champions.check();
  await until(() => f.state().championsEnabled === true);
  assert.equal(f.state().advanceWinners, true);
  await page.locator('#tournament-save-settings').click();
  await page.waitForFunction(() => document.querySelector('#tournament-count').textContent === '0 / 4');
  for (let i = 0; i < 2; i++) {
    await page.locator('#tournament-admin-entrants [data-add-slot]').first().click();
    await page.locator('#tournament-username').fill('manual_' + i);
    await page.locator('#tournament-add-form button').click();
    await page.waitForFunction(count => document.querySelector('#tournament-count').textContent === count + ' / 4', i + 1);
  }
  assert.equal(f.state().phase, 'lobby');
  f.chat('remove-chat', 'temporary');
  await preview.locator('.lobby-slot.has-entrant').nth(2).waitFor();
  await page.locator('#tournament-admin-entrants [data-remove=temporary]').click();
  await page.locator('#tournament-admin-entrants [data-departing] .tournament-seat-impact').waitFor();
  await preview.locator('.lobby-slot[data-departing] .tournament-seat-impact').waitFor();
  await until(() => !f.state().entrants.some(entry => entry.profile.username === 'temporary'));
  await preview.locator('.lobby-slot[data-departing]').waitFor({state:'detached'});
  assert.equal(await preview.locator('.lobby-slot.has-entrant').count(), 2);
  assert.match(await page.locator('#tournament-phase-text').textContent(), /sen başlatana kadar bekler/);
  await page.locator('#tournament-duration').fill('20');
  await page.locator('#tournament-start').click();
  await page.waitForFunction(() => !document.querySelector('#tournament-pause').disabled);
  assert.equal(f.state().bracketCount, 2);
  assert.equal(f.state().currentMatch.clockSeconds, 20);
  f.chat('remove-next', 'temporary');
  await preview.locator('#arena-join-notices span').waitFor({timeout:1400});
  await page.locator('#next-tournament-entrants [data-remove=temporary]').click();
  await page.locator('#next-tournament-entrants [data-departing]').waitFor();
  await until(() => f.state().nextEntrants.length === 0);
  assert.equal(f.state().bracketCount, 2);
  await page.locator('#tournament-volume').evaluate(input => {
    input.value = '35';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await until(() => f.state().volume === 35);
  assert.equal(f.saved().tournamentSettings.volume, 35);
  assert.equal(await page.locator('#tournament-volume-value').textContent(), '%35');
  assert.equal((await f.post('tournament/settings', { volume: 101 })).status, 400);
  assert.equal(f.state().currentMatch.clockSeconds, 20);
  const arena = page.locator('iframe.tournament-preview').contentFrame().locator('#tournament-fight');
  await arena.waitFor();
  for (const width of [920, 1280, 1980]) {
    await page.setViewportSize({ width, height: 900 });
    const layout = await arena.evaluate(node => {
      const { top, bottom, height } = node.getBoundingClientRect();
      return { top, bottom, height, viewport: window.innerHeight };
    });
    assert.ok(layout.height > 0 && layout.top >= 0 && layout.bottom <= layout.viewport, JSON.stringify(layout));
  }
  await page.locator('#tournament-pause').click();
  await page.waitForFunction(() => !document.querySelector('#tournament-resume').disabled);
  const paused = f.state();
  f.advance(60_000);
  await f.post('play-mode', { mode: 'duel' });
  f.advance(20_000);
  await f.post('play-mode', { mode: 'tournament' });
  assert.equal(f.state().time, paused.time);
  assert.equal(f.state().currentMatch.countdownRemainingMs, paused.currentMatch.countdownRemainingMs);
  assert.equal(f.state().paused, true, 'switching mode must not resume explicit pause');
  await page.waitForFunction(revision => window.soundSnapshot?.revision >= revision, f.state().revision);
  assert.equal(await page.evaluate(() => window.soundButton), 'tournament-audio');
  assert.equal(await page.evaluate(() => window.soundSnapshot.paused), true);
  const iframe = page.frames().find(frame => frame.url().includes('/widget?view=tournament'));
  const widgetState = await iframe.evaluate(() => fetch('./api/state?view=tournament').then(r => r.json()));
  assert.equal(widgetState.paused, true);
  assert.equal(widgetState.time, f.state().time);
  assert.equal(widgetState.revision, f.state().revision);
  assert.ok(streams.length >= 2, 'both control and embedded widget subscribe to real tournament SSE');
  await page.locator('#tournament-resume').click();
  await page.waitForFunction(() => !document.querySelector('#tournament-pause').disabled);
  f.advance(3000); await until(() => f.state().phase === 'fighting');
  await page.waitForFunction(() => window.soundSnapshot?.phase === 'fighting');
  const bars = page.frameLocator('#tournament-gifts-preview');
  await bars.getByText('1 YAZ', { exact: true }).waitFor();
  f.gift('control-right-gift', '5269', 2);
  await bars.locator('#fighter-left-hp-bar').filter({ hasText: /^98$/ }).waitFor({ timeout: 4000 });
  f.chat('control-left-vote', 'new_voter', '1');
  await preview.locator('#fighter-left .fighter-shimmer[data-role=attacker]').waitFor();
  assert.equal(await bars.locator('#fighter-left-points').textContent(), '0');
  assert.equal(await bars.locator('#fighter-right-points').textContent(), '2');
  assert.deepEqual(f.state().giftBar.hp, { left: 98, right: 100 });
  assert.deepEqual(f.state().currentMatch.hp, { left: 100, right: 99 });
  assert.deepEqual(f.state().currentMatch.points, { left: 1, right: 0 });
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  assert.equal(await page.evaluate(() => window.soundDestroys), 1);
  assert.deepEqual(errors, []);
});

test('local widget upgrades square portraits to HD and plays the shield, KO and cowboy finale', { timeout: 15000 }, async t => {
  const require = createRequire(import.meta.url);
  const { chromium } = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  const sharp = require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
  const hd = await sharp({ create: { width: 768, height: 768, channels: 3, background: '#3a7c64' } }).png().toBuffer();
  const small = await sharp(hd).resize(72).png().toBuffer();
  const highVersion = 'portrait-11111111-1111-4111-8111-111111111111.png';
  const lowVersion = 'portrait-22222222-2222-4222-8222-222222222222.png';
  const ready = new Set(['player_0', 'player_1', 'player_2', 'player_3']);
  let refresh;
  const f = await fixture(t, {
    getCachedProfile(username) {
      if (!username.startsWith('player_')) return null;
      const version = ready.has(username) ? highVersion : lowVersion;
      return { username, avatarUrl: '/api/portrait?username=' + username + '&v=' + version, avatarWidth: ready.has(username) ? 768 : 72 };
    },
    subscribePortraits(fn) { refresh = fn; return () => {}; },
    getPortrait: (_, version) => version === highVersion ? hd : small,
    getGiftImage: id => fs.readFileSync(new URL('../web/gifts/' + id + '.png', import.meta.url)),
  });
  await f.post('play-mode', { mode: 'tournament' });
  await f.post('tournament/settings', { capacity: 4, autoStart: false });
  for (let i = 0; i < 4; i++) f.chat('join-' + i, 'player_' + i);
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  const meters = await browser.newPage({ viewport: { width: 540, height: 160 } });
  await meters.goto(f.host.widgetUrl + '?view=tournament-gifts');
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(f.host.widgetUrl + '?view=tournament');
  await page.locator('.lobby-slot.has-entrant').first().waitFor();
  assert.equal(await page.locator('.lobby-title-group h2').innerText(), 'TURNUVA');
  for (let i = 0; i < 4; i++) ready.delete('player_' + i);
  // The desktop cache preserves existing HD. Exercise the initial low-res path
  // with a new bracket, then send real version-change notifications via SSE.
  await f.post('tournament/reset');
  for (let i = 0; i < 4; i++) f.chat('redo-' + i, 'player_' + i);
  await f.post('tournament/start');
  await page.locator('#fight-countdown').waitFor();
  assert.equal(await page.locator('#countdown-count').textContent(), '3');
  assert.equal(await page.locator('#countdown-title').innerText(), 'SIRADAKİ MAÇ');
  await page.locator('.fighter-photo img[data-hd=false]:visible').nth(1).waitFor();
  for (let i = 0; i < 4; i++) ready.add('player_' + i);
  refresh();
  await page.locator('#fighter-left-avatar[data-hd=true]').waitFor();
  await page.locator('#fighter-right-avatar[data-hd=true]').waitFor();
  assert.doesNotMatch(await page.locator('#tournament-stage').innerText(), /@?player_[0-9]/);
  assert.equal(await meters.locator('.fighter-choice strong').allTextContents().then(labels => labels.join('/')), 'P1/P2');
  assert.deepEqual(await meters.locator('.fighter-stats .fighter-vote-prompt').allTextContents(), ['1 YAZ', '2 YAZ']);
  assert.ok(await meters.locator('.fighter-meter').evaluateAll(meters => meters.every(meter => {
    const center = selector => { const box = meter.querySelector(selector).getBoundingClientRect(); return box.left + box.width / 2; };
    return Math.abs(center('.fighter-vote-prompt') - center('.fighter-hp')) < 1;
  })));
  assert.equal(await page.locator('#arena-queue-faces .arena-queue-pair').count(), 1);
  const photos = await page.locator('.fighter-photo').evaluateAll(nodes => nodes.map(node => ({
    width: node.offsetWidth, height: node.offsetHeight, source: node.querySelector('img').naturalWidth,
  })));
  assert.ok(photos.every(photo => photo.width === photo.height && photo.source === 768));
  assert.equal(await page.locator('#fighter-left-gift').count(), 0);
  assert.match(await page.locator('#tournament-alive').textContent(), /4 KİŞİ • 3 MAÇ/);
  f.advance(3000);
  await page.waitForFunction(() => document.querySelector('#arena-announcement').textContent === 'DÖVÜŞ!');
  f.chat('vote-0', 'viewer_0', '2', { avatarUrl: '/brand-logo.png' });
  const bubble = page.locator('#fighter-right .fighter-photo .arena-voter-bubble.t-right').first();
  await bubble.locator('img[src="/brand-logo.png"]').waitFor({ timeout: 4000 });
  assert.equal(await bubble.locator('b').textContent(), '2');
  await page.locator('#fighter-left .fighter-shimmer[data-role=target]').waitFor();
  assert.equal(await meters.locator('#fighter-left-hp-bar').textContent(), '100');
  assert.deepEqual(f.state().currentMatch.hp, { left: 99, right: 100 });
  assert.equal(await page.locator('#fighter-left .fighter-impact').getAttribute('data-kind'), 'vote-hit');
  for (let i = 1; i < 5; i++) f.chat('vote-' + i, 'viewer_' + i, '2');
  await page.locator('#fighter-right-combo').waitFor();
  assert.equal(await page.locator('#fighter-right-combo').textContent(), '×5');
  assert.match(await page.locator('#fighter-right-combo').getAttribute('aria-label'), /5 hasar/);
  assert.equal(await meters.locator('#fighter-left-hp-bar').textContent(), '100');
  assert.equal(f.state().currentMatch.hp.left, 91);
  for (let i = 5; i < 23; i++) f.chat('vote-' + i, 'viewer_' + i, '2');
  await page.locator('#fighter-left[data-shield] .shield-badge').waitFor();
  assert.equal(await meters.locator('#fighter-left-hp-bar').textContent(), '100');
  assert.equal(f.state().currentMatch.hp.left, 1);
  assert.equal(await page.locator('#fighter-left .shield-badge').textContent(), '8');
  f.chat('shield-vote', 'new_viewer', '1');
  await page.locator('#fighter-left .fighter-shimmer[data-role=attacker]').waitFor();
  assert.equal(f.state().currentMatch.hp.right, 99);
  assert.deepEqual(f.state().giftBar.hp, { left: 100, right: 100 });
  assert.equal(await meters.locator('#fighter-left-hp-bar').textContent(), '100');
  assert.equal(await meters.locator('#fighter-right-hp-bar').textContent(), '100');
  f.advance(45_000);
  await page.locator('#ko-screen').waitFor();
  assert.equal(await page.locator('#ko-winner').textContent(), 'Fotoğraf 2 kazandı!');
  await page.locator('.fighter[data-result="winner"] .trophy-crown').waitFor();
  const winners = await browser.newPage();
  await winners.goto(f.host.widgetUrl + '?view=tournament-winners');
  await winners.getByText('ÜST TUR', { exact: true }).waitFor({ timeout: 4000 });
  assert.doesNotMatch(await winners.locator('.winners-panel').innerText(), /@?player_[0-9]/);
  await meters.locator('#fight-clock').filter({ hasText: /^KO$/ }).waitFor();
  const koCounts = { claw: 8, mouth: 0, shatter: 3, eggs: 0, giftbox: 0, snowdrop: 0, candy: 0, duel: 0 };
  const verifyKo = async () => {
    const style = tournamentKoStyle(f.state());
    await page.locator(`#tournament-fight[data-ko-style="${style}"]`).waitFor();
    assert.equal(await page.locator('.ko-shard').count(), koCounts[style]);
    assert.equal(await page.locator('.ko-egg-spot').count(), style === 'eggs' ? 11 : 0);
    return style;
  };
  let previousStyle = await verifyKo();
  for (let index = 0; index < 2; index++) {
    f.advance(15_000);
    await page.locator('#fight-countdown').waitFor();
    assert.equal(await page.locator('#countdown-title').innerText(), index === 1 ? 'FİNAL KAPIŞMASI' : 'SIRADAKİ MAÇ');
    assert.equal(await page.locator('.ko-shard').count(), 0);
    assert.equal(await page.locator('.ko-egg-spot').count(), 0);
    f.advance(3000);
    await until(() => f.state().phase === 'fighting');
    f.chat('decider-' + index, 'viewer_0', '1');
    f.advance(45_000);
    await until(() => f.state().phase === 'ko');
    const style = await verifyKo();
    assert.notEqual(style, previousStyle);
    previousStyle = style;
  }
  assert.equal(f.state().lastKO.final, true);
  assert.equal(previousStyle, 'duel');
  await page.locator('.western-head img[data-hd="true"]').nth(1).waitFor();
  await page.locator('#western-champion-avatar[data-hd="true"]').waitFor();
  assert.equal(await page.locator('.western-champion-label strong').textContent(), 'ŞAMPİYON');
  const actualVictor = f.state().currentMatch.winner;
  assert.equal(await page.locator('#western-champion-avatar').getAttribute('src'), actualVictor.avatarUrl);
  f.advance(3000);
  await page.locator('#tournament-lobby').waitFor();
  assert.equal(await page.locator('#western-finale').isVisible(), false);
  assert.equal(f.state().phase, 'lobby');
  assert.doesNotMatch(await page.locator('#tournament-stage').innerText(), /@?player_[0-9]/);
  const rehearsal = await browser.newPage();
  await rehearsal.goto(f.host.widgetUrl + '?view=tournament&preview=1');
  await rehearsal.getByRole('button', { name: 'Ağır darbeler' }).click();
  await rehearsal.locator('#tournament-fight[data-ko-style="shatter"]').waitFor();
  const swing = await rehearsal.locator('.fighter[data-result=winner] .fighter-photo').evaluate(node => {
    const motion = node.getAnimations().find(effect => effect.animationName === 'post-vs-ko-three-swings');
    const offsets = motion?.effect.getKeyframes().map(frame => frame.offset) || [];
    motion.pause();
    const samples = [160, 340, 540].map(time => {
      motion.currentTime = time;
      return new DOMMatrix(getComputedStyle(node).transform).m41;
    });
    motion.play();
    return { offsets, samples };
  });
  assert.ok(swing.offsets.includes(.675) && swing.samples.every(distance => distance > 35), JSON.stringify(swing));
  assert.equal(await rehearsal.locator('.ko-vfx > i').first().evaluate(node => getComputedStyle(node, '::after').clipPath), 'none');
  await rehearsal.getByRole('button', { name: 'Yumurta yağmuru' }).click();
  await rehearsal.locator('#tournament-fight[data-ko-style="eggs"]').waitFor();
  assert.equal(await rehearsal.locator('.ko-egg-spot').count(), 11);
  for (const [label, style, expectedAnimation] of [['Buz darbesi', 'snowdrop', 'post-vs-ice-freeze-fast'], ['Şeker kamışı', 'candy', 'post-vs-candy-capture-fast'], ['Hediye kutusu', 'giftbox', 'post-vs-box-capture-fast']]) {
    await rehearsal.getByRole('button', { name: label }).click();
    await rehearsal.locator(`#tournament-fight[data-ko-style="${style}"]`).waitFor();
    assert.equal(await rehearsal.locator('.fighter[data-result="loser"] .fighter-photo').evaluate(node =>
      getComputedStyle(node).animationName), expectedAnimation);
  }
  await rehearsal.getByRole('button', { name: 'Katılım sesi' }).click();
  await rehearsal.waitForFunction(() => document.querySelector('#tournament-lobby-status').textContent === '2 / 16');
  assert.deepEqual(errors, []);
});

test('chat attacks animate only profiles while gifts update independent coin and HP bars', { timeout: 20_000 }, async t => {
  const { chromium } = createRequire(import.meta.url)('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  const f = await fixture(t);
  await f.post('play-mode', { mode: 'tournament' });
  f.chat('join-left', 'player_a');
  f.chat('join-right', 'player_b');
  await f.post('tournament/start');
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const meters = await browser.newPage({ viewport: { width: 390, height: 160 } });
  await meters.goto(f.host.widgetUrl + '?view=tournament-gifts');
  const waitText = (id, value) => meters.waitForFunction(([id, value]) =>
    document.getElementById(id).textContent === value, [id, String(value)]);
  const glint = side => page.locator(`#fighter-${side} .fighter-shimmer`);
  await page.goto(f.host.widgetUrl + '?view=tournament');
  const banner = page.getByText('FİNAL KAPIŞMASI', { exact: true });
  await banner.waitFor();
  assert.ok(await banner.evaluate(node => {
    const rect = node.getBoundingClientRect();
    const area = node.parentElement.getBoundingClientRect();
    return rect.left >= area.left && rect.right <= area.right && rect.bottom < area.bottom &&
      getComputedStyle(node).clipPath.startsWith('polygon');
  }));
  f.advance(3000);
  await page.locator('#tournament-fight[data-phase=fighting]').waitFor();
  assert.equal(await banner.isVisible(), false);

  f.chat('right-vote', 'right_voter', '2');
  await page.locator('#fighter-left .fighter-shimmer[data-role=target]').waitFor();
  await waitText('fighter-left-hp-bar', 100);
  assert.deepEqual(f.state().currentMatch.hp, { left: 99, right: 100 });
  assert.equal(await glint('right').getAttribute('data-role'), 'attacker');
  assert.equal(await glint('left').getAttribute('data-role'), 'target');
  const firstSpot = await glint('right').evaluate(node => [node.style.left, node.style.top]);
  await page.locator('.fighter-shimmer').evaluateAll(nodes => nodes.forEach(node => {
    node.getAnimations().forEach(effect => effect.finish());
  }));

  f.chat('left-vote', 'left_voter', '1');
  await page.locator('#fighter-left .fighter-shimmer[data-role=attacker]').waitFor();
  await waitText('fighter-right-hp-bar', 100);
  assert.equal(await meters.locator('#fighter-left-hp-bar').textContent(), '100');
  assert.equal(await glint('right').getAttribute('data-role'), 'target');
  assert.equal(await glint('left').getAttribute('data-role'), 'attacker');
  assert.notDeepEqual(await glint('right').evaluate(node => [node.style.left, node.style.top]), firstSpot);

  const beforeGift = f.state().currentMatch;
  f.gift('right-bar', '5269', 5);
  assert.equal(f.state().giftBar.right, 5);
  await waitText('fighter-left-hp-bar', 95);
  assert.deepEqual(f.state().giftBar.hp, { left: 95, right: 100 });
  await waitText('fighter-right-points', 5);
  assert.deepEqual(f.state().currentMatch, beforeGift);
  assert.deepEqual(f.state().currentMatch.hp, { left: 99, right: 99 });
  assert.deepEqual(f.state().currentMatch.points, { left: 1, right: 1 });
  assert.equal(await page.locator('.fighter-heal, .arena-gift-rain').count(), 0);

  const preview = await browser.newPage({ reducedMotion: 'reduce' });
  await preview.goto(f.host.widgetUrl + '?view=tournament&preview=1');
  await preview.getByText('1 YAZ', { exact: true }).waitFor();
  await preview.getByRole('button', { name: 'P2 hediyesi (+3)' }).click();
  await preview.locator('#fighter-left-hp-bar').filter({ hasText: /^97$/ }).waitFor({ timeout: 3500 });
  await preview.getByRole('button', { name: 'Oy 1', exact: true }).click();
  assert.equal(await preview.locator('.fighter-shimmer[data-role]').count(), 0);
  await preview.getByRole('button', { name: 'Final kapışması' }).click();
  await preview.getByText('FİNAL KAPIŞMASI', { exact: true }).waitFor();
  await preview.getByRole('button', { name: 'Yeni eşleşme' }).click();
  await preview.getByText('SIRADAKİ MAÇ', { exact: true }).waitFor();
});

test('Turnuva widget URLs are ready before metadata and stay local in desktop mode', { timeout: 20_000 }, async t => {
  const { chromium } = createRequire(import.meta.url)('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  const f = await fixture(t, {
    standaloneDesktop: true,
    desktopMode: 'tournament',
    getBroadcastURL: () => ({ url: 'https://widgets.example/turnuva' }),
  });
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  let releaseMeta;
  let notifyMeta;
  const metaStarted = new Promise(resolve => { notifyMeta = resolve; });
  const metaGate = new Promise(resolve => { releaseMeta = resolve; });
  await page.route('**/api/meta**', async route => {
    if (new URL(route.request().url()).pathname === '/api/meta') {
      notifyMeta();
      await metaGate;
    }
    await route.continue();
  });
  try {
    await page.goto(f.host.controlUrl, { waitUntil: 'domcontentloaded' });
    await metaStarted;
    const views = ['tournament', 'tournament-gifts', 'tournament-winners', 'tournament-leaders', 'tournament-alltime'];
    for (const view of views) {
      const address = page.locator('#' + view + '-widget-url');
      await address.waitFor();
      const url = new URL(await address.textContent());
      assert.equal(url.origin, f.host.baseUrl);
      assert.equal(url.pathname, '/widget');
      assert.equal(url.searchParams.get('view'), view);
      assert.equal(await page.locator('#copy-' + view + '-url').isDisabled(), false);
    }
  } finally {
    releaseMeta();
  }
  await page.waitForFunction(() => {
    const address = document.getElementById('tournament-widget-url')?.textContent || '';
    return address.startsWith(location.origin + '/widget?view=tournament');
  });
  const statuses = await page.evaluate(async views => Promise.all(views.map(async view => {
    const response = await fetch('./widget?view=' + encodeURIComponent(view));
    return response.status;
  })), ['tournament', 'tournament-gifts', 'tournament-winners', 'tournament-leaders', 'tournament-alltime']);
  assert.deepEqual(statuses, [200, 200, 200, 200, 200]);
});

test('Animasyonları dene opens preview=1 with every rehearsal effect button visible', { timeout: 20_000 }, async t => {
  const { chromium } = createRequire(import.meta.url)('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  const f = await fixture(t);
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  t.after(() => browser.close());
  const control = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  await control.goto(f.host.baseUrl + '/tournament?key=' + f.key);
  await control.getByRole('link', { name: 'Animasyonları dene' }).waitFor();
  const [preview] = await Promise.all([
    control.waitForEvent('popup'),
    control.getByRole('link', { name: 'Animasyonları dene' }).click(),
  ]);
  await preview.getByRole('button', { name: 'Ağır darbeler' }).waitFor();
  assert.equal(new URL(preview.url()).searchParams.get('view'), 'tournament');
  assert.equal(new URL(preview.url()).searchParams.get('preview'), '1');
  const labels = await preview.locator('.arena-rehearsal button').allTextContents();
  assert.deepEqual(labels, [
    'Katılım sesi', 'Yeni eşleşme', 'Final kapışması', 'Kovboy finali',
    'Yılbaşı teması', 'Love teması', 'Noel Baba finali', 'Oy 1', 'Oy 2',
    'P2 hediyesi (+3)', 'Kalkan', 'Pençe', 'Yaratık', 'Ağır darbeler',
    'Yumurta yağmuru',
  ]);
  assert.equal(await preview.locator('.arena-rehearsal button:visible').count(), labels.length);
});
