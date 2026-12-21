import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createLauncherServer } from '../src/server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const gameOptions = {
  channel: 'tikmng_preview',
  autoSelectOwner: false,
  subscribeSharedEvents: () => () => {},
};

async function openBrowser(t) {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  t.after(() => browser.close());
  return browser;
}

test('Turnuva normal entry connects, reports offline and errors, and copies local then HTTPS widgets', { timeout: 25_000 }, async t => {
  const connectCalls = [];
  let disconnectCalls = 0;
  let httpsWidget = '';
  let live = { status: 'disconnected' };
  const host = await createLauncherServer({
    ...gameOptions,
    desktopMode: 'tournament',
    standaloneDesktop: true,
    getBroadcastURL: () => httpsWidget,
    getLiveStatus: () => live,
    async connectLive(username) {
      connectCalls.push(username);
      if (username === 'unavailable') return { ...live, username: 'other_account' };
      live = username === 'offline_account'
        ? { status: 'connecting', reason: 'offline', username, message: 'Yayın şu anda çevrimdışı.' }
        : { status: 'error', reason: 'network', username, message: 'TikTok ağ bağlantısı kurulamadı.' };
      return live;
    },
    disconnectLive() {
      disconnectCalls++;
      live = { status: 'disconnected', reason: 'stopped' };
    },
  });
  t.after(() => host.close());
  const browser = await openBrowser(t);
  const page = await browser.newPage({ viewport: { width: 780, height: 650 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    globalThis.copiedWidgets = [];
    Object.defineProperty(navigator, 'clipboard', { value: {
      async writeText(address) { globalThis.copiedWidgets.push(address); },
    } });
  });
  await page.goto(host.controlUrl);
  await page.getByRole('heading', { name: 'Turnuva', exact: true }).waitFor();
  const status = page.locator('#tournament-live');
  await status.filter({ hasText: 'Yayın bağlantısı kapalı.' }).waitFor();
  assert.equal(await page.locator('#duel-mode-link').isHidden(), true);

  for (const view of ['tournament', 'tournament-gifts', 'tournament-winners', 'tournament-leaders', 'tournament-alltime']) {
    await page.locator('#' + view + '-widget-scope').waitFor();
    await page.locator('#copy-' + view + '-url').click();
  }
  assert.deepEqual(await page.evaluate(() => globalThis.copiedWidgets), [
    host.baseUrl + '/widget?view=tournament',
    host.baseUrl + '/widget?view=tournament-gifts',
    host.baseUrl + '/widget?view=tournament-winners',
    host.baseUrl + '/widget?view=tournament-leaders',
    host.baseUrl + '/widget?view=tournament-alltime',
  ]);
  const account = page.getByLabel('Yayın hesabı', { exact: true });
  const connect = page.getByRole('button', { name: 'Yayına bağlan' });
  const disconnect = page.getByRole('button', { name: 'Bağlantıyı kes' });
  assert.equal(await disconnect.isDisabled(), true);
  await connect.click();
  await page.getByRole('alert').filter({ hasText: 'Geçerli bir TikTok kullanıcı adı girin.' }).waitFor();
  assert.deepEqual(connectCalls, []);

  await account.fill('@unavailable');
  await account.press('Enter');
  await page.getByRole('alert').filter({ hasText: 'Launcher farklı bir yayına bağlı.' }).waitFor();
  await account.fill('@offline_account');
  await connect.click();
  await status.filter({ hasText: 'Yayın şu anda çevrimdışı.' }).waitFor();
  assert.equal(await status.getAttribute('data-state'), 'offline');
  assert.equal(await disconnect.isEnabled(), true);

  await account.fill('@network_error');
  await connect.click();
  await status.filter({ hasText: 'TikTok ağ bağlantısı kurulamadı.' }).waitFor();
  assert.equal(await status.getAttribute('data-state'), 'error');
  assert.equal(await disconnect.isEnabled(), true);
  live = { status: 'connected', username: 'network_error', roomId: '321' };
  httpsWidget = 'https://widgets.example.test/turnuva/widget';
  await status.filter({ hasText: 'Yayın açık · @network_error' }).waitFor();
  assert.equal(await page.locator('#tournament-widget-scope').isHidden(), true);
  await page.locator('#copy-tournament-url').click();
  assert.equal(await page.evaluate(() => globalThis.copiedWidgets.at(-1)), httpsWidget + '?view=tournament');
  await page.locator('#copy-tournament-gifts-url').click();
  assert.equal(await page.evaluate(() => globalThis.copiedWidgets.at(-1)), httpsWidget + '?view=tournament-gifts');
  await page.locator('#copy-tournament-alltime-url').click();
  assert.equal(await page.evaluate(() => globalThis.copiedWidgets.at(-1)), httpsWidget + '?view=tournament-alltime');

  const metaPath = url => url.pathname === '/api/meta';
  await page.route(metaPath, route => route.abort());
  await status.filter({ hasText: 'Yayın durumu alınamadı.' }).waitFor();
  assert.equal(await disconnect.isEnabled(), true);
  await page.unroute(metaPath);
  await disconnect.click();
  await status.filter({ hasText: 'Yayın bağlantısı kapalı.' }).waitFor();
  assert.equal(await disconnect.isDisabled(), true);
  assert.deepEqual(connectCalls, ['unavailable', 'offline_account', 'network_error']);
  assert.equal(disconnectCalls, 1);

  await page.getByRole('button', { name: /Sol taraf hediyesi/ }).waitFor();
  await page.getByRole('button', { name: /Sağ taraf hediyesi/ }).waitFor();
  await page.getByRole('switch', { name: 'Hediye barı' }).uncheck();
  await page.locator('#tournament-gift-feedback').filter({ hasText: 'Hediye barı kapatıldı.' }).waitFor();
  assert.equal(await page.locator('#tournament-gifts-state').textContent(), 'Kapalı');
  assert.deepEqual(errors, []);
});

test('Gönderi VS hides the mode switch in its desktop product and legacy can still switch both ways', { timeout: 15_000 }, async t => {
  const duel = await createLauncherServer({ ...gameOptions, desktopMode: 'duel', standaloneDesktop: true });
  t.after(() => duel.close());
  const legacy = await createLauncherServer(gameOptions);
  t.after(() => legacy.close());
  const browser = await openBrowser(t);
  const page = await browser.newPage();
  await page.goto(duel.controlUrl);
  await page.getByRole('heading', { name: 'Gönderi VS', exact: true }).waitFor();
  await page.locator('#copy-url:enabled').waitFor();
  assert.equal(await page.locator('#tournament-mode-link').isHidden(), true);

  await page.goto(legacy.controlUrl);
  await page.locator('#tournament-mode-link').click();
  await page.getByRole('heading', { name: 'Turnuva', exact: true }).waitFor();
  await page.locator('#duel-mode-link').click();
  await page.getByRole('heading', { name: 'Gönderi VS', exact: true }).waitFor();
  assert.equal(page.url(), legacy.controlUrl);
});
