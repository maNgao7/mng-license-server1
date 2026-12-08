import test from 'node:test';import assert from 'node:assert/strict';import {EventEmitter} from 'node:events';import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {createGiftBar} from '../src/gifts.mjs';import {createLaserHost} from '../src/server.mjs';import {widgetLinks} from '../src/widget-links.mjs';import {normalizeSettings} from '../src/settings.mjs';
import {createRequire} from 'node:module';const require=createRequire(import.meta.url);
const gift=(id,count=1,extra={})=>({msgId:id,giftId:5655,giftName:'Gül',repeatCount:count,giftType:0,username:'private_sender',avatar:'https://private.invalid/avatar',...extra});
test('raw combo, repeated delivery and genuinely new gifts count once; reset does not replay',()=>{
 const bar=createGiftBar();assert(bar.receive(gift('one')));assert(!bar.receive(gift('one')));assert(bar.receive(gift('two',2)));
 assert(bar.receive(gift('c1',3,{giftType:1,groupId:'combo'})));assert(bar.receive(gift('c2',5,{giftType:1,groupId:'combo'})));assert(!bar.receive(gift('c3',5,{giftType:1,groupId:'combo',repeatEnd:true})));
 assert.equal(bar.state().total,8);bar.reset();assert(!bar.receive(gift('one')));assert.equal(bar.state().total,0);assert(bar.receive(gift('new')));
 const data=JSON.stringify(bar.state());assert(!/private_sender|avatar|username|eventId|profile|roomId/.test(data));assert.equal(bar.state().gifts[0].image,'/widget/gift-assets/5655.png');bar.close();
});
test('shared delta IDs remain distinct and alias retransmission is deduplicated',()=>{
 const bar=createGiftBar();assert(bar.receive(gift('raw',1,{eventId:'delta1'}),{isDelta:true}));assert(bar.receive(gift('raw',1,{eventId:'delta2'}),{isDelta:true}));assert(!bar.receive(gift('raw',1,{eventId:'delta1'}),{isDelta:true}));assert.equal(bar.state().total,2);bar.close();
});
test('no connect at startup; one client, no show control, canceled events ignored',async()=>{
 let calls=0,connection;const bar=createGiftBar({env:{MNG_SHARED_LIVE_URL:'http://127.0.0.1:1234',MNG_SHARED_LIVE_TOKEN:'a'.repeat(64)},clientFactory(){calls++;connection=new EventEmitter();connection.disconnect=()=>{};connection.connect=async()=>{connection.emit('gift',gift('early'));return {roomId:'12'};};return connection;}});
 assert.equal(calls,0);await bar.connect('tester');assert.equal(bar.state().total,1);await bar.connect('tester');assert.equal(calls,1);connection.emit('gift',gift('late'));assert.equal(bar.state().total,2);bar.disconnect();connection.emit('gift',gift('stale'));assert.equal(bar.state().total,2);bar.close();
});
test('anonymous HTTP feed stays separate from manual text and settings survive restart at 300%',async t=>{
 const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'laser-gifts-'));let host=await createLaserHost({port:0,dataDir,env:{}});await host.listen();t.after(async()=>{await host.close();fs.rmSync(dataDir,{recursive:true,force:true});});
 host.controller.command('settings',{text:'PRIVATE MANUAL NAME',water:2.8,rocking:3});host.controller.command('enqueue',{type:'name',text:'PRIVATE MANUAL NAME'});host.giftBar.receive(gift('test'));assert.equal(host.controller.snapshot().queue.length,1);
 assert(host.giftBar.setTarget(50).ok);const feed=await(await fetch(host.base+'/api/widget-state')).json();assert.equal(feed.total,1);assert.equal(feed.percent,2);assert(!JSON.stringify(feed).includes('PRIVATE'));assert(!JSON.stringify(feed).includes('private_sender'));
 assert.equal((await fetch(host.base+'/api/widget-state',{headers:{Origin:'https://evil.invalid'}})).status,403);assert.equal((await fetch(host.base+'/src/runtime/game-live-client.cjs')).status,404);
 const offline=await(await fetch(host.base+'/api/gifts')).json();assert.equal(offline.available,false);await host.close();host=await createLaserHost({port:0,dataDir,env:{}});await host.listen();assert.equal(host.controller.snapshot().settings.water,2.8);assert.equal(host.controller.snapshot().settings.rocking,3);assert.equal(host.giftBar.state().target,50);assert.equal(host.controller.snapshot().queue.length,0);assert.equal(host.giftBar.state().total,0);
});
test('extended atmosphere preserves old settings and clamps invalid extremes',()=>{assert.equal(normalizeSettings({rocking:.45,water:.6}).water,.6);assert.equal(normalizeSettings({water:999,rocking:-1}).water,3);assert.equal(normalizeSettings({rocking:-1}).rocking,0);});
test('only scoped HTTPS gift link is returned; account and Launcher key never leave',async()=>{
 const env={MNG_WIDGET_PORT:'1234',MNG_WIDGET_ACCESS_KEY:'a'.repeat(64)};const good='https://example.invalid/overlays/'+'x'.repeat(43)+'/widget-overlay.html?game=lazer-kopru&mode=gifts';
 const fetchImpl=async()=>({ok:true,text:async()=>JSON.stringify({ready:true,links:{gifts:good,profiles:'PRIVATE'}})});assert.deepEqual(await widgetLinks({env,fetchImpl}),{ready:true,links:{gifts:good}});
 for(const bad of ['http://evil.invalid',good+'&key=secret',good.replace('lazer-kopru','profile-duel')])assert.equal((await widgetLinks({env,fetchImpl:async()=>({ok:true,text:async()=>JSON.stringify({ready:true,links:{gifts:bad}})})})).ready,false);
});
test('actual shared SSE transport delivers gifts to anonymous bar without starting manual shows',async t=>{
 const {createGameLiveServer}=require('../../launcher/source/lib/game-live-server.cjs');let observer,calls=0;
 const status={status:'connected',username:'tester',roomId:'12345'};
 const shared=await createGameLiveServer({ensureLive:async()=>{calls++;return status;},getStatus:()=>status,observe(value){observer=value;return()=>{observer=undefined;};}});
 const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'laser-sse-'));const host=await createLaserHost({port:0,dataDir,env:{MNG_SHARED_LIVE_URL:shared.url,MNG_SHARED_LIVE_TOKEN:shared.token}});await host.listen();
 t.after(async()=>{await host.close();await shared.close();fs.rmSync(dataDir,{recursive:true,force:true});});assert.equal(calls,0);
 assert((await host.giftBar.connect('tester')).ok);assert.equal(calls,1);observer.event('gift',gift('sse-message',3),status);
 for(let i=0;i<100&&host.giftBar.state().total!==3;i++)await new Promise(resolve=>setTimeout(resolve,10));assert.equal(host.giftBar.state().total,3);assert.equal(host.controller.snapshot().queue.length,0);
 const publicData=await(await fetch(host.base+'/api/widget-state')).text();assert(!publicData.includes('private_sender'));assert(!publicData.includes('avatar'));observer.event('gift',gift('sse-message',3),status);await new Promise(resolve=>setTimeout(resolve,30));assert.equal(host.giftBar.state().total,3);
});
