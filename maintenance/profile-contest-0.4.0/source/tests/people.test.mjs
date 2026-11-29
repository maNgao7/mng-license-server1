import test from 'node:test';
import assert from 'node:assert/strict';
import {interaction,peopleInGroup,clearInteractions} from '../dist/people.mjs';

const person=id=>({id,name:id,source:'live'});
test('Message and like lists remain separate; a viewer can appear once in each',()=>{
  const a=interaction(person('alice'),'chat',{comment:'Merhaba'},100);
  const b=interaction(person('bob'),'like',{likeCount:7},200);
  const c=interaction(interaction(person('can'),'chat',{comment:'3'},300),'like',{likeCount:4},400);
  const all=[a,b,c,person('silent'),{...a,id:'demo',source:'demo'}];
  assert.deepEqual(peopleInGroup(all,'live','chat').map(p=>p.id),['alice','can']);
  assert.deepEqual(peopleInGroup(all,'live','like').map(p=>p.id),['bob','can']);
  assert.deepEqual(peopleInGroup(all,'live','chat','CAN').map(p=>p.id),['can']);
});
test('Later interactions update details without constantly reordering the profile list',()=>{
  const a=interaction(person('alice'),'chat',{comment:'Bir'},100);
  const b=interaction(person('bob'),'chat',{comment:'İki'},200);
  const updated=interaction(a,'chat',{comment:'Son mesaj'},500);
  assert.equal(updated.chatCount,2);assert.equal(Object.hasOwn(updated,'lastComment'),false);
  assert.deepEqual(peopleInGroup([b,updated],'live','chat').map(p=>p.id),['alice','bob']);
  assert.equal(interaction(person('liker'),'like',{likeCount:'25'},1).likeCount,25);
});
test('Member and gift events do not masquerade as comments or likes; stream changes clear membership',()=>{
  const member=interaction(person('alice'),'member',{},1);
  assert.equal(peopleInGroup([member],'live','chat').length,0);
  const selected={...interaction(member,'chat',{comment:'Merhaba'},100),image:'original-image'};
  assert.deepEqual(clearInteractions(selected),{...member,image:'original-image'});
});

test('Gift senders have their own coin and count totals without entering chat or like lists',()=>{
  const p=interaction(person('gifter'),'gift',{giftCount:5,coins:250},100);
  const updated=interaction(p,'gift',{giftCount:2,coins:20},200);
  assert.equal(updated.giftCount,7);assert.equal(updated.coinTotal,270);
  assert.equal(peopleInGroup([updated],'live','gift').length,1);
  assert.equal(peopleInGroup([updated],'live','chat').length,0);
  assert.deepEqual(clearInteractions(updated),person('gifter'));
});
