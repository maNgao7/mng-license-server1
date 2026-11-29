const test=require('node:test'),assert=require('node:assert/strict'),{EventEmitter}=require('node:events');
const {createDesktopPortraits}=require('../lib/desktop-portraits.cjs');
function fixture(result){
  const windows=[],partition=new EventEmitter(),permission={};
  partition.setPermissionRequestHandler=fn=>permission.request=fn;partition.setPermissionCheckHandler=fn=>permission.check=fn;
  class Window extends EventEmitter{
    constructor(options){super();this.options=options;this.destroyed=false;this.webContents=new EventEmitter();this.webContents.setWindowOpenHandler=fn=>this.open=fn;this.webContents.isLoadingMainFrame=()=>false;this.webContents.executeJavaScript=async script=>{this.script=script;return typeof result==='function'?await result(this):result;};windows.push(this);}
    async loadURL(url){this.url=url;}
    isDestroyed(){return this.destroyed;}
    destroy(){this.destroyed=true;}
  }
  const session={fromPartition:name=>{assert.equal(name,'tikmng-profile-portraits');return partition;}};
  const loader=createDesktopPortraits({BrowserWindow:Window,session,timeout:600});return {loader,windows,permission,partition};
}
test('Selected profile rendering is sandboxed and preserves the exact original signed CDN URL',async()=>{
  const original='https://p16.tiktokcdn.com/avatar.jpg?x-signature=signed%2Bunchanged';
  const f=fixture({sources:[{url:original,width:1080,height:1080}]});
  const result=await f.loader.get('alice');assert.deepEqual(result,[{rank:4,urls:[original]}]);assert.equal(f.windows[0].url,'https://www.tiktok.com/@alice');
  const prefs=f.windows[0].options.webPreferences;assert.equal(prefs.sandbox,true);assert.equal(prefs.contextIsolation,true);assert.equal(prefs.nodeIntegration,false);assert.equal(f.windows[0].open().action,'deny');assert.equal(f.windows[0].destroyed,true);f.loader.close();
});
test('Challenges stop without interaction and non-CDN URLs never leave the renderer',async()=>{
  const blocked=fixture({blocked:true});assert.deepEqual(await blocked.loader.get('alice'),[]);assert.equal(blocked.windows[0].destroyed,true);blocked.loader.close();
  const untrusted=fixture({sources:[{url:'http://127.0.0.1/private',width:1080,height:1080}]});assert.deepEqual(await untrusted.loader.get('alice'),[]);untrusted.loader.close();
});
test('Invalid usernames never open a window; concurrent duplicate work uses one window',async()=>{
  let release;const pending=new Promise(resolve=>release=resolve),f=fixture(()=>pending);
  assert.deepEqual(await f.loader.get('../evil'),[]);assert.equal(f.windows.length,0);
  const a=f.loader.get('alice'),b=f.loader.get('alice');assert.equal(a,b);release({blocked:true});await a;assert.equal(f.windows.length,1);f.loader.close();
});
test('Photo windows deny permissions, downloads, popups and cross-site navigation',async()=>{
  const f=fixture({blocked:true});await f.loader.get('alice');let granted=true;f.permission.request(null,'camera',value=>granted=value);assert.equal(granted,false);assert.equal(f.permission.check(),false);
  let prevented=0;f.partition.emit('will-download',{preventDefault:()=>prevented++});f.windows[0].webContents.emit('will-navigate',{preventDefault:()=>prevented++},'https://evil.invalid');f.windows[0].webContents.emit('will-redirect',{preventDefault:()=>prevented++},'https://www.tiktok.com/@bob');assert.equal(prevented,3);f.loader.close();
});
