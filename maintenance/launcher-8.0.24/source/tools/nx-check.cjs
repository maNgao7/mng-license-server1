const fs=require('node:fs'),{spawnSync}=require('node:child_process');
if(process.argv[2]==='environment'){console.log(JSON.stringify({node:process.version,platform:process.platform,arch:process.arch}));process.exit(0);}
if(process.argv[2]!=='portraits')throw Error('Choose portraits.');
for(const file of ['main.js','lib/teke-tek-portraits.cjs','lib/teke-tek-desktop-sources.cjs','lib/selected-portrait-cache.cjs','lib/widget-portraits.cjs','lib/profile-duel-launch.cjs']){
  const checked=spawnSync(process.execPath,['--check',file],{stdio:'inherit'});if(checked.status!==0)process.exit(checked.status||1);
}
const result=spawnSync(process.execPath,['--test','tests/teke-tek-portraits.test.cjs','tests/widget-portrait-delivery.test.cjs'],{stdio:'inherit'});
if(result.status!==0)process.exit(result.status||1);
fs.mkdirSync('.checks/results',{recursive:true});fs.writeFileSync('.checks/results/portraits.json',JSON.stringify({passed:true,at:new Date().toISOString()})+'\n');
