import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {ContestRoom} from '../lib/room.mjs';
const tick=()=>new Promise(r=>setImmediate(r));
const url=(id,size)=>`https://p16.tiktokcdn.com/tos-avt/${id}~c5_${size}x${size}.jpeg?signature=${size}`;
function fixture(t){
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'contest-refresh-')),images=new Map();let hold;
 const portraits={async get(urls){if(hold&&urls[0].includes('/A~'))await hold;const size=Number(/_(\d+)x/.exec(urls[0])[1]),id=urls[0].split('/').at(-1).split('~')[0].toLowerCase();const image='./tikmng/media/file/'+id.repeat(8)+'-'+String(size).padStart(4,'0')+'-4000-8000-000000000000';images.set(image,{width:size,height:size});return image;},info:image=>images.get(image)||{width:0,height:0}};
 const room=new ContestRoom({id:'test',folder,portraits,offline:true,createConnection:()=>{throw Error('No LIVE allowed');}});t.after(()=>{room.close();fs.rmSync(folder,{recursive:true,force:true});});
 return {room,hold:p=>hold=p,event:(id,size)=>room.receive('chat',{user:{uniqueId:'alice',avatarLarger:url(id,size)},comment:'hello'})};
}
test('new smaller asset reaches selected 2/3/4 slots and public/Top without changing scores/settings',async t=>{
 const f=fixture(t),r=f.room;f.event('A',1080);await tick();const a=r.profiles.get('alice').image;
 f.event('A',72);await tick();assert.equal(r.profiles.get('alice').image,a);
 r.settings={soundVolume:.23,customAction:{gift:'5655',amount:17}};const settings=JSON.stringify(r.settings);r.state.giftPoints=[13,2,3,4];
 f.event('B',72);await tick();assert.match(r.profiles.get('alice').image,/bbbbbbbb-0072/);
 r.command('top-add',{id:'alice'});
 for(const mode of [2,3,4]){r.state.mode=mode;r.state.slots[0]='alice';assert.match(r.publicSnapshot().profiles[0].image,/bbbbbbbb-0072/);assert.match(r.snapshot().profiles.find(p=>p.id==='alice').image,/bbbbbbbb-0072/);assert.match(r.top.rows.get('alice').image,/bbbbbbbb-0072/);}
 assert.deepEqual(r.state.giftPoints,[13,2,3,4]);assert.equal(JSON.stringify(r.settings),settings);
});
test('late A and old snapshot sources cannot undo B or a manual photo override',async t=>{
 const f=fixture(t);let finish;f.hold(new Promise(r=>finish=r));f.event('A',1080);await tick();f.event('B',72);await tick();finish();await tick();
 assert.match(f.room.profiles.get('alice').image,/bbbbbbbb-0072/);f.event('A',1080);await tick();assert.match(f.room.profiles.get('alice').image,/bbbbbbbb-0072/);
 f.room.profiles.get('alice').photoOverride=true;f.room.profiles.get('alice').image='manual';f.event('C',1080);await tick();assert.equal(f.room.profiles.get('alice').image,'manual');
});
test('repeated cached event does not postpone the source TTL forever',async t=>{
 const f=fixture(t);f.event('A',1080);await tick();f.room.profiles.get('alice').imageCheckedAt=1;f.event('A',1080);await tick();assert.equal(f.room.profiles.get('alice').imageCheckedAt,1);
});
