(() => {
 const byId=id=>document.getElementById(id),panel=byId('splitWidgetPanel');
 if(!panel)return;
 const selects={left:byId('splitLeftSelect'),right:byId('splitRightSelect')};
 let catalog=[],saved={},urls={},dirty=false,liveBar={};
 const tell=message=>{byId('splitStatus').textContent=message;};
 byId('splitChooseBackground')?.addEventListener('click',()=>window.arkaPlanPaneliAc?.());
 function picture(side){const gift=catalog.find(g=>String(g.id)===selects[side].value);const image=byId(side==='left'?'splitLeftGift':'splitRightGift');image.src=gift?.image||'';image.hidden=!gift?.image;}
 for(const side of ['left','right']){
  const row=byId(side+'QuickGiftRow');if(!row)continue;
  row.hidden=true;
 }
 async function load(){
  try {
   const responses=await Promise.all([fetch('/api/gift-catalog'),fetch('/api/bar-config')]);
   if(responses.some(r=>!r.ok))throw Error('Hediye ayarları yüklenemedi.');
   catalog=await responses[0].json();saved=await responses[1].json();saved=saved.config||saved;
   for(const side of ['left','right']){
    selects[side].replaceChildren(...catalog.map(g=>{const option=document.createElement('option');option.value=String(g.id);option.textContent=g.name||g.id;return option;}));
    selects[side].value=String(saved[side]?.giftId||saved[side]?.id||(side==='left'?'5655':'5269'));picture(side);
   }
   tell('Hediye adetleri fotoğraflardan bağımsızdır.');
  } catch(e){tell(e.message);}
 }
 async function links(){
  try{
   const response=await fetch('/api/launcher-widget-links?game=vs',{cache:'no-store',signal:AbortSignal.timeout(6000)});
   if(!response.ok)throw Error('HTTPS yayın bağlantısı henüz hazır değil.');
   const data=await response.json();if(!data.ready||!data.links?.vs)throw Error('HTTPS yayın bağlantısı henüz hazır değil.');
   for(const view of ['profiles','bar']){const url=new URL(data.links.vs);if(url.protocol!=='https:')throw Error('Güvenli yayın bağlantısı gerekli.');url.searchParams.set('view',view);urls[view]=url.href;byId(view==='profiles'?'splitProfilesUrl':'splitBarUrl').value=url.href;}
  }catch{for(const id of ['splitProfilesUrl','splitBarUrl'])byId(id).placeholder='Launcher içinden yayın bağlantısını hazırlayın';}
 }
 for(const side of ['left','right'])selects[side].addEventListener('change',()=>{dirty=true;picture(side);});
 byId('splitSaveGifts').addEventListener('click',async()=>{
  try{
   if(selects.left.value===selects.right.value)throw Error('İki tarafa farklı hediyeler seç.');
   const response=await fetch('/api/bar-config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({left:{giftId:selects.left.value},right:{giftId:selects.right.value}})});
   const value=await response.json();if(!response.ok||value.ok===false)throw Error(value.error||value.message||value.reason||'Hediyeler kaydedilemedi.');
   dirty=false;tell('Hediyeler kaydedildi.');
  }catch(e){tell(e.message);}
 });
 byId('splitResetTimer').addEventListener('click',()=>{
  if(typeof liveSocket==='undefined'||liveSocket.readyState!==WebSocket.OPEN){tell('Oyun bağlantısı hazır değil.');return;}
  liveSocket.send(JSON.stringify({type:'battle-reset-timer',duration:Number(byId('duration')?.value)||60}));tell('Süre sıfırlandı; bar adetleri korundu.');
 });
 for(const button of panel.querySelectorAll('[data-copy-split]'))button.addEventListener('click',async()=>{
  const view=button.dataset.copySplit;if(!urls[view])await links();
  if(!urls[view]){tell('Yayın bağlantısını Launcher içinden hazırlayın.');return;}
  try{await navigator.clipboard.writeText(urls[view]);tell('Bağlantı kopyalandı.');}catch{const input=byId(view==='profiles'?'splitProfilesUrl':'splitBarUrl');input.focus();input.select();tell('Bağlantıyı kopyalayabilirsiniz.');}
 });
 let boundSocket;
 function bind(){
  if(typeof liveSocket==='undefined'||!liveSocket||boundSocket===liveSocket)return;
  boundSocket=liveSocket;boundSocket.addEventListener('message',event=>{let value;try{value=JSON.parse(event.data);}catch{return;}
   if(value.type!=='barState')return;liveBar=value.state||{};
  });
  if(boundSocket.readyState===1)boundSocket.send(JSON.stringify({type:'requestState'}));
 }
 load();links();bind();const timer=setInterval(()=>{links();bind();},15000);const bindTimer=setInterval(bind,1000);window.addEventListener('pagehide',()=>{clearInterval(timer);clearInterval(bindTimer);},{once:true});
})();
