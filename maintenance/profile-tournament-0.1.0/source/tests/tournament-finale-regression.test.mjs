import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createLauncherServer } from '../src/server.mjs';
const require = createRequire(import.meta.url);

test('Santa and cowboy KO finish before the persistent champion panel, including recovered results', { timeout: 20000 }, async t => {
  const host = await createLauncherServer({ port: 0, channel: 'final_fixture', autoSelectOwner: false,
    desktopMode: 'tournament', standaloneDesktop: true,
    subscribeSharedEvents() { return () => {}; } });
  t.after(() => host.close());
  const { chromium } = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1000, height: 760 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // Mount the real renderer with an offline feed; no real account or settings.
  await page.route('**/widget.mjs', route => route.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.goto(host.widgetUrl + '?view=tournament');
  await page.evaluate(async () => {
    document.body.classList.add('tournament-view');
    const { mountTournamentWidget } = await import('./tournament-widget.mjs');
    window.finalFixture = mountTournamentWidget(document, { connect: false });
  });
  const left = { username: 'left', avatarUrl: '/brand-logo.png' };
  const right = { username: 'right', avatarUrl: '/brand-logo.png' };
  for (const style of ['santa', 'duel']) for (const side of ['left', 'right']) {
    const winner = side === 'left' ? left : right;
    const loser = side === 'left' ? right : left;
    const state = { owner: 'fixture', phase: 'fighting', capacity: 2, bracketCount: 2, roundIndex: 0, matchesLeft: 1,
      roundTitle: 'BÜYÜK FİNAL', holidayMode: style === 'santa', entrants: [], eliminated: [],
      currentMatch: { id: style + side, left, right, startsAt: 10000, hp: { left: 100, right: 100 } } };
    await page.evaluate(state => window.finalFixture.render(state), state);
    const ko = { ...state, phase: 'ko', champion: winner,
      lastKO: { at: 20000, final: true, winner, loser, champion: winner, style, reason: 'knockout' } };
    await page.evaluate(state => window.finalFixture.render(state), ko);
    await page.locator('#tournament-fight[data-ko-style=' + style + ']').waitFor();
    assert.equal(await page.locator('#tournament-champion').isVisible(), false);
    const finale = page.locator(style === 'santa' ? '.holiday-finale' : '#western-finale');
    assert.equal(await finale.isVisible(), true);
    assert.equal(await page.locator('#fighter-' + side).getAttribute('data-result'), 'winner');
    assert.equal(await page.locator('#tournament-fight').getAttribute('data-losing-side'), side === 'left' ? 'right' : 'left');
    const image = page.locator(style === 'santa' ? '.holiday-sleigh-winner img' : '#western-champion-avatar');
    await image.waitFor();
    await image.evaluate(async node => { await node.decode(); });
    // Sample the actual CSS timeline and verify a profile refresh cannot restart it.
    const timeline = await finale.evaluate(node => {
      const animations = node.getAnimations({ subtree: true });
      const finite = animations.filter(animation => Number.isFinite(animation.effect.getComputedTiming().endTime));
      for (const animation of finite) { animation.pause(); animation.currentTime = 1900; }
      return { count: finite.length, end: Math.max(...finite.map(animation => animation.effect.getComputedTiming().endTime)) };
    });
    assert.ok(timeline.count > 0);
    assert.ok(timeline.end <= 3000, style + ' must fit the engine KO window');
    await page.evaluate(state => window.finalFixture.render(structuredClone(state)), ko);
    assert.equal(await finale.evaluate(node => node.getAnimations({ subtree: true })
      .filter(animation => Number.isFinite(animation.effect.getComputedTiming().endTime))
      .every(animation => animation.currentTime === 1900)), true);
    assert.equal(await image.isVisible(), true);
    if (process.env.FINAL_QA_DIR && side === 'left') {
      await page.screenshot({ path: process.env.FINAL_QA_DIR + '/' + style + '-final.png' });
    }
    await page.evaluate(state => window.finalFixture.render({ ...state, phase: 'champion', currentMatch: null, lastKO: null }), ko);
    await page.locator('#tournament-champion').waitFor();
    assert.equal(await finale.isVisible(), false);
    assert.equal(await page.locator('#tournament-fight').isVisible(), false);
  }
  await page.evaluate(() => window.finalFixture.destroy());
  assert.deepEqual(errors, []);
});

test('rehearsal gifts share match HP and normal hits, with a seven-second shield and complete finals', { timeout: 15000 }, async t => {
  const host = await createLauncherServer({ port: 0, channel: 'rehearsal_fixture', autoSelectOwner: false,
    desktopMode: 'tournament', standaloneDesktop: true, subscribeSharedEvents() { return () => {}; } });
  t.after(() => host.close());
  const { chromium } = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
    args: ['--autoplay-policy=no-user-gesture-required'] });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1000, height: 760 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.install();
  await page.route('**/widget.mjs', route => route.fulfill({ contentType: 'text/javascript', body: '' }));
  await page.goto(host.widgetUrl + '?view=tournament');
  await page.evaluate(async () => {
    document.body.classList.add('tournament-view');
    const { mountTournamentWidget } = await import('./tournament-widget.mjs');
    const { mountTournamentRehearsal } = await import('./tournament-rehearsal.mjs');
    window.finalFixture = mountTournamentWidget(document, { connect: false, onRender: state => { window.demoFrame = structuredClone(state); } });
    window.demo = mountTournamentRehearsal(document, window.finalFixture);
  });
  const click = name => page.getByRole('button', { name, exact: true }).click({ force: true });
  const frame = () => page.evaluate(() => window.demoFrame);
  await click('P2 hediyesi (+3)');
  await page.waitForFunction(() => window.demoFrame.currentMatch.hp.left === 97);
  let state = await frame();
  assert.deepEqual(state.giftBar.hp, state.currentMatch.hp);
  assert.equal(state.currentMatch.impact.source, 'bar');
  assert.equal(await page.locator('#fighter-left .fighter-impact').getAttribute('data-kind'), 'vote-hit');
  await page.clock.pauseAt(await page.evaluate(() => Date.now() + 100));
  await click('Kalkan');
  assert.equal((await frame()).shield.remainingMs, 7000);
  await click('P2 hediyesi (+3)');
  state = await frame();
  assert.deepEqual(state.currentMatch.hp, { left: 97, right: 4 });
  assert.deepEqual(state.giftBar.hp, state.currentMatch.hp);
  assert.deepEqual(state.currentMatch.impact.heal, { side: 'right', amount: 3 });
  await page.clock.runFor(7000);
  assert.equal((await frame()).phase, 'fighting');
  for (const label of ['Noel Baba finali', 'Kovboy finali']) {
    await click(label);
    state = await frame();
    assert.equal(state.currentMatch.hp.right, 1);
    assert.equal(state.giftBar.left + state.giftBar.right, 0);
    await page.clock.runFor(2999);
    assert.equal((await frame()).phase, 'ko');
    assert.equal(await page.locator('#tournament-champion').isVisible(), false);
    await page.clock.runFor(1);
    state = await frame();
    assert.equal(state.phase, 'champion');
    assert.equal(await page.locator('#tournament-champion').isVisible(), true);
    await click('P2 hediyesi (+3)');
    assert.deepEqual(await frame(), state, 'champion gifts cannot restart the demo or queue damage');
  }
  await page.evaluate(() => { window.demo.destroy(); window.finalFixture.destroy(); });
  assert.deepEqual(errors, []);
});

