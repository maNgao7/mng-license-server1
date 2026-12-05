'use strict';
const {app,BrowserWindow,session}=require('electron');
app.setPath('userData',process.env.TIKMNG_DESKTOP_TEST_DATA);
let window;
app.whenReady().then(async()=>{
  globalThis.qaPhotoLoader=require('../lib/desktop-portraits.cjs').createDesktopPortraits({BrowserWindow,session});
  window=new BrowserWindow({show:false,webPreferences:{sandbox:true,contextIsolation:true,nodeIntegration:false}});
  await window.loadURL(process.env.TIKMNG_DESKTOP_SERVER);
});
app.on('before-quit',()=>globalThis.qaPhotoLoader?.close());
app.on('window-all-closed',()=>app.quit());
