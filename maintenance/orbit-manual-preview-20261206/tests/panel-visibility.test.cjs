'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../public/panel-visibility.js'),'utf8');
function run(saved){
  const store=new Map([['mng_orbit_panel_visibility_v1',saved]]),elements=new Map(),inputs=new Map();
  const make=()=>{const classes=new Set(),handlers={};return {hidden:true,handlers,classes,addEventListener:(k,fn)=>handlers[k]=fn,setAttribute(){},contains(){return false},classList:{toggle(k,on){if(on)classes.add(k);else classes.delete(k)}},focus(){}}};
  for(const id of ['orbitSideSpecials','orbitWinnersPanel','orbitRankingPanel','roundTimer','orbitManualHud','orbitFeedingStatus','panelVisibilityButton','panelVisibilityMenu'])elements.set(id,make());
  elements.get('panelVisibilityMenu').querySelector=s=>{const name=s.match(/"(.*?)"/)[1];if(!inputs.has(name))inputs.set(name,{checked:true});return inputs.get(name)};
  vm.runInNewContext(source,{document:{getElementById:id=>elements.get(id),addEventListener(){}},localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)}});
  return {elements,store,change(name,checked){elements.get('panelVisibilityMenu').handlers.change({target:{dataset:{orbitPanel:name},checked}})}};
}
test('top/H controls and the feeding counter hide independently and survive reopening with old preferences',()=>{
  const h=run(JSON.stringify({winners:false,ranking:false}));
  assert.ok(h.elements.get('orbitWinnersPanel').classes.has('orbit-panel-hidden'));
  assert.ok(!h.elements.get('orbitManualHud').classes.has('orbit-panel-hidden'));
  h.change('controls',false);assert.ok(h.elements.get('orbitManualHud').classes.has('orbit-panel-hidden'));
  assert.ok(!h.elements.get('orbitFeedingStatus').classes.has('orbit-panel-hidden'));
  h.change('feeding',false);
  const reopened=run(h.store.get('mng_orbit_panel_visibility_v1'));
  for(const id of ['orbitManualHud','orbitFeedingStatus','orbitWinnersPanel','orbitRankingPanel'])assert.ok(reopened.elements.get(id).classes.has('orbit-panel-hidden'));
  reopened.change('controls',true);assert.ok(!reopened.elements.get('orbitManualHud').classes.has('orbit-panel-hidden'));
  assert.ok(reopened.elements.get('orbitFeedingStatus').classes.has('orbit-panel-hidden'));
});
test('invalid display storage recovers and unknown panel changes cannot write saved state',()=>{
  const h=run('{broken');assert.ok(!h.elements.get('orbitManualHud').classes.has('orbit-panel-hidden'));
  h.change('not-a-panel',false);assert.equal(h.store.get('mng_orbit_panel_visibility_v1'),'{broken');
});
