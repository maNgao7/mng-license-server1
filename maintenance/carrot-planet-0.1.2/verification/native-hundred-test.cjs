const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const root=__dirname,game=path.join(root,'game'),control=path.join(game,'control'),data=path.join(root,'data-hundred-ledger-final');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const read=()=>{try{return JSON.parse(fs.readFileSync(path.join(control,'state.json')))}catch{return null}};
const send=(Action,Amount=1,extra={})=>{const Id='hundred-qa-'+crypto.randomUUID();fs.mkdirSync(path.join(control,'inbox'),{recursive:true});fs.writeFileSync(path.join(control,'inbox',Id+'.json'),JSON.stringify({Id,Action,Amount,IssuedAtMs:Date.now(),...extra}));return Id};
async function until(fn,ms=90000){const end=Date.now()+ms;while(Date.now()<end){const s=read();if(fn(s))return s;await sleep(100)}throw Error('Native timeout: '+JSON.stringify(read()))}
(async()=>{
 fs.copyFileSync(path.join(root,'../carrot-planet-preview-0.1.0/qa/rules-build/TikMnG.Carrot.dll'),path.join(game,'TikMnG.Carrot.dll'));
 const started=Date.now(),child=spawn(path.join(game,'Game.exe'),['-screen-fullscreen','0','-screen-width','1280','-screen-height','720','-logFile',path.join(root,'hundred-player.log')],{cwd:game,windowsHide:true,stdio:'ignore',env:{...process.env,CARROT_GAME_ROOT:game,CARROT_USER_DATA:data,CARROT_QA:'1'}});
 fs.writeFileSync(path.join(root,'hundred-session.json'),JSON.stringify({pid:child.pid,started,game,data}));
 try{
  await until(s=>s?.ready&&Date.parse(s.checkedAt)>=started);send('new');await until(s=>s?.inWorld&&s.worldReady&&!s.checkpointBlocked);
  send('qa_outside');await sleep(600);
  const image=fs.readFileSync(path.join(root,'../profile-duel-widget-0.5.15/web/gifts/5655.png')),avatar=crypto.createHash('sha256').update(image).digest('hex');
  fs.mkdirSync(path.join(control,'portraits'),{recursive:true});fs.writeFileSync(path.join(control,'portraits',avatar+'.png'),image);
  const before=read(),joinedAt=Date.now();
  for(let i=0;i<100;i++)send('viewer_join',60,{Sender:'İzleyici '+i,SenderHandle:'viewer_'+i,Source:'chat',Avatar:avatar});
  const hundred=await until(s=>s?.viewerRabbits?.length===100,30000);
  assert.equal(new Set(hundred.viewerRabbits.map(v=>v.username)).size,100);assert.ok(hundred.viewerRabbits.every(v=>v.spawnDistance>=50&&v.spawnDistance<=100));
  const spawnDistanceRange=[Math.min(...hundred.viewerRabbits.map(v=>v.spawnDistance)),Math.max(...hundred.viewerRabbits.map(v=>v.spawnDistance))];
  assert.ok(new Set(hundred.viewerRabbits.map(v=>v.appearance)).size>20,'native appearances vary');
  console.log('HUNDRED_NATIVE_READY '+JSON.stringify({at:new Date().toISOString(),count:100,spawnMs:Date.now()-joinedAt}));
  fs.writeFileSync(path.join(root,'hundred-running.json'),JSON.stringify(hundred,null,2));
  let minimum=100,maxGap=0,lastTick=null,samples=0;
  while(Date.now()-joinedAt<50000){
   const s=read();if(s){assert.equal(s.viewerRabbitError,null);minimum=Math.min(minimum,s.viewerRabbits.length);const tick=Date.parse(s.checkedAt);if(lastTick&&tick>lastTick)maxGap=Math.max(maxGap,tick-lastTick);lastTick=tick;samples++;}
   await sleep(250);
  }
  assert.equal(minimum,100,'one hundred actors remain throughout the active minute');
  const moving=read().viewerRabbits;assert.ok(moving.every(v=>v.moved>100&&v.steps>100&&v.idleSteps/v.steps<.05));
  const minimumMetersWalked=Math.min(...moving.map(v=>v.moved));
  const expired=await until(s=>s?.viewerRabbits?.length===0,25000);
  assert.ok(expired.viewerRabbitHarvested>0&&expired.grown<before.grown);
  send('viewer_join',4,{Sender:'İzleyici 0',SenderHandle:'viewer_0',Source:'chat',Avatar:avatar});await until(s=>s?.viewerRabbits?.length===1);
  await until(s=>s?.viewerRabbits?.length===0,10000);send('quit');await until(()=>child.exitCode!==null,30000);assert.equal(child.exitCode,0);
  const result={passed:true,count:100,minimumActiveInFirst50Seconds:minimum,actualDurationSeconds:60,spawnDistanceRange,minimumMetersWalked,harvested:expired.viewerRabbitHarvested,carrotsRemoved:before.grown-expired.grown,appearanceVariants:new Set(hundred.viewerRabbits.map(v=>v.appearance)).size,spawnMs:Date.parse(hundred.checkedAt)-joinedAt,maxStateGapMs:maxGap,samples,expiryAndRejoin:true,toolPreserved:expired.tool===before.tool,realLiveTest:false,normalExit:true};
  fs.writeFileSync(path.join(root,'hundred-results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }catch(e){fs.writeFileSync(path.join(root,'hundred-error.json'),JSON.stringify({error:e.message,state:read()},null,2));console.error(e);send('quit');await sleep(3000);process.exitCode=1}
})()
