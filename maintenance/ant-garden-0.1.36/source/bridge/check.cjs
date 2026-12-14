'use strict';
// One offline contract smoke: real desktop/settings/normalizers/outgoing modules,
// injected app/session/process/timers. Never starts Electron, the game or LIVE.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const vm = require('node:vm'), assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const source = path.resolve(__dirname, '..');
function syntax(root) {
  let count = 0;
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    const file = path.join(root, entry.name);
    if (entry.isDirectory() && ['bridge', 'lib', 'runtime'].includes(entry.name)) count += syntax(file);
    else if (entry.isFile() && entry.name.endsWith('.cjs')) {
      new vm.Script(fs.readFileSync(file, 'utf8'), { filename: file }); count++;
    }
  }
  return count;
}
async function main() {
  const files = syntax(source);
  const { atomic, runDesktop, createSettingsStore, matchingProcesses, launcherUsername } = require('../desktop.cjs');
  const { createActions } = require('./lib/actions.cjs');
  const { createLive } = require('./lib/live.cjs');
  const tempParent = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(tempParent, 'ant-bridge-check-'));
  const gameRoot = path.join(root, 'game'), dataRoot = path.join(root, 'save');
  const io = path.join(gameRoot, 'control'), roomId = '7560000000000000001';
  const app = new EventEmitter();
  Object.assign(app, { getPath: () => root, setName() {}, setPath() {},
    requestSingleInstanceLock: () => true, whenReady: async () => {}, quit() {} });
  let callbacks, bridge;
  try {
    atomic(path.join(io, 'state.json'), { Ready: true });
    bridge = runDesktop({ app }, { env: { ANT_GAME_ROOT: gameRoot, ANT_USER_DATA: dataRoot },
      setInterval: () => 1, clearInterval() {}, ensureGame: async () => ({ attached: true }),
      createLive(value) {
        callbacks = value;
        return { start: async username => value.onStatus({ status: 'connected', username, roomId }),
          stop: () => value.onStatus({ status: 'disconnected' }), close() {} };
      }
    });
    await bridge.ready;
    assert.equal(bridge.state().launcher.ready, true);
    const bundled = JSON.parse(fs.readFileSync(path.join(source, 'assets/settings/gifts.json'), 'utf8'));
    assert.deepEqual(new Set(bridge.state().gifts.map(g => g.id)), new Set(bundled.map(g => String(g.id))),
      'Every bundled gift must reach the native menu catalog');
    for (const name of ['bridge-status.json', 'menu-state.json', 'gift-catalog.json']) assert.ok(fs.existsSync(path.join(io, name)));
    const settings = bridge.state().settings;
    assert.deepEqual(settings.rules.slice(0, 2).map(r => [r.giftId, r.action, r.amount]),
      [['5655', 'plant', 1000], ['5269', 'collect', 1000]]);
    settings.interactions.like.enabled = true;
    settings.interactions.follow.enabled = true;
    atomic(path.join(io, 'ui-inbox', '0001.json'), { Action: 'save_rules', Settings: settings });
    atomic(path.join(io, 'outbox', '000000000002.json'), { Action: 'connect', Text: 'owner' });
    await bridge.drain();
    assert.equal(bridge.state().status.status, 'connected');
    assert.deepEqual(createSettingsStore(path.join(dataRoot, 'tikmng-actions-v1.json')).load(), settings);
    const ctx = { username: 'owner', roomId };
    const packet = n => ({ username: 'viewer', giftId: '5655', giftType: 1, groupId: 'series',
      repeatCount: n, common: { msgId: 'packet-' + n } });
    for (const n of [1, 1, 3, 3]) callbacks.onGift(packet(n), ctx);
    const commands = () => fs.readdirSync(path.join(io, 'inbox')).map(f => JSON.parse(fs.readFileSync(path.join(io, 'inbox', f), 'utf8')));
    assert.equal(commands().reduce((n, c) => n + c.Amount, 0), 3000);
    const like = id => ({ username: 'viewer', likeCount: 100, common: { msgId: id } });
    callbacks.onLike(like('like-1'), ctx); callbacks.onLike(like('like-1'), ctx); callbacks.onLike(like('like-2'), ctx);
    callbacks.onFollow({ username: 'viewer', eventId: 'follow-1' }, ctx);
    callbacks.onFollow({ username: 'viewer', eventId: 'follow-2' }, ctx);
    assert.equal(commands().filter(c => c.Source === 'like').length, 2);
    assert.equal(commands().filter(c => c.Source === 'follow').length, 1);
    const durable = JSON.parse(fs.readFileSync(path.join(dataRoot, 'tikmng-outgoing-v1.json'), 'utf8'));
    const restored = createActions(); restored.configure(settings.rules, settings.interactions); restored.restore(durable.normalization);
    assert.equal(restored.ingest(packet(3), ctx), null);
    const saved = fs.readFileSync(path.join(dataRoot, 'tikmng-actions-v1.json'), 'utf8');
    atomic(path.join(io, 'ui-inbox', '0003.json'), { Id: 'test-one', Action: 'test_action', TestAction: 'helper_timed', Amount: 20 });
    await bridge.drain();
    assert.equal(commands().filter(c => c.Action === 'helper_timed' && c.Source === '').length, 1);
    assert.equal(fs.readFileSync(path.join(dataRoot, 'tikmng-actions-v1.json'), 'utf8'), saved);
    const count = commands().length;
    atomic(path.join(io, 'state.json'), { Ready: false });
    atomic(path.join(io, 'ui-inbox', '0004.json'), { Id: 'held', Action: 'test_action', TestAction: 'plant', Amount: 50 });
    await bridge.drain();
    assert.equal(commands().length, count); assert.equal(bridge.state().pendingActions, 1);
    atomic(path.join(io, 'state.json'), { Ready: true }); await bridge.drain();
    assert.equal(commands().length, count + 1); assert.equal(bridge.state().pendingActions, 0);
    const before = commands().length;
    atomic(path.join(io, 'ui-inbox', '0005.json'), { Action: 'test_action', TestAction: 'creature', Amount: 1 });
    await bridge.drain();
    assert.equal(commands().length, before); assert.equal(bridge.state().lastCommand.ok, false);
    assert.deepEqual(matchingProcesses([{ ProcessId: 10, ExecutablePath: 'D:\\Game\\Summer For Ant.exe' }], 'D:\\Game\\Summer For Ant.exe'), [10]);
    assert.equal(launcherUsername({ ANT_LAUNCH_USERNAME: 'owner' }), '');
    // Broken/incomplete shared configuration must never fall back to a direct SDK.
    let independent = 0;
    const live = createLive({ env: { MNG_SHARED_LIVE_URL: 'http://127.0.0.1:1' },
      onStatus() {}, onGift() {}, createConnection() { independent++; }, ownerGuard: async () => [] });
    await live.start('owner'); assert.equal(live.status().status, 'error'); assert.equal(independent, 0); live.close();
    console.log(`PASS: ${files} syntax checks; one offline bridge contract smoke (commands, settings, replay, thresholds, readiness, shared-owner failure).`);
  } finally {
    app.emit('before-quit', { preventDefault() {} });
    if (path.dirname(root) !== tempParent || !path.basename(root).startsWith('ant-bridge-check-')) throw new Error('Unexpected cleanup path');
    fs.rmSync(root, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
