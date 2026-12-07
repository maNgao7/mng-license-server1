'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {waitForReady}=require('../lib/market-package.cjs');
function fixture(t){
 const game=fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-market-ready-'));fs.mkdirSync(path.join(game,'control'));
 t.after(()=>{assert.equal(path.dirname(game),path.resolve(os.tmpdir()));assert.ok(path.basename(game).startsWith('tikmng-market-ready-'));fs.rmSync(game,{recursive:true,force:true});});
 const startedAt=Date.now()-10,executable=path.join(game,'LastCallMarket.exe');
 const write=(name,value)=>fs.writeFileSync(path.join(game,'control',name),JSON.stringify(value));
 const fresh=()=>({schema:1,at:Date.now(),ownerPid:30,gamePid:40,error:''});
 write('state.json',{ready:true,at:new Date().toISOString()});write('diagnostics.json',{at:new Date().toISOString()});
 return {game,write,fresh,run:()=>waitForReady({game,executable,startedAt,child:{pid:30,exitCode:null,signalCode:null},session:{closed:false},readProcesses:async()=>[{ProcessId:40,ExecutablePath:executable}],timeoutMs:1000})};
}
for(const scenario of ['old failed launch','different owner','future timestamp'])test('readiness ignores '+scenario+' and accepts the current owner',async t=>{
 const f=fixture(t),old={...f.fresh(),error:'TikTok yayınına bağlanılamadı. 2 saniye sonra yeniden denenecek.'};
 if(scenario==='old failed launch')old.at-=42*60*1000;
 if(scenario==='different owner')old.ownerPid=31;
 if(scenario==='future timestamp')old.at+=60000;
 f.write('market-owner-ready.json',old);
 const timer=setTimeout(()=>f.write('market-owner-ready.json',f.fresh()),25);t.after(()=>clearTimeout(timer));
 assert.equal(await f.run(),40);
});
test('a fresh durable error from the current owner still fails visibly',async t=>{
 const f=fixture(t);f.write('market-owner-ready.json',{...f.fresh(),error:'Settings storage failed'});
 await assert.rejects(f.run(),/Market bridge: Settings storage failed/);
});
test('a stale successful heartbeat cannot adopt the current game',async t=>{
 const f=fixture(t);f.write('market-owner-ready.json',{...f.fresh(),ownerPid:31});
 const timer=setTimeout(()=>f.write('market-owner-ready.json',f.fresh()),25);t.after(()=>clearTimeout(timer));
 const started=Date.now();assert.equal(await f.run(),40);assert.ok(Date.now()-started>=25);
});
