'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {pathToFileURL}=require('node:url');
const runtime=require('./lib/runtime.cjs');
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp','.gif':'image/gif','.ico':'image/x-icon','.ogg':'audio/ogg'};
const project=__dirname,root=path.join(project,'dist');
const csp="default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none'";

async function createHost(options={}){
  const {ContestRoom}=await import('./lib/room.mjs');
  const {PortraitCache}=await import('./lib/portrait-cache.mjs');
  const {ProfileSources}=await import('./lib/profile-sources.mjs');
  const {VsPortraits}=await import('./lib/vs-portraits.mjs');
  const {WINNER_AUDIO_ID}=await import('./dist/media.mjs');
  const {frameStyles,frameAssetId,awardAssetId}=await import('./dist/frame-styles.mjs');
  const artwork=new Map([...frameStyles.map(frame=>[frameAssetId(frame.id),frame.id]),[awardAssetId,'award']]);
  const {parse,parseFragment,serialize}=await import('parse5');
  const overlayDocument=parse(fs.readFileSync(path.join(root,'widget.html'),'utf8'));
  const overlayHead=overlayDocument.childNodes.find(node=>node.tagName==='html').childNodes.find(node=>node.tagName==='head');
  overlayHead.childNodes=parseFragment('<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TikMnG Profil Yarışması</title><link rel="stylesheet" href="./tikmng/media/client.css"><script src="./tikmng/media/client.js" defer></script>').childNodes;
  const overlayHTML=serialize(overlayDocument);
  const folder=path.resolve(options.dataDir||process.env.TIKMNG_CONTEST_DATA_DIR||runtime.defaultData);
  fs.mkdirSync(path.join(folder,'rooms'),{recursive:true});
  const portraits=new PortraitCache(path.join(folder,'portraits'),options.portraits);
  const profileSources=new ProfileSources(options.profileSources);
  const vsPortraits=new VsPortraits({folders:runtime.vsPortraitFolders(),...options.vsPortraits});
  const rooms=new Map(),subscribers=new Map(),accessKey=crypto.randomBytes(16).toString('hex');
  let port=options.port??Number(process.env.TIKMNG_CONTEST_PORT||44140),closing=false;
  const json=(res,status,value)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(value));};
  function publicSignature(snapshot){const s=snapshot.state;return JSON.stringify([s.scoringMode,s.slotGifts,s.lastResult,s.mode,s.frameStyle,s.phase,s.duration,s.round,s.runId,s.endsAt,s.resultEndsAt,s.phase==='running'?null:s.remainingMs,s.totals,s.winners,s.activity,snapshot.profiles,snapshot.presentation,snapshot.giftReceipts,snapshot.engagement,snapshot.top]);}
  function publish(room){
    const publicState=room.publicSnapshot(),signature=publicSignature(publicState);
    for(const client of subscribers.get(room.id)||[])try{
      if(!client.control&&client.signature===signature)continue;
      client.signature=signature;client.res.write('data: '+JSON.stringify(client.control?room.snapshot():publicState)+'\n\n');
    }catch{}
  }
  function getRoom(id){
    if(!ID.test(id))return null;
    if(!rooms.has(id)){
      if(rooms.size>=16)return null;
      rooms.set(id,new ContestRoom({id,folder:path.join(folder,'rooms'),portraits,profileSources,vsPortraits,resolvePortrait:options.resolvePortrait,onChange:publish,port:()=>port,accessKey,
        createConnection:options.createConnection||runtime.createConnection,
        createOverlay:options.createOverlay||runtime.createOverlay,offline:options.offline||process.env.TIKMNG_DISABLE_NETWORK==='1'}));
    }
    return rooms.get(id);
  }
  function file(res,file,method='GET'){
    fs.stat(file,(error,stat)=>{
      if(error||!stat.isFile()){res.writeHead(404);return res.end('Not found');}
      res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Content-Length':stat.size,'Cache-Control':'no-store',
        'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':csp});
      if(method==='HEAD')return res.end();fs.createReadStream(file).pipe(res);
    });
  }
  function stream(req,res,room,control,topOnly=false){
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-store','Connection':'keep-alive','X-Accel-Buffering':'no'});
    const snapshot=control?room.snapshot():room.publicSnapshot();res.write(': connected\n\n');res.write('data: '+JSON.stringify(snapshot)+'\n\n');
    const client={res,control,signature:control?'':publicSignature(snapshot)};if(!subscribers.has(room.id))subscribers.set(room.id,new Set());subscribers.get(room.id).add(client);
    if(!control&&!topOnly){room.widgetClients++;room.changed();}
    const ping=setInterval(()=>res.write(': ping\n\n'),15000);ping.unref?.();
    req.on('close',()=>{clearInterval(ping);subscribers.get(room.id)?.delete(client);if(!control&&!topOnly){room.widgetClients=Math.max(0,room.widgetClients-1);room.changed();}});
  }
  const server=http.createServer(async(req,res)=>{
    try{
      if(closing){res.writeHead(503);return res.end();}
      if(!['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host)){res.writeHead(403);return res.end();}
      const url=new URL(req.url,'http://127.0.0.1:'+port),p=url.pathname;
      const origin=req.headers.origin;
      const localOrigins=['http://127.0.0.1:'+port,'http://localhost:'+port];
      if((origin&&!localOrigins.includes(origin))||req.headers['sec-fetch-site']==='cross-site'){res.writeHead(403);return res.end();}
      if(req.method==='GET'&&p==='/api/health')return json(res,200,{app:'tikmng-profile-contest',protocol:2,version:require('./package.json').version,desktopPortraits:typeof options.profileSources?.render==='function',port,pid:process.pid});
      const upload=p.match(/^\/api\/sessions\/([a-f0-9-]{36})\/portrait\/([a-z0-9_.]{1,64})$/);
      if(upload){
        if(req.method!=='POST')return json(res,405,{error:'Yalnızca fotoğraf yüklenebilir.'});
        const room=getRoom(upload[1]);if(!room)return json(res,400,{error:'Geçersiz oturum.'});
        if(!/^image\/(png|jpeg|webp)(?:;|$)/.test(String(req.headers['content-type'])))return json(res,415,{error:'PNG, JPEG veya WebP fotoğraf seç.'});
        if(Number(req.headers['content-length'])>5*1024*1024){req.resume();return json(res,413,{error:'Fotoğraf en fazla 5 MB olabilir.'});}
        const chunks=[];let size=0;
        for await(const chunk of req){size+=chunk.length;if(size>5*1024*1024)return json(res,413,{error:'Fotoğraf en fazla 5 MB olabilir.'});chunks.push(chunk);}
        const result=room.importPortrait(upload[2],Buffer.concat(chunks));return json(res,result.ok?200:400,{result,snapshot:room.snapshot()});
      }
      const api=p.match(/^\/api\/sessions\/([a-f0-9-]{36})\/(state|events|control-events|commands)$/);
      if(api){
        const room=getRoom(api[1]);if(!room)return json(res,400,{error:'Geçersiz oturum veya oturum sınırı.'});
        const action=api[2];
        if(req.method==='GET'&&action==='state')return json(res,200,room.snapshot());
        if(req.method==='GET'&&['events','control-events'].includes(action))return stream(req,res,room,action==='control-events');
        if(req.method==='POST'&&action==='commands'){
          if(!String(req.headers['content-type']).startsWith('application/json'))return json(res,415,{error:'JSON gerekli.'});
          let body='',size=0;
          for await(const chunk of req){size+=chunk.length;if(size>128*1024)return json(res,413,{error:'İstek çok büyük.'});body+=chunk;}
          let command;try{command=JSON.parse(body);}catch{return json(res,400,{error:'Geçersiz JSON.'});}
          const result=room.command(command.action,command.args);
          return json(res,200,{result,snapshot:room.snapshot()});
        }
        return json(res,405,{error:'İşlem desteklenmiyor.'});
      }
      if(!['GET','HEAD'].includes(req.method)){res.writeHead(405);return res.end();}
      if(p==='/tikmng/media/events'){
        const room=getRoom(url.searchParams.get('room')||'');if(!room)return json(res,400,{error:'Geçersiz oturum.'});return stream(req,res,room,false,['top','bar'].includes(url.searchParams.get('view')));
      }
      if(p==='/tikmng/media/poll'){
        const room=getRoom(url.searchParams.get('room')||'');return room?json(res,200,room.publicSnapshot()):json(res,400,{error:'Geçersiz oturum.'});
      }
      if(p==='/widget-overlay.html'||/^\/tikmng\/media(?:\/[a-f0-9-]{36})?$/.test(p)){
        const room=getRoom(url.searchParams.get('room')||'');if(!room)return json(res,400,{error:'Geçersiz oturum.'});
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':csp,'Referrer-Policy':'no-referrer'});const prefix=/^\/overlays\/[a-zA-Z0-9_-]+$/.test(req.headers['x-tikmng-overlay-base']||'')?req.headers['x-tikmng-overlay-base']:'';
        return res.end(overlayHTML.replace('<head>','<head><base href="'+prefix+'/">'));
      }
      if(p==='/tikmng/media/client.css'){
        res.writeHead(200,{'Content-Type':'text/css; charset=utf-8','Cache-Control':'no-store'});
        return res.end(['styles.css','frames.css','winner.css','gift-feedback.css','widget.css','frame-gallery.css','animated-frames.css'].map(name=>fs.readFileSync(path.join(root,name),'utf8')).join('\n'));
      }
      if(p==='/tikmng/media/client.js')return file(res,path.join(root,'widget-bundle.js'),req.method);
      const avatar=p.match(/^\/tikmng\/media\/file\/([a-f0-9-]{36})$/);
      if(avatar){if(avatar[1]===WINNER_AUDIO_ID)return file(res,path.join(root,'assets/winner.ogg'),req.method);if(artwork.has(avatar[1]))return file(res,path.join(root,'assets/frames',artwork.get(avatar[1])+'.webp'),req.method);const target=portraits.file(avatar[1]);if(target)return file(res,target,req.method);res.writeHead(404);return res.end();}
      const gift=p.match(/^\/widget\/gift-assets\/(\d+)\.png$/);
      if(gift)return file(res,path.join(root,'assets/gifts',gift[1]+'.png'),req.method);
      let target;try{target=path.resolve(root,'.'+decodeURIComponent(p));}catch{res.writeHead(400);return res.end();}
      const relative=path.relative(root,target);if(relative.startsWith('..')||path.isAbsolute(relative)){res.writeHead(403);return res.end();}
      if(target===root||target===root+path.sep)target=path.join(root,'index.html');
      return file(res,target,req.method);
    }catch{if(!res.headersSent)json(res,500,{error:'Yerel sunucu işlemi tamamlayamadı.'});else res.end();}
  });
  const tick=setInterval(()=>{for(const room of rooms.values())room.tick();},200);tick.unref?.();
  async function listen(){
    while(true){
      try{await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',()=>{server.removeListener('error',reject);resolve();});});break;}
      catch(error){if(error.code==='EADDRINUSE'&&port>=44140&&port<44160)port++;else throw error;}
    }
    port=server.address().port;
    const base='http://127.0.0.1:'+port;
    if(options.record!==false){fs.writeFileSync(path.join(project,'local-url.txt'),base);fs.writeFileSync(path.join(folder,'runtime.json'),JSON.stringify({app:'tikmng-profile-contest',port,pid:process.pid,base}));}
    return base;
  }
  async function close(){if(closing)return;closing=true;clearInterval(tick);profileSources.close();vsPortraits.close();for(const room of rooms.values())room.close();for(const clients of subscribers.values())for(const client of clients)client.res.end();portraits.close();server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
  return {listen,close,getRoom,server,get port(){return port;},folder};
}
module.exports={createHost};
if(require.main===module){
  createHost().then(async host=>{console.log('Local: '+await host.listen());for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>host.close().finally(()=>process.exit(0)));}).catch(()=>{console.error('Profil Yarışması sunucusu başlatılamadı.');process.exitCode=1;});
}
