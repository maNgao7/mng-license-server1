(() => {
 'use strict';
 const box=document.getElementById('gifts'),rows=new Map();
 function render(snapshot){
  if(!snapshot||!Array.isArray(snapshot.slots))return;
  const slots=snapshot.slots.slice(0,4),keep=new Set();
  for(const slot of slots){
   const key=String(slot.slot),id=String(slot.id);keep.add(key);let row=rows.get(key);
   if(!row){const element=document.createElement('div'),img=document.createElement('img'),value=document.createElement('b');element.className='gift';element.append(img,value);box.append(element);row={element,img,value,count:-1,id:''};rows.set(key,row)}
   if(row.id!==id){row.id=id;row.img.src='/gift-assets/'+encodeURIComponent(id)+'.png';row.img.alt=String(slot.name||'Hediye');row.count=-1}
   const count=Math.max(0,Number(slot.count)||0);
   if(row.count>=0&&count>row.count){row.element.classList.remove('hit');void row.element.offsetWidth;row.element.classList.add('hit')}
   row.count=count;row.value.textContent=count.toLocaleString('tr-TR');
  }
  for(const [key,row]of rows)if(!keep.has(key)){row.element.remove();rows.delete(key)}
 }
 // Read-only display. No game engine, profile data, LIVE owner or write API.
 fetch('/api/orbit-gifts',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(render).catch(()=>{});
 const source=new EventSource('/api/orbit-gifts/events');source.onmessage=e=>{try{render(JSON.parse(e.data))}catch{}};
 addEventListener('pagehide',()=>source.close(),{once:true});
 if(new URLSearchParams(location.search).get('preview')==='1'){
  // Preview-only samples never enter shared live counters.
  addEventListener('message',e=>{if(e.origin===location.origin&&e.source===parent&&e.data?.type==='orbit-gift-preview')render(e.data.snapshot)});
 }
})();
