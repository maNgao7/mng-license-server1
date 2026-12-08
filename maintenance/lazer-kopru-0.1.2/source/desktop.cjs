 'use strict';
const {app,BrowserWindow,screen,dialog}=require('electron'),path=require('node:path'),fs=require('node:fs');
app.setName('TikMnG Lazer Köprü');
app.setPath('userData',process.env.LASER_USER_DATA||path.join(app.getPath('appData'),'TikMnG-Lazer-Kopru-Onizleme'));
let host,output,control,quitting=false;
function focus(win){if(win&&!win.isDestroyed()){if(win.isMinimized())win.restore();win.show();win.focus();}}
if(!app.requestSingleInstanceLock()){app.quit();}else{
 app.on('second-instance',()=>{focus(output);focus(control);});
 app.whenReady().then(async()=>{
  const {createLaserHost}=await import('./src/server.mjs');host=await createLaserHost({port:0,dataDir:path.join(app.getPath('userData'),'settings')});const base=await host.listen();
  const area=screen.getPrimaryDisplay().workArea,h=Math.min(960,area.height-90),w=Math.round(h*9/16),cw=Math.min(640,area.width-w-70),left=area.x+Math.max(12,Math.round((area.width-cw-w-40)/2));
  const webPreferences={nodeIntegration:false,contextIsolation:true,sandbox:true,backgroundThrottling:false};
  control=new BrowserWindow({x:left,y:area.y+30,width:Math.max(440,cw),height:Math.min(910,area.height-65),minWidth:440,minHeight:620,resizable:true,title:'Lazer Köprü · Kontrol',backgroundColor:'#101510',icon:path.join(__dirname,'assets/tikmng-logo.png'),show:false,autoHideMenuBar:true,webPreferences});
  output=new BrowserWindow({x:left+cw+25,y:area.y+30,width:w,height:h,useContentSize:true,minWidth:300,minHeight:530,resizable:true,title:'Lazer Köprü · Görüntü',backgroundColor:'#070b0c',icon:path.join(__dirname,'assets/tikmng-logo.png'),show:false,autoHideMenuBar:true,webPreferences});
  for(const win of [control,output]){
   win.webContents.setWindowOpenHandler(({url})=>{try{const target=new URL(url);if(target.origin===base&&target.pathname==='/show'){if(target.searchParams.has('fullscreen'))output.setFullScreen(!output.isFullScreen());focus(output);}}catch{}return {action:'deny'};});
   win.webContents.on('will-navigate',(event,url)=>{if(new URL(url).origin!==base)event.preventDefault();});
   win.webContents.on('before-input-event',(event,input)=>{if(input.type==='keyDown'&&input.key==='F11'){event.preventDefault();output.setFullScreen(!output.isFullScreen());focus(output);}if(win===output&&input.type==='keyDown'&&input.key.toLowerCase()==='b'){event.preventDefault();focus(control);}});
   win.webContents.on('did-fail-load',(_event,_code,message)=>console.error('Lazer Köprü: '+message));
  }
  control.on('close',event=>{if(!quitting){event.preventDefault();control.hide();}});
  output.on('closed',()=>{quitting=true;control?.destroy();});
  await Promise.all([output.loadURL(base+'/show'),control.loadURL(base)]);
  const readyScript="new Promise((resolve,reject)=>{const deadline=Date.now()+90000;const check=()=>{const failure=document.getElementById('failure');if(failure&&!failure.hidden)return reject(Error(failure.textContent));if(document.documentElement.dataset.ready==='true')return resolve(true);if(Date.now()>deadline)return reject(Error('Lazer sahnesi zamanında hazırlanamadı.'));setTimeout(check,50);};check();})";
  await Promise.all([output.webContents.executeJavaScript(readyScript),control.webContents.executeJavaScript(readyScript)]);
  output.show();control.show();
  globalThis.laserDesktop={host,output,control};
  // Installation may be read-only. Diagnostics belong to this user's data, too.
  try{const diagnostics=path.join(app.getPath('userData'),'diagnostics');fs.mkdirSync(diagnostics,{recursive:true});fs.writeFileSync(path.join(diagnostics,'desktop-runtime.json'),JSON.stringify({base,pid:process.pid,titles:[output.getTitle(),control.getTitle()]}));}catch(error){console.error('Lazer Köprü tanılama kaydı: '+error.message);}
  console.log('TIKMNG_WIDGET_PORT lazer-kopru '+new URL(base).port);
  console.log('TIKMNG_GAME_READY lazer-kopru');
 }).catch(error=>{console.error(error);dialog.showErrorBox('Lazer Köprü açılamadı',String(error.message||error));app.quit();});
 app.on('window-all-closed',async()=>{await host?.close();app.quit();});
 app.on('before-quit',()=>{quitting=true;});
}
