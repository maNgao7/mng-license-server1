'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path');
const root=path.resolve(__dirname,'..');
const previous=process.env.TIKMNG_LAUNCHER_BASELINE || 'D:/TikMnG-Korku-Release-20261207/repository/maintenance/launcher-8.0.10/source';
const read=(dir,file)=>JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'));
test('8.0.11 preserves every locked dependency from published 8.0.10',()=>{
 const pkg=read(root,'package.json'), old=read(previous,'package.json');
 const lock=read(root,'package-lock.json'), prior=read(previous,'package-lock.json');
 assert.deepEqual([pkg.version,lock.version,lock.packages[''].version],['8.0.11','8.0.11','8.0.11']);
 assert.deepEqual(pkg.dependencies,old.dependencies); assert.deepEqual(pkg.devDependencies,old.devDependencies);
 lock.version=prior.version; lock.packages[''].version=prior.packages[''].version; assert.deepEqual(lock,prior);
 assert.equal(pkg.build.electronVersion,'31.7.7');
});
test('hotfix leaves all unrelated game definitions and existing announcement identities unchanged',()=>{
 const current=read(root,'lib/published-games.json'), old=read(previous,'lib/published-games.json');
 const changed=new Set(['korku-seansi','profile-duel','profile-contest','vs','puanlama']);
 assert.deepEqual(current.games.filter(x=>!changed.has(x.id)),old.games.filter(x=>!changed.has(x.id)));
 assert.deepEqual(current.games.map(g=>[g.id,g.announcement]),old.games.map(g=>[g.id,g.announcement]));
});
test('Korku preserves every unrelated Launcher, widget and media file byte for byte',()=>{
 const allowed=new Set(['lib/market-package.cjs','lib/market-policy.json','lib/game-resources.json','main.js','lib/platform.cjs','lib/published-games.json','lib/catalog-defaults.json','renderer/workspace.js','lib/portrait-engine.cjs','lib/widget-portraits.cjs']);
 const files=['main.js','preload.js','license-server.txt'];
 const walk=rel=>{for(const e of fs.readdirSync(path.join(previous,rel),{withFileTypes:true})){
   const name=rel+'/'+e.name; if(e.isDirectory())walk(name);else if(e.isFile())files.push(name);
 }}; walk('lib');walk('renderer');
 for(const name of files.filter(x=>!allowed.has(x)))assert.deepEqual(fs.readFileSync(path.join(root,name)),fs.readFileSync(path.join(previous,name)),name);
});
