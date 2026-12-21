import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createLauncherServer } from '../src/server.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

async function arena(t) {
  const host = await createLauncherServer({ channel: 'host', autoSelectOwner: false, subscribeSharedEvents: () => () => {} });
  t.after(() => host.close());
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.addInitScript(() => {
    const decodeImage = HTMLImageElement.prototype.decode;
    window.decodedArenaSrc = [];
    HTMLImageElement.prototype.decode = async function () {
      await decodeImage.call(this);
      window.decodedArenaSrc.push(this.getAttribute('src'));
    };
    window.EventSource = class {
      constructor() {
        window.sendArenaFrames = frames => {
          for (const frame of frames) this.onmessage({ data: JSON.stringify(frame) });
        };
      }
      close() {}
    };
  });
  await page.route('**/api/state?view=tournament', route => route.fulfill({ json: { phase: 'lobby' } }));
  async function open() {
    await page.goto(host.widgetUrl + '?view=tournament');
    await page.waitForFunction(() => window.sendArenaFrames && !document.querySelector('#tournament-stage').hidden);
  }
  const send = (...frames) => page.evaluate(frames => window.sendArenaFrames(frames), frames);
  return { page, open, send, errors };
}

test('coin-weighted gift rain and HP stream independently while chat alone damages profiles and decides KO', { timeout: 15_000 }, async t => {
  let receive;
  let time = 10_000;
  const host = await createLauncherServer({
    channel: 'host', desktopMode: 'tournament', autoSelectOwner: false,
    subscribeSharedEvents(listener) { receive = listener; },
    tournamentNow: () => time,
    getGiftCatalog: () => [{ id: 5655, coins: 100 }, { id: 5269, coins: 1 }],
  });
  t.after(() => host.close());
  const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 960, height: 720 }, reducedMotion: 'no-preference' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  const key = new URL(host.controlUrl).searchParams.get('key');
  async function post(path, body = {}) {
    const response = await fetch(host.baseUrl + '/api/tournament/' + path + '?key=' + key, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    assert.equal(response.status, 200);
  }
  const room = { source: 'live', channel: 'host', roomId: '321' };
  const gift = (eventId, giftId, repeatCount, extra = {}) => receive('gift',
    { eventId, giftId, repeatCount, ...extra }, room);
  function advance(ms) {
    time += ms;
    receive('chat', { comment: 'tick', username: 'viewer' }, room);
  }
  const getView = async view => (await fetch(host.baseUrl + '/api/state?view=' + view)).json();
  const rain = '.tournament-gift-rain img';
  const rightRain = '[data-gift-side="right"] ' + rain;
  const leftRain = '[data-gift-side="left"] ' + rain;
  const waitForHp = (side, hp) => page.waitForFunction(
    ({ side, hp }) => document.querySelector(`#fighter-${side}-hp-bar`)?.textContent === hp,
    { side, hp: String(hp) }, { timeout: 2500 },
  );
  const waitForRain = selector => page.waitForFunction(
    selector => document.querySelector(selector)?.naturalWidth > 0, selector, { timeout: 2500 },
  );

  gift('before-widget', '5655', 50);
  await page.goto(host.widgetUrl + '?view=tournament-gifts');
  await page.locator('#tournament-gifts-stage').waitFor({ state: 'attached' });
  assert.equal((await getView('tournament-gifts')).giftBar.left, 5000);
  assert.deepEqual((await getView('tournament-gifts')).giftBar.hp, { left: 100, right: 0 });
  assert.equal(await page.locator(rain).count(), 0);
  assert.equal(await page.locator('#tournament-stage').count(), 0);

  await post('entrant', { username: 'first' });
  await post('entrant', { username: 'second' });
  await post('entrant', { username: 'third' });
  await post('entrant', { username: 'fourth' });
  await post('start');

  const streak = { groupId: 'right-streak', giftType: 1 };
  gift('streak-before-threshold', '5269', 49, streak);
  assert.equal(await page.locator(rain).count(), 0);
  const countdown = await getView('tournament-gifts');
  assert.equal(countdown.phase, 'countdown');
  assert.equal(countdown.giftBar.right, 49);
  assert.deepEqual(countdown.match, {
    hp: { left: 100, right: 100 }, points: { left: 0, right: 49 },
    startsAt: 13_000, countdownRemainingMs: 3000, remainingMs: 15_000, clockSeconds: 15,
  });

  advance(3000);
  const arenaBefore = await getView('tournament');
  assert.equal(arenaBefore.phase, 'fighting');
  assert.equal(arenaBefore.currentMatch.impact, null);
  assert.equal('hp' in arenaBefore.currentMatch, false);
  assert.equal('points' in arenaBefore.currentMatch, false);
  const profiles = await browser.newPage({ reducedMotion: 'no-preference' });
  await profiles.goto(host.widgetUrl + '?view=tournament');
  await profiles.locator('#tournament-fight[data-phase=fighting]').waitFor();

  gift('streak-at-threshold', '5269', 50, streak);
  gift('streak-end', '5269', 50, { ...streak, repeatEnd: true });
  await waitForHp('left', 50);
  assert.equal(await profiles.locator('.fighter-shimmer[data-role]').count(), 0);
  assert.deepEqual(host.getBroadcastState().tournament.currentMatch.hp, { left: 100, right: 100 });
  assert.equal(await profiles.locator('.arena-voter-bubble').count(), 0);
  await waitForRain(rightRain);
  assert.equal(await page.locator(rightRain).count(), 12);
  assert.equal(await page.locator(leftRain).count(), 0);
  const movement = await page.locator(rightRain).first().evaluate(icon => {
    const animation = icon.getAnimations()[0];
    animation.pause();
    animation.currentTime = 200;
    const start = icon.getBoundingClientRect().top;
    animation.currentTime = 580;
    const end = icon.getBoundingClientRect().top;
    animation.play();
    return { start, end, src: icon.getAttribute('src'), clip: getComputedStyle(icon.parentElement).overflow };
  });
  assert.ok(movement.end > movement.start);
  assert.equal(movement.clip, 'hidden');
  assert.equal(movement.src, '/api/gift-image?id=5269');
  const { giftBar, match } = await getView('tournament-gifts');
  assert.deepEqual(giftBar, { left: 0, right: 50, hp: { left: 50, right: 100 }, activity: {
    id: 3, side: 'right', giftId: '5269', amount: 1, rainUnits: 50, giftImage: '/api/gift-image?id=5269',
  } });
  assert.deepEqual(match, { ...countdown.match, hp: { left: 50, right: 100 }, points: { left: 0, right: 50 }, countdownRemainingMs: 0 });

  gift('valuable-rose', '5655', 1);
  await waitForHp('right', 0);
  await waitForRain(leftRain);
  assert.equal(await page.locator(leftRain).count(), 8);
  assert.equal(await page.locator(leftRain).first().getAttribute('src'), '/api/gift-image?id=5655');
  const arenaAfter = await getView('tournament');
  assert.deepEqual(arenaAfter.currentMatch, arenaBefore.currentMatch);
  assert.deepEqual(arenaAfter.giftImpact, { id: 4, damage: 100, blocked: false });
  assert.deepEqual((await getView('tournament-gifts')).match.hp, { left: 50, right: 0 });
  assert.deepEqual((await getView('tournament-gifts')).match.points, { left: 100, right: 50 });

  const vote = { eventId: 'vote', comment: '2', username: 'viewer' };
  receive('chat', vote, room);
  await profiles.locator('#fighter-left .fighter-shimmer[data-role=target]').waitFor();
  assert.equal(await profiles.locator('#fighter-left-damage').textContent(), '−1');
  const voteImpact = (await getView('tournament')).currentMatch.impact;
  assert.equal(voteImpact.source, 'vote');
  receive('chat', vote, room);
  assert.deepEqual((await getView('tournament-gifts')).match.hp, { left: 50, right: 0 });
  assert.deepEqual(host.getBroadcastState().tournament.currentMatch.hp, { left: 99, right: 100 });
  assert.deepEqual(host.getBroadcastState().tournament.currentMatch.points, { left: 0, right: 1 });

  gift('bar-depleted', '5269', 99);
  await waitForHp('left', 0);
  assert.equal((await getView('tournament')).phase, 'fighting');
  assert.deepEqual((await getView('tournament')).currentMatch.impact, voteImpact);
  // Free, unique chat votes exercise the same shield/KO path previously
  // reached by gifts. The depleted visual bar cannot create a shield or win.
  for (let index = 1; index < 23; index++) receive('chat', {
    eventId: 'shield-vote-' + index, comment: '2', username: 'shield_voter_' + index,
  }, room);
  await profiles.locator('#fighter-left[data-shield]').waitFor();
  const shield = await getView('tournament-gifts');
  assert.equal(shield.phase, 'shield');
  assert.equal(shield.shieldSide, null);
  assert.deepEqual(shield.match.hp, { left: 0, right: 0 });
  assert.deepEqual(shield.match.points, { left: 100, right: 149 });
  assert.deepEqual(host.getBroadcastState().tournament.currentMatch.hp, { left: 1, right: 100 });
  assert.deepEqual(host.getBroadcastState().tournament.currentMatch.points, { left: 0, right: 23 });
  assert.deepEqual((await getView('tournament')).currentMatch.impact, {
    id: (await getView('tournament')).revision, side: 'left', attacker: 'right', kind: 'combo', source: 'vote',
    amount: 5, bonusDamage: 4, comboCount: 23, voter: { username: 'shield_voter_22', avatarUrl: '', avatarWidth: 0 },
  });
  advance(8000);
  const result = await getView('tournament-winners');
  assert.equal(result.phase, 'ko');
  assert.deepEqual(result.winners, [{ profile: arenaBefore.currentMatch.right, wins: 1 }]);

  advance(3000);
  const nextArena = await getView('tournament');
  const next = await getView('tournament-gifts');
  assert.equal(next.phase, 'countdown');
  const firstPair = [arenaBefore.currentMatch.left.username, arenaBefore.currentMatch.right.username];
  assert.ok(['left', 'right'].every(side => !firstPair.includes(nextArena.currentMatch[side].username)));
  assert.deepEqual(next.giftBar, { left: 0, right: 0, hp: { left: 100, right: 100 } });
  assert.deepEqual(next.match.hp, { left: 100, right: 100 });
  assert.deepEqual(next.match.points, { left: 0, right: 0 });
  assert.equal(next.match.clockSeconds, 15);
  await Promise.all([waitForHp('left', 100), waitForHp('right', 100)]);
  assert.equal(await page.locator('#fight-clock').textContent(), '15');
  assert.equal(await page.locator(rain).count(), 0);

  await post('reset');
  await page.waitForFunction(selector => !document.querySelector(selector), rain, { timeout: 2500 });
  assert.deepEqual((await getView('tournament-gifts')).giftBar, { left: 0, right: 0, hp: { left: 100, right: 100 } });
  gift('valuable-rose', '5655', 1);
  assert.deepEqual((await getView('tournament-gifts')).giftBar, { left: 0, right: 0, hp: { left: 100, right: 100 } });
  assert.deepEqual(errors, []);
});

test('fighter portraits show thumbnails immediately, upgrade to HD and warm the next two seats', { timeout: 15_000 }, async t => {
  const { page, open, send, errors } = await arena(t);
  await page.route('**/arena-test-portraits/*', route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.endsWith('/failed.svg')) return route.fulfill({ status: 404 });
    const height = pathname.startsWith('/arena-test-portraits/short-') ? 96 : 512;
    return route.fulfill({ contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="${height}"><rect width="100%" height="100%" fill="teal"/></svg>` });
  });
  const profile = (username, image = username, avatarWidth = 1000) =>
    ({ username, avatarWidth, avatarUrl: '/arena-test-portraits/' + image + '.svg' });
  const lowLeft = profile('left', 'short-left');
  const thumbnail = profile('right', 'short-right');
  const lowRight = { ...profile('right', 'failed'), avatarFallbackUrl: thumbnail.avatarUrl };
  const hdLeft = profile('left', 'hd-left', 12);
  const upcoming = { id: 2, startsAt: 2000, left: profile('next-left'), right: profile('next-right') };
  const later = { left: profile('later-left', 'short-later-left'), right: profile('later-right') };
  const first = { id: 1, startsAt: 1000, left: lowLeft, right: lowRight };
  const state = (currentMatch, matchIndex = 0) => ({
    phase: 'countdown', roundIndex: 0, matchIndex, currentMatch,
    rounds: [{ matches: [first, upcoming, later] }],
  });
  const decoded = (...profiles) => page.waitForFunction(urls => urls.every(url => window.decodedArenaSrc.includes(url)),
    profiles.map(player => player.avatarUrl), { timeout: 2500 });
  const leftImage = page.locator('#fighter-left-avatar');
  const rightImage = page.locator('#fighter-right-avatar');

  await open();
  await send(state(first));
  await decoded(lowLeft, thumbnail, upcoming.left, upcoming.right);
  await leftImage.waitFor();
  await rightImage.waitFor();
  assert.equal(await leftImage.getAttribute('data-hd'), 'false');
  assert.equal(await rightImage.getAttribute('src'), thumbnail.avatarUrl);
  assert.equal(await page.locator('#fighter-left-fallback').textContent(), '');
  assert.equal(await page.locator('#fighter-left-fallback').isVisible(), false);
  await page.locator(`#arena-queue-faces [src="${later.left.avatarUrl}"]`).waitFor();
  assert.equal(await page.evaluate(url => window.decodedArenaSrc.includes(url), later.left.avatarUrl), false);

  await send(state({ ...first, left: hdLeft }));
  await page.locator('#fighter-left-avatar[data-hd=true]').waitFor();
  assert.equal(await leftImage.evaluate(image => image.naturalHeight), 512);
  await send(state(first));
  assert.equal(await leftImage.getAttribute('src'), hdLeft.avatarUrl);
  assert.equal(await leftImage.isVisible(), true);

  const next = await page.evaluate(frame => {
    window.sendArenaFrames([frame]);
    return ['left', 'right'].map(side => {
      const image = document.querySelector(`#fighter-${side}-avatar`);
      return image.hidden ? null : image.getAttribute('src');
    });
  }, state(upcoming, 1));
  assert.deepEqual(next, [upcoming.left.avatarUrl, upcoming.right.avatarUrl]);
  assert.deepEqual(errors, []);
});
