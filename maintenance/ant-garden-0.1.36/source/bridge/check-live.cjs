'use strict';
// Narrow offline connection regression. Normal desktop connect commands use the
// real bridge/session/actions/outgoing code; SDK and broker transports are fake.
// No Electron, game, account, network request or installed D: file is used.
const assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');
const { EventEmitter } = require('node:events');
const { atomic, runDesktop, checkedAction, DEFAULT_SETTINGS, createSettingsStore } = require('../desktop.cjs');
const { validateRules, validateInteractions } = require('./lib/actions.cjs');
const { createLive } = require('./lib/live.cjs');
const { classifyLiveFailure } = require('./runtime/live-failure.cjs');
const roomId = '7560000000000000001';
const settle = async () => { for (let i = 0; i < 5; i++) await new Promise(setImmediate); };

function fakeTimers() {
  let now = 0, seq = 0;
  const tasks = new Map();
  return {
    setTimeout(fn, ms) { const id = ++seq; tasks.set(id, { fn, at: now + ms }); return id; },
    clearTimeout(id) { tasks.delete(id); },
    get size() { return tasks.size; },
    async advance(ms) {
      const end = now + ms;
      for (let count = 0; ; count++) {
        assert.ok(count < 1000, 'Timer loop must remain bounded');
        const next = [...tasks].sort((a, b) => a[1].at - b[1].at)[0];
        if (!next || next[1].at > end) break;
        now = next[1].at; tasks.delete(next[0]); next[1].fn(); await settle();
      }
      now = end; await settle();
    }
  };
}
function connector(connect) {
  const value = new EventEmitter();
  Object.assign(value, { isConnected: true, disconnected: 0, fetches: 0,
    connect: connect || (async () => ({ roomId, isConnected: true })),
    disconnect() { this.disconnected++; this.isConnected = false; },
    async fetchRoomInfo() { this.fetches++; throw Object.assign(new Error('HTTP probe failed'), { code: 'ETIMEDOUT' }); }
  });
  return value;
}
const gift = id => ({ username: 'viewer', giftId: '5655', giftType: 0,
  repeatCount: 1, common: { msgId: id } });

async function desktop(factory, run, portraits = {}) {
  const parent = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(parent, 'ant-live-check-'));
  const gameRoot = path.join(root, 'game'), dataRoot = path.join(root, 'save');
  const io = path.join(gameRoot, 'control'), app = new EventEmitter();
  Object.assign(app, { getPath: () => root, setName() {}, setPath() {},
    requestSingleInstanceLock: () => true, whenReady: async () => {}, quit() {} });
  let live, bridge;
  try {
    atomic(path.join(io, 'state.json'), { Ready: false });
    if (portraits.settings) atomic(path.join(dataRoot, 'tikmng-actions-v1.json'), portraits.settings);
    bridge = runDesktop({ app, nativeImage: portraits.nativeImage }, { env: { ANT_GAME_ROOT: gameRoot, ANT_USER_DATA: dataRoot },
      loadPortrait: portraits.load,
      setInterval: () => 1, clearInterval() {}, ensureGame: async () => ({ attached: true }),
      createLive(options) { return live = factory(options); }
    });
    await bridge.ready;
    const settingsFile = path.join(dataRoot, 'tikmng-actions-v1.json');
    const settings = fs.readFileSync(settingsFile, 'utf8');
    let seq = 0;
    await run({ bridge, live, io, dataRoot, async command(Action, Text = '', fields = {}) {
      atomic(path.join(io, 'ui-inbox', `${++seq}.json`), { Id: String(seq), Action, Text, ...fields });
      await bridge.drain();
    } });
    assert.equal(fs.readFileSync(settingsFile, 'utf8'), settings, 'Connection recovery must not rewrite gift settings');
  } finally {
    app.emit('before-quit', { preventDefault() {} });
    if (path.dirname(root) !== parent || !path.basename(root).startsWith('ant-live-check-')) throw new Error('Unexpected cleanup path');
    fs.rmSync(root, { recursive: true, force: true });
  }
}

async function directRecovery() {
  const timers = fakeTimers(), connections = [];
  await desktop(options => createLive({ ...options, sessionTimers: timers,
    ownerGuard: async () => [], createConnection() { const c = connector(); connections.push(c); return c; }
  }), async ({ bridge, live, io, dataRoot, command }) => {
    await command('connect', 'owner');
    assert.equal(bridge.state().status.status, 'connected', 'SDK socket must not wait for an extra HTTP room probe');
    await command('connect', 'owner');
    assert.equal(connections.length, 1, 'Repeated connect must reuse the same LIVE owner');
    const first = connections[0];
    assert.equal(first.fetches, 0);
    await timers.advance(10000);
    assert.equal(first.fetches, 1);
    assert.equal(live.status().status, 'connected', 'HTTP failure must not disconnect a healthy socket');
    assert.equal(first.disconnected, 0);

    let release;
    first.fetchRoomInfo = () => { first.fetches++; return new Promise(resolve => { release = resolve; }); };
    await timers.advance(25000);
    assert.equal(first.fetches, 2, 'A hanging probe must not accumulate concurrent requests');
    assert.equal(live.status().status, 'connected');
    release({ id_str: roomId, status: 4 }); await settle();
    assert.equal(live.status().status, 'connected', 'An expired response cannot end a healthy room');
    first.fetchRoomInfo = async () => ({ id_str: '7560000000000000002', status: 4 });
    await timers.advance(10000);
    assert.equal(live.status().status, 'connected', 'An unrelated room cannot end this socket');

    first.emit('gift', gift('gift-1')); first.emit('gift', gift('gift-1'));
    assert.equal(bridge.state().pendingActions, 1);
    first.isConnected = false; first.emit('disconnected');
    assert.equal(live.status().status, 'error');
    assert.ok(live.status().nextRetryAt);
    await command('connect', 'owner');
    assert.equal(connections.length, 1, 'Repeated connect during retry must preserve backoff and ownership');
    await timers.advance(2500);
    assert.equal(live.status().status, 'connected');
    assert.equal(connections.length, 2);
    assert.ok(first.disconnected >= 1);
    const second = connections[1];
    first.emit('gift', gift('retired-gift'));
    second.emit('gift', gift('gift-1')); second.emit('gift', gift('gift-2'));
    assert.equal(bridge.state().pendingActions, 2, 'Retry must retain accepted work and suppress replay');
    const saved = JSON.parse(fs.readFileSync(path.join(dataRoot, 'tikmng-outgoing-v1.json'), 'utf8'));
    assert.equal(saved.pending.length, 2);
    atomic(path.join(io, 'state.json'), { Ready: true }); await bridge.drain();
    assert.equal(bridge.state().pendingActions, 0);
    const inbox = fs.readdirSync(path.join(io, 'inbox')).map(name => JSON.parse(fs.readFileSync(path.join(io, 'inbox', name), 'utf8')));
    assert.equal(inbox.length, 2); assert.equal(inbox.reduce((n, row) => n + row.Amount, 0), 2000);

    second.isConnected = false;
    await timers.advance(10000);
    assert.equal(live.status().reason, 'disconnected', 'Socket loss without a disconnect event must also recover');
    await timers.advance(2500);
    assert.equal(connections.length, 3);
    connections[2].fetchRoomInfo = async () => ({ id_str: roomId, status: 4 });
    await timers.advance(10000);
    assert.equal(live.status().reason, 'stream-ended', 'A current verified ended room still retires its socket');
    await command('disconnect');
    assert.equal(timers.size, 0, 'Explicit disconnect must cancel health probes and retries');
  });
}

async function timeoutAndHandshake() {
  const timers = fakeTimers();
  let release, calls = 0;
  const late = connector(() => new Promise(resolve => { release = resolve; }));
  const live = createLive({ env: {}, onStatus() {}, onGift() {}, sessionTimers: timers,
    ownerGuard: async () => [], createConnection() { return ++calls === 1 ? late : connector(); }
  });
  try {
    const start = live.start('owner'); await settle(); await timers.advance(25000); await start;
    assert.equal(live.status().reason, 'timeout');
    release({ roomId, isConnected: true }); await settle();
    assert.notEqual(live.status().status, 'connected'); assert.ok(late.disconnected >= 1);
    await timers.advance(2500); assert.equal(live.status().status, 'connected');
    live.stop(); assert.equal(timers.size, 0);
  } finally { live.close(); }

  const error = Object.assign(new Error('Unexpected server response: 200'), { request: { secret: 'never-serialize' } });
  assert.deepEqual(classifyLiveFailure(error), { reason: 'connection', diagnostic: { stage: 'websocket', codes: [], httpStatuses: [200] } });
  assert.deepEqual(classifyLiveFailure({ info: 'Error while connecting', exception: error }), classifyLiveFailure(error),
    'The SDK error envelope must retain the handshake stage');
  const failed = createLive({ env: {}, onStatus() {}, onGift() {}, sessionTimers: timers,
    ownerGuard: async () => [], createConnection() {
      const c = connector(async () => { c.emit('error', { info: 'Error while connecting', exception: error }); throw error; });
      return c;
    } });
  try {
    await failed.start('owner');
    assert.match(failed.status().message, /WebSocket.*HTTP 200/);
    assert.ok(!JSON.stringify(failed.status()).includes('never-serialize'));
  } finally { failed.close(); }
  assert.equal(timers.size, 0);
}

// Only the node:http boundary is substituted. The broker client and createLive
// are compiled from their real source, preserving the normal shared-owner path.
function load(file, overrides) {
  const module = { exports: {} }, nativeRequire = createRequire(file);
  vm.runInNewContext(fs.readFileSync(file, 'utf8'), {
    module, exports: module.exports, require: name => overrides[name] || nativeRequire(name),
    process: { env: {} }, URL, Buffer, AbortController, setTimeout, clearTimeout, setInterval, clearInterval
  }, { filename: file });
  return module.exports;
}
function fakeHTTP() {
  const requests = [];
  function request(url, options, callback) {
    const response = new EventEmitter(), req = new EventEmitter();
    response.statusCode = 200; response.setEncoding = response.resume = () => {};
    Object.assign(req, { route: url.pathname, response, timeoutMs: 0, destroyed: false,
      setTimeout(ms, fn) { this.timeoutMs = ms; if (fn) this.timeout = fn; return this; },
      destroy(error) { if (this.destroyed) return; this.destroyed = true;
        queueMicrotask(() => this.emit('error', error || Object.assign(new Error('aborted'), { code: 'ABORT_ERR' }))); },
      end() { queueMicrotask(() => {
        callback(response);
        if (this.route === '/events') response.emit('data', 'data: {"ready":true}\n\n');
      }); },
      reply(value) { response.emit('data', JSON.stringify(value)); response.emit('end'); },
      event(event, data) { response.emit('data', 'data: ' + JSON.stringify({ event, data }) + '\n\n'); }
    });
    options.signal?.addEventListener('abort', () => req.destroy(), { once: true });
    requests.push(req); return req;
  }
  return { requests, request, get(...args) { const req = request(...args); req.end(); return req; } };
}

async function brokerRecovery() {
  const http = fakeHTTP(), timers = fakeTimers();
  const clientModule = load(path.join(__dirname, 'runtime/game-live-client.cjs'), { 'node:http': http });
  const liveModule = load(path.join(__dirname, 'lib/live.cjs'), { '../runtime/game-live-client.cjs': clientModule });
  let independent = 0;
  const live = liveModule.createLive({ env: { MNG_SHARED_LIVE_URL: 'http://127.0.0.1:1', MNG_SHARED_LIVE_TOKEN: '1'.repeat(64) },
    onStatus() {}, onGift() {}, sessionTimers: timers,
    createConnection() { independent++; throw new Error('Independent SDK forbidden'); },
    ownerGuard() { throw new Error('Shared path must not probe for another owner'); }
  });
  try {
    const first = live.start('owner'); await settle();
    assert.equal(http.requests[0].timeoutMs, 0, 'Ready SSE must not have a 25-second viewer-silence timeout');
    await timers.advance(30000);
    assert.equal(live.status().status, 'connecting', 'Broker connect must be allowed to outlive the direct 25-second deadline');
    http.requests[1].reply({ ok: true, roomId, gifts: [] }); await first;
    assert.equal(live.status().status, 'connected');
    http.requests[0].response.emit('aborted'); await settle();
    assert.equal(live.status().status, 'error');
    await timers.advance(2500);
    http.requests[3].reply({ ok: true, roomId }); await settle();
    assert.equal(live.status().status, 'connected');
    http.requests[2].response.emit('close'); await settle();
    assert.equal(live.status().status, 'error', 'A closed SSE response must trigger recovery');
    await timers.advance(2500);
    http.requests[5].timeout(); await settle();
    assert.equal(live.status().reason, 'timeout', 'Broker timeout must produce a classified error');
    live.stop(); assert.equal(timers.size, 0);
    assert.equal(independent, 0);
  } finally { live.close(); await settle(); }
}

async function ownerRecovery() {
  const timers = fakeTimers(); let posts = 0, independent = 0;
  const live = createLive({ env: { MNG_LIVE_OWNER_URL: 'http://127.0.0.1:1', MNG_LIVE_OWNER_TOKEN: 'fake-local-token' },
    onStatus() {}, onGift() {}, sessionTimers: timers, createConnection() { independent++; },
    async request(base, route, options) {
      if (route === '/connect') { posts++; assert.equal(options.timeout, 75000); if (posts === 1) throw new Error('owner-timeout'); return {}; }
      return { schemaVersion: 1, sessionId: 'journal', status: { status: 'connected', username: 'owner', roomId }, events: [] };
    }
  });
  try {
    await live.start('owner'); assert.equal(live.status().status, 'error');
    await live.start('owner'); assert.equal(posts, 1, 'An owner retry is still the same subscription');
    await timers.advance(2000); assert.equal(live.status().status, 'connected');
    assert.equal(posts, 2); assert.equal(independent, 0);
    live.stop(); assert.equal(timers.size, 0);
  } finally { live.close(); }
  const blocked = createLive({ env: {}, onStatus() {}, onGift() {}, ownerGuard: async () => [31975],
    createConnection() { independent++; } });
  try { await blocked.start('owner'); assert.equal(blocked.status().status, 'error'); assert.equal(independent, 0); }
  finally { blocked.close(); }
}

async function desktopJoinProfile() {
  let connection, releaseHD;
  const small = 'https://p16.tiktokcdn.com/tos-avt-p/viewer~72.jpeg';
  const large = 'https://p16.tiktokcdn.com/tos-avt-p/viewer~1080.jpeg';
  const bytes = edge => Buffer.from(JSON.stringify({ width: edge, height: edge }));
  const nativeImage = { createFromBuffer(data) { const size = JSON.parse(data);
    return { getSize: () => size, isEmpty: () => false, toPNG: () => data }; } };
  await desktop(options => createLive({ ...options, env: {}, ownerGuard: async () => [],
    createConnection() { return connection = connector(); }
  }), async ({ bridge, io, dataRoot, command }) => {
    await command('connect', 'owner');
    let sequence = 0;
    const chat = word => connection.emit('chat', { comment: word,
      common: { roomId, msgId: 'chat-' + ++sequence, createTime: Math.floor(Date.now() / 1000) },
      user: { id: '777', uniqueId: 'viewer', nickname: 'Görünen İsim',
        avatarThumb: { urlList: [small] }, avatarLarge: { urlList: [large] } } });
    chat('KATİL'); await settle();
    assert.equal(bridge.state().pendingActions,1,'The accepted join waits for native, never for its portrait');
    const pending=JSON.parse(fs.readFileSync(path.join(dataRoot,'tikmng-outgoing-v1.json'))).pending[0];
    const earlyPortrait=path.join(io,'portraits',pending.sender.portraitKey+'.png');
    assert.equal(JSON.parse(fs.readFileSync(earlyPortrait)).width,72,'Thumbnail is prepared at acceptance while native is not ready');
    // Dense observed profiles cannot replace the accepted owner's identity or
    // occupy the portrait slots; a sparse packet must still use the real ID.
    for(let i=0;i<600;i++)connection.emit('chat',{comment:'hello',common:{roomId,msgId:'roster-'+i,createTime:Math.floor(Date.now()/1000)},
      user:{id:String(2000+i),uniqueId:'audience'+i,avatarLarge:{urlList:[large]}}});
    connection.emit('chat',{comment:'hello',common:{roomId,msgId:'sparse',createTime:Math.floor(Date.now()/1000)},
      user:{uniqueId:'viewer',nickname:'Unverified',avatarLarge:{urlList:[large]}}});
    atomic(path.join(io, 'state.json'), { Ready: true }); await bridge.drain();
    for (const word of ['katıl', 'katil', 'KATIL', 'Katil', 'Katıl', 'KATİL'.toLowerCase()]) chat(word);
    await settle();
    const files = fs.readdirSync(path.join(io, 'inbox')).filter(name => name.endsWith('.json'));
    assert.equal(files.length, 1, 'Normal bridge suppresses same-person messages before native acknowledges');
    const action = JSON.parse(fs.readFileSync(path.join(io, 'inbox', files[0])));
    assert.equal(action.Action, 'viewer_join'); assert.equal(action.Amount, 60); assert.equal(action.Level, 0);
    assert.equal(action.SenderHandle, 'viewer'); assert.equal(action.Sender, 'Görünen İsim');
    assert.equal(action.Source, 'chat'); assert.ok(action.IssuedAtMs > 0);
    assert.match(action.Avatar, /^[a-f0-9]{64}$/);
    const portrait = path.join(io, 'portraits', action.Avatar + '.png');
    assert.equal(JSON.parse(fs.readFileSync(portrait)).width, 72);
    releaseHD(bytes(1080)); await settle();
    assert.equal(JSON.parse(fs.readFileSync(portrait)).width, 1080, 'HD replaces the same native portrait key');
    const saved = JSON.parse(fs.readFileSync(path.join(dataRoot, 'tikmng-outgoing-v1.json')));
    assert.ok(saved.normalization.joinLeases.length > 0);
    await command('disconnect');
  }, { nativeImage, load: source => source === large
    ? new Promise(resolve => { releaseHD = resolve; }) : Promise.resolve(bytes(72)) });
}

async function desktopHelperLevels() {
  const defaults=JSON.parse(fs.readFileSync(DEFAULT_SETTINGS));
  assert.deepEqual(defaults.rules.filter(r=>r.action.endsWith('_tool')).map(r=>r.amount),[15,15]);
  assert.equal(defaults.rules.find(r=>r.action==='helper_timed').level,15);
  assert.deepEqual(checkedAction('helper_big_timed',30),{action:'helper_big_timed',amount:30,level:20});
  assert.deepEqual(checkedAction('helper_big_timed',30,0),{action:'helper_big_timed',amount:30,level:0});
  for(const level of [-1,501,1.5,'20',null]) {
    assert.throws(()=>validateRules([{giftId:'1',action:'helper_big_timed',amount:30,level}]));
    assert.throws(()=>validateInteractions({follow:{enabled:true,action:'helper_timed',amount:30,level}}));
  }
  assert.throws(()=>checkedAction('helper_big_timed',3601,20));
  const settings={schema:1,rules:[
    {giftId:'5282',action:'upgrade_tool',amount:7},
    {giftId:'8913',action:'downgrade_tool',amount:3},
    {giftId:'7934',action:'helper_timed',amount:17},
    {giftId:'5655',action:'helper_big_timed',amount:23,level:37},
    {giftId:'5269',action:'helper_big_timed',amount:11,level:0}
  ],interactions:{
    like:{enabled:true,threshold:100,action:'helper_big_timed',amount:12,level:500},
    follow:{enabled:true,action:'helper_timed',amount:13,level:6}
  }};
  let callbacks;
  await desktop(options=>{
    callbacks=options;
    return {start:async username=>options.onStatus({status:'connected',username,roomId}),stop(){},close(){}};
  },async({bridge,io,dataRoot,command})=>{
    assert.deepEqual(bridge.state().settings,settings,'Existing durations, old helper rules and custom levels must not be migrated to new defaults');
    const editable=createSettingsStore(path.join(dataRoot,'editable-settings.json'));
    editable.load();const changed=structuredClone(settings);changed.rules[3].level=0;
    editable.save(changed);
    assert.deepEqual(createSettingsStore(path.join(dataRoot,'editable-settings.json')).load(),changed,'User-edited zero survives save and reload');
    await command('connect','owner');
    const ctx={username:'owner',roomId};
    callbacks.onGift(gift('held-helper'),ctx);callbacks.onGift(gift('held-helper'),ctx);
    assert.equal(bridge.state().pendingActions,1);
    const held=JSON.parse(fs.readFileSync(path.join(dataRoot,'tikmng-outgoing-v1.json'))).pending[0];
    assert.equal(held.action,'helper_big_timed');assert.equal(held.amount,23);assert.equal(held.level,37);
    atomic(path.join(io,'state.json'),{Ready:true});await bridge.drain();
    const commands=()=>fs.readdirSync(path.join(io,'inbox')).map(name=>JSON.parse(fs.readFileSync(path.join(io,'inbox',name))));
    const send=(id,giftId,repeatCount=1)=>callbacks.onGift({...gift(id),giftId,repeatCount},ctx);
    send('normal-helper','7934',2);send('big-helper','5655',3);send('zero-big-helper','5269');
    send('upgrade','5282');send('downgrade','8913');
    const like=id=>({username:'viewer',likeCount:150,common:{msgId:id}});
    callbacks.onLike(like('helper-like-1'),ctx);callbacks.onLike(like('helper-like-1'),ctx);callbacks.onLike(like('helper-like-2'),ctx);
    callbacks.onFollow({username:'viewer',eventId:'helper-follow-1'},ctx);
    callbacks.onFollow({username:'viewer',eventId:'helper-follow-2'},ctx);
    const native=commands();
    assert.deepEqual(native.filter(c=>c.Action==='helper_big_timed'&&c.Source==='gift').map(c=>[c.Amount,c.Level]).sort((a,b)=>a[0]-b[0]),[[11,0],[23,37],[69,37]],'Gift counts multiply seconds, never helper level');
    assert.deepEqual(native.filter(c=>c.Action==='helper_timed'&&c.Source==='gift').map(c=>[c.Amount,c.Level]),[[34,0]]);
    assert.deepEqual(native.filter(c=>c.Source==='like').map(c=>[c.Amount,c.Level]).sort((a,b)=>a[0]-b[0]),[[12,500],[24,500]],'Each new like threshold rewards once with the configured level');
    assert.deepEqual(native.filter(c=>c.Source==='follow').map(c=>[c.Amount,c.Level]),[[13,6]]);
    assert.deepEqual(native.filter(c=>c.Action.endsWith('_tool')).map(c=>[c.Action,c.Amount]).sort(),[['downgrade_tool',3],['upgrade_tool',7]]);
    await command('test_action','',{TestAction:'helper_big_timed',Amount:45,Level:0});
    await command('test_action','',{TestAction:'helper_big_timed',Amount:46});
    await command('test_action','',{TestAction:'helper_timed',Amount:47});
    assert.deepEqual(commands().filter(c=>c.Source==='').map(c=>[c.Amount,c.Level]).sort((a,b)=>a[0]-b[0]),[[45,0],[46,20],[47,0]]);
    await command('test_action','',{TestAction:'helper_big_timed',Amount:45,Level:501});
    assert.equal(bridge.state().lastCommand.ok,false);
    assert.ok(commands().every(c=>!Object.hasOwn(c,'level')),'Native Level is PascalCase');
  },{settings});
}

async function main() {
  await directRecovery();
  await timeoutAndHandshake();
  await brokerRecovery();
  await ownerRecovery();
  await desktopJoinProfile();
  await desktopHelperLevels();
  console.log('PASS live: normal desktop connect; advisory HTTP probes; disconnect/timeout/late-result recovery; broker SSE and slow owner; single LIVE owner; durable queue and replay; explicit stop. Offline only.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
