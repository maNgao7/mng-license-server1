'use strict';
// Identical local inputs for baseline/candidate. No SDK socket or real account.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {setTimeout:wait}=require('node:timers/promises');
const {AudienceQueue}=require('../src/audience-queue.cjs');
const {fightingMotion}=require('./fighting-motion.cjs');
const out=path.resolve(__dirname,'../../verification');
const label=process.argv[2]||'candidate';
assert.match(label,/^[a-z0-9-]+$/);
const appRoot=process.argv[3]?path.resolve(process.argv[3]):path.resolve(__dirname,'..');
const {NativeSpectator}=require(path.join(appRoot,'src/native-spectator.cjs'));
process.env.TIKMNG_RING_NATIVE_GAME=path.join(out,'native-game/boxing.exe');
const game=new NativeSpectator();let latest,round=0,serial=0;
const report={syntheticOnly:true,label,startedAt:new Date().toISOString(),appRoot,sourceHash:require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(appRoot,'tools/spectator-native.js'))).digest('hex'),rounds:[],events:[]};
game.on('state',s=>{latest=s;});
for(const type of ['punch','hit'])game.on(type,e=>report.events.push({round,at:performance.now(),...e}));
game.on('diagnostic',e=>{(report.diagnostics??=[]).push(e);});
async function until(read,accept,label,ms=40000){const end=Date.now()+ms;while(Date.now()<end){const s=await read();if(s?.phase==='error')throw Error(s.error);if(accept(s))return s;await wait(40);}throw Error(label+': '+JSON.stringify(latest));}
async function run(){
 game.open();await until(()=>latest,s=>s?.phase==='waiting','Empty native ring');
 assert.deepEqual(latest.health,[null,null]);
 const queue=new AudienceQueue({kingOfRing:true,settings:{giftPunchMode:'fighter-any',giftDamage:{'5655':1}}});
 for(const userId of ['red','blue','waiting','next','last'])queue.ingestChat({userId,eventId:'join-'+userId,comment:'katıl'});
 for(round=1;round<=3;round++){
  await game.stage([true,true]);await until(()=>latest,s=>s.phase==='waiting'&&s.health.every(h=>h===1),'Clean next pair');
  await wait(300);assert.equal(latest.phase,'waiting');
  queue.startRound();
  const motion=fightingMotion(),samples=[],requests=[];
  const sample=async()=>{const s=await game.command('sample');samples.push({at:performance.now(),...s});motion.sample(s);return s;};
  const start=performance.now();await game.startMatch();
  await until(sample,s=>s.inReach,'Native approach');
  const approachMs=performance.now()-start;
  assert.ok(latest.health.every(h=>h===1),'No automatic damage');
  async function dispatch(side,count,damage){
   const userId=queue.snapshot().active[side===0?'left':'right'].userId;
   const event={userId,giftId:'5655',eventId:'event-'+(++serial),repeatCount:count,coinUnit:1,isDelta:true};
   const action=queue.ingestGift(event).actions[0];assert.ok(action);assert.equal(action.side,side===0?'left':'right');
   assert.equal(queue.ingestGift(event).actions.length,0);
   const request={...action,side,damage,traceId:'qa-'+serial};
   const at=performance.now();const ack=await game.punch(request);const ackMs=performance.now()-at;
   assert.ok(ack.accepted);assert.ok((await game.punch(request)).duplicate);
   requests.push({traceId:request.traceId,side,count,at,ackMs});
  }
  await dispatch(0,4,1);await dispatch(1,4,1);
  await until(sample,()=>report.events.filter(e=>e.round===round&&e.type==='hit').length===8,'Short attack recovery',30000);
  await dispatch(0,20,round%2?11:7);await dispatch(1,20,round%2?7:11);
  await until(sample,s=>s.phase==='finished','Native knockout',45000);
  fs.writeFileSync(path.join(out,label+'-round-'+round+'.json'),JSON.stringify(samples));
  const living=samples.filter(s=>s.phase==='fighting'&&s.health.every(h=>h>0));
  const layout=require('../assets/ring-layout.js');
  assert.ok(living.every(s=>s.nativeDown.every(d=>d===0)),'No living down state');
  assert.ok(living.every(s=>s.motion.roots.every(r=>Math.abs(r[0]-layout.centerX)<layout.halfRing&&Math.abs(r[1]+layout.centerZ)<layout.halfRing)),'Inside ring');
  const facing=[0,1].map(side=>{const a=living.map(s=>Math.abs(s.torsoFacingErrorDeg[side]));return{max:Math.max(...a),backSamples:a.filter(v=>v>=90).length};});
  assert.ok(facing.every(f=>f.backSamples===0),'Facing opponent');
  const stats=motion.report();assert.ok(stats.longestLean<.5,'No stuck lean');assert.ok(stats.longestHighStep<.5,'No stuck leg');
  assert.ok(stats.longestWideArm<.5,'No sustained wide/backward arms');
  const events=report.events.filter(e=>e.round===round),starts=events.filter(e=>e.type==='punch');
  const measurements=requests.map(r=>({...r,firstMotionMs:starts.find(e=>e.traceId===r.traceId)?.at-r.at,firstHitMs:events.find(e=>e.type==='hit'&&e.traceId===r.traceId)?.at-r.at}));
  const cycles=[0,1].map(side=>{const t=starts.filter(e=>e.side===side);return t.slice(1).flatMap((e,i)=>e.traceId===t[i].traceId?[e.at-t[i].at]:[]);});
  const winner=latest.health[0]>0?0:1;assert.equal(latest.health.filter(h=>h>0).length,1);
  queue.finishRound(winner===0?'left':'right');
  await game.stage([winner===0,winner===1]);await until(()=>latest,s=>s.phase==='waiting'&&s.health[winner]===1&&s.health[1-winner]===null,'Winner alone');
  const final=samples.at(-1);
  const result={round,approachMs,measurements,cycles,frameTiming:final.frameTiming,livingSamples:living.length,facing,motion:stats,health:final.health};
  report.rounds.push(result);fs.writeFileSync(path.join(out,label+'-round-'+round+'.json'),JSON.stringify(samples));
  console.log(JSON.stringify(result));
 }
 report.passed=true;
}
run().catch(e=>{report.passed=false;report.error=e.stack;console.error(e.stack);process.exitCode=1;}).finally(async()=>{
 await game.close();report.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,label+'-native-bouts.json'),JSON.stringify(report,null,2));
});
