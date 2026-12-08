import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {upgradedBootstrapState} from '../content-bootstrap.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url),'utf8'));
const bytes=p=>fs.readFileSync(new URL('../'+p,import.meta.url));
const hash=p=>crypto.createHash('sha256').update(bytes(p)).digest('hex');
test('startup hotfix publishes exact authenticated game archives and preserves other games, media and admin edits',()=>{
 const before=read('content-bootstrap-pre-launcher-8.0.14.json'),now=read('content-defaults.json');
 assert.equal(now.launcher.version,'8.0.14');assert.equal(now.revision,2026120803);assert.deepEqual(now,read('web/content-catalog-7.0.0.json'));
 assert.deepEqual(now.media,before.media);
 for(const game of before.games)if(!['carrot-planet','korku-seansi'].includes(game.id))assert.deepEqual(now.games.find(g=>g.id===game.id),game);
 for(const [id,version] of [['carrot-planet','0.1.8'],['korku-seansi','0.1.3']]){
  const game=now.games.find(g=>g.id===id),proof=read(`maintenance/${id}-${version}/archive-proof.json`);
  assert.equal(game.version,version);assert.equal(game.sha256,proof.sha256);assert.equal(game.bytes,proof.bytes);assert.equal(proof.steamBinariesShipped,false);
 }
 const setup=read('maintenance/launcher-8.0.14/artifact-proof.json')['TikMnG-Setup-8.0.14.exe'];assert.equal(now.launcher.sha256,setup.sha256);assert.equal(now.launcher.bytes,setup.bytes);
 const state={draft:structuredClone(before),published:structuredClone(before)};assert.deepEqual(upgradedBootstrapState(state,before,now,{allowReleasedBaseline:true}),{draft:now,published:now});
 state.draft.games[0].description='Saved admin customization';assert.equal(upgradedBootstrapState(state,before,now,{allowReleasedBaseline:true}),null);
});
test('Carrot fresh-build acceptance and installed ZIP opening passed without changing default actions',()=>{
 const base='maintenance/carrot-planet-0.1.8/',manifest=read(base+'package-manifest.json');
 assert.equal(manifest.steam.buildId,'27215856');assert.equal(manifest.nativeCompatibility.verified,true);
 assert.equal(read(base+'verification/native-acceptance.json').steamBuildId,'27215856');
 for(const name of ['install-acceptance.json','packaged-opening.json'])assert.equal(read(base+'verification/'+name).passed,true);
 assert.equal(hash(base+'source/assets/settings/default-actions-v1.json'),hash('maintenance/carrot-planet-0.1.7/source/assets/settings/default-actions-v1.json'));
});
test('Korku archive indexes the new owner while retaining the published bridge and saved-action defaults',()=>{
 const base='maintenance/korku-seansi-0.1.3/',manifest=read(base+'package-manifest.json');
 const owner=manifest.files.find(x=>x.path==='support/TikMnGLauncher/owner.cjs');assert.ok(owner);assert.equal(owner.sha256,hash(base+'source/distribution/owner.cjs'));
 assert.equal(hash(base+'source/bridge/main.cjs'),hash('maintenance/korku-seansi-0.1.2/source/bridge/main.cjs'));
 assert.equal(hash(base+'source/assets/default-actions-v1.json'),hash('maintenance/korku-seansi-0.1.2/source/assets/default-actions-v1.json'));
 const packaged=read('maintenance/launcher-8.0.14/packaged-proof.json');assert.equal(packaged.sourceBytesMatch,true);assert.ok(Object.keys(packaged.files).length>=100);assert.equal(packaged.files['lib/market-package.cjs'].sourceBytesMatch,true);
});
