import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = file => JSON.parse(fs.readFileSync(new URL('../' + file, import.meta.url)));
test('Teke Tek 0.5.12 publishes the verified widget package and preserves other games', () => {
  const before = read('content-bootstrap-pre-profile-duel-0.5.12.json');
  const current = read('content-bootstrap-pre-carrot-0.1.0.json');
  const {version, bytes, sha256} = read('maintenance/profile-duel-0.5.12/package-contents.json');
  const url = 'https://github.com/maNgao7/mng-license-server1/releases/download/profile-duel-0.5.12/profile-duel.zip';
  assert.equal(version, '0.5.12');
  assert.deepEqual(read('content-defaults.json'), read('web/content-catalog-7.0.0.json'));
  assert.deepEqual(current, {...before, revision: 2026120303, publishedAt: current.publishedAt,
    games: before.games.map(game => game.id === 'profile-duel' ? {...game, version, bytes, sha256, url} : game)});
});
