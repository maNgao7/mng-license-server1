import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createLauncherServer} from '../src/server.mjs';
const root=fileURLToPath(new URL('../',import.meta.url)),out='D:/TikMnG-ProfileArena-Preview';fs.mkdirSync(out,{recursive:true});
const profiles=['deniz','arda','selin','emir','duru','can','aylin','ege'].map((username,i)=>({username,nickname:['Deniz','Arda','Selin','Emir','Duru','Can','Aylin','Ege'][i],avatarUrl:'/api/portrait?username='+username,avatarWidth:800,avatarIdentity:'fixture-'+username}));
const image=fs.readFileSync(path.join(root,'art/cover-source.png'));let receive;
const live={username:'arena_onizleme',status:'connected',roomId:'offline-fixture'};
const catalog=[{id:'5655',name:'Gül',diamondCount:1},{id:'5269',name:'TikTok',diamondCount:1}];
const host=await createLauncherServer({port:Number(process.env.ARENA_PREVIEW_PORT)||0,channel:'arena_onizleme',ownerProfile:{username:'arena_onizleme'},autoSelectOwner:false,standaloneDesktop:true,desktopMode:'duel',allowSyntheticTest:true,
  subscribeSharedEvents(listener){receive=listener;return()=>{};},getCachedProfile(name){return profiles.find(p=>p.username===name)||{username:name,nickname:name};},getParticipants:()=>profiles.map(p=>({...p,observed:true})),getPortrait:()=>image,
  getGiftCatalog:()=>catalog,getGiftImage:id=>{try{return fs.readFileSync(path.join(root,'tools/runtime/gifts',id+'.png'));}catch{return null;}},getLiveStatus:()=>live});
const ready={url:host.controlUrl,baseUrl:host.baseUrl,mode:'offline-fixture',realLive:false};fs.writeFileSync(path.join(out,'ready.json'),JSON.stringify(ready,null,2));console.log(JSON.stringify(ready));
let seq=0;
for(const p of profiles)receive('chat',{username:p.username,nickname:p.nickname,comment:'katıl',eventId:'qa-join-'+(++seq)},{source:'live',channel:live.username,roomId:live.roomId});
// QA-only control socket is local and is not included in any release package.
const http=await import('node:http');
const control=http.createServer(async(req,res)=>{const u=new URL(req.url,'http://127.0.0.1');if(req.method==='POST'&&u.pathname==='/event'){let b='';for await(const c of req)b+=c;const {type,event}=JSON.parse(b);receive(type,event,{source:'live',channel:live.username,roomId:live.roomId});res.end('ok');return;}res.writeHead(404);res.end();});
control.listen(0,'127.0.0.1',()=>{ready.events='http://127.0.0.1:'+control.address().port+'/event';fs.writeFileSync(path.join(out,'ready.json'),JSON.stringify(ready,null,2));});
process.on('SIGTERM',async()=>{control.close();await host.close();process.exit();});
