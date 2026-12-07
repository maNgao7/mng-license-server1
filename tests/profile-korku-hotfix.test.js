import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {registerContentRoutes} from '../content-management.js';
const root=new URL('../',import.meta.url);
const read=p=>JSON.parse(fs.readFileSync(new URL(p,root),'utf8'));
const sha=p=>crypto.createHash('sha256').update(fs.readFileSync(new URL(p,root))).digest('hex');
const before=read('content-bootstrap-pre-korku-seansi-0.1.1.json'),current=read('content-bootstrap-pre-launcher-8.0.10.json'),latest=read('content-defaults.json');

test('hotfix changes only the four affected profile packages and Korku, preserving other games and all media',()=>{
 const changed=new Set(['korku-seansi','profile-duel','profile-contest','vs','puanlama']);
 assert.deepEqual(current.games.map(g=>g.id),before.games.map(g=>g.id));
 for(const old of before.games)if(!changed.has(old.id))assert.deepEqual(current.games.find(g=>g.id===old.id),old);
 assert.deepEqual(current.media,before.media);assert.equal(current.launcher.version,'8.0.9');
 assert.deepEqual(latest,read('web/content-catalog-7.0.0.json'));
 const versions={'korku-seansi':'0.1.1','profile-duel':'0.5.17','profile-contest':'0.4.3',vs:'7.0.6',puanlama:'7.0.6'};
 for(const [id,version]of Object.entries(versions)){
  const game=current.games.find(g=>g.id===id);assert.equal(game.version,version);assert.match(game.sha256,/^[a-f0-9]{64}$/);assert.ok(game.bytes>0);
 }
 const setup=read('maintenance/launcher-8.0.9/artifact-proof.json')['TikMnG-Setup-8.0.9.exe'];
 assert.equal(current.launcher.sha256,setup.sha256);assert.equal(current.launcher.bytes,setup.bytes);
});

test('Korku ships a verified current-demo mod, retaining all twelve saved defaults and the original guide',()=>{
 const base='maintenance/korku-seansi-0.1.1/',manifest=read(base+'package-manifest.json'),proof=read(base+'archive-proof.json');
 const game=current.games.find(g=>g.id==='korku-seansi');assert.equal(game.sha256,proof.sha256);assert.equal(game.bytes,proof.bytes);
 assert.equal(manifest.steam.buildId,'27201904');assert.equal(manifest.nativeCompatibility.steamBuildId,manifest.steam.buildId);
 assert.equal(proof.steamBinariesShipped,false);
 const mod=manifest.files.find(f=>f.path.endsWith('/TikMnG.Market.dll'));assert.equal(manifest.nativeCompatibility.modSha256,mod.sha256);
 assert.deepEqual(read(base+'source/assets/default-actions-v1.json'),read('maintenance/korku-seansi-0.1.0/source/assets/default-actions-v1.json'));
 assert.equal(sha(base+'source/assets/gift-guide.png'),'fe83bed155c1e38167c80771c75f08ffa3a39268fb15601b4143c62407f1e550');
 const e2e=read(base+'library-update-proof.json');assert.ok(e2e.ready&&e2e.productionGameLibrary&&e2e.existingUserSettingsUnchanged);assert.equal(e2e.savedRules,12);
 for(const file of manifest.files)assert.doesNotMatch(file.path,/(^|\/)(LastCallMarket\.exe|UnityPlayer\.dll|Assembly-CSharp\.dll|LastCall\.dll|[^/]*_Data|control|userdata|\.env)(\/|$)/i);
});

test('an untouched 0.1.0 catalog really migrates once; administrator edits survive',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-combined-hotfix-')),file=path.join(dir,'content-state.json');
 t.after(()=>{assert.equal(path.dirname(dir),path.resolve(os.tmpdir()));assert.ok(path.basename(dir).startsWith('tikmng-combined-hotfix-'));fs.rmSync(dir,{recursive:true,force:true});});
 const start=async()=>{const routes=new Map();registerContentRoutes({get:(p,...h)=>routes.set(p,h.at(-1)),post(){},put(){},use(){}},{dataDir:dir,adminKontrol(){}});let result;const res={set(){return this},type(){return this},send(v){result=JSON.parse(v);return this},json(v){result=v;return this}};await routes.get('/api/content/catalog')({get:()=>undefined},res);return result;};
 const state={draft:structuredClone(before),published:structuredClone(before)};fs.writeFileSync(file,JSON.stringify(state));
 assert.deepEqual(await start(),latest);const saved=fs.readFileSync(file);assert.deepEqual(await start(),latest);assert.deepEqual(fs.readFileSync(file),saved);
 state.draft.games[0].description='Yönetici tercihi';fs.writeFileSync(file,JSON.stringify(state));await start();assert.deepEqual(JSON.parse(fs.readFileSync(file)),state);
});
