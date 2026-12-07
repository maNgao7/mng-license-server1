'use strict';
const {app,BrowserWindow,session}=require('electron'),path=require('node:path');
const root=path.resolve(__dirname,'..'),workspace=path.resolve(root,'../..');
const runtime=require(path.join(workspace,'outputs/profil-yarismasi-onizleme/lib/runtime.cjs'));
app.setPath('userData',process.env.TIKMNG_QA_NATIVE_DATA);
app.whenReady().then(async()=>{
 const entry=require('../host.cjs'),create=entry.createHost;
 entry.createHost=async options=>(globalThis.qaContestHost=await create(options));
 const {GameLaunchSession}=require(path.join(workspace,'work/launcher-connection-20261126/launcher/lib/game-launch-session.cjs'));
 const owned=globalThis.qaContestSession=new GameLaunchSession({game:'profile-contest',title:'Profil Yarışması'});
 await require(path.join(workspace,'work/launcher-connection-20261126/launcher/lib/profile-contest-launch.cjs')).launchProfileContest({directory:root,dataDirectory:path.join(app.getPath('userData'),'contest'),session:owned,BrowserWindow,portraitSession:session,createConnection:runtime.createConnection,createOverlay:runtime.createOverlay,username:process.env.TIKMNG_QA_LIVE_ACCOUNT});
}).catch(error=>{console.error(error.message);app.exit(1);});
app.on('window-all-closed',()=>app.quit());
