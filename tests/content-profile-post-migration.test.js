import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {registerContentRoutes} from '../content-management.js';
const read = name => JSON.parse(fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8'));
const before = read('content-bootstrap-pre-profile-post-20261214.json');
const current = read('content-defaults.json');
const stateFor = value => ({draft: structuredClone(value), published: structuredClone(value)});

function fixture(t, initial) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tikmng-profile-post-'));
  t.after(() => {
    assert.equal(path.dirname(path.resolve(dir)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(dir).startsWith('tikmng-profile-post-'));
    fs.rmSync(dir, {recursive: true, force: true});
  });
  const file = path.join(dir, 'content-state.json');
  if (initial) fs.writeFileSync(file, JSON.stringify(initial));
  let handlers;
  const start = () => {
    handlers = new Map();
    registerContentRoutes({get: (route, ...chain) => handlers.set(route, chain.at(-1)), post() {}, put() {}, use() {}},
      {dataDir: dir, adminKontrol() {}});
  };
  start();
  return {file, start, backup: path.join(dir, 'content-state.backup.json'), async get() {
    let body;
    const response = {set() {return this;}, type() {return this;}, send(value) {body = JSON.parse(value); return this;}, json(value) {body = value; return this;}};
    await handlers.get('/api/content/catalog')({get() {}}, response);
    return body;
  }};
}

test('only requested game ids update; VS, Profil Yarışması, Teke Tek and media remain unchanged; required widget fix is 8.0.25', () => {
  assert.ok(current.revision > before.revision);
  assert.equal(current.launcher.version, '8.0.25');
  assert.deepEqual({...current.launcher, ...Object.fromEntries(['version','downloadUrl','changelog','sha256','bytes'].map(key=>[key,before.launcher[key]]))}, before.launcher);
  assert.deepEqual(current.media, before.media);
  assert.deepEqual(current.games.map(x => x.id), before.games.map(x => x.id));
  for (const old of before.games) {
    const game = current.games.find(x => x.id === old.id);
    if (!['puanlama', 'post-vs'].includes(old.id)) assert.deepEqual(game, old, old.id);
    else {
      assert.equal(game.version, old.id === 'puanlama' ? '7.0.7' : '0.1.1');
      assert.match(game.sha256, /^[a-f0-9]{64}$/);
      assert.ok(game.bytes > 100000);
      assert.ok(game.url.endsWith(old.id === 'puanlama' ? '/profile-rating-7.0.7/profile-rating-7.0.7.zip' : '/post-vs-0.1.1/post-vs.zip'));
      assert.deepEqual({...game, version: old.version, sha256: old.sha256, bytes: old.bytes, url: old.url, description: old.description}, old);
    }
  }
  assert.deepEqual(read('web/content-catalog-7.0.0.json'), current);
  assert.equal(read('package.json').version, '8.0.25');
});

test('normal catalog startup migrates previous published catalog once and creates a backup', async t => {
  const initial = stateFor(before), f = fixture(t, initial);
  assert.deepEqual(await f.get(), current);
  assert.deepEqual(JSON.parse(fs.readFileSync(f.backup)), initial);
  assert.deepEqual(JSON.parse(fs.readFileSync(f.file)), stateFor(current));
  const saved = fs.readFileSync(f.file), backup = fs.readFileSync(f.backup);
  f.start();
  assert.deepEqual(await f.get(), current);
  assert.deepEqual(fs.readFileSync(f.file), saved);
  assert.deepEqual(fs.readFileSync(f.backup), backup);
});

test('administrator changes remain untouched and fresh startup uses the new catalog', async t => {
  for (const section of ['draft', 'published']) {
    const custom = stateFor(before);
    custom[section].games.find(x => x.id === 'puanlama').description = 'Yönetici açıklaması';
    const f = fixture(t, custom), bytes = fs.readFileSync(f.file);
    assert.deepEqual(await f.get(), custom.published);
    assert.deepEqual(fs.readFileSync(f.file), bytes);
    assert.equal(fs.existsSync(f.backup), false);
  }
  assert.deepEqual(await fixture(t).get(), current);
});
