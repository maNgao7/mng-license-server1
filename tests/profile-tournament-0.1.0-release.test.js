import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {registerContentRoutes} from '../content-management.js';

const read = name => JSON.parse(fs.readFileSync(new URL('../' + name, import.meta.url),'utf8'));
const previous = read('content-bootstrap-pre-profile-tournament-0.1.0.json');
const current = read('content-defaults.json');

test('Profil Turnuvası adds one distinct game while all existing games and media retain their exact data', () => {
  const added = current.games.filter(game => !previous.games.some(old => old.id === game.id));
  assert.equal(added.length,1);
  assert.equal(added[0].id,'profile-tournament');
  assert.equal(added[0].title,'Profil Turnuvası');
  assert.equal(added[0].version,'0.1.0');
  assert.match(added[0].sha256,/^[a-f0-9]{64}$/);
  assert.ok(added[0].bytes > 1_000_000);
  assert.match(added[0].url,/\/profile-tournament-0\.1\.0\/profile-tournament\.zip$/);
  assert.match(added[0].requirements,/8\.0\.32/);
  assert.deepEqual(current.games.filter(game => game.id !== 'profile-tournament'),previous.games);
  assert.deepEqual(current.media,previous.media);
  assert.deepEqual(read('web/content-catalog-7.0.0.json'),current);
  const card = read('web/game-catalog.json').games.find(game => game.id === 'profile-tournament');
  assert.equal(card.title,'Profil Turnuvası');
  assert.equal(card.cover,'profile-tournament');
  assert.equal(card.isNew,true);
  for (const size of [500,1000,1280]) assert.ok(fs.statSync(new URL('../web/game-covers/profile-tournament-'+size+'.webp',import.meta.url)).size > 10_000);
});

function fixture(t, initial) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-profile-tournament-catalog-'));
  t.after(() => {
    assert.equal(path.dirname(path.resolve(directory)),path.resolve(os.tmpdir()));
    assert.ok(path.basename(directory).startsWith('tikmng-profile-tournament-catalog-'));
    fs.rmSync(directory,{recursive:true,force:true});
  });
  fs.writeFileSync(path.join(directory,'content-state.json'),JSON.stringify(initial));
  const handlers = new Map();
  registerContentRoutes({get:(route,...chain) => handlers.set(route,chain.at(-1)),post(){},put(){},use(){}},
    {dataDir:directory,adminKontrol(){}});
  return async () => {
    let body;
    const response = {set(){return this;},type(){return this;},send(value){body=JSON.parse(value);return this;},json(value){body=value;return this;}};
    await handlers.get('/api/content/catalog')({get(){}},response);
    return body;
  };
}

test('an existing released catalog gets the new game without losing media or old game metadata', async t => {
  const catalog = await fixture(t,{draft:structuredClone(previous),published:structuredClone(previous)})();
  assert.equal(catalog.games.find(game => game.id === 'profile-tournament')?.version,'0.1.0');
  assert.deepEqual(catalog.games.filter(game => game.id !== 'profile-tournament'),previous.games);
  assert.deepEqual(catalog.media,previous.media);
});

test('administrator edited catalogs are not silently replaced by the new game baseline', async t => {
  const custom = structuredClone(previous);
  custom.revision += 10;
  custom.games.find(game => game.id === 'post-vs').description='Administrator custom description';
  const catalog = await fixture(t,{draft:structuredClone(custom),published:structuredClone(custom)})();
  assert.equal(catalog.games.find(game => game.id === 'post-vs').description,'Administrator custom description');
  assert.equal(catalog.games.some(game => game.id === 'profile-tournament'),false);
});
