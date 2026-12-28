const fs=require('node:fs'),http=require('node:http'),path=require('node:path'),assert=require('node:assert/strict');
const {createGameLibrary}=require('../lib/game-library.cjs');
const {verifyPackageDirectory}=require('../lib/bolge-package.cjs');
const game=require('../lib/published-games.json').games.find(g=>g.id==='bolge-savasi');
const id=game.id,root=path.resolve(process.argv[2]);
const definitions={[id]:game.definition};
const server=http.createServer((req,res)=>{res.setHeader('Content-Length',game.bytes);if (req.method==='HEAD')return res.end();fs.createReadStream(path.resolve(process.argv[3])).pipe(res)});
server.listen(0,'127.0.0.1',async()=>{
try{
const lib=createGameLibrary({root,definitions,validate:(dir,g)=>require('../lib/install-paths.cjs').validate(dir,g,definitions),getPackage:()=>({...game,url:'http://127.0.0.1:'+server.address().port+'/Bolge-Savasi-Windows-x64.zip'}),
prepareIncoming:async({candidate,signal,pkg})=>{assert.equal((await verifyPackageDirectory(candidate,{signal})).version,pkg.version)}});
const result=await lib.install(id,{});
assert.equal(result.installedVersion,game.version);assert.equal(lib.state(id).installed,true);
const dir=lib.pathFor(id);
await verifyPackageDirectory(dir);
console.log('PASS',result.installedVersion,dir,lib.state(id).installed);
}finally{server.close()}
})
