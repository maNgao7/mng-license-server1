import {esc,format,icon} from './view.mjs';

const layouts=new WeakMap();
export function renderTop(root,top,{editable=false}={}){
  const limit=Math.max(1,Math.min(100,Math.trunc(Number(top?.limit)||10)));
  const rows=editable?(top?.rows||[]):(top?.rows||[]).slice(0,limit);
  const layout=JSON.stringify([rows,editable]);
  if(layouts.get(root)===layout)return;
  const oldImages=new Map([...root.querySelectorAll('[data-top-id]')].map(row=>[row.dataset.topId,row.querySelector('img')]));
  root.innerHTML=rows.length?rows.map((row,index)=>{
    const name=row.name||row.username||row.id,username=row.username||row.id;
    return `<div class="top-row" data-top-id="${esc(row.id)}"><span class="top-rank">${index+1}</span><span class="top-photo"><span>${esc(String(name).slice(0,1))}</span>${row.image?`<img src="${esc(row.image)}" alt="" decoding="async">`:''}</span><span class="top-person" title="${esc(name)} · @${esc(username)}"><strong>${esc(name)}</strong><small>@${esc(username)}</small></span><strong class="top-wins" aria-label="${format(row.wins)} galibiyet">${format(row.wins)}x</strong>${editable?`<div class="top-actions"><button type="button" class="button secondary" data-top-add="${esc(row.id)}" aria-label="${esc(name)} için bir galibiyet ekle">+1</button><button type="button" class="icon-button" data-top-remove="${esc(row.id)}" aria-label="${esc(name)} profilini Top listesinden kaldır">${icon('x')}</button></div>`:''}</div>`;
  }).join(''):'<p class="top-empty">Henüz galibiyet yok</p>';
  for(const row of root.querySelectorAll('[data-top-id]')){
    const old=oldImages.get(row.dataset.topId),next=row.querySelector('img');
    if(old&&next&&old.getAttribute('src')===next.getAttribute('src'))next.replaceWith(old);
  }
  layouts.set(root,layout);
}
