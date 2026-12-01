'use strict';
// Controlled local actions and real native physics; this is not LIVE evidence.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {setTimeout:wait}=require('node:timers/promises');
const {NativeSpectator}=require('../src/native-spectator.cjs');
const {fightingMotion}=require('./fighting-motion.cjs');
const out=path.resolve('work/ring-hotfix-014/qa');
const game=new NativeSpectator();let latest;
const report={syntheticOnly:true,version:require('../package.json').version,startedAt:new Date().toISOString(),rounds:[]};
game.on('state',s=>{latest=s;});
async function until(read,accept,label,ms=30000){const end=Date.now()+ms;while(Date.now()<end){const s=await read();if(s?.phase==='error')throw Error(s.error);if(accept(s))return s;await wait(70);}throw Error(label);}
async function run(){
 game.open();await until(()=>latest,s=>s?.phase==='waiting','Empty native ring');
 for(let round=1;round<=3;round++){
  await game.stage([true,true]);await until(()=>latest,s=>s.phase==='waiting'&&s.health.every(h=>h===1),'Clean next pair');
  const motion=fightingMotion(),samples=[];
  const start=performance.now();await game.startMatch();
  const sample=async()=>{const s=await game.command('sample');samples.push({at:performance.now(),...s});motion.sample(s);return s;};
  await until(sample,s=>s.inReach,'Native approach',25000);
  const approachMs=performance.now()-start;
  const before=samples.at(-1);
  assert.ok(before.health.every(h=>h===1),'No automatic punch before a viewer action');
  await Promise.all([0,1].map(side=>game.punch({side,count:20,damage:side===round%2?11:7,eventId:'local-'+round+'-'+side})));
  await until(sample,s=>s.phase==='finished','Native knockout',35000);
  const living=samples.filter(s=>s.phase==='fighting'&&s.health.every(h=>h>0));
  assert.ok(living.length>20);
  assert.ok(living.every(s=>s.nativeDown.every(d=>d===0)),'No living boxer may stay down');
  const layout=require('../assets/ring-layout.js');
  assert.ok(living.every(s=>s.motion.roots.every(r=>Math.abs(r[0]-layout.centerX)<layout.halfRing&&Math.abs(r[1]+layout.centerZ)<layout.halfRing)),'Native boxers stay inside the ring');
  const facing=[0,1].map(side=>{
   const values=living.map(s=>Math.abs(s.torsoFacingErrorDeg[side]));
   return {max:Math.max(...values),backSamples:values.filter(v=>v>=90).length};
  });
  assert.ok(facing.every(f=>f.backSamples===0),'No native walking direction may turn its back');
  const stats=motion.report();assert.ok(stats.longestLean<.5,'No sustained bent living pose');
  const winner=latest.health[0]>0?0:1;
  assert.equal(latest.health.filter(h=>h>0).length,1);
  await game.stage([winner===0,winner===1]);
  await until(()=>latest,s=>s.phase==='waiting'&&s.health[winner]===1&&s.health[1-winner]===null,'Winner remains alone');
  report.rounds.push({round,approachMs,livingSamples:living.length,facing,motion:stats,health:samples.at(-1).health});
  fs.writeFileSync(path.join(out,'native-round-'+round+'.json'),JSON.stringify(samples));
  console.log(JSON.stringify(report.rounds.at(-1)));
 }
 report.passed=true;
}
run().catch(e=>{report.passed=false;report.error=e.message;console.error(e.stack);process.exitCode=1;}).finally(async()=>{
 await game.close();report.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,'native-three-bouts.json'),JSON.stringify(report,null,2));
});
