'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {targetForGame}=require('../lib/game-widget-target.cjs');
test('VS and Puanlama widgets share the actual running runtime without opening another game',()=>{
 for(const game of ['vs','puanlama']){
  const child={mngWidgetGame:{game,port:3000},exitCode:null,signalCode:null};
  const session={game,tiktokUser:'host',children:new Set([child]),closed:false};
  for(const requested of ['vs','puanlama'])assert.deepEqual(targetForGame(session,requested),{port:3000,channel:'host',identity:child});
  assert.equal(targetForGame(session,'ring'),null);assert.equal(session.children.size,1);
  session.closed=true;assert.equal(targetForGame(session,game),null);session.closed=false;
  child.exitCode=0;assert.equal(targetForGame(session,game),null);child.exitCode=null;child.signalCode='SIGTERM';assert.equal(targetForGame(session,game),null);
 }
});
test('unrelated games and obsolete child processes cannot expose a widget target',()=>{
 const child={mngWidgetGame:{game:'vs',port:3000},exitCode:null,signalCode:null};
 const session={game:'ring',children:new Set([child]),tiktokUser:'other'};
 assert.equal(targetForGame(session,'vs'),null);assert.equal(targetForGame(session,'ring'),null);assert.equal(targetForGame(null,'vs'),null);
});
