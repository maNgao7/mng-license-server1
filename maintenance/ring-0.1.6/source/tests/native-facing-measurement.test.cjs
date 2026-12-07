'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'../tools/spectator-native.js'),'utf8');
const start=source.indexOf('function calibrateTorso('),end=source.indexOf('function faceOpponent(',start);
assert.ok(start>=0&&end>start,'Extract the actual native locomotion-root measurement functions');
const measurementSource=source.slice(start,end);
const radians=degrees=>degrees*Math.PI/180;
const close=(actual,expected,label)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<1e-8,
  `${label}: expected ${expected}, received ${actual}`);
function rotation(degrees){
  const c=Math.cos(radians(degrees)),s=Math.sin(radians(degrees));
  return Object.freeze([c,-s,0,s,c,0,0,0,1]);
}
const frozenPoint=point=>Object.freeze([...point]);
function fixture(){
  const matrices=[rotation(0),rotation(0)],points=new Map(),reads=[];
  let currentMatrix=matrices[0];
  const forbidden=()=>assert.fail('Facing measurement must never write native body, solver or motor state');
  const data=Object.freeze({add:forbidden,writeDouble:forbidden,writeByteArray:forbidden});
  const ctx={torsoForwardAxes:[null,null],torsoFacingErrorDeg:[null,null],
    torsoTurnRateDeg:[null,null],previousTorsoHeading:[null,null],
    globalMatrix:Object.freeze({add(offset){
      assert.ok(Number.isInteger(offset/8)&&offset>=0&&offset<72,'Read a row-major rotation entry');
      return Object.freeze({readDouble:()=>currentMatrix[offset/8],writeDouble:forbidden,writeByteArray:forbidden});
    }}),
    position(input,id){
      assert.equal(input,data);reads.push(id);
      if(id===5||id===26){currentMatrix=matrices[id===5?0:1];return points.get(id);}
      assert.ok(points.has(id),`Unexpected body ${id}; read locomotion root and boots, never chest or head orientation`);
      return points.get(id);
    },
    setState:forbidden,kinematics:forbidden,forwardPhysics:forbidden,resetPhysics:forbidden,
    Memory:Object.freeze({alloc:forbidden}),NativeFunction:forbidden,
  };
  vm.runInNewContext(measurementSource,ctx,{filename:'spectator-native-root-measurement.js'});
  function boots(side,bearing){
    const base=21*side,origin=side?[-11,7,0]:[9,-5,0],angle=radians(bearing);
    const direction=[Math.cos(angle),Math.sin(angle)];
    for(const [heel,toe,lateral,length] of [[20,21,-.3,.2],[24,25,.3,.45]]){
      const foot=[origin[0]+lateral,origin[1]-.2*lateral,0];
      points.set(base+heel,frozenPoint(foot));
      points.set(base+toe,frozenPoint([foot[0]+length*direction[0],foot[1]+length*direction[1],0]));
    }
    points.set(base+5,frozenPoint([origin[0],origin[1],.1]));
  }
  function roots(side,bearing){
    const own=[3,-7,.1],angle=radians(bearing),other=[own[0]+4*Math.cos(angle),own[1]+4*Math.sin(angle),.2];
    return Object.freeze((side?[other,own]:[own,other]).map(frozenPoint));
  }
  return {ctx,data,reads,matrices,points,boots,roots,
    matrix(side,value){matrices[side]=value;},
    calibrate(side){const basis=ctx.calibrateTorso(data,side);ctx.torsoForwardAxes[side]=basis;return basis;},
    sample(side,bearing,seconds){ctx.sampleTorsoFacing(data,side,roots(side,bearing),seconds);},
  };
}

// A known +30-degree body rotation makes row/column confusion select the wrong
// local axis. Cover both anatomical axes, both signs, and both native body IDs.
const c=Math.sqrt(3)/2;
for(const side of [0,1])for(const [axis,sign,bootBearing] of [[0,1,30],[0,-1,-150],[1,1,120],[1,-1,-60]]){
  test(`boot calibration identifies local ${axis===0?'X':'Y'} sign ${sign} for native side ${side}`,()=>{
    const f=fixture();
    f.matrix(side,Object.freeze([c,-.5,0,.5,c,0,0,0,1]));
    f.boots(side,bootBearing);
    const basis=f.calibrate(side);
    assert.deepEqual({axis:basis.axis,sign:basis.sign},{axis,sign});
    assert.deepEqual(f.reads,[20,21,24,25,5].map(id=>id+21*side));
    // Subsequent turns retain the calibrated anatomical face and its sign.
    f.matrix(side,rotation(75));
    const forward=75+axis*90+(sign<0?180:0);
    f.sample(side,forward+15,1);
    close(f.ctx.torsoFacingErrorDeg[side],15,'Signed bearing from calibrated locomotion-root face');
    assert.equal(f.ctx.torsoTurnRateDeg[side],0,'First sample has no previous angular velocity');
  });
}

test('opponent bearing crosses either side of 180 degrees without reversing the short turn',()=>{
  for(const [heading,bearing,expected] of [[179,-179,2],[-179,179,-2],[0,179,179],[0,-179,-179]]){
    const f=fixture();f.boots(0,0);f.calibrate(0);f.matrix(0,rotation(heading));f.sample(0,bearing,1);
    close(f.ctx.torsoFacingErrorDeg[0],expected,'Wrapped signed facing error');
  }
});

for(const [from,to,expected] of [[179,-179,20],[-179,179,-20]]){
  test(`native heading wrap ${from} to ${to} measures ${expected} degrees per second`,()=>{
    const f=fixture();f.boots(0,0);f.calibrate(0);
    f.matrix(0,rotation(from));f.sample(0,90,1);
    f.matrix(0,rotation(to));f.sample(0,90,1.1);
    close(f.ctx.torsoTurnRateDeg[0],expected,'World heading rate across the angle seam');
  });
}

test('target motion changes facing error but cannot masquerade as native body yaw rate',()=>{
  const f=fixture();f.boots(0,0);f.calibrate(0);f.matrix(0,rotation(10));
  f.sample(0,140,1);close(f.ctx.torsoFacingErrorDeg[0],130,'Initial target bearing');
  f.sample(0,-160,1.1);
  close(f.ctx.torsoFacingErrorDeg[0],-170,'Moving target crosses bearing seam');
  close(f.ctx.torsoTurnRateDeg[0],0,'Stationary locomotion root with moving opponent');
  f.matrix(0,rotation(16));f.sample(0,-120,1.2);
  close(f.ctx.torsoFacingErrorDeg[0],-136,'Body and opponent both turn');
  close(f.ctx.torsoTurnRateDeg[0],60,'Only the six-degree native root rotation contributes');
  f.matrix(0,rotation(10));f.sample(0,-80,1.3);
  close(f.ctx.torsoTurnRateDeg[0],-60,'Clockwise body turn despite counterclockwise target motion');
});

test('each fighter uses its own calibration, reversed opponent bearing and heading history',()=>{
  const f=fixture();f.boots(0,0);f.boots(1,-90);f.calibrate(0);f.calibrate(1);
  const roots=f.roots(0,30);
  f.ctx.sampleTorsoFacing(f.data,0,roots,1);f.ctx.sampleTorsoFacing(f.data,1,roots,1);
  close(f.ctx.torsoFacingErrorDeg[0],30,'First fighter uses positive local X');
  close(f.ctx.torsoFacingErrorDeg[1],-60,'Second fighter uses negative local Y and reverse bearing');
  const previousOther=f.ctx.previousTorsoHeading[1];
  f.matrix(0,rotation(20));f.ctx.sampleTorsoFacing(f.data,0,roots,1.1);
  close(f.ctx.torsoTurnRateDeg[0],200,'First fighter turns independently');
  assert.equal(f.ctx.previousTorsoHeading[1],previousOther);
  f.ctx.sampleTorsoFacing(f.data,1,roots,1.1);
  close(f.ctx.torsoTurnRateDeg[1],0,'Other fighter remains stationary');
});

test('native root pitch changes do not masquerade as a horizontal turn',()=>{
  const f=fixture();f.matrix(0,rotation(30));f.boots(0,30);f.calibrate(0);
  f.sample(0,50,1);
  // Rz(30) * Ry(30): the free root leans, retaining its horizontal heading.
  f.matrix(0,Object.freeze([c*c,-.5,.5*c,.5*c,c,.25,-.5,0,c]));
  f.sample(0,50,1.1);
  close(f.ctx.torsoFacingErrorDeg[0],20,'Horizontal root face remains calibrated when leaning');
  close(f.ctx.torsoTurnRateDeg[0],0,'Pitch contributes no world yaw');
});

test('calibration and facing measurement only observe frozen body rotations and positions',()=>{
  const f=fixture();f.boots(0,-90);f.boots(1,0);
  const roots=f.roots(0,-70),before=JSON.stringify({matrices:f.matrices,points:[...f.points],roots});
  f.calibrate(0);f.calibrate(1);f.reads.length=0;
  for(const seconds of [1,1.05])for(const side of [0,1])f.ctx.sampleTorsoFacing(f.data,side,roots,seconds);
  assert.deepEqual(f.reads,[5,26,5,26],'Measure locomotion roots, never native punch chest/head twist');
  assert.equal(JSON.stringify({matrices:f.matrices,points:[...f.points],roots}),before);
  close(f.ctx.torsoFacingErrorDeg[0],20,'Observation still returns the calibrated signed error');
  close(f.ctx.torsoTurnRateDeg[0],0,'Observation leaves the native body stationary');
});
