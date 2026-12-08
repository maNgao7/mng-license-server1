import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createController} from './controller.mjs';
import {createGiftBar} from './gifts.mjs';
import {widgetLinks} from './widget-links.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.webp':'image/webp','.png':'image/png','.ttf':'font/ttf','.txt':'text/plain; charset=utf-8'};
export async function createLaserHost({port=44230,dataDir=path.join(root,'userdata'),env=process.env,clientFactory}={}) {
  fs.mkdirSync(dataDir,{recursive:true});let saved={};
  const settingsFile=path.join(dataDir,'settings-v1.json');try{const data=JSON.parse(fs.readFileSync(settingsFile,'utf8'));if(data.schema===1)saved=data;}catch{}
  const controller=createController({saved,onSettings(value){const temp=settingsFile+'.tmp';fs.writeFileSync(temp,JSON.stringify(value),{mode:0o600});fs.renameSync(temp,settingsFile);}});
  const giftFile=path.join(dataDir,'gift-settings-v1.json');let giftSaved={};try{const value=JSON.parse(fs.readFileSync(giftFile,'utf8'));if(value.schema===1)giftSaved=value;}catch{}
  const giftBar=createGiftBar({saved:giftSaved,env,clientFactory,persist(value){const temp=giftFile+'.tmp';fs.writeFileSync(temp,JSON.stringify(value),{mode:0o600});fs.renameSync(temp,giftFile);}});
  const clients=new Set();let boundPort=port;
  const json=(res,status,value)=>{res.writeHead(status,{'Content-Type':mime['.json'],'Cache-Control':'no-store'});res.end(JSON.stringify(value));};
  const publish=()=>{for(const res of clients)res.write('data: '+JSON.stringify(controller.snapshot())+'\n\n');};
  const unsubscribe=controller.subscribe(publish);
  const csp="default-src 'self'; img-src 'self' data:; script-src 'self'; style-src 'self'; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'";
  const server=http.createServer(async(req,res)=>{
    try{
      if(!['127.0.0.1:'+boundPort,'localhost:'+boundPort].includes(req.headers.host)){res.writeHead(403);return res.end();}
      const origin='http://'+req.headers.host;
      if(req.headers.origin&&req.headers.origin!==origin||req.headers['sec-fetch-site']==='cross-site'){res.writeHead(403);return res.end();}
      const url=new URL(req.url,origin),route=url.pathname;
      if(route==='/favicon.ico'){res.writeHead(204);return res.end();}
      if(route==='/api/health')return json(res,200,{app:'tikmng-laser-bridge',version:'0.1.2',mode:'manual'});
      if(route==='/api/widget-state'&&req.method==='GET')return json(res,200,giftBar.state());
      if(route==='/api/gifts'&&req.method==='GET')return json(res,200,giftBar.control());
      if(route==='/api/launcher-widget-links'&&req.method==='GET')return json(res,200,await widgetLinks({env}));
      if(route==='/api/state'&&req.method==='GET')return json(res,200,controller.snapshot());
      if(route==='/api/events'&&req.method==='GET'){
        res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store','Connection':'keep-alive'});clients.add(res);res.write('data: '+JSON.stringify(controller.snapshot())+'\n\n');
        const timer=setInterval(()=>res.write(': ping\n\n'),15000);timer.unref();req.on('close',()=>{clients.delete(res);clearInterval(timer);});return;
      }
      if(route==='/api/command'&&req.method==='POST'){
        if(!String(req.headers['content-type']).startsWith('application/json'))return json(res,415,{error:'JSON gerekli.'});
        let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>16384)return json(res,413,{error:'İstek çok büyük.'});}
        let data;try{data=JSON.parse(body);}catch{return json(res,400,{error:'Geçersiz istek.'});}
        let result;
        switch(data.action){
          case 'gift-connect':result=await giftBar.connect(data.args?.username);break;
          case 'gift-disconnect':giftBar.disconnect();result={ok:true};break;
          case 'gift-target':result=giftBar.setTarget(data.args?.target);break;
          case 'gift-reset':result=giftBar.reset();break;
          default:result=controller.command(data.action,data.args);
        }
        return json(res,200,{result,snapshot:controller.snapshot()});
      }
      if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end();}
      const file=route==='/'?path.join(root,'index.html'):route==='/show'?path.join(root,'show.html'):path.resolve(root,'.'+decodeURIComponent(route));
      const rel=path.relative(root,file).replaceAll('\\','/');
      if(rel!=='index.html'&&rel!=='show.html'&&rel!=='style.css'&&!/^src\/[^/]+\.mjs$/.test(rel)&&!/^assets\/[^/]+\.(webp|png|json|js|ttf|txt)$/.test(rel)){res.writeHead(404);return res.end();}
      if(!fs.existsSync(file)){res.writeHead(404);return res.end();}
      res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':fs.statSync(file).size,'Cache-Control':rel.startsWith('assets/')?'public, max-age=3600':'no-store','Content-Security-Policy':csp,'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
      if(req.method==='HEAD')return res.end();fs.createReadStream(file).pipe(res);
    }catch(error){if(!res.headersSent)json(res,500,{error:'Yerel işlem tamamlanamadı.'});else res.end();}
  });
  const timer=setInterval(()=>controller.update(),100);timer.unref();
  return {controller,giftBar,get base(){return 'http://127.0.0.1:'+boundPort;},async listen(){await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});boundPort=server.address().port;return this.base;},async close(){clearInterval(timer);unsubscribe();controller.close();giftBar.close();for(const c of clients)c.end();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const host=await createLaserHost();console.log('Lazer Köprü: '+await host.listen());for(const sig of ['SIGINT','SIGTERM'])process.once(sig,()=>host.close().then(()=>process.exit()));
}
