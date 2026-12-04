import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { registerContentRoutes } from '../content-management.js';

const read = name => JSON.parse(fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8'));
const before = read('content-bootstrap-pre-profile-duel-0.5.13.json');
const current = read('content-defaults.json');

test('0.5.13 changes only Teke Tek package integrity and preserves Carrot, launcher and media', () => {
  const current = read('content-bootstrap-pre-profile-duel-0.5.14.json');
  const {version, bytes, sha256, files} = read('maintenance/profile-duel-0.5.13/package-contents.json');
  const url = 'https://github.com/maNgao7/mng-license-server1/releases/download/profile-duel-0.5.13/profile-duel.zip';
  assert.equal(before.revision, 2026120402);
  assert.equal(version, '0.5.13');
  assert.ok(bytes > 0 && /^[a-f0-9]{64}$/.test(sha256));
  assert.deepEqual(current, {...before, revision:2026120403, publishedAt:current.publishedAt,
    games:before.games.map(game => game.id === 'profile-duel' ? {...game,version,bytes,sha256,url} : game)});
  assert.deepEqual(read('web/content-catalog-7.0.0.json'), read('content-defaults.json'));
  assert.equal(current.launcher.version, '8.0.2');
  for (const row of files) {
    assert.doesNotMatch(row.path, /^(tests|node_modules|art)\//);
    const data = fs.readFileSync(new URL('../maintenance/profile-duel-0.5.13/'+row.path,import.meta.url));
    assert.equal(data.length,row.bytes,row.path);
    assert.equal(createHash('sha256').update(data).digest('hex'),row.sha256,row.path);
  }
});

function start(t, state) {
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-duel0513-'));
  const file=path.join(dir,'content-state.json');
  fs.writeFileSync(file,JSON.stringify(state));
  t.after(()=>{
    assert.equal(path.dirname(path.resolve(dir)),path.resolve(os.tmpdir()));
    assert.ok(path.basename(dir).startsWith('tikmng-duel0513-'));
    fs.rmSync(dir,{recursive:true,force:true});
  });
  registerContentRoutes({get(){},put(){},post(){},use(){}},{dataDir:dir,adminKontrol(){}});
  return {dir,file,state:()=>JSON.parse(fs.readFileSync(file))};
}

test('exact pre-0.5.13 content migrates once with its full backup', t => {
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

test('a custom draft, published edit or mixed version is never overwritten by 0.5.13', t => {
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
