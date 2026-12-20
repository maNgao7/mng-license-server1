const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {createRequire}=require('node:module'),{EventEmitter}=require('node:events');
const source='D:/TikMnG-Launcher-8.0.30-work';
const bridge=require(path.join(source,'lib/overlay-bridge.cjs'));
const cache='D:/TikMnG-Build-Tools/npm-cache/_npx';
const cli=fs.readdirSync(cache).map(p=>path.join(cache,p,'node_modules/electron-builder/cli.js')).find(fs.existsSync);
const asar=createRequire(cli)('@electron/asar');
function factory(main){
 const part=main.slice(main.indexOf("if (uygulama === 'post-vs')"));
 return part.match(/createOverlay:\s*([\s\S]*?),\s*onWindow:/)[1];
}
function fixture(expression){
 let requests=0;const posted=[],values=new Map();
 const store={get:(key,fallback)=>values.has(key)?values.get(key):fallback,set:(key,value)=>values.set(key,value)};
 class Socket extends EventEmitter {
  constructor(){super();this.readyState=0;setImmediate(()=>{if(this.readyState!==3){this.readyState=1;this.emit('open');}});}
  close(){this.readyState=3;this.emit('close');}send(){}ping(){this.emit('pong');}terminate(){this.close();}
 }
 const fn=vm.runInNewContext('('+expression+')',{
  store:{get:key=>key==='lisans_kod'?'fixture-license':store.get(key),set:store.set},CIHAZ_KIMLIK:'fixture-device',lisansSunucuUrlBul:()=> 'https://fixture.invalid',
  require:name=>{assert.equal(name,'./lib/overlay-bridge.cjs');return {createOverlayBridge:options=>bridge.createOverlayBridge({...options,
   WebSocketImpl:Socket,fetchImpl:async(_url,options)=>{requests++;posted.push(JSON.parse(options.body));const token='a'.repeat(43);return Response.json({token,path:'/overlays/'+token,ticket:'fixture-ticket',expiresAt:Date.now()+600000,protocolVersion:1});}})};}
 });
 return {start:()=>fn({namespace:'post-vs',port:44321,accessKey:'fixture-key'}),requests:()=>requests,posted};
}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
test('the actual previous Launcher factory reproduced the missing store failure',async()=>{
 const old=asar.extractFile('D:/launcher-winter-8.0.30-dist/win-unpacked/resources/app.asar','main.js').toString();
 const f=fixture(factory(old)),relay=f.start();
 try{relay.start('post-vs');await wait(30);assert.equal(relay.status().status,'retrying');assert.equal(f.requests(),0);}finally{relay.close();}
});
test('fixed production factory creates an HTTPS session before any TikTok LIVE connection',async()=>{
 const main=fs.readFileSync(path.join(source,'main.js'),'utf8'),f=fixture(factory(main)),relay=f.start();
 try{
  relay.start('post-vs');await wait(50);
  assert.equal(relay.status().status,'connected');assert.equal(f.requests(),1);
  assert.equal(f.posted[0].channel,'post-vs');assert.match(f.posted[0].installationId,/^[a-f0-9]{32}_post-vs$/);
  assert.equal(relay.urlFor('http://127.0.0.1:44321/widget/view/post-vs'),'https://fixture.invalid/overlays/'+'a'.repeat(43)+'/widget/view/post-vs');
 }finally{relay.close();}
});
