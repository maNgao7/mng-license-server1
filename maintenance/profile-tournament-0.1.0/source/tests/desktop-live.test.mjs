import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { EventEmitter } from 'node:events';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { createDesktopLive, DEFAULT_MODULES, CONNECTION_MODULE, PORTRAITS_MODULE } = require('../tools/desktop-live.cjs');
const { createLive: commonCreateLive } = require('../../last-call-market/bridge/shared/lib/live.cjs');
const portraitEngineModule = path.join(path.dirname(PORTRAITS_MODULE), 'portrait-engine.cjs');

function fixture(t, options = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'post-vs-desktop-'));
  let host;
  t.after(() => {
    try { host?.close(); }
    finally { fs.rmSync(folder, { recursive: true, force: true }); }
  });
  const filename = 'portrait-12345678-1234-1234-1234-123456789abc.png';
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  fs.writeFileSync(path.join(folder, filename), png);
  fs.writeFileSync(path.join(folder, '5269.png'), png);
  const catalogPath = path.join(folder, 'katalog_tam.json');
  fs.writeFileSync(catalogPath, JSON.stringify([{ id: '5269', trName: 'TikTok', coins: 1 }]));
  const calls = [], rows = new Map();
  let callbacks, state = { status: 'disconnected', reason: 'idle' }, bridge;
  const cache = {
    observe(event) {
      calls.push('observe');
      const username = event.username || event.user?.uniqueId;
      rows.set(username, { username, nickname: 'Fresh portrait', avatar: '/widget/gift-assets/' + filename });
    },
    async racePortrait(username, event, opts) { calls.push(['racePortrait', username, event, opts]); },
    async idle() {},
    lookup(username, opts) { calls.push(['lookup', username, opts]); return rows.get(username) || { username }; },
    file(name) { calls.push(['file', name]); return name === filename ? path.join(folder, name) : ''; },
    close() { calls.push('cache-close'); },
  };
  host = createDesktopLive({ env: {}, appData: folder, folder, catalogPath,
    createPortraits(config) { assert.deepEqual(config, { folder }); return cache; },
    createLive(config) {
      callbacks = config;
      bridge = {
        async start(username) {
          calls.push(['start', username]);
          if (options.start) return options.start({ username, callbacks, setStatus });
          setStatus({ status: 'connected', username, roomId: '123', reason: 'connected' });
        },
        status: () => ({ ...state }),
        stop() { calls.push('stop'); setStatus({ status: 'disconnected', reason: 'stopped' }); },
        close() { calls.push('bridge-close'); },
      };
      return bridge;
    },
    ...options.host,
  });
  function setStatus(value) { state = value; callbacks.onStatus(value); }
  return { host, cache, calls, rows, folder, catalogPath, filename, png,
    callbacks: () => callbacks, setStatus, bridge: () => bridge };
}

const brokerToken = 'a'.repeat(64);

function writeLocator(appData, values) {
  const file = path.join(appData, 'TikMnG-Live-Broker', 'endpoint-v1.json');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify({ schema: 1, pid: process.pid, token: brokerToken, ...values }));
}

async function localBroker(t, { username = 'launcher_host' } = {}) {
  const streams = new Map(), calls = [];
  const rooms = new Map([['launcher_host', '123'], ['other_host', '456']]);
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const name = url.searchParams.get('username');
    const id = url.searchParams.get('id');
    const json = (status, data) => {
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(data));
    };
    calls.push([req.method, url.pathname, name]);
    if (req.headers.authorization !== 'Bearer ' + brokerToken) return json(403, {});
    if (req.method === 'GET' && url.pathname === '/selection') {
      return json(200, { username, status: username ? 'connected' : 'disconnected' });
    }
    if (!/^[a-f0-9-]{36}$/.test(id || '') || !rooms.has(name)) return json(400, {});
    if (req.method === 'GET' && url.pathname === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write('data: {"ready":true}\n\n');
      streams.set(id, { name, res });
      res.once('close', () => streams.delete(id));
      return;
    }
    if (req.method === 'POST' && url.pathname === '/connect' && streams.get(id)?.name === name) {
      return json(200, { ok: true, roomId: rooms.get(name), gifts: [] });
    }
    return json(404, {});
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  });
  return { url: `http://127.0.0.1:${server.address().port}`, calls, streams,
    send(name, event, data) {
      for (const stream of streams.values()) {
        if (stream.name === name) stream.res.write(`data: ${JSON.stringify({ event, data })}\n\n`);
      }
    } };
}

async function until(check, attempts = 100) {
  for (let i = 0; i < attempts; i++) {
    if (await check()) return;
    await delay(10);
  }
  assert.fail('Timed out waiting for local LIVE state.');
}

test('desktop serves current and pinned Launcher portrait revisions without a LIVE connection', async t => {
  const { host, folder, png } = fixture(t);
  const cacheDir = path.join(folder, 'mng-tiktok-game', 'widget-portraits-v1');
  fs.mkdirSync(cacheDir, { recursive: true });
  const index = path.join(cacheDir, 'people-v1.json');
  const firstId = '12345678-1234-1234-1234-123456789abc';
  const secondId = '12345678-1234-1234-1234-123456789abd';
  const updatedPng = Buffer.concat([png, Buffer.from('new')]);
  function cachePortrait(id, width, bytes) {
    fs.writeFileSync(path.join(cacheDir, `${id}.png`), bytes);
    fs.writeFileSync(index, JSON.stringify({ schemaVersion: 1, people: [
      { username: 'viewer', nickname: 'Viewer', image: `/widget/gift-assets/portrait-${id}.png`, width },
    ] }));
  }
  cachePortrait(firstId, 640, png);
  const first = host.getCachedProfile('viewer', { cacheOnly: true });
  assert.equal(first.avatarWidth, 640);
  assert.deepEqual(await host.getPortrait('viewer', `portrait-${firstId}.png`), png);
  cachePortrait(secondId, 1024, updatedPng);
  await until(() => host.getCachedProfile('viewer', { cacheOnly: true }).avatarWidth === 1024, 180);
  assert.deepEqual(await host.getPortrait('viewer'), updatedPng);
  assert.deepEqual(await host.getPortrait('viewer', `portrait-${firstId}.png`), png);
  assert.equal(await host.getPortrait('other', `portrait-${secondId}.png`), null);
});

test('the desktop hands off a new LIVE photo even with a newer cached copy of the previous HD photo', async t => {
  const { host, cache, rows, folder, filename } = fixture(t);
  const directory = path.join(folder, 'mng-tiktok-game', 'widget-portraits-v1');
  const oldId = '12345678-1234-1234-1234-123456789abd';
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(path.join(directory, oldId + '.png'), Buffer.from('archived original'));
  fs.writeFileSync(path.join(directory, 'people-v1.json'), JSON.stringify({ schemaVersion: 1, people: [
    { username: 'viewer', image: '/widget/gift-assets/portrait-' + oldId + '.png', width: 1080, identity: 'cdn:old-photo' },
  ] }));
  const old = host.getCachedProfile('viewer', { cacheOnly: true });
  assert.equal(old.avatarWidth, 1080);

  rows.set('viewer', { avatar: filename, avatarWidth: 72, avatarIdentity: 'cdn:new-photo' });
  cache.observationIdentity = () => 'cdn:new-photo';
  const changed = host.getCachedProfile('viewer', { cacheOnly: true });
  assert.equal(changed.avatarWidth, 72);
  assert.notEqual(changed.avatarUrl, old.avatarUrl);
  assert.match(changed.avatarIdentity, /^[a-f0-9]{64}$/);
  assert.notEqual(changed.avatarIdentity, old.avatarIdentity);
});

test('construction stays offline; explicit connect delivers the first event after observation', async t => {
  const f = fixture(t, { start({ username, callbacks, setStatus }) {
    setStatus({ status: 'connected', username, roomId: '123' });
    callbacks.onChat({ username: 'first_viewer', comment: '1', msgId: 'first' }, { username, roomId: '123' });
  } });
  assert.equal(f.host.getLiveStatus().status, 'disconnected');
  assert.equal(f.calls.some(call => Array.isArray(call) && call[0] === 'start'), false);
  const events = [];
  f.host.subscribeSharedEvents((...args) => { assert.equal(f.calls.at(-1), 'observe'); events.push(args); });
  assert.equal((await f.host.connectLive('@Owner')).status, 'connected');
  assert.equal(events.length, 1);
  assert.equal(events[0][0], 'chat');
  assert.deepEqual(events[0][2], { source: 'live', channel: 'owner', roomId: '123' });
  assert.equal(f.host.getParticipants()[0].username, 'first_viewer');
});

test('repeated connect clicks join the pending attempt for the same account', async t => {
  let release;
  const blocked = new Promise(resolve => { release = resolve; });
  const f = fixture(t, { async start({ username, setStatus }) {
    await blocked;
    setStatus({ status: 'connected', username, roomId: '123' });
  } });
  const first = f.host.connectLive('@Owner');
  const repeated = f.host.connectLive('owner');
  await until(() => f.calls.some(call => Array.isArray(call) && call[0] === 'start'));
  assert.deepEqual(f.calls.filter(call => Array.isArray(call) && call[0] === 'start'), [['start', 'owner']]);
  release();
  assert.deepEqual(await Promise.all([first, repeated]), [
    { status: 'connected', username: 'owner', roomId: '123' },
    { status: 'connected', username: 'owner', roomId: '123' },
  ]);
  assert.equal(f.calls.includes('bridge-close'), false);
});

test('desktop passes a verified mixed-case LIVE join with a nested profile immediately', async t => {
  const f = fixture(t);
  const events = [];
  f.host.subscribeSharedEvents((...args) => events.push(args));
  await f.host.connectLive('owner');
  f.setStatus({ status: 'connected', username: 'Owner', roomId: '123' });
  f.callbacks().onChat({ comment: { text: 'KATİL' }, user: {},
    userInfo: { user: { uniqueId: 'Nested', avatarUrl: 'https://example.invalid/profile.png' } } },
    { username: '@OWNER', roomId: '123' });
  assert.equal(events.length, 1);
  assert.equal(events[0][1].username, 'nested');
  assert.equal(f.host.getParticipants()[0].username, 'nested');
});

test('room/account verification gates all four LIVE event kinds and never fabricates connected', async t => {
  const f = fixture(t);
  const events = [];
  f.host.subscribeSharedEvents((...args) => events.push(args));
  const emit = (context = { username: 'owner', roomId: '123' }) => {
    for (const type of ['Chat', 'Gift', 'Like', 'Follow']) f.callbacks()['on' + type]({ username: 'viewer' }, context);
  };
  assert.equal(f.callbacks(), undefined);
  await f.host.connectLive('owner');
  emit({ username: 'other', roomId: '123' });
  emit({ username: 'owner', roomId: '456' });
  assert.equal(events.length, 0);
  emit(); assert.deepEqual(events.map(row => row[0]), ['chat', 'gift', 'like', 'follow']);
  f.callbacks().onGift({ username: 'viewer' }, { username: 'owner', roomId: 'shared-owner:owner', profileRoomId: '123' });
  assert.equal(events.length, 5);
  f.callbacks().onGift({ eventId: 'owner-delta', giftId: '5655', giftType: 1, repeatCount: 1 },
    { username: 'owner', roomId: 'shared-owner:owner', profileRoomId: '123', isDelta: true });
  assert.equal(events.at(-1)[2].isDelta, true);
  assert.equal(events.at(-1)[2].roomId, '123');
  f.setStatus({ status: 'connected', username: 'other', roomId: '123' });
  assert.equal(f.host.getLiveStatus().status, 'error');
  emit(); assert.equal(events.length, 6);
  f.setStatus({ status: 'connected', username: 'owner', roomId: '' });
  assert.equal(f.host.getLiveStatus().reason, 'unverified-live');
});

test('inherited account and shared environment stay intact until the desktop requests connection', async t => {
  const f = fixture(t, { host: { env: {
    MNG_SHARED_LIVE_URL: 'http://127.0.0.1:12345', MNG_SHARED_LIVE_TOKEN: 'test-token',
    MNG_LIVE_OWNER_URL: 'http://127.0.0.1:23456', MNG_LIVE_OWNER_TOKEN: 'legacy-token',
    MNG_TIKTOK_USER: '@Owner',
  } } });
  assert.equal(await f.host.getInheritedUsername(), 'owner');
  assert.equal(f.calls.length, 0);
  assert.equal(f.callbacks(), undefined);
  assert.equal((await f.host.connectLive('other_host')).reason, 'inherited-account-mismatch');
  assert.equal(f.calls.length, 0);
  await f.host.connectLive('owner');
  const env = f.callbacks().env;
  assert.equal(env.MNG_SHARED_LIVE_URL, 'http://127.0.0.1:12345');
  assert.equal(env.MNG_SHARED_LIVE_TOKEN, 'test-token');
  assert.equal(env.MNG_LIVE_OWNER_URL, 'http://127.0.0.1:23456');
  assert.equal(env.BALLOON_NODE_MODULES, DEFAULT_MODULES);
  assert.equal(f.calls.filter(call => Array.isArray(call) && call[0] === 'start').length, 1);
});

test('offline/waiting and retry diagnostics survive connect; failure never falls back to another SDK', async t => {
  const waiting = { status: 'connecting', reason: 'offline', username: 'owner', roomId: '',
    message: 'The broadcaster is offline; waiting.', attempt: 2, nextRetryAt: 9000 };
  const f = fixture(t, { start({ setStatus }) { setStatus(waiting); } });
  assert.deepEqual(await f.host.connectLive('owner'), waiting);
  const retrying = { ...waiting, status: 'error', reason: 'network', message: 'Retry scheduled.', attempt: 3 };
  f.setStatus(retrying);
  assert.deepEqual(f.host.getLiveStatus(), retrying);
  const failure = fixture(t, { start() { throw new Error('Connection refused'); } });
  assert.equal((await failure.host.connectLive('owner')).status, 'error');
  assert.equal(failure.host.getLiveStatus().reason, 'connect-failed');
  assert.equal(failure.calls.filter(call => Array.isArray(call) && call[0] === 'start').length, 1);
  assert.equal(failure.calls.includes('stop'), true);
});

test('actual common owner guard blocks SDK creation, and incomplete shared config never falls back', async t => {
  let sdkConnections = 0;
  for (const env of [{}, { MNG_SHARED_LIVE_URL: 'http://127.0.0.1:1' }]) {
    const f = fixture(t, { host: { env, createLive: commonCreateLive, liveOptions: {
      ownerGuard: async () => [31975, 31976, 44181],
      createConnection() { sdkConnections++; throw new Error('Must never open parallel SDK'); },
    } } });
    const result = await f.host.connectLive('owner');
    assert.equal(result.status, 'error');
    assert.match(result.message, env.MNG_SHARED_LIVE_URL ? /Incomplete shared/ : /Launcher açık; ikinci bağlantı açılmadı/);
  }
  assert.equal(sdkConnections, 0);
});

test('neutral preview profile never looks up or fetches a public account', async t => {
  const f = fixture(t);
  const expected = { username: 'tikmng_preview', nickname: '', avatarUrl: '', avatar: '', avatarWidth: 0 };
  for (const options of [undefined, { cacheOnly: true }, { forceRefresh: true }]) {
    assert.deepEqual(f.host.getCachedProfile(' @TikMnG_Preview ', options), expected);
  }
  assert.equal(await f.host.getPortrait('tikmng_preview'), null);
  assert.deepEqual(f.calls, []);
  assert.equal(f.host.getLiveStatus().status, 'disconnected');
});

test('only verified Launcher owner conflicts receive the Turkish explanation', async t => {
  const f = fixture(t);
  await f.host.connectLive('owner');
  for (const message of [
    'Launcher LIVE owner detected. Start this game with its shared owner environment.',
    'Launcher owner appeared. Independent LIVE stopped; shared owner environment required.',
  ]) {
    const original = { status: 'error', reason: 'owner-conflict', attempt: 2, nextRetryAt: null, message };
    f.setStatus(original);
    assert.deepEqual(f.host.getLiveStatus(), { ...original,
      message: 'Launcher açık; ikinci bağlantı açılmadı. Masaüstü denemesi için Launcherı kapatıp yeniden bağlanın.' });
    assert.equal(original.message, message);
  }
  for (const status of [
    { status: 'connecting', reason: 'offline', attempt: 3, nextRetryAt: 9000, message: 'Broadcaster is offline.' },
    { status: 'error', reason: 'network', attempt: 4, nextRetryAt: 10000, message: 'Network unavailable.' },
  ]) {
    f.setStatus(status);
    assert.deepEqual(f.host.getLiveStatus(), status);
  }
});

test('actual shared transport takes precedence over owner env and never opens an SDK in parallel', async t => {
  const streams = new Set();
  const owner = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (url.pathname === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write('data: {"ready":true}\n\n'); streams.add(res);
      req.on('close', () => streams.delete(res));
    } else if (url.pathname === '/connect') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true, roomId: '123', gifts: [] }));
    } else { res.writeHead(404); res.end(); }
  });
  await new Promise(resolve => owner.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    for (const res of streams) res.end();
    owner.closeAllConnections();
    await new Promise(resolve => owner.close(resolve));
  });
  let sdkCalls = 0, guards = 0;
  const f = fixture(t, { host: { createLive: commonCreateLive,
    env: { MNG_SHARED_LIVE_URL: `http://127.0.0.1:${owner.address().port}`, MNG_SHARED_LIVE_TOKEN: brokerToken, MNG_TIKTOK_USER: 'owner',
      MNG_LIVE_OWNER_URL: 'http://127.0.0.1:1', MNG_LIVE_OWNER_TOKEN: 'unused-owner' },
    liveOptions: { ownerGuard: async () => { guards++; return [31975]; },
      createConnection() { sdkCalls++; throw new Error('No parallel SDK'); } },
  } });
  const result = await f.host.connectLive('owner');
  assert.equal(result.status, 'connected');
  assert.equal(result.roomId, '123');
  assert.equal(sdkCalls, 0); assert.equal(guards, 0);
  f.host.disconnectLive();
  assert.equal(f.host.getLiveStatus().status, 'disconnected');
});

test('desktop control route shares the selected broker account and isolates a different account', async t => {
  const { createLauncherServer } = await import('../src/server.mjs');
  const broker = await localBroker(t);
  const f = fixture(t, { host: { createLive: commonCreateLive, liveOptions: {
    ownerGuard() { assert.fail('Broker subscriptions must not probe legacy ports'); },
    createConnection() { assert.fail('Broker subscriptions must not open an SDK'); },
  } } });
  writeLocator(f.folder, { url: broker.url });
  assert.equal(await f.host.getInheritedUsername(), 'launcher_host');
  assert.deepEqual(broker.calls.splice(0), [['GET', '/selection', null]]);
  const server = await createLauncherServer({ ...f.host, port: 0, channel: 'tikmng_preview', autoSelectOwner: false,
    giftConfig: { tiktokGiftIds: ['5269'], tiktokPointsPerGift: 2 } });
  t.after(() => server.close());
  const key = new URL(server.controlUrl).searchParams.get('key');
  const api = async (route, body, query = '') => {
    const response = await fetch(`${server.baseUrl}${route}?key=${key}${query}`, body === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    assert.equal(response.status, 200, route);
    return response.json();
  };

  assert.equal((await api('/api/live/connect', { username: '@Launcher_Host' })).live.roomId, '123');
  assert.equal((await api('/api/live/connect', { username: 'other_host' })).live.roomId, '456');
  await until(() => broker.streams.size === 1);
  assert.deepEqual(broker.calls.slice(0, 6), [
    ['GET', '/selection', null], ['GET', '/events', 'launcher_host'], ['POST', '/connect', 'launcher_host'],
    ['GET', '/selection', null], ['GET', '/events', 'other_host'], ['POST', '/connect', 'other_host'],
  ]);
  broker.send('launcher_host', 'chat', { username: 'wrong_viewer', msgId: 'wrong', comment: '1' });
  broker.send('other_host', 'chat', { username: 'right_viewer', msgId: 'first', comment: 'hello' });
  await until(async () => (await api('/api/participants')).participants.some(row => row.username === 'right_viewer'));
  assert.equal((await api('/api/participants')).participants.some(row => row.username === 'wrong_viewer'), false);
  await api('/api/live/player', { side: 'left', username: 'other_host' });
  await api('/api/live/player', { side: 'right', username: 'right_viewer' });
  await api('/api/live/start', { durationSeconds: 60 });
  const gift = { user: { uniqueId: 'right_viewer' }, giftId: '5269', msgId: 'gift-one', repeatCount: 1 };
  broker.send('other_host', 'gift', gift);
  broker.send('other_host', 'gift', gift);
  broker.send('other_host', 'gift', { ...gift, msgId: 'gift-two' });
  const chat = (msgId, displayId, content) => ({
    common: { method: 'WebcastChatMessage', roomId: '456', msgId }, user: { displayId }, content,
  });
  const firstVote = chat('90071992547409931', 'right_viewer', '1');
  const sendChat = packet => broker.send('other_host', 'chat', packet);
  sendChat(firstVote);
  sendChat(firstVote);
  sendChat(chat('90071992547409932', 'right_viewer', '2'));
  sendChat(chat('90071992547409933', 'second_viewer', '2'));
  await until(async () => (await api('/api/meta')).diagnostics.chats === 5);
  const meta = await api('/api/meta');
  assert.equal(meta.diagnostics.accepted, 2);
  const bar = await api('/api/state', undefined, '&view=bar');
  const votes = await api('/api/state', undefined, '&view=votes');
  const profiles = await api('/api/state', undefined, '&view=profiles');
  assert.deepEqual(bar.scores, { left: 0, right: 4 });
  assert.equal(bar.owner, undefined);
  assert.deepEqual(votes.voting.points, { left: 1, right: 1 });
  assert.equal(votes.scores, undefined);
  assert.equal(profiles.opponent.username, 'right_viewer');
  assert.equal(profiles.scores, undefined);
  await api('/api/live/reset', {});
  await api('/api/live/start', { durationSeconds: 60 });
  sendChat(firstVote);
  sendChat(chat('90071992547409934', 'right_viewer', '2'));
  await until(async () => (await api('/api/meta')).diagnostics.chats === 7);
  assert.deepEqual((await api('/api/state', undefined, '&view=votes')).voting.points, { left: 0, right: 1 });
  await api('/api/live/disconnect', {});
  await until(() => broker.streams.size === 0);
  assert.equal(broker.calls.length, 6, 'disconnect only closes the game subscription');
});

test('inherited shared transport discovers the selected account with a bearer, with no SDK fallback', async t => {
  const broker = await localBroker(t);
  const f = fixture(t, { host: { env: { MNG_SHARED_LIVE_URL: broker.url, MNG_SHARED_LIVE_TOKEN: brokerToken },
    createLive: commonCreateLive, liveOptions: { createConnection() { assert.fail('Unexpected SDK'); } },
  } });
  const selected = await f.host.getInheritedUsername();
  assert.equal(selected, 'launcher_host');
  assert.equal(f.host.getLiveStatus().status, 'disconnected');
  assert.deepEqual(broker.calls, [['GET', '/selection', null]]);
  assert.equal((await f.host.connectLive(selected)).status, 'connected');
  assert.equal(broker.streams.size, 1);
});

test('actual Launcher broker reuses the primary session and feeds a separate account without changing it', async t => {
  const launcherLib = process.env.TIKMNG_BROKER_TEST_LIB || 'D:/TikMnG-Dec08-Recovery/launcher/lib';
  const { createAccountLiveRouter } = require(path.join(launcherLib, 'account-live-router.cjs'));
  const { publishDesktopLiveBroker } = require(path.join(launcherLib, 'desktop-live-broker.cjs'));
  const primary = { status: 'connected', username: 'launcher_host', roomId: '123' };
  const primaryObservers = new Set(), pooledNames = [];
  const router = createAccountLiveRouter({
    primary: {
      getStatus: () => primary,
      ensureLive(name) { assert.equal(name, primary.username); return primary; },
      observe(observer) { primaryObservers.add(observer); return () => primaryObservers.delete(observer); },
    },
    createSession() {
      let state;
      return { status: () => state, ensureStarted(name) {
        pooledNames.push(name);
        return state = { status: 'connected', username: name, roomId: '456' };
      }, close() {} };
    },
  });
  const liveOptions = { ownerGuard() { assert.fail('Unexpected legacy probe'); },
    createConnection() { assert.fail('Unexpected SDK'); } };
  const same = fixture(t, { host: { createLive: commonCreateLive, liveOptions } });
  const other = fixture(t, { host: { createLive: commonCreateLive, liveOptions, appData: same.folder } });
  const broker = await publishDesktopLiveBroker({ appData: same.folder, bindAccount: router.bind,
    getSelection: () => ({ username: primary.username, status: primary.status }) });
  t.after(async () => { await broker.close(); router.close(); });
  assert.equal((await same.host.connectLive('launcher_host')).roomId, '123');
  assert.equal((await other.host.connectLive('other_host')).roomId, '456');
  assert.deepEqual(pooledNames, ['other_host']);
  assert.equal(primary.username, 'launcher_host');
  const sameEvents = [], otherEvents = [];
  same.host.subscribeSharedEvents((_type, event) => sameEvents.push(event));
  other.host.subscribeSharedEvents((_type, event) => otherEvents.push(event));
  for (const observer of primaryObservers) observer.event('chat', { username: 'primary_viewer' }, primary);
  await until(() => sameEvents.length === 1);
  assert.deepEqual(otherEvents, []);
  same.host.disconnectLive();
  assert.equal(other.host.getLiveStatus().status, 'connected');
  assert.equal(primary.status, 'connected');
});

test('the desktop honors the Launcher provider retry deadline and formats it in hours', {
  skip: !process.env.TIKMNG_BROKER_TEST_LIB,
}, async t => {
  const { publishDesktopLiveBroker } = require(path.join(process.env.TIKMNG_BROKER_TEST_LIB, 'desktop-live-broker.cjs'));
  const nextRetryAt = Date.now() + 15259 * 1000;
  const status = { status: 'error', username: 'test_host', reason: 'rate-limit', diagnostic: { stage: 'signing' }, nextRetryAt };
  const f = fixture(t, { host: { createLive: commonCreateLive, liveOptions: {
    createConnection() { assert.fail('Desktop must share the broker cooldown'); },
  } } });
  let starts = 0;
  const broker = await publishDesktopLiveBroker({ appData: f.folder,
    getSelection: () => ({ username: '', status: 'disconnected' }),
    bindAccount: () => ({
      ensureLive() { starts++; return status; }, getStatus: () => status, observe: () => () => {}, close() {},
    }),
  });
  t.after(() => broker.close());
  const result = await f.host.connectLive('test_host');
  assert.equal(result.reason, 'rate-limit');
  assert.equal(result.diagnostic.stage, 'signing');
  assert.ok(Math.abs(result.nextRetryAt - nextRetryAt) < 1000);
  assert.match(f.host.getLiveStatus().message, /4 saat 15 dakika/);
  await f.host.connectLive('test_host');
  assert.equal(starts, 1);
});

test('a disconnected broker can subscribe to an explicitly selected account', async t => {
  const broker = await localBroker(t, { username: '' });
  const f = fixture(t, { host: { createLive: commonCreateLive } });
  writeLocator(f.folder, { url: broker.url });
  assert.equal((await f.host.connectLive('other_host')).roomId, '456');
});

test('absent or dead broker permits the guarded standalone SDK while an invalid live locator does not', async t => {
  const broker = await localBroker(t);
  let sdkCalls = 0;
  for (const invalid of [null, { pid: 0x7fffffff }, { url: 'http://192.0.2.1:8888' }, { token: 'b'.repeat(64) }]) {
    const f = fixture(t, { host: { createLive: commonCreateLive, liveOptions: {
      ownerGuard: () => [],
      createConnection() {
        sdkCalls++;
        const connection = new EventEmitter();
        connection.connect = async () => ({ roomId: '789' });
        connection.disconnect = () => {};
        return connection;
      },
    } } });
    if (invalid) writeLocator(f.folder, { url: broker.url, ...invalid });
    const live = await f.host.connectLive('other_host');
    if (!invalid || invalid.pid) assert.equal(live.roomId, '789');
    else assert.equal(live.reason, 'broker-unavailable');
  }
  assert.equal(sdkCalls, 2);
  assert.deepEqual(broker.calls, [['GET', '/selection', null]], 'only the local syntactically valid endpoint was contacted');
});

test('broker appearing during standalone fallback prevents SDK construction', async t => {
  const broker = await localBroker(t);
  const f = fixture(t, { host: { createLive: commonCreateLive, liveOptions: {
    ownerGuard() { writeLocator(f.folder, { url: broker.url }); return []; },
    createConnection() { assert.fail('Unexpected SDK'); },
  } } });
  assert.equal((await f.host.connectLive('other_host')).status, 'error');
  assert.equal((await f.host.connectLive('other_host')).roomId, '456');
});

test('desktop connect requires device activation and uses one licensed lease on both signing routes', async t => {
  const { createLauncherServer } = await import('../src/server.mjs');
  const f = fixture(t, { host: { createLive: commonCreateLive, liveOptions: { ownerGuard: () => [] } } });
  const server = await createLauncherServer({ ...f.host, port: 0, channel: 'tikmng_preview', autoSelectOwner: false });
  t.after(() => server.close());
  const configDir = path.join(f.folder, 'mng-tiktok-game');
  fs.mkdirSync(configDir, { recursive: true });
  fs.writeFileSync(path.join(configDir, 'mng-config.json'), '{}');
  const values = { lisans_kod: randomUUID(), cihaz_kimlik: randomUUID(), lisans_token: '' };
  const Module = require('node:module');
  const originalRequire = Module.prototype.require;
  t.mock.method(Module.prototype, 'require', function (name) {
    if (name !== 'electron-store') return originalRequire.call(this, name);
    return class {
      constructor(options) { assert.equal(options.cwd, configDir); }
      get(key) { return values[key]; }
    };
  });

  const localFetch = globalThis.fetch, token = randomUUID();
  let leases = 0, signedCalls = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url.pathname, '/api/live/signing-token');
    assert.equal(url.protocol, 'https:');
    assert.equal(options.redirect, 'error');
    const body = JSON.parse(options.body);
    assert.ok(body.licenseCode === values.lisans_kod && body.deviceId === values.cihaz_kimlik
      && body.activationToken === values.lisans_token && body.username === 'test_owner');
    leases++;
    return Response.json({ token, expiresInSeconds: 60 });
  });
  function signed(options) {
    assert.ok(options?.headers?.['x-jwt-key'] === token);
    assert.equal(options.maxRedirects, 0);
    signedCalls++;
  }
  class ApiClient {
    anchors = { retrieveRoomId: (_name, options) => signed(options) };
    rooms = { fetchWebcastURL: (...args) => signed(args[12]) };
  }
  class Connector extends EventEmitter {
    constructor(username, options) { super(); this.username = username; this.options = options; }
    async connect() {
      assert.equal(this.options.processInitialData, false);
      await this.options.eulerApiInstance.anchors.retrieveRoomId(this.username);
      await this.options.eulerApiInstance.rooms.fetchWebcastURL();
      return { roomId: '789', roomInfo: { status: 2 } };
    }
    disconnect() {}
  }
  const factory = require(CONNECTION_MODULE);
  const create = factory.createTikTokConnection;
  t.mock.method(factory, 'createTikTokConnection', options => create({ ...options, ApiClient,
    sdk: { ...options.sdk, TikTokLiveConnection: Connector } }));
  const url = new URL('/api/live/connect', server.baseUrl);
  url.search = new URL(server.controlUrl).search;
  async function connect() {
    const response = await localFetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username: 'test_owner' }) });
    assert.equal(response.status, 200);
    return (await response.json()).live;
  }
  assert.notEqual((await connect()).status, 'connected');
  assert.equal(leases, 0);
  assert.equal(signedCalls, 0);
  f.host.disconnectLive();
  values.lisans_token = randomUUID();
  assert.equal((await connect()).roomId, '789');
  assert.equal(leases, 1);
  assert.equal(signedCalls, 2);
});

test('Recovery factory preserves the signing deadline and shares the cooldown across fallback accounts', async t => {
  const { createTikTokConnection } = require(CONNECTION_MODULE);
  let attempts = 0;
  const retryAfterSeconds = 16534;
  class ApiClient {
    rooms = { fetchWebcastURL: async () => {
      attempts++;
      return { status: 429, headers: { 'retry-after': String(retryAfterSeconds) } };
    } };
  }
  class Connector extends EventEmitter {
    constructor(_username, { eulerApiInstance }) { super(); this.api = eulerApiInstance; }
    handleError(exception) { this.emit('error', { exception }); }
    async connect() {
      try { await this.api.rooms.fetchWebcastURL(); }
      catch {
        const masked = new TypeError('Cannot read properties of undefined (reading headers)');
        this.handleError(masked);
        throw masked;
      }
    }
    disconnect() {}
  }
  const sdk = { TikTokLiveConnection: Connector, SignConfig: {} };
  const factory = username => createTikTokConnection({ username, sdk, ApiClient });
  const scheduled = new Map();
  const timers = { setTimeout(fn, ms) { scheduled.set(fn, ms); return fn; },
    clearTimeout(fn) { scheduled.delete(fn); } };
  const f = fixture(t, { host: { createLive: commonCreateLive, liveOptions: {
    ownerGuard: async () => [], sessionTimers: timers, createConnection: factory,
  } } });
  const live = await f.host.connectLive('other_host');
  assert.equal(live.reason, 'rate-limit');
  assert.equal(live.diagnostic.stage, 'signing');
  assert.deepEqual(live.diagnostic.httpStatuses, [429]);
  assert.equal(scheduled.size, 1);
  assert.deepEqual(await f.host.connectLive('other_host'), live);
  assert.throws(() => factory('launcher_host'), error => error.stage === 'signing' && error.statusCode === 429
    && error.retryAfterMs > (retryAfterSeconds - 1) * 1000);
  assert.equal(attempts, 1);
  f.host.disconnectLive();
  assert.equal(scheduled.size, 0);
});

test('normal server entrance supports offline manual play and retains first newly connected viewer', async t => {
  const { createLauncherServer } = await import('../src/server.mjs');
  const f = fixture(t, { start({ username, callbacks, setStatus }) {
    setStatus({ status: 'connected', username, roomId: '123' });
    callbacks.onChat({ username: 'first_viewer', comment: 'hello', msgId: 'first' }, { username, roomId: '123' });
  } });
  const server = await createLauncherServer({ ...f.host, port: 0, channel: 'tikmng_preview',
    autoSelectOwner: false, allowSyntheticTest: true });
  t.after(() => server.close());
  const key = new URL(server.controlUrl).searchParams.get('key');
  const request = async (route, body) => {
    const response = await fetch(`${server.baseUrl}${route}?key=${key}`, body === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    assert.equal(response.status, 200, route);
    return response.json();
  };
  assert.equal((await request('/api/meta')).live.status, 'disconnected');
  assert.equal((await request('/api/live/start', { left: 'manual_left', opponent: 'manual_right', durationSeconds: 60 })).snapshot.phase, 'running');
  await request('/api/live/reset', {});
  await request('/api/live/connect', { username: 'owner' });
  const viewers = await request('/api/participants');
  assert.equal(viewers.liveConnected, true);
  assert.equal(viewers.participants.some(row => row.username === 'first_viewer' && row.commented), true);
});

test('cached HD portraits map to versioned local URLs and return bytes only through cache.file', async t => {
  const f = fixture(t);
  await f.host.connectLive('owner');
  f.callbacks().onChat({ user: { displayId: 'viewer' }, comment: 'selam' }, { username: 'owner', roomId: '123' });
  const profile = f.host.getCachedProfile('@Viewer', { forceRefresh: true });
  assert.equal(profile.avatarUrl, `/api/portrait?username=viewer&v=${f.filename}`);
  assert.equal(profile.nickname, 'Fresh portrait');
  assert.deepEqual(await f.host.getPortrait('viewer'), f.png);
  assert.deepEqual(f.calls.at(-1), ['file', f.filename]);
  assert.equal(await f.host.getPortrait('../outside'), null);
  f.rows.set('viewer', { avatar: '../../secret.txt' });
  assert.equal(await f.host.getPortrait('viewer'), null);
});

test('desktop exposes the existing portrait and its actual quality while an original is unavailable', async t => {
  const f = fixture(t);
  f.rows.set('original', {avatar:f.filename, avatarWidth:1080});
  f.rows.set('thumbnail', {avatar:f.filename, avatarWidth:72});
  const ready = f.host.getCachedProfile('original', {cacheOnly:true});
  assert.equal(ready.avatarWidth,1080);
  assert.match(ready.avatarUrl,/portrait-/);
  assert.equal(f.host.getCachedProfile('thumbnail',{cacheOnly:true}).avatarWidth,72);
  assert.deepEqual(f.host.getParticipants(),[]);
});

test('manual desktop selection serves a pending portrait and upgrades to the original in place', async t => {
  const { createLauncherServer } = await import('../src/server.mjs');
  const f = fixture(t);
  const originalFilename = 'portrait-87654321-4321-4321-4321-cba987654321.png';
  const original = Buffer.concat([f.png, Buffer.from('original')]);
  fs.writeFileSync(path.join(f.folder, originalFilename), original);
  const cachedFile = f.cache.file;
  f.cache.file = name => name === originalFilename ? path.join(f.folder, name) : cachedFile(name);
  const receivedImageRequest = Promise.withResolvers();
  const firstPortrait = Promise.withResolvers();
  const originalPortrait = Promise.withResolvers();
  let races = 0;
  f.cache.racePortrait = async (username, event, options) => {
    assert.equal(username, 'manual_viewer');
    assert.deepEqual(event, {});
    assert.deepEqual(options, { priority: true });
    races++;
    await firstPortrait.promise;
    f.rows.set(username, { avatar: f.filename, avatarWidth: 72 });
  };
  const lookup = f.cache.lookup;
  f.cache.lookup = (username, opts) => {
    if (username === 'manual_viewer' && opts.forceRefresh && races === 0) {
      void originalPortrait.promise.then(() => {
        f.rows.set(username, { avatar: originalFilename, avatarWidth: 1080 });
      });
    }
    return lookup(username, opts);
  };
  const server = await createLauncherServer({ ...f.host, channel: 'tikmng_preview', autoSelectOwner: false,
    getPortrait(username, version) {
      const result = f.host.getPortrait(username, version);
      if (username === 'manual_viewer') receivedImageRequest.resolve();
      return result;
    },
  });
  t.after(() => server.close());
  const key = new URL(server.controlUrl).searchParams.get('key');
  const select = side => fetch(`${server.baseUrl}/api/live/player?key=${key}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ side, username: 'manual_viewer' }),
  });
  const response = await select('left');
  assert.equal(response.status, 200);
  const { snapshot } = await response.json();
  assert.equal(snapshot.owner.avatarUrl, '/api/portrait?username=manual_viewer&v=0');
  const pendingImage = fetch(server.baseUrl + snapshot.owner.avatarUrl);
  await receivedImageRequest.promise;
  assert.equal((await select('left')).status, 200);
  assert.equal(races, 1);
  firstPortrait.resolve();
  const fallback = await pendingImage;
  assert.equal(fallback.status, 200);
  assert.deepEqual(Buffer.from(await fallback.arrayBuffer()), f.png);
  const fallbackUrl = f.host.getCachedProfile('manual_viewer', { cacheOnly: true }).avatarUrl;
  assert.match(fallbackUrl, /[?&]v=portrait-/);
  originalPortrait.resolve();
  await until(() => server.getBroadcastState().owner.avatarUrl.endsWith(originalFilename));
  const pinnedFallback = await fetch(server.baseUrl + fallbackUrl);
  assert.equal(pinnedFallback.status, 200);
  assert.deepEqual(Buffer.from(await pinnedFallback.arrayBuffer()), f.png);
  const upgraded = await fetch(server.baseUrl + server.getBroadcastState().owner.avatarUrl);
  assert.equal(upgraded.status, 200);
  assert.deepEqual(Buffer.from(await upgraded.arrayBuffer()), original);
  assert.deepEqual(f.host.getParticipants(), []);
  assert.equal((await fetch(`${server.baseUrl}/api/portrait?username=unrequested`)).status, 404);
  assert.equal(f.calls.some(call => Array.isArray(call) && call[1] === 'unrequested' && !call[2].cacheOnly), false);
});

test('advertised portrait revisions keep their bytes during a real cache upgrade', {
  skip: !fs.existsSync(portraitEngineModule) && 'Installed shared portrait engine required',
}, async t => {
  const { createLauncherServer } = await import('../src/server.mjs');
  const engine = require(portraitEngineModule);
  const thumb = fs.readFileSync(new URL('../web/gifts/5269.png', import.meta.url));
  const original = fs.readFileSync(new URL('../web/brand-logo.png', import.meta.url));
  const thumbUrl = 'https://p16.tiktokcdn.com/viewer~168x168.png';
  const originalUrl = 'https://p16.tiktokcdn.com/viewer~1024x1024.png';
  const upgrade = Promise.withResolvers();
  t.after(() => upgrade.resolve());
  const f = fixture(t, { host: {
    createPortraits: undefined,
    portraitContext: { engine: {
      ...engine,
      PortraitCache: class extends engine.PortraitCache {
        constructor(folder, options) {
          super(folder, { ...options, async download(url) {
            if (url === thumbUrl) return { bytes: thumb, extension: 'png' };
            assert.equal(url, originalUrl);
            await upgrade.promise;
            return { bytes: original, extension: 'png' };
          } });
        }
      },
      ProfileSources: class extends engine.ProfileSources {
        async get() { return [{ rank: 4, urls: [originalUrl] }]; }
      },
      VsPortraits: class extends engine.VsPortraits {
        async get() { return null; }
      },
    } },
  } });
  await f.host.connectLive('owner');
  f.callbacks().onChat({ username: 'viewer', user: { avatarThumb: thumbUrl } }, { username: 'owner', roomId: '123' });
  await until(() => f.host.getCachedProfile('viewer', { cacheOnly: true }).avatarWidth === 168);

  const server = await createLauncherServer({ ...f.host, channel: 'tikmng_preview', autoSelectOwner: false });
  t.after(() => server.close());
  const key = new URL(server.controlUrl).searchParams.get('key');
  const selected = await fetch(`${server.baseUrl}/api/live/player?key=${key}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ side: 'left', username: 'viewer' }),
  });
  assert.equal(selected.status, 200);
  const firstUrl = (await selected.json()).snapshot.owner.avatarUrl;
  assert.match(firstUrl, /[?&]v=portrait-/);
  const getImage = async url => {
    const response = await fetch(new URL(url, server.baseUrl));
    assert.equal(response.status, 200, url);
    return Buffer.from(await response.arrayBuffer());
  };
  assert.ok((await getImage(firstUrl)).equals(thumb), 'initial image matches the thumbnail');

  upgrade.resolve();
  const currentUrl = () => server.getBroadcastState().owner.avatarUrl;
  await until(() => currentUrl() !== firstUrl, 200);
  const upgradedUrl = currentUrl();
  assert.match(upgradedUrl, /[?&]v=portrait-/);
  assert.ok((await getImage(firstUrl)).equals(thumb), 'the old URL still serves the thumbnail');
  assert.ok((await getImage(upgradedUrl)).equals(original), 'the new URL serves the original');
  assert.ok((await getImage('/api/portrait?username=viewer')).equals(original));
  assert.ok((await getImage('/api/portrait?username=viewer&v=0')).equals(original));
  for (const url of [firstUrl, upgradedUrl]) {
    const forgedUrl = new URL(url, server.baseUrl);
    forgedUrl.searchParams.set('username', 'someone_else');
    assert.equal((await fetch(forgedUrl)).status, 404);
  }
  assert.equal((await fetch(`${server.baseUrl}/api/portrait?username=viewer&v=${f.filename}`)).status, 404);
});

test('busy LIVE thumbnail streams leave public lookups available for selected profiles', async t => {
  const { createDesktopPortraits } = require('../tools/desktop-portraits.cjs');
  const engine = require(portraitEngineModule);
  const sharp = require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'post-vs-visible-hd-'));
  const thumbnail = await sharp({ create: { width: 72, height: 72, channels: 3, background: '#806060' } }).png().toBuffer();
  const original = await sharp({ create: { width: 1080, height: 1080, channels: 3, background: '#608060' } }).png().toBuffer();
  const originalWait = Promise.withResolvers(), requested = [];
  const cache = createDesktopPortraits({ folder }, {
    ...engine,
    PortraitCache: class extends engine.PortraitCache {
      constructor(directory, options) {
        super(directory, { ...options, download: async url => ({
          bytes: url.endsWith('/original.png') ? original : thumbnail, extension: 'png',
        }) });
      }
    },
    ProfileSources: class {
      async get(username) {
        requested.push(username);
        await originalWait.promise;
        return [{ rank: 4, urls: [`https://p16.tiktokcdn.com/${username}/original.png`] }];
      }
      close() { originalWait.resolve(); }
    },
    VsPortraits: class { async get() { return null; } close() {} },
  });
  t.after(() => { originalWait.resolve(); cache.close(); fs.rmSync(folder, { recursive: true, force: true }); });
  for (let i = 0; i < 70; i++) {
    cache.observe({ username: `viewer_${i}`,
      user: { avatarThumb: `https://p16.tiktokcdn.com/viewer_${i}/thumb.png` } });
    await cache.idle();
  }
  assert.deepEqual(requested, [], 'unselected LIVE profiles do not occupy the public-page queue');
  assert.equal(cache.lookup('viewer_65', { cacheOnly: true }).avatarWidth, 72);
  cache.lookup('viewer_65', { forceRefresh: true, selectedPortrait: true });
  cache.lookup('viewer_66', { forceRefresh: true, selectedPortrait: true });
  assert.deepEqual(requested, ['viewer_65', 'viewer_66']);
  originalWait.resolve();
  await cache.idle();
  assert.equal(cache.lookup('viewer_65', { cacheOnly: true }).avatarWidth, 1080);
  assert.equal(cache.lookup('viewer_66', { cacheOnly: true }).avatarWidth, 1080);
  cache.lookup('viewer_65', { forceRefresh: true });
  assert.equal(requested.length, 2, 'the same selected profile is not fetched on every UI tick');
});

test('a delayed public portrait keeps a newer LIVE photo and idle normalizes the handle', async t => {
  const { createDesktopPortraits } = require('../tools/desktop-portraits.cjs');
  const engine = require(portraitEngineModule);
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'post-vs-newer-photo-'));
  const photo = fs.readFileSync(new URL('../web/brand-logo.png', import.meta.url));
  const pendingSource = Promise.withResolvers();
  const cache = createDesktopPortraits({ folder }, {
    ...engine,
    PortraitCache: class extends engine.PortraitCache {
      constructor(directory, options) {
        super(directory, { ...options, download: async () => ({ bytes:photo, extension:'png' }) });
      }
    },
    ProfileSources: class {
      async get() { await pendingSource.promise; return [{rank:4,urls:['https://p16.tiktokcdn.com/tos-avt/old~c5.png']}]; }
      close() { pendingSource.resolve(); }
    },
    VsPortraits: class { async get() { return null; } close() {} },
  });
  t.after(() => { pendingSource.resolve(); cache.close(); fs.rmSync(folder, {recursive:true,force:true}); });
  const observe = name => cache.observe({ username:'viewer', user:{avatarLarge:`https://p16.tiktokcdn.com/tos-avt/${name}~c5.png`} });
  observe('old');
  await cache.idle();
  cache.lookup(' @Viewer ', {forceRefresh:true});
  let finished = false;
  const waiting = cache.idle(' @Viewer ').then(() => { finished = true; });
  await delay(0);
  assert.equal(finished, false);
  observe('new');
  await until(() => cache.lookup('viewer', {cacheOnly:true}).avatarIdentity?.endsWith('/new'));
  pendingSource.resolve();
  await waiting;
  assert.match(cache.lookup('viewer', {cacheOnly:true}).avatarIdentity, /\/new$/);
});

test('complete local gift catalog works offline; empty shared catalogs do not erase it; updates persist', async t => {
  const f = fixture(t);
  assert.deepEqual(f.host.getGiftCatalog(), [{ id: '5269', name: 'TikTok', coins: 1, image: '/api/gift-image?id=5269' }]);
  assert.deepEqual(f.host.getGiftImage('5269'), f.png);
  assert.equal(f.host.getGiftImage('../secret'), null);
  await f.host.connectLive('owner');
  f.callbacks().onGifts([]);
  assert.equal(f.host.getGiftCatalog().length, 1);
  f.callbacks().onGifts([{ id: '5655', name: 'Gül', diamond_count: 1 }]);
  assert.equal(f.host.getGiftCatalog().length, 2);
  const cached = JSON.parse(fs.readFileSync(path.join(f.folder, 'gift-catalog-v1.json'), 'utf8'));
  assert.equal(cached.gifts.length, 2);
  const rows = f.host.getGiftCatalog(); rows[0].name = 'mutated';
  assert.equal(f.host.getGiftCatalog()[0].name, 'TikTok');
});

test('disconnect, unsubscribe and close dispose only the owned resources and suppress late events', async t => {
  const f = fixture(t);
  let received = 0;
  const unsubscribe = f.host.subscribeSharedEvents(() => received++);
  await f.host.connectLive('owner');
  unsubscribe();
  f.callbacks().onChat({ username: 'viewer' }, { username: 'owner', roomId: '123' });
  assert.equal(received, 0);
  assert.equal(f.host.disconnectLive().status, 'disconnected');
  f.callbacks().onChat({ username: 'late' }, { username: 'owner', roomId: '123' });
  assert.equal(f.host.getParticipants().some(row => row.username === 'late'), false);
  f.host.close(); f.host.close();
  assert.equal(f.calls.filter(call => call === 'bridge-close').length, 1);
  assert.equal(f.calls.filter(call => call === 'cache-close').length, 1);
  f.setStatus({ status: 'connected', username: 'owner', roomId: '123' });
  assert.equal(f.host.getLiveStatus().status, 'disconnected');
  await assert.rejects(f.host.connectLive('owner'), /closed/);
});

test('native readiness records local URLs, actual process IDs and offline state, then captures PNG', async t => {
  const { recordDesktopReady } = require('../tools/desktop.cjs');
  const f = fixture(t);
  const dataRoot = path.join(f.folder, 'user-data'), qaRoot = path.join(f.folder, 'qa');
  const gameState = { phase: 'idle', owner: null, opponent: null };
  let captures = 0;
  const result = await recordDesktopReady({
    host: { baseUrl: 'http://127.0.0.1:44231', controlUrl: 'http://127.0.0.1:44231/control?key=local-only',
      getBroadcastState: () => gameState },
    live: f.host,
    window: { id: 7, isDestroyed: () => false, webContents: { getOSProcessId: () => 1234,
      async capturePage() { captures++; return { toPNG: () => f.png }; } } },
  }, { dataRoot, qaRoot });
  const saved = JSON.parse(fs.readFileSync(path.join(dataRoot, 'desktop-ready.json'), 'utf8'));
  assert.equal(saved.baseUrl, 'http://127.0.0.1:44231');
  assert.equal(saved.controlUrl, 'http://127.0.0.1:44231/control?key=local-only');
  assert.equal(saved.mode, 'desktop'); assert.equal(saved.ready, true);
  assert.equal(saved.nativeWindowPid, process.pid); assert.equal(saved.rendererPid, 1234);
  assert.equal(saved.live.status, 'disconnected');
  assert.deepEqual(saved.state, gameState);
  assert.deepEqual(fs.readFileSync(path.join(qaRoot, 'desktop.png')), f.png);
  assert.equal(captures, 1); assert.equal(result.capturePath, path.join(qaRoot, 'desktop.png'));
  assert.equal(f.calls.some(call => Array.isArray(call) && call[0] === 'start'), false);
});

test('readiness rejects nonlocal hosts and treats capture failure as optional', async t => {
  const { recordDesktopReady } = require('../tools/desktop.cjs');
  const f = fixture(t);
  const settings = { dataRoot: path.join(f.folder, 'data'), qaRoot: path.join(f.folder, 'qa') };
  const window = { id: 1, isDestroyed: () => false, webContents: { getOSProcessId: () => 1234,
    async capturePage() { throw new Error('No capture available'); } } };
  await assert.rejects(recordDesktopReady({ host: { baseUrl: 'https://example.com', controlUrl: 'https://example.com/control?key=secret' },
    live: f.host, window }, settings), /local host URLs/);
  assert.equal(fs.existsSync(settings.dataRoot), false);
  await recordDesktopReady({ host: { baseUrl: 'http://127.0.0.1:44231', controlUrl: 'http://127.0.0.1:44231/control?key=local',
    getBroadcastState: () => ({ phase: 'idle' }) }, live: f.host, window }, settings);
  const saved = JSON.parse(fs.readFileSync(path.join(settings.dataRoot, 'desktop-ready.json'), 'utf8'));
  assert.equal(saved.ready, true); assert.equal(saved.capturePath, null);
  assert.equal(saved.captureError, 'Native capture unavailable.');
});
