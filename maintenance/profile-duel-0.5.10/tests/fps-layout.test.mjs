import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { createLauncherServer } from '../src/server.mjs';
const { chromium } = createRequire(import.meta.url)('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const chrome = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
// An existing gift icon is a decoded-image fixture, not a real profile photograph.
const fixture = fs.readFileSync(new URL('../web/gifts/5655.png', import.meta.url));

test('normal picker and Start render centered portrait/FPS rows with serialized identities and replay-safe scoring', async t => {
  let receive;
  const server = await createLauncherServer({
    channel: 'host', autoSelectOwner: false,
    subscribeSharedEvents: listener => { receive = listener; return () => {}; },
    getCachedProfile: username => ({ username, avatarUrl: `./api/portrait?username=${username}&v=512` }),
    getParticipants: () => ['alice', 'bob'].map(username => ({ username, nickname: `Name ${username}`, commented: true })),
    getPortrait: () => fixture,
  });
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  t.after(() => browser.close());
  const control = await browser.newPage({ viewport: { width: 1100, height: 760 } });
  const errors = [];
  control.on('pageerror', error => errors.push(error.message));
  await control.goto(server.controlUrl);
  const frame = control.frameLocator('.preview-frame iframe');
  for (const [side, username] of [['Sol', 'alice'], ['Sağ', 'bob']]) {
    await frame.locator(`[aria-label="${side} oyuncu seç"]`).click();
    await control.locator('[data-group="chat"]').click();
    await control.locator(`[data-person="${username}"]`).click();
  }
  await frame.locator('#right-handle').filter({ hasText: '@bob' }).waitFor();
  await control.waitForFunction(() => document.querySelector('#opponent-name').value === 'bob');
  assert.equal(server.getBroadcastState().phase, 'idle');
  await control.locator('#duration').fill('10');
  const startedResponse = control.waitForResponse(r => r.url().includes('/api/live/start'));
  await control.locator('#start-round').click();
  await startedResponse;
  assert.equal(server.getBroadcastState().durationSeconds, 10);
  await frame.locator('.duel-stage[data-phase="running"]').waitFor();
  const live = { source: 'live', channel: 'host' };
  const gift = { username: 'alice', eventId: 'fps-replay', giftId: '5655', coins: 1234 };
  receive('gift', gift, live); receive('gift', gift, live);
  receive('gift', { ...gift, eventId: 'fps-other-room' }, { ...live, channel: 'foreign' });
  assert.deepEqual(server.getBroadcastState().scores, { left: 1234, right: 0 });
  const serialized = await fetch(`${server.baseUrl}/api/state`).then(r => r.json());
  assert.equal(serialized.owner.username, 'alice');
  assert.match(serialized.opponent.avatarUrl, /username=bob&v=512$/);
  fs.mkdirSync(new URL('./artifacts/', import.meta.url), { recursive: true });
  await control.screenshot({ path: new URL('./artifacts/fps-control-running.png', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1') });
  for (const [width, height] of [[1280, 720], [960, 250], [390, 780], [320, 180]]) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(server.widgetUrl);
    await page.waitForFunction(() => [...document.querySelectorAll('.duelist .portrait')].every(i => !i.hidden && i.complete && i.naturalWidth > 0));
    await page.waitForFunction(() => document.querySelector('#left-score').textContent === '1234');
    const geometry = await page.evaluate(() => {
      const rect = node => node.getBoundingClientRect();
      const stage = rect(document.querySelector('.duel-stage'));
      return { centered: Math.abs(stage.x + stage.width / 2 - innerWidth / 2) < 1, width: stage.width,
        fits: stage.top >= 0 && stage.bottom <= innerHeight,
        rows: [...document.querySelectorAll('.player-caption')].map(row => {
          const box = rect(row), handle = rect(row.querySelector('.user-handle')), fps = rect(row.querySelector('.fps-received'));
          return { text: row.querySelector('.user-handle').textContent, label: row.querySelector('.score-label').textContent,
            sameRow: Math.abs(handle.top - fps.top) <= 1, separated: handle.right <= fps.left,
            fits: fps.right <= box.right + 1, height: box.height,
            numberSize: parseFloat(getComputedStyle(row.querySelector('.score')).fontSize),
            labelVisible: rect(row.querySelector('.score-label')).width >= 15 };
        }) };
    });
    assert.ok(geometry.centered && geometry.fits && geometry.width <= 432, JSON.stringify(geometry));
    assert.deepEqual(geometry.rows.map(r => r.text), ['@alice', '@bob']);
    assert.ok(geometry.rows.every(r => r.label === 'FPS' && r.sameRow && r.separated && r.fits && r.height <= 22 && r.numberSize <= 12 && r.labelVisible), JSON.stringify(geometry));
    await page.screenshot({ path: new URL(`./artifacts/fps-widget-${width}x${height}.png`, import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'), omitBackground: true });
    await page.close();
  }
  await frame.locator('.duel-stage[data-phase="finished"]').waitFor({ timeout: 15000 });
  await control.locator('#reset-round').click();
  await frame.locator('.duel-stage[data-phase="idle"]').waitFor();
  assert.deepEqual(server.getBroadcastState().scores, { left: 0, right: 0 });
  assert.equal(server.getBroadcastState().opponent, null);
  assert.deepEqual(errors, []);
});

test('relay portraits recover from transient errors, stop after four retries, and cancel retries on identity change', async t => {
  const server = await createLauncherServer({ channel: 'host', subscribeSharedEvents: () => () => {} });
  t.after(() => server.close());
  const browser = await chromium.launch({ executablePath: chrome, headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.clock.install();
  await page.route('**/widget.mjs', route => route.fulfill({ contentType: 'text/javascript',
    body: "import { mountDuelWidget } from './widget-view.mjs'; window.view = mountDuelWidget(document, { localPortraits: false });" }));
  const counts = { transient: 0, missing: 0 };
  await page.route('**/widget/gift-assets/*.png*', route => {
    const name = route.request().url().includes('transient') ? 'transient' : 'missing';
    counts[name]++;
    return route.fulfill(counts[name] > 1 && name === 'transient' ? { status: 200, contentType: 'image/png', body: fixture } : { status: 503, body: '' });
  });
  await page.goto(server.widgetUrl);
  await page.waitForFunction(() => !!window.view);
  const render = name => page.evaluate(name => window.view.render({ phase: 'idle', owner: { username: name, avatarUrl: `/widget/gift-assets/${name}.png` } }), name);
  let response = page.waitForResponse(r => r.url().includes('/transient.png'));
  await render('transient'); await response;
  await page.waitForFunction(() => document.querySelector('#left-avatar').hidden);
  response = page.waitForResponse(r => r.url().includes('/transient.png?retry=1'));
  await page.clock.runFor(2600); await response;
  await page.waitForFunction(() => !document.querySelector('#left-avatar').hidden && document.querySelector('#left-avatar').naturalWidth > 0);
  assert.equal(counts.transient, 2);
  response = page.waitForResponse(r => r.url().endsWith('/missing.png'));
  await render('missing'); await response;
  await page.waitForFunction(() => document.querySelector('#left-avatar').hidden);
  for (let i = 1; i <= 4; i++) {
    response = page.waitForResponse(r => r.url().endsWith(`/missing.png?retry=${i}`));
    await page.clock.runFor(2600); await response;
    await page.waitForTimeout(30);
  }
  await page.clock.runFor(30000);
  assert.equal(counts.missing, 5, 'one initial request plus four retries, then stop');
  assert.equal(await page.locator('#left-fallback').isVisible(), true);
  assert.equal(await page.locator('#left-handle').textContent(), '@missing');
  await page.evaluate(() => window.view.render({ phase: 'idle', owner: { username: 'changed', avatarUrl: '/widget/gift-assets/missing.png?v=2' } }));
  await page.waitForTimeout(50);
  const before = counts.missing;
  await render('transient');
  await page.waitForFunction(() => !document.querySelector('#left-avatar').hidden);
  await page.clock.runFor(10000);
  assert.equal(counts.missing, before, 'old portrait retry canceled when selected identity changes');
  await page.evaluate(() => window.view.destroy());
});
