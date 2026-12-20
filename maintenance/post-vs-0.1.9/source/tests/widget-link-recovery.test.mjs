import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createLauncherServer } from '../src/server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

test('licensed Post VS links are ready with no LIVE account and stay copyable while accounts change', { timeout: 20000 }, async t => {
  const address = 'https://tikmng.com/overlays/installation-session/widget/view/post-vs';
  const scopes = new Set();
  const connections = [];
  let live = { status: 'disconnected' }, finishConnection;
  const host = await createLauncherServer({
    desktopMode: 'duel', autoSelectOwner: false,
    getBroadcastURL: scope => {
      scopes.add(scope);
      return scope === 'post-vs' ? address : '';
    },
    getLiveStatus: () => live,
    connectLive: username => {
      connections.push(username);
      return new Promise(resolve => { finishConnection = () => resolve(live = { status: 'connected', username, roomId: username + '-room' }); });
    },
    disconnectLive: () => { live = { status: 'disconnected', reason: 'stopped' }; },
    subscribeSharedEvents: () => () => {},
  });
  t.after(() => { finishConnection?.(); return host.close(); });
  const auth = new URL(host.controlUrl).search;
  const meta = await (await fetch(host.baseUrl + '/api/meta' + auth)).json();
  assert.equal(meta.owner, null);
  assert.equal(meta.broadcastUrl, address);
  assert.equal(meta.broadcastScope, 'installation');
  assert.deepEqual(connections, []);
  assert.equal((await fetch(host.baseUrl + '/api/meta')).status, 403);
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  await page.addInitScript(() => {
    globalThis.copiedWidgets = [];
    Object.defineProperty(navigator, 'clipboard', { value: { async writeText(url) { globalThis.copiedWidgets.push(url); } } });
  });
  const links = [['#widget-url', '#copy-url', 'profiles'], ['#bar-widget-url', '#copy-bar-url', 'bar'], ['#votes-widget-url', '#copy-votes-url', 'votes']];
  async function checkLinks() {
    for (const [field, button, view] of links) {
      assert.equal(await page.locator(field).textContent(), address + '?view=' + view);
      assert.equal(await page.locator(button).isEnabled(), true);
      await page.locator(button).click();
    }
  }
  await page.goto(host.controlUrl);
  await page.locator('#widget-url').filter({ hasText: address }).waitFor();
  assert.equal(await page.locator('#live-username').inputValue(), '');
  await checkLinks();
  for (const username of ['first_host', 'second_host']) {
    await page.locator('#live-username').fill('@' + username);
    await page.locator('#connect-live').click();
    await page.waitForFunction(() => document.querySelector('#connect-live').getAttribute('aria-busy') === 'true');
    await checkLinks();
    assert.equal(typeof finishConnection, 'function');
    finishConnection();
    await page.locator('#connect-live:not([aria-busy])').waitFor();
    assert.equal(host.getChannel(), username);
    await checkLinks();
    await page.locator('#disconnect-live').click();
    await page.locator('#live-state').filter({ hasText: 'Yayın bağlantısı kapalı.' }).waitFor();
    await checkLinks();
  }
  assert.deepEqual(connections, ['first_host', 'second_host']);
  assert.deepEqual([...scopes], ['post-vs']);
  assert.deepEqual(await page.evaluate(() => globalThis.copiedWidgets),
    Array.from({ length: 7 }, () => links.map(([, , view]) => address + '?view=' + view)).flat());
});

test('widget errors are visible, retry recovers all three links, and reconnecting the same LIVE keeps them usable', async t => {
  const address = 'https://tikmng.com/overlays/test-session/widget/view/post-vs';
  let relay = { status: 'license-required' };
  let finishConnection;
  const host = await createLauncherServer({
    desktopMode: 'duel', channel: 'test_host', autoSelectOwner: false,
    getBroadcastURL: () => relay,
    connectLive: () => new Promise(resolve => { finishConnection = resolve; }),
    subscribeSharedEvents: () => () => {},
  });
  t.after(() => { finishConnection?.({ username: 'test_host', status: 'disconnected' }); return host.close(); });
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(host.controlUrl);
  const retry = page.locator('#retry-widget-links');
  const profile = page.locator('#widget-url');
  await profile.filter({ hasText: 'oyun lisansını kontrol et' }).waitFor();
  assert.equal(await page.locator('#copy-url').isDisabled(), true);
  relay = { url: address, status: 'connected' };
  await retry.click();
  for (const [selector, view] of [['#widget-url','profiles'], ['#bar-widget-url','bar'], ['#votes-widget-url','votes']]) {
    await page.locator(selector).filter({ hasText: address + '?view=' + view }).waitFor();
  }
  await page.locator('#live-username').fill('@test_host');
  await page.locator('#connect-live').click();
  assert.equal(await page.locator('#copy-url').isEnabled(), true);
  assert.equal(await page.locator('#copy-bar-url').isEnabled(), true);
  assert.equal(await page.locator('#copy-votes-url').isEnabled(), true);
  await page.locator('#connect-live[aria-busy="true"]').waitFor();
  await new Promise(resolve => {
    const ready = setInterval(() => {
      if (finishConnection) { clearInterval(ready); resolve(); }
    }, 10);
  });
  finishConnection({ username: 'test_host', status: 'disconnected' });
});

test('Post VS without an HTTPS relay never offers its local preview as a broadcast link', { timeout: 10000 }, async t => {
  const host = await createLauncherServer({
    desktopMode: 'duel', channel: 'tikmng_preview', autoSelectOwner: false,
    subscribeSharedEvents: () => () => {},
  });
  t.after(() => host.close());
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(host.controlUrl);
  await page.locator('#widget-url').filter({ hasText: 'HTTPS widget bağlantısı kullanılamıyor' }).waitFor();
  for (const selector of ['#copy-url', '#copy-bar-url', '#copy-votes-url']) {
    assert.equal(await page.locator(selector).isDisabled(), true);
  }
  assert.equal(await page.locator('.widget-source code').evaluateAll(fields => fields.some(field => /localhost|127\.0\.0\.1/.test(field.textContent))), false);
  await page.frameLocator('iframe[data-preview-view="bar"]').locator('.balance-left').filter({ hasText: '0' }).waitFor();
});

test('bar previews render from the local snapshot while HTTPS widget metadata is still preparing', async t => {
  const address = 'https://tikmng.com/overlays/slow-session/widget/view/post-vs';
  const metaResolvers = [];
  let releaseState;
  const stateGate = new Promise(resolve => { releaseState = resolve; });
  const host = await createLauncherServer({
    desktopMode: 'duel', channel: 'slow_host', autoSelectOwner: false,
    getBroadcastURL: () => new Promise(resolve => {
      metaResolvers.push(() => resolve({ url: address, status: 'connected' }));
    }),
    getLiveStatus: () => ({ status: 'connected', username: 'slow_host', roomId: 'slow-room' }),
    subscribeSharedEvents: () => () => {},
  });
  t.after(() => host.close());
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('**/api/state*', async route => {
    const view = new URL(route.request().url()).searchParams.get('view');
    if (view === 'bar' || view === 'votes') await stateGate;
    await route.continue();
  });
  await page.goto(host.controlUrl);

  await page.frameLocator('iframe[data-preview-view="bar"]').locator('.balance-left').filter({ hasText: '0' }).waitFor();
  await page.frameLocator('iframe[data-preview-view="votes"]').locator('[data-count="left"]').filter({ hasText: '0' }).waitFor();
  assert.equal(await page.locator('#copy-bar-url').isDisabled(), true);
  assert.equal(await page.locator('#copy-votes-url').isDisabled(), true);
  assert.equal(await page.locator('#widget-url').textContent(), 'Widget bağlantısı kontrol ediliyor…');

  releaseState();
  metaResolvers.splice(0).forEach(resolve => resolve());
  for (const [selector, view] of [['#widget-url', 'profiles'], ['#bar-widget-url', 'bar'], ['#votes-widget-url', 'votes']]) {
    await page.locator(selector).filter({ hasText: address + '?view=' + view }).waitFor();
  }
  assert.equal(await page.locator('#copy-bar-url').isEnabled(), true);
  assert.equal(await page.locator('#copy-votes-url').isEnabled(), true);
});
