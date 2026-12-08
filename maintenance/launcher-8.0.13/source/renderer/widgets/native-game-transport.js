(()=>{
 'use strict';
 const params=new URLSearchParams(location.search),prefix=location.pathname.match(/^\/overlays\/[A-Za-z0-9_-]{43}(?=\/)/)?.[0]||'';
 const query=new URLSearchParams({type:'game',game:params.get('game')||'',mode:params.get('mode')||''});
 for(const key of ['key','channel'])if(params.has(key))query.set(key,params.get(key));
 const abort=new AbortController(),listeners=new Set(),stateListeners=new Set(),previous=new Map();
 let timer,failures=0,lastState,voteOwner='',votes=new Map();
 function image(value){
  if(typeof value!=='string'||!(/^\/widget\/gift-assets\/[a-zA-Z0-9_-]+\.(?:png|webp|jpe?g|gif)$/.test(value)||/^\/widget\/game-assets\/[a-f0-9]{64}\.mp4$/.test(value)))return '';
  return prefix+value+(params.has('key')?'?key='+encodeURIComponent(params.get('key')):'');
 }
 function subscribe(fn){listeners.add(fn);if(lastState)dispatch(lastState,true);}
 function subscribeState(fn){stateListeners.add(fn);if(lastState)fn(lastState);}
 function dispatch(state,force=false){
  for(const fn of stateListeners)fn(state);
  for(const message of state.native?.messages||[]){
   const key=message.type,signature=JSON.stringify(message);
   if(!force&&previous.get(key)===signature)continue;
   if(key==='puanlamaState'){
    const owner=message.state?.gosterilenKullanici?.uniqueId||'',next=new Map((message.state?.oylar||[]).map(oy=>[oy.uniqueId,oy]));
    if(!force&&owner&&voteOwner===owner)for(const [id,oy]of next)if(!votes.has(id)||votes.get(id).puan!==oy.puan)for(const fn of listeners)fn({type:'puanlamaYeniOy',oy});
    voteOwner=owner;votes=next;
   }
   previous.set(key,signature);for(const fn of listeners)fn(message);
  }
 }
 async function poll(){
  try{
   const response=await fetch(prefix+'/api/widget/state?'+query,{cache:'no-store',signal:abort.signal});
   if(!response.ok)throw Error('Widget unavailable');
   const state=await response.json();if(abort.signal.aborted)return;
   if(!state.online){document.body.style.visibility='hidden';previous.clear();lastState=null;voteOwner='';votes.clear();}
   else{document.body.style.visibility='';lastState=state;dispatch(state);}
   failures=0;
  }catch{if(++failures>=2){document.body.style.visibility='hidden';previous.clear();lastState=null;voteOwner='';votes.clear();}}
  finally{if(!abort.signal.aborted)timer=setTimeout(poll,failures?Math.min(10000,500*2**failures):window.TikMnGWidgetTransport?.changesSupported?0:1000);}
 }
 window.TikMnGNative={image,subscribe,subscribeState};
 window.addEventListener('pagehide',()=>{abort.abort();clearTimeout(timer);listeners.clear();stateListeners.clear();},{once:true});
 window.addEventListener('DOMContentLoaded',()=>{document.body.style.visibility='hidden';poll();},{once:true});
})();
