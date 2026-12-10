'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createInstallationView } = require('../lib/installation-view.cjs');
const { scan } = require('../lib/install-scan.cjs');
const tick = () => new Promise(resolve => setImmediate(resolve));

test('library returns pending immediately and shares the scan while disk work waits', async t => {
    let finish, report, calls = 0;
    const view = createInstallationView({ scan: onResult => { calls++; report=onResult; return new Promise(resolve=>{finish=resolve;}); }, onChange(){} });
    t.after(()=>view.close());
    assert.equal(view.read('vs').installationChecking,true);
    await tick();
    assert.equal(view.read('vs').installationChecking,true);
    report('vs',{installed:true});
    assert.equal(view.read('vs').installed,true);
    assert.equal(view.read('ring').installationChecking,true);
    assert.equal(calls,1);
    finish({}); await tick();
});

test('real worker discovers legacy installations and missing packages with a clean profile',async t=>{
    const root=fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-library-scan-'));
    t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
    const game=path.join(root,'games','vs');fs.mkdirSync(path.join(game,'public'),{recursive:true});
    fs.writeFileSync(path.join(game,'server.js'),'');fs.writeFileSync(path.join(game,'public/index.html'),'');
    const defs={vs:{id:'vs',klasor:'vs'},other:{id:'other',klasor:'other'}};
    const results=await scan({root,definitions:defs,versions:{vs:'1',other:'1'},previousPaths:{},userData:root,resourcesPath:root,appDir:root},()=>{});
    assert.equal(results.vs.installed,true);assert.equal(results.other.installed,false);
});
