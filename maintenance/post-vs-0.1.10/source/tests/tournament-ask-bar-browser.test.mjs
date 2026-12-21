import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createLauncherServer } from '../src/server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const evidence = fileURLToPath(new URL('../../../outputs/turnuva-ask-20261220/', import.meta.url));
const catalog = [
  { id: '5655', name: 'Gül', image: '/api/gift-image?id=5655', coins: 1 },
  { id: '5269', name: 'TikTok', image: '/api/gift-image?id=5269', coins: 1 },
  { id: '9991', name: 'Sol 99', image: '/api/gift-image?id=9991', coins: 99 },
  { id: '9992', name: 'Sağ 99', image: '/api/gift-image?id=9992', coins: 99 },
];

async function fixture(t, giftConfig = {}) {
  let receive, time = 10000, saved;
  const writes = [], liveCalls = [];
  const [roseImage, tiktokImage] = await Promise.all(['5655', '5269'].map(id => readFile(new URL('../web/gifts/' + id + '.png', import.meta.url))));
  const host = await createLauncherServer({
    port: 0, channel: 'ask_fixture', autoSelectOwner: false, desktopMode: 'tournament', standaloneDesktop: true,
    tournamentNow: () => time, giftConfig,
    subscribeSharedEvents(listener) { receive = listener; return () => {}; },
    getGiftCatalog: () => structuredClone(catalog),
    getGiftImage: id => ['5269', '9992'].includes(String(id)) ? tiktokImage : roseImage,
    getCachedProfile: username => ({ username, nickname: username, avatarUrl: '/brand-logo.png', avatarWidth: 512 }),
    onGiftConfig(value) { saved = structuredClone(value); writes.push(saved); },
    connectLive() { liveCalls.push('connect'); throw new Error('LIVE is outside this offline fixture'); },
    disconnectLive() { liveCalls.push('disconnect'); },
    saveAlltimeChampions() {},
  });
  t.after(() => host.close());
  const key = new URL(host.controlUrl).searchParams.get('key');
  const post = async (route, body = {}, expectedStatus = 200) => {
    const response = await fetch(host.baseUrl + '/api/tournament/' + route + '?key=' + key, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
    });
    const result = await response.json();
    assert.equal(response.status, expectedStatus, route + ': ' + JSON.stringify(result));
    return result;
  };
  return { host, key, post, writes, liveCalls, saved: () => saved,
    state: () => structuredClone(host.getBroadcastState().tournament),
    advance(ms) { time += ms; },
    gift(eventId, giftId, repeatCount) {
      receive('gift', { eventId, giftId, repeatCount, user: { uniqueId: 'offline_donor' } },
        { source: 'live', channel: 'ask_fixture', roomId: '123' });
    },
  };
}

async function waitPressed(page, id, value) {
  await page.waitForFunction(({ id, value }) => document.getElementById(id)?.getAttribute('aria-pressed') === String(value), { id, value });
}

async function geometry(page) {
  await page.waitForFunction(() => [...document.querySelectorAll('.gift-option:not([hidden]) img')]
    .length === 4 && [...document.querySelectorAll('.gift-option:not([hidden]) img')].every(image => !image.hidden && image.complete && image.naturalWidth > 0));
  return page.evaluate(() => {
    const rect = node => { const b = node.getBoundingClientRect(); return { x: b.x, y: b.y, width: b.width, height: b.height }; };
    return {
      stage: rect(document.querySelector('.tournament-gifts-stage')),
      sides: ['left', 'right'].map(side => {
        const meter = document.querySelector('[data-gift-side="' + side + '"]');
        return { side, label: rect(meter.querySelector('.fighter-choice>strong')), options: [...meter.querySelectorAll('.gift-option')].map(node => ({
          id: node.dataset.giftId, index: node.dataset.giftIndex, value: node.querySelector('.gift-value').textContent,
          icon: rect(node.querySelector('img')), number: rect(node.querySelector('.gift-value')),
          rows: getComputedStyle(node).gridTemplateRows.split(' ').map(parseFloat),
        })) };
      }),
    };
  });
}

function assertGeometry(value) {
  for (const { side, label, options } of value.sides) {
    assert.deepEqual(options.map(o => o.index), ['0', '1']);
    assert.deepEqual(options.map(o => o.value), ['1', '99']);
    assert.deepEqual(options.map(o => o.id), side === 'left' ? ['5655', '9991'] : ['5269', '9992']);
    const [first, second] = options;
    const left = side === 'left' ? first : second;
    const right = side === 'left' ? second : first;
    assert.ok(left.icon.x + left.icon.width <= label.x + .6, side + ' left gift must precede P label');
    assert.ok(right.icon.x >= label.x + label.width - .6, side + ' right gift must follow P label');
    for (const option of options) {
      assert.ok(Math.abs(option.icon.width - value.stage.width * .0445) < .65, 'icon retains 4.45cqw');
      assert.ok(Math.abs(option.icon.height - option.icon.width) < .65, 'square icon');
      assert.ok(Math.abs(option.rows[1] - value.stage.width * .0095) < .65, 'only .95cqw value row added');
      assert.ok(option.number.y >= option.icon.y + option.icon.height - .65, 'coin value below image');
    }
  }
}

test('Aşk control, two-gift persistence and local/public bar frames stay isolated from profile HP and wins', { timeout: 70000 }, async t => {
  await mkdir(evidence, { recursive: true });
  const report = { status: 'FAIL', completed: [], errors: [], externalRequests: [], evidence, live: false };
  const images = [];
  const capture = async (page, filename) => {
    const target = path.join(evidence, filename);
    await page.screenshot({ path: target }); images.push(target);
  };
  // Only in-memory callbacks above persist fixture state. No real account/settings store.
  const f = await fixture(t);
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const context = await browser.newContext();
  context.setDefaultTimeout(6500);
  await context.route('**/*', route => {
    const url = new URL(route.request().url());
    if (['http:', 'https:'].includes(url.protocol) && !['127.0.0.1', 'localhost'].includes(url.hostname)) {
      report.externalRequests.push(url.origin); return route.abort();
    }
    return route.continue();
  });
  context.on('page', page => page.on('pageerror', error => report.errors.push(error.message)));
  t.after(async () => {
    await writeFile(path.join(evidence, 'browser-result.json'), JSON.stringify({ ...report, images }, null, 2));
    await browser.close();
  });
  const control = await context.newPage();
  await control.setViewportSize({ width: 1100, height: 950 });
  await control.goto(f.host.controlUrl);
  await control.locator('#tournament-ask:enabled').waitFor();

  for (const [id, mode] of [['tournament-ask', 'askMode'], ['tournament-holiday', 'holidayMode'], ['tournament-love', 'loveMode'], ['tournament-ask', 'askMode']]) {
    await control.locator('#' + id).click();
    await waitPressed(control, id, true);
    const settings = f.saved().tournamentSettings;
    assert.deepEqual(['askMode', 'holidayMode', 'loveMode'].map(key => settings[key]),
      ['askMode', 'holidayMode', 'loveMode'].map(key => key === mode));
  }
  await control.locator('#tournament-ask').click();
  await waitPressed(control, 'tournament-ask', false);
  assert.deepEqual(['askMode', 'holidayMode', 'loveMode'].map(key => f.saved().tournamentSettings[key]), [false, false, false]);
  const beforeInvalid = f.saved();
  await f.post('settings', { askMode: true, loveMode: true }, 400);
  await f.post('settings', { askMode: 'true' }, 400);
  assert.deepEqual(f.saved(), beforeInvalid, 'invalid themes cannot write persisted settings');
  report.completed.push('normal/holiday/love/ask exclusive and validated');

  const picker = control.locator('.tournament-multi-picker');
  for (const [side, second] of [['left', '9991'], ['right', '9992']]) {
    await control.locator('[data-gift-slot="' + side + '"]').click();
    await picker.waitFor({ state: 'visible' });
    await picker.locator('[data-gift-id="' + second + '"]').click();
    assert.equal(await picker.locator('.gift-catalog-item[aria-pressed=true]').count(), 2);
    assert.equal(await picker.isVisible(), true, 'multiple choices keep picker open');
    const third = side === 'left' ? '9992' : '9991';
    await picker.locator('[data-gift-id="' + third + '"]').click();
    assert.equal(await picker.locator('.gift-catalog-item[aria-pressed=true]').count(), 2, 'third selection rejected');
    await capture(control, 'picker-' + side + '.png');
    await picker.locator('.gift-picker-done').click();
    assert.equal(await picker.isVisible(), false);
  }
  const writeCount = f.writes.length;
  await control.locator('#tournament-save-gifts').click();
  await control.locator('#tournament-gift-feedback').filter({ hasText: 'Tarafların hediyeleri kaydedildi.' }).waitFor();
  assert.equal(f.writes.length, writeCount + 1);
  const config = f.saved().tournamentSettings.giftConfig;
  assert.deepEqual(config.roseGiftIds, ['5655', '9991']);
  assert.deepEqual(config.tiktokGiftIds, ['5269', '9992']);
  assert.deepEqual(config.roseGifts.map(g => [g.id, g.coins]), [['5655', 1], ['9991', 99]]);
  assert.deepEqual(config.tiktokGifts.map(g => [g.id, g.coins]), [['5269', 1], ['9992', 99]]);
  await control.reload();
  await control.locator('[data-gift-slot=left]:enabled').waitFor();
  assert.deepEqual(await control.locator('[data-gift-slot=left] .gift-coin-value').allTextContents(), ['1', '99']);
  assert.deepEqual(await control.locator('[data-gift-slot=right] .gift-coin-value').allTextContents(), ['1', '99']);
  report.completed.push('picker max2, explicit done, saved metadata and UI reload');

  const bars = await context.newPage();
  await bars.setViewportSize({ width: 1000, height: 260 });
  await bars.goto(f.host.widgetUrl + '?view=tournament-gifts');
  const normal = await geometry(bars); assertGeometry(normal);
  report.normalGeometry = normal;
  await capture(bars, 'bars-normal.png');
  await control.locator('#tournament-ask').click();
  await waitPressed(control, 'tournament-ask', true);
  await bars.locator('.tournament-gifts-stage.ask-mode').waitFor();
  const ask = await geometry(bars); assertGeometry(ask);
  for (let side = 0; side < 2; side++) for (let index = 0; index < 2; index++) {
    assert.ok(Math.abs(ask.sides[side].options[index].icon.width - normal.sides[side].options[index].icon.width) < .65, 'theme cannot enlarge icons');
  }
  assert.equal(await bars.locator('.ask-bubble').count(), 24);
  await capture(bars, 'bars-ask.png');
  report.askGeometry = ask;

  const arena = await context.newPage();
  await arena.setViewportSize({ width: 1000, height: 760 });
  await arena.goto(f.host.widgetUrl + '?view=tournament');
  await arena.locator('.tournament-stage.ask-mode .ask-atmosphere').waitFor();
  assert.equal(await arena.locator('.ask-bubble').count(), 24);
  await capture(arena, 'arena-ask-lobby.png');
  const publicBars = await context.newPage();
  await publicBars.setViewportSize({ width: 1000, height: 260 });
  await publicBars.route('**/widget/**', route => {
    const url = new URL(route.request().url()); url.searchParams.set('key', f.key);
    return route.continue({ url: url.href });
  });
  const publicResponse = await publicBars.goto(f.host.baseUrl + '/widget/view/post-vs?view=tournament-gifts&key=' + f.key);
  assert.equal(publicResponse.status(), 200);
  const publicHTML = await publicResponse.text();
  assert.doesNotMatch(publicHTML, /<script[^>]+src=/, 'prepared public widget must be self-contained');
  await publicBars.locator('.tournament-gifts-stage.ask-mode').waitFor();
  assertGeometry(await geometry(publicBars));
  assert.equal(await publicBars.locator('.ask-bubble').count(), 24);
  await capture(publicBars, 'public-bars-ask.png');
  report.completed.push('local/prepared public widget mirrored1/99 positions, 4.45cqw icons, .95cqw values and24 bubbles');

  const restored = await fixture(t, structuredClone(f.saved()));
  const restoredState = restored.state();
  assert.equal(restoredState.askMode, true);
  assert.deepEqual(restoredState.giftConfig.roseGifts, config.roseGifts);
  assert.deepEqual(restoredState.giftConfig.tiktokGifts, config.tiktokGifts);
  assert.equal(restored.writes.length, 0, 'restoring callbacks cannot save or reset settings');
  report.completed.push('new host restores ask/ordered gift metadata from saved callback');

  await f.post('settings', { matchSeconds: 15 });
  for (const username of ['alice', 'bob']) await f.post('entrant', { username });
  await f.post('start'); f.advance(3000);
  await arena.locator('#tournament-fight[data-phase=fighting]').waitFor();
  await arena.waitForFunction(() => [...document.querySelectorAll('.fighter-photo>img')].every(i => i.complete && i.naturalWidth && !i.hidden));
  await bars.waitForFunction(() => document.querySelector('#fight-clock')?.textContent === '15');
  const beforeGift = f.state();
  const withoutBar = state => { const { giftBar, ...rest } = state; return rest; };
  const sequence = [['5655', 2, 2, 0, 100, 98], ['5269', 3, 2, 3, 97, 98],
    ['9991', 2, 200, 3, 97, 0], ['9992', 1, 200, 102, 0, 0]];
  for (const [id, count, left, right, leftHP, rightHP] of sequence) {
    f.gift('ask-gift-' + id, id, count);
    assert.deepEqual(withoutBar(f.state()), withoutBar(beforeGift), 'gifts cannot change profiles/HP/wins/clock/phase');
    assert.deepEqual(f.state().giftBar.hp, { left: leftHP, right: rightHP });
    for (const page of [bars, publicBars]) {
      await page.waitForFunction(expected => ['left', 'right'].every((side, i) =>
        document.getElementById('fighter-' + side + '-points')?.textContent === String(expected[i])
        && document.getElementById('fighter-' + side + '-hp-bar')?.textContent === String(expected[i + 2])), [left, right, leftHP, rightHP]);
    }
  }
  const scored = f.state().giftBar;
  f.gift('ask-gift-9992', '9992', 1);
  assert.deepEqual(f.state().giftBar, scored, 'repeated event cannot change bar again');
  assert.deepEqual(f.state().currentMatch.hp, beforeGift.currentMatch.hp);
  assert.deepEqual(f.state().winners, beforeGift.winners);
  f.advance(2000);
  for (const page of [bars, publicBars]) await page.waitForFunction(() => document.querySelector('#fight-clock')?.textContent === '13');
  assert.equal(f.state().phase, 'fighting', 'gift-only zero bar HP never ends profile match');
  assert.equal(await arena.locator('.ask-bubble').count(), 24);
  await capture(bars, 'bars-gift-only-clock13.png');
  await capture(publicBars, 'public-bars-gift-only-clock13.png');
  await capture(arena, 'arena-ask-fight.png');
  report.completed.push('all four coin×count gifts update only bar; duplicate ignored; local/public clock15→13; profileHP/wins unchanged');

  await control.locator('#tournament-ask').click();
  await waitPressed(control, 'tournament-ask', false);
  for (const page of [arena, bars, publicBars]) await page.waitForFunction(() => document.querySelectorAll('.ask-bubble').length === 0);
  assert.deepEqual(report.errors, []);
  assert.deepEqual(report.externalRequests, []);
  assert.deepEqual(f.liveCalls, []); assert.deepEqual(restored.liveCalls, []);
  report.viewports = { control: control.viewportSize(), bars: bars.viewportSize(), arena: arena.viewportSize(), publicBars: publicBars.viewportSize() };
  report.status = 'PASS';
});
