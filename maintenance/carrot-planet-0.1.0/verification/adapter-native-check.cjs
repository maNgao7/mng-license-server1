const {app}=require('electron');
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=__dirname,workspace=path.resolve(root,'../..'),asar=path.join(workspace,'outputs/launcher-update-8.0.1/release/win-unpacked/resources/app.asar');
app.setPath('userData',path.join(root,'adapter-profile'));app.on('window-all-closed',()=>{});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
app.whenReady().then(async()=>{
 const install=JSON.parse(fs.readFileSync(path.join(root,'install-results.json'))),game=install.preparedGame,control=path.join(game,'control');
 const {launchCarrot}=require(path.join(asar,'lib/carrot-package.cjs')),{GameLaunchSession}=require(path.join(asar,'lib/game-launch-session.cjs'));
 const session=new GameLaunchSession({game:'carrot-planet',title:'Havuç Gezegeni',terminate:async child=>{if(child.exitCode==null)throw Error('Test does not force-close a native game.');}});
 session.ensureLive=async()=>{throw Error('This packaged adapter test must stay offline.');};
 const read=()=>{try{return JSON.parse(fs.readFileSync(path.join(control,'state.json')))}catch{return null}};
 function send(Action,Amount=1){const Id='packaged-adapter-'+crypto.randomUUID(),f=path.join(control,'inbox',Id+'.json');fs.writeFileSync(f+'.tmp',JSON.stringify({Id,Action,Amount}));fs.renameSync(f+'.tmp',f)}
 async function until(fn,ms=60000){const end=Date.now()+ms;while(Date.now()<end){const s=read();if(fn(s))return s;await sleep(150)}throw Error('Packaged native acceptance timeout')}
 try{
  await launchCarrot({directory:install.installedPackage,session,username:'',appData:path.join(root,'isolated-appdata'),electronPath:path.join(workspace,'outputs/launcher-update-8.0.1/release/win-unpacked/TikMnG.exe'),getStatus:()=>({status:'disconnected',username:''}),observe:()=>()=>{},getGifts:()=>[],resolveDependency:name=>require.resolve(name,{paths:[asar]})});
  assert.ok(session.ready);assert.ok(read()?.ready);send('new');const state=await until(s=>s?.worldReady&&s?.inWorld);assert.equal(state.grown,1000000);assert.ok(!state.checkpointBlocked&&!state.worldError&&!state.demoEndVisible);
  send('open_panel');await until(s=>s?.panelOpen);send('quit');
  await until(()=>[...session.children].every(c=>c.exitCode!=null),30000);
  const result={at:new Date().toISOString(),passed:true,scope:'actual built app.asar launchCarrot adapter, real installed mod/Steam copy, fresh isolated save; offline only',ready:true,grown:state.grown,menuOpened:true,normalExit:true,steamBuild:'27127388'};
  fs.writeFileSync(path.join(root,'packaged-native-results.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));await session.close();app.quit();
 }catch(error){fs.writeFileSync(path.join(root,'packaged-native-error.json'),JSON.stringify({at:new Date().toISOString(),message:error.message}));console.error(error);app.exit(1)}
}).catch(error=>{console.error(error);app.exit(1)});
