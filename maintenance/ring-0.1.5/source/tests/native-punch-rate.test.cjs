'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../tools/spectator-native.js'),'utf8');
const timing=source.slice(source.indexOf('const punchRateScale='),source.indexOf('// Consecutive identical commands'));
const values=vm.runInNewContext(timing+'\n({punchRateScale,punchMotionMs,punchRecoveryMs,finishGraceMs})');
function fixture(){
  const ctx={...values,punches:[0,1].map(()=>({pending:0,pendingA:0,pendingB:0,until:0,nextAt:0,issued:0,awaitingContact:false})),
    orders:[[],[]],orderCursor:[0,0],livingSafety:[{recovering:false},{recovering:false}],
    rootDistance:2.5,rawHeadWorld:[],torsoFacingErrorDeg:[0,0],torsoTurnRateDeg:[0,0],ringHealth:[100,100],scoredSwing:[0,0],messages:[],
    geomDistance:()=>1,closestPoints:null,send:value=>ctx.messages.push(value)};
  const score=source.slice(source.indexOf('function scoreContact('),source.indexOf('function nativeMatchControls('));
  const issue=source.slice(source.indexOf('function activeStrike('),source.indexOf('function needsNativeGuard('));
  const rpc=source.slice(source.indexOf('  punch(request){'),source.indexOf('  stop(){'));
  vm.runInNewContext(score+'\n'+issue+'\nconst rpc=({'+rpc+'});globalThis.request=rpc.punch;',Object.assign(ctx,{
    started:true,finished:false,knockoutAt:0,damagePerHit:15,seenPunches:new Set()}));
  return{ctx,queue:(side,count=3)=>ctx.request({side,count,damage:2,eventId:'viewer-'+side})};
}

test('configured start rate uses a bounded 225 ms simulation cycle without changing the solver clock',()=>{
  assert.ok(Math.abs(values.punchMotionMs-175)<1e-10);
  assert.equal(values.punchRecoveryMs,100/2);
  assert.ok(Math.abs(450/(values.punchMotionMs+values.punchRecoveryMs)-2)<1e-12);
  assert.ok(values.finishGraceMs<values.punchRecoveryMs,'A missed contact settles before the next command slot');
});

test('each corner starts promptly on its own complete cycle and keeps damage single-use',()=>{
  const {ctx,queue}=fixture();queue(0);queue(1);
  for(let now=1000;now<=3000;now++){
    ctx.checkGloves(null,null,now);
    ctx.issuePunch(0,now);ctx.issuePunch(1,now);
  }
  const starts=ctx.messages.filter(m=>m.type==='punch'),hits=ctx.messages.filter(m=>m.type==='hit');
  assert.deepEqual(starts.map(m=>m.side),[0,1,0,1,0,1]);
  assert.deepEqual(starts.map(m=>m.simulationMs),[1000,1000,1225,1225,1450,1450]);
  assert.deepEqual(hits.map(m=>m.damage),[2,2,2,2,2,2]);assert.deepEqual(ctx.ringHealth,[94,94]);
  assert.ok(hits.every(m=>m.contact==='settled'));
  ctx.checkGloves(null,null,9000);assert.equal(ctx.messages.filter(m=>m.type==='hit').length,6);
});

test('a new viewer action never waits for the opposite corner to retract its glove',()=>{
  const {ctx,queue}=fixture();queue(0);ctx.issuePunch(0,1000);
  queue(1);ctx.issuePunch(1,1001);
  assert.equal(ctx.punches[1].issued,1);
  assert.equal(ctx.messages.filter(m=>m.type==='punch').at(-1).simulationMs,1001);
});

test('a queued swing waits to face its target but does not wait for a moving stance to stop',()=>{
  const {ctx,queue}=fixture();queue(0);
  ctx.torsoFacingErrorDeg[0]=80;ctx.issuePunch(0,1000);
  ctx.torsoFacingErrorDeg[0]=10;ctx.torsoTurnRateDeg[0]=500;ctx.issuePunch(0,1001);
  assert.equal(ctx.punches[0].pending,3);assert.equal(ctx.punches[0].issued,0);
  ctx.torsoTurnRateDeg[0]=40;ctx.issuePunch(0,1002);
  assert.equal(ctx.punches[0].issued,1);assert.equal(ctx.punches[0].pending,2);
});

test('no command starts during the held input, release or unresolved contact windows',()=>{
  const {ctx,queue}=fixture();queue(0);ctx.issuePunch(0,1000);
  assert.equal(ctx.activeStrike(1174.999),true);assert.equal(ctx.activeStrike(1175),false);
  for(const now of [1174.999,1175,1212.499,1224.999])ctx.issuePunch(0,now);
  assert.equal(ctx.punches[0].issued,1,'Even after the release, unresolved contact serializes starts');
  ctx.checkGloves(null,null,1225);ctx.issuePunch(0,1225);
  assert.equal(ctx.punches[0].issued,2);
});

test('recovery and out-of-range waits retain queued viewer commands and event replay protection',()=>{
  const {ctx,queue}=fixture();queue(0);assert.equal(queue(0).duplicate,true);
  assert.equal(ctx.punches[0].pending,3);
  ctx.livingSafety[1].recovering=true;ctx.issuePunch(0,1000);
  assert.equal(ctx.punches[0].issued,0);assert.equal(ctx.punches[0].pending,3);
  ctx.livingSafety[1].recovering=false;ctx.rootDistance=3;ctx.issuePunch(0,1001);
  assert.equal(ctx.punches[0].issued,0);assert.equal(ctx.punches[0].pending,3);
  ctx.rootDistance=2.8;ctx.issuePunch(0,1002);
  assert.equal(ctx.punches[0].issued,1);assert.equal(ctx.punches[0].pending,2);
});

for(const side of [0,1]){
  test(`corner ${side} admits exact signed 30-degree/240-degree-per-second bounds and rejects outside or unknown alignment`,()=>{
    const cases=[
      ['positive angle, positive rate boundary',30,240,true],
      ['positive angle, negative rate boundary',30,-240,true],
      ['negative angle, positive rate boundary',-30,240,true],
      ['negative angle, negative rate boundary',-30,-240,true],
      ['just inside positive boundaries',29.999999,239.999999,true],
      ['just inside negative boundaries',-29.999999,-239.999999,true],
      ['just outside positive angle',30.000001,0,false],
      ['just outside negative angle',-30.000001,0,false],
      ['just outside positive rate',0,240.000001,false],
      ['just outside negative rate',0,-240.000001,false],
      ['null angle',null,0,false],
      ['NaN angle',NaN,0,false],
      ['null rate',0,null,false],
      ['NaN rate',0,NaN,false],
    ];
    for(const [label,angle,rate,expected] of cases){
      const {ctx,queue}=fixture();queue(side);
      ctx.torsoFacingErrorDeg[side]=angle;ctx.torsoTurnRateDeg[side]=rate;
      // An unavailable opposite corner's heading must not gate this corner.
      ctx.torsoFacingErrorDeg[1-side]=null;ctx.torsoTurnRateDeg[1-side]=NaN;
      assert.equal(ctx.alignedForPunch(side),expected,label);
      assert.equal(ctx.alignedForPunch(1-side),false,'Other corner retains its own invalid measurement');
      assert.equal(ctx.punches[side].pending,3,'The alignment predicate must not consume a viewer action');
      ctx.issuePunch(side,1000);
      assert.equal(ctx.punches[side].issued,expected?1:0,label+' controls actual punch admission');
      assert.equal(ctx.punches[side].pending,expected?2:3,label+' preserves or consumes exactly one queued action');
    }
  });
}

test('QA traces identify their own queued swing and hit without changing production batching',()=>{
  const {ctx}=fixture();
  for(const [i,traceId] of ['qa-1','qa-2',undefined,undefined].entries())
    ctx.request({side:0,count:1,damage:2,eventId:'trace-'+i,...(traceId?{traceId}:{})});
  assert.equal(ctx.orders[0].length,3,'Ordinary requests still coalesce');
  for(let now=1000;now<2500;now++){
    ctx.checkGloves(null,null,now);ctx.issuePunch(0,now);
  }
  for(const type of ['punch','hit'])
    assert.deepEqual(ctx.messages.filter(m=>m.type===type).map(m=>m.traceId),['qa-1','qa-2',undefined,undefined]);
  assert.equal(ctx.ringHealth[1],92);
});


test('dense replayed arrivals drain on complete short cycles without serializing corners',()=>{
 const {ctx}=fixture();
 for(let i=0;i<20;i++)for(const side of [0,1]){
  const event={side,count:1,damage:1,eventId:'dense-'+side+'-'+i};
  assert.ok(ctx.request(event).accepted);assert.ok(ctx.request(event).duplicate);
 }
 for(let now=1000;now<6000;now+=7){ctx.checkGloves(null,null,now);ctx.issuePunch(0,now);ctx.issuePunch(1,now);}
 const starts=ctx.messages.filter(e=>e.type==='punch'),hits=ctx.messages.filter(e=>e.type==='hit');
 assert.equal(starts.length,40);assert.equal(hits.length,40);assert.deepEqual(ctx.ringHealth,[80,80]);
 for(const side of [0,1]){
  const own=starts.filter(e=>e.side===side);assert.equal(own[0].simulationMs,1000);
  for(let i=1;i<own.length;i++)assert.ok(own[i].simulationMs-own[i-1].simulationMs<=235,'Recovery must not stall a dense burst');
 }
 assert.ok(ctx.punches.every(p=>p.pending===0&&!p.awaitingContact));
});
