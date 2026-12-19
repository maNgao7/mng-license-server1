(() => {
 if(typeof isPuanlamaModu!=='undefined'&&isPuanlamaModu)return;
 const byId=id=>document.getElementById(id);
 document.body.classList.add('split-profile-control');
 const toolbar=document.createElement('div');toolbar.className='vs-source-tools';
 for(const id of ['bgPickerBtn','giftAnimBtn']){const button=byId(id);if(button)toolbar.appendChild(button);}
 byId('splitWidgetPanel')?.prepend(toolbar);
 let battle={},phase='idle',activeSide='',boundSocket,renderTimer,signature='',durationDirty=false,activeFilter='all';
 byId('duration')?.addEventListener('input',()=>durationDirty=true);
 byId('durationPreset')?.addEventListener('change',()=>durationDirty=true);
 document.querySelector('.start-button')?.addEventListener('click',()=>durationDirty=false);
 const viewers=new Map(),knownSelections=new Map(),profilePool=new Map();
 const dialog=document.createElement('dialog');dialog.id='vsProfilePicker';
 dialog.setAttribute('aria-labelledby','vsProfilePickerTitle');
 dialog.innerHTML='<header><h2 id="vsProfilePickerTitle"></h2><button type="button" data-close aria-label="Profil panelini kapat">×</button></header><div class="vs-picker-filters" role="tablist" aria-label="Profil kaynakları"><button type="button" role="tab" data-profile-filter="all" aria-selected="true">Tümü</button><button type="button" role="tab" data-profile-filter="gifted" aria-selected="false">Hediye atanlar</button><button type="button" role="tab" data-profile-filter="commented" aria-selected="false">Yazanlar</button><button type="button" role="tab" data-profile-filter="liked" aria-selected="false">Beğenenler</button><button type="button" role="tab" data-profile-filter="followed" aria-selected="false">Takip edenler</button><button type="button" role="tab" data-profile-filter="entered" aria-selected="false">Katılanlar</button></div><p class="vs-picker-empty">Yayında etkileşime giren profiller burada görünür.</p><div class="vs-picker-grid"></div><button type="button" class="vs-picker-more" hidden>Daha fazla göster</button>';
 document.body.appendChild(dialog);
 const grid=dialog.querySelector('.vs-picker-grid'),empty=dialog.querySelector('.vs-picker-empty'),more=dialog.querySelector('.vs-picker-more');
 let limit=80,refreshCycle=0;const refreshed=new Set();
 const editable=()=>phase==='idle'||phase==='finished';
 const selected=side=>!!battle[side+'PhotoUrl']||!!battle[side+'PhotoUser']||!!battle[side+'Link']||!!(battle[side+'Username']&&!/^OYUNCU\s*[12]$/i.test(battle[side+'Username']));
 const send=message=>{if(typeof liveSocket==='undefined'||liveSocket?.readyState!==WebSocket.OPEN)return false;liveSocket.send(JSON.stringify(message));return true;};
 function close(){if(dialog.open)dialog.close();if(activeSide)byId(activeSide+'Ring')?.focus();activeSide='';}
 function people(){
  const rows=new Map(knownSelections);
  if(typeof seenChatters!=='undefined')for(const [id,value]of seenChatters)rows.set(id,{...value,id});
  for(const [id,value]of viewers)rows.set(id,{...rows.get(id),...value,id});
  for(const [id,value]of profilePool)rows.set(id,{...rows.get(id),...value,id});
  // Existing selections remain selectable; no extra or silent viewer is invented.
  for(const side of ['left','right'])if(selected(side)){
   const id=battle[side+'PhotoUser']||String(battle[side+'Username']||'').replace(/^@+/,'');
   if(id&&!rows.has(id))rows.set(id,{id,nickname:battle[side+'Username'],profilePictureUrl:battle[side+'PhotoUrl']||''});
  }
  return [...rows.values()];
 }
 function portrait(person){
  const source=String(person.profilePictureUrl||'');
  if(source.startsWith('data:image/'))return source;
  return '/api/image?highres=1&user='+encodeURIComponent(person.id)+(source?'&url='+encodeURIComponent(source):'')+'&picker='+refreshCycle;
 }
 function render(){
  for(const side of ['left','right']){
   const ring=byId(side+'Ring'),remove=byId(side+'ProfileRemove');
   ring.setAttribute('aria-disabled',String(!editable()));
   const hint=byId(side+'Placeholder');if(hint&&!selected(side))hint.textContent='Bir oyuncu seç';
   remove.hidden=!editable()||!selected(side);remove.disabled=!editable();
  }
  if(!editable()){close();return;}
  if(!dialog.open)return;
  const entries=people().filter(p=>activeFilter==='all'||p[activeFilter]===true),slice=entries.slice(0,limit),next=JSON.stringify([activeSide,activeFilter,limit,slice.map(p=>[p.id,p.nickname,p.profilePictureUrl,p.entered,p.commented,p.gifted,p.liked,p.followed])]);
  empty.hidden=entries.length>0;more.hidden=entries.length<=limit;
  if(next===signature)return;signature=next;
  grid.replaceChildren(...slice.map(person=>{
   const button=document.createElement('button');button.type='button';button.className='vs-picker-profile';button.dataset.profileId=person.id;
   button.setAttribute('aria-label',(person.nickname||person.id)+' profilini seç');
   const img=document.createElement('img');img.alt='';img.loading='lazy';
   const small=String(person.profilePictureUrl||'')||'/api/image?user='+encodeURIComponent(person.id);
   img.src=small;button.appendChild(img);
   if(typeof setNativePortrait==='function')setNativePortrait(img,person.id,portrait(person),small);
   else{const hd=new Image();hd.onload=()=>{if(hd.naturalWidth>=512&&hd.naturalHeight>=512)img.src=hd.src;};hd.src=portrait(person);}
   const label=document.createElement('span');label.textContent=person.nickname||person.id;button.appendChild(label);
   button.addEventListener('click',()=>{
    if(!activeSide||!editable())return;
    if(send({type:'battle-profile-select',side:activeSide,username:person.nickname||person.id,link:'https://www.tiktok.com/@'+encodeURIComponent(person.id),photoUser:person.id,photoUrl:person.profilePictureUrl||''}))close();
   });return button;
  }));
 }
 function open(side){
  if(!editable())return;
  activeSide=side;activeFilter='all';for(const tab of dialog.querySelectorAll('[data-profile-filter]'))tab.setAttribute('aria-selected',String(tab.dataset.profileFilter==='all'));limit=12;signature='';refreshed.clear();refreshCycle++; dialog.dataset.side=side;
  byId('vsProfilePickerTitle').textContent=side==='left'?'Sol profili seç':'Sağ profili seç';
  if(!dialog.open)dialog.showModal();render();
 }
 for(const side of ['left','right']){
  const ring=byId(side+'Ring');ring.tabIndex=0;ring.setAttribute('role','button');ring.setAttribute('aria-label',side==='left'?'Sol profili seç':'Sağ profili seç');
  ring.addEventListener('click',()=>open(side));
  ring.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();open(side);}});
  const remove=document.createElement('button');remove.type='button';remove.id=side+'ProfileRemove';remove.className='vs-profile-remove';remove.textContent='×';remove.hidden=true;
  remove.setAttribute('aria-label',side==='left'?'Sol profili kaldır':'Sağ profili kaldır');
  remove.addEventListener('keydown',event=>event.stopPropagation());
  remove.addEventListener('click',event=>{event.stopPropagation();if(editable())send({type:'battle-profile-remove',side});});
  ring.appendChild(remove);
 }
 dialog.querySelector('.vs-picker-filters').addEventListener('click',event=>{const tab=event.target.closest('[data-profile-filter]');if(!tab)return;activeFilter=tab.dataset.profileFilter;limit=12;for(const button of dialog.querySelectorAll('[data-profile-filter]'))button.setAttribute('aria-selected',String(button===tab));render();});
 dialog.querySelector('[data-close]').addEventListener('click',close);
 dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
 dialog.addEventListener('click',event=>{if(event.target===dialog){const rect=dialog.getBoundingClientRect();if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)close();}});
 more.addEventListener('click',()=>{limit+=12;render();});
 function receive(message){
  if(message.type==='battleState'){
   battle=message.state||{};
   for(const side of ['left','right'])if(selected(side)){
    const id=battle[side+'PhotoUser']||String(battle[side+'Username']||'').replace(/^@+/,'');
    if(id)knownSelections.set(id,{id,nickname:battle[side+'Username'],profilePictureUrl:battle[side+'PhotoUrl']||''});
   }
   while(knownSelections.size>20)knownSelections.delete(knownSelections.keys().next().value);
  }
  else if(message.type==='barState'){
   phase=message.state?.phase||'idle';
   if(!durationDirty&&Number.isFinite(message.state?.duration)&&document.activeElement!==byId('duration'))byId('duration').value=message.state.duration;
  }
  else if(message.type==='profilePool'){profilePool.clear();for(const p of message.entries||[])if(p.uniqueId)profilePool.set(p.uniqueId,p);}
  else if(message.type==='puanlamaViewers'){viewers.clear();for(const p of message.viewers||[])if(p.uniqueId)viewers.set(p.uniqueId,p);}
  else if(message.type==='viewersReset'){viewers.clear();knownSelections.clear();profilePool.clear();}
  else if(!['chat','gift','profileSelectionLocked'].includes(message.type))return;
  if(message.type==='profileSelectionLocked')close();
  clearTimeout(renderTimer);renderTimer=setTimeout(render,40);
 }
 function bind(){
  if(typeof liveSocket==='undefined'||!liveSocket||boundSocket===liveSocket)return;
  boundSocket=liveSocket;boundSocket.addEventListener('message',event=>{try{receive(JSON.parse(event.data));}catch{}});
  if(boundSocket.readyState===WebSocket.OPEN)boundSocket.send(JSON.stringify({type:'requestState'}));
 }
 bind();render();const timer=setInterval(bind,500);
 window.addEventListener('pagehide',()=>{clearInterval(timer);clearTimeout(renderTimer);},{once:true});
})();
