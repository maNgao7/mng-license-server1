'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const launcher='D:/TikMnG-Snake-Video-Launcher-7.0.34/launcher';
const {createGameLibrary}=require(path.join(launcher,'lib/game-library.cjs'));
const {validatePackageDirectory}=require(path.join(launcher,'lib/fetih-package.cjs'));
const root=path.resolve(__dirname,'..');
const proof=fs.mkdtempSync(path.join(root,'installer-proof-'));
const old='D:/TikMnG/Fetih-0.1.5-Stable/paket-0.1.5/Fetih-Windows-x64.zip';
const current=path.join(root,'paket-0.1.6/Fetih-Windows-x64.zip');
const hash=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const server=http.createServer((req,res)=>{const file=req.url==='/old.zip'?old:current;res.writeHead(200,{'Content-Length':fs.statSync(file).size});fs.createReadStream(file).pipe(res);});
(async()=>{
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 try{
  let version='0.1.5';
  const catalog=()=>{const file=version==='0.1.5'?old:current;return {version,url:`http://127.0.0.1:${server.address().port}/${version==='0.1.5'?'old':'new'}.zip`,sha256:hash(file),bytes:fs.statSync(file).size};};
  const library=createGameLibrary({root:path.join(proof,'games'),definitions:{fetih:{id:'fetih',klasor:'fetih'}},validate:validatePackageDirectory,getPackage:catalog});
  assert.equal((await library.install('fetih')).installedVersion,'0.1.5');
  const source=library.pathFor('fetih');
  fs.writeFileSync(path.join(source,'settings.json'),'{"ownerSetting":"preserved"}');
  fs.mkdirSync(path.join(source,'saves'),{recursive:true});fs.writeFileSync(path.join(source,'saves/round.json'),'saved-round');
  const other=path.join(proof,'games/.game-library/other/active.json');fs.mkdirSync(path.dirname(other),{recursive:true});fs.writeFileSync(other,'other game pointer must remain unchanged');
  const original=hash(other);version='0.1.6';
  const installed=await library.install('fetih');
  assert.equal(installed.installedVersion,'0.1.6');assert.ok(validatePackageDirectory(library.pathFor('fetih')));
  assert.equal(fs.readFileSync(path.join(library.pathFor('fetih'),'settings.json'),'utf8'),'{"ownerSetting":"preserved"}');
  assert.equal(fs.readFileSync(path.join(library.pathFor('fetih'),'saves/round.json'),'utf8'),'saved-round');
  assert.equal(hash(other),original);
  const pointer=fs.readFileSync(path.join(proof,'games/.game-library/fetih/active.json'),'utf8');
  assert.equal((await library.install('fetih')).installedVersion,'0.1.6');
  assert.equal(fs.readFileSync(path.join(proof,'games/.game-library/fetih/active.json'),'utf8'),pointer);
  const fresh=createGameLibrary({root:path.join(proof,'fresh'),definitions:{fetih:{id:'fetih',klasor:'fetih'}},validate:validatePackageDirectory,getPackage:catalog});
  assert.equal((await fresh.install('fetih')).installedVersion,'0.1.6');
  console.log('FETIH_INSTALL_OK: upgrade 0.1.5 -> 0.1.6, fresh install, settings/saves/other pointer retained, repeated install no-op');
 }finally{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;server.closeAllConnections();server.close();});
