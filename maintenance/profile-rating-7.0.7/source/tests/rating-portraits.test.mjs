import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {RatingPortraits} from '../rating-portraits.mjs';
const sharp=createRequire(import.meta.url)('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
const flush=()=>new Promise(r=>setImmediate(r));
export const url=(id,size,signature=size)=>`https://p16.tiktokcdn.com/tos-avt/${id}~c5_${size}x${size}.jpeg?signature=${signature}`;
const png=size=>sharp({create:{width:size,height:size,channels:3,background:'red'}}).png().toBuffer();
function fixture(t,options={}){const folder=fs.mkdtempSync(path.join(os.tmpdir(),'rating-photo-'));const service=new RatingPortraits({folder,...options});t.after(()=>{service.close();fs.rmSync(folder,{recursive:true,force:true});});return {service,folder};}
test('event candidates display the thumbnail and HD before a slow Teke Tek source lookup; content hash and reload reuse the verified bytes',async t=>{
 const small=await png(72),large=await png(1080),changes=[];let release;const hold=new Promise(r=>release=r);
 const {service,folder}=fixture(t,{onChange:(id,source)=>changes.push(source),sourcesEngine:{ProfileSources:class{get(){return hold;}close(){}}},download:async source=>({bytes:source.includes('1080x')?large:small,extension:'png'})});
 service.observe('alice',{user:{avatarThumb:url('A',72),avatarLarger:url('A',1080)}},{selected:true});
 await Promise.all([...service.tasks]);assert.equal(service.people.get('alice').avatarWidth,1080);assert(changes.length>=1);
 const image=service.photo('alice');release([]);await service.idle('alice');
 await service.apply('alice',[{rank:4,urls:[url('A',1080,'new-signature')]}]);assert.equal(service.photo('alice'),image);
 assert.equal(Object.keys(JSON.parse(fs.readFileSync(path.join(folder,'content-index.json')))).length,2);
 const restored=new RatingPortraits({folder,lookup:false});t.after(()=>restored.close());assert.equal(restored.photo('alice'),image);assert.equal(restored.people.get('alice').avatarWidth,1080);
});
test('late old HD cannot undo a new small photo; blank or retired sources cannot downgrade or resurrect it',async t=>{
 let finish;const hold=new Promise(r=>finish=r),large=await png(1080),small=await png(72);
 const {service}=fixture(t,{lookup:false,download:async source=>{if(source.includes('/A~'))await hold;return {bytes:source.includes('1080x')?large:small,extension:'png'};}});
 service.observe('alice',{avatarLarger:url('A',1080)});await flush();service.observe('alice',{avatarThumb:url('B',72)});await flush();await flush();finish();await Promise.all([...service.tasks]);
 assert.match(service.people.get('alice').identity,/\/B$/);assert.equal(service.people.get('alice').avatarWidth,72);
 service.observe('alice',{avatarLarger:url('A',1080)});service.observe('alice',{});await Promise.all([...service.tasks]);assert.match(service.people.get('alice').identity,/\/B$/);
 service.observe('alice',{avatarLarger:url('B',1080)});await Promise.all([...service.tasks]);service.observe('alice',{avatarThumb:url('B',72)});await Promise.all([...service.tasks]);assert.equal(service.people.get('alice').avatarWidth,1080);
});
test('busy visible lookups leave both selected Teke Tek lanes free',async t=>{
 const started=[],gates=[];
 const {service}=fixture(t,{sourcesEngine:{ProfileSources:class{get(name){started.push(name);return new Promise(r=>gates.push(r));}close(){}}}});
 service.observe('viewer_a');service.observe('viewer_b');service.observe('selected_a',{}, {selected:true});service.observe('selected_b',{}, {selected:true});
 assert.deepEqual(started,['viewer_a','selected_a','selected_b']);
 for(let i=0;i<8;i++){gates.splice(0).forEach(done=>done([]));await flush();}await service.idle();
});
