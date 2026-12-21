import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const [source, css, arenaCss] = await Promise.all([
  readFile(new URL('../web/tournament-ask-art.mjs', import.meta.url), 'utf8'),
  readFile(new URL('../web/tournament-ask.css', import.meta.url), 'utf8'),
  readFile(new URL('../web/tournament.css', import.meta.url), 'utf8'),
]);
const moduleUrl = 'data:text/javascript;base64,' + Buffer.from(source).toString('base64');

// A deliberately offline stage: no server, LIVE, game engine or settings writes.
const fixture = `<!doctype html><meta charset="utf-8"><style>
  *{box-sizing:border-box}body{margin:0;background:#1b1520;padding:20px}
  .tournament-stage{width:900px!important}.portrait-test{width:100%;height:100%;background:#bd8da7}
</style><main class="tournament-stage ask-mode"><div class="tournament-card">
  <section class="tournament-lobby" id="lobby">
    <div class="lobby-title-group"><h2>AŞK TURNUVASI</h2></div>
    <div class="tournament-slots">${Array.from({ length: 8 }, (_, i) => `<div class="lobby-slot has-entrant"><div class="lobby-face"><span class="portrait-test"></span></div><b class="lobby-seat-index">${i + 1}</b></div>`).join('')}</div>
  </section>
  <section class="tournament-fight" id="fight" hidden>
    <div class="fight-title"><b>YARI FİNAL</b><strong>01 / 03</strong></div>
    <div class="fighters"><div class="fighter t-left"><div class="fighter-photo"><div class="portrait-test"></div></div></div><div class="fighter t-right"><div class="fighter-photo"><div class="portrait-test"></div></div></div></div>
    <div class="fight-center"><b class="fight-vs">VS</b></div>
  </section>
  <section class="tournament-champion" id="champion" hidden><div class="champion-photo"><div class="portrait-test"></div></div></section>
</div></main>`;

test('Aşk SVG atmosphere and hit stay bounded, independent and disposable in Chrome', { timeout: 15000 }, async t => {
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 960, height: 760 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // Suppress all external loads, including the existing arena font. No download.
  await page.route('**/*', route => route.abort());
  await page.setContent(fixture);
  await page.addStyleTag({ content: arenaCss.replace(/@font-face\{[^}]+\}/g, '') });
  await page.addStyleTag({ content: css });
  await page.evaluate(async url => { window.ask = await import(url); }, moduleUrl);

  await t.test('one 24-item layer moves across panels without changing their classes or portraits', async () => {
    const result = await page.evaluate(() => {
      const stage = document.querySelector('main');
      const lobby = document.querySelector('#lobby');
      const fight = document.querySelector('#fight');
      const classes = [stage.className, lobby.className, fight.className];
      const faces = [...document.querySelectorAll('.portrait-test')];
      const handle = ask.ensureAskAtmosphere(lobby, true);
      const layer = lobby.querySelector('.ask-atmosphere');
      for (let i = 0; i < 200; i++) ask.ensureAskAtmosphere(lobby, true);
      const reused = ask.ensureAskAtmosphere(fight, true) === handle;
      ask.ensureAskAtmosphere(lobby, false); // late old-panel cleanup
      const survived = fight.querySelector('.ask-atmosphere') === layer;
      const count = stage.querySelectorAll('.ask-bubble').length;
      const behind = getComputedStyle(layer).zIndex;
      const pointers = getComputedStyle(layer).pointerEvents;
      const foreignClasses = [stage.className, lobby.className, fight.className];
      const originals = faces.every(face => face.isConnected);
      fight.removeChild(layer); // a renderer replacing a panel can detach our node
      ask.ensureAskAtmosphere(fight, true);
      const repaired = fight.querySelector('.ask-atmosphere') === layer;
      handle.destroy(); handle.destroy();
      return { reused, survived, count, behind, pointers, originals, repaired, classes, foreignClasses,
        remaining: stage.querySelectorAll('.ask-atmosphere').length };
    });
    assert.equal(result.reused, true); assert.equal(result.survived, true);
    assert.equal(result.count, 24); assert.equal(result.behind, '-1');
    assert.equal(result.pointers, 'none'); assert.equal(result.originals, true);
    assert.equal(result.repaired, true); assert.equal(result.remaining, 0);
    assert.deepEqual(result.classes, result.foreignClasses);
  });

  await t.test('hit spam replaces one hit, cancellation and CSS end remove it, no-theme is a no-op', async () => {
    const result = await page.evaluate(() => {
      const fight = document.querySelector('#fight');
      document.querySelector('#lobby').hidden = true;
      fight.hidden = false;
      for (let i = 0; i < 100; i++) ask.renderAskHit(fight, { side: i % 2 ? 'left' : 'right', strength: 99 });
      const hit = fight.querySelector('.ask-hit');
      const count = document.querySelectorAll('.ask-hit').length;
      const fragments = hit.querySelectorAll('.ask-hit-fragment').length;
      hit.firstElementChild.dispatchEvent(new Event('animationend', { bubbles: true }));
      const childDidNotCancel = hit.isConnected;
      hit.dispatchEvent(new Event('animationend', { bubbles: true }));
      const rootDidCancel = !hit.isConnected;
      const cancel = ask.renderAskHit(fight, { strength: NaN });
      cancel(); cancel();
      const cancelled = fight.querySelectorAll('.ask-hit').length === 0;
      document.querySelector('main').classList.remove('ask-mode');
      ask.renderAskHit(fight, {});
      const inactive = fight.querySelectorAll('.ask-hit').length === 0;
      document.querySelector('main').classList.add('ask-mode');
      ask.renderAskHit(fight, { side: 'invalid' });
      const invalid = fight.querySelectorAll('.ask-hit').length === 0;
      ask.renderAskHit(fight, { side: 'right' });
      return { count, fragments, childDidNotCancel, rootDidCancel, cancelled, inactive, invalid };
    });
    assert.equal(result.count, 1); assert.ok(result.fragments <= 18);
    for (const key of ['childDidNotCancel', 'rootDidCancel', 'cancelled', 'inactive', 'invalid']) assert.equal(result[key], true, key);
    await page.waitForFunction(() => !document.querySelector('.ask-hit'));
    // No CSS case: the timeout is still responsible for cleanup.
    await page.evaluate(() => {
      for (const style of document.querySelectorAll('style')) style.remove();
      ask.renderAskHit(document.querySelector('#fight'), { side: 'left' });
    });
    await page.waitForFunction(() => !document.querySelector('.ask-hit'));
    await page.addStyleTag({ content: arenaCss.replace(/@font-face\{[^}]+\}/g, '') });
    await page.addStyleTag({ content: css });
  });

  await t.test('reduced motion is static and short; disabling clears transient work; selectors are scoped', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const result = await page.evaluate(() => {
      const fight = document.querySelector('#fight');
      ask.ensureAskAtmosphere(fight, true);
      const bubbles = [...fight.querySelectorAll('.ask-bubble')];
      ask.renderAskHit(fight, { strength: 3 });
      const hit = fight.querySelector('.ask-hit');
      const reduced = hit.dataset.reduced;
      const moving = bubbles.some(bubble => getComputedStyle(bubble).animationName !== 'none');
      const visible = bubbles.filter(bubble => getComputedStyle(bubble).display !== 'none').length;
      const fragments = hit.querySelectorAll('.ask-hit-fragment').length;
      ask.ensureAskAtmosphere(fight, false);
      const remaining = fight.querySelectorAll('.ask-atmosphere,.ask-hit').length;
      const unscoped = [];
      const walk = rules => {
        for (const rule of rules) {
          // :is() commas are inside a selector, not separate unscoped rules.
          const selectors = rule.selectorText?.replace(/:is\([^)]*\)/g, ':is(*)').split(',');
          if (selectors && !selectors.every(selector => selector.includes('.ask-mode'))) unscoped.push(rule.selectorText);
          if (rule.cssRules && rule.constructor.name !== 'CSSKeyframesRule') walk(rule.cssRules);
        }
      };
      walk(document.styleSheets[document.styleSheets.length - 1].cssRules);
      return { reduced, moving, visible, fragments, remaining, unscoped };
    });
    assert.equal(result.reduced, 'true'); assert.equal(result.moving, false);
    assert.equal(result.visible, 6); assert.equal(result.fragments, 0);
    assert.equal(result.remaining, 0); assert.deepEqual(result.unscoped, []);
  });
  assert.deepEqual(errors, []);
});
