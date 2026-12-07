'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {AudienceQueue}=require('../src/audience-queue.cjs');
let sequence=0;
const event=(id,patch={})=>({id,eventId:'fighter-any-'+(++sequence),...patch});
function setup(settings={}){
 const q=new AudienceQueue({kingOfRing:true,settings:{giftPunchMode:'fighter-any',punchSource:'all',
  giftDamage:{5655:10,5269:10},likeDamage:10,...settings}});
 q.ingestChat(event('red',{comment:'katıl'}));q.ingestChat(event('blue',{comment:'katıl'}));q.startRound();return q;
}
test('every gift follows its active sender, independently of the decorative corner symbol and coin value',()=>{
 const q=setup();
 for(const giftId of ['5655','5269','6064','999999'])for(const [id,side] of [['red','right'],['blue','left']]){
  const command=q.ingestGift(event(id,{giftId,coinUnit:1,repeatCount:1})).actions[0];
  assert.equal(command.side,side);assert.equal(command.damage,10);assert.equal(command.source,'gift');assert.equal(command.count,1);
 }
});
test('outside viewers join but cannot trigger either corner with its decorative gift',()=>{
 const q=setup();
 for(const giftId of ['5655','5269','6064'])assert.deepEqual(q.ingestGift(event('outside',{giftId,repeatCount:1})).actions,[]);
 assert.equal(q.snapshot().queue.some(user=>user.id==='outside'),true);
});
test('series deltas of 1, 30, 50 and 100 issue once without waiting for the streak end',()=>{
 const q=setup();
 for(const count of [1,30,50,100]){
  const packet=event('blue',{giftId:'6064',repeatCount:count,isDelta:true});
  assert.equal(q.ingestGift(packet).actions[0].count,count);
  assert.equal(q.ingestGift(packet).actions.length,0);
 }
 const packet=event('red',{giftId:'6064',repeatCount:30,streakId:'combo'});
 assert.equal(q.ingestGift(packet).actions[0].count,30);
 assert.equal(q.ingestGift({...packet,eventId:'combo-final',repeatEnd:true}).actions.length,0);
});
test('gift source disabled, pre-start gifts and defeated senders cannot leak punches into a later bout',()=>{
 const q=setup({punchSource:'like'});
 assert.equal(q.ingestGift(event('red',{giftId:'6064'})).actions.length,0);
 q.configure({punchSource:'all'});q.finishRound('left');
 assert.equal(q.ingestGift(event('red',{giftId:'6064'})).actions.length,0);
 assert.throws(()=>q.configure({giftPunchMode:'hidden-chat'}),/Geçersiz/);
});
