import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {registerContentRoutes} from '../content-management.js';
const read=f=>JSON.parse(fs.readFileSync(new URL('../'+f,import.meta.url),'utf8'));
const before=read('content-bootstrap-pre-korku-seansi-0.1.0.json'),current=read('content-bootstrap-pre-korku-seansi-0.1.1.json'),latest=read('content-defaults.json');
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(new URL('../'+f,import.meta.url))).digest('hex');
test('Korku is a real Steam-required mod release; all existing game and media metadata remain unchanged',()=>{
 assert.deepEqual(current.games.filter(g=>g.id!=='korku-seansi'),before.games);assert.deepEqual(current.media,before.media);
 assert.equal(current.launcher.version,'8.0.8');assert.ok(current.revision>before.revision);
 assert.deepEqual(read('web/content-catalog-7.0.0.json'),latest);
 const game=current.games.find(g=>g.id==='korku-seansi'),proof=read('maintenance/korku-seansi-0.1.0/archive-proof.json');
 assert.equal(game.sha256,proof.sha256);assert.equal(game.bytes,proof.bytes);assert.equal(game.version,'0.1.0');assert.match(game.requirements,/27181954/);
 const manifest=read('maintenance/korku-seansi-0.1.0/package-manifest.json');assert.equal(manifest.steam.buildId,'27181954');assert.equal(proof.steamBinariesShipped,false);
 for(const f of manifest.files)assert.doesNotMatch(f.path,/(^|\/)(LastCallMarket\.exe|UnityPlayer\.dll|Assembly-CSharp\.dll|LastCall\.dll|[^/]*_Data|control|userdata|\.env)(\/|$)/i);
});
test('both Launcher and mod contain the exact original gift guide and all twelve active mappings',()=>{
 const base='maintenance/korku-seansi-0.1.0/source/assets/';
 const settings=read(base+'default-actions-v1.json');assert.equal(settings.rules.length,12);assert.equal(settings.account,'');assert.ok(settings.like.enabled&&settings.follow.enabled);
 for(const f of [base+'gift-guide.png','web/gift-guides/korku-seansi.png','maintenance/launcher-8.0.8/source/renderer/assets/gift-guides/korku-seansi.png'])assert.equal(hash(f),'fe83bed155c1e38167c80771c75f08ffa3a39268fb15601b4143c62407f1e550');
 const launcher=read('maintenance/launcher-8.0.8/artifact-proof.json');assert.equal(launcher['TikMnG-Setup-8.0.8.exe'].sha256,current.launcher.sha256);assert.equal(launcher['TikMnG-Setup-8.0.8.exe'].bytes,current.launcher.bytes);
 const proof=read('maintenance/korku-seansi-0.1.0/archive-install-proof.json');assert.ok(proof.ready&&proof.exactDefaults&&proof.userUnchanged);assert.equal(proof.actions,12);
});
test('normal startup migrates the previous catalog once and preserves administrator edits',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-korku-release-'));
 t.after(()=>{assert.equal(path.dirname(dir),path.resolve(os.tmpdir()));assert.ok(path.basename(dir).startsWith('tikmng-korku-release-'));fs.rmSync(dir,{recursive:true,force:true});});
 const file=path.join(dir,'content-state.json'),initial={draft:structuredClone(before),published:structuredClone(before)};
 const start=async()=>{const routes=new Map();registerContentRoutes({get:(p,...h)=>routes.set(p,h.at(-1)),post(){},put(){},use(){}},{dataDir:dir,adminKontrol(){}});let body;const response={set(){return this},type(){return this},send(v){body=JSON.parse(v);return this},json(v){body=v;return this}};await routes.get('/api/content/catalog')({get:()=>undefined},response);return body;};
 fs.writeFileSync(file,JSON.stringify(initial));assert.deepEqual(await start(),latest);assert.deepEqual(readAbsolute(path.join(dir,'content-state.backup.json')),initial);
 const saved=fs.readFileSync(file);assert.deepEqual(await start(),latest);assert.deepEqual(fs.readFileSync(file),saved);
 initial.draft.games[0].description='Administrator choice';fs.writeFileSync(file,JSON.stringify(initial));await start();assert.deepEqual(readAbsolute(file),initial);
});
function readAbsolute(f){return JSON.parse(fs.readFileSync(f,'utf8'));}
