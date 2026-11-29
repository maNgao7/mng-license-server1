import {scores, SLOT_COLORS, remaining, activeSlots} from './core.mjs';
import {applyFrame,frameURL,awardAssetId,artURL,motionMarkup} from './frame-styles.mjs';
export const format = n => Number(n || 0).toLocaleString('tr-TR');
export const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const icon = name => `<i data-lucide="${name}"></i>`;
export function icons() { window.lucide?.createIcons({attrs:{'aria-hidden':'true'}}); }
export function clock(state, now = Date.now()) {
  const seconds = Math.ceil(remaining(state, now) / 1000);
  return String(Math.floor(seconds / 60)).padStart(2,'0') + ':' + String(seconds % 60).padStart(2,'0');
}
const scoreObservers=new WeakMap(),boardLayouts=new WeakMap(),pendingPortraits=new WeakMap();let scoreMeasure;
function fitScores(root){
  scoreMeasure??=document.createElement('canvas').getContext('2d');
  for(const label of root.querySelectorAll('[data-score]')){
    label.style.removeProperty('font-size');const style=getComputedStyle(label),size=parseFloat(style.fontSize);
    scoreMeasure.font=style.fontWeight+' '+size+'px '+style.fontFamily;
    const width=scoreMeasure.measureText(label.textContent).width,available=label.clientWidth-2;
    if(width>label.clientWidth+1&&available>0)label.style.fontSize=Math.max(8,Math.floor(size*available/width))+'px';
  }
}
export function renderBoard(root, state, profiles, selected = null) {
  applyFrame(root,state.frameStyle);
  if(!scoreObservers.has(root)){const observer=new ResizeObserver(()=>fitScores(root));observer.observe(root);scoreObservers.set(root,observer);}
  const totals = state.totals || scores(state), high = Math.max(...totals.map(s=>s.total),0);
  const editable = selected !== null && !['running','paused'].includes(state.phase);
  const fixedSlots=root.dataset.fixedSlots==='4';
  const visible=fixedSlots?[0,1,2,3]:state.hideEmptySlots||['running','paused'].includes(state.phase)?activeSlots(state):Array.from({length:state.mode},(_,i)=>i);
  const layout=JSON.stringify([state.mode,visible,state.phase==='finished',editable,selected,state.phase==='finished'?state.winners:[],state.slots.map(id=>{const p=profiles.find(p=>p.id===id);return [id,p?.image,p?.name,p?.username];})]);
  // Scores change frequently; keep decoded portrait elements instead of reloading them.
  if(boardLayouts.get(root)===layout){
    for(const label of root.querySelectorAll('[data-score]')){const score=totals[Number(label.dataset.score)],next=format(score.total),changed=label.textContent!==next;label.textContent=next;label.classList.toggle('long',String(score.total).length>7);if(changed&&root.closest('.broadcast')){label.classList.remove('score-bump');requestAnimationFrame(()=>label.classList.add('score-bump'));}}
    for(const article of root.querySelectorAll('[data-contestant]')){
      const score=totals[Number(article.dataset.contestant)];
      article.classList.toggle('leading',score.total>0&&score.total===high);
      article.querySelector('[data-votes]').textContent=format(score.votes)+' seçim';article.querySelector('[data-gift-points]').textContent=format(score.gifts);
    }
    fitScores(root);return;
  }
  const oldPortraits=new Map([...root.querySelectorAll('[data-profile]')].map(row=>[row.dataset.profile,row.querySelector('.portrait-aperture>img')]));
  boardLayouts.set(root,layout);
  root.dataset.mode = fixedSlots?4:state.mode;
  root.dataset.count=visible.length;root.style.setProperty('--frame-count',Math.max(1,visible.length));
  root.classList.toggle('winner-mode',state.phase==='finished');
  if(state.phase==='finished'){
    const winners=state.winners.filter(i=>Number.isInteger(i)&&i>=0&&i<state.mode);
    root.innerHTML=winners.length?`<section class="winner-scene award-scene" aria-label="Yarışma sonucu">
      <div class="winner-heading"><span>KAZANAN${winners.length>1?'LAR':''}</span><strong>${winners.length>1?'BERABERE':'WINNER'}</strong></div>
      <div class="winner-portraits" style="--winner-count:${winners.length}">${winners.map(i=>{
        const person=profiles.find(p=>p.id===state.slots[i]);
        return `<article class="winner-profile" data-winner-slot="${i}" style="--slot-color:${SLOT_COLORS[i]}">
          <div class="winner-display"><img class="award-art" src="${artURL(awardAssetId)}" alt="" draggable="false">
            <div class="winner-portrait">${person?.image?`<img src="${esc(person.image)}" alt="Kazanan profil" draggable="false">`:`<span class="winner-placeholder">${icon('user-round')}</span>`}
              ${selected!==null&&person?`<button class="photo-profile icon-button" data-photo-slot="${i}" title="Yüksek çözünürlüklü fotoğraf" aria-label="${i+1}. profil fotoğrafını düzenle">${icon('image-up')}</button>`:''}
            </div>
          </div>
          <div class="winner-result"><span class="winner-number">${i+1}</span><strong class="winner-score" data-score="${i}">${format(totals[i].total)}</strong><span>FPS</span></div>
        </article>`;
      }).join('')}</div></section>`:`<section class="winner-scene no-winner" aria-label="Yarışma sonucu">${icon('flag')}<h2>Tur bitti</h2><p>FPS oluşmadı</p></section>`;
    fitScores(root);icons();return;
  }
  root.innerHTML = visible.map(index => {
    const id=index<state.mode?state.slots[index]:null;
    const person = profiles.find(p => p.id === id), score = totals[index], winner = state.winners.includes(index);
    const name=person?.name||person?.username||person?.id||'İzleyici seç';
    return `<article class="contestant ${person?.image ? '' : 'unassigned'} ${selected === index ? 'selected' : ''} ${winner ? 'winner' : ''} ${score.total>0&&score.total===high?'leading':''}" data-contestant="${index}" data-profile="${esc(id || '')}" style="--slot-color:${SLOT_COLORS[index]}">
      <div class="portrait-mount">
        <button class="portrait-button" data-slot="${index}" aria-label="${index + 1}. çerçeveyi seç" ${editable ? '' : 'disabled'}>
          <span class="portrait-ring">
            <span class="portrait-aperture">${person?.image ? `<img src="${esc(person.image)}" alt="" draggable="false">` : `<span class="empty-portrait" aria-label="Boş profil çerçevesi">${icon(person?'image':'user-round-plus')}<span>${person?'Fotoğraf bekleniyor':'Bir izleyici seç'}</span></span>`}</span>
            <span class="frame-corner top-left"></span><span class="frame-corner top-right"></span><span class="frame-corner bottom-left"></span><span class="frame-corner bottom-right"></span>
          </span>
          <img class="frame-art" src="${frameURL(state.frameStyle)}" alt="" draggable="false">
          ${motionMarkup(state.frameStyle)}
          <span class="slot-number">${index + 1}</span><span class="change-profile">${icon('user-round-pen')}</span>
        </button>
        ${person && selected !== null ? `<button class="clear-profile" data-clear-slot="${index}" title="Profili çerçeveden kaldır" aria-label="${index + 1}. çerçevedeki profili kaldır" ${editable ? '' : 'disabled'}>${icon('x')}</button>` : ''}
        ${person && selected !== null ? `<button class="photo-profile icon-button" data-photo-slot="${index}" title="Yüksek çözünürlüklü fotoğraf" aria-label="${index+1}. profil fotoğrafını düzenle">${icon('image-up')}</button>`:''}
      </div>
      <div class="score-plaque"><strong class="score-name" title="${esc(name)}${person?' · @'+esc(person.username||person.id):''}">${esc(name)}</strong><div class="fps-value"><span class="score ${String(score.total).length > 7 ? 'long' : ''}" data-score="${index}">${format(score.total)}</span><span class="score-caption">FPS</span></div></div>
      <div class="score-breakdown"><span>${icon('message-circle')}<span data-votes>${format(score.votes)} seçim</span></span><span>${icon('gift')}<span data-gift-points>${format(score.gifts)}</span></span></div>
    </article>`;
  }).join('');
  // Keep the decoded original visible while a better portrait downloads.
  // The token also prevents an older asynchronous upgrade replacing a newer one.
  for(const row of root.querySelectorAll('[data-profile]')){
    const old=oldPortraits.get(row.dataset.profile),next=row.querySelector('.portrait-aperture>img');
    if(!old||!next)continue;
    if(old.getAttribute('src')===next.getAttribute('src')){
      pendingPortraits.delete(old);next.replaceWith(old);continue;
    }
    next.replaceWith(old);pendingPortraits.set(old,next);
    next.decode().then(()=>{
      if(pendingPortraits.get(old)===next&&root.contains(old)){pendingPortraits.delete(old);old.replaceWith(next);}
    }).catch(()=>{if(pendingPortraits.get(old)===next)pendingPortraits.delete(old);});
  }
  fitScores(root);
}
export function resultText(state, profiles) {
  if (state.phase !== 'finished') return '';
  if (!state.winners.length) return 'Tur bitti · FPS oluşmadı';
  const names = state.winners.map(i => profiles.find(p => p.id === state.slots[i])?.name || String(i+1)).join(' & ');
  return (state.winners.length > 1 ? 'Eşitlik · ' : 'Kazanan · ') + names;
}
export function pop(root, entry, catalog) {
  if (!(entry.points > 0)) return;
  const element = root.querySelector(`[data-contestant="${entry.slot}"]`);
  if (!element) return;
  const bubble = document.createElement('div'); bubble.className = 'point-pop';
  const gift = catalog.find(g => g.id === entry.giftId);
  bubble.innerHTML = (gift ? `<img src="${esc(gift.image)}" alt="">` : '') + (entry.moved ? 'Tercih ' + (entry.slot + 1) : '+' + format(entry.points));
  element.append(bubble); setTimeout(() => bubble.remove(),1000);
}
