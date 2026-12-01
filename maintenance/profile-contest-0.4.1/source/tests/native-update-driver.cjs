'use strict';
const {app,BrowserWindow,session}=require('electron'),path=require('node:path'),fs=require('node:fs');
const root=path.resolve(__dirname,'..'),workspace=path.resolve(root,'../../../../..');
app.setPath('userData',process.env.TIKMNG_QA_NATIVE_DATA);
process.env.TIKMNG_DISABLE_NETWORK='1';
app.whenReady().then(async()=>{
  const entry=require('../host.cjs'),create=entry.createHost;
  entry.createHost=async options=>(globalThis.qaContestHost=await create(options));
  const {GameLaunchSession}=require(path.join(workspace,'work/launcher-connection-20261126/launcher/lib/game-launch-session.cjs'));
  const owned=globalThis.qaContestSession=new GameLaunchSession({game:'profile-contest',title:'Profil Yarışması'});
  await require(path.join(workspace,'work/launcher-connection-20261126/launcher/lib/profile-contest-launch.cjs')).launchProfileContest({directory:root,dataDirectory:path.join(app.getPath('userData'),'contest'),session:owned,BrowserWindow,portraitSession:session,createConnection:async()=>{throw Error('Isolated native QA does not connect to TikTok');},createOverlay:()=>({start(){},close(){}})});
  const id=JSON.parse(fs.readFileSync(path.join(app.getPath('userData'),'contest/launcher-room.json'),'utf8')).id;
  const room=globalThis.qaContestHost.getRoom(id),image=room.portraits.import(fs.readFileSync(path.join(root,'dist/assets/photos/4.jpg')));
  for(let n=1;n<=4;n++)room.profiles.set('native_person'+n,{id:'native_person'+n,name:'Yarışmacı '+n,image,source:'live',chatCount:1});
  room.changed();
  globalThis.qaContestRoom=room;
}).catch(error=>{console.error(error);app.exit(1);});
app.on('window-all-closed',()=>app.quit());
