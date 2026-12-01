import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {upgradedBootstrapState} from '../content-bootstrap.js';
const read=name=>JSON.parse(fs.readFileSync(new URL('../'+name,import.meta.url),'utf8'));
const before=read('content-bootstrap-pre-profile-contest-0.4.0.json'),after=read('content-bootstrap-pre-widgets-7.0.40.json');
const packageRoot='maintenance/profile-contest-0.4.0/';
test('Profile Contest 0.4 publishes only its package and preserves the launcher and other games',()=>{
 const old=before.games.find(g=>g.id==='profile-contest'),game=after.games.find(g=>g.id==='profile-contest');
 assert.equal(old.version,'0.3.0');assert.equal(game.version,'0.4.0');
 assert.equal(game.url,'https://github.com/maNgao7/mng-license-server1/releases/download/profile-contest-0.4.0/profile-contest-0.4.0.zip');
 assert.equal(game.bytes,47219809);assert.equal(game.sha256,'a036cc8ea6d1bc9fde21bb7bbc41bc57226c168a9dc6f2c5edd27a4e18ed90ac');
 assert.deepEqual(after,{...before,revision:2026112905,publishedAt:after.publishedAt,games:before.games.map(g=>g.id==='profile-contest'?{...g,version:game.version,url:game.url,bytes:game.bytes,sha256:game.sha256,description:game.description}:g)});
 assert.deepEqual(read('content-bootstrap-pre-widgets-7.0.40.json'),after);
 assert.deepEqual(after.launcher,before.launcher);assert.deepEqual(after.media,before.media);
});
test('Contest source bytes match its checked package and unchanged artwork baseline; no QA state ships',()=>{
 const manifest=read(packageRoot+'package-contents.json'),game=after.games.find(g=>g.id==='profile-contest');
 assert.equal(manifest.bytes,game.bytes);assert.equal(manifest.sha256,game.sha256);assert.equal(manifest.files.length,1003);
 assert.equal(read(packageRoot+'source/package.json').version,game.version);
 const assets=read(packageRoot+'assets-baseline.json');
 assert.equal(assets.files.length,978);assert.deepEqual(assets.files,manifest.files.filter(e=>e.path.startsWith('dist/assets/')));
 for(const file of manifest.files){
  assert.match(file.path,/^(dist\/|host\.cjs$|package\.json$)/);assert.doesNotMatch(file.path,/(^|\/)(qa|userdata|portraits|rooms|node_modules)(\/|$)/);
  if(file.path.startsWith('dist/assets/'))continue;
  const bytes=fs.readFileSync(new URL('../'+packageRoot+'source/'+file.path,import.meta.url));
  assert.equal(bytes.length,file.bytes,file.path);assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),file.sha256,file.path);
 }
});
test('Contest baseline upgrades once and preserves an administrator-edited catalog',()=>{
 const options={allowReleasedBaseline:true},state={draft:structuredClone(before),published:structuredClone(before)};
 const upgraded=upgradedBootstrapState(state,before,after,options);assert.deepEqual(upgraded,{draft:after,published:after});
 assert.equal(upgradedBootstrapState(upgraded,before,after,options),null);
 state.published.games.find(g=>g.id==='profile-contest').description='Yönetici açıklaması';
 assert.equal(upgradedBootstrapState(state,before,after,options),null);
});
