import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createLauncherServer } from '../src/server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const sharp = require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
const { createProfileDuelOverlay } = require('./fixtures/launcher-8.0.2/lib/profile-duel-overlay.cjs');
const relayModule = process.env.PROFILE_DUEL_RELAY_MODULE;
const { publicCsp } = await import(relayModule ? pathToFileURL(relayModule) : '../../../overlay-relay.js');
const directory = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(directory, 'tests/artifacts/lions');
const portrait = fs.readFileSync(new URL('../web/gifts/5655.png', import.meta.url));
const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self'; base-uri 'none'; object-src 'none'";

async function settle(surface, leader) {
  await surface.locator(`.duel-stage[data-leader="${leader}"]`).waitFor();
  await surface.locator('.lion-rig.is-burst').waitFor({state:'hidden'});
  await surface.locator('.balance-lions').evaluate(node => {
    for (const animation of node.getAnimations({ subtree: true })) {
      animation.pause();
      animation.currentTime = 900;
    }
  });
}

async function pixels(locator) {
  const png = await locator.screenshot({ omitBackground: true });
  const { data } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let gold = 0, dark = 0, clear = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] > 30 && data[i] > 130 && data[i] > data[i + 2] * 1.5) gold++;
    if (data[i + 3] > 20 && Math.max(data[i], data[i + 1], data[i + 2]) < 60) dark++;
    if (!data[i + 3]) clear++;
  }
  return { gold, dark, clear };
}

test('full-body lions render in the actual sandboxed relay and app bar preview, with bounded leader-only VFX', async t => {
  fs.mkdirSync(output, { recursive: true });
  let receive;
  const host = await createLauncherServer({
    channel: 'lion_fixture_host', autoSelectOwner: false,
    subscribeSharedEvents: listener => { receive = listener; return () => {}; },
    getCachedProfile: username => ({ username, avatarUrl: './api/portrait?username=' + username }),
    getPortrait: () => portrait,
  });
  t.after(() => host.close());
  const overlay = createProfileDuelOverlay({ directory, host,
    getPortraitPath: () => '/widget/gift-assets/portrait-11111111-1111-4111-8111-111111111111.png' });
  const relay = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    res.setHeader('Access-Control-Allow-Origin', '*');
    if (url.pathname === '/api/widget/state') {
      res.setHeader('Content-Type', 'application/json');
      return res.end(JSON.stringify(overlay.snapshot('lion_fixture_host')));
    }
    if (url.pathname.startsWith('/widget/gift-assets/')) {
      const id = url.pathname.match(/\/(\d+)\.png$/)?.[1];
      res.setHeader('Content-Type', 'image/png');
      return res.end(id ? fs.readFileSync(path.join(directory, 'web/gifts', id + '.png')) : portrait);
    }
    res.setHeader('Content-Type', 'text/html');
    res.setHeader('Content-Security-Policy', publicCsp(csp, { inlineProfileDuelImages: true }));
    res.end(overlay.document);
  });
  await new Promise(resolve => relay.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => relay.close(resolve)));
  const relayUrl = `http://127.0.0.1:${relay.address().port}/widget/view/profile-duel?view=bar&channel=lion_fixture_host&key=fixture_read_only`;
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  t.after(() => browser.close());
  const context = await browser.newContext();
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    return url.protocol === 'data:' || ['127.0.0.1', 'localhost'].includes(url.hostname) ? route.continue() : route.abort();
  });
  const errors = [], violations = [];
  context.on('page', page => {
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (/Content Security Policy|Refused to/.test(message.text())) violations.push(message.text()); });
  });
  const control = await context.newPage();
  await control.setViewportSize({ width: 1100, height: 900 });
  await control.goto(host.controlUrl);
  const preview = control.frameLocator('iframe[data-bar-preview]');
  await preview.locator('.balance-lion').first().waitFor();
  const actual = await context.newPage();
  await actual.setViewportSize({ width: 800, height: 174 });
  await actual.goto(relayUrl);
  assert.equal(await actual.locator('.duel-stage').isVisible(), false, 'empty actual source stays empty');
  assert.equal(await preview.locator('.lion-calm:visible').count(), 2, 'empty admin preview keeps its two lions');
  await control.locator('.widget-source-bar').screenshot({ path: path.join(output, 'app-preview-idle.png') });
  const key = new URL(host.controlUrl).searchParams.get('key');
  async function post(route, body = {}) {
    const response = await fetch(`${host.baseUrl}/api/live/${route}?key=${key}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    assert.equal(response.status, 200);
    return response.json();
  }
  await post('start', { left: 'lion_fixture_host', opponent: 'lion_fixture_guest', durationSeconds: 60 });
  const gift = (eventId, giftId, coins) => receive('gift', { eventId, giftId, coins, username: 'fixture_sender', giftType: 0 }, { source: 'live', channel: 'lion_fixture_host' });
  gift('lion-left', '5655', 123);
  gift('lion-left', '5655', 123);
  assert.deepEqual(host.getBroadcastState().scores, { left: 123, right: 0 });
  await settle(actual, 'left');
  await settle(preview, 'left');
  await post('pause');
  const reports = [];
  for (const surface of [actual, preview]) {
    const fingerprint = await surface.locator('.balance-lions').evaluate(node => ({
      markup: node.innerHTML,
      bodies: node.querySelectorAll('.lion-body').length,
      puffs: node.querySelectorAll('.lion-smoke-puff').length,
      canvases: node.querySelectorAll('canvas').length,
      animations: node.getAnimations({ subtree: true }).length,
      states: [...node.querySelectorAll('.balance-lion')].map(lion => ({
        face: getComputedStyle(lion.querySelector('.lion-roar')).visibility,
        rig: getComputedStyle(lion.querySelector('.lion-rig')).transform,
        arm: getComputedStyle(lion.querySelector('.lion-arm')).transform,
        flame: getComputedStyle(lion.querySelector('.lion-fire')).opacity,
      })),
    }));
    assert.equal(fingerprint.bodies, 2); assert.equal(fingerprint.puffs, 12); assert.equal(fingerprint.canvases, 0);
    assert.ok(fingerprint.animations <= 26);
    assert.equal(fingerprint.states[0].face, 'visible'); assert.equal(fingerprint.states[1].face, 'hidden');
    assert.ok(Number(fingerprint.states[0].flame) > .5); assert.equal(fingerprint.states[1].flame, '0');
    reports.push(fingerprint);
  }
  assert.deepEqual(reports[0], reports[1], 'actual and preview have identical art, poses and VFX');
  for (const face of await actual.locator('.lion-face:visible').all()) assert.ok((await pixels(face)).gold > 70, 'approved sprite must decode through strict CSP');
  for (const body of await actual.locator('.lion-face:visible').all()) assert.ok((await pixels(body)).gold > 100, 'full body must have visible gold pixels');
  const separation=await actual.locator('.balance-lions').evaluate(n=>{const a=n.querySelector('.lion-left .lion-calm').getBoundingClientRect(),b=n.querySelector('.lion-right .lion-calm').getBoundingClientRect();return b.left-a.right;});assert.ok(separation>=8,'real animal sprites must not intersect: '+separation);
  const firePixels = await pixels(actual.locator('.lion-left .lion-fire'));
  assert.ok(firePixels.gold > 50 && firePixels.clear > 50, JSON.stringify(firePixels));
  await actual.screenshot({ path: path.join(output, 'actual-left-transparent.png'), omitBackground: true });
  await control.locator('.widget-source-bar').screenshot({ path: path.join(output, 'app-preview-left.png') });
  // Make the same local relay document readable over light capture backgrounds.
  await actual.screenshot({ path: path.join(output, 'actual-left-white.png') });
  gift('lion-right', '5269', 321);
  await settle(actual, 'right'); await settle(preview, 'right');
  await actual.screenshot({ path: path.join(output, 'actual-right-transparent.png'), omitBackground: true });
  await control.locator('.widget-source-bar').screenshot({ path: path.join(output, 'app-preview-right.png') });
  const envelope = [];
  for (const [width, height] of [[800,174],[640,110],[320,110],[320,174]]) {
    await actual.setViewportSize({ width, height }); await settle(actual, 'right');
    const bounds = await actual.locator('.balance-lions').evaluate(node => {
      const rects = [...node.querySelectorAll('.lion-body, .lion-face, .lion-fire')].map(n => n.getBoundingClientRect().toJSON());
      const ancestors = [node, node.parentElement, node.closest('.duel-stage'), document.body].map(n => getComputedStyle(n).overflow);
      return { rects, ancestors, scroll: document.documentElement.scrollWidth, width: innerWidth, height: innerHeight };
    });
    assert.ok(bounds.ancestors.every(value => value === 'visible'), JSON.stringify(bounds));
    assert.ok(bounds.rects.every(r => r.left >= 0 && r.right <= width && r.top >= 0 && r.bottom <= height), JSON.stringify(bounds));
    assert.ok(bounds.scroll <= width, 'no horizontal scrollbar');
    envelope.push({ width, height, ...bounds });
    await actual.screenshot({ path: path.join(output, `actual-right-${width}x${height}.png`), omitBackground: true });
  }
  // Pausing and reduced-motion retain the visual leader while stopping motion.
  await actual.emulateMedia({ reducedMotion: 'reduce' });
  await actual.waitForFunction(() => document.querySelector('.duel-stage').dataset.phase === 'paused');
  await actual.waitForFunction(()=>document.querySelector('.balance-lions').getAnimations({subtree:true}).length===0,null,{timeout:3000});
  assert.ok(Number(await actual.locator('.lion-right .lion-fire').evaluate(n => getComputedStyle(n).opacity)) > 0);
  await actual.screenshot({ path: path.join(output, 'actual-reduced-motion.png'), omitBackground: true });
  await actual.emulateMedia({ reducedMotion: 'no-preference' });
  gift('lion-tie', '5655', 198);
  await settle(actual, 'tie'); await settle(preview, 'tie');
  assert.deepEqual(await actual.locator('.lion-fire').evaluateAll(nodes => nodes.map(n => getComputedStyle(n).opacity)), ['0','0']);
  const before = await actual.locator('.balance-lions').evaluate(n => n.querySelectorAll('*').length);
  for (let i = 0; i < 150; i++) gift('lion-pool-' + i, i % 2 ? '5269' : '5655', 1);
  await settle(actual, 'tie');
  assert.equal(await actual.locator('.balance-lions').evaluate(n => n.querySelectorAll('*').length), before, 'gift load cannot grow the art tree');
  await post('reset');
  await actual.locator('.duel-stage[data-phase="idle"]').waitFor();
  assert.equal(await actual.locator('.balance-lions').evaluate(n => n.getAnimations({ subtree: true }).length), 0);
  assert.deepEqual(host.getBroadcastState().scores, { left: 0, right: 0 });
  await control.reload(); await control.locator('.profile-dialog:visible').count().then(n => assert.equal(n, 0));
  assert.deepEqual(errors, []); assert.deepEqual(violations, []);
  fs.writeFileSync(path.join(output, 'visual-proof.json'), JSON.stringify({
    mode: 'local synthetic only; no TikTok LIVE connection', productionPath: 'Launcher 8.0.2 single-document relay + deployed publicCsp',
    fingerprint: reports[0], firePixels, envelope, nodeCount: before, errors, violations,
  }, null, 2));
});
