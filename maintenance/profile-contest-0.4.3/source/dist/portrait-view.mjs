const pending=new WeakMap(),decoding=new WeakMap();
// A cache association may become ready after the first 202/404. Retry only images
// still owned by this view, and never remove a decoded original while waiting.
export function decodePortrait(image,owned=()=>image.isConnected){
  if(decoding.has(image))return decoding.get(image);
  const source=image.getAttribute('src');
  const task=(async()=>{
    for(let attempt=0;attempt<6;attempt++){
      try{await image.decode();return;}catch(error){
        if(attempt===5||!owned())throw error;
        await new Promise(resolve=>setTimeout(resolve,Math.min(4000,350*2**attempt)));
        if(!owned())throw error;
        const url=new URL(source,document.baseURI);url.searchParams.set('portraitRetry',String(attempt+1));image.src=url.href;
      }
    }
  })();decoding.set(image,task);return task;
}
export function retainPortraits(root,oldImages,selector){
  for(const row of root.querySelectorAll('[data-portrait-id]')){
    const old=oldImages.get(row.dataset.portraitId),next=row.querySelector(selector);
    if(!old||!old.complete||!old.naturalWidth){if(next)void decodePortrait(next).catch(()=>{});continue;}
    if(!next){pending.delete(old);row.querySelector('.empty-portrait,.winner-placeholder')?.remove();row.querySelector('.portrait-aperture,.winner-portrait,.top-photo')?.append(old);continue;}
    if(old.getAttribute('src')===next.getAttribute('src')){pending.delete(old);next.replaceWith(old);continue;}
    next.replaceWith(old);pending.set(old,next);
    decodePortrait(next,()=>pending.get(old)===next&&root.contains(old)).then(()=>{if(pending.get(old)===next&&root.contains(old)){pending.delete(old);old.replaceWith(next);}})
      .catch(()=>{if(pending.get(old)===next)pending.delete(old);});
  }
}
export const portraitImages=(root,selector)=>new Map([...root.querySelectorAll('[data-portrait-id]')].map(row=>[row.dataset.portraitId,row.querySelector(selector)]));
