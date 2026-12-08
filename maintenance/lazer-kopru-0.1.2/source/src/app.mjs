const $=id=>document.getElementById(id),labels={name:'İsim / yazı',heart:'Kalpler',rabbit:'Tavşan',butterfly:'Kelebekler'};
let snapshot,version=-1,epoch='',typed=false,toastTimer,settingsTimer,postQueue=Promise.resolve(),connected=false,serverOffset=0;
const toast=text=>{$('toast').textContent=text;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,3000);};
for(const button of document.querySelectorAll('[data-tab]'))button.onclick=()=>{for(const tab of document.querySelectorAll('[data-tab]')){const active=tab===button;tab.classList.toggle('active',active);tab.setAttribute('aria-selected',String(active));$('tab-'+tab.dataset.tab).hidden=!active;}};
function count(){const chars=Array.from($('show-text').value);if(chars.length>40)$('show-text').value=chars.slice(0,40).join('');$('char-count').textContent=Math.min(40,chars.length)+' / 40';}
$('show-text').addEventListener('input',()=>{typed=true;count();});
$('insert-heart').addEventListener('click',()=>{
  const field=$('show-text'),start=field.selectionStart,end=field.selectionEnd,spaceLeft=start>0&&!/\s/.test(field.value[start-1]),spaceRight=end<field.value.length&&!/\s/.test(field.value[end]);
  const insert=(spaceLeft?' ':'')+'♡'+(spaceRight?' ':'');
  const next=field.value.slice(0,start)+insert+field.value.slice(end);if(Array.from(next).length>40)return toast('Yazı en fazla 40 karakter olabilir.');
  field.setRangeText(insert,start,end,'end');typed=true;count();field.focus();
});
function accept(value){
  if(!value?.queue||!value?.settings)return;
  if(epoch!==value.epoch){epoch=value.epoch;version=-1;}if(value.revision<version)return;version=value.revision;snapshot=value;serverOffset=value.time-Date.now();
  if(!typed&&document.activeElement!==$('show-text')){$('show-text').value=value.settings.text;count();}
  for(const key of ['water','rocking','traffic','intensity','beams']){if(document.activeElement!==$(key))$(key).value=Math.round(value.settings[key]*100);$(key+'-value').textContent=Math.round(value.settings[key]*100)+'%';}
  if(document.activeElement!==$('duration'))$('duration').value=value.settings.duration;$('quality').value=value.settings.quality;
  for(const key of ['entry','exit'])if(document.activeElement!==$(key))$(key).value=value.settings[key];
  const shows=[value.queue.current,...value.queue.upcoming].filter(Boolean);$('queue-count').textContent=value.queue.upcoming.length;
  $('queue-list').replaceChildren(...shows.slice(0,20).map((show,i)=>{const row=document.createElement('li');row.classList.toggle('current',i===0);const index=document.createElement('span');index.className='queue-index';index.textContent=i===0?'▶':String(i);const name=document.createElement('span');name.className='queue-name';name.textContent=labels[show.type]+(show.text?' · '+show.text:'');const time=document.createElement('span');time.className='queue-duration';time.textContent=show.duration+' sn';row.append(index,name,time);return row;}));
  if(!shows.length){const empty=document.createElement('li');empty.className='queue-empty';empty.textContent='Sahne hazır. Yeni bir gösteri ekle.';$('queue-list').append(empty);}
  $('skip').disabled=!shows.length;$('clear').disabled=!shows.length;
}
async function command(action,args={}){
  const task=postQueue.then(async()=>{const response=await fetch('/api/command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,args})});if(!response.ok)throw Error('İşlem tamamlanamadı.');const data=await response.json();accept(data.snapshot);if(!data.result.ok){const errors={'empty-name':'Önce bir isim veya yazı gir.','queue-full':'Gösteri sırası dolu.','save-failed':'Ayar kaydedilemedi. Disk alanını kontrol et.','invalid-duration':'Süre 2–30 saniye olmalı.'};toast(errors[data.result.reason]||'Bu işlem uygulanamadı.');}return data.result;});postQueue=task.catch(e=>{toast(e.message);});return task.catch(()=>({ok:false}));
}
async function save(){const entry=Number($('entry').value),exit=Number($('exit').value);if(!Number.isFinite(entry)||!Number.isFinite(exit)||entry<exit+10||entry>100||exit<0){toast('Sağ giriş, sol çıkışın en az %10 ilerisinde olmalı.');return {ok:false};}return command('settings',{text:$('show-text').value,duration:Number($('duration').value),entry,exit});}
async function play(type){if(type==='name'&&!$('show-text').value.trim())return toast('Önce bir isim veya yazı gir.');if(!Number.isFinite(Number($('duration').value))||Number($('duration').value)<2||Number($('duration').value)>30)return toast('Süre 2–30 saniye olmalı.');const saved=await save();if(saved.ok){const result=await command('enqueue',{type,text:$('show-text').value});if(result.ok){toast(snapshot.queue.length>1?'Sıraya eklendi':'Gösteri başladı');}}}
$('write-name').onclick=()=>play('name');for(const button of document.querySelectorAll('[data-effect]'))button.onclick=()=>play(button.dataset.effect);
$('skip').onclick=()=>command('skip');$('clear').onclick=()=>command('clear');
for(const input of document.querySelectorAll('[data-setting]'))input.addEventListener('input',()=>{const key=input.dataset.setting;$(key+'-value').textContent=input.value+'%';clearTimeout(settingsTimer);settingsTimer=setTimeout(async()=>{const args={};for(const item of document.querySelectorAll('[data-setting]'))args[item.dataset.setting]=Number(item.value)/100;const r=await command('settings',args);$('save-status').textContent=r.ok?'Atmosfer ayarları kaydedildi.':'Ayarlar kaydedilemedi.';},180);});
$('quality').onchange=()=>command('settings',{quality:$('quality').value});
$('duration').addEventListener('change',()=>{const n=Number($('duration').value);if(n>=2&&n<=30)void save();});
for(const key of ['entry','exit'])$(key).addEventListener('change',()=>void save());
$('fullscreen').onclick=()=>window.open('/show?fullscreen=1','_blank');
async function refreshGifts(){try{
  const response=await fetch('/api/gifts');if(!response.ok)return;const data=await response.json();
  $('gift-status').textContent=data.message;
  if(document.activeElement!==$('gift-username')&&!$('gift-username').value)$('gift-username').value=data.username;
  if(document.activeElement!==$('gift-target'))$('gift-target').value=data.target;
  $('gift-connect').disabled=!data.available||data.status==='connecting'||data.status==='connected';
  $('gift-disconnect').disabled=!['connecting','connected'].includes(data.status);
  $('gift-progress').textContent=data.total.toLocaleString('tr-TR')+' / '+data.target.toLocaleString('tr-TR')+' · %'+Math.floor(data.percent);
  $('gift-fill').style.width=data.percent+'%';
  $('gift-rows').replaceChildren(...data.gifts.map(gift=>{const row=document.createElement('span');row.textContent=gift.name+' × '+gift.count.toLocaleString('tr-TR');return row;}));
}catch{}}
for(const [id,action] of [['gift-connect','gift-connect'],['gift-disconnect','gift-disconnect'],['gift-reset','gift-reset'],['gift-target-save','gift-target']])$(id).onclick=async()=>{
  $(id).disabled=true;try{const response=await fetch('/api/command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,args:{username:$('gift-username').value,target:Number($('gift-target').value)}})});if(!response.ok)throw Error('Hediye ayarı uygulanamadı.');const data=await response.json();if(!data.result.ok)toast(data.result.message||'Hediye ayarı uygulanamadı.');}catch(error){toast(error.message);}finally{$(id).disabled=false;void refreshGifts();}
};
$('gift-link-refresh').onclick=async()=>{try{const data=await(await fetch('/api/launcher-widget-links')).json();$('gift-url').value=data.ready?data.links.gifts:'';$('gift-copy').disabled=!data.ready;$('gift-link-status').textContent=data.ready?'Hazır. Bu bağlantı yalnız hediye çubuğunu gösterir.':data.message;}catch{$('gift-link-status').textContent='Bağlantı hazırlanamadı. Launcher’ın açık olduğunu kontrol et.';}};
$('gift-copy').onclick=async()=>{try{await navigator.clipboard.writeText($('gift-url').value);toast('Hediye widget bağlantısı kopyalandı.');}catch{$('gift-url').select();toast('Bağlantıyı seçtim; Ctrl+C ile kopyalayabilirsin.');}};
void refreshGifts();const giftPoll=setInterval(()=>void refreshGifts(),1500);window.addEventListener('pagehide',()=>clearInterval(giftPoll));
document.addEventListener('keydown',event=>{
  const editing=/INPUT|TEXTAREA|SELECT/.test(event.target.tagName);
  if(editing){if(event.key==='Enter'&&!event.shiftKey&&event.target===$('show-text')){event.preventDefault();void play('name');}return;}
});
try{document.documentElement.dataset.ready='true';const response=await fetch('/api/state');if(!response.ok)throw Error('Yerel kontrol açılamadı.');accept(await response.json());const events=new EventSource('/api/events');events.onopen=()=>{connected=true;};events.onmessage=e=>{try{accept(JSON.parse(e.data));}catch{}};events.onerror=()=>{connected=false;};const fallback=setInterval(async()=>{if(connected)return;try{accept(await(await fetch('/api/state')).json());}catch{}},2000);window.addEventListener('pagehide',()=>{events.close();clearInterval(fallback);});}catch(error){toast(error.message);}
