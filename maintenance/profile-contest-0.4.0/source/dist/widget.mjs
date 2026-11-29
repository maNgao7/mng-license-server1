import {catalog as sourceCatalog} from './data.mjs';
import {createState,remaining} from './core.mjs';
import {renderBoard,clock,resultText,icons,icon,esc,pop} from './view.mjs';
import {WinnerSound} from './winner-sound.mjs';
import {GiftFeedback} from './gift-feedback.mjs';
import {motionVisibility} from './frame-styles.mjs';
import {renderTop} from './top-view.mjs';
const params=new URLSearchParams(location.search);
const topView=params.get('view')==='top';
document.body.classList.toggle('top-view',topView);
document.getElementById('top-widget').hidden=!topView;
document.querySelector('.broadcast-top').hidden=topView;
document.getElementById('widget-board').parentElement.hidden=topView;
document.getElementById('widget-board').dataset.fixedSlots='4';
if(topView)document.title='Profil Yarışması · Top';
const defaults=[];
const room = params.get('room') || decodeURIComponent(location.hash.slice(1));
const catalog=sourceCatalog.map(g=>({...g,image:'./widget/gift-assets/'+g.id+'.png'}));
let state, profiles=defaults, lastEvent,version=-1,epoch,freshUntil=0;const retiredEpochs=new Set();
const winnerSound=new WinnerSound(room);
const giftFeedback=new GiftFeedback(document.getElementById('widget-board').parentElement,catalog);
const stopMotionVisibility=motionVisibility();
window.addEventListener('pagehide',()=>{giftFeedback.close();stopMotionVisibility();});
function render(snapshot) {
  if (!snapshot?.state || snapshot.room !== room || snapshot.state.schema !== 1) return;
  if(snapshot.epoch&&snapshot.epoch!==epoch){if(retiredEpochs.has(snapshot.epoch))return;if(epoch)retiredEpochs.add(epoch);epoch=snapshot.epoch;version=-1;lastEvent=undefined;}
  if(Number.isFinite(snapshot.version)){if(snapshot.version<version)return;version=snapshot.version;}
  freshUntil=Date.now()+6000;
  state = snapshot.state; profiles = snapshot.profiles || defaults;
  if(topView){renderTop(document.getElementById('top-widget-rows'),snapshot.top);return;}
  renderBoard(document.getElementById('widget-board'),state,profiles);
  const result = resultText(state,profiles), banner=document.getElementById('result-banner');
  banner.hidden = true;
  document.body.classList.toggle('showing-winner',state.phase==='finished');
  if(Number.isFinite(snapshot.time)){winnerSound.update(snapshot);giftFeedback.update(snapshot);}
  const event=state.activity[0];
  if (event && lastEvent !== event.id) { if (lastEvent !== undefined&&event.kind!=='gift') pop(document.getElementById('widget-board'),event,catalog); lastEvent=event.id; }
  icons(); updateClock();
}
function updateClock() {
  if (!state) return;
  document.getElementById('widget-clock').textContent=clock(state);
  const labels={idle:'Hazır',running:'Yarışma sürüyor',paused:'Duraklatıldı',finished:'Tur bitti'};
  document.getElementById('widget-phase').textContent=labels[state.phase];
  const top=document.querySelector('.broadcast-top'),left=remaining(state);
  top.dataset.phase=state.phase;top.classList.toggle('urgent',['running','paused'].includes(state.phase)&&left<=10000);
}
let connected=false,polling=false;
const blank=createState(defaults,catalog);
if(new URLSearchParams(location.search).get('mode')==='2')blank.mode=2;
render({state:blank,profiles:defaults,room});
if(/^[a-f0-9-]{36}$/.test(room)){
  document.getElementById('widget-phase').textContent='Bağlantı bekleniyor';
  const livePath=location.pathname.endsWith('/widget-overlay.html')||location.pathname.endsWith('/tikmng/media')
    ? new URL('./tikmng/media/events?room='+encodeURIComponent(room)+(topView?'&view=top':''),location.href).href
    : '/api/sessions/'+encodeURIComponent(room)+'/events';
  const events=new EventSource(livePath);
  const pollPath=livePath.includes('/tikmng/media/events')?livePath.replace('/events?','/poll?'):'/api/sessions/'+encodeURIComponent(room)+'/state';
  const fallback=setInterval(async()=>{
    if(connected||polling)return;polling=true;
    try{const response=await fetch(pollPath,{cache:'no-store',signal:AbortSignal.timeout(4000)});if(response.ok)render(await response.json());}catch{}finally{polling=false;}
  },2500);
  events.onopen=()=>{connected=true;};
  events.onmessage=event=>{try{render(JSON.parse(event.data));}catch{}};
  events.onerror=()=>{connected=false;document.getElementById('widget-phase').textContent='Bağlantı bekleniyor';};
  window.addEventListener('pagehide',()=>{events.close();clearInterval(fallback);});
}
setInterval(()=>{if(connected||Date.now()<freshUntil)updateClock();},200);
