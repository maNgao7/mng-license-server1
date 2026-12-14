import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createLauncherServer } from '../src/server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const sharp = require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
const portraitUrl = (username, version) => `./api/portrait?username=${username}&v=${version}`;

test('queue admin portraits load through the normal control page without delaying thumbnails', { timeout: 20000 }, async t => {
  const small = await sharp({ create: { width: 72, height: 72, channels: 3, background: '#579bba' } }).png().toBuffer();
  const hd = await sharp({ create: { width: 1024, height: 768, channels: 3, background: '#bb7559' } }).png().toBuffer();
  const profiles = new Map(), images = new Map([['small', small], ['hd', hd]]), counts = new Map();
  const gates = [];
  function hold(version, bytes) {
    let release;
    images.set(version, new Promise(resolve => { release = () => resolve(bytes); }));
    gates.push(release);
    return release;
  }
  let receive, portraitChanged;
  const host = await createLauncherServer({ channel: 'portrait_host', desktopMode: 'duel', autoSelectOwner: false,
    subscribeSharedEvents: callback => { receive = callback; return () => {}; },
    subscribePortraits: callback => { portraitChanged = callback; return () => {}; },
    getLiveStatus: () => ({ status: 'connected', username: 'portrait_host', roomId: 'portrait-room' }),
    getCachedProfile: username => profiles.get(username),
    getPortrait: (_username, version) => images.get(version) || null,
  });
  t.after(() => host.close());
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  t.after(async () => { gates.forEach(release => release()); await browser.close(); });
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const key = new URL(host.controlUrl).searchParams.get('key');
  await context.route(host.baseUrl + '/**', route => {
    const url = new URL(route.request().url());
    if (!url.searchParams.has('key')) url.searchParams.set('key', key);
    return route.continue({ url: url.href });
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    if (request.frame() !== page.mainFrame()) return;
    const url = new URL(request.url());
    if (url.pathname === '/api/portrait') {
      const version = url.searchParams.get('v');
      counts.set(version, (counts.get(version) || 0) + 1);
    }
  });
  await page.goto(host.controlUrl);
  await page.waitForFunction(() => !document.querySelector('#queue-enabled').disabled);
  function join(username, source, fallback = '', avatarWidth = 0) {
    profiles.set(username, { username, nickname: username, avatarUrl: portraitUrl(username, source), avatarWidth,
      ...(fallback ? { avatarFallbackUrl: portraitUrl(username, fallback) } : {}) });
    receive('chat', { eventId: 'join-' + username, username, comment: 'katıl' },
      { source: 'live', channel: 'portrait_host', roomId: 'portrait-room' });
  }
  const face = username => page.locator(`#join-queue-admin-list [data-username="${username}"] .queue-admin-face`);
  async function displayed(username, width) {
    await page.waitForFunction(({ username, width }) => {
      const image = document.querySelector(`#join-queue-admin-list [data-username="${username}"] .queue-admin-face img`);
      return image && !image.hidden && image.complete && Math.min(image.naturalWidth, image.naturalHeight) === width;
    }, { username, width });
  }
  async function retryCount(version, expected) {
    const deadline = Date.now() + 5000;
    while ((counts.get(version) || 0) < expected && Date.now() < deadline)
      await new Promise(resolve => setTimeout(resolve, 20));
    assert.equal(counts.get(version), expected, version + ' requests');
  }

  await t.test('ready small portrait loads even below the viewport; repeated state reuses the image', async () => {
    join('ready', 'small', '', 72);
    await displayed('ready', 72);
    assert.equal(await face('ready').locator('img').isVisible(), true);
    assert.equal(await face('ready').evaluate(node => getComputedStyle(node, '::after').content), 'none');
    const before = counts.get('small');
    await page.evaluate(async () => {
      const { renderQueue } = await import('./join-queue-control.mjs');
      const response = await fetch('./api/queue' + location.search);
      renderQueue(await response.json());
    });
    assert.equal(counts.get('small'), before);
  });

  await t.test('small fallback appears before held HD and upgrades in the same row', async () => {
    const release = hold('slow-hd', hd);
    join('upgrading', 'slow-hd', 'small', 768);
    await displayed('upgrading', 72);
    await retryCount('slow-hd', 1);
    await face('upgrading').evaluate(node => { window.originalQueueFace = node; });
    release();
    await displayed('upgrading', 768);
    assert.equal(await face('upgrading').evaluate(node => node === window.originalQueueFace), true);
    assert.equal(counts.get('slow-hd'), 1);
  });

  await t.test('late thumbnail cannot replace a decoded HD portrait', async () => {
    const release = hold('late-small', small);
    join('late', 'hd', 'late-small', 768);
    await displayed('late', 768);
    const response = page.waitForResponse(response => response.url().includes('v=late-small'));
    release();
    await (await response).finished();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await displayed('late', 768);
  });

  await t.test('failed HD retries stay bounded and never hide a displayed thumbnail', async () => {
    const release = hold('broken-hd', null);
    join('fallback', 'broken-hd', 'small', 768);
    await displayed('fallback', 72);
    release();
    await retryCount('broken-hd', 3);
    await displayed('fallback', 72);
    // A fallback-only URL change must be seen even when the primary stays the same.
    images.set('replacement-small', small);
    profiles.set('fallback', { ...profiles.get('fallback'), avatarFallbackUrl: portraitUrl('fallback', 'replacement-small') });
    portraitChanged('fallback');
    await retryCount('replacement-small', 1);
    await displayed('fallback', 72);
  });

  await t.test('a new fallback recovers an empty face and removing its row cancels retries', async () => {
    join('recovery', 'missing-primary', 'missing-small', 72);
    await retryCount('missing-small', 3);
    profiles.set('recovery', { ...profiles.get('recovery'), avatarFallbackUrl: portraitUrl('recovery', 'small') });
    portraitChanged('recovery');
    await displayed('recovery', 72);
    const removedFace = face('recovery');
    await removedFace.evaluate(node => { window.removedQueueFace = node; });
    await page.locator('#join-queue-admin-list [data-username="recovery"]').getByRole('button', { name: 'Çıkar', exact: true }).click();
    await removedFace.waitFor({ state: 'detached' });
    const before = counts.get('missing-primary');
    await page.clock.install();
    await page.clock.runFor(2500);
    assert.equal(counts.get('missing-primary'), before);
    assert.equal(await page.evaluate(() => window.removedQueueFace.isConnected), false);
    await page.clock.resume();
  });
  assert.deepEqual(errors, []);
});
