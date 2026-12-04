import test from 'node:test';
import assert from 'node:assert/strict';
import { createProfileDuelController } from '../src/launcher-adapter.mjs';
import { createLauncherServer } from '../src/server.mjs';

const portraits = {
  alice: 'https://portrait.test/alice.png',
  bob: 'https://portrait.test/bob.png',
};

test('identity-only round setup retains observed portraits while the shared cache is pending', () => {
  let receive;
  const controller = createProfileDuelController({
    channel: 'host', subscribe: listener => { receive = listener; return () => {}; },
    getProfile: username => ({ username, avatarUrl: `./api/portrait?username=${username}&v=0` }),
  });
  try {
    for (const [username, avatar] of Object.entries(portraits)) receive('chat', { username, nickname: `Name ${username}`, avatar });
    assert.equal(controller.choosePlayer('left', { username: 'alice' }), true);
    assert.equal(controller.choosePlayer('right', { username: 'bob' }), true);
    assert.equal(controller.choosePlayers({ username: 'alice' }, { username: 'bob' }), true);
    assert.equal(controller.chooseOpponent({ username: 'bob' }), true);
    assert.equal(controller.snapshot().owner.avatarUrl, portraits.alice);
    assert.equal(controller.snapshot().opponent.avatarUrl, portraits.bob);
    assert.equal(controller.snapshot().opponent.nickname, 'Name bob');
    assert.equal(controller.snapshot().phase, 'idle');
  } finally { controller.close(); }
});

test('selected portraits survive a missing cache and an evicted participant row; ready cache still wins', () => {
  let receive, ready = false;
  const controller = createProfileDuelController({
    channel: 'host', subscribe: listener => { receive = listener; return () => {}; },
    getProfile: username => ready ? { username, avatarUrl: `/api/portrait?username=${username}&v=512` } : null,
  });
  try {
    controller.choosePlayer('left', { username: 'alice', nickname: 'Alice', avatarUrl: portraits.alice });
    controller.choosePlayer('right', { username: 'bob', nickname: 'Bob', avatarUrl: portraits.bob });
    for (let i = 0; i < 5001; i++) receive('chat', { username: `viewer${i}` });
    controller.choosePlayers({ username: 'alice' }, { username: 'bob' });
    controller.chooseOpponent({ username: 'bob' });
    assert.equal(controller.snapshot().owner.avatarUrl, portraits.alice);
    assert.equal(controller.snapshot().opponent.avatarUrl, portraits.bob);
    ready = true;
    controller.chooseOpponent({ username: 'bob' });
    assert.equal(controller.snapshot().opponent.avatarUrl, '/api/portrait?username=bob&v=512');
    assert.equal(controller.snapshot().opponent.nickname, 'Bob');
  } finally { controller.close(); }
});

test('normal start HTTP request preserves portraits, channel ownership and gift replay receipts', async t => {
  let receive;
  const host = await createLauncherServer({
    channel: 'host', autoSelectOwner: false,
    subscribeSharedEvents: listener => { receive = listener; return () => {}; },
    getCachedProfile: username => ({ username, avatarUrl: `./api/portrait?username=${username}&v=0` }),
  });
  t.after(() => host.close());
  const key = new URL(host.controlUrl).searchParams.get('key');
  const post = (route, body) => fetch(`${host.baseUrl}/api/live/${route}?key=${key}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const live = { source: 'live', channel: 'host' };
  for (const [username, avatar] of Object.entries(portraits)) receive('chat', { username, nickname: `Name ${username}`, avatar }, live);
  receive('chat', { username: 'foreign', avatar: 'https://portrait.test/foreign.png' }, { ...live, channel: 'other' });
  for (const [side, username] of [['left', 'alice'], ['right', 'bob']]) assert.equal((await post('player', { side, username })).status, 200);
  const started = await post('start', { left: 'alice', opponent: 'bob', durationSeconds: 10 });
  assert.equal(started.status, 200);
  assert.equal(host.getBroadcastState().owner.avatarUrl, portraits.alice);
  assert.equal(host.getBroadcastState().opponent.avatarUrl, portraits.bob);
  assert.equal(host.getChannel(), 'host');
  const gift = { username: 'alice', eventId: 'portrait-gift', giftId: '5655', coins: 3 };
  receive('gift', gift, live); receive('gift', gift, live);
  receive('gift', { ...gift, eventId: 'foreign-gift' }, { ...live, channel: 'other' });
  assert.deepEqual(host.getBroadcastState().scores, { left: 3, right: 0 });
  await post('reset', {});
  assert.equal((await post('start', { left: 'alice', opponent: 'bob', durationSeconds: 10 })).status, 200);
  receive('gift', gift, live);
  assert.deepEqual(host.getBroadcastState().scores, { left: 0, right: 0 });
  assert.equal(host.getBroadcastState().opponent.avatarUrl, portraits.bob);
});


test('identity-only selected-owner refresh retains known portrait and nickname until a ready cache replaces it', () => {
  let ready = false;
  const controller = createProfileDuelController({
    channel: 'host', subscribe: () => () => {},
    getProfile: username => ({ username, avatarUrl: `./api/portrait?username=${username}&v=${ready ? 512 : 0}` }),
  });
  try {
    controller.choosePlayer('left', { username: 'alice', nickname: 'Alice HD', avatarUrl: portraits.alice });
    controller.choosePlayer('right', { username: 'bob', avatarUrl: portraits.bob });
    assert.equal(controller.updateOwnerProfile({ username: 'alice' }), true);
    assert.equal(controller.snapshot().owner.avatarUrl, portraits.alice);
    assert.equal(controller.snapshot().owner.nickname, 'Alice HD');
    assert.equal(controller.updateOwnerProfile({ username: 'foreign' }), false);
    controller.start(10);
    controller.updateOwnerProfile({ username: 'alice' });
    assert.equal(controller.snapshot().owner.avatarUrl, portraits.alice);
    ready = true;
    controller.updateOwnerProfile({ username: 'alice' });
    const serialized = JSON.parse(JSON.stringify(controller.snapshot()));
    assert.equal(serialized.owner.avatarUrl, './api/portrait?username=alice&v=512');
    assert.equal(serialized.owner.nickname, 'Alice HD');
    assert.equal(serialized.opponent.avatarUrl, portraits.bob);
    assert.equal(serialized.phase, 'running');
  } finally { controller.close(); }
});
