'use strict';
// Normal main/preload/renderer/P path, real native game, isolated synthetic input.
const {app,BrowserWindow,desktopCapturer,dialog}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {setTimeout:wait}=require('node:timers/promises');
const {fightingMotion}=require('./fighting-motion.cjs');
const root=path.resolve(__dirname,'..'),out=path.resolve(root,'../verification');
const label='resumed-normal-entry';
process.env.TIKMNG_RING_NATIVE_GAME=path.join(out,'native-game/boxing.exe');
const profile=fs.mkdtempSync(path.join(out,'game-profile-'));
process.env.TIKMNG_RING_DATA_DIR=profile;
app.setPath('appData',path.join(profile,'appData'));
const report={syntheticOnly:true,version:require('../package.json').version,startedAt:new Date().toISOString(),hits:[],starts:[],requests:[],rounds:[],files:Object.fromEntries(
 ['main.cjs','preload.cjs','src/audience-queue.cjs','tools/spectator-native.js'].map(name=>[name,require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,name))).digest('hex')]))};
let events,native,controller,window,failure,serial=0,monitor;
const samples=[],motion=fightingMotion();let sampling=false;
dialog.showErrorBox=(title,message)=>{throw Error(title+': '+message);};
const entry=require('../src/desktop-controller.cjs');
entry.DesktopController=class extends entry.DesktopController{
 constructor(options){super({...options,createLive(callbacks){events=callbacks;return{close(){},async start(){throw Error('No real live account allowed');}};}});controller=this;}
};
const adapter=require('../src/native-spectator.cjs');
adapter.NativeSpectator=class extends adapter.NativeSpectator{
 constructor(...args){super(...args);native=this;this.on('hit',e=>report.hits.push({...e,at:performance.now()}));this.on('punch',e=>report.starts.push({...e,at:performance.now()}));}
 punch(command){const traceId='qa-'+(++serial);report.requests.push({...command,traceId,at:performance.now()});return super.punch({...command,traceId});}
};
require('../main.cjs');
const state=()=>window.webContents.executeJavaScript('window.hediyeBox.getState()');
const invoke=(method,value)=>window.webContents.executeJavaScript('window.hediyeBox.'+method+'('+JSON.stringify(value)+')');
async function until(read,accept,label,ms=30000){const end=Date.now()+ms;while(Date.now()<end){const s=await read();if(s?.spectator?.phase==='error'||s?.phase==='error')throw Error(s.spectator?.error||s.error);if(accept(s))return s;await wait(60);}throw Error(label);}
const key=key=>window.webContents.executeJavaScript(`document.body.dispatchEvent(new KeyboardEvent('keydown',{key:${JSON.stringify(key)},bubbles:true,cancelable:true}))`);
async function run(){
 await app.whenReady();await until(async()=>{window=BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('/spectator/index.html'));return window&&!window.webContents.isLoading();},Boolean,'Normal renderer');
 await until(state,s=>s.spectator.phase==='waiting','Empty startup');
 const initial=await state();assert.ok(Object.values(initial.audience.active).every(p=>!p));
 assert.deepEqual([initial.audience.settings.likeThreshold,initial.audience.settings.likePunchCount],[50,1]);
 await key('B');await until(state,s=>s.spectator.panelOpen,'B panel');
 await invoke('configureAudience',{...initial.audience.settings,punchSource:'all',giftDamage:{'5655':25,'5269':25}});
 await invoke('setPanelOpen',false);
 for(const userId of ['local-red','local-blue','local-waiting','local-next','local-last'])events.onChat({userId,nickname:userId,eventId:'join-'+userId,comment:'katıl'});
 await until(state,s=>s.audience.active.left&&s.audience.active.right&&s.spectator.phase==='waiting','Staged pair');
 await wait(500);assert.equal((await state()).spectator.phase,'waiting');assert.equal(report.starts.length,0);
 for(let round=1;round<=3;round++){
  const before=(await state()).audience.active;
  for(const side of ['left','right'])events.onGiftRaw({userId:before[side].userId,giftId:'5655',eventId:'priority-'+round+'-'+side,repeatCount:3,coinUnit:1,isDelta:true});
  await key('P');await until(state,s=>s.countdown===5||s.countdown===4,'P countdown');
  await until(state,s=>s.spectator.phase==='fighting','Manual start');
  monitor=setInterval(async()=>{if(sampling)return;sampling=true;try{const s=await native.command('sample');samples.push(s);motion.sample(s);}catch(e){report.samplingError=e.message;}finally{sampling=false;}},60);
  await until(()=>native.command('sample'),s=>s.inReach,'Approach');
  if(round===1){
   const red=(await state()).audience.active.right.userId,before=report.starts.length;
   events.onLike({userId:red,eventId:'likes-49',likeCount:49,isDelta:true});await wait(200);assert.equal(report.starts.length,before);
   const like={userId:red,eventId:'likes-50',likeCount:1,isDelta:true};events.onLike(like);events.onLike(like);
   await until(()=>report.hits.length,n=>n===1,'50 personal likes -> one native hit');assert.equal(report.starts.length,before+1);
   await wait(750);
   const sources=await desktopCapturer.getSources({types:['window'],thumbnailSize:{width:1440,height:900}});
   const source=sources.find(s=>s.name==='Online Boxing 3D');assert.ok(source);fs.writeFileSync(path.join(out,label+'.png'),source.thumbnail.toPNG());
  }
  const active=(await state()).audience.active;
  const winnerSide=round%2?'left':'right',loserSide=winnerSide==='left'?'right':'left';
  const userId=active[winnerSide].userId,giftId=winnerSide==='left'?'5655':'5269';
  // Exercise a single gift from the normal live callback while in range,
  // aligned and idle. Other situations retain the physical readiness gates.
  await until(()=>native.command('sample'),s=>s.inReach&&Math.abs(s.torsoFacingErrorDeg[winnerSide==='left'?0:1])<25&&Math.abs(s.torsoTurnRateDeg[winnerSide==='left'?0:1])<200,'Ready single gift');
  const firstRequest=report.requests.length,giftAt=performance.now();
  const single={userId,giftId,eventId:'single-gift-'+round,repeatCount:1,coinUnit:1,isDelta:true};
  events.onGiftRaw(single);events.onGiftRaw(single);
  await until(()=>report.hits,s=>s.some(e=>e.traceId===report.requests[firstRequest]?.traceId),'Single gift hit');
  const request=report.requests[firstRequest],starts=report.starts.filter(e=>e.traceId===request.traceId);
  assert.equal(report.requests.length,firstRequest+1,'Replayed gift never reaches native twice');
  assert.equal(starts.length,1);assert.equal(report.hits.filter(e=>e.traceId===request.traceId).length,1);
  const giftToPunchMs=starts[0].at-giftAt;
  assert.ok(giftToPunchMs<350,'A ready gift must reach the native punch without an extra scheduling delay');
  const event={userId,giftId,eventId:'gift-'+round,repeatCount:20,coinUnit:1,isDelta:true};
  events.onGiftRaw(event);events.onGiftRaw(event);
  await until(state,s=>s.spectator.phase==='finished'||s.celebration,'Native KO');
  const clean=await until(state,s=>s.spectator.phase==='waiting'&&s.audience.active.left&&s.audience.active.right,'Next pair waiting');
  const sample=await native.command('sample');assert.ok(sample.punches.every(p=>p.pending===0),'No carried-over gift burst');
  const loser=clean.audience.queue.find(p=>p.userId===active[loserSide].userId);assert.ok(loser);
  assert.deepEqual([loser.fps,loser.coins,loser.likeFps,loser.followFps],[0,0,0,0],'Loser priority resets');
  assert.equal(clean.audience.active[winnerSide].userId,userId,'Winner stays in its own corner');
  await wait(500);assert.equal((await state()).spectator.phase,'waiting');
  clearInterval(monitor);
  report.rounds.push({round,lineup:clean.spectator.lineup,health:sample.health,waitingForP:true,giftToPunchMs,loserFps:loser.fps});
 }
 const living=samples.filter(s=>s.phase==='fighting'&&s.health.every(h=>h>0));
 assert.ok(living.every(s=>s.nativeDown.every(d=>d===0)),'Living boxers remain upright');
 assert.ok(living.every(s=>s.torsoFacingErrorDeg.every(d=>Math.abs(d)<90)),'Facing opponent');
 const layout=require('../assets/ring-layout.js');
 assert.ok(living.every(s=>s.motion.roots.every(r=>Math.abs(r[0]-layout.centerX)<layout.halfRing&&Math.abs(r[1]+layout.centerZ)<layout.halfRing)),'Inside ring');
 report.motion=motion.report();assert.ok(report.motion.longestLean<.5,'No stuck lean');assert.ok(report.motion.longestHighStep<.5,'No stuck leg');
 assert.ok(report.motion.longestWideArm<.5,'No sustained wide/backward arms');
 report.frameTiming=samples.at(-1)?.frameTiming;
 fs.writeFileSync(path.join(out,label+'-motion.json'),JSON.stringify(samples));
 report.passed=true;
}
run().catch(e=>{failure=e;report.passed=false;report.error=e.stack;console.error(e.stack);}).finally(async()=>{
 clearInterval(monitor);await native?.close();controller?.close();report.finishedAt=new Date().toISOString();fs.writeFileSync(path.join(out,label+'.json'),JSON.stringify(report,null,2));app.exit(failure?1:0);
});
