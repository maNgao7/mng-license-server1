'use strict';const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');const {prepareVoicePrivateBase}=require('../lib/voice-private-base.cjs');
const put=(p,s)=>{fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,s);};
test('voice-driving private base stays fixed after Steam updates, excludes tokens and preserves user rules',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-voice-base-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));const gameDirectory=path.join(root,'Steam'),dataDirectory=path.join(root,'profile');
 for(const name of ['CAAAHR.exe','UnityPlayer.dll','CAAAHR_Data/Managed/Assembly-CSharp.dll','MonoBleedingEdge/runtime.dll'])put(path.join(gameDirectory,name),'ORIGINAL '+name);
 put(path.join(gameDirectory,'BepInEx/config/TikMnG.LocalConnection.token'),'PRIVATE TOKEN');put(path.join(gameDirectory,'Player.log'),'PRIVATE LOG');put(path.join(dataDirectory,'settings.json'),'USER RULES');
 const options={gameDirectory,dataDirectory};const copy=await prepareVoicePrivateBase(options);assert.equal(fs.existsSync(path.join(copy,'BepInEx')),false);assert.equal(fs.existsSync(path.join(copy,'Player.log')),false);assert.equal(fs.readFileSync(path.join(dataDirectory,'settings.json'),'utf8'),'USER RULES');
 put(path.join(gameDirectory,'CAAAHR.exe'),'NEW STEAM');assert.equal(await prepareVoicePrivateBase(options),copy);assert.equal(await prepareVoicePrivateBase({dataDirectory}),copy);assert.equal(fs.readFileSync(path.join(copy,'CAAAHR.exe'),'utf8'),'ORIGINAL CAAAHR.exe');
 put(path.join(copy,'CAAAHR.exe'),'DAMAGED');await assert.rejects(prepareVoicePrivateBase(options),/bozuk/);assert.equal(fs.readFileSync(path.join(gameDirectory,'CAAAHR.exe'),'utf8'),'NEW STEAM');
});
test('voice-driving does not adopt unknown private folders or a modified receipt',async t=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-voice-receipt-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));const gameDirectory=path.join(root,'Steam'),dataDirectory=path.join(root,'profile');for(const name of ['CAAAHR.exe','UnityPlayer.dll'])put(path.join(gameDirectory,name),'BASE');
 const options={gameDirectory,dataDirectory};await prepareVoicePrivateBase(options);const p=path.join(dataDirectory,'steam-base-proof.json'),proof=JSON.parse(fs.readFileSync(p));proof.value.files=[];fs.writeFileSync(p,JSON.stringify(proof));await assert.rejects(prepareVoicePrivateBase(options),/doğrulanamadı/);
});
