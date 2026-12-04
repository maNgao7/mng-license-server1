'use strict';
// Run only against Main's already launched isolated CARROT_QA=1 preview.
// Does not launch/kill a process, change bindings or connect to LIVE.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||''),phase=process.argv[3];
assert.ok(['baseline','updated'].includes(phase));
assert.ok(root.includes('carrot-planet-preview-0.1.0'+path.sep+'qa'+path.sep+'speed-')||root.includes('carrot-planet-current-steam-qa-20261204'));
const control=process.env.CARROT_QA_CONTROL?path.resolve(process.env.CARROT_QA_CONTROL):path.resolve(__dirname,'../../../outputs/carrot-planet-preview-0.1.0/game/control');
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),run=crypto.randomUUID();
let last;
function read(){try{last=JSON.parse(fs.readFileSync(path.join(control,'state.json'),'utf8'))}catch{}return last}
function send(Action,Amount=1,id=crypto.randomUUID()){
 const file=path.join(control,'inbox',crypto.createHash('sha256').update(run+id).digest('hex')+'.json');
 fs.writeFileSync(file+'.tmp',JSON.stringify({Id:run+id,Action,Amount}));fs.renameSync(file+'.tmp',file);return id;
}
async function until(fn,timeout=45000){const end=Date.now()+timeout;while(Date.now()<end){const s=read();if(s&&fn(s))return s;await sleep(25)}throw Error('Native crop timeout: '+JSON.stringify({result:last?.result,error:last?.worldError,blocked:last?.checkpointBlocked}));}
async function measure(action,amount){
 const before=read(),id=crypto.randomUUID(),start=Date.now();send(action,amount,id);
 let first;const samples=[];
 const pending=action==='plant'?'pendingPlant':'pendingCollect';
 const done=await until(s=>{
  samples.push({ms:Date.now()-start,grown:s.grown,pending:s[pending],notices:s.actionNoticeCount});
  if(s[pending]>0&&!first)first=Date.now()-start;
  return s[pending]===0&&s.result===amount.toLocaleString('tr-TR')+(action==='plant'?' havuç eklendi.':' havuç silindi.');
 },60000);
 const duration=Date.now()-start;
 // Nearby native sector cleanup is a separate intentional <=15-carrot rule.
 const count=Math.abs(done.grown-before.grown),cleanup=(done.sectorAutoCollected||0)-(before.sectorAutoCollected||0);
 // Native exploding carrots can damage crops after a harvest without awarding
 // coins. Keep that gameplay separate from the command's completed remainder.
 assert.equal(done[pending],0);
 await sleep(1400);const replayBefore=read();send(action,amount,id);await sleep(650);
 assert.equal(read()[pending],0,'same native command ID must not queue a second crop job');
 assert.equal(read().bank,replayBefore.bank,'same native command ID must not sell another crop');
 assert.ok(read().grown<=replayBefore.grown,'same native command ID must not plant a second batch');
 return {action,amount,durationMs:duration,firstPendingMs:first,observedDelta:count,sectorCleanup:cleanup,replayIgnored:true,samples};
}
(async()=>{
 await until(s=>s.ready&&Date.parse(s.checkedAt)>Date.now()-2000);
 if(read().inWorld&&(read().pendingPlant||read().pendingCollect)){
  send('quit');await until(s=>!s.inWorld,30000);
 }
 if(!read().inWorld){send('new');await until(s=>s.inWorld&&s.worldReady,60000)}
 assert.equal(read().pendingPlant,0,'benchmark needs an isolated world with no earlier planting');
 assert.equal(read().pendingCollect,0,'benchmark needs an isolated world with no earlier collection');
 send('qa_outside');await sleep(500);assert.ok(!read().checkpointBlocked&&!read().worldError);
 send('qa_pause',1);await sleep(300);
 const runs=[];
 for(let i=0;i<3;i++){
  send('qa_outside');await sleep(250);
  runs.push(await measure('collect',1000));runs.push(await measure('plant',1000));
 }
 send('qa_pause',0);
 const report={at:new Date().toISOString(),scope:'actual isolated native offline crop work; no LIVE',phase,runs,final:{grown:read().grown,pendingPlant:read().pendingPlant,pendingCollect:read().pendingCollect,worldError:read().worldError,blocked:read().checkpointBlocked}};
 fs.writeFileSync(path.join(root,phase+'-crop-speed.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify({...report,runs:runs.map(({samples,...row})=>row)}));
})().catch(e=>{fs.writeFileSync(path.join(root,phase+'-crop-error.json'),JSON.stringify({message:e.message,result:read()?.result}));console.error(e);process.exitCode=1});
