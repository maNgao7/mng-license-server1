import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createLauncherServer } from '../src/server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

test('local Post VS broadcast links are ready with no LIVE account and stay copyable while accounts change', { timeout: 20000 }, async t => {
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
  const expectedAddress = host.baseUrl + '/widget';
  const links = [['#widget-url', '#copy-url', 'profiles'], ['#bar-widget-url', '#copy-bar-url', 'bar'], ['#votes-widget-url', '#copy-votes-url', 'votes']];
  async function checkLinks() {
    for (const [field, button, view] of links) {
      assert.equal(await page.locator(field).textContent(), expectedAddress + '?view=' + view);
      assert.equal(await page.locator(button).isEnabled(), true);
      await page.locator(button).click();
    }
  }
  await page.goto(host.controlUrl);
  await page.locator('#widget-url').filter({ hasText: expectedAddress }).waitFor();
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
    Array.from({ length: 7 }, () => links.map(([, , view]) => expectedAddress + '?view=' + view)).flat());
});

test('an HTTPS relay failure never hides or disables the three local broadcast links', async t => {
  const host = await createLauncherServer({
    desktopMode: 'duel', autoSelectOwner: false, channel: 'tikmng_preview',
    getBroadcastURL: () => ({ status: 'license-required' }),
    subscribeSharedEvents: () => () => {},
  });
  t.after(() => host.close());
  assert.equal((await fetch(host.baseUrl + '/api/meta')).status, 403);
  const browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(host.controlUrl);
  for (const [field, button, view] of [['#widget-url','#copy-url','profiles'],['#bar-widget-url','#copy-bar-url','bar'],['#votes-widget-url','#copy-votes-url','votes']]) {
    await page.locator(field).filter({hasText:host.baseUrl+'/widget?view='+view}).waitFor();
    assert.equal(await page.locator(button).isEnabled(),true);
    assert.equal((await fetch(host.baseUrl+'/widget?view='+view)).status,200);
  }
});

test('all local broadcast links copy and return HTTP200 before any metadata or LIVE connection', { timeout: 10000 }, async t => {
  let liveConnections = 0;
  const host = await createLauncherServer({
    desktopMode: 'duel', autoSelectOwner: false,
    connectLive() { liveConnections++; },
    subscribeSharedEvents: () => () => {},
  });
  t.after(() => host.close());
  const browser = await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.addInitScript(() => {
    globalThis.copiedWidgets=[];
    Object.defineProperty(navigator,'clipboard',{value:{async writeText(value){globalThis.copiedWidgets.push(value);}}});
  });
  let releaseMeta;
  const metaGate = new Promise(resolve => releaseMeta=resolve);
  t.after(() => releaseMeta());
  await page.route('**/api/meta*',async route => {await metaGate;await route.continue().catch(()=>{});});
  await page.goto(host.controlUrl, {waitUntil:'domcontentloaded'});
  const expected=[];
  for (const [field,button,view] of [['#widget-url','#copy-url','profiles'],['#bar-widget-url','#copy-bar-url','bar'],['#votes-widget-url','#copy-votes-url','votes']]) {
    const address=host.baseUrl+'/widget?view='+view;expected.push(address);
    await page.locator(field).filter({hasText:address}).waitFor();
    assert.equal(await page.locator(button).isEnabled(),true);
    await page.locator(button).click();
    const response=await fetch(address);assert.equal(response.status,200);
    assert.ok((await response.text()).includes('<html'));
  }
  assert.deepEqual(await page.evaluate(()=>globalThis.copiedWidgets),expected);
  assert.equal(liveConnections,0);
  releaseMeta();
  await page.frameLocator('iframe[data-preview-view="bar"]').locator('.balance-left').filter({hasText:'0'}).waitFor();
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
  assert.equal(await page.locator('#copy-bar-url').isEnabled(), true);
  assert.equal(await page.locator('#copy-votes-url').isEnabled(), true);
  assert.equal(await page.locator('#widget-url').textContent(), host.baseUrl+'/widget?view=profiles');

  releaseState();
  metaResolvers.splice(0).forEach(resolve => resolve());
  for (const [selector, view] of [['#widget-url', 'profiles'], ['#bar-widget-url', 'bar'], ['#votes-widget-url', 'votes']]) {
    await page.locator(selector).filter({ hasText: host.baseUrl + '/widget?view=' + view }).waitFor();
  }
  assert.equal(await page.locator('#copy-bar-url').isEnabled(), true);
  assert.equal(await page.locator('#copy-votes-url').isEnabled(), true);
});
