import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),{choosePortrait,createPortraitGuard,portraitIdentity}=require('../portrait-policy.cjs');
const sharp=require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
const url=(id,size)=>`https://p16.tiktokcdn.com/tos-avt/${id}~c5_${size}x${size}.jpeg?signature=${size}`;
const photo=async(id,size)=>({url:url(id,size),buffer:await sharp({create:{width:size,height:size,channels:3,background:'red'}}).png().toBuffer()});
test('new smaller identity wins; signed CDN variant keeps decoded resolution even if compressed bytes are smaller',async()=>{
 const a=await photo('A',1080),b=await photo('B',72);assert.equal(choosePortrait(a,b),b);
 const low=await photo('A',72);low.buffer=Buffer.concat([low.buffer,Buffer.alloc(a.buffer.length+100)]);
 assert.equal(choosePortrait(a,low),a);assert.equal(choosePortrait(b,null),b);
 assert.equal(portraitIdentity(url('A',72)),portraitIdentity(url('A',1080)));
});
test('stale async generation cannot publish; refresh attempts and downloads coalesce',async()=>{
 let now=0,calls=0;const g=createPortraitGuard({now:()=>now});const a=g.observe('alice',url('A',1080));const b=g.observe('alice',url('B',72));
 assert(!g.current('alice',a));assert(g.current('alice',b));assert.equal(g.observe('alice',url('A',72)).identity,b.identity);
 assert(g.refresh('alice'));assert(!g.refresh('alice'));now=5001;assert(g.refresh('alice'));
 const load=async()=>{calls++;return 'photo';};assert.deepEqual(await Promise.all([g.download('B',load),g.download('B',load)]),['photo','photo']);assert.equal(calls,1);
});
