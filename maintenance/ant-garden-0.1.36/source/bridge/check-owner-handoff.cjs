'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const {EventEmitter}=require('node:events');
const {runDesktop,atomic}=require('../desktop.cjs');
const {validateHandoff}=require('./lib/owner-handoff.cjs');
const request={schema:1,id:crypto.randomUUID(),at:Date.now(),url:'http://127.0.0.1:12345/',token:'a'.repeat(64),username:'owner'};
for(const bad of [{...request,at:0},{...request,url:'http://example.com/'},{...request,url:'https://127.0.0.1/'},{...request,token:'x'},{...request,url:'http://127.0.0.1:1/private'}])assert.throws(()=>validateHandoff(bad));
async function main(){
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'ant-handoff-')),io=path.join(root,'game/control'),data=path.join(root,'data');
 const app=new EventEmitter();Object.assign(app,{getPath:()=>root,setName(){},setPath(){},requestSingleInstanceLock:()=>true,whenReady:async()=>{},quit(){}});
 let current,created=0,closed=0;const environments=[];
 try{
  const bridge=runDesktop({app},{env:{ANT_GAME_ROOT:path.join(root,'game'),ANT_USER_DATA:data},setInterval:()=>1,clearInterval(){},ensureGame:async()=>({attached:true}),
   createLive(options){created++;environments.push(options.env);current=options;return {async start(username){options.onStatus({status:'connected',username,roomId:'handoff-room'});},stop(){},close(){closed++;}};}});
  await bridge.ready;const before=fs.readFileSync(path.join(data,'tikmng-actions-v1.json'));assert.equal(bridge.state().settings.rules.length,14);
  atomic(path.join(io,'owner-handoff.request.json'),request);await bridge.drain();
  assert.equal(created,2);assert.equal(closed,1);assert.equal(environments[1].MNG_SHARED_LIVE_TOKEN,request.token);assert.equal(bridge.state().status.status,'connected');
  const ack=JSON.parse(fs.readFileSync(path.join(io,'owner-handoff.result.json')));assert.equal(ack.accepted,true);assert.equal(ack.id,request.id);assert.ok(!JSON.stringify(ack).includes(request.token));assert.ok(!fs.existsSync(path.join(io,'owner-handoff.request.json')));
  atomic(path.join(io,'owner-handoff.request.json'),request);await bridge.drain();assert.equal(created,2);assert.equal(closed,1);
  assert.ok(before.equals(fs.readFileSync(path.join(data,'tikmng-actions-v1.json'))));assert.equal(bridge.state().settings.rules.length,14);assert.equal(bridge.state().gifts.length,905);
  atomic(path.join(io,'owner-handoff.request.json'),{...request,id:crypto.randomUUID(),url:'http://example.com/'});await bridge.drain();assert.equal(created,2);assert.equal(JSON.parse(fs.readFileSync(path.join(io,'owner-handoff.result.json'))).accepted,false);
  console.log('PASS: loopback owner handoff, same game, one old connection closed, idempotent retry, 14 unchanged actions, 905 gifts, no token in ack, invalid owner rejected.');
 }finally{app.emit('before-quit',{});assert.equal(path.dirname(root),fs.realpathSync(os.tmpdir()));fs.rmSync(root,{recursive:true,force:true});}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
