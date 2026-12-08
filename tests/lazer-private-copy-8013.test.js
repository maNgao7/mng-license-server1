import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {upgradedBootstrapState} from '../content-bootstrap.js';
const read=p=>JSON.parse(fs.readFileSync(new URL('../'+p,import.meta.url),'utf8'));
test('Lazer and retained private demo release changes only Lazer package and Launcher, preserving announcements, gifts and media',()=>{
 const before=read('content-bootstrap-pre-launcher-8.0.13.json'),now=read('content-defaults.json');assert.equal(now.revision,2026120802);assert.equal(now.launcher.version,'8.0.13');assert.deepEqual(now,read('web/content-catalog-7.0.0.json'));assert.deepEqual(now.media,before.media);
 for(const game of before.games)if(game.id!=='lazer-kopru')assert.deepEqual(now.games.find(g=>g.id===game.id),game,game.id);
 const laser=now.games.find(g=>g.id==='lazer-kopru'),archive=read('maintenance/lazer-kopru-0.1.2/archive-proof.json');assert.equal(laser.version,'0.1.2');assert.equal(laser.sha256,archive.sha256);assert.equal(laser.bytes,archive.bytes);
 const setup=read('maintenance/launcher-8.0.13/artifact-proof.json')['TikMnG-Setup-8.0.13.exe'];assert.equal(now.launcher.sha256,setup.sha256);assert.equal(now.launcher.bytes,setup.bytes);
 const files=read('maintenance/launcher-8.0.13/packaged-proof.json');for(const file of ['lib/verified-private-copy.cjs','lib/market-package.cjs','lib/forza-package.cjs','lib/arena-package.cjs','lib/two-new-games.cjs','renderer/widgets/native/lazer-gifts.html'])assert.equal(files.files[file].sourceBytesMatch,true);
 const state={draft:structuredClone(before),published:structuredClone(before)};assert.deepEqual(upgradedBootstrapState(state,before,now,{allowReleasedBaseline:true}),{draft:now,published:now});state.draft.games[0].description='User setting';assert.equal(upgradedBootstrapState(state,before,now,{allowReleasedBaseline:true}),null);
});
