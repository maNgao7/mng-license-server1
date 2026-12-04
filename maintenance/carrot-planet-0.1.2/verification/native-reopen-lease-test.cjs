const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const root=__dirname,game=path.join(root,'game'),control=path.join(game,'control'),data=path.join(root,'data-hundred-ledger-final');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const read=()=>{try{return JSON.parse(fs.readFileSync(path.join(control,'state.json')))}catch{return null}};
const send=(Action,Amount=1,extra={})=>{const Id='lease-reopen-'+crypto.randomUUID();fs.writeFileSync(path.join(control,'inbox',Id+'.json'),JSON.stringify({Id,Action,Amount,IssuedAtMs:Date.now(),...extra}));return Id};
async function until(fn,ms=60000){const end=Date.now()+ms;while(Date.now()<end){const s=read();if(fn(s))return s;await sleep(100)}throw Error('Lease reopen timeout: '+JSON.stringify(read()))}
(async()=>{
 const settingsFile=path.join(data,'tikmng-actions-v1.json'),settings=fs.readFileSync(settingsFile);
 const lease=fs.readFileSync(path.join(data,'viewer-rabbit-leases-v1.txt'),'utf8').split('\n').find(s=>s.startsWith('viewer_0\t'));
 const oldIssuedAt=Number(lease.split('\t')[1])-2000;
 const started=Date.now(),child=spawn(path.join(game,'Game.exe'),['-screen-fullscreen','0','-screen-width','1280','-screen-height','720','-logFile',path.join(root,'lease-reopen-player.log')],{cwd:game,windowsHide:true,stdio:'ignore',env:{...process.env,CARROT_GAME_ROOT:game,CARROT_USER_DATA:data,CARROT_QA:'1'}});
 try{
  await until(s=>s?.ready&&Date.parse(s.checkedAt)>=started&&s.configuredGiftRules===13);send('continue');
  await until(s=>s?.inWorld&&s.worldReady&&!s.checkpointBlocked);
  const lateSent=Date.now();send('viewer_join',60,{Sender:'İzleyici 0',SenderHandle:'viewer_0',Source:'chat',IssuedAtMs:oldIssuedAt});
  await until(s=>Date.parse(s?.checkedAt)>lateSent+500);
  assert.equal(read().viewerRabbits.length,0,'late active-window command cannot rejoin after process restart');
  send('viewer_join',3,{Sender:'İzleyici 0',SenderHandle:'viewer_0',Source:'chat'});
  await until(s=>s?.viewerRabbits?.length===1);await until(s=>s?.viewerRabbits?.length===0,10000);
  assert.deepEqual(fs.readFileSync(settingsFile),settings,'saved gifts and duration settings survive reopening');
  send('quit');await until(()=>child.exitCode!==null,30000);assert.equal(child.exitCode,0);
  const result={passed:true,realNativeProcessReopen:true,lateActiveMessageRejected:true,freshMessageAccepted:true,expiredNormally:true,configuredGiftRules:13,settingsPreserved:true,normalExit:true,realLiveTest:false};
  fs.writeFileSync(path.join(root,'native-reopen-lease-results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }catch(e){console.error(e);send('quit');await sleep(2000);process.exitCode=1}
})()
