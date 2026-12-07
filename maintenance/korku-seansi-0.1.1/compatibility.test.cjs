'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),vm=require('node:vm'),{createRequire}=require('node:module');
const root=path.resolve(__dirname,'../launcher-8.0.9/source'),file=root+'/lib/market-package.cjs';
const box={module:{exports:{}},require:createRequire(file),__dirname:path.dirname(file),Buffer,process,URL,AbortController,setTimeout,clearTimeout,setInterval,clearInterval};
vm.runInNewContext(fs.readFileSync(file,'utf8')+'\nmodule.exports.readManifest=readManifest;module.exports.resolveCompatibility=resolveCompatibility;',box,{filename:file});
const api=box.module.exports;
const source=JSON.parse(fs.readFileSync(path.join(__dirname,'package-manifest.json')));
async function fixture(t,change){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-market-proof-'));t.after(()=>{assert.equal(path.dirname(dir),path.resolve(os.tmpdir()));assert.ok(path.basename(dir).startsWith('tikmng-market-proof-'));fs.rmSync(dir,{recursive:true,force:true});});const value=structuredClone(source);change(value);fs.writeFileSync(dir+'/manifest.json',JSON.stringify(value));return dir;}
test('authenticated package owns its native version proof, including a future reviewed demo build',async t=>{
 const dir=await fixture(t,m=>{m.steam.buildId=m.nativeCompatibility.steamBuildId='99999999';});
 const parsed=api.readManifest(dir),proof=api.resolveCompatibility(parsed);
 assert.equal(proof.steamBuildId,'99999999');assert.equal(api.NATIVE_COMPATIBILITY.steamBuildId,'27201904');
});
test('native proof rejects mismatched native pin, DLL, window, build and missing evidence',async t=>{
 for(const mutate of [m=>m.nativeCompatibility.steamBuildId='9999',m=>m.nativeCompatibility.nativeHashes['UnityPlayer.dll']='a'.repeat(64),m=>m.nativeCompatibility.modSha256='a'.repeat(64),m=>m.nativeCompatibility.windowPatch={...m.nativeCompatibility.windowPatch,offset:0},m=>m.nativeCompatibility.evidence='',m=>m.nativeCompatibility.nativeHashes['../bad']='a'.repeat(64)]){
  const dir=await fixture(t,mutate);assert.throws(()=>api.readManifest(dir));
 }
});
test('legacy package cannot silently use a different embedded native compatibility proof',async t=>{
 const dir=await fixture(t,m=>{delete m.nativeCompatibility;m.steam.buildId='27181954';});const parsed=api.readManifest(dir);assert.throws(()=>api.resolveCompatibility(parsed));
});
