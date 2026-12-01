'use strict';
// Local sample data only; no broadcast, credentials or production state.
const {app,BrowserWindow}=require('electron');
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
const profile=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'box-widget-visual-'));
app.setPath('userData',profile);app.on('window-all-closed',()=>{});
const titles={fighters:'Ringdeki boksörler',queue:'Ring sırası',winners:'Kazananlar'};
const person=(name,handle,color)=>({name,handle,portrait:'/avatar/'+color});
const blue=person('Mavi Boksör','mavi_ornek','blue'),red=person('Kırmızı Boksör','kirmizi_ornek','red');
const data={fighters:{rows:[{side:'left',fighter:blue,hp:85,gift:{id:'5655',name:'Gül'}},{side:'right',fighter:red,hp:60,gift:{id:'5269',name:'TikTok'}}]},
queue:{total:3,rows:[{...person('Deniz','deniz_ornek','cyan'),coins:100},{...person('Ece','ece_ornek','pink'),coins:50},{...person('Arda','arda_ornek','gold'),coins:10}]},
winners:{champion:{...blue,wins:3},rows:[{...blue,wins:3},{...red,wins:2}]}};
let server,view;
async function run(){
 await app.whenReady();const template=fs.readFileSync(path.join(__dirname,'../src/widgets/view.html'),'utf8').replaceAll('{{boxerArtwork}}','data:image/webp;base64,'+fs.readFileSync(path.join(__dirname,'../assets/widgets/cartoon-boxers-v1.webp')).toString('base64'));
 server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1'),kind=url.pathname.split('/').pop().replace('hediye-box-','');
  if(titles[kind]){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(template.replaceAll('{{title}}',titles[kind]).replaceAll('{{kind}}',kind));}
  if(url.pathname.includes('/api/widget/state')){if(url.searchParams.has('revision'))return res.writeHead(204).end();res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({revision:'qa-static',...data[url.searchParams.get('type').replace('hediye-box-','')]}));}
  if(url.pathname.startsWith('/avatar/')){const color=url.pathname.split('/').pop();res.setHeader('Content-Type','image/svg+xml');return res.end(`<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="${color}"/><circle cx="48" cy="34" r="18" fill="#eee"/><ellipse cx="48" cy="90" rx="32" ry="30" fill="#eee"/></svg>`);}
  const gift=/\/(\d+)\.png$/.exec(url.pathname);if(gift&&['5655','5269'].includes(gift[1])){res.setHeader('Content-Type','image/png');return res.end(fs.readFileSync(path.join(__dirname,'../assets/catalog',gift[1]+'.png')));}
  if(url.pathname==='/preview'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(`<html><meta charset="utf-8"><style>body{margin:0;padding:24px;background:#101923;color:white;font:16px 'Segoe UI'}h2{font-size:14px;letter-spacing:.08em;color:#a7b5c9;margin:0 0 14px}iframe{border:0;width:100%}.lists{display:grid;grid-template-columns:1fr 1fr;gap:16px}#fighters{height:430px}.lists iframe{height:255px}footer{font-size:13px;color:#9bacc4;margin-top:12px}</style><h2>HEDİYE BOX · WIDGET ÖNİZLEMESİ</h2><iframe id="fighters" src="/widget/view/hediye-box-fighters"></iframe><div class="lists"><iframe src="/widget/view/hediye-box-queue"></iframe><iframe src="/widget/view/hediye-box-winners"></iframe></div><footer>Örnek profiller · Gerçek yayında oyuncuların profil fotoğrafları ve seçili hediyeler görünür.</footer></html>`);}
  res.writeHead(404).end();
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 view=new BrowserWindow({show:false,width:1120,height:830,useContentSize:true,webPreferences:{nodeIntegration:false,sandbox:true,contextIsolation:true,backgroundThrottling:false}});
 await view.loadURL('http://127.0.0.1:'+server.address().port+'/preview');
 const deadline=Date.now()+5000;
 while(Date.now()<deadline){if(await view.webContents.executeJavaScript("[...document.querySelectorAll('iframe')].every((f,index)=>f.contentDocument.querySelectorAll('.line,.fighter-card').length>=2&&f.contentDocument.images.length===[4,3,3][index]&&[...f.contentDocument.images].every(i=>i.complete&&i.naturalWidth>0))"))break;await delay(100);}
 const actual=await view.webContents.executeJavaScript(`(()=>{const frames=[...document.querySelectorAll('iframe')];const f=frames[0].contentDocument;const r=[...f.querySelectorAll('.fighter-card')].map(n=>n.getBoundingClientRect());return {horizontal:r.length===2&&Math.abs(r[0].top-r[1].top)<1&&r[1].left>r[0].right,images:frames.every(x=>[...x.contentDocument.images].every(i=>i.complete&&i.naturalWidth>0)),queue:frames[1].contentDocument.body.innerText,wins:frames[2].contentDocument.body.innerText};})()`);
 assert.equal(actual.horizontal,true);assert.equal(actual.images,true);assert.match(actual.queue,/100 FPS/);assert.match(actual.wins,/×3/);
 assert.deepEqual(await view.webContents.executeJavaScript("[...document.querySelectorAll('iframe')].map(f=>f.contentDocument.images.length)"),[4,3,3]);
 const compact=await view.webContents.executeJavaScript("(()=>{const d=document.querySelector('iframe').contentDocument;const main=d.querySelector('main').getBoundingClientRect();return {width:main.width,height:main.height,portraits:[...d.querySelectorAll('.fighter-portrait')].map(n=>n.getBoundingClientRect().width),extra:d.querySelectorAll('.mascot,.health,.jersey-gift').length}})()");
 assert.ok(compact.width<=288&&compact.height<200);assert.deepEqual(compact.portraits,[64,64]);assert.equal(compact.extra,0);
 assert.deepEqual(await view.webContents.executeJavaScript("[...document.querySelector('iframe').contentDocument.querySelectorAll('.fighter-card')].map(n=>[n.dataset.side,n.querySelector('.corner-name').textContent,n.querySelector('.fighter-gift img').alt])"),[['left','MAVİ TAKIM','Gül'],['right','KIRMIZI TAKIM','TikTok']]);
 await delay(500);await view.webContents.capturePage();await delay(100);fs.writeFileSync(path.join(__dirname,'widgets-preview.png'),(await view.webContents.capturePage()).toPNG());
 fs.writeFileSync(path.join(__dirname,'fighters-widget-preview.png'),(await view.webContents.capturePage({x:24,y:56,width:1072,height:430})).toPNG());
 console.log('Three widget layouts, round portraits, selected gift icons, FPS queue and win counts passed.');
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{view?.destroy();server?.close();console.log('QA_PROFILE='+profile);app.exit(process.exitCode||0);});
