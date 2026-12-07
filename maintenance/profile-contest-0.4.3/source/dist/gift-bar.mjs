import {esc,format} from './view.mjs';
import {scores,remaining,SLOT_COLORS,giftCountMode} from './core.mjs';

// This view deliberately consumes positions and gift IDs only, never people or votes.
export function renderGiftBar(root,state,catalog,now=Date.now()) {
  const totals=state.totals||scores(state);
  const ended=!giftCountMode(state)||state.phase==='finished'||state.phase==='running'&&remaining(state,now)===0;
  const signature=JSON.stringify([state.mode,state.slotGifts]);
  if(root.dataset.layout!==signature){
    root.dataset.layout=signature;
    root.innerHTML=Array.from({length:state.mode},(_,i)=>{
      const gift=catalog.find(g=>g.id===state.slotGifts?.[i]);
      return `<div class="gift-count-position" data-bar-slot="${i}" style="--slot-color:${SLOT_COLORS[i]}"><div class="gift-count-value">${gift?`<img src="${esc(gift.image)}" alt="${esc(gift.name)}" draggable="false">`:''}<strong data-bar-count="${i}">0</strong></div><span class="gift-count-rail" aria-hidden="true"><i></i></span></div>`;
    }).join('');
  }
  const values=Array.from({length:state.mode},(_,i)=>ended?0:totals[i].total),sum=values.reduce((a,b)=>a+b,0);
  for(const item of root.children){
    const i=Number(item.dataset.barSlot),value=values[i];
    item.querySelector('strong').textContent=format(value);
    item.style.setProperty('--share',(sum?value/sum:0)*100+'%');
    item.dataset.count=String(value);
  }
  root.dataset.scoring=giftCountMode(state)?'gift-count':'normal';
}
