'use strict';
// The real headless launcher and loopback broker run against a disposable inbox.
// SDK packets, the game process and remote image bytes are fixture effects.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { EventEmitter } = require('node:events');
const { createHash } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const { runDesktop } = require('../desktop.cjs');
const { createActions } = require('../bridge/lib/actions.cjs');
const { createLive } = require('../bridge/lib/live.cjs');
const { createPortraitCache } = require('../bridge/lib/portraits.cjs');
const { createGameLiveServer } = require('../../../outputs/launcher-update-8.0.0/launcher/lib/game-live-server.cjs');

const room = '7560000000000000001';
const otherRoom = '7560000000000000002';
const channel = 'watched_channel';
const avatar = 'https://p16-sign.tiktokcdn.com/avatar.webp?example=token';
const avatarKey = (id, inRoom = room) => createHash('sha256')
  .update(JSON.stringify(['carrot-live-portrait-v1', inRoom, id])).digest('hex');
const bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9ZkAAAAASUVORK5CYII=', 'base64');
const packet = (msgId, createTime = String(Date.now())) => ({
  common: { msgId, roomId: room, createTime },
  content: ' \tMaNgA ',
  user: { id: '7300000000000000001', displayId: 'maNgao7tv', nickname: 'MaNga',
    avatarLarge: { urlList: [avatar] }, avatarThumb: { urlList: ['https://p16-sign.tiktokcdn.com/thumb.png'] } }
});

async function until(predicate) {
  for (let n = 0; n < 300; n++) {
    if (predicate()) return;
    await delay(10);
  }
  assert.fail('Timed out waiting for the local fixture');
}

test('SDK chat authorization requires the verified sender, room, freshness and event ID', () => {
  const actions = createActions();
  const since = Date.now();
  const context = { username: channel, roomId: room, since };
  const good = packet('7100000000000000001', String(Math.floor(since / 1000)));
  const bad = [
    { ...good, content: '!manga' }, { ...good, content: 'manga manga' }, { ...good, content: 'manga!' },
    { ...good, user: { ...good.user, displayId: 'someone_else', nickname: '@mangao7tv' }, username: 'mangao7tv' },
    { ...good, user: { ...good.user, uniqueId: 'someone_else' } },
    { ...good, user: { ...good.user, id: undefined }, userId: good.user.id },
    { ...good, user: { ...good.user, userIdStr: '8000000000000000001' } },
    { ...good, userId: '8000000000000000001' },
    { ...good, user: undefined, username: 'mangao7tv', nickname: 'mangao7tv', userId: good.user.id },
    { ...good, user: undefined, uniqueId: 'mangao7tv', id: good.user.id },
    { ...good, common: { ...good.common, roomId: undefined } },
    { ...good, roomId: otherRoom }, { ...good, broadcastChannel: 'other_channel' },
    { ...good, common: { ...good.common, msgId: '0' } },
    { ...good, common: { ...good.common, createTime: undefined } },
    { ...good, common: { ...good.common, createTime: String(since - 60000) } },
    { ...good, common: { ...good.common, isHistory: true } },
    { ...good, synthetic: true }, { ...good, isTest: true }, { ...good, source: 'replay' }
  ];
  for (const value of bad) assert.equal(actions.prepareChat(value, context), null, JSON.stringify(value));
  for (const meta of [{ initial: true }, { replay: true }, { source: 'test' }, { channel: 'other_channel' }, { roomId: otherRoom }])
    assert.equal(actions.prepareChat(good, { ...context, meta }), null);
  assert.equal(actions.prepareChat(good, { ...context, roomId: '' }), null);
  assert.equal(actions.receiptCount, 0);

  const accept = actions.prepareChat(good, context);
  const action = accept();
  assert.deepEqual(action, { type: 'action', id: action.id, action: 'giant_helper_timed', amount: 60,
    sender: { username: 'mangao7tv', userId: good.user.id, nickname: 'MaNga', avatarUrl: avatar,
      avatarRank: 4, portraitKey: avatarKey(good.user.id) },
    presentation: { source: 'chat', actionCount: 2 } });
  assert.match(action.id, /^[a-f0-9]{64}$/);
  assert.equal(accept(), null);
  assert.equal(actions.prepareChat(good, { ...context, username: 'alternate_subscription' }), null);

  const flat = { comment: 'manga', uniqueId: 'mangao7tv', nickname: 'MaNga', userId: good.user.id,
    roomId: room, msgId: good.common.msgId, createTime: good.common.createTime, profilePictureUrl: avatar };
  assert.equal(createActions().prepareChat(flat, context)().id, action.id, 'Stable receipt across transport and process restart');
});

test('standalone connection drops pre-connect and SDK envelope history through the same owner', async t => {
  const actions = createActions(), received = [];
  const sdk = new EventEmitter(), transport = new EventEmitter();
  transport.on('protoMessageFetchResult', batch => {
    for (const row of batch.messages) sdk.emit('chat', row.decodedData.data);
  });
  let starts = 0;
  sdk.connect = async () => {
    starts++;
    sdk.emit('websocketConnected', transport);
    sdk.emit('chat', packet('initial'));
    sdk.isConnected = true;
    return { roomId: room };
  };
  sdk.disconnect = () => { sdk.isConnected = false; };
  const live = createLive({ env: {}, ownerGuard: async () => [], createConnection: async () => sdk,
    onGift() {}, onStatus() {}, onChat(payload, context) {
      const accept = actions.prepareChat(payload, context);
      if (accept) received.push(accept());
    } });
  t.after(() => live.close());
  await live.start(channel);
  assert.equal(live.status().status, 'connected');
  const publish = (msgId, isHistory) => transport.emit('protoMessageFetchResult', { messages: [
    { isHistory, decodedData: { type: 'WebcastChatMessage', data: packet(msgId) } }
  ] });
  publish('fresh', true);
  assert.deepEqual(received, []);
  publish('fresh', false);
  publish('fresh', false);
  assert.equal(received.length, 1);
  assert.equal(starts, 1);
  live.stop();
  publish('later', false);
  assert.equal(received.length, 1);
});

test('journal owner needs an independently reported room and drains history before chat', async t => {
  const actions = createActions(), received = [];
  let polls = 0;
  const row = (seq, id) => ({ seq, value: { ...packet(id), type: 'chat' } });
  const batches = [
    () => ({ events: [row(1, 'first-backlog')] }),
    () => ({ events: [row(2, 'unverified-room')] }),
    () => ({ roomId: room, events: [row(3, 'room-attach-backlog')] }),
    () => ({ roomId: room, events: [
      { seq: 4, value: { type: 'chat', username: 'mangao7tv', comment: 'manga', eventId: 'publisher-summary' } },
      row(5, 'real-chat')
    ] }),
    () => ({ roomId: room, sessionId: 'second', events: [row(1, 'journal-restart-backlog')] }),
    () => ({ roomId: room, sessionId: 'second', events: [row(2, 'real-chat'), row(3, 'another-chat')] })
  ];
  const live = createLive({ env: { MNG_LIVE_OWNER_URL: 'http://127.0.0.1:1', MNG_LIVE_OWNER_TOKEN: 'fixture-token' },
    pollMs: 1, ownerGuard() { assert.fail('Journal owner must remain the sole owner.'); },
    async request(_url, route) {
      if (route === '/connect') return {};
      const batch = batches[polls++]?.() || { roomId: room, sessionId: 'second', events: [] };
      return { schemaVersion: 1, sessionId: batch.sessionId || 'first',
        status: { status: 'connected', username: channel, roomId: batch.roomId }, events: batch.events };
    },
    onStatus() {}, onGift() {}, onChat(payload, context) {
      const accept = actions.prepareChat(payload, context);
      if (accept?.()) received.push(payload.common.msgId);
    } });
  t.after(() => live.close());
  await live.start(channel);
  await until(() => polls >= batches.length);
  assert.deepEqual(received, ['real-chat', 'another-chat']);
});

test('Launcher 8 SSE chat creates one durable two-robot inbox command and an async portrait file', async t => {
  const observers = new Set();
  const status = { status: 'connected', username: channel, roomId: room };
  let starts = 0, attaches = 0, directConnections = 0, seenChats = 0;
  const broker = await createGameLiveServer({
    async ensureLive(name) { attaches++; assert.equal(name, channel); return status; },
    getStatus: () => status,
    observe(observer) { observers.add(observer); return () => observers.delete(observer); }
  });
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'carrot-live-chat-check-'));
  const gameRoot = path.join(root, 'game'), dataRoot = path.join(root, 'data'), io = path.join(gameRoot, 'control');
  const inbox = path.join(io, 'inbox');
  const pending = path.join(dataRoot, 'tikmng-outgoing-v1.json');
  const app = Object.assign(new EventEmitter(), { setName() {}, setPath() {}, getPath: () => root,
    requestSingleInstanceLock: () => true, whenReady: async () => {}, quit() { this.emit('before-quit'); } });
  t.after(async () => {
    app.quit();
    await broker.close();
    const real = fs.realpathSync(root);
    assert.equal(path.dirname(real), fs.realpathSync(os.tmpdir()));
    assert.ok(path.basename(real).startsWith('carrot-live-chat-check-'));
    fs.rmSync(real, { recursive: true });
  });
  let finishImage, loads = 0;
  const image = new Promise(resolve => { finishImage = resolve; });
  const runtime = runDesktop({ app, ipcMain: { handle() {} }, nativeImage: {
    createFromBuffer(input) {
      assert.deepEqual(input, bytes);
      return { getSize: () => ({ width: 1, height: 1 }), isEmpty: () => false,
        resize: () => ({ toPNG: () => bytes }) };
    }
  } }, {
    env: { CARROT_GAME_ROOT: gameRoot, CARROT_USER_DATA: dataRoot, CARROT_LAUNCH_USERNAME: channel,
      MNG_SHARED_LIVE_URL: broker.url, MNG_SHARED_LIVE_TOKEN: broker.token },
    ensureGame: async () => { starts++; return { attached: false, child: new EventEmitter() }; },
    loadPortrait(url) { loads++; assert.equal(url, avatar); return image; },
    createLive(options) {
      return createLive({ ...options, ownerGuard() { assert.fail('Shared startup must not probe for a separate owner.'); },
        createConnection() { directConnections++; assert.fail('Shared startup must not open a direct SDK connection.'); },
        onChat(payload, context) { seenChats++; options.onChat(payload, context); }
      });
    }
  });
  await runtime.ready;
  assert.equal(runtime.state().status.status, 'connected');
  assert.equal(observers.size, 1);
  assert.equal(attaches, 1);
  assert.equal(starts, 1);
  assert.equal(directConnections, 0);

  for (let n = 0; n < 128; n++) fs.writeFileSync(path.join(inbox, `busy-${n}.json`), '{}');
  const publish = (value, chatStatus = status) => {
    for (const observer of observers) observer.event('chat', value, chatStatus);
  };
  const good = packet('7100000000000000002');
  publish({ ...good, synthetic: true });
  publish({ ...good, common: { ...good.common, roomId: otherRoom } });
  publish({ ...good, user: { ...good.user, displayId: 'other_viewer', nickname: 'mangao7tv' } });
  publish(good, { ...status, roomId: otherRoom });
  publish(good);
  publish(good);
  await until(() => seenChats === 5 && runtime.state().pendingActions === 1);
  const saved = JSON.parse(fs.readFileSync(pending, 'utf8')).pending;
  assert.equal(saved.length, 1);
  assert.equal(saved[0].amount, 60);
  assert.equal(saved[0].presentation.actionCount, 2);
  assert.equal(loads, 0);

  fs.unlinkSync(path.join(inbox, 'busy-0.json'));
  await runtime.drain();
  const queued = fs.readdirSync(inbox).filter(file => /^[a-f0-9]{64}\.json$/.test(file));
  assert.equal(queued.length, 1);
  const key = avatarKey(good.user.id);
  const portrait = path.join(io, 'portraits', key + '.png');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(inbox, queued[0]), 'utf8')), {
    Id: saved[0].id, Action: 'giant_helper_timed', Amount: 60, Text: '', Sender: 'MaNga',
    SenderHandle: 'mangao7tv', Source: 'chat', TriggerCount: 0,
    GiftName: '', GiftId: '', Avatar: key, Triggers: 2, GiftCount: 1
  });
  assert.deepEqual(JSON.parse(fs.readFileSync(pending, 'utf8')).pending, []);
  assert.equal(fs.existsSync(portrait), false, 'Native receives its stable key before the photo finishes');
  assert.equal(loads, 1);
  finishImage(bytes);
  await until(() => fs.existsSync(portrait));
  assert.deepEqual(fs.readFileSync(portrait), bytes);
  assert.deepEqual(fs.readdirSync(path.dirname(portrait)), [key + '.png']);
  let redownloads = 0;
  const reopened = createPortraitCache(path.dirname(portrait), {}, () => { redownloads++; });
  assert.equal(reopened.getFor(key, [{ url: avatar, rank: 1 }]), key);
  assert.equal(redownloads, 0);

  fs.unlinkSync(path.join(inbox, 'busy-1.json'));
  const another = { ...good, common: { ...good.common, msgId: '7100000000000000003', createTime: String(Date.now()) } };
  publish(good);
  publish(another);
  publish(another);
  await until(() => seenChats === 8);
  const commands = fs.readdirSync(inbox).filter(file => /^[a-f0-9]{64}\.json$/.test(file))
    .map(file => JSON.parse(fs.readFileSync(path.join(inbox, file), 'utf8')));
  assert.equal(commands.length, 2);
  assert.equal(new Set(commands.map(command => command.Id)).size, 2);
  for (const command of commands) {
    assert.equal(command.Action, 'giant_helper_timed');
    assert.equal(command.Triggers, 2);
    assert.equal(command.Amount / command.Triggers, 30);
    assert.equal(command.Sender, 'MaNga');
    assert.equal(command.Avatar, key);
  }
  assert.equal(loads, 1);
});
