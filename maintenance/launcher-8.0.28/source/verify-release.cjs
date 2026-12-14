'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict'),{createRequire}=require('node:module');
const app=__dirname,dist=path.resolve(app,'../launcher-ant-fix-8.0.28-dist'),proof=path.resolve(app,'../launcher-ant-fix-8.0.28-proof');
const req=createRequire(path.join(app,'package.json')),asar=req('@electron/asar'),yaml=req('js-yaml');
const archive=path.join(dist,'win-unpacked/resources/app.asar'),read=name=>asar.extractFile(archive,name);
async function digest(file){const a=crypto.createHash('sha256'),b=crypto.createHash('sha512');let bytes=0;for await(const part of fs.createReadStream(file)){a.update(part);b.update(part);bytes+=part.length;}return {bytes,sha256:a.digest('hex'),sha512:b.digest('base64')};}
async function main(){
 assert.equal(JSON.parse(read('package.json')).version,'8.0.28');
 for(const file of ['main.js','lib/archive.cjs','lib/download.cjs','lib/game-file-system.cjs','lib/ant-package.cjs','lib/ant-payload.cjs','lib/game-library.cjs','lib/platform.cjs','lib/game-resources.json','lib/published-games.json','lib/catalog-defaults.json','renderer/workspace.js'])assert.ok(read(file).equals(fs.readFileSync(path.join(app,file))),'Packaged source differs '+file);
 const catalog=JSON.parse(read('lib/catalog-defaults.json')),game=catalog.games.find(g=>g.id==='ant-garden');assert.ok(game.bytes>0&&/^[a-f0-9]{64}$/.test(game.sha256));
 const names=['TikMnG-Setup-8.0.28.exe','TikMnG-8.0.28-Portable.exe','TikMnG-Setup-8.0.28.exe.blockmap','latest.yml'];
 const artifacts={};for(const name of names)artifacts[name]=await digest(path.join(dist,name));
 const latest=yaml.load(fs.readFileSync(path.join(dist,'latest.yml'),'utf8'));assert.equal(latest.version,'8.0.28');assert.equal(latest.sha512,artifacts[latest.path].sha512);
 for(const item of latest.files){assert.equal(item.size,artifacts[item.url].bytes);assert.equal(item.sha512,artifacts[item.url].sha512);}
 const png=fs.readFileSync(path.join(dist,'win-unpacked/resources/app.asar.unpacked/renderer/assets/gift-guides/ant-garden.png'));assert.equal(crypto.createHash('sha256').update(png).digest('hex'),'d86abfd085a955e02e22dc2acdf6c41b50dc053c9728692cc339a5797700859a');
 const report={passed:true,version:'8.0.28',artifacts,game};fs.mkdirSync(proof,{recursive:true});fs.writeFileSync(path.join(proof,'artifact-proof.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({passed:true,artifacts,gameVersion:game.version}));
}
main().catch(error=>{console.error(error);process.exitCode=1;});
