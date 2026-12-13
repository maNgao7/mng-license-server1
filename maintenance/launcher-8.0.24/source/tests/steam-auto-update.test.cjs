const test=require('node:test'),assert=require('node:assert/strict');
const {ensureRequiredGameHotfix}=require('../lib/required-game-hotfix.cjs');
for(const gameId of ['korku-seansi','carrot-planet','hapisten-kac','yaratik-arena','turkish-forza-05','caahr','ring']){
test('opening '+gameId+' fetches and installs a published update',async()=>{
 let refreshed=false,installed=0;
 await ensureRequiredGameHotfix({gameId,refreshCatalog:async()=>{refreshed=true},getState:()=>({installed:true,updateAvailable:refreshed,installedVersion:'0.1.0'}),install:async id=>{assert.equal(id,gameId);installed++;return {basarili:true}},onRequired(){}});
 assert.equal(installed,1);
});
}
test('a current local mod opens while catalog is unreachable',async()=>{
 assert.equal(await ensureRequiredGameHotfix({gameId:'korku-seansi',refreshCatalog:async()=>{throw Error('offline')},getState:()=>({installed:true,updateAvailable:false}),install:()=>assert.fail(),onRequired:()=>assert.fail()}),false);
});
test('failed automatic installation reports the failure before launch',async()=>{
 await assert.rejects(ensureRequiredGameHotfix({gameId:'carrot-planet',getState:()=>({installed:true,updateAvailable:true}),install:async()=>({basarili:false,hata:'indirme hatasi'}),onRequired(){}}),/indirme hatasi/);
});
