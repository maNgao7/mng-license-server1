'use strict';
// Explicit isolated native-QA acceptance, never pointed at the user's save.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const qa=path.resolve(process.argv[2]||'');assert.ok(qa.includes('outputs'+path.sep+'carrot-planet-current-steam-qa-'));
const session=JSON.parse(fs.readFileSync(path.join(qa,'session-final.json'),'utf8')),root=path.join(session.qaGame,'control');
const steamBuild=String(session.steamBuild||'27127388');
if(steamBuild==='27155743')assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(session.qaGame,'GameAssembly.dll'))).digest('hex'),'222060590ba62060f3f0f396b02cc887072727809bbfd2bd8523c5f1a83b6fa7');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));let last;
function read(){try{last=JSON.parse(fs.readFileSync(path.join(root,'state.json'),'utf8'))}catch{}return last}
function send(Action,Amount=1,id='round-'+crypto.randomUUID()){const f=path.join(root,'inbox',crypto.createHash('sha256').update(id).digest('hex')+'.json');fs.writeFileSync(f+'.tmp',JSON.stringify({Id:id,Action,Amount}));fs.renameSync(f+'.tmp',f);return id}
async function until(fn,ms=60000){const end=Date.now()+ms;while(Date.now()<end){const s=read();if(s&&fn(s))return s;await sleep(80)}throw Error('Native round condition timeout: '+JSON.stringify({result:last?.result,error:last?.worldError,phase:last?.roundState}))}
(async()=>{
 await until(s=>s.ready&&Date.parse(s.checkedAt)>Date.now()-2000);send('disconnect');send('qa_close_panel');
 if(process.argv[3]!=='resume'){
  assert.ok(!read().inWorld,'Launch the isolated QA game at its title screen; Session.Quit closes the application.');
  send('new');await until(s=>s.inWorld&&s.worldReady&&!s.checkpointBlocked);
 }else{assert.ok(read().worldReady&&read().inWorld&&!read().checkpointBlocked);assert.equal(read().pendingPlant,0);assert.equal(read().pendingCollect,0)}
 send('qa_outside');await sleep(500);
 const before=read(),id=send('collect',1000000),start=Date.now(),samples=[];let next=0,clean;
 if(process.argv[3]!=='resume')assert.equal(before.grown,1000000);else assert.ok(before.grown>0&&before.grown<=1000000);
 assert.equal(before.pendingPlant,0);
 while(Date.now()-start<360000){const s=read();assert.ok(!s.worldError&&!s.checkpointBlocked&&!s.demoEndVisible,JSON.stringify({error:s.worldError,blocked:s.checkpointBlocked,demo:s.demoEndVisible}));
  const row={ms:Date.now()-start,grown:s.grown,pending:s.pendingCollect,phase:s.roundState,countdown:s.roundCountdown,refill:s.roundRefillPhase,wins:s.roundWins,demo:s.demoEndVisible};
  if(samples.length===0||row.phase!==samples.at(-1).phase||row.countdown!==samples.at(-1).countdown||Date.now()-start>=next){samples.push(row);if(Date.now()-start>=next){console.log(JSON.stringify(row));next+=15000}}
  if(s.roundRefills>before.roundRefills&&s.worldReady&&!s.roundRefilling&&s.grown===1000000){clean=s;break}await sleep(100);
 }
 assert.ok(clean,'Fresh million round completed');assert.equal(clean.roundWins-before.roundWins,1);assert.ok(samples.some(s=>s.countdown>0),'Ten-second countdown observed');
 send('collect',1000000,id);await sleep(1500);const after=read();assert.equal(after.grown,1000000);assert.equal(after.pendingCollect,0);
 const result={at:new Date().toISOString(),steamBuild,scope:'current Steam build '+steamBuild+' isolated native full round',id,elapsedMs:Date.now()-start,winsAdded:1,grown:after.grown,bank:after.bank,roundWins:after.roundWins,pendingPlant:after.pendingPlant,pendingCollect:after.pendingCollect,replayIgnored:true,demoShown:false,samples};
 fs.writeFileSync(path.join(qa,'native-round-results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({...result,samples:samples.length}));
})().catch(e=>{fs.writeFileSync(path.join(qa,'native-round-error.json'),JSON.stringify({at:new Date().toISOString(),message:e.message}));console.error(e);process.exitCode=1});
