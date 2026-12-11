'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const root=path.dirname(__dirname),type=process.argv[2];
const cases={headquarters:['qa/rules/check-headquarters-levels.gd','FETIH_HEADQUARTERS_LEVELS_OK'],palette:['qa/check-soldier-palette.gd','FETIH_SOLDIER_PALETTE_OK'],participation:['qa/check-free-participation.gd','FETIH_FREE_PARTICIPATION_OK']};
fs.mkdirSync(root+'/check-results',{recursive:true});
const evidence=root+'/check-results/'+type+'.log';
let result;
if(type==='bridge')result=spawnSync(process.execPath,['--test',root+'/project/qa/no-gift-bridge.test.cjs'],{encoding:'utf8',windowsHide:true});
else {
 if(!cases[type])throw Error('Unknown focused check');
 const profile=root+'/check-results/profiles/'+type+'-'+crypto.randomUUID();fs.mkdirSync(profile,{recursive:true});
 result=spawnSync('D:/TikMnG-GitHub-Araclari/runtime/godot-4.7.2/Godot_v4.7.2-stable_win64_console.exe',['--headless','--path',root+'/project','--script','res://'+cases[type][0],'--','--self-test'],{encoding:'utf8',windowsHide:true,env:{...process.env,TIKMNG_ANIMAL_PROFILE:profile},timeout:20000});
}
const output=(result.stdout||'')+(result.stderr||'');fs.writeFileSync(evidence,output);
const ok=result.status===0&&!/^(SCRIPT ERROR|SHADER ERROR|ERROR:)/m.test(output)&&(type==='bridge'||output.includes(cases[type][1]));
if(!ok)process.stderr.write(output);else console.log('Passed focused '+type+' check. Evidence: '+evidence);
process.exitCode=ok?0:1;
