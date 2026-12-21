const key=new URL(location.href).searchParams.get('key')||'';
const endpoint=route=>`./api/${route}?key=${encodeURIComponent(key)}`;
const enabled=document.getElementById('votes-enabled'),left=document.getElementById('left-keyword'),right=document.getElementById('right-keyword'),points=document.getElementById('vote-points'),save=document.getElementById('save-voting'),status=document.getElementById('vote-settings-status');
const testButtons=[...document.querySelectorAll('[data-test-vote]')],testHint=document.getElementById('chat-test-hint'),testResult=document.getElementById('test-result');
let snapshot=null,pending=false,dirty=false;
async function post(route,body){const response=await fetch(endpoint(route),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const value=await response.json();if(!response.ok)throw Error(value.error||'İşlem kaydedilemedi.');return value;}
function testBlockedReason(state){
  if(!state?.voting)return 'Oyun durumu yükleniyor; biraz sonra tekrar deneyin.';
  if(!state.voting.config.enabled)return 'Sohbet oylaması kapalı. Önce "1–2 oylaması ve oy barı açık" seçeneğini açın.';
  if(state.phase==='idle')return 'Oy denemek için önce "Turu başlat" düğmesine basın.';
  if(state.phase==='paused')return 'Tur duraklatıldı. Oy denemek için "Devam et" düğmesine basın.';
  if(state.phase==='finished')return 'Tur tamamlandı. Yeni profili seçip "Turu başlat" düğmesine basın; ayrıca sıfırlamanız gerekmez.';
  return state.phase==='running'?'':'Oyun durumu yükleniyor; biraz sonra tekrar deneyin.';
}
export function render(state){
  if(!state?.voting)return;
  snapshot=state;enabled.checked=state.voting.config.enabled;
  const locked=['running','paused'].includes(state.phase);
  left.disabled=right.disabled=points.disabled=save.disabled=locked||pending;
  if(!dirty){left.value=state.voting.config.leftKeyword;right.value=state.voting.config.rightKeyword;points.value=state.voting.config.pointsPerVote;}
  testHint.textContent=testBlockedReason(state)||'Her tıklama farklı bir deneme izleyicisinin oyudur. Puanlar yalnız sohbet barına eklenir.';
  for(const button of testButtons){
    const side=button.dataset.testVote;
    button.textContent=state.voting.config[side+'Keyword']+' · '+(side==='left'?'Sol':'Sağ')+' bara oy';
  }
}
for(const input of [left,right,points])input.addEventListener('input',()=>{dirty=true;});
enabled.addEventListener('change',async()=>{if(pending)return;pending=true;enabled.disabled=true;try{const data=await post('live/voting',{enabled:enabled.checked});render(data.snapshot);status.textContent=enabled.checked?'Sohbet oylaması açık.':'Sohbet oylaması kapalı; oy barı gizlendi.';}catch(error){if(snapshot)enabled.checked=snapshot.voting.config.enabled;status.textContent=error.message;}finally{pending=false;enabled.disabled=false;if(snapshot)render(snapshot);}});
save.addEventListener('click',async()=>{if(pending)return;pending=true;save.disabled=true;try{const data=await post('live/voting',{enabled:enabled.checked,leftKeyword:left.value,rightKeyword:right.value,pointsPerVote:Number(points.value)});dirty=false;render(data.snapshot);status.textContent='Oy ayarları kaydedildi.';}catch(error){status.textContent=error.message;}finally{pending=false;if(snapshot)render(snapshot);}});
fetch('./api/state',{cache:'no-store'}).then(r=>r.json()).then(render).catch(()=>{});
fetch(endpoint('meta'),{cache:'no-store'}).then(r=>r.json()).then(meta=>{document.getElementById('chat-test-panel').hidden=!meta.allowSyntheticTest;}).catch(()=>{});
for(const button of testButtons)button.addEventListener('click',async()=>{
  const blocked=testBlockedReason(snapshot);
  if(blocked){testResult.textContent='Oy eklenmedi. '+blocked;return;}
  const side=button.dataset.testVote,before=snapshot.voting;
  // A reload must not reuse a viewer who already voted in this server round.
  const identity=crypto.randomUUID().replaceAll('-','');
  try{
    const data=await post('live/test-event',{type:'chat',eventId:'local-chat-'+identity,username:'deneme_izleyici_'+identity,comment:before.config[side+'Keyword']});
    render(data.snapshot);
    const added=data.snapshot?.voting?.roundId===before.roundId&&data.snapshot.voting.counts[side]>before.counts[side];
    testResult.textContent=added?'Yerel sohbet oyu eklendi. '+(side==='left'?'Sol':'Sağ')+' sohbet barı: +'+data.snapshot.voting.config.pointsPerVote+' puan.'
      :'Oy eklenmedi. '+(testBlockedReason(data.snapshot)||'Bu deneme kabul edilmedi; oturumun oy limiti uyarısını kontrol edin.');
  }catch(error){testResult.textContent=error.message;}
});
