import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {registerContentRoutes} from '../content-management.js';
const read=name=>JSON.parse(fs.readFileSync(new URL('../'+name,import.meta.url),'utf8'));
const before=read('content-bootstrap-pre-carrot-0.1.2.json'),current=read('content-defaults.json');
test('only Carrot viewer package and Lazer installer change; latest Teke Tek and Launcher remain intact',()=>{
 const current=read('content-bootstrap-pre-profile-duel-0.5.16.json');
 const changes=[read('maintenance/carrot-planet-0.1.2/package-descriptor.json'),read('maintenance/lazer-kopru-0.1.1/catalog-descriptor.suggestion.json')];
 assert.equal(before.revision,2026120405);
 assert.deepEqual(current,{...before,revision:2026120406,publishedAt:current.publishedAt,games:before.games.map(g=>{const update=changes.find(c=>c.id===g.id);return update?{...g,...update}:g;})});
 assert.deepEqual(read('web/content-catalog-7.0.0.json'),read('content-defaults.json'));
 assert.equal(current.launcher.version,'8.0.2');assert.equal(current.games.find(g=>g.id==='profile-duel').version,'0.5.15');
 for(const d of changes){assert.match(d.sha256,/^[a-f0-9]{64}$/);assert.ok(d.bytes>0);}
 const provenance=read('maintenance/carrot-planet-0.1.2/package-source-hashes.json');assert.equal(provenance.originalSteamFilesIncluded,false);
 for(const [name,sha]of Object.entries(provenance.sourceHashes)){
  const data=fs.readFileSync(new URL('../maintenance/carrot-planet-0.1.2/'+name,import.meta.url));assert.equal(createHash('sha256').update(data).digest('hex'),sha,name);
 }
 const manifest=read('maintenance/carrot-planet-0.1.2/package-manifest.json');assert.equal(manifest.version,'0.1.2');
 assert.ok(manifest.files.every(f=>!f.path.startsWith('Game_Data/')&&!['Game.exe','GameAssembly.dll','UnityPlayer.dll'].includes(path.basename(f.path))));
});

function start(t, state) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-duelcarrot012-'));
  const file=path.join(dir,'content-state.json');
  fs.writeFileSync(file,JSON.stringify(state));
  t.after(()=>{
    assert.equal(path.dirname(path.resolve(dir)),path.resolve(os.tmpdir()));
    assert.ok(path.basename(dir).startsWith('tikmng-duelcarrot012-'));
    fs.rmSync(dir,{recursive:true,force:true});
  });
  registerContentRoutes({get(){},put(){},post(){},use(){}},{dataDir:dir,adminKontrol(){}});
  return {dir,file,state:()=>JSON.parse(fs.readFileSync(file))};
}

test('exact pre-Carrot 0.1.2 / Lazer 0.1.1 content migrates once with its full backup', t => {
  const initial={draft:structuredClone(before),published:structuredClone(before)};
  const f=start(t,initial);
  assert.deepEqual(f.state(),{draft:current,published:current});
  const backup=path.join(f.dir,'content-state.backup.json');
  assert.deepEqual(JSON.parse(fs.readFileSync(backup)),initial);
  const retained=fs.readFileSync(f.file),savedBackup=fs.readFileSync(backup);
  registerContentRoutes({get(){},put(){},post(){},use(){}},{dataDir:f.dir,adminKontrol(){}});
  assert.deepEqual(fs.readFileSync(f.file),retained);
  assert.deepEqual(fs.readFileSync(backup),savedBackup);
});

test('a custom draft, published edit or mixed version is never overwritten by Carrot 0.1.2 / Lazer 0.1.1', t => {
  for (const field of ['draft','published']) {
    const state={draft:structuredClone(before),published:structuredClone(before)};
    state[field].games.find(game=>game.id==='profile-duel').description='Administrator choice';
    const f=start(t,state);
    assert.deepEqual(f.state(),state);
    assert.equal(fs.existsSync(path.join(f.dir,'content-state.backup.json')),false);
  }
  const state={draft:structuredClone(current),published:structuredClone(before)};
  assert.deepEqual(start(t,state).state(),state);
});
