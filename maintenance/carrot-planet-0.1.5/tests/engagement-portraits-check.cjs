'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {createActions}=require('../bridge/lib/actions.cjs');
const {allowed}=require('../bridge/lib/portraits.cjs');
const {normalizeSettings}=require('../desktop.cjs');
test('compound planting/creature engagement is one idempotent action per threshold and follow',()=>{
 const a=createActions();a.configure([], {like:{enabled:true,threshold:100,action:'plant_creature',amount:1000},follow:{enabled:true,action:'plant_creature',amount:1000}});
 const context={username:'owner',roomId:'12345',meta:{source:'live'}};
 const p=(eventId,count)=>({eventId,username:'viewer',likeCount:count});
 assert.equal(a.ingestInteraction('like',p('like1',99),context),null);
 const first=a.ingestInteraction('like',p('like2',1),context);assert.equal(first.action,'plant_creature');assert.equal(first.amount,1000);
 assert.equal(a.ingestInteraction('like',p('like2',1),context),null);
 const two=a.ingestInteraction('like',p('like3',200),context);assert.equal(two.amount,2000);assert.equal(two.presentation.actionCount,2);
 assert.equal(a.ingestInteraction('like',p('like4',70),context),null);
 assert.equal(a.ingestInteraction('like',p('like5',30),context).presentation.actionCount,1);
 assert.equal(a.ingestInteraction('follow',p('follow1',1),context).amount,1000);
 assert.equal(a.ingestInteraction('follow',p('follow2',1),context),null);
});
test('retired sell/map rules migrate out without dropping other gift bindings',()=>{
 const out=normalizeSettings({rules:[{giftId:'1',action:'sell',amount:1},{giftId:'2',action:'plant',amount:1000}],interactions:{like:{enabled:true,threshold:50,action:'show_remaining',amount:1},follow:{enabled:false,action:'plant',amount:1}}});
 assert.deepEqual(out.rules,[{giftId:'2',action:'plant',amount:1000}]);assert.equal(out.interactions.like.enabled,false);
 assert.throws(()=>normalizeSettings({rules:[{giftId:'1',action:'unknown',amount:1}],interactions:out.interactions}));
});
test('portrait policy keeps the original CDN allowlist and refuses forged authority/local URLs',()=>{
 assert.equal(allowed('https://p16-sign.tiktokcdn.com/avatar.jpg'),true);
 for(const url of ['file:///C:/private.png','http://tiktokcdn.com/a','https://tiktokcdn.com.attacker.test/a','https://tiktokcdn.com@127.0.0.1/a','https://127.0.0.1/a','https://tiktokcdn.com:444/a'])assert.equal(allowed(url),false,url);
});
