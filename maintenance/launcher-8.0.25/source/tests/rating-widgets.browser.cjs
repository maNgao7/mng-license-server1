'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),http=require('node:http');
const {once}=require('node:events'),{WebSocketServer}=require('ws');
const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const sharp=require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
const {createGameWidgetHost}=require('../lib/game-widget-host.cjs');
const {createWidgetChanges}=require('../lib/widget-changes.cjs');
const specs=require('../lib/game-widget-specs.cjs');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function listen(s){s.listen(0,'127.0.0.1');await once(s,'listening');return s.address().port;}
async function until(fn){for(let n=0;n<100;n++){if(await fn())return;await sleep(25);}throw Error('Widget state timed out');}

test('actual rating HTTPS-style host: score list updates, HD wins over old Launcher thumbnail, removal and reconnect',{timeout:25000},async t=>{
 const prefix='/overlays/'+'r'.repeat(43),channel='rating_fixture',errors=[],sockets=new Set();let origin,host,browser,wsCount=0;
 const low=await sharp({create:{width:72,height:72,channels:3,background:'red'}}).png().toBuffer();
 const high=await sharp({create:{width:1080,height:1080,channels:3,background:'blue'}}).png().toBuffer();
 let profile={gosterilenKullanici:{uniqueId:'alice',nickname:'Alice',profilePictureUrl:'/api/image?rating=1&user=alice&v=low'},liste:[{id:1,uniqueId:'alice',nickname:'Alice',ortalama:9,profilePictureUrl:'/api/image?rating=1&user=alice&v=low'},{id:2,uniqueId:'bob',nickname:'Bob',ortalama:8}],oylar:[],sure:30,kalanSaniye:30};
 const upstream=http.createServer((req,res)=>{const url=new URL(req.url,'http://fixture');if(url.pathname==='/api/image'){res.writeHead(200,{'Content-Type':'image/png'});res.end(url.searchParams.get('v')==='high'?high:low);return;}res.writeHead(404);res.end();});
 const upstreamPort=await listen(upstream),ws=new WebSocketServer({server:upstream});
 ws.on('connection',socket=>{wsCount++;sockets.add(socket);socket.on('close',()=>sockets.delete(socket));socket.send(JSON.stringify({type:'puanlamaState',state:profile}));socket.send(JSON.stringify({type:'giftState',entries:[{username:'coin_person',nickname:'COINS WRONG LIST',coins:999999}]}));});
 const changes=createWidgetChanges({interval:25,waitMs:120});
 const server=http.createServer((req,res)=>{const url=new URL(req.url,origin);if(url.pathname.startsWith(prefix+'/'))url.pathname=url.pathname.slice(prefix.length);
  if(['/api/widget/state','/widget/state'].includes(url.pathname)&&changes.handle(req,res,url,()=>host.snapshot('puanlama',url.searchParams.get('mode'),channel)))return;
  if(host.handleRequest(req,res,url,channel))return;res.writeHead(404);res.end();});
 origin='http://127.0.0.1:'+await listen(server);const target={port:upstreamPort,identity:{},channel};
 host=createGameWidgetHost({specs,port:server.address().port,accessKey:'fixture-key',getTarget:()=>target,getChannel:()=>channel,
  getPortraitPath:()=>'/widget/gift-assets/portrait-aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa.png',publicURL:()=>'',retryMs:50});
 t.after(async()=>{await browser?.close();changes.close();host.close();for(const socket of sockets)socket.terminate();await new Promise(r=>ws.close(r));upstream.closeAllConnections();server.closeAllConnections();await Promise.all([new Promise(r=>upstream.close(r)),new Promise(r=>server.close(r))]);});
 browser=await chromium.launch({channel:'chrome',headless:true});
 const ctx=await browser.newContext();await ctx.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
 const pages=[];for(const mode of ['profile','leaderboard']){const page=await ctx.newPage();pages.push(page);page.on('pageerror',e=>errors.push(e.message));await page.goto(origin+prefix+'/widget-overlay.html?type=game&game=puanlama&mode='+mode);}
 const [main,top]=pages;
 await top.waitForFunction(()=>document.querySelector('.score')?.textContent==='9.0/10');
 assert.doesNotMatch(await top.locator('body').innerText(),/COINS WRONG LIST|999999/);
 await main.waitForFunction(()=>document.querySelector('#profileAvatar').naturalWidth===72);
 profile={...profile,gosterilenKullanici:{...profile.gosterilenKullanici,profilePictureUrl:'/api/image?rating=1&user=alice&v=high'},liste:[{...profile.liste[1],ortalama:9.5},{...profile.liste[0],profilePictureUrl:'/api/image?rating=1&user=alice&v=high'}]};
 const started=Date.now();for(const socket of sockets)socket.send(JSON.stringify({type:'puanlamaState',state:profile}));
 await top.waitForFunction(()=>document.querySelector('.row')?.dataset.id==='bob'&&document.querySelector('.score')?.textContent==='9.5/10');
 await main.waitForFunction(()=>document.querySelector('#profileAvatar').naturalWidth===1080);
 await top.waitForFunction(()=>document.querySelector('img[data-id="alice"]')?.naturalWidth===1080);
 assert.ok(Date.now()-started<2500,'state change and HD display should not wait on a fixed refresh delay');
 profile={...profile,liste:[profile.liste[0]]};for(const socket of sockets)socket.send(JSON.stringify({type:'puanlamaState',state:profile}));
 await top.waitForFunction(()=>document.querySelectorAll('.row').length===1);
 for(const socket of sockets)socket.terminate();await until(()=>wsCount===2);await top.waitForFunction(()=>document.querySelector('.row')?.dataset.id==='bob');
 assert.equal(host.links('puanlama').widgets[1].label,'En Yüksek Puanlar');assert.deepEqual(errors,[]);
});
