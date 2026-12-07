import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {PortraitCache,portraitCandidates} from '../lib/portrait-cache.mjs';

test('Avatar candidates preserve original URLs and prefer larger SDK fields',()=>{
  const large='https://p16.tiktokcdn.com/large.png?signature=original';
  const candidates=portraitCandidates({user:{avatar_larger:{url_list:[large]},avatarLarge:{urlList:[large]},avatarThumb:{urlList:['https://p16.tiktokcdn.com/thumb.png']}}});
  assert.deepEqual(candidates,[{rank:4,urls:[large]},{rank:1,urls:['https://p16.tiktokcdn.com/thumb.png']}]);
});
test('A failed candidate falls back to another original source and caches exact image bytes',async t=>{
  const folder=fs.mkdtempSync(path.resolve('qa/portrait-test-')),calls=[];
  const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==','base64');
  const cache=new PortraitCache(folder,{download:async url=>{calls.push(url);if(url.includes('expired'))throw new Error('expired');return {bytes,extension:'png'};}});t.after(()=>cache.close());
  const url='https://p16.tiktokcdn.com/original.png',image=await cache.get(['https://p16.tiktokcdn.com/expired.png',url]);
  assert.match(image,/^\.\/tikmng\/media\/file\/[a-f0-9-]{36}$/);
  assert.deepEqual(fs.readFileSync(cache.file(image.split('/').at(-1))),bytes);
  assert.deepEqual(cache.info(image),{width:1,height:1});
  assert.equal(await cache.get([url]),image);assert.equal(calls.length,2);
  assert.equal(await cache.get(['http://127.0.0.1/private.png']), '');assert.equal(calls.length,2);
});

test('HD originals have reserved lanes and cannot be starved by queued thumbnails',async()=>{
  const folder=fs.mkdtempSync(path.resolve('qa/portrait-priority-')),started=[],release=new Map();
  const bytes=fs.readFileSync(path.resolve('dist/assets/logo.png'));
  const cache=new PortraitCache(folder,{download:url=>{started.push(url);return new Promise(resolve=>release.set(url,()=>resolve({bytes,extension:'png'})));}});
  const url=name=>'https://p16.tiktokcdn.com/'+name+'.png';
  const a=cache.get([url('thumb1')]),b=cache.get([url('thumb2')]),c=cache.get([url('thumb3')]);
  const hd1=cache.get([url('hd1')],{priority:true}),hd2=cache.get([url('hd2')],{priority:true});
  assert.deepEqual(started,[url('thumb1'),url('hd1'),url('hd2')]);assert.equal(cache.active,3);
  release.get(url('hd1'))();release.get(url('hd2'))();assert.ok(await hd1);assert.ok(await hd2);
  const promoted=cache.get([url('thumb3')],{priority:true});assert.ok(started.includes(url('thumb3')));
  release.get(url('thumb3'))();assert.equal(await c,await promoted);
  cache.close();release.get(url('thumb1'))();await a;await b;
});

test('A full signed-URL cache accepts new people without deleting old portrait files',async t=>{
  const folder=fs.mkdtempSync(path.resolve('qa/portrait-full-')),bytes=fs.readFileSync(path.resolve('dist/assets/logo.png'));
  const cache=new PortraitCache(folder,{maxEntries:2,download:async()=>({bytes,extension:'png'})});t.after(()=>cache.close());
  const saved=[];
  for(let i=0;i<6;i++)saved.push(await cache.get(['https://p16.tiktokcdn.com/photo-'+i+'.png']));
  assert.ok(saved.every(Boolean));assert.equal(cache.index.size,2);
  assert.equal(new Set(saved).size,1,'Identical originals with refreshed signatures share one file');
  const file=cache.file(saved[0].split('/').at(-1));assert.deepEqual(fs.readFileSync(file),bytes);
  cache.close();const reopened=new PortraitCache(folder,{maxEntries:2,download:async()=>({bytes,extension:'png'})});t.after(()=>reopened.close());
  assert.equal(await reopened.get(['https://p16.tiktokcdn.com/another-person.png']),saved[0]);
  assert.deepEqual(fs.readFileSync(file),bytes);
});

test('A missing cache file is fetched again instead of returning a broken image URL',async t=>{
  const folder=fs.mkdtempSync(path.resolve('qa/portrait-missing-')),bytes=fs.readFileSync(path.resolve('dist/assets/logo.png'));let calls=0;
  const cache=new PortraitCache(folder,{download:async()=>{calls++;return {bytes,extension:'png'};}});t.after(()=>cache.close());
  const url='https://p16.tiktokcdn.com/profile.png',first=await cache.get([url]);
  fs.unlinkSync(cache.file(first.split('/').at(-1)));
  const second=await cache.get([url]);assert.notEqual(second,first);assert.equal(calls,2);assert.ok(cache.file(second.split('/').at(-1)));
});
