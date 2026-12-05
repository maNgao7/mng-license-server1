import {renderProfileView} from './profile-view.mjs';
import {mountSlotGiftPicker} from './slot-gift-picker.mjs';
import {renderGiftBar} from './gift-bar.mjs';
import {widgetLink} from './widget-links.mjs';
import * as engine from './core.mjs';
import {catalog} from './data.mjs';
import {peopleInGroup,profileGroups} from './people.mjs';
import {WinnerSound} from './winner-sound.mjs';
import {GiftFeedback} from './gift-feedback.mjs';
import {frameStyles,frameStyle,frameURL,frameVariables,motionMarkup,motionVisibility} from './frame-styles.mjs';
import {format,esc,icon,icons,clock,renderBoard,resultText,pop} from './view.mjs';
import {renderTop} from './top-view.mjs';
const $=id=>document.getElementById(id),key='tikmng-profile-contest-preview-v1';
const requestedRoom=new URLSearchParams(location.search).get('room');
let room=/^[a-f0-9-]{36}$/.test(requestedRoom||'')?requestedRoom:localStorage.getItem(key+':room');
if(!room){room=crypto.randomUUID();localStorage.setItem(key+':room',room);}
const endpoint='/api/sessions/'+room;
const winnerSound=new WinnerSound(room);
const giftFeedback=new GiftFeedback($('board').parentElement,catalog);
const stopMotionVisibility=motionVisibility();
window.addEventListener('pagehide',()=>{giftFeedback.close();stopMotionVisibility();});
let photoSlot=0,photoBusy=false,photoSignature='',timerMode='duration',durationDirty=false;
let giftDirty=false,giftSignature='';
let likesDirty=false,topLimitDirty=false,topChoicesSignature='';
let state=engine.createState([],catalog),profiles=[],selectedSlot=0,snapshot,version=-1,lastEvent,toastTimer,queue=Promise.resolve(),pendingCommands=0;
let epoch;const retiredEpochs=new Set();
let profileGroup=localStorage.getItem(key+':group');if(!profileGroups.includes(profileGroup))profileGroup='chat';
document.documentElement.dataset.pending='0';
const locked=()=>['running','paused'].includes(state.phase);
const giftInfo=id=>catalog.find(g=>g.id===id);
const localWidgetURL=new URL('widget-overlay.html?room='+room,location.href).href;
const widgetURL=()=>snapshot?.overlay?.ready?snapshot.overlay.publicBase+'/widget-overlay.html?room='+room:'';
function toast(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3500);}
function accept(value){
  if(!value?.state||value.room!==room)return;
  const previousUsername=snapshot?.lastUsername||snapshot?.live?.username||'';
  if(value.epoch&&value.epoch!==epoch){if(retiredEpochs.has(value.epoch))return;if(epoch)retiredEpochs.add(epoch);epoch=value.epoch;version=-1;lastEvent=undefined;}
  if(value.version<version)return;
  version=value.version;snapshot=value;state=value.state;profiles=value.profiles||[];selectedSlot=Math.min(selectedSlot,state.mode-1);
  render();
  winnerSound.update(value,!(value.widgetClients>0));
  giftFeedback.update(value,!(value.widgetClients>0));
  const event=state.activity[0];
  if(event&&event.id!==lastEvent){if(lastEvent!==undefined&&event.kind!=='gift')pop($('board'),event,catalog);lastEvent=event.id;}
  if(!$('live-user').matches(':focus')&&(!$('live-user').value||engine.normalizeUser($('live-user').value)===engine.normalizeUser(previousUsername)))$('live-user').value=value.lastUsername||value.live?.username||'';
}
function command(action,args={}){
  document.documentElement.dataset.pending=String(++pendingCommands);
  const request=queue.then(async()=>{
    const response=await fetch(endpoint+'/commands',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,args})});
    if(!response.ok)throw new Error('Yerel uygulamaya ulaşılamadı.');
    const data=await response.json();accept(data.snapshot);if(!data.result.ok)toast(data.result.reason);return data.result;
  }).finally(()=>{document.documentElement.dataset.pending=String(--pendingCommands);});
  queue=request.catch(error=>{toast(error.message);});return request.catch(()=>({ok:false,reason:'Yerel bağlantı kesildi.'}));
}
function renderTimer(){
  $('clock').textContent=clock(state);
  $('profiles-preview-clock').querySelector('strong').textContent=clock(state);
  renderGiftBar($('bar-preview-content'),state,catalog);
  const labels={idle:'Hazır',running:'Yarışma sürüyor',paused:'Duraklatıldı',finished:'Tur bitti'};
  $('phase').textContent=labels[state.phase];$('phase').className='phase '+state.phase;
  const seconds=locked()?Math.ceil(engine.remaining(state)/1000):state.duration;
  $('quick-duration-label').textContent=locked()?'Kalan süre':'Tur süresi';
  if(!durationDirty&&!$('quick-duration-form').contains(document.activeElement)){$('quick-minutes').value=Math.floor(seconds/60);$('quick-seconds').value=seconds%60;}
  for(const button of document.querySelectorAll('[data-duration]')){const active=!locked()&&Number(button.dataset.duration)===state.duration;button.classList.toggle('active',active);button.setAttribute('aria-pressed',String(active));}
  if($('timer-dialog').open)$('timer-live-status').textContent=(locked()?'Kalan süre · ':'Tur süresi · ')+clock(state);
}
function peopleRows(query){
  const source='live',found=peopleInGroup(profiles,source,profileGroup,query);
  return {found,html:found.length?found.map(p=>{
    const slot=state.slots.slice(0,state.mode).indexOf(p.id);
    const gift=giftInfo(p.lastGiftId),detail=profileGroup==='gift'?(gift?.name||p.lastGiftName||'Hediye')+' · '+format(p.giftCount)+'×':'';
    const hd=Math.min(p.imageWidth||0,p.imageHeight||0)>=512,loading=['loading','queued'].includes(p.imageStatus);
    return `<button class='viewer-row' data-person='${esc(p.id)}' draggable='${!locked()}' title='${selectedSlot+1}. çerçeveye yerleştir' ${locked()?'disabled':''}><span class='viewer-photo'><span class='viewer-initial'>${esc(p.name.slice(0,1))}</span>${p.image?`<img src='${esc(p.image)}' alt='' loading='eager' decoding='async'>`:''}</span><span class='viewer-copy'><strong>${esc(p.name)}</strong><small>@${esc(p.id)}</small><span class='viewer-detail' aria-label='${profileGroup==='chat'?'Mesaj atan':profileGroup==='like'?'Beğenen':'Hediye atan'}'>${profileGroup==='gift'&&gift?`<img class='last-gift' src='${esc(gift.image)}' alt='${esc(gift.name)}'>`:icon(profileGroup==='chat'?'message-circle':profileGroup==='gift'?'gift':'heart')}${detail?`<span>${esc(detail)}</span>`:''}</span></span>${p.source==='live'?`<span class='portrait-quality ${hd?'ready':loading?'loading':''}' title='${hd?'Yüksek çözünürlüklü fotoğraf hazır':loading?'Orijinal fotoğraf hazırlanıyor':'Yüksek çözünürlüklü kaynak henüz alınamadı'}'>${hd?'HD':icon(loading?'loader-circle':'image')}</span>`:''}${slot>=0?`<span class='assigned-badge' style='--slot-color:${engine.SLOT_COLORS[slot]}'>${slot+1}</span>`:icon('arrow-up-right')}</button>`;
  }).join(''):`<div class='no-results'>${query.trim()?'Eşleşen profil yok':profileGroup==='chat'?'Yayından mesaj bekleniyor':profileGroup==='gift'?'Yayından hediye bekleniyor':'Yayından beğeni bekleniyor'}</div>`};
}
let boardSignature='',audienceSignature='',pickerSignature='';
function updatePeople(root,html){
  const template=document.createElement('template');template.innerHTML=html;
  const existing=new Map([...root.querySelectorAll('[data-person]')].map(row=>[row.dataset.person,row]));
  const next=[...template.content.children].map(row=>{
    const old=existing.get(row.dataset.person);if(!old)return row;
    if(old.outerHTML===row.outerHTML)return old;
    const oldImage=old.querySelector('.viewer-photo img'),newImage=row.querySelector('.viewer-photo img');
    if(oldImage&&newImage&&oldImage.getAttribute('src')===newImage.getAttribute('src'))newImage.replaceWith(oldImage);
    return row;
  });
  root.replaceChildren(...next);
}
function prepareVisiblePortraits(){const ids=peopleRows($('picker-search').value).found.slice(0,12).map(p=>p.id);if(ids.length)void command('portraits',{ids});}
function renderProfiles(){
  const boardKey=JSON.stringify([state.scoringMode,selectedSlot,state.frameStyle,state.mode,state.phase,state.winners,state.totals||engine.scores(state),state.slots.map(id=>{const p=profiles.find(p=>p.id===id);return [id,p?.image,p?.name,p?.username];})]);
  if(boardKey!==boardSignature){renderBoard($('board'),state,profiles,selectedSlot);boardSignature=boardKey;}
  $('slot-picker').innerHTML=Array.from({length:state.mode},(_,i)=>`<button data-pick='${i}' class='${i===selectedSlot?'active':''}' aria-label='${i+1}. çerçeve' aria-pressed='${i===selectedSlot}' ${locked()?'disabled':''}>${i+1}</button>`).join('');
  const common=JSON.stringify([snapshot?.source,profileGroup,selectedSlot,state.mode,locked(),state.slots,profiles.map(p=>[p.id,p.name,p.image,p.imageWidth,p.imageStatus,p.source,!!p.chatCount,!!p.likeCount,p.giftCount,p.lastGiftId,p.lastGiftName])]);
  const audienceKey=common+$('viewer-search').value,pickerKey=common+$('picker-search').value;
  if(audienceKey!==audienceSignature){const list=peopleRows($('viewer-search').value);updatePeople($('audience-list'),list.html);$('audience-count').textContent=list.found.length+' profil';audienceSignature=audienceKey;}
  if(pickerKey!==pickerSignature){updatePeople($('profile-picker-list'),peopleRows($('picker-search').value).html);pickerSignature=pickerKey;}
  $('picker-title').textContent=(selectedSlot+1)+'. çerçeve · İzleyici seç';
  for(const button of document.querySelectorAll('[data-profile-group]')){const active=button.dataset.profileGroup===profileGroup;button.classList.toggle('active',active);button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;}
  for(const label of document.querySelectorAll('[data-group-count]'))label.textContent=peopleInGroup(profiles,'live',label.dataset.groupCount).length;
  $('audience-source').textContent=profileGroup==='chat'?'Mesaj atanlar':profileGroup==='gift'?'Hediye atanlar':'Beğenenler';
}
function renderActivity(){
  $('activity-count').textContent=state.activity.length+' olay';
  $('activity').innerHTML=state.activity.length?state.activity.map(entry=>{
    const gift=giftInfo(entry.giftId),person=profiles.find(p=>p.id===state.slots[entry.slot]);
    return `<div class='activity-item'><span class='event-icon'>${gift?`<img src='${gift.image}' alt=''>`:icon(entry.kind==='gift'?'gift':entry.moved?'arrow-right-left':'message-circle')}</span><div class='event-copy'><strong>@${esc(entry.user)}</strong><div>${entry.kind==='gift'?esc(gift?.name||entry.giftName||'Hediye')+' ×'+format(entry.repeat):entry.moved?'Tercih '+(entry.previous+1)+' → '+(entry.slot+1):entry.kind==='like'?'Beğeni':'Profil seçimi'}${entry.source==='test'?' · TEST':''}</div></div><span class='event-slot' style='--slot-color:${engine.SLOT_COLORS[entry.slot]}'>${entry.slot+1} · ${esc(person?.name||'')}</span><span class='event-points'>${entry.moved?'Taşındı':'+'+format(entry.points)}</span></div>`;
  }).join(''):`<div class='empty-line'>${icon('message-circle')}<span>Henüz etkileşim yok</span></div>`;
}
function renderLive(){
  const live=snapshot?.live||{},labels={connected:'Bağlı',connecting:'Bağlanıyor',waiting:'Yayın bekleniyor',error:'Bağlantı sorunu',disconnected:'Bağlı değil'};
  $('live-status').textContent=labels[live.status]||'Hazırlanıyor';$('live-status').className='live-state '+(live.status||'');
  $('live-message').textContent=live.message||'Yayıncı hesabı bekleniyor.';
  $('disconnect-live').disabled=!['connected','connecting','waiting','error'].includes(live.status);
  $('connect-live').disabled=live.status==='connecting';
  $('live-viewers').textContent=snapshot?.viewerCount?format(snapshot.viewerCount)+' izleyici':'';
  const publicURL=widgetURL();$('widget-url').value=publicURL||localWidgetURL;$('widget-link').href=publicURL||localWidgetURL;
  $('widget-label').textContent=publicURL?'HTTPS widget':'Yerel widget';
  $('prepare-widget').disabled=!!snapshot?.overlay?.ready||snapshot?.overlay?.status==='connecting';
  $('widget-status').textContent=snapshot?.overlay?.message||'';
  const topURL=new URL(publicURL||localWidgetURL);topURL.searchParams.set('view','top');
  $('top-widget-url').value=topURL.href;$('top-widget-link').href=topURL.href;
  for(const view of ['profiles','bar']){
    const url=widgetLink(publicURL||localWidgetURL,room,view);
    $(view+'-widget-url').value=url;$(view+'-widget-link').href=url;
    $(view+'-widget-preview').dataset.sourceUrl=url;
  }
}
function renderGiftSettings(){
  $('scoring-mode').value=state.scoringMode||'normal';$('scoring-mode').disabled=locked()||!snapshot;
  document.querySelector('.engagement-settings').hidden=engine.giftCountMode(state);
  const signature=JSON.stringify([state.mode,state.slotGifts,locked()]);
  if(!giftDirty&&signature!==giftSignature){
    giftSignature=signature;
    $('slot-gift-settings').innerHTML=Array.from({length:4},(_,i)=>{
      const id=state.slotGifts?.[i],gift=giftInfo(id);
      return `<div class="slot-gift-setting" data-slot-active="${i<state.mode}"><span>${i+1}. slot${i>=state.mode?' · bu modda gizli':''}</span><button type="button" class="slot-gift-choice" data-open-gift-slot="${i}" ${locked()?'disabled':''}><img data-gift-image="${i}" src="${esc(gift?.image||'')}" alt="" ${gift?'':'hidden'}><span><strong data-gift-name="${i}">${esc(gift?.name||'Hediye seç')}</strong><small data-gift-coins="${i}">${gift?format(gift.coins)+' coin':'Görselli katalogdan seç'}</small></span><b>Değiştir ↗</b></button><select data-slot-gift="${i}" aria-label="${i+1}. slot hediyesi" hidden ${locked()?'disabled':''}><option value="">Hediye seçilmedi</option>${catalog.map(g=>`<option value="${esc(g.id)}" ${id===g.id?'selected':''}>${esc(g.name)} · ${esc(g.id)}</option>`).join('')}</select></div>`;
    }).join('');
  }
  $('gift-bar-form').querySelector('button[type="submit"]').disabled=locked()||!snapshot;
  $('gift-bar-form').querySelector('button[type="submit"]').textContent=engine.giftCountMode(state)?'Hediyeleri kaydet':'Kaydet ve hediye adedini aç';
}
const slotGiftPicker=mountSlotGiftPicker({catalog,onPick(slot,id){
 const select=document.querySelector('[data-slot-gift="'+slot+'"]');if(!select||select.disabled)return;
 select.value=id;select.dispatchEvent(new Event('change',{bubbles:true}));
}});
$('slot-gift-settings').addEventListener('click',event=>{const button=event.target.closest('[data-open-gift-slot]');if(button&&!button.disabled){const slot=Number(button.dataset.openGiftSlot);slotGiftPicker.open(slot,document.querySelector('[data-slot-gift="'+slot+'"]').value);}});
$('slot-gift-settings').addEventListener('change',event=>{
  const select=event.target.closest('[data-slot-gift]');if(!select)return;giftDirty=true;
  const gift=giftInfo(select.value),image=document.querySelector('[data-gift-image="'+select.dataset.slotGift+'"]');image.hidden=!gift;if(gift)image.src=gift.image;
  document.querySelector('[data-gift-name="'+select.dataset.slotGift+'"]').textContent=gift?.name||'Hediye seç';
  document.querySelector('[data-gift-coins="'+select.dataset.slotGift+'"]').textContent=gift?format(gift.coins)+' coin':'Görselli katalogdan seç';
  $('gift-bar-status').textContent='Kaydedilmemiş değişiklikler';
});
$('gift-bar-form').addEventListener('submit',async event=>{
  event.preventDefault();const giftIds=[...document.querySelectorAll('[data-slot-gift]')].map(select=>select.value||null);
  const result=await command('gift-settings',{giftIds,activate:true});$('gift-bar-status').textContent=result.ok?'Hediyeler kaydedildi · Hediye adedi açık':result.reason;
  if(result.ok){giftDirty=false;giftSignature='';renderGiftSettings();}
});
$('scoring-mode').addEventListener('change',async()=>{const result=await command('scoring-mode',{mode:$('scoring-mode').value});if(result.ok)toast('Sayım modu kaydedildi. Yeni modun adetleri sıfırdan başlar.');});
$('timer-reset-button').addEventListener('click',()=>void command('timer-reset'));
for(const view of ['profiles','bar']){
  $(view+'-widget-url').addEventListener('click',event=>event.target.select());
  $('copy-'+view+'-widget').addEventListener('click',async()=>{
    const field=$(view+'-widget-url');try{await navigator.clipboard.writeText(field.value);toast('Bağlantı kopyalandı');}catch{field.select();toast('Bağlantı alanını seçip kopyalayabilirsin.');}
  });
}
function renderEngagement(){
  const settings=snapshot?.engagement||{likesPerFps:100,fpsPerReward:1};
  if(!likesDirty&&!$('like-settings-form').contains(document.activeElement)){
    $('likes-per-fps').value=settings.likesPerFps;$('fps-per-reward').value=settings.fpsPerReward;
  }
  $('likes-summary').textContent=format(settings.likesPerFps)+' beğeni → '+format(settings.fpsPerReward)+' FPS';
  $('like-settings-form').querySelector('button').disabled=!snapshot;
}
function renderTopPanel(){
  const top=snapshot?.top||{rows:[],limit:10};
  renderTop($('top-list'),top,{editable:true});
  if(!topLimitDirty&&!$('top-limit').matches(':focus'))$('top-limit').value=top.limit;
  const choices=new Map(top.rows.map(row=>[row.id,row]));
  for(const p of profiles)if(p.source==='live')choices.set(p.id,p);
  const rows=[...choices.values()],signature=JSON.stringify(rows.map(p=>[p.id,p.name,p.username]));
  if(signature!==topChoicesSignature){
    const previous=$('top-person').value;
    $('top-person').innerHTML='<option value="">Profil seç</option>'+rows.map(p=>`<option value="${esc(p.id)}">${esc(p.name||p.username||p.id)} · @${esc(p.username||p.id)}</option>`).join('');
    if(choices.has(previous))$('top-person').value=previous;
    topChoicesSignature=signature;
  }
  $('top-add-form').querySelector('button').disabled=!snapshot||!rows.length;
  $('top-limit-form').querySelector('button').disabled=!snapshot;
  $('top-reset').disabled=!top.rows.length;
}
for(const id of ['likes-per-fps','fps-per-reward'])$(id).addEventListener('input',()=>likesDirty=true);
$('like-settings-form').addEventListener('submit',async event=>{
  event.preventDefault();
  const result=await command('like-settings',{likesPerFps:Number($('likes-per-fps').value),fpsPerReward:Number($('fps-per-reward').value)});
  if(result.ok){likesDirty=false;renderEngagement();toast('Beğeni ayarı sonraki beğenilere uygulanır; biriken kalan beğeni temizlendi.');}
});
$('top-limit').addEventListener('input',()=>topLimitDirty=true);
$('top-limit-form').addEventListener('submit',async event=>{
  event.preventDefault();const result=await command('top-limit',{limit:Number($('top-limit').value)});
  if(result.ok){topLimitDirty=false;renderTopPanel();toast('Top widget kişi sayısı güncellendi');}
});
$('top-add-form').addEventListener('submit',async event=>{
  event.preventDefault();const id=$('top-person').value;if(id)await command('top-add',{id});
});
$('top-list').addEventListener('click',event=>{
  const add=event.target.closest('[data-top-add]'),remove=event.target.closest('[data-top-remove]');
  if(add)void command('top-add',{id:add.dataset.topAdd});
  if(remove)void command('top-remove',{id:remove.dataset.topRemove});
});
$('top-reset').addEventListener('click',()=>{if(window.confirm('Top listesindeki tüm galibiyetler sıfırlansın mı?'))void command('top-reset');});
$('top-widget-url').addEventListener('click',event=>event.target.select());
$('copy-top-widget').addEventListener('click',async()=>{
  if(!widgetURL()){await command('prepare-widget');return toast('HTTPS bağlantısı hazırlanıyor; hazır olduğunda Top bağlantısını yeniden kopyala.');}
  try{await navigator.clipboard.writeText($('top-widget-url').value);toast('Top widget bağlantısı kopyalandı');}
  catch{toast('Top bağlantı alanını seçip kopyalayabilirsin.');$('top-widget-url').select();}
});
function renderControls(){
  const running=state.phase==='running',paused=state.phase==='paused';
  $('start-button').innerHTML=icon('play')+`<span>${state.phase==='finished'?'Yeni tur':'Yarışmayı başlat'}</span>`;
  $('start-button').disabled=!snapshot||locked()||state.phase==='idle'&&(engine.giftCountMode(state)?engine.configuredSlots(state).length<2:engine.activeSlots(state).length<2);
  $('pause-button').disabled=!locked();$('pause-button').innerHTML=icon(paused?'play':'pause')+`<span>${paused?'Devam et':'Durdur'}</span>`;
  $('timer-settings').disabled=!snapshot;
  $('finish-button').disabled=!locked();$('round-name').textContent='Tur '+String(state.round).padStart(2,'0');$('mode-label').textContent=engine.activeSlots(state).length+' seçili / '+state.mode+' çerçeve';
  for(const button of document.querySelectorAll('[data-mode]')){button.classList.toggle('active',Number(button.dataset.mode)===state.mode);button.disabled=locked();button.setAttribute('aria-pressed',String(Number(button.dataset.mode)===state.mode));}
  document.querySelector('.stage-heading').classList.toggle('active',running);
}
function render(){
  renderFrameSettings();
  renderGiftSettings();renderTimer();renderProfiles();renderProfileView($('profiles-preview-board'),$('profiles-preview-clock'),state,profiles);renderControls();renderActivity();renderLive();renderEngagement();renderTopPanel();
  const totals=state.totals||engine.scores(state);$('supporter-total').textContent=format(Object.keys(state.votes).length)+' seçim';
  $('score-total').textContent='Toplam '+format(totals.reduce((sum,s)=>sum+s.total,0))+(engine.giftCountMode(state)?' adet':' FPS');$('gift-total').innerHTML=icon('gift')+format(totals.reduce((sum,s)=>sum+s.gifts,0))+(engine.giftCountMode(state)?' hediye':' hediye FPS');
  $('result-banner').hidden=true;$('stage').classList.toggle('result-visible',state.phase==='finished');$('stage').classList.toggle('winner-visible',state.phase==='finished');
  if($('settings-dialog').open)renderSettings();if($('photo-dialog').open)renderPhoto();icons();
}
async function assignPerson(id){const result=await command('assign',{slot:selectedSlot,id});if(result.ok)$('profile-dialog').close();}
for(const id of ['audience-list','profile-picker-list'])$(id).addEventListener('click',event=>{const row=event.target.closest('[data-person]');if(row)void assignPerson(row.dataset.person);});
$('audience-list').addEventListener('dragstart',event=>{const row=event.target.closest('[data-person]');if(row&&!locked())event.dataTransfer.setData('text/plain',row.dataset.person);});
$('board').addEventListener('dragover',event=>{if(!locked())event.preventDefault();});
$('board').addEventListener('drop',event=>{event.preventDefault();const target=event.target.closest('[data-contestant]');if(!target||locked())return;selectedSlot=Number(target.dataset.contestant);void assignPerson(event.dataTransfer.getData('text/plain'));});
$('board').addEventListener('click',event=>{
  const photo=event.target.closest('[data-photo-slot]');if(photo){photoSlot=Number(photo.dataset.photoSlot);photoSignature='';$('photo-error').textContent='';renderPhoto();$('photo-dialog').showModal();return;}
  const clear=event.target.closest('[data-clear-slot]');if(clear){void command('unassign',{slot:Number(clear.dataset.clearSlot)});return;}
  const target=event.target.closest('[data-slot]');if(!target||locked())return;
  selectedSlot=Number(target.dataset.slot);$('picker-search').value='';renderProfiles();icons();$('profile-dialog').showModal();$('picker-search').focus();prepareVisiblePortraits();
});
$('slot-picker').addEventListener('click',event=>{const button=event.target.closest('[data-pick]');if(button&&!locked()){selectedSlot=Number(button.dataset.pick);renderProfiles();icons();}});
for(const id of ['viewer-search','picker-search'])$(id).addEventListener('input',()=>{renderProfiles();icons();});
document.querySelectorAll('[data-profile-group]').forEach(button=>button.addEventListener('click',()=>{profileGroup=button.dataset.profileGroup;localStorage.setItem(key+':group',profileGroup);renderProfiles();icons();if($('profile-dialog').open)prepareVisiblePortraits();}));
document.querySelectorAll('.audience-tabs').forEach(tabs=>tabs.addEventListener('keydown',event=>{if(!['ArrowRight','ArrowLeft','Home','End'].includes(event.key))return;const buttons=[...tabs.querySelectorAll('button')],index=buttons.indexOf(document.activeElement);if(index<0)return;event.preventDefault();const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;buttons[next].click();buttons[next].focus();}));
$('start-button').addEventListener('click',()=>void command('toggle'));
$('pause-button').addEventListener('click',()=>void command('pause'));
$('reset-button').addEventListener('click',()=>$('reset-dialog').showModal());
$('confirm-reset').addEventListener('click',async()=>{await command('reset');$('reset-dialog').close();});
$('finish-button').addEventListener('click',()=>void command('finish'));
$('live-form').addEventListener('submit',event=>{event.preventDefault();void command('connect',{username:$('live-user').value});});
$('disconnect-live').addEventListener('click',()=>void command('disconnect'));
$('prepare-widget').addEventListener('click',()=>void command('prepare-widget'));
let frameGroup='every',frameSet='static';
function renderFrameSettings(){
  const selected=frameStyle(state.frameStyle);$('selected-frame-name').textContent=selected.name;
  $('frame-style-status').textContent='Seçili: '+selected.name;
  for(const button of $('frame-style-grid').querySelectorAll('[data-frame-style]')){const active=button.dataset.frameStyle===selected.id;button.setAttribute('aria-pressed',String(active));button.hidden=button.dataset.frameSet!==frameSet||frameGroup!=='every'&&button.dataset.frameCategory!==frameGroup;}
  for(const button of document.querySelectorAll('.frame-type-tabs button')){const active=button.dataset.frameSet===frameSet;button.setAttribute('aria-selected',String(active));button.tabIndex=active?0:-1;}
}
$('frame-style-grid').innerHTML=frameStyles.map(frame=>`<button type="button" class="frame-option" data-frame-set="${frame.motion?'animated':'static'}" data-frame-style="${frame.id}" data-frame-material="${frame.sculpture?'sculpture':'flat'}" data-frame-category="${frame.group}" style="${frameVariables(frame.id)}" aria-pressed="false"><span class="frame-sample"><span class="sample-portrait">${icon('user-round')}</span><img src="${frameURL(frame.id)}" alt="" loading="lazy">${motionMarkup(frame.id)}</span><span class="frame-option-label"><strong>${esc(frame.name)}</strong>${frame.motion?`<span class="motion-badge" title="Animasyonlu">${icon('play')}</span>`:''}<span class="frame-option-check">${icon('check')}</span></span></button>`).join('');
const framePreviewObserver=new IntersectionObserver(entries=>{for(const entry of entries)entry.target.classList.toggle('preview-visible',entry.isIntersecting);},{root:$('frame-style-grid'),threshold:0.15});
for(const button of $('frame-style-grid').children)framePreviewObserver.observe(button);
window.addEventListener('pagehide',()=>framePreviewObserver.disconnect());
$('frame-style-button').addEventListener('click',()=>{frameSet=frameStyle(state.frameStyle).motion?'animated':'static';frameGroup='every';for(const button of document.querySelectorAll('[data-frame-group]'))button.setAttribute('aria-pressed',String(button.dataset.frameGroup==='every'));renderFrameSettings();$('frame-style-dialog').showModal();});
$('frame-style-grid').addEventListener('click',event=>{const button=event.target.closest('[data-frame-style]');if(button)void command('frame-style',{id:button.dataset.frameStyle});});
for(const button of document.querySelectorAll('[data-frame-group]'))button.addEventListener('click',()=>{frameGroup=button.dataset.frameGroup;for(const option of document.querySelectorAll('[data-frame-group]'))option.setAttribute('aria-pressed',String(option===button));renderFrameSettings();});
for(const button of document.querySelectorAll('.frame-type-tabs button'))button.addEventListener('click',()=>{frameSet=button.dataset.frameSet;frameGroup='every';for(const option of document.querySelectorAll('[data-frame-group]'))option.setAttribute('aria-pressed',String(option.dataset.frameGroup==='every'));$('frame-style-grid').scrollTop=0;renderFrameSettings();});
document.querySelector('.frame-type-tabs').addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();const buttons=[...document.querySelectorAll('.frame-type-tabs button')],index=buttons.indexOf(document.activeElement),next=event.key==='Home'?0:event.key==='End'?1:1-Math.max(0,index);buttons[next].click();buttons[next].focus();});
function renderSettings(){
  const disabled=locked();
  document.querySelectorAll('button[data-mode]').forEach(button=>{button.classList.toggle('active',Number(button.dataset.mode)===state.mode);button.disabled=disabled;});
  const duration=disabled?Math.ceil(engine.remaining(state)/1000):state.duration;
  if(!$('minutes').matches(':focus')&&!$('seconds').matches(':focus')){$('minutes').value=Math.floor(duration/60);$('seconds').value=duration%60;}
  $('duration-label').textContent=disabled?'Kalan süre':'Tur süresi';
  $('minutes').disabled=$('seconds').disabled=false;
  $('settings-status').textContent=disabled?'Tur devam ediyor':snapshot?.storageError?'Kayıt başarısız':'Ayarlar kaydedildi';
  $('winner-sound').checked=snapshot?.presentation?.soundEnabled!==false;
  if(!$('winner-volume').matches(':focus'))$('winner-volume').value=Math.round((snapshot?.presentation?.soundVolume??0.75)*100);
  $('winner-volume-value').value=$('winner-volume').value+'%';
  $('test-winner-sound').disabled=!$('winner-sound').checked||Number($('winner-volume').value)===0;
  $('gift-sound').checked=snapshot?.presentation?.giftSoundEnabled!==false;
  $('gift-bubbles').checked=snapshot?.presentation?.giftBubbles!==false;
  if(!$('gift-volume').matches(':focus'))$('gift-volume').value=Math.round((snapshot?.presentation?.giftVolume??0.4)*100);
  $('gift-volume-value').value=$('gift-volume').value+'%';
  $('test-gift-sound').disabled=!$('gift-sound').checked||Number($('gift-volume').value)===0;
  $('shortcut-enabled').checked=snapshot?.presentation?.shortcutEnabled!==false;$('shortcut-key').value=snapshot?.presentation?.shortcut||'KeyP';$('shortcut-key').disabled=!$('shortcut-enabled').checked;
}
$('settings-button').addEventListener('click',()=>{renderSettings();$('settings-dialog').showModal();});
document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>void command('mode',{mode:button.dataset.mode})));
for(const id of ['minutes','seconds'])$(id).addEventListener('change',()=>{const minutes=Math.max(0,Math.min(60,Number($('minutes').value)||0)),seconds=Math.max(0,Math.min(59,Number($('seconds').value)||0));void command(locked()?'remaining-time':'duration',{seconds:minutes*60+seconds});});

$('timer-settings').addEventListener('click',()=>{
  timerMode=locked()?'remaining-time':'duration';const seconds=timerMode==='remaining-time'?Math.ceil(engine.remaining(state)/1000):state.duration;
  $('timer-title').textContent=timerMode==='remaining-time'?'Kalan süre':'Tur süresi';$('timer-status').textContent='';
  $('timer-minutes').value=Math.floor(seconds/60);$('timer-seconds').value=seconds%60;$('timer-dialog').showModal();
  renderTimer();
});
$('timer-form').addEventListener('submit',async event=>{event.preventDefault();const seconds=Number($('timer-minutes').value)*60+Number($('timer-seconds').value);const result=await command(timerMode,{seconds});if(result.ok)$('timer-dialog').close();else $('timer-status').textContent=result.reason;});
for(const id of ['quick-minutes','quick-seconds'])$(id).addEventListener('input',()=>durationDirty=true);
$('quick-duration-form').addEventListener('submit',async event=>{event.preventDefault();const seconds=Number($('quick-minutes').value)*60+Number($('quick-seconds').value);const result=await command(locked()?'remaining-time':'duration',{seconds});if(result.ok){durationDirty=false;renderTimer();toast('Süre güncellendi');}});
document.querySelectorAll('[data-duration]').forEach(button=>button.addEventListener('click',async()=>{const result=await command(locked()?'remaining-time':'duration',{seconds:Number(button.dataset.duration)});if(result.ok){durationDirty=false;renderTimer();}}));
function setTimerFields(seconds){seconds=Math.max(1,Math.min(3600,seconds));$('timer-minutes').value=Math.floor(seconds/60);$('timer-seconds').value=seconds%60;for(const b of document.querySelectorAll('[data-timer-preset]'))b.classList.toggle('active',Number(b.dataset.timerPreset)===seconds);}
document.querySelectorAll('[data-timer-preset]').forEach(button=>button.addEventListener('click',()=>setTimerFields(Number(button.dataset.timerPreset))));
document.querySelectorAll('[data-time-adjust]').forEach(button=>button.addEventListener('click',()=>setTimerFields(Number($('timer-minutes').value)*60+Number($('timer-seconds').value)+Number(button.dataset.timeAdjust))));
for(const id of ['shortcut-key','shortcut-enabled'])$(id).addEventListener('change',()=>void command('shortcut',{enabled:$('shortcut-enabled').checked,key:$('shortcut-key').value}));
document.addEventListener('keydown',event=>{
  if(event.repeat||event.ctrlKey||event.altKey||event.metaKey||event.isComposing||snapshot?.presentation?.shortcutEnabled===false||document.querySelector('dialog[open]')||event.target.closest('input,textarea,select,[contenteditable="true"]')||event.code==='Space'&&event.target.closest('button'))return;
  if(event.code!==(snapshot?.presentation?.shortcut||'KeyP'))return;event.preventDefault();
  if(locked())void command('pause');else if(!$('start-button').disabled)void command('toggle');
});
document.addEventListener('error',event=>{if(event.target instanceof HTMLImageElement&&event.target.closest('.viewer-photo'))event.target.classList.add('failed');},true);
for(const id of ['winner-sound','winner-volume'])$(id).addEventListener('change',()=>void command('sound',{enabled:$('winner-sound').checked,volume:Number($('winner-volume').value)/100}));
$('winner-volume').addEventListener('input',()=>$('winner-volume-value').value=$('winner-volume').value+'%');
for(const id of ['gift-sound','gift-volume','gift-bubbles'])$(id).addEventListener('change',()=>void command('gift-feedback',{enabled:$('gift-sound').checked,volume:Number($('gift-volume').value)/100,bubbles:$('gift-bubbles').checked}));
$('gift-volume').addEventListener('input',()=>$('gift-volume-value').value=$('gift-volume').value+'%');
$('test-gift-sound').addEventListener('click',async()=>{giftFeedback.sound.enabled=true;giftFeedback.sound.volume=Number($('gift-volume').value)/100;if(!await giftFeedback.sound.play())toast('Ses iznini ve çıkış aygıtını kontrol et.');});
$('test-winner-sound').addEventListener('click',async()=>{winnerSound.audio.volume=Number($('winner-volume').value)/100;winnerSound.audio.muted=false;if(!await winnerSound.play())toast('Tarayıcı sesi başlatamadı. Ses izinlerini ve çıkış aygıtını kontrol et.');});
function renderPhoto(){
  const person=profiles.find(p=>p.id===state.slots[photoSlot]);
  if(!person){$('photo-dialog').close();return;}
  $('photo-slot').textContent=(photoSlot+1)+'. çerçeve · @'+person.id;
  $('photo-source').textContent=person.photoOverride?'Yüklenen orijinal görsel':'TikTok profil fotoğrafı';
  $('restore-portrait').disabled=photoBusy||!person.photoOverride;$('portrait-file').disabled=photoBusy;
  const signature=person.id+':'+person.image;
  if(signature!==photoSignature){photoSignature=signature;$('photo-preview').innerHTML=person.image?`<img src="${esc(person.image)}" alt="Profil fotoğrafı">`:icon('user-round');
    const describe=(width,height)=>{$('photo-meta').textContent=width&&height?width+' × '+height+' px':'Fotoğraf bekleniyor';$('photo-meta').classList.toggle('low',Math.min(width,height)<512);};
    describe(person.imageWidth||0,person.imageHeight||0);const image=$('photo-preview').querySelector('img');if(image)image.addEventListener('load',()=>describe(image.naturalWidth,image.naturalHeight),{once:true});
  }
}
$('portrait-file').addEventListener('change',async()=>{
  const file=$('portrait-file').files[0],person=profiles.find(p=>p.id===state.slots[photoSlot]);if(!file||!person)return;
  if(file.size>5*1024*1024){$('photo-error').textContent='Fotoğraf en fazla 5 MB olabilir.';return;}
  photoBusy=true;$('photo-error').textContent='Yükleniyor…';renderPhoto();
  try{const response=await fetch(endpoint+'/portrait/'+encodeURIComponent(person.id),{method:'POST',headers:{'Content-Type':file.type||'application/octet-stream'},body:file});const data=await response.json();if(data.snapshot)accept(data.snapshot);$('photo-error').textContent=data.result?.ok?'Fotoğraf widget’a aktarıldı.':data.result?.reason||data.error||'Fotoğraf yüklenemedi.';}
  catch{$('photo-error').textContent='Fotoğraf yüklenemedi.';}
  finally{photoBusy=false;$('portrait-file').value='';renderPhoto();icons();}
});
$('restore-portrait').addEventListener('click',async()=>{const person=profiles.find(p=>p.id===state.slots[photoSlot]);if(person){await command('restore-portrait',{id:person.id});photoSignature='';renderPhoto();}});
document.querySelectorAll('[data-close]').forEach(button=>button.addEventListener('click',()=>$(button.dataset.close).close()));
for(const dialog of document.querySelectorAll('dialog'))dialog.addEventListener('click',event=>{const r=dialog.getBoundingClientRect();if(event.target===dialog&&(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom))dialog.close();});
$('widget-url').addEventListener('click',event=>event.target.select());
async function copyWidget(){const url=widgetURL();if(!url){await command('prepare-widget');return toast('HTTPS bağlantısı hazırlanıyor; hazır olduğunda yeniden kopyala.');}try{await navigator.clipboard.writeText(url);toast('HTTPS widget bağlantısı kopyalandı');}catch{toast('Bağlantı alanını seçip kopyalayabilirsin.');$('widget-url').select();}}
for(const id of ['copy-widget','copy-widget-address'])$(id).addEventListener('click',copyWidget);
$('open-widget').addEventListener('click',()=>window.open(localWidgetURL,'_blank','noopener'));
setInterval(renderTimer,200);
async function initialize(){
  try{
    const response=await fetch(endpoint+'/state');if(!response.ok)throw new Error();const data=await response.json();accept(data);
    if(data.fresh){let saved;try{saved=JSON.parse(localStorage.getItem(key));}catch{}await command('import-settings',{saved});}
    const events=new EventSource(endpoint+'/control-events');events.onmessage=event=>{try{accept(JSON.parse(event.data));}catch{}};events.onerror=()=>toast('Yerel bağlantı yeniden kuruluyor.');window.addEventListener('pagehide',()=>events.close());
    if(snapshot?.networkEnabled!==false)void command('prepare-widget');
  }catch{toast('Yerel sunucuya ulaşılamadı. Masaüstü uygulamasını yeniden aç.');}
}
render();void initialize();
