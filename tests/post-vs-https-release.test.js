import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerContentRoutes } from '../content-management.js';
const read = name => JSON.parse(fs.readFileSync(new URL('../'+name,import.meta.url),'utf8'));
const before = read('content-bootstrap-pre-postvs-https-20261220.json');
const current = read('content-defaults.json');
const stateFor = value => ({draft:structuredClone(value),published:structuredClone(value)});
test('PostVS HTTPS fix and required Launcher advance together; other games and media are preserved',()=>{
 assert.ok(current.revision>before.revision);
 assert.equal(current.launcher.version,'8.0.31');assert.match(current.launcher.sha256,/^[a-f0-9]{64}$/);assert.ok(current.launcher.bytes>0);assert.deepEqual(current.media,before.media);
 for(const old of before.games){
  const game=current.games.find(g=>g.id===old.id);
  if(old.id!=='post-vs')assert.deepEqual(game,old);
  else{assert.equal(game.version,'0.1.9');assert.notEqual(game.url,old.url);assert.match(game.sha256,/^[a-f0-9]{64}$/);assert.ok(game.bytes>0);}
 }
 assert.deepEqual(read('web/content-catalog-7.0.0.json'),current);
});
test('the currently deployed catalog migrates once and administrator changes survive',t=>{
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-ready-links-'));
 t.after(()=>{assert.equal(path.dirname(folder),os.tmpdir());assert.ok(path.basename(folder).startsWith('tikmng-ready-links-'));fs.rmSync(folder,{recursive:true,force:true});});
 const file=path.join(folder,'content-state.json');
 function start(value){fs.writeFileSync(file,JSON.stringify(value));registerContentRoutes({get(){},post(){},put(){},use(){}},{dataDir:folder,adminKontrol(){}});return JSON.parse(fs.readFileSync(file));}
 assert.deepEqual(start(stateFor(before)),stateFor(current));
 assert.deepEqual(start(stateFor(current)),stateFor(current));
 const custom=stateFor(before);custom.draft.games.find(g=>g.id==='post-vs').title='Custom';
 assert.deepEqual(start(custom),custom);
});
