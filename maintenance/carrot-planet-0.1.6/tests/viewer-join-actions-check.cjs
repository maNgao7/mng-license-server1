'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createActions, validateRules, validateInteractions } = require('../bridge/lib/actions.cjs');
const { createOutgoing } = require('../bridge/lib/outgoing.cjs');
const { viewerJoinChat, validateViewerJoin, viewerIsActive, queueChatAction, nativeChatAction } = require('../bridge/lib/viewer-join.cjs');
const since = 1800000000000, room = '7560000000000000001';
const context = { username: 'owner', roomId: room, since };
const packet = (id, text = 'katıl') => ({ common: { msgId: id, roomId: room, createTime: String(since) }, content: text,
  user: { id: '7300000000000000001', displayId: '@ViEwEr.1', nickname: 'Görünen Ad',
    avatarLarge: { urlList: ['https://p16.tiktokcdn.com/fixture.png'] } } });
const ingest = (actions, value, ctx = context) => actions.prepareChat(value, ctx)?.() || null;

test('join issue time is captured once at prepareChat, before callback or queue delay', t => {
  let clock = since, reads = 0;
  t.mock.method(Date, 'now', () => { reads++; return clock; });
  const actions = createActions();
  const accept = actions.prepareChat({ ...packet('issued-once'), joinIssuedAtMs: 1 }, context);
  assert.equal(reads, 1);
  clock += 120000;
  const action = accept();
  assert.equal(action.joinIssuedAtMs, since);
  const queued = queueChatAction(action);
  assert.equal(queued.joinIssuedAtMs, since);
  clock += 120000;
  assert.equal(nativeChatAction(JSON.parse(JSON.stringify(queued))), 'viewer_join');
  assert.equal(queued.joinIssuedAtMs, since);
  assert.equal(reads, 1, 'Callback, envelope and native conversion must never restamp a join');
});

test('native join delivery rejects missing, nonpositive, fractional and unsafe issue timestamps', () => {
  const action = ingest(createActions(), packet('timestamp-validation'));
  for (const joinIssuedAtMs of [undefined, null, 0, -1, 1.5, '1800000000000', true, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    const invalid = { ...action, joinIssuedAtMs };
    assert.throws(() => nativeChatAction(invalid), /katılım/);
    assert.throws(() => nativeChatAction(queueChatAction(invalid)), /katılım/);
  }
  for (const joinIssuedAtMs of [1, since, Number.MAX_SAFE_INTEGER])
    assert.equal(nativeChatAction(queueChatAction({ ...action, joinIssuedAtMs })), 'viewer_join');
  const gift = { action: 'plant', amount: 113 };
  assert.equal(queueChatAction(gift), gift);
  assert.equal(nativeChatAction(gift), 'plant');
  assert.deepEqual(gift, { action: 'plant', amount: 113 });
});

test('one hundred distinct viewers join once each, then rejoin only on a fresh message after expiry', () => {
  const active=new Set(),actions=createActions({isViewerActive:username=>active.has(username)}),events=[];
  for(let i=0;i<100;i++){
    const value=packet('hundred-'+i,i%2?'KATIL':'katıl');
    value.user={...value.user,id:String(7300000000000000001n+BigInt(i)),displayId:'viewer_'+i};
    events.push(value);const result=ingest(actions,value);
    assert.equal(result.action,'viewer_join');assert.equal(result.amount,60);
    assert.equal(result.sender.username,'viewer_'+i);active.add(result.sender.username);
    assert.equal(ingest(actions,value),null);
    assert.equal(ingest(actions,{...value,common:{...value.common,msgId:'active-'+i}}),null);
  }
  assert.equal(active.size,100);active.clear();
  for(const [i,value]of events.entries()){
    assert.equal(ingest(actions,value),null,'expired original receipt cannot spawn again');
    assert.equal(ingest(actions,{...value,common:{...value.common,msgId:'active-'+i}}),null,'active-time message stays consumed');
    assert.equal(ingest(actions,{...value,common:{...value.common,msgId:'rejoin-'+i}}).sender.username,'viewer_'+i);
  }
});

test('only a standalone trimmed Turkish katıl/katil command joins, across I spellings', () => {
  const actions = createActions();
  for (const [index, text] of ['katıl', 'katil', 'KATIL', 'KATİL', 'KATıL', 'KaTıL', '\n\t katıl  ', 'KATI\u0307L'].entries()) {
    const result = ingest(actions, packet('valid-' + index, text));
    assert.equal(result.action, 'viewer_join', text); assert.equal(result.amount, 60);
    assert.equal(result.sender.username, 'viewer.1'); assert.equal(result.sender.nickname, 'Görünen Ad');
    assert.match(result.sender.portraitKey, /^[a-f0-9]{64}$/);
    assert.deepEqual(result.presentation, { source: 'chat', actionCount: 1 });
  }
  const before = actions.receiptCount;
  for (const text of ['!katıl', 'katıl!', 'katıl şimdi', 'kat ıl', 'yeniden katıl', 'katil katil', 'kat\u200bil', '', null, 1])
    assert.equal(ingest(actions, packet('invalid-' + String(text), text)), null);
  assert.equal(actions.receiptCount, before);
});

test('flat, nested and snake-case SDK identities retain a stable handle; nicknames never authorize', () => {
  const good = packet('identity');
  const variants = [good,
    { comment: 'katil', uniqueId: '@VIEWER.1', nickname: 'Other name', userId: good.user.id,
      room_id: room, msg_id: 'identity', create_time: since },
    { common: { msg_id: 'identity', room_id: room, create_time: String(since / 1000) }, message: 'KATIL',
      userInfo: { user_id_str: good.user.id, unique_id: 'viewer.1', nickName: 'Başka ad' } }
  ];
  const results = variants.map(value => ingest(createActions(), value));
  assert.equal(new Set(results.map(result => result.id)).size, 1);
  for (const result of results) assert.equal(result.sender.username, 'viewer.1');
  for (const bad of [
    { ...good, user: { nickname: 'viewer.1' } },
    { ...good, user: { username: 'viewer.1', nickname: 'katıl' } },
    { ...good, user: { ...good.user, displayId: undefined }, username: 'viewer.1' },
    { ...good, user: { ...good.user, uniqueId: 'someone_else' } },
    { ...good, user: { ...good.user, id: '9', userIdStr: '10' } },
    { ...good, userId: '9' },
    { ...good, user: { ...good.user, displayId: '../viewer' } }
  ]) assert.equal(ingest(createActions(), bad), null);
  // Display-name changes cannot turn the same SDK message into another join.
  const actions = createActions(); assert.ok(ingest(actions, good));
  assert.equal(ingest(actions, { ...good, user: { ...good.user, nickname: 'Renamed' } }), null);
});

test('room, attach freshness, history, source and original message identity are required', () => {
  const good = packet('guard');
  for (const bad of [
    { ...good, common: { ...good.common, roomId: undefined } },
    { ...good, room_id: '12345' }, { ...good, broadcastChannel: 'someone_else' },
    { ...good, common: { ...good.common, createTime: String(since - 1000) } },
    { ...good, common: { ...good.common, createTime: undefined } },
    { ...good, common: { ...good.common, msgId: '0' } },
    { ...good, common: { ...good.common, isHistory: true } },
    { ...good, user: { ...good.user, isReplay: true } },
    { ...good, historical: 'true' }, { ...good, isTest: true }, { ...good, synthetic: 1 }, { ...good, source: 'replay' }
  ]) assert.equal(viewerJoinChat(bad, context), null);
  for (const meta of [{ isInitial: true }, { replay: true }, { source: 'test' }, { channel: 'other' }, { roomId: '12345' }])
    assert.equal(ingest(createActions(), good, { ...context, meta }), null);
  for (const extra of [{ since: undefined }, { since: since + 1 }, { roomId: '' }, { roomId: '12345' }])
    assert.equal(ingest(createActions(), good, { ...context, ...extra }), null);
});

test('active messages consume receipts without extending; expiry requires a genuinely fresh message', () => {
  let state = { viewerRabbits: [] };
  const actions = createActions({ isViewerActive: username => viewerIsActive(state, username) });
  assert.ok(ingest(actions, packet('first')));
  state.viewerRabbits = [{ username: '@VIEWER.1', sender: 'any nickname', remaining: 0.01 }];
  assert.equal(ingest(actions, packet('active')), null);
  assert.equal(actions.receiptCount, 2);
  state.viewerRabbits[0].remaining = 0;
  for (const id of ['first', 'active']) assert.equal(ingest(actions, packet(id)), null);
  assert.ok(ingest(actions, packet('after-expiry')));
  state.viewerRabbits = [{ username: 'someone_else', sender: 'viewer.1', remaining: 60 }];
  assert.ok(ingest(actions, packet('nickname-is-not-membership')));
});

test('disabled messages stay consumed after enable and never become replay joins', () => {
  const actions = createActions(); actions.configure([], {}, { enabled: false, seconds: 37 });
  assert.equal(ingest(actions, packet('disabled')), null); assert.equal(actions.receiptCount, 1);
  actions.configure([], {}, { enabled: true, seconds: 37 });
  assert.equal(ingest(actions, packet('disabled')), null);
  assert.equal(ingest(actions, packet('enabled')).amount, 37);
  for (const seconds of [1, 3600]) {
    actions.configure([], {}, { enabled: true, seconds });
    assert.equal(ingest(actions, packet('duration-' + seconds)).amount, seconds);
  }
});

test('aliases, receipts and pending join survive an atomic outbox restart', () => {
  let disk, active = false, failWrite = false;
  const io = { existsSync: () => disk !== undefined, statSync: () => ({ size: Buffer.byteLength(disk) }), readFileSync: () => disk };
  const open = (send = () => false) => {
    const actions = createActions({ isViewerActive: () => active });
    const queue = createOutgoing('fixture', { io, send,
      write(file, value) { if (failWrite) throw Error('disk'); disk = JSON.stringify(value); },
      snapshotState: () => actions.snapshot(), restoreState: value => actions.restore(value), stateVersion: () => actions.revision });
    queue.load();
    return { actions, queue, deliver(value) { const accept = actions.prepareChat(value, context); return accept ? queue.accept(() => queueChatAction(accept())) : false; } };
  };
  let session = open();
  assert.equal(session.deliver({ ...packet('M'), eventId: 'A' }), true);
  const firstId = JSON.parse(disk).pending[0].id;
  const firstIssuedAt = JSON.parse(disk).pending[0].joinIssuedAtMs;
  assert.ok(Number.isSafeInteger(firstIssuedAt) && firstIssuedAt > 0);
  assert.equal(nativeChatAction(JSON.parse(disk).pending[0]), 'viewer_join');
  assert.equal(session.deliver({ ...packet('M'), eventId: 'B' }), false);
  const delivered = [];
  session = open(action => delivered.push({ ...action, action: nativeChatAction(action) }));
  assert.equal(session.deliver(packet('B')), false);
  session.queue.flush();
  assert.equal(delivered[0].id, firstId); assert.equal(delivered[0].action, 'viewer_join');
  assert.equal(delivered[0].joinIssuedAtMs, firstIssuedAt);
  assert.equal(JSON.parse(disk).pending.length, 0);
  active = true; assert.equal(session.deliver(packet('while-active')), false);
  active = false; session = open();
  assert.equal(session.deliver(packet('while-active')), false);
  assert.equal(session.deliver(packet('genuinely-new')), true);
  failWrite = true;
  assert.throws(() => session.deliver(packet('unsaved')), /kaydedilemedi/);
  assert.equal(session.queue.unsaved, true);
  failWrite = false; session.queue.save();
  session = open(); assert.equal(session.deliver(packet('unsaved')), false);
  assert.equal(session.queue.count, 2);
});

test('outbox capacity reserves before join receipts; failed cleanup retries the same native ID', () => {
  let disk, failCleanup = false;
  const sent = [], actions = createActions();
  const queue = createOutgoing('fixture', { limit: 1,
    io: { existsSync: () => false },
    write(file, value) { if (failCleanup && value.pending.length === 0) throw Error('cleanup'); disk = JSON.stringify(value); },
    send(action) { sent.push([nativeChatAction(action), action.id]); },
    snapshotState: () => actions.snapshot(), stateVersion: () => actions.revision });
  const deliver = value => queue.accept(() => queueChatAction(actions.prepareChat(value, context)?.()));
  deliver(packet('one'));
  assert.throws(() => deliver(packet('two')), /kuyruğu dolu/); assert.equal(actions.receiptCount, 1);
  failCleanup = true; assert.throws(() => queue.flush(), /kaydedilemedi/);
  failCleanup = false; queue.flush();
  assert.deepEqual(sent[0], sent[1]); assert.equal(sent[0][0], 'viewer_join');
  assert.equal(JSON.parse(disk).pending.length, 0);
  deliver(packet('two')); assert.equal(actions.receiptCount, 2);
});

test('viewer_join is private chat delivery, never a gift, engagement or test action', () => {
  assert.throws(() => validateRules([{ giftId: '1', action: 'viewer_join', amount: 60 }]), /Unknown/);
  assert.throws(() => validateInteractions({ follow: { enabled: true, action: 'viewer_join', amount: 60 } }), /Unknown/);
  assert.throws(() => require('../desktop.cjs').checkedAction('viewer_join', 60), /Unknown/);
  assert.deepEqual(validateViewerJoin(undefined), { enabled: true, seconds: 60 });
  assert.deepEqual(validateViewerJoin({ enabled: false, seconds: 37 }), { enabled: false, seconds: 37 });
  for (const value of [null, false, {}, { enabled: 1, seconds: 60 }, ...[0, 3601, 1.5, '60', NaN].map(seconds => ({ enabled: true, seconds }))])
    assert.throws(() => validateViewerJoin(value));
  assert.throws(() => nativeChatAction({ action: 'helper_timed', chatCommand: 'viewer_join', amount: 0 }));
});

test('receipt exhaustion fails closed without evicting old viewer messages', () => {
  const actions = createActions({ maxReceipts: 1 });
  assert.ok(ingest(actions, packet('one')));
  assert.throws(() => ingest(actions, packet('two')), /capacity/);
  assert.equal(actions.receiptCount, 1); assert.equal(ingest(actions, packet('one')), null);
});
