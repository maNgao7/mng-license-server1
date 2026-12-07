'use strict';
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),{randomUUID}=require('node:crypto');
const {chromium}=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const sharp=require('C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const {createHost}=require('../host.cjs');
const root=path.resolve(__dirname,'..'),qa=path.join(root,'qa');let browser,host,proxy;
async function main(){
 fs.mkdirSync(qa,{recursive:true});let ready=false;const bytes=fs.readFileSync(path.join(root,'dist/assets/photos/4.jpg'));
 const data=fs.mkdtempSync(path.join(qa,'portrait-browser-'));
 host=await createHost({port:0,record:false,dataDir:data,createOverlay:()=>({start(){},close(){}}),resolvePortrait:async()=>ready?{bytes,source:'launcher-cache-fixture'}:null,vsPortraits:{fetch:async()=>new Response(null,{status:404})},profileSources:{fetch:async()=>new Response(null,{status:404})}});
 const base=await host.listen(),id=randomUUID(),room=host.getRoom(id),errors=[];
 browser=await chromium.launch({channel:'chrome',headless:true});const context=await browser.newContext({viewport:{width:1280,height:900},reducedMotion:'reduce'});
 const control=await context.newPage(),widget=await context.newPage(),top=await context.newPage();for(const p of [control,widget,top])p.on('pageerror',e=>errors.push(e.message));
 await control.goto(base+'/?room='+id);room.receive('chat',{user:{uniqueId:'alice',nickname:'Alice'},comment:'hello',common:{msgId:'initial'}});
 await control.locator('[data-slot="0"]').click();await control.locator('#profile-picker-list [data-person="alice"]').click();
 await control.locator('#profile-dialog').waitFor({state:'hidden'});room.command('top-add',{id:'alice'});
 const widgetURL=await control.locator('#widget-url').inputValue(),topURL=await control.locator('#top-widget-url').inputValue();
 assert.equal(new URL(widgetURL).pathname,'/widget-overlay.html');assert.equal(new URL(topURL).searchParams.get('view'),'top');
 // Each view receives a temporary media failure independently; no reselection.
 const attempts=new Map();for(const p of [control,widget,top])await p.route('**/tikmng/media/file/*',async route=>{
   const key=p===control?'control':p===widget?'widget':'top';const n=(attempts.get(key)||0)+1;attempts.set(key,n);
   if(n===1)return route.fulfill({status:key==='top'?202:404,body:''});return route.continue();
 });
 await widget.goto(widgetURL);await top.goto(topURL);ready=true;room.portraitRetry.set('alice',0);room.tick();
 const loaded=async(p,selector)=>{await p.waitForFunction(s=>{const i=document.querySelector(s);return i?.complete&&i.naturalWidth>0;},selector);};
 for(const [p,selector] of [[control,'#board .portrait-aperture>img'],[widget,'.portrait-aperture>img'],[top,'.top-photo img']])await loaded(p,selector);
 assert([...attempts.values()].every(n=>n>=2));assert.equal(await widget.locator('[data-contestant]').count(),4);assert.equal(await widget.locator('[data-contestant="1"] .empty-portrait>span').textContent(),'Bir izleyici seç');
 assert.equal(room.snapshot().profiles.find(p=>p.id==='alice').image,room.publicSnapshot().profiles[0].image);assert.deepEqual(room.snapshot().top,room.publicSnapshot().top);assert.equal(room.top.rows.get('alice').wins,1);
 const original=room.profiles.get('alice').image;
 room.profiles.get('alice').image='';room.changed();await control.waitForTimeout(250);await loaded(control,'#board .portrait-aperture>img');await loaded(widget,'.portrait-aperture>img');
 room.profiles.get('alice').image=original;room.changed();
 const better=room.portraits.import(await sharp({create:{width:1200,height:1200,channels:3,background:'#8c6b42'}}).png().toBuffer());
 let release;const held=new Promise(r=>release=r);await top.route('**/'+better.slice(2),async route=>{await held;await route.continue();});
 room.profiles.get('alice').image=better;room.changed();await top.waitForTimeout(250);await loaded(top,'.top-photo img');assert.notEqual(await top.locator('.top-photo img').getAttribute('src'),better);release();await top.waitForFunction(()=>document.querySelector('.top-photo img')?.naturalWidth===1200);
 await top.reload();await loaded(top,'.top-photo img');assert.equal(room.top.rows.get('alice').wins,1);
 // Exercise the existing game media alias via a local relay-shaped reverse proxy.
 proxy=http.createServer(async(req,res)=>{try{const u=new URL(req.url,'http://localhost');const response=await fetch(base+u.pathname.replace(/^\/overlays\/qa/,'')+u.search,{headers:{'x-tikmng-overlay-base':'/overlays/qa'}});res.writeHead(response.status,Object.fromEntries([...response.headers].filter(([key])=>!['transfer-encoding','content-encoding','content-length'].includes(key))));if(response.body)for await(const chunk of response.body)res.write(chunk);res.end();}catch{res.end();}});
 await new Promise(r=>proxy.listen(0,'127.0.0.1',r));const alias=await context.newPage();alias.on('pageerror',e=>errors.push(e.message));
 await alias.goto('http://127.0.0.1:'+proxy.address().port+'/overlays/qa/tikmng/media?room='+id+'&view=top');await loaded(alias,'.top-photo img');
 assert.equal(await alias.locator('.top-wins').textContent(),'1x');assert.equal(await alias.locator('#widget-board').isVisible(),false);
 // A permanently pending portrait stops after six attempts, rather than polling forever.
 let failedAttempts=0;await control.route('**/permanently-pending.png*',route=>{failedAttempts++;return route.fulfill({status:202,body:''});});
 await control.evaluate(async()=>{const {decodePortrait}=await import('./portrait-view.mjs');const image=document.createElement('img');image.src='./permanently-pending.png';document.body.append(image);try{await decodePortrait(image);throw Error('unexpected decode');}catch(error){if(error.message==='unexpected decode')throw error;}finally{image.remove();}});
 assert.equal(failedAttempts,6);await control.waitForTimeout(500);assert.equal(failedAttempts,6);
 // Public slot IDs remain frame0 across assignments: a different identity must never inherit Alice's photo.
 room.profiles.set('bob',{id:'bob',name:'Bob',image:'',source:'live',photoOverride:true});room.command('assign',{slot:0,id:'bob'});
 await widget.waitForFunction(()=>document.querySelector('.score-name')?.textContent==='Bob');assert.equal(await widget.locator('[data-contestant="0"] .portrait-aperture>img').count(),0);
 room.command('assign',{slot:0,id:'alice'});await loaded(widget,'.portrait-aperture>img');
 await widget.screenshot({path:path.join(qa,'portrait-widget.png')});await top.screenshot({path:path.join(qa,'portrait-top.png')});
 assert.deepEqual(errors,[]);room.command('top-reset');room.command('unassign',{slot:0});
 fs.writeFileSync(path.join(qa,'portrait-browser-report.json'),JSON.stringify({result:'passed',scope:'synthetic game host + browser; local relay-shaped proxy, not public HTTPS',attempts:Object.fromEntries(attempts),checks:['normal picker and existing match/Top URLs','bounded retry after 404/202 without reselection','fresh server cache resolution into selected and Top projections','decoded images retained on blank/pending update','Top decoded image retained during upgrade','Top reload without another win','permanent 202 capped at six attempts','different selected identity never inherits prior slot photo','game media alias under relay prefix serves Top'],errors},null,2));
 console.log('Portrait pipeline browser regression passed.');
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();proxy?.closeAllConnections();if(proxy)await new Promise(r=>proxy.close(r));await host?.close();});
