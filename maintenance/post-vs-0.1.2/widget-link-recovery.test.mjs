import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createLauncherServer } from '../src/server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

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
