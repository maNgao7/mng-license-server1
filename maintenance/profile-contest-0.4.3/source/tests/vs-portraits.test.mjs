import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import {VsPortraits} from '../lib/vs-portraits.mjs';
const require=createRequire(import.meta.url),sharp=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const image=(width=1080)=>sharp({create:{width,height:width,channels:3,background:'#287a89'}}).png().toBuffer();
const folder=()=>fs.mkdtempSync(path.resolve('qa/vs-cache-'));
function writeCache(dir,id,bytes,url='https://p16.tiktokcdn.com/avatar.jpg'){fs.writeFileSync(path.join(dir,'user_'+id+'.bin'),bytes);fs.writeFileSync(path.join(dir,'user_'+id+'.json'),JSON.stringify({url,contentType:'image/png'}));}
const health=()=>new Response(JSON.stringify({app:'tiktok-vs',ok:true}),{headers:{'Content-Type':'application/json'}});

test('Existing VS/profile-score cache returns original pixels and bytes without a network request',async()=>{
  const dir=folder(),bytes=await image(),provider=new VsPortraits({folders:[dir],fetch:()=>{throw new Error('No network expected');}});
  writeCache(dir,'cached_person',bytes);const result=await provider.get('cached_person');assert.equal(result.source,'vs-cache');assert.equal(result.width,1080);assert.deepEqual(result.bytes,bytes);provider.close();
});
test('The best cache is selected by actual pixels, not compressed file length',async()=>{
  const low=folder(),high=folder(),small=await image(72),large=await image(1080);writeCache(low,'test_person',Buffer.concat([small,Buffer.alloc(30000)]));writeCache(high,'test_person',large);
  const provider=new VsPortraits({folders:[low,high]});assert.deepEqual((await provider.get('test_person')).bytes,large);provider.close();
});
test('Unknown usernames, path traversal, untrusted metadata and invalid images are never used',async()=>{
  const dir=folder(),provider=new VsPortraits({folders:[dir]});assert.equal(await provider.get('../outside'),null);assert.equal(await provider.get('missing'),null);
  writeCache(dir,'bad_domain',await image(),'https://evil.invalid/photo.jpg');assert.equal(await provider.get('bad_domain'),null);
  writeCache(dir,'bad_image',Buffer.from('<svg></svg>'));assert.equal(await provider.get('bad_image'),null);provider.close();
});
test('The exact existing highres domain API is requested only after checking the service identity',async()=>{
  const bytes=await image(),requests=[],provider=new VsPortraits({fetch:async(url,options)=>{requests.push({url,options});return requests.length===1?health():new Response(bytes,{headers:{'Content-Type':'image/png'}});}});
  const original='https://p16.tiktokcdn.com/photo.jpg?x-signature=untouched%2Bvalue';const result=await provider.get('test_person',[original]);assert.equal(result.source,'vs-service');assert.deepEqual(result.bytes,bytes);
  const url=new URL(requests[1].url);assert.equal(url.origin,'http://127.0.0.1:3000');assert.equal(url.pathname,'/api/image');assert.equal(url.searchParams.get('highres'),'1');assert.equal(url.searchParams.get('user'),'test_person');assert.equal(url.searchParams.get('url'),original);assert.equal(requests[1].options.redirect,'error');provider.close();
});
test('A different service on port 3000 is not given usernames or image URLs',async()=>{
  let count=0;const provider=new VsPortraits({fetch:async()=>{count++;return new Response(JSON.stringify({ok:true,app:'other'}),{headers:{'Content-Type':'application/json'}});}});
  assert.equal(await provider.get('test_person',['https://p16.tiktokcdn.com/photo.jpg']),null);assert.equal(count,1);provider.close();
});
test('A fallback SVG or thumbnail from VS never pretends to be a high-resolution portrait',async()=>{
  for(const [body,type] of [[Buffer.from('<svg></svg>'),'image/svg+xml'],[await image(72),'image/png']]){let count=0;const provider=new VsPortraits({fetch:async()=>++count===1?health():new Response(body,{headers:{'Content-Type':type}})});assert.equal(await provider.get('test_person',['https://p16.tiktokcdn.com/photo.jpg']),null);provider.close();}
});
test('Concurrent calls coalesce and failures back off, but an available shared cache can be read immediately',async()=>{
  const dir=folder();let calls=0,now=0;const provider=new VsPortraits({folders:[dir],now:()=>now,fetch:async()=>{calls++;throw new Error('Service closed');}}),urls=['https://p16.tiktokcdn.com/photo.jpg'];
  const first=provider.get('test_person',urls),second=provider.get('test_person',urls);assert.equal(first,second);assert.equal(await first,null);assert.equal(await provider.get('test_person',urls),null);assert.equal(calls,1);
  writeCache(dir,'test_person',await image(),urls[0]);assert.equal((await provider.get('test_person',urls)).width,1080);assert.equal(calls,1);provider.close();
});
test('The adapter does not accept a remote provider or send a private/non-CDN URL to VS',async()=>{
  assert.throws(()=>new VsPortraits({base:'https://remote.invalid'}));let calls=0;const provider=new VsPortraits({fetch:async()=>{calls++;throw new Error();}});assert.equal(await provider.get('test_person',['http://127.0.0.1/private']),null);assert.equal(calls,0);provider.close();
});
