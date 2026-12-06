(() => {
 'use strict';
 const byId=id=>document.getElementById(id),cards=byId('displayGiftCards'),panel=byId('displayGiftSettings'),picker=byId('displayGiftPicker');
 let state=null,catalog=[],selectedSlot=null,query='',busy=false,source;
 const feedback=text=>{byId('displayGiftFeedback').textContent=text};
 const giftLink=new URL('gift-widget.html',location.href).href;
 byId('displayGiftLink').value=giftLink;byId('openDisplayGiftLink').href=giftLink;
 function element(tag,text,className){const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el}
 function image(slot){const el=element('img');el.src='/gift-assets/'+encodeURIComponent(slot.id)+'.png';el.alt=slot.name||'Hediye';return el}
 function open(){if(window.OrbitMenu)window.OrbitMenu.open('gifts');else panel.hidden=false}
 function render(value){
  if(value?.error){feedback(value.error);return;}
  if(!value||!Array.isArray(value.slots))return;state=value;
  cards.replaceChildren();const header=element('div',undefined,'display-gift-heading');header.append(element('span','HEDİYE EKRANI'));const settings=element('button','Ayarlar ↗');settings.type='button';settings.onclick=open;header.append(settings);cards.append(header);
  const slots=byId('displayGiftSlots');slots.replaceChildren();
  value.slots.forEach((slot,index)=>{
   const card=element('button',undefined,'display-gift-card');card.type='button';card.append(image(slot));const name=element('strong',slot.name);name.append(element('small',slot.coins+' coin · yalnız gösterim'));card.append(name,element('b',Math.max(0,Number(slot.count)||0).toLocaleString('tr-TR')));card.onclick=open;cards.append(card);
   const row=element('div',undefined,'gift-monitor-slot'),info=element('div');info.append(element('strong',slot.name),element('small',slot.coins+' coin'));const change=element('button','Değiştir');change.type='button';change.onclick=()=>{selectedSlot=index;picker.hidden=false;byId('displayGiftSearch').value='';renderChoices('');byId('displayGiftSearch').focus()};row.append(image(slot),info,change);slots.append(row);
  });
 }
 const normalize=v=>String(v).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('tr').replace(/ı/g,'i');
 function renderChoices(search){
  query=search;const term=normalize(search),box=byId('displayGiftChoices');box.replaceChildren();
  catalog.filter(g=>!term||normalize(g.name).includes(term)||String(g.coins)===term||g.id===term).slice(0,160).forEach(g=>{
   const button=element('button');button.type='button';button.append(image(g),element('span',g.name),element('small',g.coins+' coin'));button.disabled=busy;
   button.onclick=async()=>{
    if(busy||selectedSlot===null||!state)return;busy=true;
    try{
     const next=state.slots.map(s=>({slot:s.slot,id:s.id}));next[selectedSlot]={slot:state.slots[selectedSlot].slot,id:g.id};
     const response=await fetch('/api/orbit-gifts/config',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slots:next})}),value=await response.json();
     if(!response.ok)throw Error(value.error||'Hediye kaydedilemedi.');render(value);picker.hidden=true;feedback('Hediye seçimi kaydedildi.');
    }catch(e){feedback(e.message)}finally{busy=false;renderChoices(query)}
   };box.append(button);
  });
 }
 byId('closeDisplayGifts').onclick=()=>{panel.hidden=true};byId('closeDisplayGiftPicker').onclick=()=>{picker.hidden=true};byId('displayGiftSearch').oninput=e=>renderChoices(e.target.value);
 byId('copyDisplayGiftLink').onclick=async()=>{try{await navigator.clipboard.writeText(giftLink);feedback('Hediye bağlantısı kopyalandı.')}catch{byId('displayGiftLink').focus();byId('displayGiftLink').select();feedback('Bağlantıyı Ctrl+C ile kopyalayabilirsin.')}};
 byId('resetDisplayGiftCounts').onclick=async()=>{
  if(busy)return;busy=true;
  try{const response=await fetch('/api/orbit-gifts/reset',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}),value=await response.json();if(!response.ok)throw Error(value.error||'Adetler sıfırlanamadı.');render(value);feedback('Hediye adetleri sıfırlandı.')}catch(e){feedback(e.message)}finally{busy=false}
 };
 document.querySelectorAll('[data-orbit-manual]').forEach(button=>{button.addEventListener('pointerdown',e=>e.stopPropagation());button.onclick=()=>{
  const api=window.OrbitControls;if(!api)return;const action=button.dataset.orbitManual;
  if(action==='grow')api.growSelected();else if(action==='boost')api.boostSelected();else if(action==='start')api.startBattle();
 }});
 [panel,picker].forEach(p=>{for(const event of ['pointerdown','pointermove','pointerup','wheel','keydown'])p.addEventListener(event,e=>e.stopPropagation())});
 addEventListener('keydown',e=>{if(e.key==='Escape'){picker.hidden=true;panel.hidden=true}});
 Promise.all([fetch('/api/orbit-gifts',{cache:'no-store'}).then(r=>r.json()),fetch('/api/gifts?limit=905',{cache:'no-store'}).then(r=>r.json())]).then(([snapshot,choices])=>{catalog=Array.isArray(choices)?choices:[];render(snapshot)}).catch(()=>feedback('Hediye ekranı okunamadı.'));
 source=new EventSource('/api/orbit-gifts/events');source.onmessage=e=>{try{render(JSON.parse(e.data))}catch{}};addEventListener('pagehide',()=>source.close(),{once:true});
})();
