import test from 'node:test';
import assert from 'node:assert/strict';
import {ProfileSources,extractSources} from '../lib/profile-sources.mjs';
test('Missing metadata expires after one minute instead of hiding recovered HD sources for ten minutes',async()=>{
  let now=0,calls=0;const provider=new ProfileSources({now:()=>now,fetch:async()=>{calls++;return new Response('<html></html>',{headers:{'Content-Type':'text/html'}});}});
  await provider.get('missing');await provider.get('missing');assert.equal(calls,1);now=60001;await provider.get('missing');assert.equal(calls,2);provider.close();
});
test('Normal desktop rendering follows an unavailable HTTP response, including network failures',async()=>{
  let calls=0;const sources=[{rank:4,urls:['https://p16.tiktokcdn.com/original.png']}];
  const lookup=new ProfileSources({fetch:async()=>{throw new Error('Network unavailable');},render:async()=>{calls++;return sources;}});
  assert.deepEqual(await lookup.get('alice'),sources);assert.deepEqual(await lookup.get('alice',{renderOnly:true}),sources);assert.equal(calls,1);lookup.close();
});
test('A misleading larger metadata field can request one rendered fallback after pixel inspection',async()=>{
  let calls=0;const sources=[{rank:4,urls:['https://p16.tiktokcdn.com/real-original.png']}];
  const lookup=new ProfileSources({fetch:async()=>new Response(page(),{headers:{'Content-Type':'text/html'}}),render:async()=>{calls++;return sources;}});
  assert.ok((await lookup.get('alice')).length);assert.equal(calls,0);
  assert.deepEqual(await lookup.get('alice',{renderOnly:true}),sources);assert.equal(calls,1);lookup.close();
});
const page=(username='alice')=>'<html><script id="__UNIVERSAL_DATA_FOR_REHYDRATION__" type="application/json">'+JSON.stringify({__DEFAULT_SCOPE__:{'webapp.user-detail':{userInfo:{user:{uniqueId:username,avatarLarger:'https://p16.tiktokcdn.com/1080.png?x-signature=original',avatarThumb:'https://p16.tiktokcdn.com/72.png'}}}}})+'</script></html>';

test('Desktop warmup skips the slow HTTP route and reuses the rendered original',async()=>{
  let http=0,renders=0;const sources=[{rank:4,urls:['https://p16.tiktokcdn.com/original.png']}];
  const provider=new ProfileSources({fetch:async()=>{http++;return new Response('');},render:async()=>{renders++;return sources;}});
  assert.deepEqual(await provider.get('alice',{preferRender:true}),sources);
  assert.deepEqual(await provider.get('alice'),sources);assert.equal(http,0);assert.equal(renders,1);provider.close();
});
test('Structured profile metadata preserves signed URLs and validates the exact username',()=>{
  const sources=extractSources(page(),'alice');assert.equal(sources[0].rank,4);assert.equal(sources[0].urls[0],'https://p16.tiktokcdn.com/1080.png?x-signature=original');
  assert.deepEqual(extractSources(page('other'),'alice'),[]);
  assert.deepEqual(extractSources('<html><script>alert("not executed")</script>Challenge</html>','alice'),[]);
  assert.deepEqual(extractSources(page(),'../invalid'),[]);
  const sigi='<script id="SIGI_STATE">'+JSON.stringify({UserModule:{users:{alice:{uniqueId:'alice',avatarLarger:'https://p16.tiktokcdn.com/a.jpg'}}}})+'</script>';
  assert.equal(extractSources(sigi,'alice')[0].urls[0],'https://p16.tiktokcdn.com/a.jpg');
});
test('Profile lookup is deduplicated, cached and bounded to two in-flight requests',async t=>{
  let calls=0,active=0,maxActive=0;
  const lookup=new ProfileSources({fetch:async url=>{calls++;active++;maxActive=Math.max(active,maxActive);await new Promise(resolve=>setImmediate(resolve));active--;return new Response(page(url.pathname.slice(2)),{headers:{'content-type':'text/html'}});}});t.after(()=>lookup.close());
  const [a,b,c]=await Promise.all([lookup.get('alice'),lookup.get('alice'),lookup.get('bob')]);
  assert.deepEqual(a,b);assert.ok(c.length>0);assert.equal(calls,2);assert.equal(maxActive,2);
  assert.deepEqual(await lookup.get('alice'),a);assert.equal(calls,2);
});
test('Blocked profiles and cross-origin redirects stop quietly without bypass attempts',async t=>{
  let calls=0;const lookup=new ProfileSources({fetch:async()=>{calls++;return new Response(null,{status:302,headers:{location:'https://evil.invalid/profile'}});}});t.after(()=>lookup.close());
  assert.deepEqual(await lookup.get('alice'),[]);assert.deepEqual(await lookup.get('alice'),[]);assert.equal(calls,1);
  const blocked=new ProfileSources({fetch:async()=>new Response('Verification required',{status:403})});t.after(()=>blocked.close());
  assert.deepEqual(await blocked.get('alice'),[]);
});
