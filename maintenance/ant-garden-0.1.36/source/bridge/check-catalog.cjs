'use strict';
// Focused offline regression through the normal desktop startup path.
// App, process and LIVE effects are injected: no Electron, game or connection.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const { DEFAULT_CATALOG, loadCatalog, loadPickerCatalog, mergeCatalog } = require('./lib/catalog.cjs');
const { atomic, runDesktop, DEFAULT_SETTINGS } = require('../desktop.cjs');

// Existing approved Carrot Planet / Balloon House data, unchanged byte for byte.
const APPROVED_COUNT = 905;
const APPROVED_JSON_SHA256 = 'd6e2de99f29f847f77bc49c5a3b429f26c3ae0bc2c27b00461683e0503fd9cfc';
const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
async function main() {
  const bytes = fs.readFileSync(DEFAULT_CATALOG);
  assert.equal(digest(bytes), APPROVED_JSON_SHA256, 'Catalog must retain its approved source data');
  const raw = JSON.parse(bytes.toString('utf8'));
  const bundled = loadCatalog();
  assert.equal(raw.length, APPROVED_COUNT);
  assert.equal(bundled.entries.length, APPROVED_COUNT);
  const iconRoot = path.join(path.dirname(DEFAULT_CATALOG), 'gifts');
  assert.deepEqual(fs.readdirSync(iconRoot).sort(), raw.map(g => `${g.id}.png`).sort());
  for (const gift of bundled.entries) {
    assert.equal(gift.icon, true, `Missing bundled icon: ${gift.id}`);
    const png = fs.readFileSync(path.join(iconRoot, `${gift.id}.png`));
    assert.ok(png.length >= 24 && png.length <= 131072, `Invalid PNG size: ${gift.id}`);
    assert.ok(png.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')));
    assert.equal(png.toString('ascii', 12, 16), 'IHDR');
    assert.ok(png.readUInt32BE(16) > 0 && png.readUInt32BE(16) <= 2048);
    assert.ok(png.readUInt32BE(20) > 0 && png.readUInt32BE(20) <= 2048);
    assert.equal(bundled.icon(gift.id), 'data:image/png;base64,' + png.toString('base64'));
  }
  assert.equal(bundled.icon('../../desktop.cjs'), '');
  assert.equal(mergeCatalog([{ id: '5655', name: 'Gül', icon: false }],
    [{ id: '5655', icon: true }])[0].icon, false, 'LIVE cannot authorize an icon file');

  const tempParent = fs.realpathSync(os.tmpdir());
  const root = fs.mkdtempSync(path.join(tempParent, 'ant-catalog-check-'));
  const gameRoot = path.join(root, 'game'), dataRoot = path.join(root, 'save');
  const io = path.join(gameRoot, 'control');
  const installedFile = path.join(gameRoot, 'TikMnGAssets', 'gifts.json');
  const expectedIds = raw.map(g => String(g.id)).sort();
  const assertFull = rows => {
    assert.deepEqual(rows.map(g => g.id).sort(), expectedIds, 'Every approved gift must remain selectable');
    assert.ok(rows.every(g => g.name && Number.isSafeInteger(g.coins)));
  };
  const app = new EventEmitter();
  Object.assign(app, { getPath: () => root, setName() {}, setPath() {},
    requestSingleInstanceLock: () => true, whenReady: async () => {}, quit() {} });
  try {
    assertFull(loadPickerCatalog(gameRoot).entries);
    const rose = raw.find(g => g.id === '5655');
    atomic(installedFile, [rose]);
    const partial = loadPickerCatalog(gameRoot);
    assertFull(partial.entries);
    assert.equal(partial.error, '');
    assert.equal(partial.icon('5655'), bundled.icon('5655'), 'Installed metadata without PNGs uses bundled icons');
    atomic(installedFile, []);
    assertFull(loadPickerCatalog(gameRoot).entries);
    fs.writeFileSync(installedFile, '{broken');
    assertFull(loadPickerCatalog(gameRoot).entries);

    // Copy the same assets to the native menu's installer destination in a temp
    // game only. Neither this check nor the implementation installs into D:.
    fs.cpSync(iconRoot, path.join(path.dirname(installedFile), 'gifts'), { recursive: true });
    fs.copyFileSync(DEFAULT_CATALOG, installedFile);
    const installed = loadPickerCatalog(gameRoot);
    assertFull(installed.entries);
    assert.equal(installed.error, '');
    for (const gift of raw) assert.equal(installed.icon(gift.id), bundled.icon(gift.id));
    // An older partial install must still publish the full picker at startup.
    atomic(installedFile, [rose]);
    const settingsFile = path.join(dataRoot, 'tikmng-actions-v1.json');
    const settings = read(DEFAULT_SETTINGS);
    settings.rules = [{ giftId: '9072', action: 'collect', amount: 1234 }];
    atomic(settingsFile, settings);
    const saved = fs.readFileSync(settingsFile);
    atomic(path.join(io, 'state.json'), { Ready: true });
    let callbacks, gameStarts = 0, connections = 0;
    const bridge = runDesktop({ app }, {
      env: { ANT_GAME_ROOT: gameRoot, ANT_USER_DATA: dataRoot },
      setInterval: () => 1, clearInterval() {},
      ensureGame: async () => { gameStarts++; return { attached: true }; },
      createLive(value) {
        callbacks = value;
        return { start() { connections++; throw new Error('Offline check must not connect'); }, stop() {}, close() {} };
      }
    });
    await bridge.ready;
    assert.equal(gameStarts, 1);
    assert.equal(connections, 0);
    assert.equal(bridge.state().status.status, 'disconnected');
    assert.equal(bridge.state().catalogError, '');
    assertFull(bridge.state().gifts);
    assertFull(read(path.join(io, 'gift-catalog.json')));
    assertFull(read(path.join(io, 'menu-state.json')).gifts);
    assert.ok(bridge.state().gifts.every(g => g.icon === true));
    assert.deepEqual(bridge.state().settings.rules, settings.rules);
    assert.deepEqual(fs.readFileSync(settingsFile), saved, 'Catalog loading must not rewrite saved selections');
    callbacks.onGifts([]);
    callbacks.onGifts([{ id: rose.id, name: rose.name, diamondCount: rose.coins }]);
    assertFull(read(path.join(io, 'gift-catalog.json')));
    assert.ok(bridge.state().gifts.every(g => g.icon === true));
    assert.deepEqual(fs.readFileSync(settingsFile), saved);
    assert.equal(connections, 0);
    console.log(`PASS: ${APPROVED_COUNT} approved gifts / ${APPROVED_COUNT} real PNGs; offline fallback, partial/empty/corrupt installs, native picker publication, saved selections and passive LIVE.`);
  } finally {
    app.emit('before-quit', { preventDefault() {} });
    if (path.dirname(root) !== tempParent || !path.basename(root).startsWith('ant-catalog-check-'))
      throw new Error('Unexpected cleanup path');
    fs.rmSync(root, { recursive: true, force: true });
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
