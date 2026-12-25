// Private tournament chooser; shared one-gift choosers remain unchanged.
export function mountTournamentGiftPicker({endpoint,onChange=()=>{}}) {
  const cards=[...document.querySelectorAll('[data-gift-slot]')];
  const selected={left:[],right:[]};
  let side='left',catalog,loading=false,disabled=true,request,closed=false,limit=60;
  const dialog=document.createElement('dialog');
  dialog.className='gift-dialog tournament-multi-picker';
  dialog.setAttribute('aria-labelledby','gift-picker-title');
  dialog.innerHTML='<div class="gift-picker-heading"><h2 id="gift-picker-title">Bir veya iki hediye seç</h2><button class="gift-picker-close" type="button" aria-label="Kapat">×</button></div><p>Her görselin altında kendi coin/puan değeri görünür. Seçili hediyeye tekrar basarak kaldırabilirsin.</p><div class="tournament-selected-gifts"></div><label class="gift-picker-search-label">Hediye ara<input class="gift-picker-search" type="search" autocomplete="off"></label><p class="gift-picker-status" role="status" aria-live="polite"></p><div class="gift-picker-grid"></div><button class="button gift-picker-done" type="button">Seçimi tamamla</button>';
  document.body.append(dialog);
  const grid=dialog.querySelector('.gift-picker-grid'),status=dialog.querySelector('.gift-picker-status');
  const search=dialog.querySelector('input'),chosen=dialog.querySelector('.tournament-selected-gifts'),done=dialog.querySelector('.gift-picker-done');
  const normalize=gift=>({id:String(gift.id),name:String(gift.name||gift.label||'Hediye'),image:String(gift.image||''),coins:Number.isSafeInteger(Number(gift.coins))&&Number(gift.coins)>0?Number(gift.coins):1});
  function giftFigure(gift) {
    const figure=document.createElement('span');figure.className='tournament-gift-chip';
    const image=document.createElement('img');image.alt=gift.name;image.decoding='async';image.src=gift.image||endpoint('./api/gift-image?id='+encodeURIComponent(gift.id));
    const caption=document.createElement('span');caption.textContent=gift.name;
    const value=document.createElement('strong');value.className='gift-coin-value';value.textContent=String(gift.coins);value.title=gift.coins+' coin / puan';
    figure.append(image,caption,value);return figure;
  }
  function renderCards() {
    for(const card of cards){card.disabled=disabled;card.replaceChildren(...selected[card.dataset.giftSlot].map(giftFigure));}
    chosen.replaceChildren(...selected[side].map(gift=>{const button=document.createElement('button');button.type='button';button.className='tournament-selected-gift';button.append(giftFigure(gift));button.title='Seçimden çıkar';button.onclick=()=>toggle(gift);return button;}));
    done.disabled=selected[side].length===0;
  }
  function toggle(gift) {
    if(disabled)return;
    const index=selected[side].findIndex(row=>row.id===gift.id);
    if(index>=0)selected[side].splice(index,1);
    else{
      if(selected[side].length>=2){status.textContent='En fazla iki hediye seçebilirsin; önce birini kaldır.';return;}
      if(selected[side==='left'?'right':'left'].some(row=>row.id===gift.id)){status.textContent='Bu hediye diğer tarafta seçili. Farklı bir hediye seç.';return;}
      selected[side].push({...gift});
    }
    renderCards();rows();onChange();
  }
  function rows(){
    if(!catalog)return;
    const query=search.value.trim().toLocaleLowerCase('tr');
    const found=catalog.filter(row=>!query||(row.name+' '+row.coins).toLocaleLowerCase('tr').includes(query));
    const nodes=found.slice(0,limit).map(gift=>{const button=document.createElement('button');button.type='button';button.className='gift-catalog-item';button.dataset.giftId=gift.id;button.setAttribute('aria-pressed',String(selected[side].some(row=>row.id===gift.id)));button.append(giftFigure(gift));button.onclick=()=>toggle(gift);return button;});
    if(found.length>limit){const more=document.createElement('button');more.type='button';more.className='button';more.textContent='Daha fazla göster';more.onclick=()=>{limit+=60;rows();};nodes.push(more);}
    grid.replaceChildren(...nodes);status.textContent=selected[side].length+'/2 seçildi · '+found.length+' hediye';
  }
  async function load(){
    if(loading||closed)return;
    loading=true;status.textContent='Hediye kataloğu yükleniyor…';
    request=new AbortController();const timeout=setTimeout(()=>request?.abort(),10000);
    try{const response=await fetch(endpoint('./api/gifts'),{cache:'no-store',signal:request.signal});const data=await response.json();if(!response.ok)throw new Error('Katalog alınamadı.');
      const list=Array.isArray(data)?data:data.gifts;if(!Array.isArray(list))throw new Error('Katalog okunamadı.');
      catalog=[...new Map(list.filter(row=>/^\d{1,12}$/.test(String(row.id))).map(row=>[String(row.id),normalize(row)])).values()];
      for(const slot of ['left','right'])selected[slot]=selected[slot].map(gift=>catalog.find(row=>row.id===gift.id)||gift);
      if(!closed){renderCards();rows();}
    }catch(error){if(!closed){status.textContent=error.name==='AbortError'?'Katalog gecikti. Kapatıp yeniden açabilirsin.':error.message;}}
    finally{clearTimeout(timeout);loading=false;request=null;}
  }
  function open(event){if(disabled)return;side=event.currentTarget.dataset.giftSlot;limit=60;search.value='';dialog.querySelector('h2').textContent=(side==='left'?'P1':'P2')+' · bir veya iki hediye';renderCards();dialog.showModal();search.focus();if(catalog)rows();else void load();}
  for(const card of cards)card.addEventListener('click',open);
  dialog.querySelector('.gift-picker-close').onclick=()=>dialog.close();done.onclick=()=>dialog.close();search.oninput=()=>{limit=60;rows();};
  return {
    setConfig(config={}){
      for(const [slot,prefix] of [['left','rose'],['right','tiktok']]){
        const options=Array.isArray(config[prefix+'Gifts'])?config[prefix+'Gifts']:[];
        selected[slot]=(config[prefix+'GiftIds']||[]).slice(0,2).map((id,index)=>normalize(catalog?.find(row=>row.id===String(id))||options.find(row=>String(row.id)===String(id))||{id,name:index===0?config[prefix+'GiftLabel']:'Hediye',image:index===0?config[prefix+'GiftImage']:'',coins:1}));
      }renderCards();
    },
    setDisabled(value){disabled=value;renderCards();if(disabled&&dialog.open)dialog.close();},
    getSettings(){
      if(!selected.left.length||!selected.right.length)throw new Error('P1 ve P2 için en az bir hediye seç.');
      if(selected.left.some(gift=>selected.right.some(other=>other.id===gift.id)))throw new Error('İki tarafta aynı hediye olamaz.');
      const settings={};for(const [slot,prefix] of [['left','rose'],['right','tiktok']]){const gifts=selected[slot];settings[prefix+'GiftIds']=gifts.map(row=>row.id);settings[prefix+'GiftNames']=[];settings[prefix+'Gifts']=gifts.map(row=>({...row}));settings[prefix+'GiftLabel']=gifts[0].name;settings[prefix+'GiftImage']=gifts[0].image;settings[prefix+'PointsPerGift']=null;}return settings;
    },
    destroy(){closed=true;request?.abort();dialog.remove();for(const card of cards)card.removeEventListener('click',open);},
  };
}
