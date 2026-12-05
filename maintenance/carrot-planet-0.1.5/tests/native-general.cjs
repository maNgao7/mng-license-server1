'use strict';
// Isolated current-build acceptance through the product's QA control protocol.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const qa=path.resolve(process.argv[2]||'');assert.ok(qa.includes('outputs'+path.sep+'carrot-planet-current-steam-qa-'));
const session=JSON.parse(fs.readFileSync(path.join(qa,'session-final.json'),'utf8'));
const steamBuild=String(session.steamBuild||'27127388');
if(steamBuild==='27155743'){
 const nativeHash=crypto.createHash('sha256').update(fs.readFileSync(path.join(session.qaGame,'GameAssembly.dll'))).digest('hex');
 assert.equal(nativeHash,'222060590ba62060f3f0f396b02cc887072727809bbfd2bd8523c5f1a83b6fa7','Current Steam compatibility fixture must be exact');
}
const control=path.join(session.qaGame,'control'),journal=path.join(session.data,'slot1/tikmng-work-v1.json');
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),results=[];let last;
function read(){try{last=JSON.parse(fs.readFileSync(path.join(control,'state.json'),'utf8'))}catch{}return last}
async function until(fn,timeout=25000){const end=Date.now()+timeout;while(Date.now()<end){const s=read();if(s&&fn(s))return s;await sleep(35)}throw Error('Native condition timeout: '+JSON.stringify({result:read()?.result,error:read()?.worldError,blocked:read()?.checkpointBlocked}));}
function send(Action,Amount=1,extra={},id='accept-'+crypto.randomUUID()){
 const f=path.join(control,'inbox',crypto.createHash('sha256').update(id).digest('hex')+'.json');
 fs.writeFileSync(f+'.tmp',JSON.stringify({Id:id,Action,Amount,Sender:'Yerel Test',SenderHandle:'offline_qa',Source:'gift',GiftName:'Yerel test',GiftId:'5655',GiftCount:1,Triggers:1,...extra}));fs.renameSync(f+'.tmp',f);return id;
}
async function accepted(action,amount,extra={}){const id=send(action,amount,extra);await until(()=>{try{return JSON.parse(fs.readFileSync(journal,'utf8')).Receipts.includes(id)}catch{return false}});return id}
function record(action,details){results.push({action,passed:true,...details});fs.writeFileSync(path.join(qa,'native-general-results.json'),JSON.stringify({at:new Date().toISOString(),steamBuild,scope:'13 local native QA actions on Steam demo build '+steamBuild+'; not purchased gifts',results},null,2));console.log(action+': passed')}
(async()=>{
 await until(s=>s.worldReady&&s.inWorld&&!s.checkpointBlocked);send('qa_pause',0);send('qa_outside');await sleep(400);
 let before=read();const id=await accepted('collect',200);let s=await until(s=>s.pendingCollect===0&&s.bank>=before.bank+200);record('collect',{requested:200,coins:s.bank-before.bank});
 await sleep(1400);const bank=read().bank;send('collect',200,{},id);await sleep(550);assert.equal(read().bank,bank);assert.equal(read().pendingCollect,0);
 before=read();await accepted('plant',100);s=await until(s=>s.pendingPlant===0&&s.grown>=before.grown+100);record('plant',{requested:100,added:s.grown-before.grown});
 await accepted('upgrade_tool',4);s=await until(s=>s.tool===4);record('upgrade_tool',{tool:s.tool});
 await accepted('downgrade_tool',4);s=await until(s=>s.tool===0);record('downgrade_tool',{tool:s.tool});
 for(const action of ['helper_timed','big_helper_timed','giant_helper_timed']){
  before=read();await accepted(action,4);s=await until(s=>s.activeHelpers>=1);const helper=s.helpers.at(-1);
  s=await until(s=>s.activeHelpers===0,18000);assert.ok(s.grown<before.grown);record(action,{seconds:4,scale:helper.scale,harvested:before.grown-s.grown,expired:true});
 }
 await accepted('creature',1);record('creature',{spawnAccepted:true});await sleep(650);
 before=read();await accepted('plant_creature',100);s=await until(s=>s.pendingPlant===0);record('plant_creature',{requested:100,finalCount:s.grown});
 await accepted('prison',10);s=await until(s=>s.prisonSeconds>=6&&s.prisonCageVisible);record('prison',{visible:true,seconds:s.prisonSeconds});
 await accepted('prison_release',10);await until(s=>s.prisonSeconds===0&&!s.prisonCageVisible);record('prison_release',{released:true});
 for(const action of ['fart_small','fart_big']){
  before=read();await accepted(action,1);await until(s=>s.fartActive&&s.fartSoundPlaying&&s.fartLaunchCount>before.fartLaunchCount);
  s=await until(s=>!s.fartActive&&!s.fartSoundPlaying,20000);assert.ok(!s.fartError);assert.ok(Math.abs(s.fartPeakHeight-(action==='fart_big'?100:25))<2);record(action,{peakMetres:s.fartPeakHeight,soundStopped:true});
 }
 assert.equal(results.length,13);s=read();assert.ok(!s.worldError&&!s.checkpointBlocked&&!s.demoEndVisible);console.log('All 13 current-build native actions passed.');
})().catch(e=>{fs.writeFileSync(path.join(qa,'native-general-error.json'),JSON.stringify({at:new Date().toISOString(),message:e.message,result:read()?.result,worldError:read()?.worldError},null,2));console.error(e);process.exitCode=1});
