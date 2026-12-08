'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const WebSocket = require('ws');
const clean = value => String(value || '').trim().replace(/^@/,'').toLowerCase();

function createGameWidgetHost({specs, getTarget, getChannel, getSharedState, getPortraitPath, publicURL, port, accessKey,
    fetchImpl = globalThis.fetch, WebSocketImpl = WebSocket, retryMs = 1500} = {}) {
    const feeds = new Map(), images = new Map(), imageBytes = new Map(), videos = new Map();let imageByteCount=0;
    const document = fs.readFileSync(path.join(__dirname,'../renderer/widgets/game.html'),'utf8').replace(/<script(?=[\s>])/,`<script>${fs.readFileSync(path.join(__dirname,'../renderer/widgets/state-patch.js'),'utf8')}</script><script>${fs.readFileSync(path.join(__dirname,'../renderer/widgets/change-transport.js'),'utf8')}</script><script`);
    const local = (game,mode) => {
        const url = new URL(`http://127.0.0.1:${port}/widget-overlay.html`);
        for (const [name,value] of Object.entries({type:'game',game,mode,key:accessKey})) url.searchParams.set(name,value);
        return url.href;
    };
    function links(game) {
        const spec = Object.hasOwn(specs,game) ? specs[game] : null;
        if (!spec) return {ready:false,links:{},widgets:[]};
        const widgets = Object.entries(spec.modes).map(([mode,label]) => ({mode,label,url:publicURL(local(game,mode)) || ''}));
        return {ready:widgets.every(widget=>Boolean(widget.url)),links:Object.fromEntries(widgets.map(widget=>[widget.mode,widget.url])),widgets};
    }
    function reset(feed) {
        feed.closed = true; clearTimeout(feed.retry); clearTimeout(feed.poll);
        feed.controller?.abort();
        try { feed.socket?.terminate(); } catch {}
        for (const [id,image] of images) if (image.feed===feed) { images.delete(id);const bytes=imageBytes.get(id);if(bytes){imageByteCount-=bytes.bytes.length;imageBytes.delete(id);} }
        feeds.delete(feed.game);
        for(const [id,video] of videos)if(video.feed===feed)videos.delete(id);
    }
    function validTarget(game,channel) {
        const target = getTarget(game);
        return target && Number.isInteger(target.port) && target.port > 0 && target.port <= 65535 &&
            clean(target.channel) === channel && target.identity ? target : null;
    }
    function ensure(game,channel) {
        const target = validTarget(game,channel), old = feeds.get(game);
        if (old && (!target || old.identity!==target.identity || old.channel!==channel || old.port!==target.port)) reset(old);
        if (!target) return null;
        if (feeds.has(game)) return feeds.get(game);
        const feed = {game,channel,port:target.port,identity:target.identity,values:{},online:false,closed:false,updatedAt:0};
        feeds.set(game,feed); connect(feed); return feed;
    }
    function current(feed) {
        const target = validTarget(feed.game,feed.channel);
        return !feed.closed && clean(getChannel())===feed.channel && target?.identity===feed.identity && target.port===feed.port;
    }
    function retry(feed) {
        feed.online=false; feed.values={};
        if (!current(feed)) { reset(feed); return; }
        if (!feed.retry) { feed.retry=setTimeout(()=>{feed.retry=null;connect(feed);},retryMs); feed.retry.unref?.(); }
    }
    function accept(feed,data) {
        if (!current(feed) || !data || typeof data!=='object') return false;
        const next = specs[feed.game].accept(data,feed.values);
        if (next) { feed.values=next; feed.updatedAt=Date.now(); }
        return Boolean(next);
    }
    function connect(feed) {
        if (!current(feed)) { reset(feed); return; }
        const spec = specs[feed.game];
        if (spec.http) {
            feed.controller=new AbortController();
            void (async()=>{
                try {
                    const response=await fetchImpl(`http://127.0.0.1:${feed.port}${spec.http}`,{redirect:'error',signal:AbortSignal.any([feed.controller.signal,AbortSignal.timeout(4000)])});
                    if (!response.ok) { await response.body?.cancel(); throw new Error('Upstream unavailable'); }
                    const raw=await boundedBody(response,1024*1024);
                    if (!current(feed)) return;
                    if (!accept(feed,JSON.parse(raw.toString('utf8')))) throw new Error('Invalid game widget state');
                    feed.online=true;
                    feed.poll=setTimeout(()=>connect(feed),1000); feed.poll.unref?.();
                } catch { if (!feed.closed) retry(feed); }
            })();
            return;
        }
        try {
            const socket=new WebSocketImpl(`ws://127.0.0.1:${feed.port}${spec.path||'/'}`,{handshakeTimeout:4000,maxPayload:1024*1024});
            feed.socket=socket;
            socket.on('open',()=>{
                if (!current(feed) || socket!==feed.socket) { socket.terminate(); return; }
                feed.online=true;
                for (const request of spec.requests || []) socket.send(JSON.stringify(request));
            });
            socket.on('message',raw=>{try{if(socket===feed.socket&&raw.length<=1024*1024)accept(feed,JSON.parse(raw.toString()));}catch{}});
            const lost=()=>{if(!feed.closed&&feed.socket===socket){feed.socket=null;try{socket.terminate();}catch{}retry(feed);}};
            socket.on('error',lost); socket.on('close',lost);
        } catch { retry(feed); }
    }
    function imageURL(feed,value) {
        if (typeof value!=='string' || value.length>4096 || !value) return '';
        try {
            const source=new URL(value,`http://127.0.0.1:${feed.port}`);
            const own=source.origin===`http://127.0.0.1:${feed.port}` && (/^\/(?:api\/(?:avatar|portrait|image)|avatar|avatars|proxy-avatar)(?:\/|\?|$)/.test(source.pathname+source.search)||/^\/assets\/(?:gifts\/[a-zA-Z0-9_-]+|gift-images\/\d{1,12})\.(?:png|webp|jpe?g)$/.test(source.pathname)||(feed.game==='vs'&&/^\/catalog-assets\/gift-images\/\d{1,12}\.(?:png|webp|jpe?g)$/.test(source.pathname)));
            const external=source.protocol==='https:' && /(^|\.)(?:tiktokcdn(?:-us|-eu)?\.com|byteoversea\.com|ibytedtos\.com|byteimg\.com|muscdn\.com)$/.test(source.hostname);
            if ((!own&&!external) || source.username || source.password || source.hash) return '';
            const id=crypto.createHash('sha256').update(feed.game+'\0'+feed.channel+'\0'+source.href).digest('hex');
            if (!images.has(id)) { if(images.size>=2048){const oldest=images.keys().next().value;images.delete(oldest);const old=imageBytes.get(oldest);if(old){imageByteCount-=old.bytes.length;imageBytes.delete(oldest);}} images.set(id,{feed,source:source.href}); }
            return `/widget/gift-assets/gameavatar-${id}.png`;
        } catch { return ''; }
    }
    function nativeState(feed,game){
        if(game==='lazer-kopru')return {messages:[{type:'laserGiftBar',state:specs[game].accept(feed.values)}]};
        const s=feed.values,text=v=>String(v||'').slice(0,128),num=v=>Math.max(0,Math.min(1e12,Number(v)||0));
        const photo=(username,value)=>{
            const cached=getPortraitPath?.(clean(username));
            if(/^\/widget\/gift-assets\/portrait-[a-f0-9-]{36}\.png$/.test(cached||''))return cached;
            return imageURL(feed,value)||(/^[a-z0-9_.]{1,64}$/.test(clean(username))?imageURL(feed,'/api/image?highres=1&user='+encodeURIComponent(clean(username))):'');
        };
        const person=p=>p&&typeof p==='object'?{uniqueId:text(p.uniqueId||p.username),nickname:text(p.nickname||p.username||p.uniqueId),profilePictureUrl:photo(p.uniqueId||p.username,p.profilePictureUrl||p.avatar),puan:num(p.puan),ortalama:num(p.ortalama),oySayisi:num(p.oySayisi),id:text(p.id)}:null;
        if(game==='vs'){
            const battle={customTitle:text(s.customTitle),sonuc:['left','right','draw'].includes(s.sonuc)?s.sonuc:null,
                giftAnimasyonTuru:text(s.giftAnimasyonTuru),giftAnimasyonHizi:Math.max(.2,Math.min(60,Number(s.giftAnimasyonHizi)||3)),backgroundVideo:videoURL(feed,s.backgroundVideo)};
            const slots={};
            for(const side of ['left','right']){
                battle[side+'Username']=text(s[side+'Username']);battle[side+'PhotoUser']=text(s[side+'PhotoUser']||s[side+'Username']);
                battle[side+'Selected']=Boolean(s[side+'PhotoUrl']||s[side+'Link']||battle[side+'PhotoUser']&&!/^OYUNCU\s*[12]$/i.test(battle[side+'PhotoUser']));
                battle[side+'Score']=num(s[side+'Score']);battle[side+'PhotoUrl']=photo(battle[side+'PhotoUser'],s[side+'PhotoUrl']);
                battle[side+'Tally']=array(s[side+'Tally']).slice(0,500).map(row=>({id:text(row.id),name:text(row.name)}));
                const defaults=[1,5,20,100,500,1000];slots[side]=defaults.map((coins,index)=>{
                    const g=s.__slots?.[side]?.[index]||{};
                    return {id:text(g.id),name:text(g.name),coins:num(g.coins)||coins,image:imageURL(feed,g.image||'/assets/gifts/'+side+'-'+coins+'.png')};
                });
            }
            const messages=[{type:'battleState',state:battle},{type:'timerState',state:{duration:num(s.__timer?.duration)||60,kalanSaniye:num(s.__timer?.kalanSaniye),calisiyorMu:Boolean(s.__timer?.calisiyorMu)}},{type:'giftSlots',slots}];
            if(s.__bar){
                // Display the game's authoritative counts. Replayed snapshots never
                // credit gifts here; LIVE and gift receipting stay with their owners.
                const bar=s.__bar,integer=v=>Number.isFinite(Number(v))?Math.max(0,Math.min(Number.MAX_SAFE_INTEGER,Math.floor(Number(v)))):0;
                const scores=value=>({left:integer(value?.left),right:integer(value?.right)});
                const gifts=Object.fromEntries(['left','right'].map(side=>{
                    const gift=bar.gifts?.[side];
                    return [side,gift&&typeof gift==='object'&&!Array.isArray(gift)?{id:text(gift.id),name:text(gift.name),image:imageURL(feed,gift.image)}:null];
                }));
                const result=bar.result&&typeof bar.result==='object'&&!Array.isArray(bar.result)?{
                    winnerSide:['left','right'].includes(bar.result.winnerSide)?bar.result.winnerSide:null,
                    scores:scores(bar.result.scores),endedAt:integer(bar.result.endedAt)
                }:null;
                messages.push({type:'barState',state:{scores:scores(bar.scores),gifts,
                    phase:['idle','running','paused','finished'].includes(bar.phase)?bar.phase:'idle',
                    remainingMs:integer(bar.remainingMs),duration:integer(bar.duration),result}});
            }
            return {messages};
        }
        const profile=s.profile||{};
        const state={gosterilenKullanici:person(profile.gosterilenKullanici),sure:num(profile.sure)||30,kalanSaniye:num(profile.kalanSaniye),calisiyorMu:Boolean(profile.calisiyorMu),oylar:array(profile.oylar).slice(-500).map(person).filter(Boolean),liste:array(profile.liste).slice(0,500).map(person).filter(Boolean)};
        const entries=array(s.entries).slice(0,200).map(p=>({username:text(p.username||p.uniqueId),nickname:text(p.nickname||p.username),coins:num(p.coins||p.totalCoins),avatar:photo(p.username||p.uniqueId,p.avatar||p.profilePictureUrl)}));
        return {messages:[{type:'puanlamaState',state},{type:'giftState',entries},{type:'battleState',state:{giftAnimasyonTuru:text(s.battle?.giftAnimasyonTuru),giftAnimasyonHizi:num(s.battle?.giftAnimasyonHizi)||3}}]};
    }
    function videoURL(feed,value){
        if(typeof value!=='string'||!/^\/?assets\/backgrounds\/[A-Za-z0-9_.-]{1,160}\.mp4$/.test(value)||value.includes('..'))return null;
        const source=new URL(value.startsWith('/')?value:'/'+value,`http://127.0.0.1:${feed.port}`).href;
        const id=crypto.createHash('sha256').update(feed.game+'\0'+feed.channel+'\0'+source).digest('hex');
        if(!videos.has(id)){if(videos.size>=32)videos.delete(videos.keys().next().value);videos.set(id,{feed,source});}
        return '/widget/game-assets/'+id+'.mp4';
    }
    async function serveVideo(req,res,id,channel){
        const video=videos.get(id);if(!video||video.feed.channel!==clean(channel)||!current(video.feed))return reply(req,res,404,{});
        const controller=new AbortController();const cancel=()=>controller.abort();res.once?.('close',cancel);let timeout=setTimeout(cancel,5000);
        try{
            const headers={};const range=req.headers?.range;
            if(range){if(!/^bytes=\d*-\d*$/.test(range))return reply(req,res,416,{});headers.Range=range;}
            const response=await fetchImpl(video.source,{method:req.method,headers,redirect:'error',signal:controller.signal});
            clearTimeout(timeout);timeout=null;
            if(!current(video.feed)||![200,206,416].includes(response.status)){await response.body?.cancel();return reply(req,res,502,{});}
            const outgoing={'Content-Type':'video/mp4','Cache-Control':'private, max-age=86400','X-Content-Type-Options':'nosniff'};
            for(const key of ['content-length','content-range','accept-ranges','etag','last-modified'])if(response.headers.has(key))outgoing[key]=response.headers.get(key);
            res.writeHead(response.status,outgoing);
            if(req.method==='HEAD'||!response.body){await response.body?.cancel();res.end();return;}
            const {Readable,Transform}=require('node:stream');const {pipeline}=require('node:stream/promises');let bytes=0;
            const touch=()=>{clearTimeout(timeout);timeout=setTimeout(cancel,120000);};touch();
            const bound=new Transform({transform(chunk,_encoding,done){bytes+=chunk.length;touch();done(bytes>512*1024*1024?Error('Video response too large'):null,chunk);}});
            await pipeline(Readable.fromWeb(response.body),bound,res,{signal:controller.signal});
        }catch{if(!res.headersSent)reply(req,res,502,{});else res.destroy?.();}finally{clearTimeout(timeout);res.removeListener?.('close',cancel);}
    }
    function snapshot(game,mode,channel,{items=200}={}) {
        const spec=Object.hasOwn(specs,game)?specs[game]:null;
        if (!spec || !Object.hasOwn(spec.modes,mode)) return null;
        const owner=clean(getChannel());
        if (!owner || clean(channel)!==owner) return {online:false,entries:[],label:spec.modes[mode]};
        const feed=ensure(game,owner);
        const values=feed?.online ? (game==='lazer-kopru' ? [] : spec.rows(feed.values,mode,getSharedState?.())) : [];
        const count=Number.isInteger(items)?Math.max(1,Math.min(200,items)):200;
        const entries=(Array.isArray(values)?values:[]).slice(0,count).map((item,index)=>({
            id:String(item.id||item.username||index).slice(0,100),name:String(item.name||item.nickname||item.username||'').slice(0,80),
            value:Math.max(0,Math.min(1e12,Number(item.value)||0)),unit:String(item.unit||'').slice(0,24),avatar:feed?imageURL(feed,item.avatar):''
        }));
        return {online:Boolean(feed?.online),entries,label:spec.modes[mode],updatedAt:feed?.updatedAt||0,...(feed?.online&&spec.document?{native:nativeState(feed,game)}:{})};
    }
    const reply=(req,res,status,value,type='application/json; charset=utf-8')=>{
        const data=Buffer.isBuffer(value)?value:Buffer.from(typeof value==='string'?value:JSON.stringify(value));
        res.writeHead(status,{'Content-Type':type,'Content-Length':data.length,'Cache-Control':status===200&&type.startsWith('image/')?'private, max-age=300':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
        res.end(req.method==='HEAD'?undefined:data);
    };
    async function serveImage(req,res,id,channel) {
        const image=images.get(id);
        if (!image || image.feed.channel!==clean(channel) || !current(image.feed)) return reply(req,res,404,{});
        const saved=imageBytes.get(id);
        if(saved&&Date.now()-saved.at<300000)return reply(req,res,200,saved.bytes,saved.type);
        try {
            image.pending ||= (async()=>{
                const response=await fetchImpl(image.source,{redirect:'error',signal:AbortSignal.timeout(5000)});
                if(!response.ok){await response.body?.cancel();throw Error('Portrait unavailable');}
                const bytes=await boundedBody(response,2*1024*1024);
                const type=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))?'image/png':
                    bytes[0]===255&&bytes[1]===216&&bytes[2]===255?'image/jpeg':
                    bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='WEBP'?'image/webp':null;
                if(!type)throw Error('Invalid portrait');
                if(!current(image.feed))throw Error('Portrait session changed');
                const old=imageBytes.get(id);if(old){imageByteCount-=old.bytes.length;imageBytes.delete(id);}
                while(imageByteCount+bytes.length>32*1024*1024&&imageBytes.size){const key=imageBytes.keys().next().value;imageByteCount-=imageBytes.get(key).bytes.length;imageBytes.delete(key);}
                const result={bytes,type,at:Date.now()};imageBytes.set(id,result);imageByteCount+=bytes.length;return result;
            })().finally(()=>{image.pending=null;});
            const result=await image.pending;
            if(!current(image.feed))return reply(req,res,404,{});
            reply(req,res,200,result.bytes,result.type);
        } catch { if(saved&&current(image.feed))reply(req,res,200,saved.bytes,saved.type);else reply(req,res,502,{}); }
    }
    function handleRequest(req,res,url,channel) {
        const avatar=/^\/widget\/gift-assets\/gameavatar-([a-f0-9]{64})\.png$/.exec(url.pathname);
        const video=/^\/widget\/game-assets\/([a-f0-9]{64})\.mp4$/.exec(url.pathname);
        const doc=['/widget-overlay.html','/widget/overlay','/widget/overlay.html'].includes(url.pathname)&&url.searchParams.get('type')==='game';
        const state=['/widget/state','/api/widget/state'].includes(url.pathname)&&url.searchParams.get('type')==='game';
        const listing=url.pathname==='/api/widget/game-links';
        if(!avatar&&!video&&!doc&&!state&&!listing)return false;
        if(!['GET','HEAD'].includes(req.method)){reply(req,res,405,{});return true;}
        if(avatar){void serveImage(req,res,avatar[1],channel);return true;}
        if(video){void serveVideo(req,res,video[1],channel);return true;}
        const game=url.searchParams.get('game'),spec=Object.hasOwn(specs,game)?specs[game]:null;
        if(!spec){reply(req,res,404,{});return true;}
        if(listing){reply(req,res,200,links(game));return true;}
        const mode=url.searchParams.get('mode')||Object.keys(spec.modes)[0];
        if(!Object.hasOwn(spec.modes,mode)){reply(req,res,400,{});return true;}
        if(state){reply(req,res,200,snapshot(game,mode,channel,{items:Number(url.searchParams.get('items'))||200}));return true;}
        res.setHeader('Content-Security-Policy',"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; media-src 'self' data:; base-uri 'none'; object-src 'none'");
        reply(req,res,200,spec.document?require('./native-game-widget.cjs').nativeDocument(game,mode,url.searchParams.get('view')):document,'text/html; charset=utf-8'); return true;
    }
    return {links,snapshot,handleRequest,close(){for(const feed of [...feeds.values()])reset(feed);images.clear();imageBytes.clear();videos.clear();imageByteCount=0;}};
}

async function boundedBody(response,limit) {
    const chunks=[];let bytes=0;
    try {for await(const chunk of response.body){bytes+=chunk.length;if(bytes>limit)throw new Error('Response limit');chunks.push(Buffer.from(chunk));}}
    catch(error){await response.body?.cancel().catch(()=>{});throw error;}
    return Buffer.concat(chunks);
}
module.exports={createGameWidgetHost};
function array(value){return Array.isArray(value)?value:[];}
