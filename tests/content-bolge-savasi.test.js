import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {registerContentRoutes} from '../content-management.js';
const read = name => JSON.parse(fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8'));
const before = read('content-bootstrap-pre-bolge-savasi-048.json');
const current = read('content-defaults.json');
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

test('Bölge Savaşı is available after first installation and the prior catalog migration',async t=>{
 for(const initial of [undefined,stateFor(before),stateFor(read("content-bootstrap-pre-launcher-8036.json"))]){
  const data=fixture(t,initial);
  const catalog=await data.get();
  assert.equal(catalog.revision,current.revision);
  const found=catalog.games.filter(g=>g.id==='bolge-savasi');
  assert.equal(found.length,1);
  assert.equal(found[0].version,'0.0.48');
  assert.match(found[0].sha256,/^[a-f0-9]{64}$/);
  assert.ok(found[0].bytes>1000000);
  assert.equal(catalog.launcher.version,current.launcher.version);
  data.start();
  assert.deepEqual(await data.get(),catalog);
 }
 assert.deepEqual(current.games.filter(g=>before.games.some(x=>x.id===g.id)),before.games);
 assert.deepEqual(current.media,before.media);
});
test('Preserve a modified administrator draft',async t=>{
 const saved=stateFor(before);
 saved.draft.games[0].description='Yeni açıklama';
 const data=fixture(t,saved);
 assert.equal((await data.get()).revision,before.revision);
 assert.equal(JSON.parse(fs.readFileSync(data.file)).draft.games[0].description,'Yeni açıklama');
});
