import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {upgradedBootstrapState} from '../content-bootstrap.js';
const root=new URL('../',import.meta.url),read=p=>JSON.parse(fs.readFileSync(new URL(p,root),'utf8'));
const previous=read('content-bootstrap-pre-launcher-8.0.11.json'),current=read('content-bootstrap-pre-launcher-8.0.12.json');
test('8.0.11 updates only Launcher readiness; every game, gift and media descriptor is unchanged',()=>{
 assert.equal(current.revision,2026120705);assert.equal(current.launcher.version,'8.0.11');
 assert.deepEqual(current.games,previous.games);assert.deepEqual(current.media,previous.media);
 assert.deepEqual(read('content-defaults.json'),read('web/content-catalog-7.0.0.json'));
 const proof=read('maintenance/launcher-8.0.11/artifact-proof.json')['TikMnG-Setup-8.0.11.exe'];
 assert.equal(current.launcher.sha256,proof.sha256);assert.equal(current.launcher.bytes,proof.bytes);
 assert.match(current.launcher.downloadUrl,/\/v8\.0\.11\/TikMnG-Setup-8\.0\.11\.exe$/);
 const base='maintenance/launcher-8.0.10/source/',next='maintenance/launcher-8.0.11/source/';
 const hash=p=>createHash('sha256').update(fs.readFileSync(new URL(p,root))).digest('hex');
 for(const p of ['main.js','preload.js','lib/platform.cjs','lib/shared-live-connection.cjs','lib/published-games.json','renderer/workspace.js','lib/widget-portraits.cjs'])assert.equal(hash(base+p),hash(next+p),p);
 assert.notEqual(hash(base+'lib/market-package.cjs'),hash(next+'lib/market-package.cjs'));
});
test('deployed 8.0.10 catalog migrates and administrator edits stay authoritative',()=>{
 const state={draft:structuredClone(previous),published:structuredClone(previous)};
 assert.deepEqual(upgradedBootstrapState(state,previous,current,{allowReleasedBaseline:true}),{draft:current,published:current});
 state.draft.games[0].description='Yönetici tercihi';assert.equal(upgradedBootstrapState(state,previous,current,{allowReleasedBaseline:true}),null);
});
