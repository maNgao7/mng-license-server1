import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import WebSocket from 'ws';

const source = fileURLToPath(new URL('../', import.meta.url));
const runtime = process.env.MNG_TEST_RUNTIME_ROOT ? path.resolve(process.env.MNG_TEST_RUNTIME_ROOT) : source;
const workspace = [process.env.MNG_TEST_WORKSPACE, path.resolve(source, '../../../../..'), path.resolve(source, '../..')]
  .filter(Boolean).find(root => fs.existsSync(path.join(root, 'outputs/widget-split-launcher-compat-8.0.5/tests/fixtures/native-game-widget/background.mp4')));
const { chromium } = createRequire(import.meta.url)('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(probe, label) {
  for (let i = 0; i < 150; i++) { if (await probe()) return; await delay(40); }
  throw new Error('Timed out: ' + label);
}

test('actual shared-library API and visible picker frames work before hover; split previews remain independent', { timeout: 30000 }, async t => {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'vs-background-preview-'));
  let child, browser, socket, logs = '';
  t.after(async () => {
    try {
      if (browser) await browser.close();
      socket?.terminate();
      if (child && child.exitCode === null) { const exit = once(child, 'exit'); child.kill(); await exit; }
    } finally {
      assert.equal(path.dirname(temp), path.resolve(os.tmpdir()));
      assert.ok(path.basename(temp).startsWith('vs-background-preview-'));
      fs.rmSync(temp, { recursive: true, force: true });
    }
  });
  const backgrounds = path.join(temp, 'backgrounds');
  fs.mkdirSync(path.join(backgrounds, 'thumbs'), { recursive: true });
  const clip = path.join(workspace, 'outputs/widget-split-launcher-compat-8.0.5/tests/fixtures/native-game-widget/background.mp4');
  const names = ['bg01', 'broken-poster', 'no-poster', ...Array.from({ length: 64 }, (_, i) => 'zz-' + String(i + 1).padStart(2, '0'))];
  for (const name of names) fs.copyFileSync(clip, path.join(backgrounds, name + '.mp4'));
  // bg01 has a bundled poster but none in the shared library. A shared poster
  // with invalid image bytes must fall back to an actual video frame.
  fs.writeFileSync(path.join(backgrounds, 'thumbs/broken-poster.jpg'), 'invalid image fixture');
  const reservation = net.createServer();
  await new Promise(resolve => reservation.listen(0, '127.0.0.1', resolve));
  const port = reservation.address().port;
  await new Promise(resolve => reservation.close(resolve));
  const base = 'http://127.0.0.1:' + port;
  const env = {};
  for (const key of ['SystemRoot', 'WINDIR', 'PATH', 'PATHEXT', 'TEMP', 'TMP'])
    if (process.env[key] !== undefined) env[key] = process.env[key];
  Object.assign(env, { PORT: String(port), MNG_GAME_DATA_DIR: path.join(temp, 'data'),
    MNG_BACKGROUNDS_DIR: backgrounds, MNG_PROFILE_LOOKUP: '0',
    MNG_WIDGET_PORT: '', MNG_WIDGET_ACCESS_KEY: '',
    MNG_SHARED_LIVE_URL: 'http://127.0.0.1:1', MNG_SHARED_LIVE_TOKEN: 'offline-test-only' });
  child = spawn(process.execPath, ['server.js'], { cwd: runtime, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { logs = (logs + chunk).slice(-12000); });
  await until(async () => {
    if (child.exitCode !== null) throw new Error('Server exited: ' + logs);
    try { return (await fetch(base + '/api/backgrounds')).ok; } catch { return false; }
  }, 'actual server startup');
  const catalog = await (await fetch(base + '/api/backgrounds')).json();
  assert.equal(catalog.length, 67);
  assert.equal(catalog.find(row => row.dosya.endsWith('/bg01.mp4')).thumb, 'assets/backgrounds/thumbs/bg01.jpg');
  const poster = await fetch(base + '/assets/backgrounds/thumbs/bg01.jpg');
  assert.equal(poster.status, 200);
  assert.match(poster.headers.get('content-type'), /image\/jpeg/);
  const partial = await fetch(base + '/assets/backgrounds/no-poster.mp4', { headers: { Range: 'bytes=0-127' } });
  assert.equal(partial.status, 206);
  assert.equal((await partial.arrayBuffer()).byteLength, 128);

  browser = await chromium.launch({ headless: true, executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  const context = await browser.newContext({ viewport: { width: 1300, height: 1000 } });
  await context.route('**/*', route => new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort());
  const page = await context.newPage(), errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(base);
  await page.locator('#splitChooseBackground').click();
  await page.locator('#bgPickerPanel').waitFor({ state: 'visible' });
  const cards = page.locator('#bgPickerGrid .bg-picker-item');
  assert.equal(await cards.count(), 68);
  // No hover: posters load at panel opening and no-poster/broken-poster cards
  // decode a muted first frame rather than attempting to load an MP4 as IMG.
  await page.waitForFunction(() => {
    const media = [...document.querySelectorAll('#bgPickerGrid .bg-picker-item:not(:first-child) img, #bgPickerGrid .bg-picker-item video')];
    return media.length === 67 && media.every(node => node.tagName === 'IMG'
      ? node.complete && node.naturalWidth > 0 : node.readyState >= 2 && node.videoWidth > 0);
  });
  assert.equal(await cards.nth(1).locator('img').count(), 1);
  assert.equal(await cards.nth(2).locator('video').count(), 1);
  assert.equal(await cards.nth(3).locator('video').count(), 1);
  const rows = await cards.evaluateAll(nodes => nodes.slice(0, 9).map(node => {
    const box = node.getBoundingClientRect();
    return { top: box.top, bottom: box.bottom, width: box.width, height: box.height };
  }));
  for (let i = 0; i < rows.length; i++) {
    assert.ok(Math.abs(rows[i].width / rows[i].height - 16 / 9) < .1, 'each thumbnail keeps its 16:9 box');
    if (i >= 3) assert.ok(rows[i].top >= rows[i - 3].bottom, 'full catalog rows must not overlap or intercept other cards');
  }
  for (const video of await page.locator('#bgPickerGrid video').all()) {
    assert.equal(await video.evaluate(node => node.muted), true);
    assert.equal(await video.getAttribute('preload'), 'auto');
    assert.ok(await video.evaluate(node => node.paused), 'picker does not autoplay audio/video');
  }
  socket = new WebSocket(base.replace('http:', 'ws:'));
  await once(socket, 'open');
  const image = 'data:image/png;base64,' + fs.readFileSync(path.join(source, 'public/assets/tikmng-logo.png')).toString('base64');
  for (const side of ['left', 'right']) socket.send(JSON.stringify({ type: 'battle-assign', side,
    username: 'offline_' + side, photoUser: 'offline_' + side, photoUrl: image }));
  await cards.nth(3).click();
  const profiles = page.frames().find(frame => frame.url().includes('widget-split.html?view=profiles'));
  const bar = page.frames().find(frame => frame.url().includes('widget-split.html?view=bar'));
  assert.ok(profiles && bar);
  await profiles.waitForFunction(() => {
    const video = document.getElementById('bg');
    return video.classList.contains('active') && video.readyState >= 2 && video.videoWidth > 0;
  });
  assert.equal(await profiles.locator('.player:visible').count(), 2);
  assert.equal(await bar.locator('#bg').isVisible(), false);
  assert.equal(await bar.locator('.player:visible').count(), 0);
  assert.equal(await bar.locator('#leftBarCount').innerText(), '0');
  assert.equal(await bar.locator('#rightBarCount').innerText(), '0');
  async function visibleWidget(widget, view) {
    assert.equal(await widget.locator('body').getAttribute('data-split-view'), view);
    if (view === 'profiles') {
      await widget.waitForFunction(() => [...document.querySelectorAll('.avatar')]
        .every(image => image.complete && image.naturalWidth > 0));
      assert.equal(await widget.locator('.player:visible').count(), 2);
      assert.equal(await widget.locator('#timer').isVisible(), true);
      assert.match(await widget.locator('#timer').innerText(), /^\d+:\d{2}$/);
      const boxes = await Promise.all(['#leftAvatar', '#timer', '#rightAvatar']
        .map(selector => widget.locator(selector).boundingBox()));
      assert.ok(boxes.every(box => box && box.width > 0 && box.height > 0));
      assert.ok(boxes[0].x + boxes[0].width <= boxes[1].x
        && boxes[1].x + boxes[1].width <= boxes[2].x, 'timer stays between the rendered profiles');
    } else {
      await widget.waitForFunction(() => ['leftBarGift', 'rightBarGift'].every(id => {
        const image = document.getElementById(id);
        return image.complete && image.naturalWidth > 0;
      }));
      for (const selector of ['#leftBarGift', '#rightBarGift', '#leftBarCount', '#rightBarCount', '.power'])
        assert.equal(await widget.locator(selector).isVisible(), true, selector);
      assert.equal(await widget.locator('.player:visible').count(), 0);
      assert.equal(await widget.locator('#bg').isVisible(), false);
    }
  }
  await visibleWidget(profiles, 'profiles');
  await visibleWidget(bar, 'bar');
  // The same two documents must also render as standalone Browser Sources,
  // with their view identities preserved rather than a combined fallback.
  for (const view of ['profiles', 'bar']) {
    const direct = await context.newPage();
    direct.on('pageerror', error => errors.push(error.message));
    const response = await direct.goto(base + '/widget-split.html?view=' + view);
    assert.equal(response.status(), 200);
    await visibleWidget(direct, view);
    assert.equal(new URL(direct.url()).searchParams.get('view'), view);
    await direct.close();
  }
  assert.deepEqual(errors, []);
});
