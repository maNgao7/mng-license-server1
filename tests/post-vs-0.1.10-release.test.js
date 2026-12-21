import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { registerContentRoutes } from '../content-management.js';
const read = name => JSON.parse(fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8'));
const previous = read('content-bootstrap-pre-post-vs-0.1.10.json');
const current = read('content-defaults.json');
const stateFor = catalog => ({ draft:structuredClone(catalog), published:structuredClone(catalog) });

test('only Post VS advances to 0.1.10 and both server catalogs retain the existing Launcher and media', () => {
  assert.ok(current.revision > previous.revision);
  assert.deepEqual(current.launcher, previous.launcher);
  assert.deepEqual(current.media, previous.media);
  for (const old of previous.games) {
    const game = current.games.find(game => game.id === old.id);
    if (old.id !== 'post-vs') assert.deepEqual(game, old);
    else {
      assert.equal(game.version, '0.1.10');
      assert.match(game.url, /\/post-vs-0\.1\.10\/post-vs\.zip$/);
      assert.match(game.sha256, /^[a-f0-9]{64}$/);
      assert.ok(Number.isSafeInteger(game.bytes) && game.bytes > 0);
    }
  }
  assert.deepEqual(read('web/content-catalog-7.0.0.json'), current);
});

test('the released 0.1.9 catalog upgrades once and administrator edits survive a restart', t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'post-vs-0110-catalog-'));
  t.after(() => fs.rmSync(folder, {recursive:true,force:true}));
  const file = path.join(folder, 'content-state.json');
  const start = value => {
    fs.writeFileSync(file, JSON.stringify(value));
    registerContentRoutes({get(){},post(){},put(){},use(){}}, {dataDir:folder,adminKontrol(){}});
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  };
  assert.deepEqual(start(stateFor(previous)), stateFor(current));
  assert.deepEqual(start(stateFor(current)), stateFor(current));
  const custom = stateFor(previous);
  custom.draft.games.find(game => game.id === 'post-vs').title = 'Yönetici başlığı';
  assert.deepEqual(start(custom), custom);
});
