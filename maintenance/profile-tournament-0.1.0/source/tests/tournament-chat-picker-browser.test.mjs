import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const sharp = require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
const root = process.env.TURNUVA_PICKER_ROOT || path.resolve(import.meta.dirname, '..');
const { createLauncherServer } = await import(pathToFileURL(path.join(root, 'src/server.mjs')));

test('large live chat picker shows all writers, updates in place and adds chosen/manual profiles', { timeout: 35_000 }, async t => {
  let receive, time = 10_000;
  const portrait = await sharp({ create: { width: 640, height: 640, channels: 3, background: '#457d72' } }).png().toBuffer();
  const host = await createLauncherServer({ channel: 'host', desktopMode: 'tournament', autoSelectOwner: false,
    getLiveStatus: () => ({ status: 'connected', username: 'host', roomId: '321' }),
    chatProfilesNow: () => time,
    subscribeSharedEvents(fn) { receive = fn; return () => {}; },
    getParticipants: () => [{ username: 'silent_viewer', nickname: 'Sessiz izleyici', observed: true }],
    getCachedProfile: username => ({ username, avatarUrl: '/api/portrait?username=' + username + '&v=picker-test.png' }),
    getPortrait: async () => portrait,
    getGiftCatalog: () => [{ id: '5655', name: 'Gül', coins: 1 }, { id: '5269', name: 'TikTok', coins: 1 }],
    giftConfig: { tournamentSettings: { volume: 0 } },
  });
  t.after(() => host.close());
  const key = new URL(host.controlUrl).searchParams.get('key');
  const post = async (route, body) => {
    const response = await fetch(host.baseUrl + '/api/' + route + '?key=' + key, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    assert.equal(response.status, 200);
    return response.json();
  };
  await post('play-mode', { mode: 'tournament' });
  const chat = (username, comment = '.', nickname = username) => receive('chat', {
    eventId: 'chat-' + username + '-' + Date.now(), username, nickname, comment,
  }, { source: 'live', channel: 'host', roomId: '321' });
  for (let i = 1; i <= 95; i++) chat('viewer_' + String(i).padStart(3, '0'), i === 1 ? '.' : 'merhaba', 'İzleyici ' + i);
  receive('like', { eventId: 'like-only', username: 'like_only', likeCount: 5 }, { source: 'live', channel: 'host', roomId: '321' });
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => new URL(route.request().url()).origin === host.baseUrl ? route.continue() : route.abort());
  await page.goto(host.controlUrl);
  const open = () => page.locator('#tournament-admin-entrants [data-add-slot]').first().click();
  await open();
  const panel = page.locator('#tournament-add-panel');
  const list = page.locator('#tournament-observed-profiles');
  await page.waitForFunction(() => document.querySelector('#tournament-observed-profiles').children.length === 95);
  assert.equal(await list.locator('[data-profile=silent_viewer], [data-profile=like_only]').count(), 0);
  assert.equal(await list.locator('[data-profile=viewer_001]').count(), 1, 'single dot qualifies');
  const geometry = await panel.boundingBox();
  assert.ok(geometry.width >= 1050 && geometry.height >= 750, JSON.stringify(geometry));
  const firstImage = list.locator('img').first();
  await firstImage.evaluate(image => image.decode());
  assert.ok((await firstImage.boundingBox()).width >= 100);
  assert.equal(await firstImage.evaluate(image => image.naturalWidth), 640);
  const firstCard = await list.locator('[data-profile]').first().boundingBox();
  const secondRow = await list.locator('[data-profile]').nth(6).boundingBox();
  assert.ok(firstCard.height >= 200 && secondRow.y >= firstCard.y + firstCard.height,
    JSON.stringify({ firstCard, secondRow }));
  await list.evaluate(node => { node.scrollTop = 320; });
  const focusedName = await list.locator('[data-profile]').nth(15).getAttribute('data-profile');
  await list.locator('[data-profile=' + focusedName + ']').focus();
  const beforeScroll = await list.evaluate(node => node.scrollTop);
  chat('viewer_005', '.', 'Tekrar yazan');
  chat('new_writer', '.', 'Yeni Yazan');
  await page.waitForFunction(() => document.querySelector('#tournament-observed-profiles').children.length === 96);
  assert.equal(await page.evaluate(() => document.activeElement.dataset.profile), focusedName);
  assert.equal(await list.evaluate(node => node.scrollTop), beforeScroll);
  assert.equal(await list.locator('[data-profile]').first().getAttribute('data-profile'), 'viewer_001');
  assert.equal(await list.locator('[data-profile]').nth(4).getAttribute('data-profile'), 'viewer_005');
  assert.equal(await list.locator('[data-profile]').last().getAttribute('data-profile'), 'new_writer');
  await page.locator('#tournament-username').fill('new_writer');
  assert.equal(await list.locator('[data-profile]').count(), 1);
  await list.locator('[data-profile=new_writer]').click();
  await panel.waitFor({ state: 'hidden' });
  assert.equal(host.getBroadcastState().tournament.entrants[0].profile.username, 'new_writer');
  await open();
  await list.locator('[data-profile=new_writer]:disabled').waitFor({ state: 'visible' });
  await page.locator('#tournament-username').fill('manual_choice');
  await page.locator('#tournament-add-form button').click();
  await panel.waitFor({ state: 'hidden' });
  assert.deepEqual(host.getBroadcastState().tournament.entrants.map(row => row.profile.username), ['new_writer', 'manual_choice']);
  await open();
  await page.waitForFunction(() => document.querySelector('#tournament-observed-profiles').children.length === 96);
  assert.equal(await list.locator('[data-profile=manual_choice]').count(), 0, 'manual-only name is not fabricated chat activity');
  await list.evaluate(node => { node.scrollTop = 0; });
  const output = path.resolve(import.meta.dirname, '../.checks');
  await mkdir(output, { recursive: true });
  await page.screenshot({ path: path.join(output, 'tournament-chat-picker-preview.png') });
  await page.keyboard.press('Escape');
  await panel.waitFor({ state: 'hidden' });
  assert.equal(await page.evaluate(() => document.activeElement.hasAttribute('data-add-slot')), true);
  await page.setViewportSize({ width: 390, height: 844 });
  await open();
  await page.waitForFunction(() => document.querySelector('#tournament-observed-profiles').children.length === 96);
  const narrow = await panel.boundingBox();
  assert.ok(narrow.x >= 0 && narrow.x + narrow.width <= 390 && narrow.height <= 844, JSON.stringify(narrow));
  assert.ok(await list.evaluate(node => node.scrollHeight > node.clientHeight));
  time += 120_000;
  await page.getByText('Henüz sohbete yazan yok.', { exact: true }).waitFor();
  assert.equal(await list.locator('[data-profile]').count(), 0);
  assert.equal(host.getBroadcastState().tournament.entrants.length, 2, 'Picker expiry leaves selected entrants intact');
  await page.locator('#tournament-close-add').click();
  assert.deepEqual(errors, []);
});
