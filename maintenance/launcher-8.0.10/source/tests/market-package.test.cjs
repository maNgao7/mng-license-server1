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
