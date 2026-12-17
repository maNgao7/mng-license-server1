// The existing catalog and saved gift IDs stay authoritative; this is a visual editor only.
export function mountSlotGiftPicker({catalog,onPick}){
 const dialog=document.createElement('dialog');dialog.className='slot-gift-dialog';dialog.id='slot-gift-dialog';
 dialog.innerHTML='<div class="slot-picker-heading"><div><small>HEDİYE KATALOĞU</small><h2 id="slot-gift-title">Hediye seç</h2></div><button type="button" data-gift-close aria-label="Hediye kataloğunu kapat">×</button></div><div class="slot-picker-filters"><input id="slot-gift-search" type="search" placeholder="Hediye adı veya numarası" aria-label="Hediye ara"><select id="slot-gift-coin-filter" aria-label="Hediye coin değeri"><option value="">Tüm coin değerleri</option></select></div><div class="slot-picker-quick"><button type="button" data-coins="">Tümü</button><button type="button" data-coins="2">2 coin</button><button type="button" data-coins="50">50 coin</button><button type="button" data-coins="500">500 coin</button></div><p id="slot-gift-results" role="status"></p><div class="slot-gift-grid"></div><div class="slot-picker-footer"><button type="button" data-gift-clear>Bu slotu boş bırak</button><button type="button" data-gift-more>Daha fazla göster</button></div>';
 dialog.setAttribute('aria-labelledby','slot-gift-title');document.body.append(dialog);
 const search=dialog.querySelector('input'),coins=dialog.querySelector('select'),grid=dialog.querySelector('.slot-gift-grid'),status=dialog.querySelector('#slot-gift-results'),more=dialog.querySelector('[data-gift-more]');
 const fold=s=>String(s||'').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i');
 const values=[...new Set(catalog.map(g=>Number(g.coins)||0))].sort((a,b)=>a-b);
 for(const value of values){const option=document.createElement('option');option.value=String(value);option.textContent=value.toLocaleString('tr-TR')+' coin';coins.append(option);}
 let slot=0,selected='',limit=60;
 function choose(id){dialog.close();onPick(slot,id);}
 function render(){
  const query=fold(search.value.trim()),cost=coins.value;
  const found=catalog.filter(g=>(!cost||Number(g.coins)===Number(cost))&&(!query||fold(g.name).includes(query)||String(g.id).includes(query)));
  status.textContent=found.length+' hediye';grid.replaceChildren();
  for(const gift of found.slice(0,limit)){
   const button=document.createElement('button');button.type='button';button.className='slot-gift-option';button.dataset.catalogGift=String(gift.id);button.setAttribute('aria-pressed',String(gift.id===selected));
   const image=document.createElement('img');image.src=gift.image;image.alt='';image.loading='lazy';image.decoding='async';
   const name=document.createElement('strong');name.textContent=gift.name;
   const coin=document.createElement('span');coin.textContent=(Number(gift.coins)||0).toLocaleString('tr-TR')+' coin';
   button.append(image,name,coin);button.addEventListener('click',()=>choose(String(gift.id)));grid.append(button);
  }
  more.hidden=limit>=found.length;
 }
 search.addEventListener('input',()=>{limit=60;render();});coins.addEventListener('change',()=>{limit=60;render();});
 for(const button of dialog.querySelectorAll('[data-coins]'))button.addEventListener('click',()=>{coins.value=button.dataset.coins;limit=60;render();});
 more.addEventListener('click',()=>{limit+=60;render();});dialog.querySelector('[data-gift-clear]').addEventListener('click',()=>choose(''));
 dialog.querySelector('[data-gift-close]').addEventListener('click',()=>dialog.close());
 return {open(index,id){slot=index;selected=id;limit=60;search.value='';coins.value='';dialog.querySelector('h2').textContent=(index+1)+'. slot · Hediye seç';render();dialog.showModal();search.focus();},close(){dialog.close();}};
}
