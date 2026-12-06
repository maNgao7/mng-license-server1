import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {upgradedBootstrapState} from '../content-bootstrap.js';
const root=new URL('../',import.meta.url),read=f=>JSON.parse(fs.readFileSync(new URL(f,root),'utf8').replace(/^\uFEFF/,''));
const before=read('content-bootstrap-pre-carrot-0.1.6.json'),after=read('content-bootstrap-pre-launcher-8.0.7.json');
const hash=f=>crypto.createHash('sha256').update(fs.readFileSync(new URL(f,root))).digest('hex');
test('Carrot 0.1.6 changes only native compatibility and LIVE status; other published games remain intact',()=>{
 assert.equal(before.revision,2026120602);assert.equal(after.revision,2026120603);
 assert.deepEqual(after.media,before.media);
 for(const game of before.games)if(game.id!=='carrot-planet')assert.deepEqual(after.games.find(g=>g.id===game.id),game);
 assert.deepEqual(read('content-bootstrap-pre-orbit-7.1.0.json').games,after.games);
 const g=after.games.find(g=>g.id==='carrot-planet'),d=read('maintenance/carrot-planet-0.1.6/package-descriptor.json');
 for(const key of ['version','url','bytes','sha256'])assert.equal(g[key],d[key]);
 assert.equal(g.version,'0.1.6');assert.match(g.requirements,/27175814/);
 const m=read('maintenance/carrot-planet-0.1.6/package-manifest.json'),p=read('maintenance/carrot-planet-0.1.6/package-source-hashes.json');
 assert.equal(m.steam.buildId,'27175814');assert.equal(p.originalSteamFilesIncluded,false);
 for(const file of m.files)assert.doesNotMatch(file.path,/(^|\/)(Game\.exe|GameAssembly\.dll|UnityPlayer\.dll|steam_api64\.dll)$/i);
 for(const [file,sha] of Object.entries(p.sourceHashes))assert.equal(hash('maintenance/carrot-planet-0.1.6/'+file),sha,file);
 const evidence=read('maintenance/carrot-planet-0.1.6/verification/native-acceptance.json');assert.equal(evidence.status,'passed');assert.equal(evidence.steamBuild,'27175814');
 const gate=read('maintenance/carrot-planet-0.1.6/verification/mod-gate-results.json');assert.equal(gate.status,'passed');assert.equal(gate.exitCode,0);
});
test('Launcher 8.0.6 carries exact new-demo proof while preserving existing widget rendering and dependencies',()=>{
 const base='maintenance/launcher-8.0.6/source/',old='maintenance/launcher-8.0.5/source/';
 assert.equal(read(base+'package.json').version,'8.0.6');assert.equal(after.launcher.version,'8.0.6');
 assert.deepEqual(read(base+'package.json').dependencies,read(old+'package.json').dependencies);
 for(const f of ['main.js','preload.js','lib/game-widget-host.cjs','lib/game-widget-specs.cjs','lib/native-game-widget.cjs','renderer/widgets/native/vs-split.html'])assert.equal(hash(base+f),hash(old+f),f);
 const proof=read(base+'lib/carrot-native-compatibility.json');assert.equal(proof.verified,true);assert.equal(proof.steamBuildId,'27175814');
 assert.equal(proof.gameAssemblySha256,'4b762c1a1ba34e1537142e44c34709bdba8ef06ad9d6dfe405d03c2fe1dc4ef2');
 assert.equal(proof.metadataSha256,'65f6b63747054c5a76aa95772d0c904d4048b3cb29043d7f7b3e7c91f874a593');
});
test('remote catalog delivers new game with valid integrity to supported Launcher',async()=>{
 const require=createRequire(import.meta.url),{loadContentCatalog}=require('../maintenance/launcher-8.0.6/source/lib/content-catalog.cjs');
 const result=await loadContentCatalog({serverURL:'https://mng-license-server1.onrender.com',fetch:async()=>new Response(JSON.stringify(after),{status:200,headers:{'content-type':'application/json'}})});
 assert.equal(result.status.source,'remote');assert.equal(result.status.degraded,false);assert.equal(result.catalog.games.find(g=>g.id==='carrot-planet').version,'0.1.6');
});
test('untouched 0.1.5 release migrates; administrator customizations survive',()=>{
 const s={draft:structuredClone(before),published:structuredClone(before)};
 assert.deepEqual(upgradedBootstrapState(s,before,after,{allowReleasedBaseline:true}),{draft:after,published:after});
 s.draft.games[0].description='Yöneticinin özel açıklaması';assert.equal(upgradedBootstrapState(s,before,after,{allowReleasedBaseline:true}),null);
});
