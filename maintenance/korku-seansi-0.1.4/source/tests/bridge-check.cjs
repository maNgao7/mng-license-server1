'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {createBridge}=require('../bridge/main.cjs');
const {defaults,validateSettings,internalSettings}=require('../bridge/settings.cjs');
const {atomicJSON,readJSON}=require('../bridge/storage.cjs');
const context={username:'owner',roomId:'7560000000000000001'};
const digest=value=>require('node:crypto').createHash('sha256').update(JSON.stringify(value)).digest('hex');
const actionState=(f,actionEpoch,actionsBlocked)=>atomicJSON(path.join(f.game,'control/state.json'),{schema:1,actionEpoch,actionsBlocked});
test('jumpscare keeps the actual gift sender portrait on its durable command and does not replay it',t=>{
 const f=fixture(t);f.open();const avatar='https://p16-sign.tiktokcdn.com/tikmng-offline-qa.png';
 const payload={...gift(1,'portrait-one'),user:{id:'123456789',uniqueId:'viewer',nickname:'Viewer',avatarLarge:{urlList:[avatar]}}};
 assert.equal(f.bridge.ingest('gift',payload,context),true);f.bridge.tick();
 const command=f.commands()[0];assert.equal(command.action,'jumpscare');assert.equal(command.sender,'viewer');assert.equal(command.avatar,avatar);
 assert.equal(command.giftId,'5269');assert.equal(typeof command.giftName,'string');
 f.ack('queued');assert.equal(f.bridge.ingest('gift',payload,context),false);assert.equal(f.commands().length,0);
});
function fixture(t){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-market-'));
 const game=path.join(root,'game'),data=path.join(root,'data');fs.mkdirSync(game);fs.mkdirSync(data);
 const settings={...defaults(),rules:[{giftId:'5269',action:'jumpscare',amount:1,soundId:''}],
 like:{enabled:true,threshold:100,action:'jumpscare',amount:1,soundId:''},follow:{enabled:true,action:'jumpscare',amount:1,soundId:''}};
 atomicJSON(path.join(data,'tikmng-actions-v1.json'),settings);
 const calls=[];let bridge;
 const open=()=>bridge=createBridge({game,data,liveFactory:options=>({start:async name=>{calls.push(name);options.onStatus({status:'connected',username:name,roomId:context.roomId});},stop(){},close(){}})});
 const commands=()=>fs.readdirSync(path.join(game,'control/inbox')).filter(f=>f.endsWith('.json')).map(f=>readJSON(path.join(game,'control/inbox',f)));
 const ack=(status='accepted')=>{for(const c of commands()){atomicJSON(path.join(data,'receipts',c.id+'.json'),{id:c.id,status,command:c});fs.unlinkSync(path.join(game,'control/inbox','command-'+c.id+'.json'));}bridge.tick();};
 t.after(()=>{bridge?.close();const resolved=fs.realpathSync(root);assert.equal(path.dirname(resolved),fs.realpathSync(os.tmpdir()));fs.rmSync(resolved,{recursive:true});});
 return {game,data,settings,calls,open,commands,ack,get bridge(){return bridge;}};
}
function gift(count,msg,type=0){return {username:'viewer',giftId:'5269',giftType:type,groupId:type?'combo':undefined,repeatCount:count,common:{msgId:msg},eventId:'wrapper-'+msg};}
test('no startup LIVE connection, explicit connection only and one owner',async t=>{
 const f=fixture(t);f.open();f.bridge.tick();assert.deepEqual(f.calls,[]);
 const statusFile=path.join(f.game,'control/live-status.json');
 let idle=readJSON(statusFile);assert.equal(idle.status,'disconnected');assert.ok(Number.isFinite(Date.parse(idle.at)));
 atomicJSON(statusFile,{...idle,at:'2000-01-01T00:00:00.000Z'});
 f.bridge.tick();idle=readJSON(statusFile);assert.ok(Date.now()-Date.parse(idle.at)<2000);assert.deepEqual(f.calls,[]);
 assert.throws(()=>createBridge({game:f.game,data:f.data}),/already owns/);
 atomicJSON(path.join(f.game,'control/outbox/request-one.json'),{id:'connect-once',action:'connect',account:'owner'});
 f.bridge.tick();await Promise.resolve();assert.deepEqual(f.calls,['owner']);
 atomicJSON(path.join(f.game,'control/outbox/request-replay.json'),{id:'connect-once',action:'connect',account:'owner'});
 f.bridge.tick();assert.deepEqual(f.calls,['owner']);
});
test('duplicate gift delivers once, genuinely new gift delivers again, receipt survives restart',t=>{
 const f=fixture(t);f.open();assert.equal(f.bridge.ingest('gift',gift(1,'one'),context),true);f.bridge.tick();
 assert.equal(f.commands().length,1);f.ack('queued');assert.equal(f.bridge.pending,0);
 assert.equal(f.bridge.ingest('gift',{...gift(1,'one'),eventId:'different-wrapper'},context),false);
 f.bridge.close();f.open();assert.equal(f.bridge.ingest('gift',gift(1,'one'),context),false);
 assert.equal(f.bridge.ingest('gift',gift(1,'two'),context),true);f.bridge.tick();assert.equal(f.commands().length,1);f.ack();
});
test('five cumulative gifts total five units, final and stale combo packets do not repeat',t=>{
 const f=fixture(t);f.open();let total=0;
 for(const [n,id] of [[2,'a'],[2,'a'],[5,'b'],[5,'final'],[3,'stale']]){
  f.bridge.ingest('gift',gift(n,id,1),context);f.bridge.tick();total+=f.commands().reduce((a,c)=>a+c.amount,0);f.ack();
 }assert.equal(total,5);
});
test('like thresholds earn again, duplicated like/follow packets do not',t=>{
 const f=fixture(t);f.open();let total=0;
 const ingest=(type,p)=>{f.bridge.ingest(type,{username:'viewer',...p},context);f.bridge.tick();total+=f.commands().reduce((a,c)=>a+c.amount,0);f.ack();};
 ingest('like',{likeCount:70,common:{msgId:'l1'}});ingest('like',{likeCount:30,common:{msgId:'l2'}});
 ingest('like',{likeCount:30,common:{msgId:'l2'},eventId:'mirror'});ingest('like',{likeCount:100,common:{msgId:'l3'}});
 ingest('follow',{common:{msgId:'f1'}});ingest('follow',{common:{msgId:'f2'}});assert.equal(total,3);
});
test('queued native ownership permits a later effect immediately without repeating the first',t=>{
 const f=fixture(t);f.open();f.bridge.ingest('gift',gift(1,'long'),context);f.bridge.tick();
 const original=f.commands()[0];f.ack('applying');f.bridge.ingest('gift',gift(1,'instant'),context);f.bridge.tick();
 assert.equal(f.commands().length,1);assert.notEqual(f.commands()[0].id,original.id);f.ack();assert.equal(f.bridge.pending,0);
});
test('corrupt settings are preserved and reported, no reset or connection',t=>{
 const f=fixture(t);const file=path.join(f.data,'tikmng-actions-v1.json');fs.writeFileSync(file,'{broken');f.open();f.bridge.tick();
 assert.equal(fs.readFileSync(file,'utf8'),'{broken');assert.equal(f.bridge.status.status,'error');assert.deepEqual(f.calls,[]);
});
test('saved settings persist, local noise is valid and unsafe sound paths are rejected',t=>{
 const f=fixture(t);f.open();f.bridge.close();f.open();assert.deepEqual(readJSON(path.join(f.data,'tikmng-actions-v1.json')),f.settings);
 assert.equal(validateSettings({...defaults(),rules:[{giftId:'5269',action:'noise',amount:1,soundId:''}]}).rules[0].soundId,'');
 assert.throws(()=>validateSettings({...defaults(),rules:[{giftId:'5269',action:'noise',amount:1,soundId:'../outside'}]}),/soundId/);
 assert.throws(()=>validateSettings({...f.settings,rules:[f.settings.rules[0],f.settings.rules[0]]}),/duplicate/);
});

test('enabled native local-noise gift, like and follow save and dispatch without requiring a sound file',t=>{
 const f=fixture(t);f.settings.rules=[{giftId:'5269',action:'noise',amount:2,soundId:''}];
 f.settings.like={enabled:true,threshold:100,action:'noise',amount:1,soundId:''};
 f.settings.follow={enabled:true,action:'noise',amount:3,soundId:''};
 const file=path.join(f.data,'tikmng-actions-v1.json');atomicJSON(file,f.settings);const saved=fs.readFileSync(file,'utf8');
 f.open();actionState(f,800,false);
 for(const [type,payload,amount] of [['gift',gift(1,'native-local'),2],['like',{username:'local.viewer',likeCount:100,common:{msgId:'like-local'}},1],['follow',{username:'local.viewer',common:{msgId:'follow-local'}},3]]){
  assert.equal(f.bridge.ingest(type,payload,context),true);f.bridge.tick();const command=f.commands()[0];
  assert.deepEqual([command.action,command.soundId,command.amount,command.source],['noise','',amount,type]);f.ack();
 }
 f.bridge.close();f.open();assert.equal(fs.readFileSync(file,'utf8'),saved);assert.equal(f.bridge.status.status,'disconnected');
});
test('bridge stops with its game process and releases both ownership locks',async t=>{
 const f=fixture(t);const {spawn}=require('node:child_process');
 const child=spawn(process.execPath,[path.resolve(__dirname,'../bridge/main.cjs'),'--game',f.game,'--data',f.data,'--parent-pid','2147483000'],{stdio:['ignore','pipe','pipe']});
 let error='';child.stderr.on('data',v=>error+=v);
 const code=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{child.kill();reject(new Error('Bridge did not stop'));},6000);child.on('exit',code=>{clearTimeout(timer);resolve(code);});child.on('error',reject);});
 assert.equal(code,0,error);assert.equal(fs.existsSync(path.join(f.game,'control/bridge-owner.lock')),false);assert.equal(fs.existsSync(path.join(f.data,'bridge-owner.lock')),false);
});

test('reverse mouse seconds persist; new units extend, duplicate/combo-close/restart do not replay',t=>{
 const f=fixture(t);
 f.settings.rules[0]={giftId:'5269',action:'reverse_mouse',amount:12,soundId:''};
 atomicJSON(path.join(f.data,'tikmng-actions-v1.json'),validateSettings(f.settings));f.open();
 let seconds=0;
 for(const [count,id] of [[1,'reverse-a'],[1,'reverse-a'],[1,'reverse-b']]){
  f.bridge.ingest('gift',gift(count,id),context);f.bridge.tick();
  for(const command of f.commands()){assert.equal(command.action,'reverse_mouse');seconds+=command.amount;}
  f.ack('queued');
 }
 assert.equal(seconds,24);
 f.bridge.close();f.open();assert.equal(f.bridge.ingest('gift',gift(1,'reverse-a'),context),false);
 for(const [count,id] of [[2,'combo-a'],[5,'combo-b'],[5,'combo-close'],[3,'combo-stale']]){
  f.bridge.ingest('gift',gift(count,id,1),context);f.bridge.tick();
  seconds+=f.commands().reduce((n,c)=>n+c.amount,0);f.ack();
 }
 assert.equal(seconds,84);assert.deepEqual(readJSON(path.join(f.data,'tikmng-actions-v1.json')),validateSettings(f.settings));
});

test('reverse seconds bind to each new like threshold and one follow per room',t=>{
 const f=fixture(t);f.settings.like={enabled:true,threshold:100,action:'reverse_mouse',amount:7,soundId:''};
 f.settings.follow={enabled:true,action:'reverse_mouse',amount:9,soundId:''};
 atomicJSON(path.join(f.data,'tikmng-actions-v1.json'),validateSettings(f.settings));f.open();
 const delivered=[];
 for(const [type,payload] of [['like',{likeCount:70,common:{msgId:'r-l1'}}],['like',{likeCount:30,common:{msgId:'r-l2'}}],
  ['like',{likeCount:30,common:{msgId:'r-l2'},eventId:'mirror'}],['like',{likeCount:200,common:{msgId:'r-l3'}}],
  ['follow',{common:{msgId:'r-f1'}}],['follow',{common:{msgId:'r-f2'}}]]){
  f.bridge.ingest(type,{username:'viewer',...payload},context);f.bridge.tick();
  delivered.push(...f.commands().map(c=>[c.action,c.source,c.amount]));f.ack();
 }
 assert.deepEqual(delivered,[['reverse_mouse','like',7],['reverse_mouse','like',14],['reverse_mouse','follow',9]]);
});

test('reverse validation uses explicit seconds limits and preserves unrelated settings',()=>{
 for(const type of ['rules','like','follow'])for(const amount of [1,3600]){
  const value=defaults(),rule={action:'reverse_mouse',amount,soundId:''};
  if(type==='rules')value.rules=[{giftId:'5269',...rule}];else value[type]={...value[type],...rule,enabled:true};
  assert.doesNotThrow(()=>validateSettings(value));
 }
 for(const amount of [0,-1,1.5,3601,'10',NaN])assert.throws(()=>validateSettings({...defaults(),rules:[{giftId:'5269',action:'reverse_mouse',amount}]}),/seconds/);
 const old={...defaults(),account:'owner',rules:[{giftId:'5269',action:'jumpscare',amount:3,soundId:'keep_this'}]};
 assert.deepEqual(validateSettings(old),{...old,rules:old.rules.map(rule=>({...rule,durationSeconds:0,volumePercent:180,startSeconds:0,endSeconds:0}))});
 assert.throws(()=>validateSettings({...defaults(),rules:[{giftId:'5269',action:'jumpscare',amount:1001}]}),/effects count/);
});

test('sound controls default to 180 percent and persist each binding without modifying trigger counts',t=>{
 const f=fixture(t);
 const custom={action:'noise',amount:2,soundId:'memati-elma',durationSeconds:1.5,volumePercent:180};
 f.settings.rules=[{giftId:'5269',...custom}];
 f.settings.like={enabled:true,threshold:100,...custom,volumePercent:65};
 f.settings.follow={enabled:true,...custom,durationSeconds:4,volumePercent:240};
 const value=validateSettings(f.settings);atomicJSON(path.join(f.data,'tikmng-actions-v1.json'),value);f.open();
 const run=(type,packet)=>{assert.equal(f.bridge.ingest(type,packet,context),true);f.bridge.tick();const [c]=f.commands();f.ack();return c;};
 const giftCommand=run('gift',gift(3,'sound-gift'));
 assert.deepEqual([giftCommand.soundId,giftCommand.amount,giftCommand.durationSeconds,giftCommand.volumePercent],['memati-elma',6,1.5,180]);
 assert.equal(f.bridge.ingest('gift',gift(3,'sound-gift'),context),false);
 const like=run('like',{username:'viewer',likeCount:200,common:{msgId:'sound-like'}});
 assert.deepEqual([like.amount,like.durationSeconds,like.volumePercent],[4,1.5,65]);
 const follow=run('follow',{username:'viewer',common:{msgId:'sound-follow'}});
 assert.deepEqual([follow.amount,follow.durationSeconds,follow.volumePercent],[2,4,240]);
 f.bridge.close();f.open();assert.deepEqual(readJSON(path.join(f.data,'tikmng-actions-v1.json')),value);
 assert.equal(f.bridge.ingest('gift',gift(3,'sound-gift'),context),false);
 for(const [field,bad] of [['durationSeconds',-1],['durationSeconds',121],['durationSeconds',NaN],['volumePercent',-1],['volumePercent',301],['volumePercent','180']])
  assert.throws(()=>validateSettings({...defaults(),rules:[{giftId:'5269',...custom,[field]:bad}]}));
 const migrated=validateSettings({...defaults(),rules:[{giftId:'5269',action:'noise',amount:1,soundId:'memati-elma'}]});
 assert.equal(migrated.rules[0].volumePercent,180);assert.equal(migrated.rules[0].durationSeconds,0);
});

for(const action of ['health_add','health_remove']){
 test(action+' gift combo delivers one then two new health units, never duplicate or closing packets',t=>{
  const f=fixture(t);
  f.settings.rules=[{giftId:'5269',action,amount:1,soundId:'',durationSeconds:2.5,volumePercent:75}];
  const saved=validateSettings(f.settings);atomicJSON(path.join(f.data,'tikmng-actions-v1.json'),saved);f.open();
  let lives=3;const changes=[],amounts=[];
  const run=(count,id,extra={})=>{
   const accepted=f.bridge.ingest('gift',{...gift(count,id,1),...extra},context);f.bridge.tick();
   for(const command of f.commands()){
    assert.equal(command.action,action);assert.equal(command.source,'gift');
    assert.deepEqual([command.durationSeconds,command.volumePercent],[2.5,75]);
    amounts.push(command.amount);lives=action==='health_add'?lives+command.amount:Math.max(1,lives-command.amount);changes.push(lives);
   }
   f.ack();return accepted;
  };
  assert.equal(run(1,'health-combo-first'),true);
  assert.equal(run(1,'health-combo-first',{eventId:'mirror-health-first'}),false);
  assert.equal(run(3,'health-combo-third'),true);
  assert.equal(run(3,'health-combo-close',{repeatEnd:true}),false);
  assert.equal(run(2,'health-combo-stale'),false);
  f.bridge.close();f.open();
  assert.equal(run(3,'health-combo-third',{repeatEnd:true}),false);
  assert.deepEqual(amounts,[1,2]);assert.deepEqual(changes,action==='health_add'?[4,6]:[2,1]);
  assert.equal(f.bridge.pending,0);assert.deepEqual(readJSON(path.join(f.data,'tikmng-actions-v1.json')),saved);
 });

 test(action+' rewards each new like threshold and only one follow per sender in the same room',t=>{
  const f=fixture(t);
  f.settings.like={enabled:true,threshold:100,action,amount:4,soundId:'',durationSeconds:1.25,volumePercent:65};
  f.settings.follow={enabled:true,action,amount:7,soundId:'',durationSeconds:3,volumePercent:240};
  atomicJSON(path.join(f.data,'tikmng-actions-v1.json'),validateSettings(f.settings));f.open();
  const delivered=[];
  const run=(type,payload,room=context)=>{
   const accepted=f.bridge.ingest(type,{username:'viewer',...payload},room);f.bridge.tick();
   delivered.push(...f.commands().map(c=>[c.action,c.source,c.amount,c.durationSeconds,c.volumePercent]));f.ack();return accepted;
  };
  assert.equal(run('like',{likeCount:70,common:{msgId:'health-l1'}}),false);
  assert.equal(run('like',{likeCount:30,common:{msgId:'health-l2'}}),true);
  assert.equal(run('like',{likeCount:30,common:{msgId:'health-l2'},eventId:'health-like-mirror'}),false);
  assert.equal(run('like',{likeCount:250,common:{msgId:'health-l3'}}),true);
  assert.equal(run('follow',{common:{msgId:'health-f1'}}),true);
  f.bridge.close();f.open();
  assert.equal(run('like',{likeCount:250,common:{msgId:'health-l3'}}),false);
  assert.equal(run('like',{likeCount:50,common:{msgId:'health-l4'}}),true);
  assert.equal(run('follow',{common:{msgId:'health-f2'}}),false);
  assert.equal(run('follow',{username:'another_viewer',common:{msgId:'health-f3'}}),true);
  assert.deepEqual(delivered,[[action,'like',4,1.25,65],[action,'like',8,1.25,65],
   [action,'follow',7,3,240],[action,'like',4,1.25,65],[action,'follow',7,3,240]]);
  const nextRoom={...context,roomId:'7560000000000000002'};
  assert.equal(run('like',{likeCount:50,common:{msgId:'health-next-l1'}},nextRoom),false);
  assert.equal(run('like',{likeCount:50,common:{msgId:'health-next-l2'}},nextRoom),true);
  assert.equal(run('follow',{common:{msgId:'health-f2'}},nextRoom),true);
  assert.deepEqual(delivered.slice(-2),[[action,'like',4,1.25,65],[action,'follow',7,3,240]]);
 });

 test(action+' pending commands retain native action and sound fields through restart without redelivery',t=>{
  const f=fixture(t);
  f.settings.rules=[{giftId:'5269',action,amount:5,soundId:'memati-elma',durationSeconds:4.5,volumePercent:210}];
  const saved=validateSettings(f.settings);atomicJSON(path.join(f.data,'tikmng-actions-v1.json'),saved);f.open();
  assert.equal(f.bridge.ingest('gift',gift(3,'health-pending'),context),true);f.bridge.tick();
  const [first]=f.commands();assert.equal(first.amount,15);assert.equal(first.action,action);
  assert.deepEqual([first.soundId,first.durationSeconds,first.volumePercent],['memati-elma',4.5,210]);
  const pendingFile=path.join(f.data,'bridge-pending-v1.json');
  const journal=readJSON(pendingFile);assert.equal(journal.pending.length,1);assert.deepEqual(journal.pending[0].command,first);
  f.bridge.close();f.open();f.bridge.tick();
  assert.equal(f.bridge.status.status,'disconnected');assert.equal(f.bridge.pending,1);assert.deepEqual(f.commands(),[first]);
  assert.equal(f.bridge.ingest('gift',gift(3,'health-pending'),context),false);f.ack('queued');
  assert.equal(f.bridge.pending,0);assert.equal(f.bridge.ingest('gift',gift(1,'health-new'),context),true);f.bridge.tick();
  const [next]=f.commands();assert.equal(next.amount,5);assert.equal(next.action,action);assert.notEqual(next.id,first.id);f.ack();
  assert.deepEqual(readJSON(path.join(f.data,'tikmng-actions-v1.json')),saved);
 });

 test(action+' aggregates up to one million exactly and rejects excess without consuming a new receipt',t=>{
  const f=fixture(t);f.settings.rules=[{giftId:'5269',action,amount:1000,soundId:''}];
  atomicJSON(path.join(f.data,'tikmng-actions-v1.json'),validateSettings(f.settings));f.open();
  assert.equal(f.bridge.ingest('gift',gift(1000,'health-exact-limit'),context),true);f.bridge.tick();
  const [command]=f.commands();assert.equal(command.action,action);assert.equal(command.amount,1000000);f.ack();
  const pendingFile=path.join(f.data,'bridge-pending-v1.json'),before=readJSON(pendingFile);
  assert.equal(f.bridge.ingest('gift',gift(1001,'health-over-limit'),context),false);
  assert.equal(f.bridge.status.status,'error');assert.match(f.bridge.status.message,/capacity/);
  assert.deepEqual(readJSON(pendingFile),before);assert.deepEqual(f.commands(),[]);
  // Restart with a smaller binding: the rejected event was not silently lost.
  f.bridge.close();f.settings.rules[0].amount=1;
  atomicJSON(path.join(f.data,'tikmng-actions-v1.json'),validateSettings(f.settings));f.open();
  assert.equal(f.bridge.ingest('gift',gift(1001,'health-over-limit'),context),true);f.bridge.tick();
  assert.equal(f.commands()[0].amount,1001);f.ack();
  assert.equal(f.bridge.ingest('gift',gift(1000,'health-exact-limit'),context),false);
 });
}

test('health binding limits are counts for gifts, likes and follows; duration and volume survive validation',()=>{
 for(const action of ['health_add','health_remove'])for(const type of ['rules','like','follow']){
  for(const amount of [1,1000]){
   const value=defaults(),rule={action,amount,soundId:'',durationSeconds:2.5,volumePercent:225};
   if(type==='rules')value.rules=[{giftId:'5269',...rule}];else value[type]={...value[type],...rule,enabled:true};
   const validated=validateSettings(value),binding=type==='rules'?validated.rules[0]:validated[type];
   assert.deepEqual([binding.action,binding.amount,binding.durationSeconds,binding.volumePercent],[action,amount,2.5,225]);
   const internal=internalSettings(validated),mapped=type==='rules'?internal.rules[0]:internal.interactions[type];
   assert.ok(['fart_small','fart_big'].includes(mapped.action));assert.equal(mapped.amount,amount);
  }
  for(const amount of [0,-1,1.5,1001,1000000,'1',NaN]){
   const value=defaults(),rule={action,amount,soundId:''};
   if(type==='rules')value.rules=[{giftId:'5269',...rule}];else value[type]={...value[type],...rule,enabled:true};
   assert.throws(()=>validateSettings(value),/health count/);
  }
 }
 const old=defaults();old.rules=[{giftId:'5269',action:'jumpscare',amount:3,soundId:'keep_this',durationSeconds:1.75,volumePercent:42}];
 assert.deepEqual(validateSettings(old),{...old,rules:old.rules.map(rule=>({...rule,startSeconds:0,endSeconds:0}))});
});

test('stage bindings accept explicit counts without sound or changes to existing settings',()=>{
 const old=validateSettings({...defaults(),account:'owner',escapeSeconds:37,winGoal:23,giftContinuity:true,
  rules:[{giftId:'5269',action:'noise',amount:2,soundId:'memati-elma',durationSeconds:4,volumePercent:65,startSeconds:.5,endSeconds:2},
   {giftId:'5270',action:'jumpscare',amount:3},{giftId:'5271',action:'health_add',amount:4},
   {giftId:'5272',action:'health_remove',amount:5}],
  like:{enabled:true,threshold:123,action:'reverse_mouse',amount:7},
  follow:{enabled:true,action:'noise',amount:2,soundId:'memati-elma'}});
 const before=structuredClone(old);
 for(const [action,verb] of [['stage_up','fart_small'],['stage_down','fart_big']])for(const type of ['rules','like','follow']){
  const withBinding=amount=>{
   const rule={action,amount};
   return {...old,[type]:type==='rules'?[...old.rules,{giftId:'5273',...rule}]:{...old[type],...rule,soundId:''}};
  };
  for(const amount of [1,1000]){
   const input=withBinding(amount),snapshot=structuredClone(input),validated=validateSettings(input);
   const binding=type==='rules'?validated.rules.at(-1):validated[type];
   assert.deepEqual([binding.action,binding.amount,binding.soundId],[action,amount,'']);
   const mapped=internalSettings(validated),internal=type==='rules'?mapped.rules.at(-1):mapped.interactions[type];
   assert.deepEqual([internal.action,internal.amount],[verb,amount]);
   assert.deepEqual({...validated,[type]:old[type]},old);assert.deepEqual(input,snapshot);
  }
  for(const amount of [0,-1,1.5,1001,'1',null,undefined,NaN,Infinity])
   assert.throws(()=>validateSettings(withBinding(amount)),/stage count from 1 to 1000/);
 }
 assert.deepEqual(old,before);assert.deepEqual(validateSettings(old),before);
 assert.deepEqual(defaults().rules,[]);assert.equal(defaults().like.action,'noise');assert.equal(defaults().follow.action,'noise');
});

for(const action of ['stage_up','stage_down']){
 test(action+' gifts dispatch once per genuine unit and combo delta, preserving epochs, digests and terminal cancellation',t=>{
  const f=fixture(t),file=path.join(f.data,'tikmng-actions-v1.json');
  f.settings.rules=[{giftId:'5269',action,amount:3}];
  const saved=validateSettings(f.settings);atomicJSON(file,saved);const settingsBytes=fs.readFileSync(file,'utf8');
  f.open();actionState(f,1301,false);
  assert.equal(f.bridge.ingest('gift',gift(1,'stage-first'),context),true);f.bridge.tick();
  const first=f.commands()[0];
  assert.deepEqual([first.action,first.amount,first.soundId,first.source,first.actionEpoch,first.blockedAtEnqueue],
   [action,3,'','gift',1301,false]);
  const files=[path.join(f.data,'bridge-pending-v1.json'),path.join(f.data,'bridge-dispatch',first.id+'.json'),
   path.join(f.game,'control/inbox','command-'+first.id+'.json')];
  const bytes=files.map(file=>fs.readFileSync(file,'utf8'));
  assert.equal(readJSON(files[1]).digest,digest(first));
  actionState(f,1302,true);f.bridge.close();f.open();f.bridge.tick();
  assert.deepEqual(f.commands(),[first]);assert.deepEqual(files.map(file=>fs.readFileSync(file,'utf8')),bytes);
  assert.equal(f.bridge.ingest('gift',{...gift(1,'stage-first'),eventId:'stage-mirror'},context),false);f.ack('queued');
  actionState(f,1303,false);const delivered=[first];
  const run=(packet,expected,status='accepted')=>{
   assert.equal(f.bridge.ingest('gift',packet,context),expected);f.bridge.tick();const commands=f.commands();
   assert.equal(commands.length,expected?1:0);
   for(const command of commands){
    assert.deepEqual([command.action,command.soundId,command.source,command.actionEpoch,command.blockedAtEnqueue],
     [action,'','gift',1303,false]);
    assert.equal(readJSON(path.join(f.data,'bridge-dispatch',command.id+'.json')).digest,digest(command));
    delivered.push(command);
   }
   f.ack(status);
  };
  run(gift(1,'stage-first'),false);run(gift(1,'stage-second'),true);
  run(gift(1,'stage-combo-one',1),true);
  run({...gift(1,'stage-combo-one',1),eventId:'stage-combo-mirror'},false);
  run(gift(3,'stage-combo-three',1),true,'cancelled');
  f.bridge.close();f.open();
  run(gift(1,'stage-second'),false);run(gift(3,'stage-combo-three',1),false);
  run({...gift(3,'stage-combo-close',1),repeatEnd:true},false);run(gift(2,'stage-combo-stale',1),false);
  assert.deepEqual(delivered.map(c=>c.amount),[3,3,3,6]);assert.equal(new Set(delivered.map(c=>c.id)).size,4);
  assert.equal(f.bridge.pending,0);assert.equal(f.bridge.status.status,'disconnected');assert.deepEqual(f.calls,[]);
  assert.equal(fs.readFileSync(file,'utf8'),settingsBytes);assert.deepEqual(readJSON(file),saved);
 });

 test(action+' rewards every new like threshold and one follow per sender without requiring sound',t=>{
  const f=fixture(t),file=path.join(f.data,'tikmng-actions-v1.json');
  f.settings.like={enabled:true,threshold:100,action,amount:4};f.settings.follow={enabled:true,action,amount:7};
  const saved=validateSettings(f.settings);atomicJSON(file,saved);const bytes=fs.readFileSync(file,'utf8');
  f.open();actionState(f,1401,false);const delivered=[];
  const run=(type,payload,expected)=>{
   assert.equal(f.bridge.ingest(type,{username:'viewer',...payload},context),expected);f.bridge.tick();
   const commands=f.commands();assert.equal(commands.length,expected?1:0);
   for(const command of commands){
    assert.deepEqual([command.action,command.soundId,command.actionEpoch,command.blockedAtEnqueue],[action,'',1401,false]);
    delivered.push([command.source,command.amount]);
   }
   f.ack();
  };
  run('like',{likeCount:70,common:{msgId:'stage-l1'}},false);
  run('like',{likeCount:30,common:{msgId:'stage-l2'}},true);
  run('like',{likeCount:30,common:{msgId:'stage-l2'},eventId:'stage-like-mirror'},false);
  run('like',{likeCount:250,common:{msgId:'stage-l3'}},true);
  run('follow',{common:{msgId:'stage-f1'}},true);f.bridge.close();f.open();
  run('like',{likeCount:250,common:{msgId:'stage-l3'}},false);
  run('like',{likeCount:50,common:{msgId:'stage-l4'}},true);
  run('follow',{common:{msgId:'stage-f1'}},false);run('follow',{common:{msgId:'stage-f2'}},false);
  run('follow',{username:'another_viewer',common:{msgId:'stage-f3'}},true);
  assert.deepEqual(delivered,[['like',4],['like',8],['follow',7],['like',4],['follow',7]]);
  assert.equal(f.bridge.pending,0);assert.equal(f.bridge.status.status,'disconnected');assert.deepEqual(f.calls,[]);
  assert.equal(fs.readFileSync(file,'utf8'),bytes);assert.deepEqual(readJSON(file),saved);
 });
}

test('legacy schema-1 settings gain round defaults without changing saved action bindings',()=>{
 const legacy={schema:1,account:'owner',
  rules:[{giftId:'5269',action:'health_add',amount:4,soundId:'',durationSeconds:2.5,volumePercent:75}],
  like:{enabled:true,threshold:123,action:'reverse_mouse',amount:7,soundId:'',durationSeconds:0,volumePercent:180},
  follow:{enabled:true,action:'noise',amount:2,soundId:'memati-elma',durationSeconds:4,volumePercent:240}};
 const before=JSON.parse(JSON.stringify(legacy));
 const normalized={...legacy,escapeSeconds:600,winGoal:10,giftContinuity:false,
  rules:legacy.rules.map(rule=>({...rule,startSeconds:0,endSeconds:0})),
  like:{...legacy.like,startSeconds:0,endSeconds:0},follow:{...legacy.follow,startSeconds:0,endSeconds:0}};
 assert.deepEqual(validateSettings(legacy),normalized);
 assert.deepEqual(legacy,before);
 assert.deepEqual(validateSettings({...legacy,escapeSeconds:30}),{...normalized,escapeSeconds:30});
 assert.deepEqual(validateSettings({...legacy,winGoal:25}),{...normalized,winGoal:25});
 const minimal=validateSettings({schema:1,account:'',rules:[]});
 assert.deepEqual(minimal,defaults());assert.equal(minimal.escapeSeconds,600);assert.equal(minimal.winGoal,10);
});

test('round settings validate integer ranges without coercion or input mutation',()=>{
 for(const [field,maximum] of [['escapeSeconds',86400],['winGoal',100000]]){
  for(const value of [1,maximum])assert.equal(validateSettings({...defaults(),[field]:value})[field],value);
  for(const value of [0,-1,maximum+1,1.5,'30',null,undefined,NaN,Infinity,-Infinity,true]){
   const settings={...defaults(),[field]:value};
   assert.throws(()=>validateSettings(settings),new RegExp(field));assert.ok(Object.is(settings[field],value));
  }
 }
});

test('custom duration and WIN goal persist while pending commands, counts and replay protection stay unchanged',t=>{
 const f=fixture(t);
 f.settings.escapeSeconds=30;f.settings.winGoal=25;
 f.settings.rules=[{giftId:'5269',action:'health_add',amount:2,soundId:'',durationSeconds:1.5,volumePercent:65}];
 f.settings.like={enabled:true,threshold:100,action:'reverse_mouse',amount:7,soundId:'',durationSeconds:0,volumePercent:180};
 f.settings.follow={enabled:true,action:'health_remove',amount:3,soundId:'',durationSeconds:2,volumePercent:240};
 let saved=validateSettings(f.settings);const settingsFile=path.join(f.data,'tikmng-actions-v1.json');
 atomicJSON(settingsFile,saved);f.open();
 assert.equal(f.bridge.ingest('gift',gift(3,'round-setting-gift'),context),true);f.bridge.tick();
 const [first]=f.commands();assert.equal(first.amount,6);assert.equal(first.action,'health_add');
 assert.deepEqual([first.durationSeconds,first.volumePercent],[1.5,65]);
 const pendingFile=path.join(f.data,'bridge-pending-v1.json'),pending=readJSON(pendingFile);
 // A settings change cannot rewrite a command that already belongs to native.
 saved={...saved,escapeSeconds:86400,winGoal:100000};atomicJSON(settingsFile,saved);f.bridge.tick();
 assert.deepEqual(f.commands(),[first]);assert.deepEqual(readJSON(pendingFile),pending);
 f.bridge.close();f.open();f.bridge.tick();
 assert.deepEqual(readJSON(settingsFile),saved);assert.deepEqual(f.commands(),[first]);
 assert.equal(f.bridge.ingest('gift',gift(3,'round-setting-gift'),context),false);f.ack('queued');
 const run=(type,packet)=>{assert.equal(f.bridge.ingest(type,packet,context),true);f.bridge.tick();const [command]=f.commands();f.ack();return command;};
 const second=run('gift',gift(1,'round-setting-new-gift'));assert.equal(second.amount,2);assert.notEqual(second.id,first.id);
 const like=run('like',{username:'viewer',likeCount:200,common:{msgId:'round-setting-like'}});
 assert.deepEqual([like.action,like.amount],['reverse_mouse',14]);
 const follow=run('follow',{username:'viewer',common:{msgId:'round-setting-follow'}});
 assert.deepEqual([follow.action,follow.amount,follow.durationSeconds,follow.volumePercent],['health_remove',3,2,240]);
 assert.equal(f.bridge.ingest('follow',{username:'viewer',common:{msgId:'round-setting-follow-again'}},context),false);
 assert.equal(f.bridge.pending,0);assert.deepEqual(readJSON(settingsFile),saved);assert.deepEqual(f.calls,[]);
});

test('trim ranges validate and normalize independently on gift, like and follow bindings',()=>{
 for(const type of ['rules','like','follow']){
  const settings=rule=>{
   const value=defaults();
   if(type==='rules')value.rules=[{giftId:'5269',...rule}];else value[type]={...value[type],enabled:true,...rule};
   return value;
  };
  const base={action:'noise',amount:2,soundId:'memati-elma',durationSeconds:9,volumePercent:65};
  for(const [startSeconds,endSeconds] of [[0,0],[0,120],[2,0],[.25,1.25],[120,0]]){
   const input=settings({...base,startSeconds,endSeconds}),copy=JSON.parse(JSON.stringify(input));
   const value=validateSettings(input),binding=type==='rules'?value.rules[0]:value[type];
   assert.deepEqual([binding.amount,binding.durationSeconds,binding.volumePercent,binding.startSeconds,binding.endSeconds],[2,9,65,startSeconds,endSeconds]);
   assert.deepEqual(input,copy);
  }
  for(const field of ['startSeconds','endSeconds'])for(const invalid of [-1,121,NaN,Infinity,-Infinity,'1',null,true])
   assert.throws(()=>validateSettings(settings({...base,startSeconds:0,endSeconds:0,[field]:invalid})),new RegExp(field));
  for(const [startSeconds,endSeconds] of [[1,1],[2,1],[120,120]])
   assert.throws(()=>validateSettings(settings({...base,startSeconds,endSeconds})),/startSeconds.*endSeconds/);
  const legacy=validateSettings(settings(base)),binding=type==='rules'?legacy.rules[0]:legacy[type];
  assert.deepEqual([binding.startSeconds,binding.endSeconds,binding.durationSeconds,binding.volumePercent],[0,0,9,65]);
 }
});

test('trim command snapshots survive settings edits and restart; combos, likes and follows keep exact counts',t=>{
 const f=fixture(t),file=path.join(f.data,'tikmng-actions-v1.json'),pendingFile=path.join(f.data,'bridge-pending-v1.json');
 f.settings.rules=[{giftId:'5269',action:'noise',amount:2,soundId:'memati-elma',durationSeconds:0,volumePercent:180,startSeconds:1,endSeconds:2.5}];
 f.settings.like={enabled:true,threshold:100,action:'noise',amount:3,soundId:'original03',durationSeconds:9,volumePercent:65,startSeconds:2,endSeconds:4};
 f.settings.follow={enabled:true,action:'noise',amount:1,soundId:'original04',durationSeconds:2,volumePercent:0,startSeconds:.25,endSeconds:0};
 let saved=validateSettings(f.settings);atomicJSON(file,saved);f.open();
 assert.equal(f.bridge.ingest('gift',gift(1,'trim-first',1),context),true);f.bridge.tick();
 const [first]=f.commands();
 assert.deepEqual([first.amount,first.startSeconds,first.endSeconds,first.durationSeconds,first.volumePercent],[2,1,2.5,0,180]);
 const pending=readJSON(pendingFile);assert.deepEqual(pending.pending[0].command,first);
 saved={...saved,rules:[{...saved.rules[0],startSeconds:.5,endSeconds:.75}]};atomicJSON(file,saved);f.bridge.tick();
 assert.deepEqual(f.commands(),[first]);assert.deepEqual(readJSON(pendingFile),pending);
 f.bridge.close();f.open();f.bridge.tick();
 assert.deepEqual(f.commands(),[first]);assert.deepEqual(readJSON(pendingFile),pending);
 assert.equal(f.bridge.ingest('gift',gift(1,'trim-first',1),context),false);f.ack('queued');
 const run=(type,payload)=>{
  assert.equal(f.bridge.ingest(type,payload,context),true);f.bridge.tick();const [command]=f.commands();
  assert.deepEqual(readJSON(pendingFile).pending[0].command,command);f.ack();return command;
 };
 const combo=run('gift',gift(3,'trim-third',1));
 assert.deepEqual([combo.amount,combo.startSeconds,combo.endSeconds,combo.durationSeconds],[4,.5,.75,0]);assert.notEqual(combo.id,first.id);
 assert.equal(f.bridge.ingest('gift',{...gift(3,'trim-close',1),repeatEnd:true},context),false);
 assert.equal(f.bridge.ingest('like',{username:'viewer',likeCount:70,common:{msgId:'trim-like-70'}},context),false);
 const like=run('like',{username:'viewer',likeCount:30,common:{msgId:'trim-like-30'}});
 assert.deepEqual([like.amount,like.startSeconds,like.endSeconds,like.durationSeconds,like.volumePercent],[3,2,4,9,65]);
 assert.equal(f.bridge.ingest('like',{username:'viewer',likeCount:30,common:{msgId:'trim-like-30'}},context),false);
 f.bridge.close();f.open();
 const nextLike=run('like',{username:'viewer',likeCount:200,common:{msgId:'trim-like-200'}});
 assert.deepEqual([nextLike.amount,nextLike.startSeconds,nextLike.endSeconds,nextLike.durationSeconds],[6,2,4,9]);
 const follow=run('follow',{username:'viewer',common:{msgId:'trim-follow'}});
 assert.deepEqual([follow.amount,follow.startSeconds,follow.endSeconds,follow.durationSeconds,follow.volumePercent],[1,.25,0,2,0]);
 assert.equal(f.bridge.ingest('follow',{username:'viewer',common:{msgId:'trim-follow-replay'}},context),false);
 assert.deepEqual(readJSON(file),saved);assert.equal(f.bridge.pending,0);assert.deepEqual(f.calls,[]);
});

test('legacy pending commands stay byte-identical while new commands explicitly default trim to zero',t=>{
 const f=fixture(t);f.open();assert.equal(f.bridge.ingest('gift',gift(1,'legacy-trim'),context),true);
 const file=path.join(f.data,'bridge-pending-v1.json');f.bridge.close();
 const saved=readJSON(file),legacy=saved.pending[0].command;delete legacy.startSeconds;delete legacy.endSeconds;atomicJSON(file,saved);
 f.open();f.bridge.tick();assert.deepEqual(f.commands(),[legacy]);
 f.bridge.close();f.open();f.bridge.tick();assert.deepEqual(f.commands(),[legacy]);f.ack();
 assert.equal(f.bridge.ingest('gift',gift(1,'legacy-trim'),context),false);
 assert.equal(f.bridge.ingest('gift',gift(1,'new-trim-defaults'),context),true);f.bridge.tick();
 assert.deepEqual([f.commands()[0].startSeconds,f.commands()[0].endSeconds],[0,0]);f.ack();
});

test('invalid durable trim range is reported before dispatch and its pending journal is preserved',t=>{
 const f=fixture(t);f.open();assert.equal(f.bridge.ingest('gift',gift(1,'invalid-durable-trim'),context),true);
 const file=path.join(f.data,'bridge-pending-v1.json');f.bridge.close();
 const saved=readJSON(file);saved.pending[0].command.startSeconds=2;saved.pending[0].command.endSeconds=1;atomicJSON(file,saved);
 const bytes=fs.readFileSync(file,'utf8');f.open();f.bridge.tick();
 assert.equal(f.bridge.status.status,'error');assert.match(f.bridge.status.message,/startSeconds.*endSeconds/);
 assert.equal(fs.readFileSync(file,'utf8'),bytes);assert.deepEqual(f.commands(),[]);
 assert.deepEqual(fs.readdirSync(path.join(f.data,'bridge-dispatch')),[]);
});

test('gift continuity defaults OFF, validates only booleans and preserves all saved bindings',t=>{
 const f=fixture(t),file=path.join(f.data,'tikmng-actions-v1.json');
 const legacy={...f.settings};delete legacy.giftContinuity;
 const normalized=validateSettings(legacy);assert.equal(defaults().giftContinuity,false);
 assert.equal(normalized.giftContinuity,false);assert.equal(Object.hasOwn(legacy,'giftContinuity'),false);
 for(const enabled of [true,false]){
  const saved=validateSettings({...legacy,giftContinuity:enabled});
  assert.deepEqual({...saved,giftContinuity:false},normalized);
  atomicJSON(file,saved);f.open();actionState(f,701,true);
  assert.equal(f.bridge.ingest('gift',gift(1,'continuity-'+enabled),context),true);f.bridge.tick();
  const command=f.commands()[0];assert.equal(command.actionEpoch,701);assert.equal(command.blockedAtEnqueue,true);
  assert.equal(fs.existsSync(path.join(f.data,'receipts',command.id+'.json')),false); // Native decides, even while blocked.
  f.ack('cancelled');f.bridge.close();f.open();
  assert.deepEqual(readJSON(file),saved);assert.equal(f.bridge.ingest('gift',gift(1,'continuity-'+enabled),context),false);
  f.bridge.close();
 }
 for(const bad of [0,1,'false','true',null,undefined,[],{}])
  assert.throws(()=>validateSettings({...legacy,giftContinuity:bad}),/giftContinuity.*boolean/);
});

test('cancelled native receipts are terminal across restart and release the next command without replay',t=>{
 const f=fixture(t);f.open();actionState(f,801,false);
 assert.equal(f.bridge.ingest('gift',gift(1,'cancel-first'),context),true);
 assert.equal(f.bridge.ingest('gift',gift(1,'cancel-second'),context),true);f.bridge.tick();
 const first=f.commands()[0],marker=path.join(f.data,'bridge-dispatch',first.id+'.json'),bytes=fs.readFileSync(marker,'utf8');
 atomicJSON(path.join(f.data,'receipts',first.id+'.json'),{id:first.id,status:'cancelled',message:'Old action epoch.'});
 fs.unlinkSync(path.join(f.game,'control/inbox','command-'+first.id+'.json'));
 f.bridge.close();f.open();f.bridge.tick();
 assert.equal(f.bridge.status.status,'disconnected');assert.equal(f.bridge.pending,1);
 assert.equal(f.commands().length,1);assert.notEqual(f.commands()[0].id,first.id);assert.equal(fs.readFileSync(marker,'utf8'),bytes);
 f.ack('cancelled');assert.equal(f.bridge.pending,0);f.bridge.close();f.open();f.bridge.tick();
 for(const id of ['cancel-first','cancel-second'])assert.equal(f.bridge.ingest('gift',gift(1,id),context),false);
 assert.deepEqual(f.commands(),[]);assert.equal(f.bridge.status.status,'disconnected');
 assert.equal(f.bridge.ingest('gift',gift(1,'cancel-new'),context),true);f.bridge.tick();f.ack();
 assert.equal(f.bridge.pending,0);assert.deepEqual(f.calls,[]);
});

test('epoch and blocked metadata capture fresh ingest state for every source and retain pending and dispatch digests',t=>{
 const f=fixture(t);f.open();actionState(f,901,false);
 assert.equal(f.bridge.ingest('gift',gift(1,'epoch-head'),context),true);f.bridge.tick();
 actionState(f,902,true);assert.equal(f.bridge.ingest('gift',gift(1,'epoch-death'),context),true);
 actionState(f,903,true);assert.equal(f.bridge.ingest('like',{username:'viewer',likeCount:100,common:{msgId:'epoch-like'}},context),true);
 actionState(f,904,false);assert.equal(f.bridge.ingest('follow',{username:'viewer',common:{msgId:'epoch-follow'}},context),true);
 const file=path.join(f.data,'bridge-pending-v1.json'),bytes=fs.readFileSync(file,'utf8');
 const commands=readJSON(file).pending.map(row=>row.command);
 assert.deepEqual(commands.map(c=>[c.source,c.actionEpoch,c.blockedAtEnqueue]),
  [['gift',901,false],['gift',902,true],['like',903,true],['follow',904,false]]);
 const head=commands[0],marker=path.join(f.data,'bridge-dispatch',head.id+'.json');
 const target=path.join(f.game,'control/inbox','command-'+head.id+'.json');
 const markerBytes=fs.readFileSync(marker,'utf8'),targetBytes=fs.readFileSync(target,'utf8');
 assert.equal(readJSON(marker).digest,digest(head));
 actionState(f,999,false);f.bridge.close();f.open();f.bridge.tick();f.bridge.tick();
 assert.equal(fs.readFileSync(file,'utf8'),bytes);assert.equal(fs.readFileSync(marker,'utf8'),markerBytes);
 assert.equal(fs.readFileSync(target,'utf8'),targetBytes);
 for(const expected of commands){
  assert.deepEqual(f.commands(),[expected]);
  const sent=readJSON(path.join(f.data,'bridge-dispatch',expected.id+'.json'));
  assert.equal(sent.digest,digest(expected));assert.equal(Object.hasOwn(sent,'pendingDigest'),false);
  f.ack('cancelled');assert.equal(f.bridge.status.status,'disconnected');
 }
 assert.equal(f.bridge.pending,0);assert.deepEqual(f.bridge.status.eventsSummary.counts,{gift:0,comment:0,like:0,follow:0});
 assert.deepEqual(f.calls,[]);
});

test('undispatched epochless backlog gets a stale native snapshot while its durable pending bytes stay unchanged',t=>{
 const f=fixture(t);f.open();assert.equal(f.bridge.ingest('gift',gift(1,'legacy-epoch'),context),true);f.bridge.close();
 const file=path.join(f.data,'bridge-pending-v1.json'),saved=readJSON(file),legacy=saved.pending[0].command;
 delete legacy.actionEpoch;delete legacy.blockedAtEnqueue;atomicJSON(file,saved);
 const pendingBytes=fs.readFileSync(file,'utf8');actionState(f,1001,false);f.open();f.bridge.tick();
 const stale={...legacy,actionEpoch:0,blockedAtEnqueue:true};assert.deepEqual(f.commands(),[stale]);
 const marker=path.join(f.data,'bridge-dispatch',legacy.id+'.json'),markerBytes=fs.readFileSync(marker,'utf8');
 const target=path.join(f.game,'control/inbox','command-'+legacy.id+'.json'),targetBytes=fs.readFileSync(target,'utf8');
 assert.deepEqual(readJSON(marker),{schema:1,id:legacy.id,digest:digest(stale),pendingDigest:digest(legacy)});
 assert.equal(fs.readFileSync(file,'utf8'),pendingBytes);
 actionState(f,1002,false);f.bridge.close();f.open();f.bridge.tick();
 assert.equal(f.bridge.status.status,'disconnected');assert.equal(fs.readFileSync(file,'utf8'),pendingBytes);
 assert.equal(fs.readFileSync(marker,'utf8'),markerBytes);assert.equal(fs.readFileSync(target,'utf8'),targetBytes);
 f.ack('cancelled');assert.equal(f.bridge.pending,0);
 f.bridge.close();f.open();assert.equal(f.bridge.ingest('gift',gift(1,'legacy-epoch'),context),false);
});

test('already dispatched epochless commands keep their original native inbox and journal digests',t=>{
 const f=fixture(t);f.open();assert.equal(f.bridge.ingest('gift',gift(1,'owned-legacy-epoch'),context),true);f.bridge.close();
 const file=path.join(f.data,'bridge-pending-v1.json'),saved=readJSON(file),legacy=saved.pending[0].command;
 delete legacy.actionEpoch;delete legacy.blockedAtEnqueue;atomicJSON(file,saved);
 const marker=path.join(f.data,'bridge-dispatch',legacy.id+'.json'),target=path.join(f.game,'control/inbox','command-'+legacy.id+'.json');
 atomicJSON(marker,{schema:1,id:legacy.id,digest:digest(legacy)});atomicJSON(target,legacy);
 const files=[file,marker,target],bytes=files.map(file=>fs.readFileSync(file,'utf8'));
 actionState(f,1101,true);f.open();f.bridge.tick();actionState(f,1102,false);f.bridge.close();f.open();f.bridge.tick();
 assert.equal(f.bridge.status.status,'disconnected');assert.deepEqual(f.commands(),[legacy]);
 assert.deepEqual(files.map(file=>fs.readFileSync(file,'utf8')),bytes);
 f.ack('cancelled');assert.equal(f.bridge.pending,0);
});

test('missing epoch is conservatively blocked; malformed fresh metadata never consumes the event receipt',t=>{
 const f=fixture(t);f.open();assert.equal(f.bridge.ingest('gift',gift(1,'unknown-state'),context),true);f.bridge.tick();
 assert.deepEqual([f.commands()[0].actionEpoch,f.commands()[0].blockedAtEnqueue],[0,true]);f.ack('cancelled');
 for(const [index,[epoch,blocked]] of [[0,false],[-1,false],[2147483648,false],[1.5,false],['12',false],[12,'false'],[12,null]].entries()){
  actionState(f,epoch,blocked);assert.equal(f.bridge.ingest('gift',gift(1,'bad-state-'+index),context),false);
  assert.equal(f.bridge.status.status,'error');assert.match(f.bridge.status.message,/Native action(Epoch|sBlocked)/);
  assert.equal(f.bridge.pending,0);assert.deepEqual(f.commands(),[]);
  f.bridge.close();actionState(f,1201,false);f.open();
  assert.equal(f.bridge.ingest('gift',gift(1,'bad-state-'+index),context),true);f.bridge.tick();f.ack();
 }
});
