'use strict';
const test=require('node:test'), assert=require('node:assert/strict'), fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {EventEmitter}=require('node:events');
const {launchPostVs,widgetWindowOptions}=require('../lib/post-vs-launch.cjs');
const directory=process.env.POST_VS_TEST_PACKAGE || 'D:/TikMnG-PostVS-Release-20261211/game';
class Window extends EventEmitter {
 constructor(options){super();this.options=options;this.webContents=new EventEmitter();this.webContents.setWindowOpenHandler=handler=>{this.open=handler;};this.webContents.isDestroyed=()=>false;}
 removeMenu(){} show(){this.shown=true;} focus(){} isDestroyed(){return false;}
 async loadURL(url){this.url=url;assert.equal((await fetch(url)).status,200);}
}
test('Post VS allows only its four local read-only widget windows',()=>{
 for(const view of ['profiles','bar','votes','queue'])assert.equal(widgetWindowOptions('http://127.0.0.1:1234/widget?view='+view,'http://127.0.0.1:1234').action,'allow');
 for(const url of ['https://example.com/widget?view=profiles','http://127.0.0.1:1234/widget?view=tournament','http://127.0.0.1:1234/widget?view=queue&key=secret','http://127.0.0.1:1234/api/state','bad'])assert.equal(widgetWindowOptions(url,'http://127.0.0.1:1234').action,'deny');
});
test('installed Post VS opens offline without build tools, isolates gifts, shares photo assets and closes its resources',async t=>{
 const dataDirectory=fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-post-vs-launch-'));
 t.after(()=>{assert.equal(path.dirname(dataDirectory),os.tmpdir());fs.rmSync(dataDirectory,{recursive:true,force:true});});
 let receive,window,sharedClosed=0,liveClosed=0,relayClosed=0,overlayOptions,liveOptions;
 const portrait=fs.readFileSync(path.join(directory,'web/brand-logo.png'));
 const version='portrait-12345678-1234-4234-8234-123456789012.png';
 const profile=name=>({username:name,avatarWidth:640,avatarUrl:'./api/portrait?username='+name+'&v='+version});
 const participants=['first','second'].map(profile);
 const session={closed:false,disposers:new Set(),stage:async(_id,_label,action)=>action(),markReady(message){this.ready=message;},async close(){
  if(this.closed)return;this.closed=true;for(const dispose of this.disposers)await dispose();
 }};
 t.after(()=>session.close());
 const Module=require('node:module'),original=Module._load;
 Module._load=function(name,...args){if(name==='esbuild')throw Error('Installed game must not load a build tool');return original.call(this,name,...args);};
 try{
  await launchPostVs({directory,dataDirectory,session,BrowserWindow:Window,onWindow:value=>{window=value;},
   createSharedLive:async()=>({url:'http://127.0.0.1:1234',token:'a'.repeat(64),close(){sharedClosed++;}}),
   createOverlay:options=>{overlayOptions=options;return {start(){},urlFor(){return 'https://example.com/overlays/test/widget/view/post-vs';},close(){relayClosed++;}};},
   liveFactory:options=>{liveOptions=options;return {
    getCachedProfile:profile,getPortrait:()=>portrait,getParticipants:()=>participants,
    subscribeSharedEvents:callback=>{receive=callback;return ()=>{};},getLiveStatus:()=>({status:'connected',username:'host',roomId:'123'}),
    getGiftCatalog:()=>[],getGiftImage:()=>portrait,connectLive:async()=>({status:'connected'}),close(){liveClosed++;},
   };},username:'host',
  });
 }finally{Module._load=original;}
 assert.equal(window.shown,true);assert.equal(window.options.width,1080);assert.equal(window.options.height,800);
 assert.match(session.ready,/hazır/);assert.equal(liveOptions.env.MNG_SHARED_LIVE_TOKEN,'a'.repeat(64));
 assert.equal(overlayOptions.namespace,'post-vs');
 const host=session.postVsHost,key=new URL(host.controlUrl).searchParams.get('key');
 const post=async(route,body)=>{
  const response=await fetch(host.baseUrl+'/api/'+route+'?key='+key,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const value=await response.json();assert.equal(response.status,200,route+': '+JSON.stringify(value));return value;
 };
 const page=await fetch(host.baseUrl+'/widget/view/post-vs?view=profiles&key='+key);
 assert.equal(page.status,200);assert.match(await page.text(),/<script>/);
 assert.equal((await fetch(host.baseUrl+'/tournament-control.html?key='+key)).status,404);
 for(const [side,username]of [['left','first'],['right','second']])await post('live/player',{side,username});
 await post('live/start',{durationSeconds:60});
 const emit=(type,event)=>receive(type,event,{source:'live',channel:'host',roomId:'123'});
 const vote={eventId:'free-vote',username:'voter',comment:'1'};
 emit('chat',vote);emit('chat',vote);
 emit('gift',{eventId:'paid-gift',username:'second',giftId:'5269',giftName:'TikTok',giftType:1,repeatEnd:true,repeatCount:20,coins:20});
 const state=host.getBroadcastState();
 assert.deepEqual(state.voting.counts,{left:1,right:0});assert.equal(state.scores.right,20);
 assert.equal(state.owner.username,'first');assert.equal(state.opponent.username,'second');
 const publicState=await (await fetch(host.baseUrl+'/widget/state?type=post-vs&view=profiles&key='+key)).json();
 const asset=publicState.owner.avatarUrl;
 assert.match(asset,/^\/widget\/gift-assets\/postvs-/);assert.ok(!asset.includes('first'));
 assert.deepEqual(Buffer.from(await (await fetch(host.baseUrl+asset+'?key='+key)).arrayBuffer()),portrait);
 const gifts=await (await fetch(host.baseUrl+'/widget/state?type=post-vs&view=bar&key='+key)).text();
 assert.ok(!gifts.includes('second'));assert.ok(!gifts.includes('voter'));
 await post('queue/settings',{enabled:false});await post('live/gifts-enabled',{enabled:false});
 const saved=JSON.parse(fs.readFileSync(path.join(dataDirectory,'settings-v1.json'),'utf8'));
 assert.equal(saved.giftConfig.enabled,false);assert.equal(saved.giftConfig.joinQueueSettings.enabled,false);
 await session.close();assert.deepEqual([sharedClosed,liveClosed,relayClosed],[1,1,1]);
 await assert.rejects(fetch(host.baseUrl+'/api/state'));
});
