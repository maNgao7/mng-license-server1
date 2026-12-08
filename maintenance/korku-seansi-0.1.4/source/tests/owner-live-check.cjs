'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),http=require('node:http'),crypto=require('node:crypto'),vm=require('node:vm'),{createRequire}=require('node:module'),{EventEmitter}=require('node:events');
const owner=require('../distribution/owner.cjs'),bridgeDirectory=path.resolve(__dirname,'../bridge');
const {createBridge}=require('../bridge/main.cjs'),storage=require('../bridge/storage.cjs'),{defaults}=require('../bridge/settings.cjs');
const evidence=path.resolve('D:/TikMnG-Startup-Hotfix-20261208/market-final-release/owner-tests');
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(check){const deadline=Date.now()+4000;while(Date.now()<deadline){if(check())return;await wait(10);}assert.ok(check(),'loopback condition timed out');}
function gift(id,count=1,group=''){return {username:'viewer',giftId:'5269',giftType:group?1:0,groupId:group||undefined,repeatCount:count,common:{msgId:id},eventId:'wrapper-'+id};}
async function fixture(t,{onConnect,write,baseline=false,nativeDelay=0}={}){
 fs.mkdirSync(evidence,{recursive:true});const root=fs.mkdtempSync(path.join(evidence,'case-')),game=path.join(root,'game'),data=path.join(root,'data');fs.mkdirSync(game);fs.mkdirSync(data);
 const settings={...defaults(),rules:[{giftId:'5269',action:'jumpscare',amount:1,soundId:''}],like:{enabled:true,threshold:100,action:'noise',amount:2,soundId:''},follow:{enabled:true,action:'jumpscare',amount:1,soundId:''}};
 storage.atomicJSON(path.join(data,'tikmng-actions-v1.json'),settings);const settingsBefore=fs.readFileSync(path.join(data,'tikmng-actions-v1.json'));
 const clients=new Map(),token=crypto.randomBytes(32).toString('hex');let connects=0,runtime;
 const send=(event,payload)=>{for(const response of clients.values())response.write('data: '+JSON.stringify({event,data:payload})+'\n\n');};
 const server=http.createServer(async(req,res)=>{
  if(req.headers.authorization!=='Bearer '+token){res.writeHead(403);res.end();return;}
  const url=new URL(req.url,'http://127.0.0.1'),id=url.searchParams.get('id');
  if(url.pathname==='/events'){
   res.writeHead(200,{'Content-Type':'text/event-stream'});clients.set(id,res);res.write('data: {"ready":true}\n\n');res.on('close',()=>clients.delete(id));return;
  }
  if(url.pathname==='/connect'){
   connects++;const custom=await onConnect?.({send,attempt:connects});
   res.writeHead(custom?.status||200,{'Content-Type':'application/json'});res.end(JSON.stringify(custom?.body||{ok:true,roomId:'7560000000000000001'}));return;
  }
  res.writeHead(404);res.end();
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const modules=path.dirname(path.dirname(createRequire('D:/TikMnG-Startup-Hotfix-20261208/launcher/source/main.js').resolve('ws/package.json')));
 const env={MARKET_GAME_ROOT:game,MARKET_USER_DATA:data,MARKET_LAUNCH_USERNAME:'broadcaster',MNG_SHARED_LIVE_URL:'http://127.0.0.1:'+server.address().port,MNG_SHARED_LIVE_TOKEN:token,BALLOON_NODE_MODULES:modules};
 let bridgeFactory=createBridge;
 if(write){const file=path.join(bridgeDirectory,'main.cjs'),req=createRequire(file),box={module:{exports:{}},require:name=>name==='./storage.cjs'?{...storage,atomicJSON:(file,value)=>write(file,value,storage.atomicJSON)}:req(name),process,Buffer,setInterval,clearInterval};vm.runInNewContext(fs.readFileSync(file,'utf8'),box,{filename:file});bridgeFactory=box.module.exports.createBridge;}
 if(baseline){const real=bridgeFactory;bridgeFactory=options=>{delete options.liveFactory;return real(options);};}
 const heartbeats=[],children=[],quits=[];
 const open=async(options={})=>{
  runtime=await owner.startRuntime({env:{...env},bridgeDirectory,bridgeFactory,readProcesses:async()=>[],seed(){},
   start(){const stateFile=path.join(game,'control/state.json'),prior=fs.existsSync(stateFile)?storage.readJSON(stateFile):{},publish=()=>storage.atomicJSON(stateFile,{actionEpoch:1,actionsBlocked:false,...prior,ready:true,at:new Date().toISOString()});if(nativeDelay){const timer=setTimeout(publish,nativeDelay);t.after(()=>clearTimeout(timer));}else publish();const child=new EventEmitter();Object.assign(child,{pid:1000000+children.length,exitCode:null,signalCode:null,kill(){this.signalCode='SIGTERM';this.emit('exit',null,'SIGTERM');}});children.push(child);return child;},
   quit:code=>quits.push(code),writeHeartbeat:value=>heartbeats.push(value),...options});
  storage.atomicJSON(path.join(game,'control/outbox/request-'+crypto.randomUUID()+'.json'),{id:crypto.randomUUID(),action:'connect',account:'broadcaster'});runtime.bridge.tick();return runtime;
 };
 const commands=()=>fs.readdirSync(path.join(game,'control/inbox')).filter(name=>/^command-.*\.json$/.test(name)).map(name=>storage.readJSON(path.join(game,'control/inbox',name)));
 const ack=(status='accepted')=>{const list=commands();for(const command of list){storage.atomicJSON(path.join(data,'receipts',command.id+'.json'),{id:command.id,status});fs.unlinkSync(path.join(game,'control/inbox','command-'+command.id+'.json'));}runtime.bridge.tick();return list;};
 const drain=()=>{const result=[];for(let i=0;i<40;i++){runtime.bridge.tick();if(!commands().length)break;result.push(...ack());}return result;};
 const connect=()=>{storage.atomicJSON(path.join(game,'control/outbox/request-'+crypto.randomUUID()+'.json'),{id:crypto.randomUUID(),action:'connect',account:'broadcaster'});runtime.bridge.tick();};
 t.after(async()=>{runtime?.close();for(const res of clients.values())res.destroy();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));assert.deepEqual(fs.readFileSync(path.join(data,'tikmng-actions-v1.json')),settingsBefore);assert.equal(path.dirname(root),evidence);fs.rmSync(root,{recursive:true,force:true});});
 return {game,data,send,open,commands,ack,drain,connect,heartbeats,children,quits,clients,get runtime(){return runtime;},get connects(){return connects;}};
}

for(const baseline of [true,false])test((baseline?'original shared adapter reproduces':'owner adapter preserves')+' a gift before the connect response',async t=>{
 const f=await fixture(t,{baseline,onConnect:async({send})=>{send('gift',gift('early'));await wait(25);}});await f.open();await until(()=>f.runtime.bridge.status.status==='connected');f.runtime.bridge.tick();assert.equal(f.commands().length,baseline?0:1);
});

test('a fresh early gift waits for this Unity launch epoch instead of becoming unknown stale backlog',async t=>{
 const f=await fixture(t,{nativeDelay:150,onConnect:async({send})=>{send('gift',gift('before-unity'));await wait(20);}});await f.open();await until(()=>f.runtime.bridge.status.status==='connected');assert.equal(f.runtime.bridge.status.eventsSummary.counts.gift,0);assert.equal(f.commands().length,0);
 await until(()=>f.runtime.bridge.pending===1);f.runtime.bridge.tick();const command=f.commands()[0];assert.equal(command.actionEpoch,1);assert.equal(command.blockedAtEnqueue,false);assert.equal(command.source,'gift');
});

test('actual owner loopback: duplicate once, distinct second once, growing combo only new units, bindings intact',async t=>{
 const f=await fixture(t);await f.open();await until(()=>f.runtime.bridge.status.status==='connected');
 for(const packet of [gift('first'),gift('first'),gift('second'),gift('combo-one',1,'combo'),gift('combo-three',3,'combo'),{...gift('combo-end',3,'combo'),repeatEnd:true},gift('combo-stale',2,'combo')])f.send('gift',packet);
 await until(()=>f.runtime.bridge.status.eventsSummary.counts.gift===7);const commands=f.drain();assert.equal(commands.reduce((n,c)=>n+c.amount,0),5);assert.equal(new Set(commands.map(c=>c.id)).size,commands.length);
});

test('pending commands and normalization survive owner restart/reconnect with original enqueue epoch',async t=>{
 const f=await fixture(t);await f.open();storage.atomicJSON(path.join(f.game,'control/state.json'),{actionEpoch:7,actionsBlocked:false});await until(()=>f.runtime.bridge.status.status==='connected');f.send('gift',gift('saved'));
 await until(()=>f.runtime.bridge.pending===1);f.runtime.bridge.tick();const before=f.commands()[0];assert.equal(before.actionEpoch,7);f.runtime.close();
 await f.open();await until(()=>f.runtime.bridge.status.status==='connected');f.send('gift',gift('saved'));f.send('gift',gift('new-second'));await until(()=>f.runtime.bridge.status.eventsSummary.counts.gift===2);
 const commands=f.drain();assert.equal(commands.length,2);assert.equal(commands[0].id,before.id);assert.equal(commands[0].actionEpoch,7);assert.equal(new Set(commands.map(c=>c.id)).size,2);
});

test('automatic transport reconnect keeps queued work and replays cannot earn twice',async t=>{
 const f=await fixture(t);await f.open();await until(()=>f.runtime.bridge.status.status==='connected');f.send('gift',gift('before-drop'));await until(()=>f.runtime.bridge.pending===1);
 for(const res of f.clients.values())res.destroy();await until(()=>f.connects>=2&&f.runtime.bridge.status.status==='connected');f.send('gift',gift('before-drop'));f.send('gift',gift('after-drop'));await until(()=>f.runtime.bridge.status.eventsSummary.counts.gift===3);
 assert.equal(f.drain().reduce((n,c)=>n+c.amount,0),2);
});

test('pending journal write failure is visible, kept in memory, committed before reconnect and never duplicated',async t=>{
 let fail=false;const f=await fixture(t,{write(file,value,save){if(fail&&path.basename(file)==='bridge-pending-v1.json'){fail=false;throw Object.assign(Error('disk full'),{code:'ENOSPC'});}return save(file,value);}});
 await f.open();await until(()=>f.runtime.bridge.status.status==='connected');fail=true;f.send('gift',gift('disk-event'));await until(()=>f.runtime.bridge.status.status==='error');assert.match(f.runtime.bridge.status.message,/kaydedilemedi/);assert.equal(f.runtime.bridge.pending,1);
 f.runtime.bridge.tick();assert.equal(storage.readJSON(path.join(f.data,'bridge-pending-v1.json')).pending.length,1);f.connect();await until(()=>f.runtime.bridge.status.status==='connected');f.send('gift',gift('disk-event'));await until(()=>f.runtime.bridge.status.eventsSummary.counts.gift===2);assert.equal(f.drain().length,1);
});

test('inbox failure after dispatch intent stays an explicit ambiguity, never silent success or unsafe replay',async t=>{
 let fail=false;const f=await fixture(t,{write(file,value,save){if(fail&&/^command-/.test(path.basename(file))){fail=false;throw Object.assign(Error('inbox disk failure'),{code:'EIO'});}return save(file,value);}});
 await f.open();await until(()=>f.runtime.bridge.status.status==='connected');f.send('gift',gift('ambiguous'));await until(()=>f.runtime.bridge.pending===1);fail=true;f.runtime.bridge.tick();assert.match(f.runtime.bridge.status.message,/inbox disk failure/);assert.equal(f.commands().length,0);assert.equal(f.runtime.bridge.pending,1);
 f.runtime.bridge.tick();assert.match(f.runtime.bridge.status.message,/disappeared without a receipt/);assert.equal(f.commands().length,0);assert.equal(f.runtime.bridge.pending,1);
});

test('continuity-off cancellation is terminal; a genuinely new gift uses the new epoch',async t=>{
 const f=await fixture(t);await f.open();await until(()=>f.runtime.bridge.status.status==='connected');storage.atomicJSON(path.join(f.game,'control/state.json'),{actionEpoch:10,actionsBlocked:false});f.send('gift',gift('old-round'));await until(()=>f.runtime.bridge.pending===1);f.runtime.bridge.tick();assert.equal(f.commands()[0].actionEpoch,10);
 storage.atomicJSON(path.join(f.game,'control/state.json'),{actionEpoch:11,actionsBlocked:true});assert.equal(f.ack('cancelled').length,1);assert.equal(f.runtime.bridge.pending,0);
 f.send('gift',gift('old-round'));f.send('gift',gift('new-round'));await until(()=>f.runtime.bridge.status.eventsSummary.counts.gift===3);f.runtime.bridge.tick();const next=f.commands();assert.equal(next.length,1);assert.equal(next[0].actionEpoch,11);assert.equal(next[0].blockedAtEnqueue,true);assert.equal(f.ack('queued').length,1);assert.equal(f.runtime.bridge.pending,0);
});

test('transient LIVE failure remains retryable and is not a fatal owner startup error',async t=>{
 const f=await fixture(t,{onConnect:()=>({status:503,body:{ok:false,error:'temporary network failure'}})});await f.open();await until(()=>f.heartbeats.some(h=>h.connection.status==='error'));
 const status=f.heartbeats.find(h=>h.connection.status==='error');assert.equal(status.error,'');assert.ok(status.connection.retryAt>Date.now());assert.deepEqual(f.quits,[]);
});

test('heartbeat disk errors retry without crashing the owner or discarding its bridge',async t=>{
 const f=await fixture(t);let writes=0;await f.open({writeHeartbeat:value=>{if(++writes===1)throw Object.assign(Error('heartbeat disk full'),{code:'ENOSPC'});f.heartbeats.push(value);}});
 assert.equal(f.runtime.heartbeatError,'heartbeat disk full');await until(()=>f.heartbeats.length>0);assert.equal(f.runtime.heartbeatError,'');assert.deepEqual(f.quits,[]);assert.equal(f.children[0].signalCode,null);
});

test('a status write failure while reporting a tick error cannot escape the owner timer',async t=>{
 let failures=0;const f=await fixture(t,{write(file,value,save){if(failures&&path.basename(file)==='live-status.json'){failures--;throw Object.assign(Error('status disk locked'),{code:'EPERM'});}return save(file,value);}});
 await f.open();await until(()=>f.runtime.bridge.status.status==='connected');f.send('gift',gift('retained-on-status-failure'));await until(()=>f.runtime.bridge.pending===1);failures=2;
 await until(()=>f.runtime.bridgeError==='status disk locked');assert.deepEqual(f.quits,[]);assert.equal(f.children[0].signalCode,null);assert.equal(f.runtime.bridge.pending,1);
 await until(()=>f.runtime.bridgeError==='');f.connect();await until(()=>f.runtime.bridge.status.status==='connected');assert.equal(f.drain().length,1);
});
