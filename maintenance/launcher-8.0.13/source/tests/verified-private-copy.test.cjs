'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
for(const kind of ['forza','arena'])test(kind+' validates and retains every private base file after Steam updates without touching user settings',async t=>{
 const api=require('../lib/'+kind+'-package.cjs'),root=fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-retained-'+kind+'-'));t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
 const directory=path.join(root,'package'),source=path.join(root,'steam'),dataDirectory=path.join(root,'data');const put=(file,bytes)=>{fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,bytes);};
 const manifest={schemaVersion:1,type:api.TYPE,version:'0.1.0',platform:'win32-x64',steam:{appId:api.APP_ID,buildId:'123'},files:[],baseFiles:[]};
 const required=api.REQUIRED||['bootstrap/TikMnG.Arena.Startup.exe','support/Mods/TikMnG.CanEmAll.dll','support/version.dll','runtime/host/fxr/6.0.36/hostfxr.dll','bridge/index.cjs','bridge/runtime/node.exe','catalog/gifts.json','defaults/game-settings.json'];
 for(const name of required){const bytes=Buffer.from(name.endsWith('.json')?'{}':'owned support '+name);put(path.join(directory,name),bytes);manifest.files.push({path:name,bytes:bytes.length,sha256:sha(bytes)});}
 const base=[api.EXECUTABLE,'GameAssembly.dll','UnityPlayer.dll'];if(kind==='forza')base.push('iracing-arcade_Data/il2cpp_data/Metadata/global-metadata.dat');
 for(const name of base){const bytes=Buffer.from('Steam synthetic '+name);put(path.join(source,name),bytes);manifest.baseFiles.push({path:name,bytes:bytes.length,sha256:sha(bytes)});}
 put(path.join(directory,'manifest.json'),JSON.stringify(manifest));const steam={directory:source,buildId:'123'},options={directory,dataDirectory,steam};
 const first=await api.prepareLaunch(options),native=path.join(first.game,'GameAssembly.dll'),bytes=fs.readFileSync(native);const settings=path.join(first.game,'control/user.json');put(settings,'USER RULES');put(path.join(source,'GameAssembly.dll'),'NEW STEAM');
 const changed={...options,steam:{...steam,buildId:'124'}},kept=await api.prepareLaunch(changed);assert.equal(kept.preservedBase,true);assert.equal(kept.copiedBytes,0);assert.deepEqual(fs.readFileSync(native),bytes);assert.equal(fs.readFileSync(settings,'utf8'),'USER RULES');
 put(native,'DAMAGED');await assert.rejects(api.prepareLaunch(changed),/desteklenmiyor/);
});
