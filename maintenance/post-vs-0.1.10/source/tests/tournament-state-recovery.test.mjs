import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { latestStateWriter } from '../src/sse-latest.mjs';
import { followTournamentState } from '../web/tournament-state-feed.mjs';

test('gift-only HP, clock, theme, pause and second icon changes are delivered', () => {
  let source;
  const shown=[];
  class Stream { constructor(){source=this;} close(){} }
  const window={performance:{now:()=>0},EventSource:Stream,setInterval(){return 1;},clearInterval(){},
    setTimeout(){return 2;},clearTimeout(){},fetch:async()=>({ok:false})};
  const stop=followTournamentState({streamUrl:'/events',stateUrl:'/state',window,render:state=>shown.push(state)});
  const base={phase:'fighting',match:{hp:{left:100,right:100},clockSeconds:8},giftBar:{left:0,right:0}};
  const updates=[base,{...base,match:{hp:{left:99,right:100},clockSeconds:7}},
    {...base,paused:true},{...base,askMode:true},
    {...base,giftConfig:{roseGifts:[{id:'5655',coins:1},{id:'99',coins:99}]}}];
  for(const state of updates)source.onmessage({data:JSON.stringify(state)});
  assert.equal(shown.length,updates.length);
  source.onmessage({data:JSON.stringify(updates.at(-1))});
  assert.equal(shown.length,updates.length,'Identical frames must not redraw');
  stop();
});

test('gift burst keeps the newest render per frame without building a render queue', () => {
  let source,frame;
  const shown=[];
  class Stream { constructor(){source=this;} close(){} }
  const window={performance:{now:()=>0},EventSource:Stream,setInterval(){return 1;},clearInterval(){},
    setTimeout(){return 2;},clearTimeout(){},fetch:async()=>({ok:false}),requestAnimationFrame(fn){frame=fn;return 1;},cancelAnimationFrame(){}};
  const stop=followTournamentState({streamUrl:'/events',stateUrl:'/state',window,render:state=>shown.push(state)});
  for(let i=0;i<1000;i++)source.onmessage({data:JSON.stringify({phase:'lobby',giftBar:{left:i,right:0}})});
  assert.equal(shown.length,0);
  frame();
  assert.equal(shown.length,1);
  assert.equal(shown[0].giftBar.left,999);
  stop();
});

test('slow widget keeps only the newest snapshot and does not queue heartbeats', () => {
  const response = new EventEmitter();
  const writes = [];
  response.write = text => { writes.push(text); return writes.length !== 1; };
  const writer = latestStateWriter(response);
  writer.send('initial');
  for (let n = 0; n < 1000; n++) writer.send('state-' + n);
  writer.heartbeat();
  assert.deepEqual(writes, ['initial']);
  response.emit('drain');
  assert.deepEqual(writes, ['initial', 'state-999']);
  response.emit('close');
  assert.equal(response.listenerCount('drain'), 0);
});

test('stalled stream recovers by polling, does not roll back a newer streamed snapshot, and reconnects', async () => {
  let time = 0, watchdog;
  const streams = [], requests = [], displayed = [];
  class Stream {
    constructor(url) { streams.push(this); this.url = url; }
    close() { this.closed = true; }
    push(state) { this.onmessage({data:JSON.stringify(state)}); }
  }
  const window = {
    performance:{now:()=>time}, EventSource:Stream,
    setInterval(fn){ watchdog=fn; return 1; }, clearInterval(){},
    setTimeout(){return 2;}, clearTimeout(){},
    fetch(){return new Promise(resolve=>requests.push(state=>resolve({ok:true,json:async()=>state})));},
  };
  const wait = () => new Promise(resolve=>setImmediate(resolve));
  const stop = followTournamentState({ streamUrl:'/events', stateUrl:'/state', window, render:state=>displayed.push(state.revision) });
  streams[0].push({phase:'fighting',revision:2});
  requests.shift()({phase:'fighting',revision:1});
  await wait();
  assert.deepEqual(displayed,[2]);
  time=3100;watchdog();
  requests.shift()({phase:'fighting',revision:3});
  await wait();
  assert.deepEqual(displayed,[2,3]);
  time=10500;watchdog();
  assert.equal(streams.length,2);
  assert.equal(streams[0].closed,true);
  streams[1].push({phase:'fighting',revision:4});
  requests.shift()({phase:'fighting',revision:3});
  await wait();
  assert.deepEqual(displayed,[2,3,4]);
  stop();
  assert.equal(streams[1].closed,true);
});
