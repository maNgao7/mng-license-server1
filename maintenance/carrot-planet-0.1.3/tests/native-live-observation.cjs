'use strict';
// User-authorized native LIVE test; no messages/gifts/reactions are sent.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const qa=path.resolve(process.argv[2]||''),account=process.argv[3];
if(!qa.includes('carrot-planet-current-steam-qa-')||!/^[a-z0-9_.]{2,32}$/.test(account||''))throw Error('Use the isolated current-build QA session and a requested account.');
const session=JSON.parse(fs.readFileSync(path.join(qa,'session-final.json'),'utf8')),control=path.join(session.qaGame,'control');
const sleep=ms=>new Promise(r=>setTimeout(r,ms)),statuses=[],commands=new Map(),samples=[];
function read(name){try{return JSON.parse(fs.readFileSync(path.join(control,name),'utf8'))}catch{return null}}
function send(Action,Amount=1,Text=''){const id='live-qa-'+crypto.randomUUID(),f=path.join(control,'inbox',id+'.json');fs.writeFileSync(f+'.tmp',JSON.stringify({Id:id,Action,Amount,Text}));fs.renameSync(f+'.tmp',f)}
let previous;
(async()=>{
 const ready=read('state.json');if(!ready?.worldReady||ready.checkpointBlocked)throw Error('Native QA world is not ready.');
 send('collect',10000);await sleep(2500);send('connect',1,account);const started=Date.now();
 while(Date.now()-started<60000){
  const status=read('bridge-status.json'),s=read('state.json');
  if(status&&previous!==status.status){previous=status.status;statuses.push({ms:Date.now()-started,status:status.status,message:String(status.message||'').slice(0,240)});console.log(status.status)}
  for(const name of fs.readdirSync(path.join(control,'inbox')).filter(n=>n.endsWith('.json'))){try{const c=JSON.parse(fs.readFileSync(path.join(control,'inbox',name),'utf8'));if(c.Source&&!commands.has(c.Id))commands.set(c.Id,{ms:Date.now()-started,idHash:crypto.createHash('sha256').update(c.Id).digest('hex').slice(0,16),source:c.Source,action:c.Action,amount:c.Amount,triggers:c.Triggers,hasSender:!!c.Sender,hasAvatar:!!c.Avatar})}catch{}}
  if(s)samples.push({ms:Date.now()-started,grown:s.grown,pendingPlant:s.pendingPlant,pendingCollect:s.pendingCollect,notices:s.actionNoticeCount,blocked:s.checkpointBlocked,error:s.worldError});
  await sleep(15);
 }
 send('disconnect');await sleep(800);
 const file=path.join(session.data,'tikmng-outgoing-v1.json'),outgoing=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{};
 const final=read('state.json'),report={at:new Date().toISOString(),account,scope:'actual headless owner and current native Steam build; no purchased test gifts',statuses,commands:[...commands.values()],normalizationReceipts:outgoing.normalization?.receipts?.length||0,pendingOutgoing:outgoing.pending?.length||0,final:{grown:final?.grown,pendingPlant:final?.pendingPlant,pendingCollect:final?.pendingCollect,blocked:final?.checkpointBlocked,error:final?.worldError},samples};
 fs.writeFileSync(path.join(qa,account+'-native-live.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({...report,samples:samples.length}));
 if(!statuses.some(x=>x.status==='connected'))process.exitCode=1;
})().catch(e=>{send('disconnect');console.error(e);process.exitCode=1});
