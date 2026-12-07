'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {start}=require('../lib/carrot-owner-entry.cjs');
test('packaged owner dispatch verifies staged bridge bytes and never creates the normal launcher',async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),'carrot-owner-'));t.after(async()=>{assert.equal(path.dirname(root),path.resolve(os.tmpdir()));await fs.rm(root,{recursive:true,force:true})});
 const game=path.join(root,'game'),entry=path.join(game,'TikMnGLauncher/desktop.cjs');await fs.mkdir(path.dirname(entry),{recursive:true});await fs.writeFile(entry,'module.exports={};');
 const manifest={type:'tikmng-carrot-support',files:[{path:'support/TikMnGLauncher/desktop.cjs',sha256:crypto.createHash('sha256').update('module.exports={};').digest('hex')}]};
 const env={CARROT_GAME_ROOT:game,BALLOON_NODE_MODULES:'untrusted'};let loads=0,verifications=0;
 const options={env,verify:async dir=>{assert.equal(dir,root);verifications++;return manifest},load:file=>{assert.equal(file,entry);loads++}};
 await start({},options);assert.equal(loads,1);assert.equal(verifications,1);assert.notEqual(env.BALLOON_NODE_MODULES,'untrusted');
 await fs.writeFile(entry,'changed');await assert.rejects(start({},options),/değişmiş/);assert.equal(loads,1);
 await assert.rejects(start({},{...options,env:{CARROT_GAME_ROOT:path.join(root,'other')}}),/klasörü/);
 await assert.rejects(start({},{...options,verify:async()=>{throw Error('bad package')}}),/bad package/);
 const source=await fs.readFile(path.join(__dirname,'../main.js'),'utf8');
 assert.ok(source.indexOf("process.argv.includes('--tikmng-carrot-owner')")<source.indexOf('preparePreviewProfile'));
 assert.ok(source.includes('launchEntry: app.isPackaged ? null : __filename'));
});
