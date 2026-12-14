'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{spawnSync}=require('node:child_process');
const root=path.dirname(__dirname),type=process.argv[2];
const cases={headquarters:['qa/rules/check-headquarters-levels.gd','FETIH_HEADQUARTERS_LEVELS_OK'],palette:['qa/check-soldier-palette.gd','FETIH_SOLDIER_PALETTE_OK'],participation:['qa/check-free-participation.gd','FETIH_FREE_PARTICIPATION_OK']};
fs.mkdirSync(root+'/check-results',{recursive:true});
const evidence=root+'/check-results/'+type+'.log';
let result;
if(type==='syntax')result=spawnSync('D:/TikMnG-GitHub-Araclari/gdtoolkit-runtime-4.5.0/Scripts/python.exe',[path.resolve(root,'../../tools/quick-code-check.py'),'--project',root+'/project','mod/LiveWar.gd','mod/WarRules.gd','mod/FirstRunGuide.gd','qa/check-free-participation.gd'],{encoding:'utf8',windowsHide:true});
else if(type==='bridge'||type==='private-gifts')result=spawnSync(process.execPath,['--test',root+'/project/qa/'+(type==='bridge'?'no-gift-bridge.test.cjs':'private-gift-receiver.test.cjs')],{encoding:'utf8',windowsHide:true,timeout:20000});
else {
 if(!cases[type])throw Error('Unknown focused check');
 const profile=root+'/check-results/profiles/'+type+'-'+crypto.randomUUID();fs.mkdirSync(profile,{recursive:true});
 for(const folder of ['roaming','local'])fs.mkdirSync(path.join(profile,folder),{recursive:true});
 result=spawnSync('D:/TikMnG-GitHub-Araclari/runtime/godot-4.7.2/Godot_v4.7.2-stable_win64_console.exe',['--headless','--log-file',profile+'/engine.log','--path',root+'/project','--script','res://'+cases[type][0],'--','--self-test'],{encoding:'utf8',windowsHide:true,env:{...process.env,APPDATA:path.join(profile,'roaming'),LOCALAPPDATA:path.join(profile,'local'),TIKMNG_ANIMAL_PROFILE:profile},timeout:20000});
}
const output=(result.stdout||'')+(result.stderr||'');fs.writeFileSync(evidence,output);
const ok=result.status===0&&!/^(SCRIPT ERROR|SHADER ERROR|ERROR:)/m.test(output)&&(['bridge','private-gifts','syntax'].includes(type)||output.includes(cases[type][1]));
if(!ok)process.stderr.write(output);else console.log('Passed focused '+type+' check. Evidence: '+evidence);
process.exitCode=ok?0:1;
