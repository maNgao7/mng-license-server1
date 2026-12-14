'use strict';
// Offline regression through the actual native outbox -> desktop request poll.
// Dialog, timers, LIVE and game process are injected; no app/game is opened.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const { atomic, runDesktop, saveGiftVisual, DEFAULT_SETTINGS, DEFAULT_GIFT_VISUAL } = require('../desktop.cjs');
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const APPROVED_SHA256 = 'd86abfd085a955e02e22dc2acdf6c41b50dc053c9728692cc339a5797700859a';

// The temporary scoped Nx target uses this identity without editing another
// agent's project.json/tools. Include every actual bridge source dependency.
if (process.argv.includes('--cache-inputs')) {
  const sources = [__filename, path.join(__dirname, '../desktop.cjs'), path.join(__dirname, '../AntMenu.cs'),
    DEFAULT_GIFT_VISUAL, DEFAULT_SETTINGS, path.join(__dirname, '../assets/settings/gifts.json')];
  for (const directory of ['lib', 'runtime']) {
    for (const name of fs.readdirSync(path.join(__dirname, directory)).sort()) {
      if (name.endsWith('.cjs')) sources.push(path.join(__dirname, directory, name));
    }
  }
  console.log(JSON.stringify({ node: process.version, platform: process.platform, arch: process.arch,
    sources: sources.map(file => [file, digest(fs.readFileSync(file))]) }));
} else {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}

async function main() {
  const png = fs.readFileSync(DEFAULT_GIFT_VISUAL);
  assert.equal(png.length, 3119249);
  assert.equal(digest(png), APPROVED_SHA256, 'Bundled image must equal the supplied PNG bytes');
  const tempParent = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(tempParent, 'ant-gift-visual-'));
  const gameRoot = path.join(root, 'game'), dataRoot = path.join(root, 'save'), io = path.join(gameRoot, 'control');
  const settingsFile = path.join(dataRoot, 'tikmng-actions-v1.json');
  const settings = JSON.parse(fs.readFileSync(DEFAULT_SETTINGS, 'utf8'));
  settings.rules = [{ giftId: '5269', action: 'collect', amount: 4321 }];
  atomic(settingsFile, settings);
  const savedSettings = fs.readFileSync(settingsFile);
  const app = new EventEmitter();
  Object.assign(app, { getPath: () => root, setName() {}, setPath() {},
    requestSingleInstanceLock: () => true, whenReady: async () => {}, quit() {} });
  let bridge, respond, rejectDialog, dialogs = 0, starts = 0, stops = 0;
  const dialog = { showSaveDialog(options) {
    dialogs++;
    assert.deepEqual(options.filters, [{ name: 'PNG görseli', extensions: ['png'] }]);
    assert.ok(options.defaultPath.endsWith('.png'));
    return new Promise((resolve, reject) => { respond = resolve; rejectDialog = reject; });
  } };
  const read = name => JSON.parse(fs.readFileSync(path.join(io, name), 'utf8'));
  const send = async (id, action = 'save_gift_visual', folder = 'outbox') => {
    atomic(path.join(io, folder, id + '.json'), { Id: id, Action: action, Amount: 0, Text: '' });
    await bridge.drain();
  };
  const settle = async status => {
    for (let i = 0; i < 8 && bridge.state().giftVisual.status === 'saving'; i++)
      await new Promise(resolve => setImmediate(resolve));
    assert.equal(bridge.state().giftVisual.status, status);
    assert.equal(read('menu-state.json').giftVisual.status, status);
  };
  try {
    bridge = runDesktop({ app, dialog }, {
      env: { ANT_GAME_ROOT: gameRoot, ANT_USER_DATA: dataRoot },
      setInterval: () => 1, clearInterval() {},
      ensureGame: async () => ({ attached: true }),
      createLive: () => ({ start() { starts++; }, stop() { stops++; }, close() {} })
    });
    await bridge.ready;
    const journalFile = path.join(dataRoot, 'tikmng-outgoing-v1.json');
    const journal = () => fs.existsSync(journalFile) ? fs.readFileSync(journalFile) : null;
    const beforeJournal = journal();

    await send('save-first');
    assert.equal(dialogs, 1);
    assert.equal(bridge.state().giftVisual.status, 'saving');
    // A slow save dialog must not stall later normal control requests.
    await send('still-responsive', 'get_state');
    assert.equal(bridge.state().lastCommand.id, 'still-responsive');
    assert.equal(bridge.state().lastCommand.ok, true);
    await send('save-first');
    assert.equal(dialogs, 1, 'Repeated delivery must not open another dialog');
    await send('another-save');
    assert.equal(bridge.state().lastCommand.ok, false);
    assert.equal(dialogs, 1, 'Only one save dialog may be open');
    const output = path.join(root, 'hediye görseli.png');
    respond({ canceled: false, filePath: output });
    await settle('saved');
    assert.deepEqual(fs.readFileSync(output), png);
    await send('save-first');
    assert.equal(dialogs, 1, 'Retry after success must not repeat a save');

    await send('cancel-save', 'save_gift_visual', 'ui-inbox');
    respond({ canceled: true, filePath: path.join(root, 'cancelled.png') });
    await settle('cancelled');
    assert.equal(fs.existsSync(path.join(root, 'cancelled.png')), false);

    await send('existing-file');
    respond({ canceled: false, filePath: output });
    await settle('error');
    assert.match(bridge.state().giftVisual.message, /zaten var/);
    assert.deepEqual(fs.readFileSync(output), png, 'Existing file must remain untouched');

    const noExtension = path.join(root, 'yeni görsel');
    await send('add-png-extension');
    respond({ canceled: false, filePath: noExtension });
    await settle('saved');
    assert.deepEqual(fs.readFileSync(noExtension + '.png'), png);

    await send('wrong-extension');
    respond({ canceled: false, filePath: path.join(root, 'wrong.jpg') });
    await settle('error');
    assert.equal(fs.existsSync(path.join(root, 'wrong.jpg')), false);

    await send('dialog-error');
    rejectDialog(new Error('Dialog unavailable'));
    await settle('error');
    assert.match(bridge.state().giftVisual.message, /Dialog unavailable/);

    await send('write-error');
    respond({ canceled: false, filePath: path.join(root, 'missing-directory', 'gift.png') });
    await settle('error');
    assert.match(bridge.state().giftVisual.message, /kaydedilemedi/);

    await assert.rejects(saveGiftVisual({ app, dialog, source: path.join(root, 'missing.png') }), /bulunamadı/);
    await assert.rejects(saveGiftVisual({ app }), /penceresi açılamadı/);
    assert.deepEqual(fs.readFileSync(settingsFile), savedSettings, 'Saving/cancelling/error must not rewrite saved actions');
    assert.deepEqual(bridge.state().settings.rules, settings.rules);
    assert.deepEqual(journal(), beforeJournal, 'Image saving must not change actions or event receipts');
    assert.equal(fs.readdirSync(path.join(io, 'inbox')).length, 0);
    assert.equal(starts, 0);
    assert.equal(stops, 0, 'Save failures must not stop the LIVE subscription');
    assert.equal(bridge.state().status.status, 'disconnected');
    assert.equal(digest(fs.readFileSync(DEFAULT_GIFT_VISUAL)), APPROVED_SHA256);
    console.log('PASS: exact PNG; native outbox/ui-inbox save, cancel, no overwrite, retry, errors, responsive bridge, unchanged actions/receipts/LIVE.');
  } finally {
    app.emit('before-quit', { preventDefault() {} });
    if (path.dirname(root) !== tempParent || !path.basename(root).startsWith('ant-gift-visual-'))
      throw new Error('Unexpected cleanup path');
    fs.rmSync(root, { recursive: true, force: true });
  }
}
