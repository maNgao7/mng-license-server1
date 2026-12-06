(function(root){
  'use strict';
  let activePreview=null;
  function stopPreview(){
    if(!activePreview)return;
    activePreview.pause();activePreview.removeAttribute('src');activePreview.load();activePreview.remove();activePreview=null;
  }
  function decorate(button,src,poster){
    const image=document.createElement('img');image.src=poster;image.alt='';image.loading='lazy';image.decoding='async';button.prepend(image);
    function preview(){
      stopPreview();
      const video=document.createElement('video');video.muted=true;video.loop=true;video.playsInline=true;video.preload='none';video.src=src;
      activePreview=video;button.prepend(video);video.play().catch(()=>{});
    }
    button.addEventListener('mouseenter',preview);button.addEventListener('focus',preview);
    button.addEventListener('mouseleave',stopPreview);button.addEventListener('blur',stopPreview);
  }
  async function init(select){
    const stage=document.querySelector('.background-stage'),options=document.querySelector('.background-options');
    if(!stage||!options)return;
    for(const button of options.querySelectorAll('[data-background]')){
      const index=Number(button.dataset.background),video=stage.querySelector('video[data-background="'+index+'"]');
      if(video){video.poster='/background-previews/orbit-'+(index+1)+'.jpg';decorate(button,video.getAttribute('src'),video.poster);}
    }
    let items=[];
    try{const response=await fetch('/api/backgrounds');if(response.ok)items=await response.json();}catch{}
    if(!Array.isArray(items))items=[];
    // Static fallback also supports an already-running older preview server.
    if(!items.length){try{const response=await fetch('/background-library.json');if(response.ok){const value=await response.json();if(Array.isArray(value))items=value;}}catch{}}
    for(const [offset,item] of items.entries()){
      if(typeof item.src!=='string'||!/^\/(?:shared-backgrounds|background-library)\/[^/]+\.mp4$/i.test(item.src))continue;
      const index=4+offset,video=document.createElement('video'),button=document.createElement('button');
      video.className='background-video';video.dataset.background=index;video.muted=true;video.loop=true;video.playsInline=true;video.preload='none';video.src=item.src;video.poster=item.poster||'';stage.append(video);
      button.className='background-option';button.dataset.background=index;button.type='button';button.setAttribute('aria-label',item.name||'Arka plan '+(index+1));
      const number=document.createElement('span'),name=document.createElement('b');number.textContent=String(index+1).padStart(2,'0');name.textContent=item.name||'Arka plan '+(index+1);button.append(number,name);
      decorate(button,item.src,item.poster||'');button.addEventListener('click',()=>select(index));options.append(button);
    }
    let saved=0;try{saved=Number(localStorage.getItem('mng_orbit_selected_background'))||0;}catch{}
    select(saved);
    document.getElementById('backgroundButton')?.addEventListener('click',()=>{if(document.getElementById('backgroundMenu').hidden)stopPreview();});
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stopPreview();});
    root.addEventListener('pagehide',stopPreview);
  }
  root.OrbitBackgrounds=Object.freeze({init,stopPreview});
})(globalThis);
