import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {registerContentRoutes} from '../content-management.js';
const read = name => JSON.parse(fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8'));
const before = read('content-bootstrap-pre-launcher-8037.json');
const previous = read('content-bootstrap-pre-launcher-8038.json');
const current = read('content-defaults.json');
const prior = read('content-bootstrap-pre-launcher-8039.json');
const stateFor = value => ({draft: structuredClone(value), published: structuredClone(value)});

function fixture(t, initial) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tikmng-bolge-'));
  t.after(() => {
    assert.equal(path.dirname(path.resolve(dir)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(dir).startsWith('tikmng-bolge-'));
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

test('Remove Bacak Temizleme on both a fresh install and a catalog upgrade',async t=>{
 for (const state of [undefined,stateFor(before),stateFor(previous),stateFor(prior)]) {
   const data=fixture(t,state);
   const catalog=await data.get();
   assert.equal(catalog.launcher.version,current.launcher.version);
   assert.equal(catalog.revision,current.revision);
   for(const list of [catalog, current, read('web/game-catalog.json')]) {
     assert(!list.games.some(g=>g.id==='bacak-temizleme'));
   }
   for(const id of ['oto-ihale','sivilce-savasi','paspas-ustasi']){
     const rows=catalog.games.filter(g=>g.id===id);
     assert.equal(rows.length,1);
     assert.match(rows[0].sha256,/^[a-f0-9]{64}$/);
     assert.ok(rows[0].bytes>1000000);
     assert.ok(rows[0].url.includes('/'+id+'-'+rows[0].version+'/'));
     assert.ok(read('web/game-catalog.json').games.find(g=>g.id===id));
   }
   data.start();assert.deepEqual(await data.get(),catalog);
 }
 assert.deepEqual(current.games.slice(3),before.games);
 assert.deepEqual(current.games.slice(1),previous.games.filter(g=>g.id!=='bacak-temizleme'));
 assert.deepEqual(current.media,before.media);
 assert.deepEqual(current,read('web/content-catalog-7.0.0.json'));
});
test('Preserve unsaved administrator edits across the upgrade',async t=>{
 const saved=stateFor(before);
 saved.draft.games[0].description='Taslak metin';
 const data=fixture(t,saved);
 assert.equal((await data.get()).revision,before.revision);
 assert.equal(JSON.parse(fs.readFileSync(data.file)).draft.games[0].description,'Taslak metin');
});

test('Filter withdrawn games even when a custom draft prevents automatic migration', async t=>{
 const saved=stateFor(previous);
 saved.draft.games[0].description='Saklanan taslak';
 const data=fixture(t,saved);
 const view=await data.get();
 assert(!view.games.some(g=>g.id==='bacak-temizleme'));
 assert.equal(view.revision,previous.revision);
 assert.equal(JSON.parse(fs.readFileSync(data.file)).draft.games[0].description,'Saklanan taslak');
});

test('Oto İhale is the only new game since 8.0.38 and has a matching cover and download', async t=>{
 const data=fixture(t,stateFor(prior));
 const catalog=await data.get();
 assert.equal(catalog.launcher.version,'8.0.39');
 assert.deepEqual(catalog.games.slice(1),prior.games);
 assert.equal(catalog.games[0].id,'oto-ihale');
 assert.equal(catalog.games[0].version,'0.1.3');
 assert.equal(catalog.games[0].url,'https://github.com/maNgao7/mng-license-server1/releases/download/oto-ihale-0.1.3/Oto-Ihale-Windows-x64.zip');
 const page=read('web/game-catalog.json');
 assert.equal(page.games[0].isNew,true);
 assert.equal(page.games[0].cover,catalog.games[0].id);
 assert.equal(page.revision,catalog.revision);
 assert.deepEqual(current.media,prior.media);
 assert.equal(page.games.filter(g=>g.id==='oto-ihale').length,1);
 for(const size of [500,1000]) assert(fs.statSync(new URL('../web/game-covers/oto-ihale-'+size+'.webp',import.meta.url)).size>10000);
});
