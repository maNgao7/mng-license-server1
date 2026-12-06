'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {productionServer,productionClient,build}=require('../tools/build-release.cjs');
test('stable release removes synthetic event injection, keeps the real live and gift paths',()=>{
 const input=fs.readFileSync(path.join(__dirname,'../server.js'),'utf8'),out=productionServer(input,'7.1.0');
 assert.ok(!out.includes('/api/qa/event'));assert.ok(!out.includes('ORBIT_QA_TOKEN'));
 for(const marker of ["'/api/orbit-gifts/events'","'/api/orbit-gifts/config'",'function handleLiveEvent','function broadcast(message)','message.type === "connect"'])
  assert.ok(out.includes(marker),marker);
 assert.ok(out.includes('app: "mng-orbit", version: "7.1.0"'));
 assert.throws(()=>productionServer('unexpected server','7.1.0'));
});
test('release removes QA state alias without removing user test controls or widget readers',()=>{
 const input=fs.readFileSync(path.join(__dirname,'../public/app.js'),'utf8'),out=productionClient(input);
 assert.ok(!out.includes('orbitControls.qaState'));
 for(const marker of ['previewMass','joinTest','window.OrbitControls','startBattle','readState'])assert.ok(out.includes(marker),marker);
});
test('packaging refuses to write over source or an existing directory',()=>{
 const source=path.resolve(__dirname,'..');assert.throws(()=>build({source,target:source}));
 assert.throws(()=>build({source,target:path.join(source,'release')}));
 assert.throws(()=>build({source,target:__dirname}));
});
