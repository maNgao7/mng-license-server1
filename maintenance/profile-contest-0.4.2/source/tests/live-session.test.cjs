const test=require('node:test'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {createLiveSession}=require('../lib/vendor/live-session.cjs');
function setup(){
  const jobs=new Map(),connections=[];let seq=0,time=0,events=0;
  const timers={setTimeout(fn,delay){const id=++seq;jobs.set(id,{fn,at:time+delay});return id;},clearTimeout(id){jobs.delete(id);}};
  const session=createLiveSession({timers,clock:()=>time,random:()=>.5,onEvent:()=>events++,createConnection:async()=>{
    const c=new EventEmitter();c.isConnected=false;c.connect=async()=>{c.isConnected=true;return {roomId:'123456',isConnected:true};};c.disconnect=()=>{c.isConnected=false;};connections.push(c);return c;
  }});
  return {session,connections,jobs,get events(){return events;},async advance(ms){time+=ms;for(const [id,job] of [...jobs])if(job.at<=time){jobs.delete(id);job.fn();}await new Promise(r=>setImmediate(r));}};
}
test('A malformed message does not disconnect a healthy SDK connection',async()=>{
  const f=setup();await f.session.start('host');const c=f.connections[0];
  c.emit('error',{info:'Websocket message decoding failed',exception:new Error('invalid frame')});
  c.emit('error',{info:'Failed to process decoded data',exception:new Error('unknown message')});
  assert.equal(f.session.status().status,'connected');assert.equal(c.isConnected,true);assert.equal(f.session.status().warningCount,2);
  c.emit('chat',{comment:'1'});assert.equal(f.events,1);await f.advance(10000);assert.equal(f.session.status().status,'connected');f.session.close();
});
test('Real disconnects reconnect automatically and retired connections cannot replay gifts',async()=>{
  const f=setup();await f.session.start('host');const old=f.connections[0];old.isConnected=false;old.emit('disconnected');
  assert.equal(f.session.status().status,'error');await f.advance(2000);assert.equal(f.connections.length,2);assert.equal(f.session.status().status,'connected');
  old.emit('gift',{giftId:'1'});assert.equal(f.events,0);f.connections[1].emit('gift',{giftId:'1'});assert.equal(f.events,1);
  f.session.stop();await f.advance(120000);assert.equal(f.connections.length,2);f.session.close();
});
test('Network errors are not mistaken for recoverable message errors',async()=>{
  const f=setup();await f.session.start('host');f.connections[0].emit('error',{info:'WebSocket Error after connecting',exception:new Error('socket closed')});
  assert.equal(f.session.status().status,'error');assert.equal(f.session.status().reason,'network');f.session.close();
});
