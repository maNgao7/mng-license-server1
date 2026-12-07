'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const sha=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const current='dc29a02700696635ad5aea932f9997d45aab3537a568660d09749ad508be4d96';
const pinned='9132d5631f59661f8bde912d6b1e5b9788c24fd7031bb1aa81d16b298b293e67';
test('build 27136968 uses an authenticated delta to the existing native pin, preserving previous demo support',()=>{
 const patch=path.join(root,'runtime/native-patch');
 const manifest=JSON.parse(fs.readFileSync(path.join(patch,'manifest.json')));
 assert.equal(manifest.version,'0.1.6');
 assert.equal(manifest.nativeHash,pinned);
 assert.equal(require('../src/runtime-paths.cjs').HASH,pinned);
 assert.equal(manifest.compatibility.filter(item=>item.sourceHash===current).length,1);
 const item=manifest.compatibility.find(item=>item.sourceHash===current);
 assert.equal(sha(path.join(patch,item.file)),item.sha256);
 assert.ok(manifest.compatibility.some(item=>item.sourceHash==='fe6f213d0f8eabc4674f9160fcee128f448727c255a8ed8a1a029b5a58d782ed'));
 const worker=fs.readFileSync(path.join(root,'tools/spectator-worker.py'),'utf8');
 assert.ok(worker.includes("EXPECTED='"+pinned+"'"));
});
test('compatibility addition leaves all production JavaScript, native worker and existing patch payloads unchanged',()=>{
 const workspace=process.env.TIKMNG_RING_QA_WORKSPACE;
 assert.ok(workspace,'Read-only reference workspace must be explicit');
 const baseline=path.join(workspace,'work/snake-video-launcher-7034/maintenance/ring-0.1.5/package/game/Ring/resources/app');
 for(const folder of ['src','tools','assets','broadcast','desktop','spectator','native-hud']){
  const scan=dir=>{for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
   const file=path.join(dir,entry.name);
   if(entry.isDirectory())scan(file);
   else {const relative=path.relative(baseline,file);assert.equal(sha(path.join(root,relative)),sha(file),relative);}
  }};
  scan(path.join(baseline,folder));
 }
 for(const relative of ['main.cjs','preload.cjs'])assert.equal(sha(path.join(root,relative)),sha(path.join(baseline,relative)),relative);
 const manifest=JSON.parse(fs.readFileSync(path.join(root,'runtime/native-patch/manifest.json')));
 for(const entry of manifest.files)assert.equal(sha(path.join(root,'runtime/native-patch',entry.path)),entry.sha256,entry.path);
});
