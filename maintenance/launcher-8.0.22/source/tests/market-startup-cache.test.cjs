'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm'),{createRequire}=require('node:module');
const source=path.resolve(__dirname,'../lib/market-package.cjs'),baseRequire=createRequire(source),download=baseRequire('./download.cjs');
const sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const evidence=path.resolve(__dirname,'../../../market-investigation/cache-tests');
function fixture(t){
 fs.mkdirSync(evidence,{recursive:true});const root=fs.mkdtempSync(path.join(evidence,'case-'));
 t.after(()=>{assert.equal(path.dirname(root),evidence);fs.rmSync(root,{recursive:true,force:true});});
 const hashes=[],box={module:{exports:{}},require:name=>name==='./download.cjs'?{...download,hashFile:async(file,signal)=>{hashes.push(file);return download.hashFile(file,signal);}}:baseRequire(name),__dirname:path.dirname(source),Buffer,process,URL,AbortController,setTimeout,clearTimeout,setInterval,clearInterval};
 vm.runInNewContext(fs.readFileSync(source,'utf8'),box,{filename:source});const api=box.module.exports;
 const directory=path.join(root,'mod'),steam={directory:path.join(root,'steam'),buildId:'99999990'};
 const put=(file,bytes)=>{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,bytes);};
 const proof=structuredClone(api.NATIVE_COMPATIBILITY);proof.steamBuildId=steam.buildId;proof.evidence='Synthetic cache fixture; no native certification';proof.windowPatch.offset=2;
 const manifest={schemaVersion:1,type:api.TYPE,version:'0.1.2',platform:'win32-x64',steam:{appId:api.APP_ID,buildId:steam.buildId},files:[],baseFiles:[]};
 for(const name of [...api.REQUIRED,'licenses/notice.txt','provenance/source.txt']){const bytes=Buffer.from('owned fixture '+name);put(path.join(directory,name),bytes);manifest.files.push({path:name,bytes:bytes.length,sha256:sha(bytes)});}
 for(const name of [...api.REQUIRED_BASE,'LastCallMarket_Data/level0']){const bytes=name===proof.windowPatch.path?Buffer.from([8,7,0,6,5]):Buffer.from('Steam fixture '+name);put(path.join(steam.directory,name),bytes);manifest.baseFiles.push({path:name,bytes:bytes.length,sha256:sha(bytes)});if(Object.hasOwn(proof.nativeHashes,name))proof.nativeHashes[name]=sha(bytes);if(name===proof.windowPatch.path){proof.windowPatch.originalSha256=sha(bytes);bytes[2]=1;proof.windowPatch.patchedSha256=sha(bytes);}}
 manifest.windowPatch=proof.windowPatch;manifest.nativeCompatibility={...proof,modSha256:manifest.files.find(item=>item.path==='support/BepInEx/plugins/TikMnGMarket/TikMnG.Market.dll').sha256};
 const writeManifest=()=>put(path.join(directory,'manifest.json'),JSON.stringify(manifest));writeManifest();
 const markerFile=path.join(directory,'game/.tikmng-steam-copy.json'),game=path.join(directory,'game');
 const prepare=(options={})=>api.prepareLaunch({directory,steam,...options});
 const marker=()=>JSON.parse(fs.readFileSync(markerFile));
 const sign=value=>{const key=fs.readFileSync(path.join(game,'.tikmng-runtime/verification-key'));return crypto.createHmac('sha256',key).update(JSON.stringify(value)).digest('hex');};
 const receipt=mutate=>{const value=marker();mutate(value.receipt.value);value.receipt.mac=sign(value.receipt.value);put(markerFile,JSON.stringify(value));};
 const mutateSameSize=file=>{const stamp=fs.statSync(file);const bytes=fs.readFileSync(file);bytes[0]^=1;put(file,bytes);fs.utimesSync(file,stamp.atime,stamp.mtime);};
 return {api,directory,game,steam,hashes,prepare,put,manifest,writeManifest,marker,markerFile,receipt,mutateSameSize};
}

test('warm prepare authenticates all identities without reading unchanged content; settings survive',async t=>{
 const f=fixture(t);await f.prepare();f.put(path.join(f.game,'control/actions.json'),'saved rules');f.put(path.join(f.game,'userdata/settings.json'),'saved settings');
 f.hashes.length=0;const phases=[];const result=await f.prepare({onProgress:p=>phases.push(p.phase)});
 assert.equal(f.hashes.length,0);assert.equal(result.cachedSupportFiles,f.manifest.files.filter(item=>item.path.startsWith('support/')).length);assert.equal(result.cachedFiles,f.manifest.baseFiles.length);
 assert.ok(phases.includes('package')&&phases.includes('base')&&phases.includes('support'));
 assert.equal(fs.readFileSync(path.join(f.game,'control/actions.json'),'utf8'),'saved rules');assert.equal(fs.readFileSync(path.join(f.game,'userdata/settings.json'),'utf8'),'saved settings');
});

test('owner reuses authenticated package receipts, while archive verification still hashes everything',async t=>{
 const f=fixture(t);await f.prepare();f.hashes.length=0;await f.api.verifyPackageDirectory(f.directory,{allowMutable:true});assert.equal(f.hashes.length,0);
 f.hashes.length=0;await assert.rejects(f.api.verifyPackageDirectory(f.directory),/unlisted/);
 // No mutable game folder: this is an actual archive-style verification.
 const archive=path.join(path.dirname(f.directory),'archive');fs.mkdirSync(archive);
 for(const item of [{path:'manifest.json'},...f.manifest.files]){const target=path.join(archive,item.path);fs.mkdirSync(path.dirname(target),{recursive:true});fs.copyFileSync(path.join(f.directory,item.path),target);}
 f.hashes.length=0;await f.api.verifyPackageDirectory(archive);assert.equal(f.hashes.length,f.manifest.files.length);
});

test('same-size support tampering with restored mtime is detected and repaired',async t=>{
 const f=fixture(t);await f.prepare();const file=path.join(f.game,'TikMnGLauncher/owner.cjs'),before=fs.readFileSync(file);f.mutateSameSize(file);f.hashes.length=0;
 const result=await f.prepare();assert.equal(result.hashedSupportFiles,1);assert.deepEqual(fs.readFileSync(file),before);assert.ok(f.hashes.includes(file));
});

test('owner rejects same-size package tampering despite a valid older HMAC receipt',async t=>{
 const f=fixture(t);await f.prepare();f.mutateSameSize(path.join(f.directory,'support/TikMnGLauncher/owner.cjs'));
 await assert.rejects(f.api.verifyPackageDirectory(f.directory,{allowMutable:true}),/integrity/);
});

test('missing key and forged receipts never authorize a content-cache hit or write an owner key',async t=>{
 const f=fixture(t);await f.prepare();const file=path.join(f.game,'.tikmng-runtime/verification-key');fs.unlinkSync(file);f.hashes.length=0;
 await f.api.verifyPackageDirectory(f.directory,{allowMutable:true});assert.equal(f.hashes.length,f.manifest.files.length);assert.equal(fs.existsSync(file),false);
 await f.prepare();const marker=f.marker();marker.receipt.mac='0'.repeat(64);f.put(f.markerFile,JSON.stringify(marker));f.hashes.length=0;
 await f.api.verifyPackageDirectory(f.directory,{allowMutable:true});assert.equal(f.hashes.length,f.manifest.files.length);
});

test('legacy receipts acquire target receipts only after full support verification',async t=>{
 const f=fixture(t);await f.prepare();f.receipt(value=>delete value.supportTargets);f.hashes.length=0;const first=await f.prepare();
 assert.equal(first.cachedSupportFiles,0);assert.equal(first.hashedSupportFiles,f.manifest.files.filter(item=>item.path.startsWith('support/')).length);
 f.hashes.length=0;await f.prepare();assert.equal(f.hashes.length,0);
});

test('changed package index invalidates package and support receipts and installs the new bytes',async t=>{
 const f=fixture(t);await f.prepare();const name='support/TikMnGLauncher/owner.cjs',item=f.manifest.files.find(item=>item.path===name),bytes=Buffer.from('reviewed update');f.put(path.join(f.directory,name),bytes);item.bytes=bytes.length;item.sha256=sha(bytes);f.manifest.version='0.1.3';f.writeManifest();
 f.hashes.length=0;const result=await f.prepare();assert.equal(result.cachedSupportFiles,0);assert.equal(fs.readFileSync(path.join(f.game,name.slice(8)),'utf8'),'reviewed update');assert.ok(f.hashes.includes(path.join(f.directory,name)));
});

test('Steam update retains authenticated unchanged private files without GB rehashing',async t=>{
 const f=fixture(t);await f.prepare();f.put(path.join(f.steam.directory,'UnityPlayer.dll'),'new Steam bytes');f.hashes.length=0;
 const result=await f.prepare({steam:{...f.steam,buildId:'99999991'}});assert.equal(result.preservedBase,true);assert.equal(result.hashedPrivateFiles,0);assert.equal(f.hashes.length,0);
});

test('Steam update rehashes changed identities and refuses corrupt native or window bytes',async t=>{
 const f=fixture(t);await f.prepare();const file=path.join(f.game,'UnityPlayer.dll'),before=fs.readFileSync(file);f.put(file,before);f.hashes.length=0;
 const steam={...f.steam,buildId:'99999991'},valid=await f.prepare({steam});assert.equal(valid.hashedPrivateFiles,1);assert.ok(f.hashes.includes(file));
 f.mutateSameSize(path.join(steam.directory,'LastCallMarket_Data/level0'));
 for(const name of ['UnityPlayer.dll',f.manifest.windowPatch.path]){const target=path.join(f.game,name),saved=fs.readFileSync(target);f.mutateSameSize(target);await assert.rejects(f.prepare({steam}),/desteklenmiyor/);f.put(target,saved);}
});

test('source corruption or removal preserves a verified copy; repair still requires valid source files',async t=>{
 const f=fixture(t);await f.prepare();
 const original=path.join(f.steam.directory,'UnityPlayer.dll');
 f.mutateSameSize(original);
 assert.equal((await f.prepare()).preservedBase,true);
 const noDemo=await f.prepare({steam:null});
 assert.equal(noDemo.preservedBase,true);assert.equal(noDemo.hashedPrivateFiles,0);assert.equal(noDemo.copiedBytes,0);
 assert.equal((await f.prepare({steam:{get directory(){throw new Error('Steam must not be consulted');}}})).preservedBase,true);
 f.mutateSameSize(path.join(f.game,'UnityPlayer.dll'));
 await assert.rejects(f.prepare({steam:null}),/İlk kurulum veya onarım/);
 await assert.rejects(f.prepare(),/integrity/);
 const fresh=fixture(t);await assert.rejects(fresh.prepare({steam:null}),/İlk kurulum veya onarım/);const drift={steam:{...fresh.steam,buildId:'99999991'}};
 const managed=path.join(fresh.steam.directory,'LastCallMarket_Data/Managed/LastCall.dll');
 const originalBytes=fs.readFileSync(managed);fresh.mutateSameSize(managed);
 await assert.rejects(fresh.prepare(drift),/LastCall\.dll/);assert.equal(fs.existsSync(fresh.markerFile),false);
 fresh.put(managed,originalBytes);assert.ok((await fresh.prepare(drift)).copiedBytes>0);
});

test('unlisted files and hardlinks remain forbidden on warm owner verification',async t=>{
 const f=fixture(t);await f.prepare();const extra=path.join(f.directory,'support/unlisted.txt');f.put(extra,'unexpected');await assert.rejects(f.api.verifyPackageDirectory(f.directory,{allowMutable:true}),/unlisted/);fs.unlinkSync(extra);
 const owner=path.join(f.directory,'support/TikMnGLauncher/owner.cjs');fs.linkSync(owner,path.join(path.dirname(f.directory),'linked-owner'));await assert.rejects(f.api.verifyPackageDirectory(f.directory,{allowMutable:true}),/unlinked/);
});

test('cancelled support batches leave an incomplete marker and retry preserves saved actions',async t=>{
 const f=fixture(t);await f.prepare();f.put(path.join(f.game,'control/actions.json'),'keep me');const controller=new AbortController();
 await assert.rejects(f.prepare({signal:controller.signal,onProgress:p=>{if(p.phase==='support')controller.abort();}}),/abort/i);assert.equal(f.marker().complete,false);
 const result=await f.prepare({steam:{...f.steam,buildId:'99999991'}});assert.equal(result.preservedBase,true);assert.ok(result.hashedPrivateFiles>0);assert.equal(f.marker().complete,true);assert.equal(fs.readFileSync(path.join(f.game,'control/actions.json'),'utf8'),'keep me');
});
