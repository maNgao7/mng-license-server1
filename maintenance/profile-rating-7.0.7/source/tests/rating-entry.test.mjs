import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import WebSocket from 'ws';
import {RatingPortraits} from '../rating-portraits.mjs';
const require=createRequire(import.meta.url),{chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const sharp=require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
const root=fileURLToPath(new URL('../',import.meta.url));
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn){for(let i=0;i<160;i++){if(await fn())return;await delay(50);}throw Error('Timed out: '+fn);}
async function port(){const server=net.createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));const value=server.address().port;await new Promise(r=>server.close(r));return value;}
test('normal ?app=puanlama: HD control/widget bytes, real averages, manual add/+1/remove, reload and unchanged VS gift configuration',{timeout:35000},async t=>{
 const folder=fs.mkdtempSync(path.join(root,'tests','.rating-entry-')),clients=new Set();let child,browser,socket,logs='';
 const bridge=http.createServer((req,res)=>{const url=new URL(req.url,'http://localhost');if(url.pathname==='/events'){res.writeHead(200,{'Content-Type':'text/event-stream'});res.write('data: {"ready":true}\n\n');clients.add(res);req.on('close',()=>clients.delete(res));return;}if(url.pathname==='/connect'){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify({ok:true,roomId:'rating-fixture',gifts:[]}));return;}res.writeHead(404);res.end();});
 await new Promise(r=>bridge.listen(0,'127.0.0.1',r));
 t.after(async()=>{await browser?.close();socket?.terminate();if(child?.exitCode===null){child.kill();await once(child,'exit');}for(const client of clients)client.end();bridge.closeAllConnections();await new Promise(r=>bridge.close(r));fs.mkdirSync(path.join(root,'tests/artifacts'),{recursive:true});fs.writeFileSync(path.join(root,'tests/artifacts/rating-entry.log'),logs);fs.rmSync(folder,{recursive:true,force:true});});
 const bytes=await sharp({create:{width:1080,height:1080,channels:3,background:'red'}}).png().toBuffer();
 const portraits=new RatingPortraits({folder:path.join(folder,'.rating-portraits'),lookup:false,download:async()=>({bytes,extension:'png'})});
 portraits.observe('alice',{avatarLarger:'https://p16.tiktokcdn.com/tos-avt/A~c5_1080x1080.jpeg'});await portraits.idle();portraits.close();
 const number=await port(),base='http://127.0.0.1:'+number;
 async function start(){child=spawn(process.execPath,['server.js'],{cwd:root,windowsHide:true,env:{...process.env,PORT:String(number),MNG_GAME_DATA_DIR:folder,MNG_PROFILE_LOOKUP:'0',MNG_SHARED_LIVE_URL:'http://127.0.0.1:'+bridge.address().port,MNG_SHARED_LIVE_TOKEN:'a'.repeat(64),MNG_WIDGET_PORT:'',MNG_WIDGET_ACCESS_KEY:''},stdio:['ignore','pipe','pipe']});child.stdout.on('data',data=>logs+=data);child.stderr.on('data',data=>logs+=data);await until(async()=>{try{return(await fetch(base+'/api/health')).ok;}catch{return false;}});}
 const messages=[];async function openSocket(){socket=new WebSocket(base.replace('http:','ws:'));socket.on('message',data=>messages.push(JSON.parse(data)));await once(socket,'open');await until(()=>messages.some(message=>message.type==='puanlamaState'));}
 const latest=type=>messages.filter(message=>message.type===type).at(-1),send=message=>socket.send(JSON.stringify(message));
 await start();await openSocket();const before=await fetch(base+'/api/bar-config').then(r=>r.json());
 browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',route=>new URL(route.request().url()).hostname==='127.0.0.1'?route.continue():route.abort());
 await page.goto(base+'/?app=puanlama');await page.waitForFunction(()=>typeof liveSocket!=='undefined'&&liveSocket.readyState===1);
 assert.equal(await page.locator('#ratingPage').isVisible(),true);send({type:'puanlama-baglan',username:'host'});await until(()=>clients.size===1);
 for(const id of ['alice','bob'])for(const client of clients)client.write('data: '+JSON.stringify({event:'chat',data:{user:{displayId:id,nickname:id.toUpperCase()},comment:'hello'}})+'\n\n');
 await until(()=>latest('puanlamaViewers')?.viewers.length===2);
 const widget=await browser.newPage();await widget.goto(base+'/widget.html');const top=await browser.newPage();await top.goto(base+'/widget-rating-top.html');
 async function round(id,score){send({type:'puanlama-goster',uniqueId:id,nickname:id.toUpperCase()});await until(()=>latest('puanlamaState')?.state.gosterilenKullanici?.uniqueId===id);
  if(id==='alice'){await page.waitForFunction(()=>document.getElementById('ratingShownPhoto').naturalWidth===1080);await widget.waitForFunction(()=>document.getElementById('profileAvatar').naturalWidth===1080);const source=latest('puanlamaState').state.gosterilenKullanici.profilePictureUrl;assert.deepEqual(Buffer.from(await fetch(base+source).then(r=>r.arrayBuffer())),bytes);}
  send({type:'puanlama-basla',saniye:.1});await until(()=>latest('puanlamaState')?.state.calisiyorMu);
  const event={event:'chat',data:{user:{displayId:'voter',nickname:'Voter'},comment:String(score),common:{msgId:id+'-'+score}}};for(const client of clients){client.write('data: '+JSON.stringify(event)+'\n\n');client.write('data: '+JSON.stringify(event)+'\n\n');}
  await until(()=>latest('puanlamaState')?.state.oylar.length===1);await until(()=>latest('puanlamaState')?.state.gosterilenKullanici===null);
 }
 await round('alice',9);await round('bob',8);await round('alice',2);
 assert.deepEqual(latest('puanlamaState').state.liste.map(row=>[row.uniqueId,row.ortalama]),[['alice',9],['bob',8]]);
 await top.waitForFunction(()=>document.querySelector('.row')?.dataset.id==='alice');
 await page.selectOption('#ratingTopPerson','bob');await page.fill('#ratingTopScore','9.5');await page.locator('#ratingTopForm button').click();await until(()=>latest('puanlamaState').state.liste[0].uniqueId==='bob');
 await top.waitForFunction(()=>document.querySelector('.row')?.dataset.id==='bob');assert.equal(await top.locator('.score').first().textContent(),'9.5/10');
 await page.locator('#ratingLeaderboardList .rating-leader-item').filter({hasText:'@alice'}).getByRole('button',{name:'+1',exact:true}).click();await until(()=>latest('puanlamaState').state.liste[0].ortalama===10);
 await page.locator('#ratingLeaderboardList .rating-leader-item').filter({hasText:'@alice'}).getByTitle('Listeden sil').click();await until(()=>latest('puanlamaState').state.liste.length===1);
 assert.equal(latest('puanlamaState').state.liste[0].uniqueId,'bob');assert.deepEqual(await fetch(base+'/api/bar-config').then(r=>r.json()),before);assert.deepEqual(errors,[]);
 await browser.close();browser=null;socket.terminate();child.kill();await once(child,'exit');messages.length=0;
 await start();await openSocket();assert.deepEqual(latest('puanlamaState').state.liste.map(row=>[row.uniqueId,row.ortalama]),[['bob',9.5]]);assert.equal(latest('puanlamaState').state.calisiyorMu,false);assert.equal(latest('puanlamaState').state.gosterilenKullanici,null);
});
