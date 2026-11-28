'use strict';
// Real LIVE transport and installed game; any locally supplied action is
// explicitly counted separately and never written into the user's profile.
const {app,BrowserWindow,desktopCapturer,dialog}=require('electron');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {setTimeout:wait}=require('node:timers/promises');
const root=path.resolve(process.env.RING_QA_APP_ROOT||'D:/TikMnG/Hediye-Box-Private/desktop-app/resources/app');
const username=String(process.argv[2]||'').replace(/^@/,'').toLowerCase();
assert.match(username,/^[a-z0-9_.]{1,64}$/);
const evidence=path.resolve(process.env.RING_QA_EVIDENCE||path.join(__dirname,'posture-0018'));
fs.mkdirSync(evidence,{recursive:true});
const runLabel=process.env.RING_QA_LABEL||(process.argv.includes('--extra')?'live-three-043-extra':'live-three-043');
const boutCount=Math.max(1,Math.min(3,Number(process.env.RING_QA_BOUTS)||3));
app.setPath('appData',fs.mkdtempSync(path.join(os.tmpdir(),'ring-live-three-')));
dialog.showErrorBox=(title,message)=>{console.error('Opening error:',title,message);};
let events,native,controller,window,busy=false,closing=false,monitor,failure,origin=null,originEvent=null,round=0,connectedNow=false,connectedAt=null;
const rows=[],orders=[[],[]],activeOrders=[null,null],motion=require('./fighting-motion.cjs').fightingMotion();
let traceSequence=0;
const commandsByTrace=new Map();
const report={schemaVersion:1,appVersion:require(path.join(root,'package.json')).version,
 username,startedAt:new Date().toISOString(),realLiveConnected:false,completedBouts:0,
 liveCallbacks:{chat:0,gift:0,like:0,follow:0},localEntryCommands:0,
 acceptedPunches:{live:0,local:0},hits:{live:0,local:0},firstStartDelaysMs:{live:[],local:[]},connectionChanges:[],rounds:[],screens:[]};
report.latencyMeasurement={schemaVersion:1,clock:'performance.now() milliseconds in this QA process',
 legacyMetrics:'firstStartDelaysMs, acceptedPunches, hits and realGift* retain their existing FIFO/request-count attribution; not exact trace metrics',
 traceMetrics:'commands and nativeEvents match only an echoed traceId; missing traceId remains unmatched',
 delayScope:'native.punch invocation to punch-event receipt; excludes transport before the callback and does not prove visible contact',
 waitReasons:'sampled observations, not continuous durations; a transient inReach is not punch readiness'};
report.commands=[];report.nativeEvents=[];report.orderBoundaries=[];
report.runtime={appRoot:root,qaScript:__filename,
 nativeGameEnvAtStart:process.env.TIKMNG_RING_NATIVE_GAME??null,
 nativePatchManifestPresent:fs.existsSync(path.join(root,'runtime/native-patch/manifest.json'))};
function recordNativeEvent(type,event){
 const atMono=performance.now(),command=commandsByTrace.get(event.traceId);
 const legacyOrder=type==='punch'?orders[event.side]?.[0]:activeOrders[1-event.defender];
 report.nativeEvents.push({type,round,atMono,connected:connectedNow,sampleIndex:rows.length-1,
  traceId:event.traceId??null,matchedTraceId:command?.traceId??null,
  legacyOrderTraceId:legacyOrder?.traceId??null,event:{...event}});
 if(!command)return;
 if(type==='punch'){
  command.punchEvents++;
  if(command.firstStartAtMono===undefined){command.firstStartAtMono=atMono;command.firstStartDelayMs=atMono-command.requestAtMono;}
 }else command.hitEvents++;
}
report.sourceFiles=Object.fromEntries(['main.cjs','src/audience-queue.cjs','src/live-client.cjs','tools/spectator-native.js'].map(file=>
 [file,require('node:crypto').createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex')]));
const entry=require(path.join(root,'src/desktop-controller.cjs'));
entry.DesktopController=class extends entry.DesktopController{
 constructor(options){
  events=options;
  const observed={...options};
  for(const [type,key] of Object.entries({chat:'onChat',gift:'onGiftRaw',like:'onLike',follow:'onFollow'})){
   observed[key]=event=>{const previous=origin,previousEvent=originEvent;origin='live';originEvent={type,eventId:event?.eventId??null};report.liveCallbacks[type]++;
    try{return options[key](event);}finally{origin=previous;originEvent=previousEvent;}};
  }
  super(observed);
  controller=this;
  this.on('state',({live})=>{
   const connected=live.status==='connected';
   if(connected!==connectedNow){
    report.connectionChanges.push({at:new Date().toISOString(),status:live.status,
     reason:/^[a-z-]{1,40}$/.test(live.reason||'')?live.reason:undefined});
    connectedNow=connected;
   }
   if(connected){report.realLiveConnected=true;connectedAt??=Date.now();}
  });
 }
};
const adapter=require(path.join(root,'src/native-spectator.cjs'));
adapter.NativeSpectator=class extends adapter.NativeSpectator{
 constructor(...args){super(...args);native=this;
  this.on('punch',event=>{
   recordNativeEvent('punch',event);
   if(process.env.RING_QA_SWING_CAPTURE==='1'&&round===1&&event.side===0&&event.issued<=2)
    for(const delay of [40,160,350,550])setTimeout(()=>{if(!closing)void capture('swing-'+event.issued+'-'+delay);},delay);
   const order=orders[event.side][0];activeOrders[event.side]=order??null;if(order&&!order.started){order.started=true;report.firstStartDelaysMs[order.origin].push(performance.now()-order.at);}
   if(order&&--order.remaining===0)orders[event.side].shift();
  });
  this.on('hit',event=>{
   recordNativeEvent('hit',event);
   const order=activeOrders[1-event.defender],from=order?.origin;if(from in report.hits)report.hits[from]++;
   if(from==='live'&&order.source==='gift')report.realGiftHits=(report.realGiftHits||0)+1;
  });
 }
 async punch(command){
  const traceId='qa-'+(++traceSequence),request={...command,traceId};
  const from=origin==='live'?'live':'local',order={origin:from,source:command.source,remaining:command.count,at:performance.now(),traceId};
  const trace={traceId,round,origin:from,callback:originEvent?{...originEvent}:null,
   requestAtMono:order.at,connected:connectedNow,sampleIndex:rows.length-1,request:{...request},
   legacyQueuedBefore:orders[command.side].map(value=>({traceId:value.traceId,remaining:value.remaining,started:!!value.started})),
   punchEvents:0,hitEvents:0};
  report.commands.push(trace);commandsByTrace.set(traceId,trace);
  orders[command.side].push(order);
  let result;
  try{result=await super.punch(request);}catch(error){
   trace.replyAtMono=performance.now();trace.replyDelayMs=trace.replyAtMono-trace.requestAtMono;
   trace.error={name:error.name,message:error.message};
   throw Error('Native punch bridge failed');
  }
  trace.replyAtMono=performance.now();trace.replyDelayMs=trace.replyAtMono-trace.requestAtMono;
  trace.reply=result;trace.replyTraceMatches=result?.traceId===traceId;
  if(result.accepted){report.acceptedPunches[from]+=command.count;if(from==='live'&&command.source==='gift')report.realGiftCommands=(report.realGiftCommands||0)+command.count;}
  else{const index=orders[command.side].indexOf(order);if(index>=0)orders[command.side].splice(index,1);}
  return result;
 }
};
require(path.join(root,'main.cjs'));
async function state(){return window.webContents.executeJavaScript('window.hediyeBox.getState()');}
async function until(fn,label,ms=40000){
 const end=Date.now()+ms;
 while(Date.now()<end){const s=await state();if(s.spectator.phase==='error')throw Error('Native game entered error state: '+JSON.stringify(s.spectator.error||s.spectator.message));
  if(await fn(s))return s;await wait(100);}
 throw Error(label);
}
const invoke=(method,value)=>window.webContents.executeJavaScript('window.hediyeBox.'+method+'('+JSON.stringify(value)+')');
function local(callback,event){const before=origin,previousEvent=originEvent;origin='local';originEvent={type:callback,eventId:event?.eventId??null};try{return events[callback](event);}finally{origin=before;originEvent=previousEvent;}}
function join(id){
 report.localEntryCommands++;
 if(process.env.RING_QA_GIFT_ENTRIES==='1')local('onGiftRaw',{userId:id,nickname:id,eventId:id,giftId:'5655',giftType:0,repeatCount:1,coinUnit:1});
 else local('onChat',{userId:id,nickname:id,eventId:id,comment:'KATIL'});
}
async function capture(label){
 const sources=await desktopCapturer.getSources({types:['window'],thumbnailSize:{width:1280,height:720}});
 const game=sources.find(source=>source.name==='Online Boxing 3D');
 if(game){const name=runLabel+'-'+label+'.png';fs.writeFileSync(path.join(evidence,name),game.thumbnail.toPNG());report.screens.push(name);}
}
async function run(){
 await app.whenReady();
 for(let n=0;n<150;n++){
  window=BrowserWindow.getAllWindows().find(view=>view.webContents.getURL().endsWith('/spectator/index.html'));
  if(window&&!window.webContents.isLoading())break;await wait(100);
 }
 assert.ok(window,'Installed game UI opened');
 await until(s=>s.spectator.phase==='waiting','Opening did not reach empty ring');
 const initial=await state();assert.ok(Object.values(initial.audience.active).every(value=>!value));
 const giftEntries=process.env.RING_QA_GIFT_ENTRIES==='1';
 await invoke('configureAudience',{...initial.audience.settings,participationMode:giftEntries?'gift':'both',followJoin:!giftEntries,
  likeJoin:!giftEntries,likeJoinThreshold:10,punchSource:'all',likeThreshold:10,likePunchCount:1,likeDamage:10,
  punchGiftIdLeft:'5655',punchGiftIdRight:'5269',giftDamage:{'5655':10,'5269':10}});
 void invoke('connect',username).catch(()=>{});
 await until(()=>connectedNow,'Selected account did not establish a LIVE connection',45000);
 console.log('Real LIVE connected:',username);
 monitor=setInterval(async()=>{
  if(busy||!native)return;busy=true;
  try{const s=await native.command('sample');motion.sample(s);
   rows.push({round,at:Date.now(),connected:connectedNow,...s,atMono:performance.now()});
  }catch{if(!closing)failure??=Error('Native telemetry stopped');}finally{busy=false;}
 },100);
 if(process.argv.includes('--cleanup-only')){
  await wait(1500);report.cleanupOnly=true;report.passed=true;return;
 }
 // Give natural entrants an opportunity; then supply controlled local entries
 // if needed so three transition checks do not depend on viewers sending gifts.
 await wait(15000);
 for(round=1;round<=boutCount;round++){
  let s=await state();
  if(!s.audience.active.left)join('local-blue-'+round);
  if(!s.audience.active.right)join('local-red-'+round);
  await until(s=>s.spectator.phase==='waiting'&&s.spectator.health.every(h=>h===1),'Both corners were not ready');
  report.orderBoundaries.push({round,atMono:performance.now(),reason:'legacy-order-clear-before-start',
   queued:orders.map(queue=>queue.map(value=>({traceId:value.traceId,remaining:value.remaining,started:!!value.started}))),
   activeTraceIds:activeOrders.map(value=>value?.traceId??null)});
  orders.forEach(queue=>queue.splice(0));activeOrders.fill(null);
  const before=await native.command('sample');
  assert.ok(before.torsoLeans.every(angle=>angle<27),'Round began with a bent torso');
  assert.ok(before.hands.every(pair=>Math.hypot(...pair[0].map((v,i)=>v-pair[1][i]))<1.8),'Round began with open arms');
  await invoke('startMatch');
  await until(s=>s.spectator.phase==='fighting','Manual start failed');
  let wide;
  if(process.env.RING_QA_CAMERA==='1'){
    await until(async()=>{wide=await native.command('camera_sample');return wide?.camera&&wide?.anchors?.every(Boolean);},'Automatic side camera ready');
    assert.equal((await state()).spectator.camera.mode,'ring');
  }
  await until(async()=>{const sample=await native.command('sample');return sample.inReach;},'Original movement did not approach');
  report.orderBoundaries.push({round,atMono:performance.now(),reason:'first-inReach-wait-completed'});
  if(wide){
    const close=await native.command('camera_sample');
    const radius=sample=>{const center=[0,1,2].map(i=>sample.anchors.reduce((sum,anchor)=>sum+anchor.world[i],0)/2);return Math.hypot(...sample.camera.position.map((v,i)=>v-center[i]));};
    assert.ok(radius(close)<radius(wide),'The automatic side view must close in as fighters approach');
    report.cameraApproach={wide:radius(wide),close:radius(close),mode:'ring'};
  }
  s=await state();const active=s.audience.active;
  const viewer=key=>({id:active[key].id,userId:active[key].userId,uniqueId:active[key].uniqueId,nickname:active[key].nickname});
  const giftSide=round%2?'left':'right',likeSide=round%2?'right':'left';
 const gift={...viewer(giftSide),giftId:'6064',coinUnit:1,giftType:1,
   streakId:'local-streak-'+round,eventId:'local-gift-'+round,repeatCount:3};
  local('onGiftRaw',gift);
  local('onGiftRaw',{...gift,eventId:'local-gift-end-'+round,repeatEnd:true});
  local('onLike',{...viewer(likeSide),eventId:'local-like-'+round,likeCount:30,isDelta:true});
  await until(async s=>{
   if(s.spectator.phase!=='fighting')return true;
   const sample=await native.command('sample');
   return sample.punches.every(p=>!p.pending&&!p.awaitingContact)&&!sample.strikeActive;
  },'Queued swings did not finish');
  await wait(2000);await capture('contact-'+round);
  s=await state();
  if(s.spectator.phase==='fighting')await native.punch({side:round%2,count:1,damage:100,eventId:'local-finish-'+round});
  await until(s=>s.spectator.phase==='waiting','KO and return to corner failed',45000);
  const samples=rows.filter(row=>row.round===round&&row.phase==='fighting'&&row.health.every(h=>h>0));
  assert.ok(samples.length>=25,'Too few living movement samples');
  assert.ok(samples.every(row=>row.nativeDown.every(value=>value===0)),'A living fighter entered a down state');
  const layout=require('../assets/ring-layout.js');
  assert.ok(samples.every(row=>row.motion?.roots?.every(root=>Math.abs(root[0]-layout.centerX)<layout.halfRing&&Math.abs(root[1]+layout.centerZ)<layout.halfRing)),'A living fighter left the ring');
  const loser=(await state()).audience.queue.find(person=>person.fps===0);
  assert.ok(loser,'A defeated participant must return to the queue at zero FPS');
 const stats={round,samples:samples.length,connectedSamples:samples.filter(row=>row.connected).length,
  facing:[0,1].map(side=>{const angles=samples.map(row=>Math.abs(row.torsoFacingErrorDeg?.[side])).filter(Number.isFinite).sort((a,b)=>a-b);
   return {samples:angles.length,max:angles.at(-1),p95:angles[Math.ceil(angles.length*.95)-1],backSamples:angles.filter(angle=>angle>=90).length};}),
  livingCorrections:samples.at(-1).livingSafety.map((value,side)=>value.count-samples[0].livingSafety[side].count)};
  report.rounds.push(stats);report.completedBouts++;
  console.log('Completed bout:',JSON.stringify(stats));
  assert.ok(stats.facing.every(side=>side.samples===samples.length&&side.max<90),'A living fighter turned away from the opponent');
  if(failure)throw failure;
  assert.ok(connectedNow,'LIVE connection ended during the bouts');
 }
 let longest=0,starts=[null,null],postKoLongest=0,koStarts=[null,null],lastRound=null;
 for(const row of rows){
  if(lastRound!==row.round){starts.fill(null);koStarts.fill(null);lastRound=row.round;}
  const time=row.motion?.sampleTime;
  for(let side=0;side<2;side++){
   const open=row.phase==='fighting'&&row.health[side]>0&&row.hands&&
    Math.hypot(...row.hands[side][0].map((v,i)=>v-row.hands[side][1][i]))>3.2;
   // A defeated opponent has already ended fighting. The winning native
   // boxer may raise its arms during the original KO presentation.
   const duringFight=open&&row.health.every(h=>h>0);
   if(duringFight){starts[side]??=time;longest=Math.max(longest,time-starts[side]);}
   else starts[side]=null;
   if(open&&!duringFight){koStarts[side]??=time;postKoLongest=Math.max(postKoLongest,time-koStarts[side]);}
   else koStarts[side]=null;
  }
 }
 report.motion={...motion.report(),longestOpenArms:longest,postKoOpenArms:postKoLongest};
 assert.ok(report.motion.longestLean<.5,'A living fighter remained folded');
 assert.ok(longest<.15,'A living fighter remained in an open-arm pose');
 assert.ok(report.motion.maxShoeOverHip<.3,'A foot rose above the hips during a swing');
 assert.ok(report.motion.longestHighStep<.2,'An abnormally high step persisted');
 assert.ok(report.rounds.every(r=>r.connectedSamples===r.samples),'Part of a bout ran without LIVE connected');
 report.connectedSeconds=(Date.now()-connectedAt)/1000;report.passed=true;
 console.log(boutCount+' LIVE-connected bouts passed; locally generated actions remain separately counted.');
}
run().catch(error=>{failure=error;report.passed=false;report.error=error.message;console.error(error.message);})
 .finally(async()=>{
  closing=true;clearInterval(monitor);
  while(busy)await wait(20);
  report.finishedAt=new Date().toISOString();report.motion??=motion.report();
  report.runtime.nativeGameEnvAtFinish=process.env.TIKMNG_RING_NATIVE_GAME??null;
  await native?.close();
  controller?.close();
  const prefix=report.cleanupOnly?'live-three-043-cleanup':runLabel;
  fs.writeFileSync(path.join(evidence,prefix+'-motion.json'),JSON.stringify(rows.map(row=>({
   round:row.round,time:row.motion?.sampleTime,at:row.at,atMono:row.atMono,phase:row.phase,health:row.health,connected:row.connected,
   simulationSeconds:row.simulationSeconds,punchWaitReason:row.punchWaitReason,punches:row.punches,inReach:row.inReach,
   hands:row.hands,handsDepth:row.handsDepth,torsoLeans:row.torsoLeans,nativeDown:row.nativeDown,
   strikeActive:row.strikeActive,footWidths:row.footWidths,guardRepairs:row.guardRepairs,
   facingErrorDeg:row.facingErrorDeg,torsoFacingErrorDeg:row.torsoFacingErrorDeg,torsoTurnRateDeg:row.torsoTurnRateDeg,livingSafety:row.livingSafety,inputCodes:row.inputCodes,
   frameTiming:row.frameTiming,rootDistance:row.rootDistance,roots:row.motion?.roots})),null,2));
  const output=path.join(evidence,prefix+'.json');fs.writeFileSync(output,JSON.stringify(report,null,2));
  console.log(JSON.stringify(report));app.exit(failure?1:0);
 });
