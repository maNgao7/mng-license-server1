'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const rootFiles=['server.js','gift-monitor.cjs','launcher-live-client.cjs','launcher-live.mjs','launcher-widget-links.cjs','package.json','package-lock.json'];
const directories=['public','runtime','catalog','gift-assets','node_modules'];
function productionServer(text,version){
 const start=text.indexOf("\nif(process.env.ORBIT_QA==='1'");
 const end=text.indexOf('\nfunction broadcast(message)',start);
 if(start<0||end<start)throw Error('Expected bounded QA block not found');
 const block=text.slice(start,end);
 if(!block.includes("app.post('/api/qa/event'")||block.includes('function broadcast'))throw Error('Unexpected QA block');
 text=text.slice(0,start)+'\n'+text.slice(end);
 const health='app: "mng-orbit-manual-preview",';
 if(!text.includes(health))throw Error('Expected preview health marker not found');
 return text.replace(health,'app: "mng-orbit", version: '+JSON.stringify(version)+',');
}
function productionClient(text){
 const line='if(new URLSearchParams(location.search).get("qa")==="1")orbitControls.qaState=readState;';
 if(!text.includes(line))throw Error('Expected QA client marker not found');
 return text.replace(line,'');
}
function digest(file){return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');}
function inventory(dir,prefix=''){
 const files=[];
 for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
  const full=path.join(dir,entry.name),relative=prefix+entry.name;
  if(entry.isSymbolicLink())throw Error('Release contains a link: '+relative);
  if(entry.isDirectory())files.push(...inventory(full,relative+'/'));
  else files.push({path:relative,bytes:fs.statSync(full).size,sha256:digest(full)});
 }
 return files;
}
function build({source,target,version='7.1.0'}){
 source=path.resolve(source);target=path.resolve(target);
 if(!/^\d+\.\d+\.\d+$/.test(version))throw Error('Stable package version required');
 if(target===source||target.startsWith(source+path.sep))throw Error('Release target must be outside source');
 if(fs.existsSync(target))throw Error('Release target already exists; never overwrite a running/user package');
 fs.mkdirSync(target,{recursive:true});
 for(const file of rootFiles)fs.copyFileSync(path.join(source,file),path.join(target,file));
 for(const dir of directories)fs.cpSync(path.join(source,dir),path.join(target,dir),{recursive:true,dereference:true,errorOnExist:true});
 fs.writeFileSync(path.join(target,'server.js'),productionServer(fs.readFileSync(path.join(target,'server.js'),'utf8'),version));
 fs.writeFileSync(path.join(target,'public/app.js'),productionClient(fs.readFileSync(path.join(target,'public/app.js'),'utf8')));
 for(const file of ['package.json','package-lock.json']){
  const data=JSON.parse(fs.readFileSync(path.join(target,file)));data.version=version;
  if(data.packages?.[''])data.packages[''].version=version;
  fs.writeFileSync(path.join(target,file),JSON.stringify(data,null,2)+'\n');
 }
 const files=inventory(target);
 const videoCount=files.filter(x=>/^public\/(background-library\/|assets\/backgrounds\/).+\.mp4$/i.test(x.path)).length;
 const posterCount=files.filter(x=>/^public\/background-previews\/.+\.jpg$/i.test(x.path)).length;
 if(videoCount!==71||posterCount!==71)throw Error('Complete 71-background library required');
 const forbidden=files.filter(x=>/(^|\/)(\.env(?:\..*)?|\.avatar-cache|gift-display-v1\.json|Start-Orbit-Preview\.ps1|\.git)(\/|$)/i.test(x.path));
 if(forbidden.length)throw Error('Private/preview files in release: '+forbidden.map(x=>x.path).join(','));
 return {version,files,totalBytes:files.reduce((n,x)=>n+x.bytes,0),videoCount,posterCount,qaRoutesRemoved:true,linksMaterialized:true};
}
module.exports={productionServer,productionClient,inventory,build,rootFiles,directories};
if(require.main===module){
 const [source,target,manifest]=process.argv.slice(2);if(!source||!target||!manifest)throw Error('source target manifest required');
 const result=build({source,target});fs.writeFileSync(manifest,JSON.stringify(result,null,2)+'\n');
 console.log(JSON.stringify({version:result.version,files:result.files.length,totalBytes:result.totalBytes,videoCount:result.videoCount,posterCount:result.posterCount}));
}
