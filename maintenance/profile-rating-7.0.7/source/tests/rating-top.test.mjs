import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {RatingTop} from '../rating-top.mjs';
function fixture(t) { const folder=fs.mkdtempSync(path.join(os.tmpdir(),'rating-top-')); t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));return path.join(folder,'top.json'); }
const person=id=>({uniqueId:id,nickname:id.toUpperCase(),profilePictureUrl:''});
test('real averages sort numerically; a lower later round cannot erase a high score; reload preserves identity and removal',t=>{
 const file=fixture(t),top=new RatingTop(file);
 top.record(person('alice'),9.5,4);top.record(person('bob'),10,1);top.record(person('carol'),8.25,20);
 top.record(person('alice'),2,2);top.record(person('carol'),9.8,5);
 assert.deepEqual(top.snapshot().map(row=>[row.uniqueId,row.ortalama]),[['bob',10],['carol',9.8],['alice',9.5]]);
 assert.equal(top.rows.get('alice').oySayisi,4);
 const saved=top.snapshot(),restored=new RatingTop(file);assert.deepEqual(restored.snapshot(),saved);
 const id=restored.rows.get('carol').id;assert(restored.remove(id));assert.equal(new RatingTop(file).rows.has('carol'),false);
});
test('manual add, +1 and edits reorder without votes or fabricated legacy win scores',t=>{
 const file=fixture(t),top=new RatingTop(file);
 assert(top.record(person('alice'),7,0,{manual:true}));assert(top.record(person('bob'),7.5,0,{manual:true}));
 assert(top.record(person('alice'),top.rows.get('alice').ortalama+1,0,{manual:true}));assert.equal(top.snapshot()[0].uniqueId,'alice');
 assert(top.record(person('alice'),3.5,0,{manual:true}));assert.equal(top.snapshot()[0].uniqueId,'bob');
 for(const invalid of [-1,11,NaN,Infinity,'10'])assert.equal(top.record(person('bad'),invalid),false);
 fs.writeFileSync(file,JSON.stringify({schema:1,rows:[{uniqueId:'legacy',wins:999}]}));assert.deepEqual(new RatingTop(file).snapshot(),[]);
 fs.writeFileSync(file,'broken');assert.deepEqual(new RatingTop(file).snapshot(),[]);
});
