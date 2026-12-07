import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {registerContentRoutes} from '../content-management.js';
import {upgradedBootstrapState} from '../content-bootstrap.js';
const require=createRequire(import.meta.url),root=new URL('../',import.meta.url);
const read=file=>JSON.parse(fs.readFileSync(new URL(file,root),'utf8').replace(/^\uFEFF/,''));
const before=read('content-bootstrap-pre-orbit-7.1.0.json'),after=read('content-bootstrap-pre-korku-seansi-0.1.0.json'),current=read('content-defaults.json');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');

test('Orbit 7.1.0 updates only its game package; existing Launcher and all other packages remain byte-equivalent',()=>{
 assert.ok(after.revision>before.revision);assert.deepEqual(after.launcher,before.launcher);assert.equal(after.launcher.version,'8.0.7');
 assert.deepEqual(after.media,before.media);assert.deepEqual(after.games.map(g=>g.id),before.games.map(g=>g.id));
 for(const game of before.games)if(game.id!=='orbit')assert.deepEqual(after.games.find(g=>g.id===game.id),game);
 const orbit=after.games.find(g=>g.id==='orbit'),proof=read('maintenance/orbit-7.1.0/archive-proof.json');
 assert.equal(orbit.version,'7.1.0');assert.match(orbit.url,/\/orbit-7\.1\.0\/mng-orbit-7\.1\.0\.zip$/);
 assert.equal(orbit.sha256,proof.sha256);assert.equal(orbit.bytes,proof.bytes);assert.ok(proof.zipCrcPassed&&proof.regularFilesOnly);
 assert.equal(orbit.files,undefined,'old supplemental server/adapter overrides must not revert the embedded release');
 assert.deepEqual(read('web/content-catalog-7.0.0.json'),current);
});

test('release is complete and rebuildable; no user data, dependency junctions or synthetic event route is shipped',()=>{
 const manifest=read('maintenance/orbit-7.1.0/package-manifest.json');assert.equal(manifest.version,'7.1.0');
 assert.equal(manifest.videoCount,71);assert.equal(manifest.posterCount,71);assert.ok(manifest.qaRoutesRemoved&&manifest.linksMaterialized);
 for(const file of manifest.files){assert.doesNotMatch(file.path,/(^|\/)(\.env(?:\..*)?|\.avatar-cache|gift-display-v1\.json|Start-Orbit-Preview\.ps1|\.git)(\/|$)/i);assert.doesNotMatch(file.path,/\\|(^|\/)\.\.(\/|$)/);}
 const source='maintenance/orbit-7.1.0/source/',builder=require('../'+source+'tools/build-release.cjs');
 const server=builder.productionServer(fs.readFileSync(new URL(source+'server.js',root),'utf8'),'7.1.0');
 assert.ok(!server.includes('/api/qa/event'));assert.equal(sha(server),manifest.files.find(f=>f.path==='server.js').sha256);
 const app=builder.productionClient(fs.readFileSync(new URL(source+'public/app.js',root),'utf8'));
 assert.equal(sha(app),manifest.files.find(f=>f.path==='public/app.js').sha256);
 for(const [file,hash]of Object.entries(read('maintenance/orbit-7.1.0/source-hashes.json')))assert.equal(sha(fs.readFileSync(new URL(source+file,root))),hash,file);
});

test('currently published Launcher accepts Orbit 7.1.0 from remote catalog without its own update',async()=>{
 const {loadContentCatalog}=require('../maintenance/launcher-8.0.7/source/lib/content-catalog.cjs');
 const result=await loadContentCatalog({serverURL:'https://mng-license-server1.onrender.com',fetch:async()=>new Response(JSON.stringify(after),{status:200,headers:{'content-type':'application/json'}})});
 assert.equal(result.status.source,'remote');assert.equal(result.status.degraded,false);
 assert.equal(result.catalog.launcher.version,'8.0.7');assert.equal(result.catalog.games.find(g=>g.id==='orbit').version,'7.1.0');
});

test('untouched prior catalog migrates once; administrator edits are preserved',()=>{
 const state={draft:structuredClone(before),published:structuredClone(before)};
 assert.deepEqual(upgradedBootstrapState(state,before,after,{allowReleasedBaseline:true}),{draft:after,published:after});
 state.draft.games[0].description='Yönetici düzenlemesi';assert.equal(upgradedBootstrapState(state,before,after,{allowReleasedBaseline:true}),null);
});

test('normal content startup really serves the new Orbit and preserves the prior snapshot across restart',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-orbit-release-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const initial={draft:structuredClone(before),published:structuredClone(before)},file=path.join(dir,'content-state.json');fs.writeFileSync(file,JSON.stringify(initial));
 async function start(){
  const routes=new Map(),app={get:(route,...chain)=>routes.set(route,chain.at(-1)),post(){},put(){},use(){}};
  registerContentRoutes(app,{dataDir:dir,adminKontrol(){}});let body;
  const response={set(){return this},type(){return this},send(value){body=JSON.parse(value);return this},json(value){body=structuredClone(value);return this}};
  await routes.get('/api/content/catalog')({get:()=>undefined},response);return body;
 }
 assert.deepEqual(await start(),current);assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir,'content-state.backup.json'))),initial);
 const saved=fs.readFileSync(file);assert.deepEqual(await start(),current);assert.deepEqual(fs.readFileSync(file),saved);
});
