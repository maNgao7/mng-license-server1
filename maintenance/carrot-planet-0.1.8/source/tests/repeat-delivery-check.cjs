'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const { createActions } = require('../bridge/lib/actions.cjs');
const { createLive } = require('../bridge/lib/live.cjs');
const { createSettingsStore } = require('../desktop.cjs');
const room = '7560000000000000001';
const context = { username: 'owner', roomId: room };

test('five cumulative gifts produce five units total including mirrored wrappers and final repeats', () => {
  const actions = createActions();
  actions.configure([{ giftId: '5269', action: 'plant', amount: 10000 }]);
  const packet = (count, msgId, eventId) => ({ giftId: '5269', giftType: 1,
    groupId: 'series', repeatCount: count, common: { msgId }, eventId, username: 'viewer' });
  let amount = 0;
  for (const [count, msg, wrapper] of [[2,'a','one'], [2,'a','two'], [5,'b','three'], [5,'c','final'], [3,'d','old']]) {
    const action = actions.ingest(packet(count, msg, wrapper), context);
    amount += action?.amount || 0;
  }
  assert.equal(amount, 50000);
  const single = { ...packet(5, 'single', 'wrap-a'), giftType: 0 };
  assert.equal(actions.ingest(single, context).amount, 50000);
  assert.equal(actions.ingest({ ...single, eventId: 'wrap-b' }, context), null);
});

test('one 100-like threshold is applied once across wrappers and earns again on a new threshold', () => {
  const actions = createActions();
  actions.configure([], { like: { enabled: true, threshold: 100, action: 'plant_creature', amount: 1000 } });
  const packet = (count, msg, eventId) => ({ username: 'viewer', likeCount: count, common: { msgId: msg }, eventId });
  assert.equal(actions.ingestInteraction('like', packet(70,'a','wrap-a'), context), null);
  assert.equal(actions.ingestInteraction('like', packet(30,'b','wrap-b'), context).amount, 1000);
  assert.equal(actions.ingestInteraction('like', packet(30,'b','another-wrapper'), context), null);
  assert.equal(actions.ingestInteraction('like', packet(100,'c','new'), context).amount, 1000);
});

test('SDK historical gift/like/follow objects are filtered before they reach action callbacks', async () => {
  const transport = new EventEmitter();
  const connection = new EventEmitter();
  connection.connect = async () => {
    connection.isConnected = true;
    connection.emit('websocketConnected', transport);
    return { roomId: room, isConnected: true };
  };
  connection.disconnect = () => { connection.isConnected = false; };
  const received = [];
  const live = createLive({ createConnection: async () => connection, ownerGuard: async () => [],
    onStatus() {}, onGift: () => received.push('gift'), onLike: () => received.push('like'), onFollow: () => received.push('follow') });
  try {
    await live.start('owner');
    assert.equal(live.status().status, 'connected');
    for (const type of ['gift','like','follow']) {
      const history = { common: { msgId: type } };
      transport.emit('protoMessageFetchResult', { messages: [{ isHistory: true, decodedData: { type: 'WebcastMessage', data: history } }] });
      connection.emit(type, history);
      connection.emit(type, { common: { msgId: 'new-' + type } });
    }
    assert.deepEqual(received, ['gift','like','follow']);
  } finally { live.close(); }
});

test('saved gift quantities and engagement choices are the next session defaults', () => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'carrot-settings-repeat-'));
  const file = path.join(dir, 'settings.json');
  const chosen = { schema: 1, rules: [
    { giftId: '5269', action: 'plant', amount: 10000 },
    { giftId: '5319', action: 'fart_big', amount: 5 }
  ], interactions: { like: { enabled: true, threshold: 100, action: 'plant_creature', amount: 1000 },
    follow: { enabled: true, action: 'giant_helper_timed', amount: 30 } } };
  try {
    createSettingsStore(file).save(chosen);
    for (let i = 0; i < 3; i++) assert.deepEqual(createSettingsStore(file).load(), { ...chosen, viewerJoin: { enabled: true, seconds: 60 } });
  } finally { if (fs.existsSync(file)) fs.unlinkSync(file); fs.rmdirSync(dir); }
});

test('restart restores combo maxima, like remainder and pending commands from the same commit', () => {
  const { createOutgoing } = require('../bridge/lib/outgoing.cjs');
  let disk;
  const io = { existsSync: () => disk !== undefined, statSync: () => ({ size: Buffer.byteLength(disk) }), readFileSync: () => disk };
  const open = () => {
    const actions = createActions();
    actions.configure([{ giftId: '5269', action: 'plant', amount: 10000 }],
      { like: { enabled: true, threshold: 100, action: 'plant_creature', amount: 1000 } });
    const queue = createOutgoing('fixture', { io, write: (file, value) => { disk = JSON.stringify(value); }, send: () => false,
      snapshotState: () => actions.snapshot(), restoreState: value => actions.restore(value), stateVersion: () => actions.revision });
    queue.load();
    return { actions, queue };
  };
  const gift = count => ({ username: 'viewer', giftId: '5269', giftType: 1, groupId: 'combo', repeatCount: count, eventId: 'gift-' + count });
  const like = (eventId, likeCount) => ({ username: 'viewer', eventId, likeCount });
  let session = open();
  session.queue.accept(() => session.actions.ingest(gift(2), context));
  session.queue.accept(() => session.actions.ingestInteraction('like', like('like-a',70), context));
  session = open();
  assert.equal(session.queue.count, 1);
  assert.equal(session.queue.accept(() => session.actions.ingest(gift(2), context)), false);
  session.queue.accept(() => session.actions.ingest(gift(5), context));
  session.queue.accept(() => session.actions.ingestInteraction('like', like('like-b',30), context));
  const stored = JSON.parse(disk);
  assert.deepEqual(stored.pending.map(action => action.amount), [20000,30000,1000]);
  session = open();
  assert.equal(session.queue.accept(() => session.actions.ingestInteraction('like', like('like-b',30), context)), false);
  session.queue.accept(() => session.actions.ingestInteraction('like', like('like-c',100), context));
  assert.equal(JSON.parse(disk).pending.length, 4);
  assert.equal(JSON.parse(disk).pending[3].amount, 1000);
});

test('failed remainder-only persistence blocks a clean exit until progress is committed', () => {
  const { createOutgoing } = require('../bridge/lib/outgoing.cjs');
  let disk, failWrite = false;
  const actions = createActions();
  actions.configure([], { like: { enabled: true, threshold: 100, action: 'plant', amount: 1000 } });
  const queue = createOutgoing('fixture', {
    io: { existsSync: () => disk !== undefined, statSync: () => ({ size: Buffer.byteLength(disk) }), readFileSync: () => disk },
    write(file, value) { if (failWrite) throw Error('disk unavailable'); disk = JSON.stringify(value); }, send: () => true,
    snapshotState: () => actions.snapshot(), restoreState: value => actions.restore(value), stateVersion: () => actions.revision
  });
  const like = (eventId, likeCount) => () => actions.ingestInteraction('like', { username: 'viewer', eventId, likeCount }, context);
  queue.accept(like('first', 30));
  assert.equal(queue.unsaved, false);
  failWrite = true;
  assert.throws(() => queue.accept(like('second', 40)), /kaydedilemedi/);
  assert.equal(queue.count, 0);
  assert.equal(queue.unsaved, true);
  assert.equal(JSON.parse(disk).normalization.remainders[0][1], 30);
  failWrite = false; queue.save();
  assert.equal(queue.unsaved, false);
  assert.equal(JSON.parse(disk).normalization.remainders[0][1], 70);
  assert.equal(queue.accept(like('second', 40)), false);
  assert.equal(queue.accept(like('third', 30)), true);
  assert.equal(queue.count, 1);
});
