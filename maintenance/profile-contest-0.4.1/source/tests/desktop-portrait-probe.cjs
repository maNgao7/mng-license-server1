const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {_electron}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const {createHost}=require('../serve.cjs'),runtime=require('../lib/runtime.cjs');
const root=path.resolve(__dirname,'..');let app,host;
async function main(){
  const saved=JSON.parse(fs.readFileSync('D:/TikMnG-Profil-Yarismasi-Test/userdata/rooms/a9298f7d-179c-4481-af3c-72c9e58bd690.json','utf8'));
  const users=saved.state.slots.filter(name=>/^[a-z0-9_.]{1,64}$/.test(name)).slice(0,4);
  const data=fs.mkdtempSync(path.join(root,'qa/desktop-fetch-'));
  host=await createHost({port:0,record:false,dataDir:path.join(data,'server'),offline:true});const base=await host.listen();
  const env={...process.env,TIKMNG_DESKTOP_SERVER:base,TIKMNG_DESKTOP_TEST_DATA:path.join(data,'desktop'),TIKMNG_DESKTOP_QA:'1'};delete env.ELECTRON_RUN_AS_NODE;
  app=await _electron.launch({executablePath:path.join(runtime.launcher,'node_modules/electron/dist/electron.exe'),args:[path.join(root,'desktop.cjs')],cwd:root,env});
  await app.firstWindow();
  const {extractSources}=await import('../lib/profile-sources.mjs');
  for(const user of users){
    const result=await app.evaluate(async({net},username)=>{
      const response=await net.fetch('https://www.tiktok.com/@'+encodeURIComponent(username),{redirect:'error',credentials:'omit',signal:AbortSignal.timeout(6500),headers:{Accept:'text/html'}});
      if(response.status!==200||!response.headers.get('content-type')?.includes('text/html'))return {status:response.status,html:''};
      let length=0;const chunks=[];for await(const chunk of response.body){length+=chunk.length;if(length>1500000)throw new Error('Profile response too large');chunks.push(Buffer.from(chunk));}
      return {status:response.status,html:Buffer.concat(chunks).toString('utf8')};
    },user).catch(error=>({status:0,error:error.message,html:''}));
    const sources=extractSources(result.html,user);console.log(JSON.stringify({status:result.status,bytes:result.html.length,candidates:sources.map(s=>({rank:s.rank,count:s.urls.length})),error:result.error}));
  }
}
main().catch(e=>{console.error(e.stack);process.exitCode=1;}).finally(async()=>{await app?.close();await host?.close();});
