'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../tools/spectator-native.js'),'utf8');
const controlsSource=source.slice(source.indexOf('function nativeFacingTurn('),source.indexOf('function activeStrike('));
const nativeMatchControls=vm.runInNewContext(controlsSource+'\nnativeMatchControls',{});

test('approach strides tolerate normal hip swing, but a boxer facing away still uses a native pivot',()=>{
 const turn=vm.runInNewContext(controlsSource+'\nnativeFacingTurn',{});
 for(const angle of [-59,-50,-42,-31,31,42,50,59]){
  assert.equal(turn(false,angle,5),false);
  assert.deepEqual(Array.from(nativeMatchControls([24,18],0,22,false,true,angle,5,false,turn(false,angle,5))),[18,22]);
 }
 for(const angle of [-61,61,100,-160]){
  assert.equal(turn(false,angle,5),true);
  assert.deepEqual(Array.from(nativeMatchControls([22,18],0,22,false,true,angle,5,false,true)),[18,angle>0?26:27]);
 }
 assert.equal(turn(false,35,2.5),true,'close combat keeps its previous narrow facing limits');
 assert.equal(turn(true,17,5),false);
 assert.equal(turn(true,28,5),false,'Release the distant pivot before cancelling the next healthy stride');
 assert.equal(turn(true,29,5),true);
 for(const distance of [0,2.8,3.2,null,NaN]){
  assert.equal(turn(false,31,distance),true,'Close/unknown range keeps the tighter facing gate');
  assert.equal(turn(true,11,distance),true);
  assert.equal(turn(true,10,distance),false);
 }
});

test('normal stride sway cannot repeatedly cancel forward steps with alternating turn commands',()=>{
 const turn=vm.runInNewContext(controlsSource+'\nnativeFacingTurn',{});
 let turning=false;
 for(const angle of [15,23,19,27,21,29,18,-22,-28,-19]){
  turning=turn(turning,angle);assert.equal(turning,false);
  assert.deepEqual(Array.from(nativeMatchControls([22,18],0,22,false,false,angle,4,false,turning)),[22,18]);
 }
 for(const [angle,expected] of [[35,true],[25,true],[12,true],[9,false],[22,false]]){
  turning=turn(turning,angle);assert.equal(turning,expected);
 }
 assert.equal(turn(true,null),false);
});
test('native steps continue between swings and the native punch stance plants during a swing',()=>{
 const original=Object.freeze([21,22,7,18,24,8,21,9,13,10,27,11,18,12,29,6,13]);
 assert.deepEqual(Array.from(nativeMatchControls(original,0)),[22,18,24,27,29]);
 assert.deepEqual(Array.from(nativeMatchControls(original,12)),[12]);
});
test('without a native punch slot a viewer punch appends once, even to empty input',()=>{
 for(const original of [[18],[18,22,22,24]]){
   assert.deepEqual(Array.from(nativeMatchControls(original,0)),original);
   assert.deepEqual(Array.from(nativeMatchControls(original,7)),[7]);
 }
 assert.deepEqual(Array.from(nativeMatchControls([],0)),[18]);
 assert.deepEqual(Array.from(nativeMatchControls([13,14,15,16,17,19,21,22,25],7)),[7]);
});
test('idle close-range footwork uses native steps and preserves an active native step',()=>{
 assert.deepEqual(Array.from(nativeMatchControls([],0,24)),[24,18]);
 assert.deepEqual(Array.from(nativeMatchControls([21],12,25)),[12]);
 assert.deepEqual(Array.from(nativeMatchControls([21,22],12,25)),[12]);
 assert.deepEqual(Array.from(nativeMatchControls([21,22],0,25,true)),[18]);
});
test('a pending out-of-range viewer punch closes with the original forward step instead of retreating',()=>{
 const original=Object.freeze([21,23,24,27,18]);
 assert.deepEqual(Array.from(nativeMatchControls(original,0,24,false,true)),[27,18,22]);
 assert.deepEqual(Array.from(nativeMatchControls([21,22,22,25,20],0,25,false,true)),[18,22]);
 assert.deepEqual(Array.from(nativeMatchControls(original,0,24,false,false)),[23,24,27,18]);
 assert.deepEqual(Array.from(nativeMatchControls(original,7,24,true,true)),[7]);
});

test('closing retains every native pivot while filtering the bob/weave command',()=>{
 assert.deepEqual(Array.from(nativeMatchControls([21,23,24,25,26,27,28,29],0,22,false,true)),[26,27,28,29,22,18]);
});

test('off-target facing completes one native pivot before another forward or lateral step',()=>{
 assert.deepEqual(Array.from(nativeMatchControls([22,24,29,18],0,0,false,false,35)),[18,26]);
 assert.deepEqual(Array.from(nativeMatchControls([22,24,26,18],0,0,false,false,-80)),[18,27]);
 assert.deepEqual(Array.from(nativeMatchControls([22,24,18],0,0,false,false,10)),[22,24,18]);
 assert.deepEqual(Array.from(nativeMatchControls([22,24,26,18],7,0,true,false,80)),[7]);
});

test('in-range locomotion keeps native lateral steps rather than crossing or leaving the opponent',()=>{
 assert.deepEqual(Array.from(nativeMatchControls([22,23,24,18],0,25,false,false,0,2.3)),[24,18]);
 assert.deepEqual(Array.from(nativeMatchControls([22,23,18],0,25,false,false,0,2.3)),[18,25]);
 assert.deepEqual(Array.from(nativeMatchControls([22,23,18],0,25,false,false,0,1.6)),[23,18]);
 assert.deepEqual(Array.from(nativeMatchControls([22,23,18],7,25,true,false,0,2.3)),[7]);
});

test('an in-range queued exchange retains native guard and pivot without another travelling step',()=>{
 assert.deepEqual(Array.from(nativeMatchControls([22,23,24,25,18],0,24,false,false,0,2.5,true)),[18]);
 assert.deepEqual(Array.from(nativeMatchControls([22,23,24,25,18],0,24,false,false,40,2.5,true)),[18,26]);
 assert.deepEqual(Array.from(nativeMatchControls([22,23,24,25,18],0,24,false,true,0,3.2,true)),[18,22]);
 assert.deepEqual(Array.from(nativeMatchControls([24,18],0,25,false,false,0,2.5,false)),[24,18]);
});

test('an aligned boxer never inherits an unrelated AI pivot from another turn intention',()=>{
 for(const degrees of [-20,0,20])
  assert.deepEqual(Array.from(nativeMatchControls([22,26,27,28,29,18],0,0,false,false,degrees,3)),[22,18]);
});
const controlsHookSource=source.slice(source.indexOf('const controlsHook='),source.indexOf('let latest='));
for(const [original,expected] of [[[20],[18]],[[20,22],[18,22]],[[7],[18]],[[0],[18]],[[19,22],[22,18]]]){
 test('controlsHook writes native input '+JSON.stringify(original)+' as '+JSON.stringify(expected),()=>{
  for(const side of [0,1]){
   const bytes=Uint8Array.from(original);
   let length=bytes.length,onEnter;
   const owned={add:index=>({
     readU8:()=>bytes[index],
     writeU8:value=>{assert.ok(index>=0&&index<bytes.length);bytes[index]=value;},
   })};
   const vector={
     readU64:()=>({toNumber:()=>bytes.length}),
     add(offset){
       if(offset===8)return{readPointer:()=>owned};
       assert.equal(offset,16,'Only the owned vector length may change');
       return{readU64:()=>({toNumber:()=>length}),writeU64:value=>{length=Number(value);}};
     },
   };
   const ctx={
     gameModule:{base:{add:rva=>{assert.equal(rva,0x2995e80);return rva;}}},
     Interceptor:{attach(_address,callbacks){onEnter=callbacks.onEnter;return{detach(){}};}},
     started:true,finished:false,resumePhysics:false,knockoutAt:0,combatMs:1000,rootDistance:null,
     punches:[{until:0,filtered:0},{until:0,filtered:0}],issuePunch(){},
     nativeMatchControls,nativeFacingTurn:vm.runInNewContext(controlsSource+'\nnativeFacingTurn',{}),facingTurns:[false,false],nativeInputs:[[],[]],inputCodes:[[],[]],inputPolicy:[null,null],torsoFacingErrorDeg:[0,0],
     activeStrike:()=>false,
     nativeAllocate(){assert.fail('Same-length replacement must reuse the owned buffer');},
     freeHeap(){assert.fail('Same-length replacement must retain the owned buffer');},
   };
   vm.runInNewContext(controlsHookSource,ctx);
   assert.equal(typeof onEnter,'function');
   onEnter([null,{toInt32:()=>side},vector]);
   assert.equal(length,expected.length);
   assert.deepEqual(Array.from(bytes).slice(0,length),expected,'The original native vector must receive the filtered bytes');
   assert.deepEqual(Array.from(ctx.nativeInputs[side]),original,'Telemetry must preserve the incoming controls');
   assert.deepEqual(Array.from(ctx.inputCodes[side]),Array.from(bytes).slice(0,length),'Telemetry must match the controls passed to native');
  }
 });
}

test('live facing correction cannot rewrite a fighting body pose',()=>{
 const code=source.slice(source.indexOf('function faceOpponent('),source.indexOf('function shoeContacts('));
 const face=vm.runInNewContext(code+'\nfaceOpponent',{started:true,finished:false});
 assert.throws(()=>face(null,null,[true,true]),/Aktif maçta/);
});
test('an active tick takes both fighters’ positions from the native physics step',()=>{
 const code=source.slice(source.indexOf('const step2=new NativeCallback('),source.indexOf('Interceptor.replace(step2Address'));
 const roots=[[-4,1,0],[3,-1,0]];
 const positions={5:roots[0],26:roots[1],17:[-4,1,1],38:[3,-1,1]};
 let steps=0;
 const ctx={
   NativeCallback:function(callback){return callback;},
   ready:true,started:true,finished:false,resumePhysics:false,stageDirty:false,pendingStagedSample:false,visibleLineup:[true,true],
   solveLivingStep(){
     steps++;
     roots[0][0]+=.25;
     roots[1][1]-=.5;
   },
   maintainNativeGuard(){},
   getState(){},stanceClock:{readDouble:()=>1},lastPhysicsRead:0,
   motionState:{add:()=>({readByteArray:size=>new ArrayBuffer(size)})},qposCount:114,qvelCount:90,
   position:(_data,id)=>[...positions[id]],positionOutputs:[],observeFeet:false,
   facingError:()=>0,sampleTorsoFacing(){},knockoutAt:0,checkGloves(){},backCorners:()=>null,
 };
 const step=vm.runInNewContext(code+'\nstep2',ctx);
 step(null,null);
 assert.equal(steps,1);
 assert.deepEqual(Array.from(ctx.motion.roots),[[-3.75,1,0],[3,-1.5,0]]);
});
