'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {createProfileDuelOverlay}=require('../lib/profile-duel-overlay.cjs');
test('Duel projection observes the selected source then upgrades to a verified local portrait',()=>{
 const selected={username:'alice',nickname:'Alice',avatarUrl:'https://p16.tiktokcdn.com/alice.jpg'};
 const local='/widget/gift-assets/portrait-11111111-1111-4111-8111-111111111111.png';
 let ready=false;const seen=[];
 const overlay=createProfileDuelOverlay({directory:path.resolve(__dirname,'../../profile-duel-0.5.10'),host:{getChannel:()=> 'host',getBroadcastState:()=>({phase:'running',owner:selected,opponent:null,lastResult:{winner:selected}})},getPortraitPath:(name,profile)=>{seen.push({name,profile});return ready?local:'';}});
 assert.equal(overlay.snapshot('host').owner.avatarUrl,'');
 assert.equal(seen[0].profile,selected);
 ready=true;const state=overlay.snapshot('host');assert.equal(state.owner.avatarUrl,local);assert.equal(state.lastResult.winner.avatarUrl,local);
 assert.equal(state.owner.username,'alice');assert.equal(overlay.snapshot('other').owner,null);
 assert.ok(overlay.document.includes('FPS'));
});
