import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {upgradedBootstrapState} from '../content-bootstrap.js';
const root=new URL('../',import.meta.url),read=file=>JSON.parse(fs.readFileSync(new URL(file,root),'utf8'));
const before=read('content-bootstrap-pre-launcher-8.0.7.json'),after=read('content-bootstrap-pre-orbit-7.1.0.json');
const sha=file=>createHash('sha256').update(fs.readFileSync(new URL(file,root),'utf8').replace(/\r\n/g,'\n')).digest('hex');
test('8.0.7 updates only launcher delivery, preserving all games and media',()=>{
 assert.equal(after.revision,2026120604);assert.deepEqual(after.games,before.games);assert.deepEqual(after.media,before.media);
 assert.deepEqual(after.launcher,read('content-bootstrap-pre-korku-seansi-0.1.0.json').launcher);assert.equal(after.launcher.version,'8.0.7');
 assert.equal(after.launcher.sha256,'e1f926a982514e2c0ecc861a35e188b491e861e5cf7f3ed737aeb3a4c172e25c');assert.equal(after.launcher.bytes,308601804);
 const old='maintenance/launcher-8.0.6/source/',next='maintenance/launcher-8.0.7/source/';
 assert.equal(read(next+'package.json').version,'8.0.7');assert.deepEqual(read(next+'package.json').dependencies,read(old+'package.json').dependencies);
 for(const file of ['main.js','preload.js','lib/platform.cjs','lib/published-games.json','lib/catalog-defaults.json','lib/carrot-native-compatibility.json','lib/shared-live-connection.cjs','renderer/workspace.js'])assert.equal(sha(next+file),sha(old+file),file);
 assert.notEqual(sha(next+'lib/game-announcements.cjs'),sha(old+'lib/game-announcements.cjs'));
 const evidence=read('maintenance/launcher-8.0.7/release-verification.json');assert.equal(evidence.asar.sourceBytesMatch,true);assert.equal(evidence.packageVerificationExitCode,0);assert.equal(evidence.asar.bundledBehavior,'one latest game; dismissed backlog cannot replay');
 assert.ok(fs.readFileSync(new URL('../server.js',import.meta.url),'utf8').includes('EN_GUNCEL_SURUM = "'+read('package.json').version+'"'));
});
test('8.0.6 released state migrates once, retaining administrator edits',()=>{
 const state={draft:structuredClone(before),published:structuredClone(before)};
 assert.deepEqual(upgradedBootstrapState(state,before,after,{allowReleasedBaseline:true}),{draft:after,published:after});
 state.draft.games[0].description='Yönetici açıklaması';assert.equal(upgradedBootstrapState(state,before,after,{allowReleasedBaseline:true}),null);
});
test('fresh actual game registry announces Carrot once and never drains old notices',()=>{
 const require=createRequire(import.meta.url),{createGameAnnouncements}=require('../maintenance/launcher-8.0.7/source/lib/game-announcements.cjs');
 let saved={};const store={get:(_key,fallback)=>saved||fallback,set:(_key,value)=>{saved=value;}};
 const games=read('maintenance/launcher-8.0.7/source/lib/published-games.json').games;
 const subject=createGameAnnouncements({store,games});const notices=subject.pending();assert.equal(notices.length,1);assert.equal(notices[0].gameId,'carrot-planet');subject.dismiss(notices[0].id);
 for(let reopen=0;reopen<4;reopen++)assert.deepEqual(createGameAnnouncements({store,games}).pending(),[]);
});
