import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {createGiftNormalizer}=require('./runtime/gift-normalizer.cjs');
const {createGameLiveClient}=require('./runtime/game-live-client.cjs');
// Reuse the verified counter without loading portraits or retaining sender identities.
const normalize=createGiftNormalizer({readProfile:user=>({username:user?.uniqueId||user?.unique_id||user?.username||''}),portraitCandidates:()=>[]});
const integer=(n,min,max,fallback)=>Number.isSafeInteger(Number(n))?Math.max(min,Math.min(max,Number(n))):fallback;
export function createGiftBar({saved={},persist=()=>{},clientFactory=createGameLiveClient,env=process.env}={}){
  let target=integer(saved.target,1,1000000,100),total=0,revision=0,client,run=0,pending,desired=false,retry;
  let status='disconnected',message='Hediye çubuğu için yayın hesabına bağlan.',roomId='';
  let username=String(env.LASER_LAUNCH_USERNAME||'').replace(/^@/,'');let waiting=[];
  const rows=new Map(),seen=new Map();
  const available=Boolean(env.MNG_SHARED_LIVE_URL&&env.MNG_SHARED_LIVE_TOKEN);
  function state(){return {schemaVersion:1,type:'laserGiftBar',revision,target,total,percent:Math.min(100,total/target*100),gifts:[...rows.values()].map(row=>({...row,image:'/widget/gift-assets/'+row.giftId+'.png'}))};}
  function control(){return {available,status,message,username,...state()};}
  function receive(payload,{room=roomId,isDelta=false}={}){
    const event=normalize(payload,{roomId:room,isDelta});
    if(!event||!/^\d{1,20}$/.test(event.giftId))return false;
    const keys=event.streakId?[event.streakId]:(event.eventAliases||[event.eventId]);
    const previous=Math.max(0,...keys.map(key=>seen.get(key)||0));
    const delta=event.streakId?event.repeatCount-previous:previous?0:event.repeatCount;
    if(delta<=0){for(const key of keys)if(!seen.has(key)&&seen.size<50000)seen.set(key,previous);return false;}
    if(seen.size+keys.filter(key=>!seen.has(key)).length>50000){status='error';message='Hediye sayacı kapasitesine ulaşıldı. Yeni yayın bekleniyor.';return false;}
    if(!rows.has(event.giftId)&&rows.size>=64)return false;
    if(total+delta>Number.MAX_SAFE_INTEGER)return false;
    keys.forEach(key=>seen.set(key,event.repeatCount));
    const row=rows.get(event.giftId)||{giftId:event.giftId,name:String(event.giftName||'Hediye').replace(/[\p{Cc}\p{Cf}]/gu,'').slice(0,64),count:0};
    row.count+=delta;rows.set(event.giftId,row);total+=delta;revision++;return true;
  }
  function stop(){run++;desired=false;clearTimeout(retry);client?.disconnect();client=undefined;pending=undefined;waiting=[];status='disconnected';message='Hediye bağlantısı kapalı.';}
  function connect(value=username){
    const name=String(value).trim().replace(/^@/,'').toLowerCase();
    if(!/^[a-z0-9_.]{2,32}$/.test(name))return Promise.resolve({ok:false,message:'Geçerli bir kullanıcı adı yaz.'});
    if(!available)return Promise.resolve({ok:false,message:'Hediye bağlantısı için oyunu güncel Launcher’dan aç.'});
    if(pending&&name===username)return pending;
    if(status==='connected'&&name===username)return Promise.resolve({ok:true});
    stop();username=name;desired=true;const generation=run;status='connecting';message='Yayın bağlantısı kuruluyor…';
    const connection=client=clientFactory(name,{url:env.MNG_SHARED_LIVE_URL,token:env.MNG_SHARED_LIVE_TOKEN});
    const dropped=()=>{if(generation!==run||!desired)return;clearTimeout(retry);connection.disconnect();status='disconnected';message='Bağlantı kesildi; yeniden bağlanılıyor…';retry=setTimeout(()=>{if(generation===run&&desired)void connect(name);},5000);retry.unref?.();};
    connection.on('gift',payload=>{if(generation!==run)return;if(status==='connected')receive(payload);else if(status==='connecting'&&waiting.length<1000)waiting.push(payload);});
    for(const event of ['disconnected','streamEnd','error'])connection.on(event,dropped);
    pending=connection.connect().then(result=>{
      if(generation!==run)return {ok:false};
      const room=String(result.roomId||'');
      if(!/^\d{1,32}$/.test(room))throw Error('Yayın odası doğrulanamadı.');
      if(roomId&&roomId!==room){rows.clear();seen.clear();total=0;revision++;}roomId=room;
      status='connected';message='Yayın bağlı. Hediyeler yalnız ayrı hediye çubuğuna gider.';for(const payload of waiting)receive(payload);waiting=[];return {ok:true};
    }).catch(()=>{if(generation===run){status='disconnected';message='Yayın bağlantısı kurulamadı. Yeniden denenecek.';dropped();}return {ok:false,message};}).finally(()=>{if(generation===run)pending=undefined;});
    return pending;
  }
  return {state,control,receive,connect,disconnect:stop,close:stop,
    setTarget(value){const next=integer(value,1,1000000,0);if(!next)return {ok:false};try{persist({schema:1,target:next});}catch{return {ok:false};}target=next;revision++;return {ok:true};},
    reset(){rows.clear();total=0;revision++;return {ok:true};}
  };
}
