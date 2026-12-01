'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { fileURLToPath } = require('node:url');
const { createHediyeBoxLive, sharedModules } = require('../src/live-client.cjs');
const { AudienceQueue } = require('../src/audience-queue.cjs');
const flush = () => new Promise(resolve => setImmediate(resolve));
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');

for (const type of ['chat', 'like', 'gift']) {
  test(type + ' entry resolves its authenticated portrait once and subsequent activity keeps the cached photo', async t => {
    const queue = new AudienceQueue({ kingOfRing: true, settings: { participationMode: 'both', likeJoin: true } });
    const tasks = new Map();
    const timers = { setTimeout(fn, delay) { tasks.set(fn, delay); return fn; }, clearTimeout(fn) { tasks.delete(fn); } };
    let requests = 0, page = 0, release;
    const pending = new Promise(resolve => { release = resolve; });
    const identity = { userId: '123', uniqueId: 'tester', nickname: 'Gerçek Kimlik' };
    const value = { ...identity, type, eventId: 'first', bestPortraitUrl: '/portrait/tester',
      comment: 'Katıl', likeCount: 1, count: 1, giftId: '5655', diamondCount: 1 };
    const pages = [[], [{ seq: 1, value }], [{ seq: 2, value: { ...value, eventId: 'during-download' } }],
      [{ seq: 3, value: { ...value, eventId: 'after-download', bestPortraitUrl: 'https://p16.tiktokcdn.com/remote.jpg' } }]];
    const live = createHediyeBoxLive({ env: {}, timers,
      onChat: e => queue.ingestChat(e), onLike: e => queue.ingestLike(e), onGiftRaw: e => queue.ingestGift(e),
      onPortrait: e => queue.updatePortrait(e),
      shared: { ...sharedModules(), ownerFromEnvironment: () => ({ kind: 'owner', url: 'http://127.0.0.1:1', token: 'test-only' }),
        async requestJSON(_base, route) {
          if (route === '/connect') return {};
          if (route === '/portrait/tester') { requests++; return pending; }
          return { schemaVersion: 1, sessionId: 'room', status: { status: 'connected', username: 'tester' }, events: pages[page++] || [] };
        } },
    });
    t.after(() => { live.close(); release(null); });
    const poll = async () => { const fn = [...tasks.keys()][0]; assert.ok(fn); tasks.delete(fn); fn(); await flush(); };
    await live.start('tester'); await flush();
    await poll();
    assert.equal(queue.snapshot().active.right.userId, '123', 'identity joins before its photo finishes');
    assert.equal(requests, 1);
    await poll();
    assert.equal(requests, 1, 'repeated activity cannot replace or duplicate an in-flight portrait request');
    release({ mime: 'image/png', bytes: png }); await flush();
    const local = queue.snapshot().active.right.portrait;
    assert.match(local, /^file:/);
    assert.deepEqual(fs.readFileSync(fileURLToPath(local)), png);
    await poll();
    assert.equal(queue.snapshot().active.right.portrait, local);
    assert.equal(requests, 1);
    live.close();
    assert.equal(tasks.size, 0);
    assert.equal(fs.existsSync(fileURLToPath(local)), false, 'temporary photo cache is removed on close');
  });
}

test('a later remote-only event cannot overwrite a resolved participant photo', () => {
  const q = new AudienceQueue({ kingOfRing: true });
  q.ingestChat({ userId: '123', uniqueId: 'tester', eventId: 'join', comment: 'katıl', portrait: 'file:///cached.png' });
  q.ingestLike({ userId: '123', uniqueId: 'tester', eventId: 'like', likeCount: 1, portrait: '/portrait/tester' });
  assert.equal(q.snapshot().active.right.portrait, 'file:///cached.png');
  q.updatePortrait({ userId: '123', portrait: 'file:///newer.png' });
  assert.equal(q.snapshot().active.right.portrait, 'file:///newer.png');
});

test('a portrait resolved after switching channel cannot change the new channel roster', async t => {
  const tasks = new Map(), photos = [];
  let channel = '', calls = 0, release;
  const pending = new Promise(resolve => { release = resolve; });
  const live = createHediyeBoxLive({ env: {}, onChat: () => ({ accepted: true }), onPortrait: value => photos.push(value),
    timers: { setTimeout(fn, delay) { tasks.set(fn, delay); return fn; }, clearTimeout(fn) { tasks.delete(fn); } },
    shared: { ...sharedModules(), ownerFromEnvironment: () => ({ kind: 'owner' }),
      async requestJSON(_base, route, options) {
        if (route === '/connect') { channel = options.body.username; calls = 0; return {}; }
        if (route === '/portrait/tester') return pending;
        return { schemaVersion: 1, sessionId: channel, status: { status: 'connected', username: channel },
          events: ++calls === 2 ? [{ seq: 1, value: { type: 'chat', eventId: 'join', userId: '123', uniqueId: 'tester', comment: 'katıl', bestPortraitUrl: '/portrait/tester' } }] : [] };
      } },
  });
  t.after(() => live.close());
  await live.start('first'); await flush();
  const fn = [...tasks.keys()][0]; tasks.delete(fn); fn(); await flush();
  await live.start('second'); await flush();
  release({ mime: 'image/png', bytes: png }); await flush();
  assert.deepEqual(photos, []);
});
