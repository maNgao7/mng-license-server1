'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const root=path.resolve(__dirname,'..');
const previous=process.env.TIKMNG_LAUNCHER_BASELINE || 'D:/TikMnG-PostVS-Release-20261211/baseline-8.0.22';
const read=(dir,file)=>JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'));
test('8.0.23 preserves all locked dependencies from published 8.0.22',()=>{
 const pkg=read(root,'package.json'), old=read(previous,'package.json');
 const lock=read(root,'package-lock.json'), prior=read(previous,'package-lock.json');
 assert.deepEqual([pkg.version,lock.version,lock.packages[''].version],['8.0.23','8.0.23','8.0.23']);
 assert.deepEqual(pkg.dependencies,old.dependencies); assert.deepEqual(pkg.devDependencies,old.devDependencies);
 lock.version=prior.version;lock.packages[''].version=prior.packages[''].version;assert.deepEqual(lock,prior);
 assert.equal(pkg.build.electronVersion,'31.7.7');
});
test('only Post VS is added; existing definitions, announcements and catalog entries are preserved',()=>{
 for (const file of ['lib/published-games.json','lib/catalog-defaults.json']) {
  const current=read(root,file), old=read(previous,file);
  assert.deepEqual(current.games.filter(game=>game.id!=='post-vs'),old.games);
  assert.equal(current.games.filter(game=>game.id==='post-vs').length,1);
  assert.ok(!current.games.some(game=>/turnuva|tournament/i.test(game.id)));
 }
});
test('Post VS integration preserves every unrelated launcher, widget and media source byte for byte',()=>{
 const allowed=new Set(['main.js','lib/install-paths.cjs','lib/published-games.json','lib/catalog-defaults.json',
  'lib/media-downloads.cjs','lib/game-resources.json','renderer/workspace.js']);
 const files=['main.js','preload.js','license-server.txt'];
 const walk=relative=>{for(const entry of fs.readdirSync(path.join(previous,relative),{withFileTypes:true})){
  const name=relative+'/'+entry.name;if(entry.isDirectory())walk(name);else if(entry.isFile())files.push(name);
 }};walk('lib');walk('renderer');
 for(const name of files.filter(name=>!allowed.has(name)))assert.deepEqual(fs.readFileSync(path.join(root,name)),fs.readFileSync(path.join(previous,name)),name);
});
