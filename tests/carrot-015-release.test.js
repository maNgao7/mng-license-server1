import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {createRequire} from 'node:module';
import {upgradedBootstrapState} from '../content-bootstrap.js';
const root=new URL('../',import.meta.url),read=file=>JSON.parse(fs.readFileSync(new URL(file,root),'utf8').replace(/^\uFEFF/,''));
const before=read('content-bootstrap-pre-carrot-0.1.5.json'),after=read('content-defaults.json');
test('Carrot 0.1.5 changes only its game package and preserves Launcher 8.0.5 and all other games',()=>{
 assert.equal(after.revision,2026120602);assert.equal(read('package.json').version,'8.0.5');
 assert.deepEqual(after.launcher,before.launcher);assert.deepEqual(after.media,before.media);
 for(const game of before.games)if(game.id!=='carrot-planet')assert.deepEqual(after.games.find(g=>g.id===game.id),game);
 assert.deepEqual(read('web/content-catalog-7.0.0.json'),after);
 const game=after.games.find(g=>g.id==='carrot-planet'),descriptor=read('maintenance/carrot-planet-0.1.5/package-descriptor.json');
 for(const key of ['version','url','bytes','sha256'])assert.equal(game[key],descriptor[key]);
 assert.equal(game.version,'0.1.5');assert.match(game.requirements,/27155743/);
 const manifest=read('maintenance/carrot-planet-0.1.5/package-manifest.json'),sources=read('maintenance/carrot-planet-0.1.5/package-source-hashes.json');
 assert.equal(manifest.version,'0.1.5');assert.equal(sources.originalSteamFilesIncluded,false);
 assert.equal(manifest.steam.buildId,'27155743');
 for(const entry of manifest.files)assert.doesNotMatch(entry.path,/(^|\/)(Game\.exe|GameAssembly\.dll|UnityPlayer\.dll|steam_api64\.dll)$/i);
 for(const [file,sha] of Object.entries(sources.sourceHashes))assert.equal(crypto.createHash('sha256').update(fs.readFileSync(new URL('maintenance/carrot-planet-0.1.5/'+file,root))).digest('hex'),sha,file);
 const gate=read('maintenance/carrot-planet-0.1.5/verification/mod-gate-results.json');assert.equal(gate.status,'passed');assert.equal(gate.exitCode,0);
});
test('existing Launcher 8.0.5 accepts the new remote game without rebuilding its embedded catalogue',async()=>{
 const require=createRequire(import.meta.url),{loadContentCatalog}=require('../maintenance/launcher-8.0.5/source/lib/content-catalog.cjs');
 const result=await loadContentCatalog({serverURL:'https://mng-license-server1.onrender.com',fetch:async()=>new Response(JSON.stringify(after),{status:200,headers:{'content-type':'application/json'}})});
 assert.equal(result.status.source,'remote');assert.equal(result.status.degraded,false);assert.equal(result.catalog.launcher.version,'8.0.5');
 assert.equal(result.catalog.games.find(g=>g.id==='carrot-planet').version,'0.1.5');
});
test('only an untouched published 0.1.4 baseline migrates; custom administrator edits survive',()=>{
 const state={draft:structuredClone(before),published:structuredClone(before)};
 assert.deepEqual(upgradedBootstrapState(state,before,after,{allowReleasedBaseline:true}),{draft:after,published:after});
 state.draft.games[0].description='Yöneticinin özel açıklaması';assert.equal(upgradedBootstrapState(state,before,after,{allowReleasedBaseline:true}),null);
});
