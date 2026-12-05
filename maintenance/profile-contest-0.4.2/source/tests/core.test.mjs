import test from 'node:test';
import assert from 'node:assert/strict';
import * as e from '../dist/core.mjs';
const profiles=Array.from({length:8},(_,i)=>({id:'profile'+i}));
const catalog=[{id:'5303',coins:50},{id:'7168',coins:500},{id:'5655',coins:1}];
const sendGift=(s,event,now)=>e.gift(s,{coinValue:catalog.find(g=>g.id===event.giftId)?.coins,...event},now);
const configured=()=>{const s=e.createState(profiles,catalog);profiles.slice(0,4).forEach((p,i)=>e.assign(s,i,p.id));return s;};
const ready=()=>{const s=configured();e.start(s,0);return s;};

test('Frames are empty by default and cannot start before manual selection',()=>{
  const s=e.createState(profiles,catalog);
  assert.deepEqual(s.slots,[null,null,null,null]);
  assert.equal(e.start(s,0).ok,false);
  e.assign(s,0,'profile0');e.assign(s,1,'profile1');
  assert.equal(e.start(s,0).ok,true);
});

test('Two or three selected people can start in a four-frame layout without empty voters',()=>{
  for(const indices of [[0,1],[0,2],[0,1,2],[0,2,3]]){
    const s=e.createState(profiles,catalog);for(const index of indices)e.assign(s,index,profiles[index].id);
    assert.equal(e.start(s,0).ok,true);assert.deepEqual(e.activeSlots(s),indices);
    const empty=[0,1,2,3].find(i=>!indices.includes(i));
    assert.equal(e.vote(s,{user:'empty',text:String(empty+1)},1).ok,false);
    e.vote(s,{user:'viewer',text:String(indices.at(-1)+1)},1);
    assert.equal(sendGift(s,{user:'viewer',giftId:'5303'},2).points,50);
    e.finish(s);assert.deepEqual(s.winners,[indices.at(-1)]);
  }
  const s=e.createState(profiles,catalog);e.assign(s,0,'profile0');assert.equal(e.start(s,0).ok,false);
  e.assign(s,1,'profile1');e.assign(s,2,'profile2');e.setMode(s,3);
  assert.equal(e.restore(s,profiles,catalog).mode,3);assert.equal(e.start(s,0).ok,true);
});

test('Partly filled frames persist, clear explicitly, and never duplicate a profile',()=>{
  const s=e.createState(profiles,catalog);e.assign(s,2,'profile5');
  const restored=e.restore(JSON.parse(JSON.stringify(s)),profiles,catalog);
  assert.deepEqual(restored.slots,[null,null,'profile5',null]);
  e.assign(restored,0,'profile5');assert.deepEqual(restored.slots,['profile5',null,null,null]);
  assert.equal(e.unassign(restored,0),true);assert.deepEqual(restored.slots,[null,null,null,null]);
  assert.equal(e.assign(restored,0,null),false);assert.equal(e.unassign(restored,0.5),false);
  const locked=ready();assert.equal(e.unassign(locked,0),false);
});

test('Selected 2/3/4 capacity discards removed slots and never starts or restores hidden contestants',()=>{
  const s=configured();
  e.setMode(s,2);assert.equal(s.mode,2);assert.deepEqual(s.slots,['profile0','profile1',null,null]);
  for(const mode of [3,4]){e.setMode(s,mode);assert.equal(s.mode,mode);assert.equal(s.phase,'idle');assert.equal(s.runId,'');assert.deepEqual(s.slots,['profile0','profile1',null,null]);assert.deepEqual(e.scores(s).map(row=>row.total),[0,0,0,0]);}
  const legacy={...s,mode:2,slots:['profile0','profile1','profile2','profile3']};
  const restored=e.restore(legacy,profiles,catalog);assert.deepEqual(restored.slots,['profile0','profile1',null,null]);
  e.start(s,0);const before=JSON.stringify(s);assert.equal(e.setMode(s,3),false);assert.equal(JSON.stringify(s),before);
});

test('Only the active round accepts comments and gifts',()=>{
  const s=configured();
  assert.equal(e.vote(s,{user:'a',text:'4'},0).ok,false);
  assert.equal(e.gift(s,{user:'a',giftId:'5303'},0).ok,false);
  assert.equal(e.start(s,0).ok,true);
  assert.equal(e.vote(s,{user:'a',text:'4'},1).ok,true);
});
test('The same tea gift follows each sender’s own latest choice',()=>{
  const s=ready(); e.vote(s,{user:'a',text:'4'},1);e.vote(s,{user:'b',text:'2'},1);
  sendGift(s,{user:'a',giftId:'5303'},2);sendGift(s,{user:'b',giftId:'5303'},2);
  assert.deepEqual(e.scores(s).map(s=>s.total),[0,50,0,50]);
});
test('Cash gun is 500 points for both senders, never five for one slot',()=>{
  const s=ready();e.vote(s,{user:'a',text:'4'},1);e.vote(s,{user:'b',text:'2'},1);
  sendGift(s,{user:'a',giftId:'7168'},2);sendGift(s,{user:'b',giftId:'7168'},2);
  assert.equal(e.scores(s)[1].total,500);assert.equal(e.scores(s)[3].total,500);
});
test('One active vote per person, with no repeated-message farming',()=>{
  const s=ready(); for(let i=0;i<100;i++)e.vote(s,{user:'a',text:'4',id:'m'+i},1);
  assert.equal(e.scores(s)[3].votes,1);e.vote(s,{user:'a',text:'2'},2);
  assert.equal(e.scores(s)[3].votes,0);assert.equal(e.scores(s)[1].votes,1);
});
test('Changing sides never moves already-awarded gift points',()=>{
  const s=ready();e.vote(s,{user:'a',text:'4'},1);sendGift(s,{user:'a',giftId:'5303'},2);
  e.vote(s,{user:'a',text:'2'},3);sendGift(s,{user:'a',giftId:'7168'},4);
  assert.deepEqual(e.scores(s).map(s=>s.total),[0,500,0,50]);
});
test('Completed gift repeats multiply points once',()=>{
  const s=ready();e.vote(s,{user:'a',text:'1'},1);
  assert.equal(sendGift(s,{user:'a',giftId:'5303',repeat:20,id:'gift-1'},2).points,1000);
  assert.equal(sendGift(s,{user:'a',giftId:'5303',repeat:20,id:'gift-1'},2).ok,false);
  assert.equal(e.scores(s)[0].total,1000);
});
test('A gift without a prior valid choice is not assigned at random',()=>{
  const s=ready();assert.equal(e.gift(s,{user:'a',giftId:'7168'},1).ok,false);
  assert.deepEqual(e.scores(s).map(s=>s.total),[0,0,0,0]);
});
test('Two-person mode rejects three and four, including mixed text',()=>{
  const s=configured();e.setMode(s,2);e.start(s,0);
  for(const text of ['3','4','1 2','1!','10','2.0','-1',''])assert.equal(e.vote(s,{user:'a',text},1).ok,false);
  assert.equal(e.vote(s,{user:'a',text:' 2 '},1).ok,true);
});
test('A username, not display name, determines the gift destination',()=>{
  const s=ready();e.vote(s,{user:'@Alice',nickname:'Same',text:'1'},1);e.vote(s,{user:'Bob',nickname:'Same',text:'2'},1);
  sendGift(s,{user:'alice',giftId:'5303'},2);sendGift(s,{user:'BOB',giftId:'7168'},2);
  assert.equal(e.scores(s)[0].total,50);assert.equal(e.scores(s)[1].total,500);
});
test('Prototype-property usernames cannot borrow a choice or mutate objects',()=>{
  const s=ready();
  for(const user of ['constructor','__proto__','toString']){
    assert.equal(e.gift(s,{user,giftId:'7168'},1).ok,false);
    e.vote(s,{user,text:'2'},2);assert.equal(sendGift(s,{user,giftId:'5303'},3).ok,true);
  }
  assert.equal(e.scores(s)[1].total,150);assert.equal(Object.prototype.polluted,undefined);
});
test('Selected profiles swap slots without duplicates and lock during a round',()=>{
  const s=configured();e.assign(s,0,'profile1');assert.deepEqual(s.slots.slice(0,2),['profile1','profile0']);
  e.start(s,0);assert.equal(e.assign(s,0,'profile7'),false);assert.equal(e.setMode(s,2),false);
});
test('Pause freezes time and rejects votes/gifts; resume uses remaining time',()=>{
  const s=ready();e.vote(s,{user:'a',text:'1'},1);e.pause(s,10000);
  assert.equal(e.remaining(s,900000),110000);assert.equal(e.vote(s,{user:'a',text:'2'},20000).ok,false);
  assert.equal(e.gift(s,{user:'a',giftId:'5303'},20000).ok,false);
  e.pause(s,30000);assert.equal(e.remaining(s,30000),110000);assert.equal(sendGift(s,{user:'a',giftId:'5303'},30001).ok,true);
});
test('Deadline is exact and late gifts cannot steal a win',()=>{
  const s=ready();e.vote(s,{user:'a',text:'1'},1);e.vote(s,{user:'b',text:'2'},1);sendGift(s,{user:'a',giftId:'5303'},2);
  assert.equal(e.gift(s,{user:'b',giftId:'7168'},120000).ok,false);
  assert.equal(s.phase,'finished');assert.deepEqual(s.winners,[0]);
});
test('Tie and no-vote results are distinct',()=>{
  const s=ready();e.vote(s,{user:'a',text:'1'},1);e.vote(s,{user:'b',text:'2'},1);sendGift(s,{user:'a',giftId:'5303'},2);sendGift(s,{user:'b',giftId:'5303'},2);e.finish(s);assert.deepEqual(s.winners,[0,1]);
  e.nextRound(s);e.start(s,1000);e.finish(s);assert.deepEqual(s.winners,[]);
});
test('Legacy gift restrictions and custom points are discarded without losing frame settings',()=>{
  const s=configured();s.gifts=[{id:'5303',points:75}];s.allGifts=false;s.duration=90;
  const restored=e.restore(s,profiles,catalog);
  assert.equal(Object.hasOwn(restored,'gifts'),false);assert.equal(Object.hasOwn(restored,'allGifts'),false);
  assert.deepEqual(restored.slots,s.slots);assert.equal(restored.duration,90);
  assert.equal(restored.phase,'idle');assert.equal(Object.keys(restored.votes).length,0);
  e.start(restored,0);e.vote(restored,{user:'a',text:'3'},1);
  assert.equal(e.gift(restored,{user:'a',giftId:'5303',coinValue:50},2).points,50);
  assert.equal(e.gift(restored,{user:'a',giftId:'99999999',coinValue:37},3).points,37);
});

test('Any gift ID scores its supplied coin value, including new uncatalogued gifts and repeats',()=>{
  const s=ready();e.vote(s,{user:'a',text:'4'},1);e.vote(s,{user:'b',text:'2'},1);
  for(const [giftId,coinValue] of [['5282',10],['99999999',37],['1',1]]){
    assert.equal(e.gift(s,{user:'a',giftId,coinValue,repeat:3},2).points,coinValue*3);
    assert.equal(e.gift(s,{user:'b',giftId,coinValue},2).points,coinValue);
  }
  assert.deepEqual(e.scores(s).map(v=>v.total),[0,48,0,144]);
  assert.equal(e.gift(s,{user:'a',giftId:'5303',coinValue:55},3).points,55);
});

test('Missing or invalid coin metadata never fabricates points or consumes the gift event',()=>{
  const s=ready();e.vote(s,{user:'a',text:'1'},1);
  for(const coinValue of [undefined,null,0,-1,1.5,NaN,Infinity,'50'])assert.equal(e.gift(s,{user:'a',giftId:'99999',coinValue,id:'retry'},2).ok,false);
  assert.equal(e.gift(s,{user:'a',giftId:'99999',coinValue:20,id:'retry'},3).points,20);
});
test('Reset never carries votes, gift totals, deduplication IDs or winners to the next round',()=>{
  const s=ready();e.vote(s,{user:'a',text:'4',id:'1'},1);sendGift(s,{user:'a',giftId:'5303',id:'2'},2);e.finish(s);e.nextRound(s);
  assert.equal(s.round,2);assert.equal(s.phase,'idle');assert.deepEqual(e.scores(s).map(s=>s.total),[0,0,0,0]);assert.equal(s.processed.length,0);
});

test('Next round keeps only the winner in the original slot, clears opponents and never starts itself',()=>{
  const s=ready();s.frameStyle='sakura';e.vote(s,{user:'a',text:'3'},1);sendGift(s,{user:'a',giftId:'7168'},2);e.finish(s,10);
  const slots=[...s.slots];assert.equal(s.resultEndsAt,8010);assert.equal(e.start(s,20).ok,false);
  assert.equal(e.tick(s,8009),false);assert.equal(s.phase,'finished');assert.equal(e.tick(s,8010),true);
  assert.deepEqual(s.slots,[null,null,slots[2],null]);assert.equal(s.phase,'idle');assert.equal(s.round,2);assert.equal(s.frameStyle,'sakura');
  assert.equal(e.start(s,8020).ok,false);e.assign(s,0,'profile5');assert.equal(e.start(s,8030).ok,true);
  assert.deepEqual(e.scores(s).map(value=>value.total),[0,0,0,0]);assert.equal(s.resultEndsAt,null);
});

test('Ties retain all tied winners, a no-vote round retains nobody, and manual reset does not remove chosen profiles',()=>{
  const s=ready();e.vote(s,{user:'a',text:'1'},1);e.vote(s,{user:'b',text:'4'},2);sendGift(s,{user:'a',giftId:'5303'},3);sendGift(s,{user:'b',giftId:'5303'},3);e.finish(s,5);e.nextRound(s);
  assert.deepEqual(s.slots,['profile0',null,null,'profile3']);e.start(s,10);e.finish(s,15);e.nextRound(s);assert.deepEqual(s.slots,[null,null,null,null]);
  e.assign(s,1,'profile5');const slots=[...s.slots];e.reset(s);assert.deepEqual(s.slots,slots);
});


test('Chat chooses only; gifts and incremental likes award FPS without moving previous scores',()=>{
  const s=ready();e.vote(s,{user:'a',text:'1',id:'choice'},1);
  assert.equal(e.scores(s)[0].total,0);
  assert.equal(e.like(s,{user:'a',count:99,id:'l1'},{likesPerFps:100,fpsPerReward:1},2).points,0);
  assert.equal(e.like(s,{user:'a',count:1,id:'l2'},{likesPerFps:100,fpsPerReward:1},3).points,1);
  assert.equal(e.like(s,{user:'a',count:1,id:'l2'},{},4).ok,false);
  e.vote(s,{user:'a',text:'2'},5);
  assert.equal(e.like(s,{user:'a',count:250,id:'l3'},{likesPerFps:100,fpsPerReward:1},6).points,2);
  assert.deepEqual(e.scores(s).map(v=>v.total),[1,2,0,0]);
  e.reset(s);assert.deepEqual(Object.keys(s.likeRemainders),[]);assert.deepEqual(s.likePoints,[0,0,0,0]);
});
test('Likes without a choice, paused likes, broadcast totals and invalid deltas never fabricate FPS',()=>{
  const s=ready();assert.equal(e.like(s,{user:'a',count:100,id:'x'},{},1).ok,false);
  e.vote(s,{user:'a',text:'1'},2);
  for(const count of [undefined,0,-1,1.2,Infinity,1000001])assert.equal(e.like(s,{user:'a',count,totalLikeCount:9999999},{},3).ok,false);
  assert.equal(e.like(s,{user:'a',count:10,id:'valid'},{likesPerFps:5,fpsPerReward:3},4).points,6);
  e.pause(s,5);assert.equal(e.like(s,{user:'a',count:100,id:'paused'},{},6).ok,false);
  assert.equal(e.scores(s)[0].total,6);
});
