const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {createHost}=require('../serve.cjs');
const root=path.resolve(__dirname,'..');let host;
async function main(){
  const username=String(process.argv[2]||'').replace(/^@/,'').toLowerCase();if(!/^[a-z0-9_.]{1,64}$/.test(username))throw new Error('A valid public test username is required');
  host=await createHost({port:0,record:false,dataDir:fs.mkdtempSync(path.join(root,'qa/live-probe-'))});await host.listen();
  const room=host.getRoom(crypto.randomUUID()),status=await room.live.start(username);
  if(status.status==='connected'){
    const until=Date.now()+18000;while(Date.now()<until){await new Promise(resolve=>setTimeout(resolve,500));if(room.profiles.size>=3&&[...room.profiles.values()].some(p=>p.image))break;}
  }
  const result={username,status:room.liveStatus.status,reason:room.liveStatus.reason,roomVerified:!!room.liveStatus.roomId,observedProfiles:room.profiles.size,cachedPortraits:[...room.profiles.values()].filter(p=>p.image).length,actualEvents:room.statistics,syntheticEvents:false};
  fs.writeFileSync(path.join(root,'qa/live-probe-'+username+'.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}
main().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(async()=>{await host?.close();});
