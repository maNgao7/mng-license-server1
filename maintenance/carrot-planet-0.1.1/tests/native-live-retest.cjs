'use strict';
// Actual LIVE observation via the running product owner, on an isolated QA save.
// Never sends a message, gift, like or follow. No personal sender data in report.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const qa=path.resolve(process.argv[2]||''),account=process.argv[3],duration=Number(process.argv[4]||90000);
assert.ok(qa.includes('outputs'+path.sep+'carrot-planet-current-steam-qa-'));
assert.match(account,/^[a-z0-9_.]{2,32}$/);assert.ok(duration>=30000&&duration<=180000);
const session=JSON.parse(fs.readFileSync(path.join(qa,'session-final.json'),'utf8')),control=path.join(session.qaGame,'control');
const journal=path.join(session.data,'slot1/tikmng-work-v1.json'),settings=path.join(session.data,'tikmng-actions-v1.json');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
function read(file){try{return JSON.parse(fs.readFileSync(file,'utf8'))}catch{return null}}
const state=()=>read(path.join(control,'state.json'));
function send(Action,Amount=1,Text=''){const Id='live-retest-'+crypto.randomUUID(),p=path.join(control,'inbox',Id+'.json');fs.writeFileSync(p+'.tmp',JSON.stringify({Id,Action,Amount,Text}));fs.renameSync(p+'.tmp',p);return Id}
const statuses=[],commands=new Map(),samples=[],errors=new Set();let start,connectedAt,lastStatus,nextSample=0;
(async()=>{
 const before=state();assert.ok(before?.worldReady&&!before.checkpointBlocked&&Date.parse(before.checkedAt)>Date.now()-2000,'Fresh native QA world required');
 const settingsBefore=hash(fs.readFileSync(settings));
 send('collect',20000);await sleep(1800);
 const existing=read(path.join(control,'bridge-status.json'));
 if(!['connected','connecting'].includes(existing?.status)||existing?.username!==account)send('connect',1,account);
 start=Date.now();
 while(Date.now()-start<duration){const ms=Date.now()-start,s=state(),status=read(path.join(control,'bridge-status.json'));
  if(status&&status.status!==lastStatus){lastStatus=status.status;statuses.push({ms,status:lastStatus,message:String(status.message||'').slice(0,240)});console.log(JSON.stringify(statuses.at(-1)));if(lastStatus==='connected'&&connectedAt===undefined)connectedAt=ms}
  for(const n of fs.readdirSync(path.join(control,'inbox')).filter(n=>n.endsWith('.json'))){const c=read(path.join(control,'inbox',n));if(c?.Source&&!commands.has(c.Id))commands.set(c.Id,{ms,idHash:hash(c.Id).slice(0,16),source:c.Source,action:c.Action,amount:c.Amount,triggers:c.Triggers,giftCount:c.GiftCount,hasSender:!!c.Sender,hasHandle:!!c.SenderHandle,hasAvatar:!!c.Avatar,avatarExists:!!c.Avatar&&fs.existsSync(c.Avatar),nativeReceipt:false,noticeObserved:false})}
  if(ms>=nextSample){const receipts=new Set(read(journal)?.Receipts||[]);for(const [id,c]of commands){if(receipts.has(id))c.nativeReceipt=true;if(ms-c.ms<2000&&s?.actionNoticeCount>0)c.noticeObserved=true}
   if(s){samples.push({ms,grown:s.grown,pendingPlant:s.pendingPlant,pendingCollect:s.pendingCollect,notices:s.actionNoticeCount,helpers:s.activeHelpers});if(s.worldError)errors.add(s.worldError);if(s.checkpointBlocked)errors.add('checkpointBlocked');if(s.demoEndVisible)errors.add('demoEndVisible');if(ms>5000&&Date.parse(s.checkedAt)<Date.now()-5000)errors.add('staleNativeState')}
   nextSample=ms+250;
  }
  await sleep(20);
 }
 send('disconnect');await sleep(1000);const receipts=new Set(read(journal)?.Receipts||[]);for(const[id,c]of commands)if(receipts.has(id))c.nativeReceipt=true;
 const outgoing=read(path.join(session.data,'tikmng-outgoing-v1.json')),after=state(),report={at:new Date().toISOString(),scope:'actual LIVE via product owner and current native Steam build; no purchased test gifts or synthetic LIVE packets',account,durationMs:Date.now()-start,connectedAtMs:connectedAt,statuses,commands:[...commands.values()],uniqueObservedCommands:commands.size,nativeAcceptedObservedCommands:[...commands.values()].filter(c=>c.nativeReceipt).length,pendingOutgoing:outgoing?.pending?.length||0,settingsUnchanged:settingsBefore===hash(fs.readFileSync(settings)),errors:[...errors],final:{grown:after?.grown,pendingPlant:after?.pendingPlant,pendingCollect:after?.pendingCollect,blocked:after?.checkpointBlocked,error:after?.worldError},samples};
 const file=path.join(qa,'live-retest-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json');fs.writeFileSync(file,JSON.stringify(report,null,2));console.log(JSON.stringify({...report,commands:report.commands.length,samples:samples.length,file}));
 assert.ok(connectedAt!==undefined,'Actual LIVE did not connect');assert.deepEqual(report.errors,[]);assert.ok(report.settingsUnchanged);assert.ok(report.commands.every(c=>c.nativeReceipt),'Every observed LIVE command must be accepted by native receipt journal');
})().catch(e=>{try{send('disconnect')}catch{}console.error(e);process.exitCode=1});
