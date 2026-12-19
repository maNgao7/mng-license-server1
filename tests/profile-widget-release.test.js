import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerContentRoutes } from '../content-management.js';

const read = name => JSON.parse(fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8'));
const before = read('content-bootstrap-pre-profile-widgets-20261219.json');
const current = read('content-defaults.json');
const stateFor = value => ({ draft: structuredClone(value), published: structuredClone(value) });

test('two game upgrades exceed installed versions and preserve launcher, media and other games', () => {
  assert.ok(current.revision > before.revision);
  assert.deepEqual(current.launcher, before.launcher);
  assert.deepEqual(current.media, before.media);
  assert.deepEqual(current.games.map(g => g.id), before.games.map(g => g.id));
  for (const old of before.games) {
    const game = current.games.find(g => g.id === old.id);
    if (!['post-vs', 'vs'].includes(old.id)) assert.deepEqual(game, old, old.id);
    else {
      assert.equal(game.version, old.id === 'post-vs' ? '0.1.7' : '7.0.8');
      assert.notEqual(game.version, old.version);
      assert.notEqual(game.url, old.url);
      assert.match(game.sha256, /^[a-f0-9]{64}$/);
      assert.ok(Number.isSafeInteger(game.bytes) && game.bytes > 0);
    }
  }
  assert.deepEqual(read('web/content-catalog-7.0.0.json'), current);
});

function fixture(t, state) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'tikmng-profile-widget-release-'));
  const file = path.join(directory, 'content-state.json');
  if (state) fs.writeFileSync(file, JSON.stringify(state));
  t.after(() => {
    assert.equal(path.dirname(directory), os.tmpdir());
    assert.ok(path.basename(directory).startsWith('tikmng-profile-widget-release-'));
    fs.rmSync(directory, { recursive: true, force: true });
  });
  let handlers;
  const start = () => {
    handlers = new Map();
    registerContentRoutes({ get: (route, ...chain) => handlers.set(route, chain.at(-1)), post() {}, put() {}, use() {} },
      { dataDir: directory, adminKontrol() {} });
  };
  start();
  return { file, start, backup: path.join(directory, 'content-state.backup.json'), get() {
    let body;
    const response = { set() { return this; }, type() { return this; }, send(value) { body = JSON.parse(value); return this; } };
    handlers.get('/api/content/catalog')({ get() {} }, response);
    return body;
  } };
}

test('actual previous live catalog migrates once, backs up and exposes both updates', t => {
  const old = stateFor(before), f = fixture(t, old);
  assert.deepEqual(f.get(), current);
  assert.deepEqual(JSON.parse(fs.readFileSync(f.backup)), old);
  const saved = fs.readFileSync(f.file), backup = fs.readFileSync(f.backup);
  f.start();
  assert.deepEqual(f.get(), current);
  assert.deepEqual(fs.readFileSync(f.file), saved);
  assert.deepEqual(fs.readFileSync(f.backup), backup);
});

test('administrator customizations remain untouched and fresh installs get current catalog', t => {
  for (const section of ['draft', 'published']) {
    const custom = stateFor(before);
    custom[section].games.find(g => g.id === 'vs').title = 'Custom administrator title';
    const f = fixture(t, custom), saved = fs.readFileSync(f.file);
    assert.deepEqual(f.get(), custom.published);
    assert.deepEqual(fs.readFileSync(f.file), saved);
    assert.equal(fs.existsSync(f.backup), false);
  }
  assert.deepEqual(fixture(t).get(), current);
});
