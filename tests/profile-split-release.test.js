import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
import {upgradedBootstrapState} from '../content-bootstrap.js';
const root=new URL('../',import.meta.url),read=p=>JSON.parse(fs.readFileSync(new URL(p,root),'utf8'));
test('split widget release updates only the two game packages and the required Launcher compatibility',()=>{
 const before=read('content-bootstrap-pre-profile-split-20261206.json'),after=read('content-bootstrap-pre-carrot-0.1.5.json');
 assert.equal(after.launcher.version,'8.0.5');assert.equal(read('maintenance/launcher-8.0.5/source/package.json').version,'8.0.5');
 assert.deepEqual(read('web/content-catalog-7.0.0.json'),read('content-defaults.json'));
 assert.equal(after.media.length,before.media.length);assert.deepEqual(after.media,before.media);
 for(const game of before.games)if(!['profile-contest','vs','puanlama'].includes(game.id))assert.deepEqual(after.games.find(g=>g.id===game.id),game,game.id+' preserved');
 for(const [id,version,folder]of [['profile-contest','0.4.2','profile-contest-0.4.2'],['vs','7.0.5','tiktok-vs-7.0.5'],['puanlama','7.0.5','tiktok-vs-7.0.5']]){
  const game=after.games.find(g=>g.id===id),manifest=read('maintenance/'+folder+'/package-contents.json');
  assert.equal(game.version,version);assert.equal(game.sha256,manifest.sha256);assert.equal(game.bytes,manifest.bytes);
  for(const file of manifest.files){
   assert.doesNotMatch(file.path,/(^|\/)(preview-data|qa|rooms|portraits|\.git)(\/|$)/);
   if(file.path.startsWith('node_modules/'))continue;
   // The later fa6f0985 preview edited three VS source files without republishing
   // the 7.0.5 archive. Verify its immutable cde87a3 published bytes separately;
   // keep those later preview changes intact rather than masking their hashes.
   const released=new URL('maintenance/orbit-7.1.0/verification/profile-vs-7.0.5-published/'+file.path,root);
   const bytes=fs.readFileSync(folder==='tiktok-vs-7.0.5'&&fs.existsSync(released)?released:new URL('maintenance/'+folder+'/source/'+file.path,root));
   assert.equal(bytes.length,file.bytes,file.path);assert.equal(crypto.createHash('sha256').update(bytes).digest('hex'),file.sha256,file.path);
  }
 }
 const proof=read('maintenance/launcher-8.0.5/release-verification.json');assert.equal(proof.asarVerified,true);assert.equal(proof.tekeTekChanged,0);assert.equal(proof.oldNativeDocumentsChanged,0);
 const installer=proof.artifacts.find(a=>a.file==='TikMnG-Setup-8.0.5.exe');assert.equal(after.launcher.sha256,installer.sha256);assert.equal(after.launcher.bytes,installer.bytes);
});
test('split release migrates the unmodified last published catalogue and preserves administrator edits',()=>{
 const before=read('content-bootstrap-pre-profile-split-20261206.json'),after=read('content-defaults.json'),state={draft:structuredClone(before),published:structuredClone(before)};
 assert.deepEqual(upgradedBootstrapState(state,before,after,{allowReleasedBaseline:true}),{draft:after,published:after});
 state.published.games[0].description='Yönetici tarafından düzenlendi';
 assert.equal(upgradedBootstrapState(state,before,after,{allowReleasedBaseline:true}),null);
});
