import test from 'node:test';
import assert from 'node:assert/strict';
import { createProfileDuelController } from '../src/launcher-adapter.mjs';
import { createLauncherServer } from '../src/server.mjs';

const portrait = (username, version = 'small', avatarWidth = 72) => ({
  username, nickname: `Name ${username}`, avatarWidth,
  avatarUrl: `/api/portrait?username=${username}&v=${version}`,
});

function requests(host) {
  const key = new URL(host.controlUrl).searchParams.get('key');
  return {
    get: route => fetch(`${host.baseUrl}/api/${route}?key=${key}`).then(response => response.json()),
    post: (route, body) => fetch(`${host.baseUrl}/api/${route}?key=${key}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }),
  };
}

async function snapshots(host, t) {
  const abort = new AbortController();
  t.after(() => abort.abort());
  const response = await fetch(`${host.baseUrl}/api/events`, { signal: abort.signal });
  assert.equal(response.status, 200);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  return async () => {
    while (true) {
      const boundary = buffer.indexOf('\n\n');
      if (boundary >= 0) {
        const block = buffer.slice(0, boundary);
        buffer = buffer.slice(boundary + 2);
        const data = block.split('\n').find(line => line.startsWith('data: '));
        if (data) return JSON.parse(data.slice(6));
        continue;
      }
      const chunk = await reader.read();
      assert.equal(chunk.done, false, 'snapshot feed remains open');
      buffer += decoder.decode(chunk.value, { stream: true });
    }
  };
}

test('selected profiles keep HD priority through selection, observed events, start and tick', () => {
  const calls = [];
  let receive, now = 10000;
  const controller = createProfileDuelController({
    channel: 'host', now: () => now,
    subscribe: listener => { receive = listener; return () => {}; },
    getProfile: (username, options) => { calls.push({ username, options }); return portrait(username); },
  });
  try {
    assert(controller.choosePlayer('left', { username: 'alice' }));
    assert(controller.choosePlayer('right', { username: 'bob' }));
    assert(controller.choosePlayers({ username: 'alice' }, { username: 'bob' }));
    assert(controller.chooseOpponent({ username: 'bob' }));
    assert(controller.updateOwnerProfile({ username: 'alice' }));
    receive('chat', { username: 'alice' });
    const beforeOther = calls.length;
    receive('chat', { username: 'unselected' });
    assert.equal(calls.length, beforeOther, 'unselected events do not start portrait work');
    for (const { options } of calls) assert.deepEqual(options, { selectedPortrait: true, matchPortrait: true });
    assert(controller.start(30).ok);
    calls.length = 0;
    now += 1000;
    controller.tick();
    assert.deepEqual(calls.map(call => call.username), ['alice', 'bob']);
    for (const { options } of calls) assert.deepEqual(options, { selectedPortrait: true, matchPortrait: true });
    calls.length = 0;
    assert.equal(controller.refreshProfiles('@Alice'), false, 'unchanged photo does not publish again');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].username, 'alice');
    assert.deepEqual(calls[0].options, { selectedPortrait: true, matchPortrait: true });
  } finally { controller.close(); }
});

test('portrait notifications retain small images until HD is ready and preserve round and replay state', () => {
  let receive, ready = 'small', now = 10000;
  const changes = [], calls = [];
  const controller = createProfileDuelController({
    channel: 'host', now: () => now,
    subscribe: listener => { receive = listener; return () => {}; },
    getProfile: (username, options) => {
      calls.push({ username, options });
      if (ready === 'error') throw new Error('portrait unavailable');
      if (ready === 'missing') return null;
      return portrait(username, ready, ready === 'hd' ? 1080 : ready === '0' ? 0 : 72);
    },
    onChange: snapshot => changes.push(snapshot),
  });
  try {
    controller.choosePlayers({ username: 'alice' }, { username: 'bob' });
    assert(controller.start(30).ok);
    const gift = { username: 'donor', eventId: 'gift-once', giftId: '5655', coins: 3 };
    receive('gift', gift);
    const before = controller.snapshot(), published = changes.length;
    for (ready of ['0', 'missing', 'error']) {
      assert.equal(controller.refreshProfiles('alice'), false);
      assert.equal(controller.snapshot().owner.avatarUrl, before.owner.avatarUrl);
    }
    assert.equal(changes.length, published);
    calls.length = 0;
    ready = 'hd';
    assert.equal(controller.refreshProfiles('unselected'), false);
    assert.equal(calls.length, 0);
    assert.equal(controller.refreshProfiles('@Alice'), true);
    const after = controller.snapshot();
    assert.match(after.owner.avatarUrl, /v=hd$/);
    assert.equal(after.opponent.avatarUrl, before.opponent.avatarUrl);
    assert.deepEqual(changes.at(-1), after);
    for (const field of ['phase', 'remainingMs', 'scores', 'giftConfig', 'activity', 'lastResult']) {
      assert.deepEqual(after[field], before[field], field);
    }
    receive('gift', gift);
    assert.deepEqual(controller.snapshot().scores, before.scores);
    receive('gift', { ...gift, eventId: 'gift-new' });
    assert.equal(controller.snapshot().scores.left, 6);
    controller.close();
    calls.length = 0;
    assert.equal(controller.refreshProfiles('alice'), false);
    assert.equal(calls.length, 0);
  } finally { controller.close(); }
});

test('normal launcher entry publishes a portrait notification immediately to local state and public SSE', { timeout: 5000 }, async t => {
  let notifyPortrait, receive, portraitUnsubscribed = 0, liveUnsubscribed = 0;
  const cache = new Map(['alice', 'bob'].map(username => [username, portrait(username)]));
  const host = await createLauncherServer({
    channel: 'host', autoSelectOwner: false,
    subscribeSharedEvents: listener => { receive = listener; return () => { liveUnsubscribed++; }; },
    subscribePortraitChanges: listener => { notifyPortrait = listener; return () => { portraitUnsubscribed++; }; },
    getCachedProfile: username => cache.get(username) || null,
    getParticipants: () => [...cache.values()],
  });
  t.after(() => host.close());
  const { get, post } = requests(host);
  for (const [side, username] of [['left', 'alice'], ['right', 'bob']]) {
    assert.equal((await post('live/player', { side, username })).status, 200);
  }
  assert.equal((await post('live/start', { left: 'alice', opponent: 'bob', durationSeconds: 30 })).status, 200);
  const gift = { username: 'donor', eventId: 'http-gift', giftId: '5655', coins: 3 };
  const live = { source: 'live', channel: 'host' };
  receive('gift', gift, live);
  const next = await snapshots(host, t);
  const before = await next();
  assert.match(before.owner.avatarUrl, /v=small$/);
  cache.set('alice', portrait('alice', 'hd', 1080));
  notifyPortrait('alice');
  const immediate = host.getBroadcastState();
  assert.match(immediate.owner.avatarUrl, /v=hd$/);
  assert.match(immediate.opponent.avatarUrl, /v=small$/);
  assert.equal(immediate.phase, before.phase);
  assert.deepEqual(immediate.scores, before.scores);
  assert.deepEqual(immediate.giftConfig, before.giftConfig);
  assert.equal(host.getChannel(), 'host');
  assert.deepEqual(await next(), immediate);
  assert.deepEqual(await get('state'), immediate);
  receive('gift', gift, live);
  assert.deepEqual(host.getBroadcastState().scores, before.scores);
  await host.close();
  assert.equal(portraitUnsubscribed, 1);
  assert.equal(liveUnsubscribed, 1);
  const closed = host.getBroadcastState();
  cache.set('alice', portrait('alice', 'late', 1080));
  notifyPortrait('alice');
  assert.equal(host.getBroadcastState(), closed);
});

test('visible portrait requests prioritize both selected players ahead of a crowded list, including evicted rows', async t => {
  const calls = [];
  const audience = Array.from({ length: 1500 }, (_, index) => ({ username: `viewer${index}` }));
  const host = await createLauncherServer({
    channel: 'host', autoSelectOwner: false, subscribeSharedEvents: () => () => {},
    getParticipants: () => audience,
    getCachedProfile: (username, options) => { calls.push({ username, options }); return portrait(username); },
  });
  t.after(() => host.close());
  const { get, post } = requests(host);
  // Manual identities are already supported; selected profiles may outlive their list rows.
  for (const [side, username] of [['left', 'alice'], ['right', 'bob']]) {
    assert.equal((await post('live/player', { side, username })).status, 200);
  }
  calls.length = 0;
  const response = await post('portraits', { usernames: [...audience.map(row => row.username), 'alice', 'unknown'] });
  assert.equal(response.status, 200);
  assert.equal((await response.json()).count, 14);
  assert.deepEqual(calls.slice(0, 2).map(call => call.username), ['alice', 'bob']);
  const forced = calls.filter(call => call.options.forceRefresh);
  for (const [index, { options }] of forced.entries()) {
    assert.equal(options.forceRefresh, true);
    assert.equal(options.visiblePortrait, true);
    assert.equal(!!options.selectedPortrait, index < 2);
    assert.equal(!!options.matchPortrait, index < 2);
  }
  assert.equal(forced.length, 14);
  assert.equal(calls.some(call => call.username === 'unknown'), false);
  audience.push({ username: 'alice' }, { username: 'bob' });
  calls.length = 0;
  const participants = await get('participants');
  assert.equal(participants.participants.length, 1503);
  const cached = calls.filter(call => call.options.cacheOnly);
  assert.equal(cached.length, 1503);
  for (const { username, options } of cached) {
    assert.equal(!!options.selectedPortrait, ['alice', 'bob'].includes(username));
    assert.equal(!!options.matchPortrait, ['alice', 'bob'].includes(username));
  }
});

test('portrait subscription follows the active controller after publisher changes and is removed once', async t => {
  let notifyPortrait, portraitUnsubscribed = 0;
  const calls = [], cache = new Map();
  const host = await createLauncherServer({
    channel: 'host', autoSelectOwner: false, subscribeSharedEvents: () => () => {},
    connectLive: async username => ({ status: 'connected', username }),
    subscribePortraitChanges: listener => { notifyPortrait = listener; return () => { portraitUnsubscribed++; }; },
    getCachedProfile: (username, options) => { calls.push({ username, options }); return cache.get(username) || null; },
  });
  t.after(() => host.close());
  const { post } = requests(host);
  assert.equal((await post('live/player', { side: 'left', username: 'alice' })).status, 200);
  assert.equal((await post('live/connect', { username: 'second' })).status, 200);
  assert.equal(host.getBroadcastState().owner, null);
  calls.length = 0;
  notifyPortrait('alice');
  assert.equal(calls.length, 0);
  assert.equal((await post('live/player', { side: 'left', username: 'carol' })).status, 200);
  cache.set('carol', portrait('carol', 'hd', 1080));
  notifyPortrait('carol');
  assert.match(host.getBroadcastState().owner.avatarUrl, /v=hd$/);
  assert.equal(host.getBroadcastState().owner.username, 'carol');
  assert.equal(host.getChannel(), 'second');
  await host.close();
  await host.close();
  assert.equal(portraitUnsubscribed, 1);
});
