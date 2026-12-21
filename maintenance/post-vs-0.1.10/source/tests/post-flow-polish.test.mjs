import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createLauncherServer } from '../src/server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require(
  'C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const sharp = require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
const qaDirectory = new URL('../qa/', import.meta.url);
const names = Array.from({ length: 29 }, (_, index) =>
  index === 28 ? 'userlate' : 'viewer_' + String(index + 1).padStart(2, '0'));
const spellings = ['katıl', 'katil', 'KATİL', 'KATIL', 'Katil', 'Katıl'];

async function fixture(t, audience = []) {
  const portrait = await sharp({ create: {
    width: 640, height: 640, channels: 3, background: { r: 67, g: 117, b: 163 },
  } }).jpeg().toBuffer();
  let receive, subscriptions = 0;
  const warmed = new Set();
  const host = await createLauncherServer({
    channel: 'polish_host', autoSelectOwner: false, desktopMode: 'duel',
    getLiveStatus: () => ({ status: 'connected', username: '@PoLiSh_HoSt', roomId: 'polish-room' }),
    subscribeSharedEvents: listener => { receive = listener; subscriptions++; return () => {}; },
    getParticipants: () => audience,
    getCachedProfile: (username, options) => {
      if (options?.entrantPortrait) warmed.add(username);
      return { username, nickname: 'Profil ' + username, avatarWidth: 640,
        avatarUrl: './api/portrait?username=' + encodeURIComponent(username) + '&v=640' };
    },
    getPortrait: () => portrait,
    getGiftImage: () => portrait,
    getGiftCatalog: () => [
      { id: '7001', name: 'Sol hediye', coins: 1 },
      { id: '7002', name: 'Sağ hediye', coins: 1 },
    ],
    giftConfig: { roseGiftIds: ['7001'], tiktokGiftIds: ['7002'],
      roseGiftLabel: 'Sol hediye', tiktokGiftLabel: 'Sağ hediye',
      rosePointsPerGift: 7, tiktokPointsPerGift: 11 },
  });
  t.after(() => host.close());
  const key = new URL(host.controlUrl).searchParams.get('key');
  const get = async route => {
    const response = await fetch(host.baseUrl + '/api/' + route + '?key=' + encodeURIComponent(key));
    assert.equal(response.status, 200, 'GET ' + route);
    return response.json();
  };
  const emit = (type, event, metadata = {}) => receive(type, event, {
    source: 'live', channel: ' @PoLiSh_HoSt ', roomId: 'polish-room', ...metadata,
  });
  const join = (username, index) => {
    const identity = '@' + username.toUpperCase();
    const identities = [
      { username: identity }, { uniqueId: identity }, { user: { uniqueId: identity } },
      { userInfo: { uniqueId: identity } }, { profile: { username: identity } },
      { userDetails: { username: identity } },
    ];
    const field = ['content', 'text', 'comment', 'message'][index % 4];
    return { eventId: 'join-' + index, ...identities[index % 6],
      [field]: 'Ben de ' + spellings[index % 6] + ', lütfen!' };
  };
  names.forEach((username, index) => emit('chat', join(username, index)));
  emit('chat', join(names[5], 5));
  emit('chat', { eventId: 'same-person-new-message', username: names[5], comment: 'katıl' });
  emit('chat', { eventId: 'wrong-channel', username: 'foreign_viewer', comment: 'katıl' }, { channel: 'other' });
  emit('chat', { eventId: 'wrong-source', username: 'test_viewer', comment: 'katıl' }, { source: 'test' });
  return { host, get, emit, warmed, subscriptions: () => subscriptions };
}

test('accepted entrants remain pickable when a large room reaches the participant response limit', async t => {
  const audience = Array.from({ length: 5001 }, (_, index) => ({ username: 'audience_' + index }));
  const f = await fixture(t, audience);
  const { participants } = await f.get('participants');
  assert.equal(participants.length, 5000);
  assert.deepEqual(participants.filter(profile => profile.joined)
    .sort((a, b) => a.queueRank - b.queueRank).map(profile => profile.username), names);
});

async function streams(page) {
  return Promise.all(page.frames().map(frame => frame.evaluate(() => window.__postPolishStreams || [])));
}

async function assertWhitePixelPrompts(surface) {
  await surface.locator('.balance-vote-prompt').first().waitFor({ state: 'visible' });
  const prompts = await surface.locator('.balance-vote-prompt').evaluateAll(async nodes => {
    await document.fonts.ready;
    return nodes.map(node => {
      const key = node.querySelector('.balance-vote-key'), word = node.querySelector('small');
      const keyBox = key.getBoundingClientRect(), wordBox = word.getBoundingClientRect();
      const box = node.getBoundingClientRect();
      return { key: key.textContent, word: word.textContent,
        colors: [getComputedStyle(key).color, getComputedStyle(word).color],
        fonts: [getComputedStyle(key).fontFamily, getComputedStyle(word).fontFamily],
        loaded: [...document.fonts].some(font => font.family === 'ArenaPixel' && font.status === 'loaded'),
        gap: wordBox.top - keyBox.bottom,
        inside: box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight };
    });
  });
  assert.deepEqual(prompts.map(prompt => [prompt.key, prompt.word]), [['1', 'YAZ'], ['2', 'YAZ']]);
  for (const prompt of prompts) {
    assert.deepEqual(prompt.colors, ['rgb(255, 255, 255)', 'rgb(255, 255, 255)']);
    assert.ok(prompt.fonts.every(font => font.includes('ArenaPixel')), 'key and YAZ use the pixel font');
    assert.equal(prompt.loaded, true, 'the pixel font bytes actually loaded');
    assert.ok(prompt.gap >= 3, 'YAZ is spaced below its key: ' + prompt.gap);
    assert.equal(prompt.inside, true, 'the entire prompt fits its viewport');
  }
}

test('29 shared joins stay visible in picker, admin search and rotating queue; five SSE streams leave start responsive',
  { timeout: 25_000 }, async t => {
    const f = await fixture(t);
    const queueState = await f.get('queue');
    const participants = await f.get('participants');
    const joined = participants.participants.filter(profile => profile.joined)
      .sort((a, b) => a.queueRank - b.queueRank);
    assert.equal(queueState.enabled, true);
    assert.deepEqual(queueState.entries.map(entry => entry.profile.username), names);
    assert.deepEqual(joined.map(profile => profile.username), names);
    assert.deepEqual(joined.map(profile => profile.queueRank), names.map((_, index) => index + 1));
    assert.ok(joined.every(profile => profile.observed && profile.avatarWidth === 640));
    assert.equal(participants.liveConnected, true);
    assert.equal(f.warmed.size, 29, 'all accepted entrants warm the shared cache');
    assert.equal(f.subscriptions(), 1, 'one shared LIVE owner');

    const browser = await chromium.launch({
      executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
    });
    t.after(() => browser.close());
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    context.setDefaultTimeout(3500);
    context.setDefaultNavigationTimeout(5000);
    const errors = [], eventRequests = [];
    context.on('page', page => page.on('pageerror', error => errors.push(error.message)));
    context.on('request', request => {
      if (new URL(request.url()).pathname === '/api/events') eventRequests.push(request);
    });
    await context.addInitScript(() => {
      window.__postPolishStreams = [];
      const NativeEventSource = window.EventSource;
      window.EventSource = class extends NativeEventSource {
        constructor(...args) { super(...args); window.__postPolishStreams.push(this.url); }
      };
    });
    const control = await context.newPage();
    await control.setViewportSize({ width: 1080, height: 800 });
    await control.goto(f.host.controlUrl);
    const editor = control.frameLocator('iframe[data-profile-editor]');
    const barPreview = control.frameLocator('iframe[data-bar-preview][src*="view=bar"]');
    const votesPreview = control.frameLocator('iframe[data-bar-preview][src*="view=votes"]');
    await editor.locator('.post-lobby').waitFor();
    await editor.locator('.post-lobby .join-queue-count').filter({ hasText: '29 KİŞİ SIRADA' }).waitFor();
    assert.equal(await control.locator('.preview-frame').evaluate(node => node.getBoundingClientRect().height), 520);
    assert.equal((await streams(control)).flat().length, 2, 'only parent and profile editor open SSE');
    assert.equal(await control.locator('#join-queue-admin-list > li').count(), 29);
    const adminNames = await control.locator('#join-queue-admin-list > li').evaluateAll(rows => rows.map(row => row.dataset.username));
    assert.deepEqual(adminNames, names);
    await control.locator('#queue-search').fill('@USERLATE');
    assert.equal(await control.locator('#join-queue-admin-list > li:visible').count(), 1);
    const lateAdmin = control.locator('#join-queue-admin-list > li[data-username="userlate"]');
    assert.equal(await lateAdmin.locator('b').textContent(), '29', 'search keeps the absolute rank');
    await lateAdmin.evaluate(node => { window.__postPolishLateRow = node; });
    await fs.mkdir(qaDirectory, { recursive: true });
    await control.locator('.widget-source:has(#queue-search)').screenshot({
      path: fileURLToPath(new URL('post-polish-admin.png', qaDirectory)),
    });
    await control.locator('#queue-search').fill('');

    await control.locator('#queue-enabled').uncheck();
    await editor.getByRole('button', { name: 'Sol oyuncu seç', exact: true }).click();
    await control.getByRole('tab', { name: 'Katılanlar', exact: true }).click();
    await control.locator('[data-person="userlate"]').waitFor();
    const pickerNames = await control.locator('.picker-person').evaluateAll(cards => cards.map(card => card.dataset.person));
    assert.deepEqual(pickerNames, names, 'all 29, including nested packet identities and the late entrant, are pickable');
    assert.ok(await control.locator('[data-person="userlate"]').isEnabled());
    await control.locator('.picker-close').click();
    await control.locator('#queue-enabled').check();

    const bar = await context.newPage(), votes = await context.newPage(), queue = await context.newPage();
    await Promise.all([
      bar.setViewportSize({ width: 960, height: 250 }),
      votes.setViewportSize({ width: 960, height: 180 }),
      queue.setViewportSize({ width: 520, height: 360 }),
    ]);
    // Advance only this read-only widget's browser clock; the server and other views stay real.
    await queue.clock.install();
    await Promise.all([
      bar.goto(f.host.widgetUrl + '?view=bar'), votes.goto(f.host.widgetUrl + '?view=votes'),
      queue.goto(f.host.widgetUrl + '?view=queue'),
    ]);
    await queue.locator('.join-queue-count').filter({ hasText: '29 KİŞİ SIRADA' }).waitFor();
    await assertWhitePixelPrompts(votes);
    await assertWhitePixelPrompts(votesPreview);
    const pageSize = await queue.locator('.join-queue-entry').count();
    assert.ok(pageSize >= 6 && pageSize <= 20 && pageSize % 2 === 0);
    const rowTops = await queue.locator('.join-queue-entry').evaluateAll(rows =>
      [...new Set(rows.map(row => Math.round(row.getBoundingClientRect().top)))]);
    assert.equal(rowTops.length, 2, 'the measured layout contains two rows');
    const pages = Math.ceil(names.length / pageSize), visitedRanks = [];
    for (let index = 0; index < pages; index++) {
      const first = index * pageSize + 1, last = Math.min((index + 1) * pageSize, 29);
      await queue.locator('.join-queue-page').filter({
        hasText: first + '–' + last + ' / 29 · ' + (index + 1) + '/' + pages,
      }).waitFor();
      const ranks = (await queue.locator('.join-queue-rank').allTextContents()).map(Number);
      assert.deepEqual(ranks, Array.from({ length: last - first + 1 }, (_, offset) => first + offset));
      visitedRanks.push(...ranks);
      const text = await queue.locator('#join-queue-stage').innerText();
      assert.ok(names.every(name => !text.includes(name)), 'the public queue contains ranks and photos without viewer names');
      if (index + 1 < pages) await queue.clock.fastForward(6000);
    }
    assert.deepEqual(visitedRanks, names.map((_, index) => index + 1));
    const lastPhoto = queue.getByRole('listitem', { name: 'Sıra 29', exact: true }).locator('img');
    await lastPhoto.waitFor();
    assert.equal(new URL(await lastPhoto.getAttribute('src'), f.host.baseUrl).searchParams.get('username'), 'userlate');
    await queue.waitForFunction(() => [...document.querySelectorAll('.join-queue-face img')]
      .every(image => image.complete && Math.min(image.naturalWidth, image.naturalHeight) === 640));
    await queue.screenshot({ path: fileURLToPath(new URL('post-polish-queue.png', qaDirectory)), omitBackground: true });
    await queue.clock.fastForward(6000);
    assert.equal(await queue.locator('.join-queue-rank').first().textContent(), '1', 'automatic paging wraps to the first absolute rank');

    await control.locator('#queue-enabled').uncheck();
    for (const [side, username] of [['Sol', 'userlate'], ['Sağ', names[0]]]) {
      await editor.getByRole('button', { name: side + ' oyuncu seç', exact: true }).click();
      await control.getByRole('tab', { name: 'Katılanlar', exact: true }).click();
      if (side === 'Sağ') {
        assert.equal(await control.locator('.picker-person').count(), 28);
        await control.getByRole('tab', { name: 'Tümü', exact: true }).click();
        assert.equal(await control.locator('[data-person="userlate"]').isDisabled(), true, 'the opposite slot cannot be chosen twice');
        await control.getByRole('tab', { name: 'Katılanlar', exact: true }).click();
      }
      await control.locator('[data-person="' + username + '"]').click();
      await editor.locator('.duelist-' + (side === 'Sol' ? 'left' : 'right') + '[data-username="' + username + '"]').waitFor();
    }
    await control.waitForFunction(() => document.querySelectorAll('#join-queue-admin-list > li').length === 27);
    assert.equal(await control.locator('#join-queue-admin-list > li').first().evaluate(node => node.dataset.username), names[1]);
    assert.equal((await streams(control)).flat().length, 2);
    for (const page of [bar, votes, queue]) assert.equal((await streams(page)).flat().length, 1);
    assert.equal(eventRequests.length, 5, 'no hidden preview opens an extra stream');
    await control.locator('#duration').fill('120');
    const startResponse = control.waitForResponse(response => response.request().method() === 'POST'
      && new URL(response.url()).pathname === '/api/live/start', { timeout: 3500 });
    const startedAt = performance.now();
    await control.locator('#start-round').click();
    assert.equal((await startResponse).status(), 200, 'POST start completes with parent, previews and all standalone sources open');
    const startMs = Math.round(performance.now() - startedAt);
    assert.equal(f.host.getBroadcastState().phase, 'running');
    await control.locator('#queue-enabled').check();
    const vote = { eventId: 'polish-vote', username: 'free_voter', comment: '1' };
    f.emit('chat', vote); f.emit('chat', vote);
    f.emit('gift', { eventId: 'polish-gift', username: 'gift_sender', giftId: '7002',
      giftType: 1, repeatEnd: true, repeatCount: 3, coins: 3 });
    assert.deepEqual(f.host.getBroadcastState().scores, { left: 0, right: 33 });
    assert.deepEqual(f.host.getBroadcastState().voting.counts, { left: 1, right: 0 });
    await votes.locator('[data-count="left"]').filter({ hasText: /^1$/ }).waitFor();
    await votesPreview.locator('[data-count="left"]').filter({ hasText: /^1$/ }).waitFor();
    await bar.locator('.balance-right').filter({ hasText: /^33$/ }).waitFor();
    await barPreview.locator('.balance-right').filter({ hasText: /^33$/ }).waitFor();
    await votes.screenshot({ path: fileURLToPath(new URL('post-polish-votes.png', qaDirectory)), omitBackground: true });
    assert.deepEqual(errors, []);
    t.diagnostic('PARITY joined API=29 picker=29 admin=29 queue visited=' + visitedRanks.length
      + ' lastRank=29 pages=' + pages + ' pageSize=' + pageSize
      + ' streams=2+3 start=HTTP200/' + startMs + 'ms; preview gifts=33 votes=1; pagination clock advanced 6000ms/page');
  });
