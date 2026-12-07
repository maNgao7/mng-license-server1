import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {upgradedBootstrapState} from '../content-bootstrap.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url),'utf8')),before=read('content-bootstrap-pre-launcher-8.0.12.json'),now=read('content-defaults.json');
test('compatibility release changes only Ring, Carrot and Launcher; keeps user defaults and other packages',()=>{
 assert.equal(now.revision,2026120801);assert.equal(now.launcher.version,'8.0.12');assert.deepEqual(now,read('web/content-catalog-7.0.0.json'));assert.deepEqual(now.media,before.media);
 for(const old of before.games)if(!['ring','carrot-planet'].includes(old.id))assert.deepEqual(now.games.find(g=>g.id===old.id),old,old.id);
 for(const [id,v] of [['ring','0.1.6'],['carrot-planet','0.1.7']]){const g=now.games.find(g=>g.id===id),proof=read('maintenance/'+id+'-'+v+'/archive-proof.json');assert.equal(g.version,v);assert.equal(g.sha256,proof.sha256);assert.equal(g.bytes,proof.bytes);}
 const setup=read('maintenance/launcher-8.0.12/artifact-proof.json')['TikMnG-Setup-8.0.12.exe'];assert.equal(now.launcher.sha256,setup.sha256);assert.equal(now.launcher.bytes,setup.bytes);
 const state={draft:structuredClone(before),published:structuredClone(before)};assert.deepEqual(upgradedBootstrapState(state,before,now,{allowReleasedBaseline:true}),{draft:now,published:now});state.draft.games[0].description='User edit';assert.equal(upgradedBootstrapState(state,before,now,{allowReleasedBaseline:true}),null);
});