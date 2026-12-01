import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {upgradedBootstrapState} from '../content-bootstrap.js';
const read=name=>JSON.parse(fs.readFileSync(new URL('../'+name,import.meta.url),'utf8'));
const before=read('content-bootstrap-pre-widgets-7.0.40.json'),after=read('content-defaults.json');
test('7.0.40 publishes exactly the five reviewed game records and drops stale VS runtime patches',()=>{
 const versions={ring:'0.1.5','profile-duel':'0.5.10','profile-contest':'0.4.1',vs:'7.0.4',puanlama:'7.0.4'};
 assert.equal(after.revision,2026120101);assert.deepEqual(after.media,before.media);assert.deepEqual(after.launcher,before.launcher);
 assert.equal(after.games.length,before.games.length);
 for(const old of before.games){
  const game=after.games.find(g=>g.id===old.id);assert.ok(game);
  if(!Object.hasOwn(versions,game.id)){assert.deepEqual(game,old);continue;}
  assert.equal(game.version,versions[game.id]);assert.match(game.sha256,/^[a-f0-9]{64}$/);assert.ok(Number.isSafeInteger(game.bytes)&&game.bytes>0);
  assert.ok(game.url.startsWith('https://github.com/maNgao7/mng-license-server1/releases/download/'));
  assert.deepEqual(game.resources,old.resources);assert.equal(game.requirements,old.requirements);
  if(['vs','puanlama'].includes(game.id))assert.equal(game.files,undefined,'old 7.0.3 patches cannot overwrite 7.0.4');
 }
 assert.deepEqual(read('web/content-catalog-7.0.0.json'),after);
 assert.deepEqual(read('maintenance/launcher-7.0.40/lib/catalog-defaults.json'),after);
 const rows=read('maintenance/profile-contest-0.4.1/package-contents.json');
 assert.equal(rows.sha256,after.games.find(g=>g.id==='profile-contest').sha256);
 assert.equal(rows.bytes,after.games.find(g=>g.id==='profile-contest').bytes);
});
test('7.0.40 migration is one-time and preserves administrator changes',()=>{
 const state={draft:structuredClone(before),published:structuredClone(before)},opts={allowReleasedBaseline:true};
 const upgraded=upgradedBootstrapState(state,before,after,opts);assert.deepEqual(upgraded,{draft:after,published:after});
 assert.equal(upgradedBootstrapState(upgraded,before,after,opts),null);
 state.published.games[0].description='Administrator custom text';assert.equal(upgradedBootstrapState(state,before,after,opts),null);
});
