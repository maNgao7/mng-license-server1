'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), os=require('node:os');
const market=require('../lib/market-package.cjs');
test('Market manifest permits only owned support and rejects Steam binaries, private data and unsafe paths',()=>{
 for(const name of ['support/LastCallMarket.exe','support/UnityPlayer.dll','support/LastCallMarket_Data/Managed/LastCall.dll','support/control/state.json','support/.env','support/../private.txt','support/unknown.dll'])assert.throws(()=>market.allowedFile(name),name);
 for(const name of ['support/TikMnGLauncher/owner.cjs','support/TikMnGAssets/korku-seansi-menu-v1.png','support/BepInEx/plugins/TikMnGMarket/TikMnGAssets/gift-guide.png'])assert.equal(market.allowedFile(name),name);
});
test('Market accepts only verified current Steam policy and keeps runtime settings outside the package',()=>{
 assert.equal(market.APP_ID,'5603940');assert.equal(market.NATIVE_COMPATIBILITY.steamBuildId,'27201904');
 assert.equal(market.compatibilityStatus().verified,true);
 assert.equal(market.compatibilityStatus({}).verified,false);
 assert.deepEqual(market.PRESERVED_PATHS,['game']);
 assert.equal(market.matchingProcesses([{ProcessId:123,ExecutablePath:'C:\\game\\LastCallMarket.exe'}],'c:\\GAME\\LastCallMarket.exe')[0],123);
 assert.throws(()=>market.matchingProcesses([{ProcessId:123,ExecutablePath:null}],'c:\\game\\LastCallMarket.exe'));
 const env=market.executableEnvironment({MARKET_QA:'1',NODE_OPTIONS:'bad',MNG_SHARED_LIVE_TOKEN:'private',PATH:'safe'});
 assert.deepEqual(env,{PATH:'safe'});
});
test('fresh voice selections seed once and preserve user modifications across restart',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-market-seed-'));
 t.after(()=>{assert.equal(path.dirname(dir),path.resolve(os.tmpdir()));assert.ok(path.basename(dir).startsWith('tikmng-market-seed-'));fs.rmSync(dir,{recursive:true,force:true});});
 // Source under test is the exact owner included in the verified mod ZIP.
 const ownerPath=process.env.TIKMNG_MARKET_OWNER || path.resolve(process.env.TIKMNG_TEST_WORKSPACE || path.join(__dirname,'../../../../'),'apps/last-call-market/distribution/owner.cjs');
 const {seedVoices}=require(ownerPath);
 const source=path.join(dir,'source'), data=path.join(dir,'data');
 for(const channel of ['story-voice','announcer-voice']){
  const from=path.join(source,channel);fs.mkdirSync(from,{recursive:true});
  fs.writeFileSync(path.join(from,'a.wav'),'wave');fs.writeFileSync(path.join(from,'selected.json'),JSON.stringify({schemaVersion:1,clips:{intro:'a.wav'}}));
 }
 seedVoices(source,data);
 for(const channel of ['story-voice','announcer-voice']){
  const chosen=path.join(data,channel,'selected.json');fs.writeFileSync(chosen,'user choice, even malformed, remains authoritative');
  const before=fs.readFileSync(chosen);seedVoices(source,data);assert.deepEqual(fs.readFileSync(chosen),before);
 }
});

test('Steam update keeps verified private Market files including the patched window setting and user actions',async t=>{
 const crypto=require('node:crypto'),sha=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-market-retained-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const directory=path.join(root,'mod'),source=path.join(root,'steam');const put=(name,bytes)=>{fs.mkdirSync(path.dirname(name),{recursive:true});fs.writeFileSync(name,bytes);};
 const proof=structuredClone(market.NATIVE_COMPATIBILITY);proof.steamBuildId='99999990';proof.evidence='Synthetic fixture only; no native certification';proof.windowPatch.offset=2;
 const manifest={schemaVersion:1,type:market.TYPE,version:'0.1.2',platform:'win32-x64',steam:{appId:market.APP_ID,buildId:proof.steamBuildId},files:[],baseFiles:[]};
 for(const name of [...market.REQUIRED,'licenses/notice.txt','provenance/source.txt']){const bytes=Buffer.from('owned runtime '+name);put(path.join(directory,name),bytes);manifest.files.push({path:name,bytes:bytes.length,sha256:sha(bytes)});}
 for(const name of market.REQUIRED_BASE){const bytes=name===proof.windowPatch.path?Buffer.from([8,7,0,6,5]):Buffer.from('Steam fixture '+name);put(path.join(source,name),bytes);manifest.baseFiles.push({path:name,bytes:bytes.length,sha256:sha(bytes)});if(Object.hasOwn(proof.nativeHashes,name))proof.nativeHashes[name]=sha(bytes);if(name===proof.windowPatch.path){proof.windowPatch.originalSha256=sha(bytes);bytes[2]=1;proof.windowPatch.patchedSha256=sha(bytes);}}
 manifest.windowPatch=proof.windowPatch;put(path.join(directory,'manifest.json'),JSON.stringify(manifest));const steam={directory:source,buildId:proof.steamBuildId};
 const first=await market.prepareLaunch({directory,steam,compatibility:proof});const actions=path.join(first.game,'control/actions.json');put(actions,'USER RULES');
 const native=path.join(first.game,'UnityPlayer.dll'),before=fs.readFileSync(native);put(path.join(source,'UnityPlayer.dll'),'NEW STEAM');
 const changed={...steam,buildId:'99999991'},kept=await market.prepareLaunch({directory,steam:changed,compatibility:proof});assert.equal(kept.preservedBase,true);assert.equal(kept.copiedBytes,0);assert.deepEqual(fs.readFileSync(native),before);assert.equal(fs.readFileSync(actions,'utf8'),'USER RULES');
 put(native,'DAMAGED');await assert.rejects(market.prepareLaunch({directory,steam:changed,compatibility:proof}),/desteklenmiyor/);
});
