'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),source=path.join(root,'assets/sounds');
const expected=['memati-elma','allah-kurtarsin','chicken-tree-screaming','oh-my-god-wow','dababy-lets-go','hog-rider','mlg-air-horn','benekli-ayhan-2021','metal-pipe','mario-jump','laughing-dog-meme','clash-royale','abbas-buyusu','yetersiz-bakiye-iett','original03','original04','original05'];
const catalog=JSON.parse(fs.readFileSync(path.join(source,'catalog.json'),'utf8'));
const digest=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
test('all selected sounds have verified playable PCM assets and unchanged natural durations',()=>{
 assert.deepEqual(catalog.sounds.map(x=>x.id),expected);assert.equal(catalog.assetGain,1);assert.equal(catalog.runtimeGainAppliedToAssets,false);
 for(const sound of catalog.sounds){
  assert.equal(sound.file,sound.id+'.wav');const bytes=fs.readFileSync(path.join(source,sound.file));
  assert.equal(digest(bytes),sound.assetSha256,sound.id);assert.equal(bytes.toString('ascii',0,4),'RIFF');assert.equal(bytes.toString('ascii',8,12),'WAVE');
  let format,data;for(let p=12;p+8<=bytes.length;){const tag=bytes.toString('ascii',p,p+4),length=bytes.readUInt32LE(p+4);assert.ok(p+8+length<=bytes.length);if(tag==='fmt ')format=bytes.subarray(p+8,p+8+length);if(tag==='data')data=bytes.subarray(p+8,p+8+length);p+=8+length+(length%2);}
  assert.ok(format&&data);assert.equal(format.readUInt16LE(0),1);assert.equal(format.readUInt16LE(2),1);assert.equal(format.readUInt32LE(4),44100);assert.equal(format.readUInt16LE(14),16);
  assert.ok(Math.abs(data.length/88200-sound.seconds)<.0001,sound.id);assert.ok(sound.seconds>0&&sound.seconds<=120);assert.ok(data.some(x=>x!==0),sound.id+' is silent');
 }
});
test('private preview contains the exact verified selected sound package',()=>{
 const preview=path.resolve(root,'../../outputs/last-call-market-preview-0.1.0/game/BepInEx/plugins/TikMnGMarket/TikMnGAssets/sounds');
 assert.equal(digest(fs.readFileSync(path.join(preview,'catalog.json'))),digest(fs.readFileSync(path.join(source,'catalog.json'))));
 for(const sound of catalog.sounds)assert.equal(digest(fs.readFileSync(path.join(preview,sound.file))),sound.assetSha256,sound.id);
});
