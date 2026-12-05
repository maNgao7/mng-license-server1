import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {EventEmitter} from 'node:events';
import {ContestRoom} from '../lib/room.mjs';
import {PortraitCache,portraitCandidates} from '../lib/portrait-cache.mjs';
const qa=path.resolve('qa');fs.mkdirSync(qa,{recursive:true});
const image='./tikmng/media/file/11111111-1111-4111-8111-111111111111';
const flush=()=>new Promise(r=>setImmediate(r));
function fixture(t,extra={}){
 const connections=[];const options={id:randomUUID(),folder:fs.mkdtempSync(path.join(qa,'portrait-pipeline-')),portraits:{get:async()=>image,import:()=>image,info:()=>({width:800,height:800})},profileSources:{get:async()=>[]},createConnection:async()=>{const c=new EventEmitter();c.connect=async()=>({roomId:'123456',isConnected:true});c.disconnect=()=>{};connections.push(c);return c;},...extra};
 const room=new ContestRoom(options);t.after(()=>room.close());return {room,options,connections};
}
test('normalized feed avatar URLs remain candidates without trusting arbitrary local paths',()=>{
 assert.deepEqual(portraitCandidates({avatarUrls:['https://p16.tiktokcdn.com/a.png']}),[{rank:2,urls:['https://p16.tiktokcdn.com/a.png']}]);
});
test('late shared portrait refreshes off-slot Top, both projections and reload without another win',async t=>{
 let resolve;const waiting=new Promise(r=>resolve=r);
 const {room,options}=fixture(t,{resolvePortrait:()=>waiting});
 room.profiles.set('alice',{id:'alice',name:'Alice',image:'',source:'live'});
 room.command('top-add',{id:'alice'});assert.equal(room.state.slots.includes('alice'),false);
 const task=room.upgradePortrait('alice');resolve({bytes:Buffer.from('injected-cache-fixture'),width:800,height:800,source:'launcher-cache'});await task;
 assert.equal(room.snapshot().top.rows[0].image,image);assert.deepEqual(room.snapshot().top,room.publicSnapshot().top);assert.equal(room.top.rows.get('alice').wins,1);
 room.profiles.delete('alice');room.flush();room.close();const restored=new ContestRoom(options);t.after(()=>restored.close());
 assert.equal(restored.profiles.get('alice').image,image);assert.equal(restored.top.rows.get('alice').wins,1);assert.equal(restored.state.slots.includes('alice'),false);
});
test('selection upgrades after pending shared cache on tick; reconnect and blank events preserve image, score and wins',async t=>{
 let ready=false;const {room,connections}=fixture(t,{resolvePortrait:async()=>ready?{bytes:Buffer.from('cache'),width:800,height:800,source:'launcher-cache'}:null});
 await room.live.start('host');room.receive('member',{user:{uniqueId:'alice',nickname:'Alice'}});room.command('assign',{slot:0,id:'alice'});await flush();
 assert.equal(room.profiles.get('alice').image,'');ready=true;room.portraitRetry.set('alice',0);room.tick();await flush();
 assert.equal(room.publicSnapshot().profiles[0].image,image);
 room.profiles.set('bob',{id:'bob',name:'Bob',image:'',source:'live'});room.command('assign',{slot:1,id:'bob'});assert.equal(room.command('toggle').ok,true);const chat={user:{uniqueId:'supporter'},comment:'1',common:{msgId:'choice'}};room.receive('chat',chat);
 const gift={user:{uniqueId:'supporter'},giftId:'5655',giftType:0,repeatCount:1,diamondCount:1,common:{msgId:'gift'}};room.receive('gift',gift);room.command('finish');assert.equal(room.top.rows.get('alice').wins,1);
 room.live.stop();await room.live.start('host');assert.equal(connections.length,2);room.receive('member',{user:{uniqueId:'alice'}});room.receive('gift',gift);await flush();
 assert.equal(room.profiles.get('alice').image,image);assert.equal(room.top.rows.get('alice').wins,1);assert.equal(room.publicSnapshot().profiles[0].image,image);
 room.command('top-remove',{id:'alice'});room.changed();assert.equal(room.top.rows.size,0,'photo refresh must not recreate deleted wins');
});

test('cached thumbnails remain available while manual photo quality rules stay unchanged',t=>{
 const cache=new PortraitCache(fs.mkdtempSync(path.join(qa,'cached-thumbnail-')));t.after(()=>cache.close());
 const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9Zl1sAAAAASUVORK5CYII=','base64');
 assert.throws(()=>cache.import(bytes),/512/);const image=cache.importCached(bytes);assert.equal(cache.info(image).width,1);
 assert.deepEqual(fs.readFileSync(cache.file(image.split('/').at(-1))),bytes);
});
