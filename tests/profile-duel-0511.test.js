import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read = name => JSON.parse(fs.readFileSync(new URL('../' + name, import.meta.url)));
test('Teke Tek update changes only the game package and matches its integrity manifest', () => {
  const before = read('content-bootstrap-pre-profile-duel-0.5.11.json');
  const current = read('content-defaults.json');
  const game = current.games.find(row => row.id === 'profile-duel');
  const manifest = read('maintenance/profile-duel-0.5.11/package-contents.json');
  assert.equal(game.version, '0.5.11');
  assert.deepEqual(current, read('web/content-catalog-7.0.0.json'));
  assert.equal(game.sha256, manifest.sha256);
  assert.equal(game.bytes, manifest.bytes);
  assert.equal(game.url, 'https://github.com/maNgao7/mng-license-server1/releases/download/profile-duel-0.5.11/profile-duel.zip');
  assert.deepEqual(current, { ...before, revision: 2026120301, publishedAt: current.publishedAt,
    games: before.games.map(row => row.id === game.id ? {...row, version: game.version, url: game.url, sha256: game.sha256, bytes: game.bytes} : row) });
});
