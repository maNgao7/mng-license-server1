'use strict';
// Real release ZIP + actual read-only Steam inputs; no game process or LIVE.
const fs=require('node:fs'),fsp=fs.promises,path=require('node:path'),http=require('node:http'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const workspace=path.resolve(__dirname,'../../..'),app=path.join(workspace,'outputs/launcher-update-8.0.1/launcher');
const carrot=require(path.join(app,'lib/carrot-package.cjs')),{createGameLibrary}=require(path.join(app,'lib/game-library.cjs'));
const root=path.join(workspace,'outputs/carrot-install-acceptance-20261204-v2'),archive=path.join(workspace,'outputs/carrot-release-0.1.0-postfix/TikMnG-Havuc-Gezegeni-Mod-0.1.0.zip');
const sha=async file=>crypto.createHash('sha256').update(await fsp.readFile(file)).digest('hex');
(async()=>{
 assert.ok(!fs.existsSync(root),'Use a new isolated install acceptance directory.');await fsp.mkdir(root,{recursive:true});
 const bytes=(await fsp.stat(archive)).size,hash=await sha(archive);assert.equal(hash,'1ac4eb289e482275d6b9cafee58ce7e21b41391e68ce26317202ab4bfedea4fd');
 const server=http.createServer((req,res)=>{if(req.url!=='/carrot.zip'){res.writeHead(404).end();return}res.writeHead(200,{'Content-Length':bytes});fs.createReadStream(archive).pipe(res)});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 try{
  const library=createGameLibrary({root:path.join(root,'library'),definitions:{'carrot-planet':{klasor:'carrot-planet'}},getPackage:()=>({version:'0.1.0',url:'http://127.0.0.1:'+server.address().port+'/carrot.zip',bytes,sha256:hash}),preservePaths:()=>carrot.PRESERVED_PATHS,validate:carrot.validatePackageDirectory});
  const installed=await library.install('carrot-planet'),manifest=await carrot.verifyPackageDirectory(installed.path),steam=carrot.findSteamDemo();assert.ok(steam);assert.equal(steam.buildId,'27127388');
  const before=await Promise.all(manifest.baseFiles.map(r=>sha(path.join(steam.directory,r.path))));
  const first=await carrot.prepareLaunch({directory:installed.path,steam});assert.equal(first.hashedBaseFiles,45);
  const sentinel=path.join(first.game,'control/inbox/retained-local-test.json');await fsp.mkdir(path.dirname(sentinel),{recursive:true});await fsp.writeFile(sentinel,'{"localSentinel":true}');
  const cached=await carrot.prepareLaunch({directory:installed.path,steam});assert.equal(cached.copiedBytes,0);assert.equal(cached.hashedBaseFiles,0);
  const mod=path.join(first.game,'TikMnG.Carrot.dll'),correct=await fsp.readFile(mod);await fsp.writeFile(mod,Buffer.alloc(correct.length,88));
  await carrot.prepareLaunch({directory:installed.path,steam});assert.deepEqual(await fsp.readFile(mod),correct);assert.equal(await fsp.readFile(sentinel,'utf8'),'{"localSentinel":true}');
  await fsp.unlink(sentinel);assert.deepEqual(await Promise.all(manifest.baseFiles.map(r=>sha(path.join(steam.directory,r.path)))),before);
  const result={at:new Date().toISOString(),scope:'actual final release ZIP through game library download/extraction and local Steam-copy preparation; no game launch or LIVE',passed:true,bytes,sha256:hash,steamBuild:steam.buildId,baseFiles:before.length,preparedGame:first.game,installedPackage:installed.path,cachedReused:true,corruptOwnedModRepaired:true,pendingControlPreserved:true,steamOriginalUnchanged:true};
  await fsp.writeFile(path.join(root,'install-results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
 }finally{server.closeAllConnections();await new Promise(r=>server.close(r))}
})().catch(e=>{console.error(e);process.exitCode=1});
