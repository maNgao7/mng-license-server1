import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createLauncherServer } from '../src/server.mjs';

const { chromium } = createRequire(import.meta.url)(
  'C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const legacyConfig = {
  roseGiftIds: ['7001'], tiktokGiftIds: ['7002'],
  roseGiftNames: ['Sol hediye'], tiktokGiftNames: ['Sağ hediye'],
  roseGiftLabel: 'Sol hediye', tiktokGiftLabel: 'Sağ hediye',
  rosePointsPerGift: 7, tiktokPointsPerGift: 11,
};

async function fixture(t, options = {}) {
  let receive, subscriptions = 0;
  const writes = [];
  const host = await createLauncherServer({
    channel: 'host', autoSelectOwner: false, giftConfig: legacyConfig,
    subscribeSharedEvents: listener => { receive = listener; subscriptions++; return () => {}; },
    onGiftConfig: async config => { writes.push(structuredClone(config)); },
    ...options,
  });
  t.after(() => host.close());
  const key = new URL(host.controlUrl).searchParams.get('key');
  const post = async (route, body = {}, auth = key) => {
    const url = new URL('/api/live/' + route, host.baseUrl);
    if (auth !== null) url.searchParams.set('key', auth);
    const response = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    return { status: response.status, ...await response.json() };
  };
  return {
    host, post, writes, state: () => host.getBroadcastState(), subscriptions: () => subscriptions,
    gift: (eventId, giftId = '7001', extra = {}) => receive('gift', {
      eventId, username: 'donor', giftId, repeatCount: 1, giftType: 1, repeatEnd: true, ...extra,
    }, { source: 'live', channel: 'host' }),
    chat: (eventId, username, comment) => receive('chat', { eventId, username, comment },
      { source: 'live', channel: 'host' }),
  };
}

function preserved(state) {
  const { enabled, ...mapping } = state.giftConfig;
  return {
    phase: state.phase, owner: state.owner, opponent: state.opponent,
    durationSeconds: state.durationSeconds, scores: state.scores, postScores: state.postScores,
    voting: state.voting, mapping, lastResult: state.lastResult, activity: state.activity,
  };
}

async function selectAndStart(f) {
  for (const [side, username] of [['left', 'left_player'], ['right', 'right_player']])
    assert.equal((await f.post('player', { side, username })).status, 200);
  assert.equal((await f.post('start', { durationSeconds: 120 })).status, 200);
}

async function startPopulatedRound(f) {
  await selectAndStart(f);
  f.gift('before-toggle');
  f.chat('before-vote', 'first_voter', '1');
  assert.deepEqual(f.state().scores, { left: 7, right: 0 });
  assert.deepEqual(f.state().voting.points, { left: 1, right: 0 });
}

test('legacy gifts default on; idle toggles persist through onGiftConfig and server restart', async t => {
  const f = await fixture(t);
  assert.equal(f.state().giftConfig.enabled, true);
  const initial = preserved(f.state());
  assert.equal((await f.post('gifts-enabled', { enabled: false })).status, 200);
  assert.equal(f.state().giftConfig.enabled, false);
  assert.deepEqual(preserved(f.state()), initial);
  assert.equal(f.writes.length, 1);
  assert.equal(f.writes[0].enabled, false);

  const restored = await fixture(t, { giftConfig: f.writes[0] });
  assert.equal(restored.state().giftConfig.enabled, false);
  assert.deepEqual(preserved(restored.state()), initial);
  assert.equal((await restored.post('gifts-enabled', { enabled: true })).status, 200);
  assert.equal(restored.writes[0].enabled, true);
  const reopened = await fixture(t, { giftConfig: restored.writes[0] });
  assert.equal(reopened.state().giftConfig.enabled, true);
  assert.deepEqual(preserved(reopened.state()), initial);
});

test('gift toggle requires the control key and a boolean without saving invalid requests', async t => {
  const f = await fixture(t);
  const before = preserved(f.state());
  for (const key of [null, 'incorrect-key'])
    assert.equal((await f.post('gifts-enabled', { enabled: false }, key)).status, 403);
  for (const enabled of [undefined, null, 'false', 'true', 0, 1, [], {}])
    assert.equal((await f.post('gifts-enabled', { enabled })).status, 400,
      'reject non-boolean enabled=' + JSON.stringify(enabled));
  assert.equal(f.writes.length, 0);
  assert.equal(f.state().giftConfig.enabled, true);
  assert.deepEqual(preserved(f.state()), before);
});

test('running and paused toggles retain the round, profiles, votes and gifts; closed completed gifts stay consumed', async t => {
  const f = await fixture(t);
  await startPopulatedRound(f);
  for (const phase of ['running', 'paused']) {
    if (phase === 'paused') assert.equal((await f.post('pause')).status, 200);
    assert.equal(f.state().phase, phase);
    const before = preserved(f.state());
    const remaining = f.state().remainingMs;
    assert.equal((await f.post('gifts-enabled', { enabled: false })).status, 200);
    assert.equal(f.state().giftConfig.enabled, false);
    assert.deepEqual(preserved(f.state()), before);

    // Completed deliveries on both sides are consumed while closed.
    const leftId = 'closed-left-' + phase, rightId = 'closed-right-' + phase;
    f.gift(leftId, '7001');
    f.gift(rightId, '7002');
    assert.deepEqual(preserved(f.state()), before, 'closed gifts add neither points nor activity');
    if (phase === 'running') {
      f.chat('closed-vote', 'closed_voter', '2');
      assert.deepEqual(f.state().voting.points, { left: 1, right: 1 }, 'chat votes still work');
      assert.deepEqual(f.state().scores, before.scores);
      assert.deepEqual(f.state().activity, before.activity);
    }
    const afterChat = preserved(f.state());
    assert.equal((await f.post('gifts-enabled', { enabled: true })).status, 200);
    assert.equal(f.state().giftConfig.enabled, true);
    assert.deepEqual(preserved(f.state()), afterChat);
    f.gift(leftId, '7001');
    f.gift(rightId, '7002');
    assert.deepEqual(preserved(f.state()), afterChat, 'reopening cannot credit a closed delivery replay');

    f.gift('new-' + phase, '7002');
    assert.deepEqual(f.state().scores, { left: 7, right: before.scores.right + 11 });
    assert.equal(f.state().activity.length, before.activity.length + 1);
    assert.deepEqual(f.state().voting, afterChat.voting);
    assert.deepEqual(f.state().owner, before.owner);
    assert.deepEqual(f.state().opponent, before.opponent);
    assert.equal(f.state().phase, phase);
    if (phase === 'paused') assert.equal(f.state().remainingMs, remaining);
    else assert.ok(f.state().remainingMs > 0 && f.state().remainingMs <= remaining);
  }
  assert.deepEqual(f.writes.map(config => config.enabled), [false, true, false, true]);
  assert.equal(f.subscriptions(), 1);
});

test('failed async persistence returns 500 and preserves the previous state in either direction', async t => {
  for (const enabled of [true, false]) await t.test('previous enabled=' + enabled, async t => {
    let entered, release;
    const started = new Promise(resolve => { entered = resolve; });
    const pendingWrite = new Promise(resolve => { release = resolve; });
    t.after(() => release());
    const f = await fixture(t, {
      giftConfig: { ...legacyConfig, enabled },
      onGiftConfig: async config => {
        entered(structuredClone(config));
        await pendingWrite;
        throw new Error('disk unavailable');
      },
    });
    await selectAndStart(f);
    f.chat('saved-vote', 'existing_voter', '1');
    f.gift('existing-gift');
    assert.equal((await f.post('pause')).status, 200);
    const before = preserved(f.state());
    const remaining = f.state().remainingMs;
    const request = f.post('gifts-enabled', { enabled: !enabled });
    const attempted = await started;
    assert.equal(attempted.enabled, !enabled);
    assert.equal(f.state().giftConfig.enabled, enabled, 'publish only after saving succeeds');
    assert.deepEqual(preserved(f.state()), before);
    release();
    assert.equal((await request).status, 500);
    assert.equal(f.state().giftConfig.enabled, enabled);
    assert.deepEqual(preserved(f.state()), before);
    assert.equal(f.state().remainingMs, remaining);
  });
});

test('the control checkbox hides and restores an already-open gift widget over real SSE', { timeout: 20_000 }, async t => {
  const f = await fixture(t);
  await startPopulatedRound(f);
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true,
  });
  t.after(() => browser.close());
  const control = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const bar = await browser.newPage({ viewport: { width: 960, height: 250 } });
  const errors = [];
  for (const page of [control, bar]) page.on('pageerror', error => errors.push(error.message));
  let navigations = 0;
  bar.on('framenavigated', frame => { if (frame === bar.mainFrame()) navigations++; });
  await bar.addInitScript(() => {
    window.barStreamStates = [];
    const NativeEventSource = window.EventSource;
    window.EventSource = class extends NativeEventSource {
      constructor(...args) {
        super(...args);
        this.addEventListener('message', event => {
          const state = JSON.parse(event.data);
          if (typeof state.giftConfig?.enabled === 'boolean')
            window.barStreamStates.push(state.giftConfig.enabled);
        });
      }
    };
  });
  await control.goto(f.host.controlUrl);
  await bar.goto(f.host.widgetUrl + '?view=bar');
  await bar.waitForFunction(() => window.barStreamStates.includes(true), null, { timeout: 3000 });
  await bar.locator('body #duel-stage .duel-balance').waitFor({ state: 'visible', timeout: 3000 });
  const checkbox = control.locator('#gifts-enabled');
  assert.equal(await checkbox.isChecked(), true);
  const before = preserved(f.state());
  for (const enabled of [false, true]) {
    const response = control.waitForResponse(response => response.request().method() === 'POST'
      && new URL(response.url()).pathname === '/api/live/gifts-enabled');
    await checkbox.setChecked(enabled);
    assert.equal((await response).status(), 200);
    await bar.waitForFunction(enabled => window.barStreamStates.at(-1) === enabled
      && document.querySelector('body #duel-stage').hidden === !enabled,
    enabled, { timeout: 3000 });
    assert.equal(await bar.locator('body #duel-stage .duel-balance').isVisible(), enabled);
    assert.deepEqual(preserved(f.state()), before);
  }
  assert.equal(navigations, 1, 'the open widget updates without navigation or reload');
  const sequence = await bar.evaluate(() => window.barStreamStates.filter((value, index, all) =>
    index === 0 || value !== all[index - 1]));
  assert.deepEqual(sequence, [true, false, true]);
  assert.deepEqual(errors, []);
});
