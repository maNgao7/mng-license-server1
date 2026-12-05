'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const { createRequire } = require('node:module');
const owner = require('../desktop.cjs');
const bundled = { ...JSON.parse(fs.readFileSync(owner.DEFAULT_SETTINGS, 'utf8')), viewerJoin: { enabled: true, seconds: 60 } };
function isolated(t) { const root = fs.mkdtempSync(path.join(os.tmpdir(), 'carrot-defaults-')); t.after(() => fs.rmSync(root, {recursive:true})); return root; }
test('fresh installation persists the approved thirteen rules before configuring actions', t => {
 const file = path.join(isolated(t), 'data', 'tikmng-actions-v1.json'); let configured;
 const store = owner.createSettingsStore(file, {configure(rules, interactions) { assert.ok(fs.existsSync(file)); configured = {rules,interactions}; }});
 const got = store.load(); assert.equal(got.rules.length,13); assert.deepEqual(got,bundled); assert.deepEqual(configured.rules,bundled.rules);
 assert.deepEqual(JSON.parse(fs.readFileSync(file)), bundled); assert.equal(got.interactions.like.threshold,100);
 assert.deepEqual(owner.createSettingsStore(file).load(),got);
});
test('custom bindings, explicit empty list, and interaction choices survive startup byte for byte', t => {
 const root = isolated(t);
 for (const rules of [[],[{giftId:'5655',action:'collect',amount:37}]]) {
  const file = path.join(root, `settings-${rules.length}.json`), saved = structuredClone(bundled); saved.rules = rules; saved.interactions.like.enabled = false; saved.interactions.like.threshold = 413;
  const text = JSON.stringify(saved,null,2);fs.writeFileSync(file,text);
  assert.deepEqual(owner.createSettingsStore(file).load(),saved);assert.equal(fs.readFileSync(file,'utf8'),text);
 }
});
test('corrupt saved settings are reported and never overwritten with defaults', t => {
 const file=path.join(isolated(t),'settings.json');fs.writeFileSync(file,'broken');
 assert.throws(()=>owner.createSettingsStore(file).load());assert.equal(fs.readFileSync(file,'utf8'),'broken');
});
test('failed initial persistence cannot activate unsaved actions', t => {
 let calls=0;const file=path.join(isolated(t),'settings.json');
 const store=owner.createSettingsStore(file,{write(){throw Error('disk failure');},configure(){calls++;}});
 assert.throws(()=>store.load(),/disk failure/);assert.equal(calls,0);assert.ok(!fs.existsSync(file));
});
test('relocated packaged owner resolves bundled defaults beside assets, without publisher AppData', t => {
 const root=isolated(t),folder=path.join(root,'support','TikMnGLauncher'),assets=path.join(root,'support','TikMnGAssets');fs.mkdirSync(folder,{recursive:true});fs.mkdirSync(assets,{recursive:true});fs.copyFileSync(owner.DEFAULT_SETTINGS,path.join(assets,'default-actions-v1.json'));
 const file=path.resolve(__dirname,'../desktop.cjs'),module={exports:{}};
 const ctx=vm.createContext({module,exports:module.exports,__dirname:folder,__filename:path.join(folder,'desktop.cjs'),require:createRequire(file),process:{env:{},type:undefined,platform:'win32',versions:{}},Buffer,structuredClone,setInterval,clearInterval});
 vm.runInContext(fs.readFileSync(file,'utf8'),ctx,{filename:file});const got=module.exports.createSettingsStore(path.join(root,'new-user','settings.json')).load();
 assert.equal(got.rules.length,13);assert.deepEqual(JSON.parse(JSON.stringify(got)),bundled);
});
