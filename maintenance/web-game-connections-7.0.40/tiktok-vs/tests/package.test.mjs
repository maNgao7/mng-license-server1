import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
const release=new URL('../../release/',import.meta.url);
const manifest=JSON.parse(fs.readFileSync(new URL('tiktok-vs-7.0.4-sharedruntime.manifest.json',release)));
test('7.0.4 archive hash/bytes, every extracted entry and clean package marker match manifest',async()=>{
  const file=new URL(manifest.file,release),hash=crypto.createHash('sha256');
  for await(const chunk of fs.createReadStream(file))hash.update(chunk);
  assert.equal(hash.digest('hex'),manifest.sha256);assert.equal(fs.statSync(file).size,manifest.bytes);
  assert.equal(manifest.version,'7.0.4');assert.deepEqual(manifest.gameIds,['vs','puanlama']);
  for(const item of manifest.files){
    assert.ok(!/^(?:tests\/|\.avatar-cache\/|\.coin-data.json$|\.gift-slots.json$|\.gift-catalog.json$)/.test(item.path));
    const bytes=fs.readFileSync(path.join(manifest.runtimeRoot,item.path));
    assert.equal(bytes.length,item.bytes,item.path);
    assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),item.sha256,item.path);
  }
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(manifest.runtimeRoot,'.tikmng-package.json'))),{id:'tiktok-vs',version:'7.0.4'});
});
test('packaged HTML scripts parse and all 905 catalog gift images exist',()=>{
  const root=manifest.runtimeRoot;
  for(const name of ['index.html','widget.html','widget-vs.html','widget-vs-winners.html','widget-leaderboard.html']){
    const html=fs.readFileSync(path.join(root,'public',name),'utf8');
    for(const match of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi))new vm.Script(match[1],{filename:name});
  }
  const catalog=JSON.parse(fs.readFileSync(path.join(root,'public/assets/gift-images/katalog_tam.json')));
  assert.equal(catalog.length,905);
  for(const item of catalog)assert.ok(fs.existsSync(path.join(root,'public/assets/gift-images',item.file)),item.file);
});
