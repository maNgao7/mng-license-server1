import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const helper = fs.readFileSync(new URL('../public/portrait-loader.js', import.meta.url), 'utf8').trim();
const flush = () => new Promise(resolve => setImmediate(resolve));
function harness() {
  let sequence=0, healthy=false;
  const timers=new Map(), requests=[], revoked=[];
  class TestURL extends URL {
    static createObjectURL() { return 'blob:portrait-'+(++sequence); }
    static revokeObjectURL(url) { revoked.push(url); }
  }
  class Probe {
    set src(value) { this.value=value;this.naturalWidth=128;queueMicrotask(()=>this.onload?.()); }
    get src() { return this.value; }
  }
  const context=vm.createContext({URL:TestURL,Image:Probe,AbortController,location:{href:'http://localhost/',origin:'http://localhost'},
    setTimeout(fn,ms){const id=++sequence;timers.set(id,{fn,ms});return id;},clearTimeout(id){timers.delete(id);},
    async fetch(url){requests.push(url.href);return {ok:healthy,headers:{get(){return 'image/png';}},async blob(){return {};}};}});
  vm.runInContext(helper,context);
  const image={src:'',removeAttribute(){this.src='';}};
  return {image,requests,timers,revoked,set:(identity,source,fallback='fallback')=>context.setNativePortrait(image,identity,source,fallback),
    healthy:()=>healthy=true, async retry(){const item=[...timers].find(([,v])=>v.ms===2500);assert.ok(item);timers.delete(item[0]);item[1].fn();await flush();}};
}

test('portrait failures stop after five attempts; repeated state does not restart the budget',async()=>{
  const h=harness();h.set('alice','/api/image?user=alice');await flush();
  for(let i=0;i<4;i++)await h.retry();
  assert.equal(h.requests.length,5);assert.equal(h.timers.size,0);
  for(let i=0;i<30;i++)h.set('alice','/api/image?user=alice');
  await flush();assert.equal(h.requests.length,5);assert.equal(h.image.src,'fallback');
  assert.equal(new URL(h.requests.at(-1)).searchParams.get('portraitRetry'),'4');
});

test('same identity retains decoded photo, accepts raster/data upgrades and clears on identity change',async()=>{
  const h=harness();h.healthy();h.set('Alice','/api/image?user=alice&url=one');await flush();
  const first=h.image.src;assert.match(first,/^blob:/);
  h.set('@ALICE','');assert.equal(h.image.src,first);
  h.set('alice','data:image/svg+xml,placeholder');assert.equal(h.image.src,first);
  h.set('alice','/api/image?user=alice&url=two');assert.equal(h.image.src,first);await flush();
  assert.notEqual(h.image.src,first);assert.ok(h.revoked.includes(first));
  h.set('alice','data:image/png;base64,custom');await flush();assert.equal(h.image.src,'data:image/png;base64,custom');
  h.set('bob','');assert.equal(h.image.src,'fallback');assert.equal(h.timers.size,0);
});

test('native standalone templates embed the exact tested loader',()=>{
  for(const name of ['widget.html','widget-vs.html','widget-leaderboard.html']){
    assert.ok(fs.readFileSync(new URL('../public/'+name,import.meta.url),'utf8').includes(helper),name);
  }
});
