import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

// Exercise the actual CSS and effects module without a server bundle or scoring.
test('profile claw contact is directional, bounded, deduplicated and motion-safe', async t => {
  const styles = await Promise.all(['styles.css', 'post-styles.css', 'post-arena-effects.css']
    .map(file => fs.readFile(new URL('../web/' + file, import.meta.url), 'utf8')));
  const source = await fs.readFile(new URL('../web/post-arena-effects.mjs', import.meta.url), 'utf8');
  const browser = await chromium.launch({ executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe', headless:true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport:{ width:1280, height:720 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('http://arena-check.test/**', route => {
    if (route.request().url().endsWith('/effects.mjs')) return route.fulfill({ contentType:'text/javascript', body:source });
    return route.fulfill({ contentType:'text/html; charset=utf-8', body:`<!doctype html><html><head><meta charset="utf-8"><style>${styles.join('\n')}</style></head>
      <body class="widget-page post-page view-profiles"><main class="duel-stage" data-broadcast-view="profiles">
      ${['left','right'].map(side => `<section class="duelist duelist-${side}" data-has-profile>
        <header class="post-header"><strong class="post-username">${side} post</strong></header>
        <div class="portrait-wrap" style="background:${side === 'left' ? '#e0e9ef' : '#253141'}"></div>
        <footer class="post-footer">Gönderi VS</footer></section>`).join('')}
      <section class="versus-column"><time id="timer">00:30</time></section></main></body></html>` });
  });
  await page.goto('http://arena-check.test/');
  await page.evaluate(async () => {
    const { createPostArenaEffects } = await import('/effects.mjs');
    window.contacts = 0;
    window.stage = document.querySelector('.duel-stage');
    window.effects = createPostArenaEffects(stage, () => window.contacts++);
    window.snapshot = { phase:'running', owner:{}, opponent:{}, postArena:{ roundId:1, startedAt:Date.now()-2000, impact:null } };
    window.render = () => effects.render({ ...snapshot, time:Date.now() });
    window.hit = (sequence, side) => {
      snapshot.postArena.impact = { sequence, side, at:Date.now() };
      render();
    };
    render();
  });
  const nodeCount = await page.locator('.post-arena-effects *').count();
  assert.equal(nodeCount, 4);
  const backdrop = await page.locator('.duel-stage').evaluate(node => getComputedStyle(node).backgroundImage);
  assert.notEqual(backdrop, 'none');
  // Background rules never apply to either of the existing bar modes.
  for (const mode of ['bar', 'votes']) {
    await page.evaluate(mode => { document.body.className = 'widget-page post-page view-' + mode; stage.dataset.broadcastView = 'bar'; }, mode);
    assert.equal(await page.locator('.duel-stage').evaluate(node => getComputedStyle(node,'::before').content), 'none');
  }
  await page.evaluate(() => { document.body.className = 'widget-page post-page view-profiles'; stage.dataset.broadcastView = 'profiles'; });
  for (const [sequence, side] of [[1,'left'], [2,'right']]) {
    await page.evaluate(({sequence,side}) => hit(sequence,side), {sequence,side});
    await page.waitForFunction(sequence => contacts === sequence, sequence);
    const geometry = await page.evaluate(side => {
      const target = stage.querySelector('.duelist-' + (side === 'left' ? 'right' : 'left'));
      const recoil = target.getAnimations()[0];
      recoil.pause(); recoil.currentTime = 220;
      const flash = stage.querySelector('.post-arena-flash').getBoundingClientRect();
      const portrait = target.querySelector('.portrait-wrap').getBoundingClientRect();
      return { recoil:parseFloat(getComputedStyle(target).translate), x:flash.x+flash.width/2, y:flash.y+flash.height/2,
        width:flash.width, portrait:{ left:portrait.left, right:portrait.right, top:portrait.top, bottom:portrait.bottom } };
    }, side);
    assert.ok(side === 'left' ? geometry.recoil > 8 : geometry.recoil < -8);
    assert.ok(geometry.x > geometry.portrait.left && geometry.x < geometry.portrait.right);
    assert.ok(geometry.y > geometry.portrait.top && geometry.y < geometry.portrait.bottom);
    assert.ok(geometry.width <= 192);
    if (side === 'right') {
      await fs.mkdir(new URL('../.checks/', import.meta.url), {recursive:true});
      await page.screenshot({path:new URL('../.checks/post-arena-profile-hit.png', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/,'$1')});
    }
    await page.evaluate(() => { for(let i=0;i<25;i++) render(); });
    assert.equal(await page.evaluate(() => contacts), sequence, 'repeated snapshots must not replay contact');
    await page.locator('[data-post-arena-attack]').waitFor({state:'detached'});
  }
  // Bursts keep a single pending impact and a fixed overlay, without emitters.
  await page.evaluate(() => { for(let n=3;n<=100;n++) hit(n,n%2?'left':'right'); });
  assert.equal(await page.locator('.post-arena-effects *').count(), nodeCount);
  assert.ok(await page.evaluate(() => stage.getAnimations({subtree:true}).length) <= 3);
  await page.evaluate(() => { snapshot.phase = 'paused'; render(); });
  assert.equal(await page.locator('[data-post-arena-attack],[data-post-arena-hit]').count(), 0);
  await page.emulateMedia({reducedMotion:'reduce'});
  // Let the media-query change listener finish clearing the previous strike.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  const beforeReduced = await page.evaluate(() => contacts);
  await page.evaluate(() => { snapshot.phase='running'; hit(101,'left'); });
  await page.waitForFunction(before => contacts > before, beforeReduced);
  assert.equal(await page.locator('[data-post-arena-attack],[data-post-arena-hit]').count(), 0);
  assert.deepEqual(await page.locator('.duelist').evaluateAll(nodes => nodes.map(node => getComputedStyle(node).translate)), ['none','none']);
  await page.evaluate(() => { stage.setAttribute('data-post-hero',''); render(); });
  assert.equal(await page.locator('.post-arena-effects').isVisible(), false);
  await page.evaluate(() => { effects.destroy(); });
  assert.equal(await page.locator('.post-arena-effects').count(), 0);
  assert.deepEqual(errors, []);
});
