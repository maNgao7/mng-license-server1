import { loveLandscape } from './tournament-love-landscape.mjs';

// A single lightweight illustrated landscape, moved between active screens.
// No effects are placed over profile photos or receive user input.
export function mountLoveArt(stage) {
  const doc = stage.ownerDocument;
  const backdrop = doc.createElement('div');
  backdrop.className = 'love-landscape';
  backdrop.setAttribute('aria-hidden','true');
  backdrop.innerHTML = loveLandscape;
  const air = doc.createElement('div');
  air.className='love-air';
  air.setAttribute('aria-hidden','true');
  for(let i=0;i<26;i++){
    const ember=doc.createElement('i');
    ember.className=i%5===0?'love-heart-ember':'love-ember';
    ember.style.setProperty('--x', ((i*37+7)%100)+'%');
    ember.style.setProperty('--delay', (-i*.77)+'s');
    ember.style.setProperty('--speed', (6+i%5*1.3)+'s');
    ember.style.setProperty('--size', (.2+i%4*.10)+'cqw');
    ember.style.setProperty('--drift', (i%2===0?-2.5:2.5)+'cqw');
    air.append(ember);
  }
  return {
    setEnabled(enabled,panel){
      stage.classList.toggle('love-mode',enabled===true);
      if(enabled&&panel&&air.parentElement!==panel)panel.prepend(backdrop,air);
      else if(!enabled){backdrop.remove();air.remove();}
    },
    destroy(){backdrop.remove();air.remove();stage.classList.remove('love-mode');}
  };
}
