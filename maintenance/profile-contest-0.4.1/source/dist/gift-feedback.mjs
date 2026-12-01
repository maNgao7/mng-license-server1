import {esc,icon,icons,format} from './view.mjs';
import {SLOT_COLORS} from './core.mjs';

export class GiftChime {
  constructor(){
    this.volume=0.4;this.enabled=true;this.voices=new Set();
    this.unlock=()=>{if(this.context?.state==='suspended')void this.context.resume().catch(()=>{});};
    document.addEventListener('pointerdown',this.unlock);document.addEventListener('keydown',this.unlock);
  }
  stop(){for(const voice of this.voices)try{voice.stop();}catch{}this.voices.clear();}
  async play(){
    if(!this.enabled||this.volume<=0)return false;
    try{
      const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)return false;
      this.context??=new Audio();
      if(this.context.state!=='running')await this.context.resume();
      if(this.context.state!=='running'){document.documentElement.dataset.giftAudio='blocked';return false;}
      // Bound polyphony during streaks so many gifts never turn into a loud wall of sound.
      if(this.voices.size>=8)return false;
      const now=this.context.currentTime;
      for(const [frequency,delay] of [[784,0],[1174.66,0.065]]){
        const oscillator=this.context.createOscillator(),gain=this.context.createGain(),start=now+delay;
        oscillator.type='sine';oscillator.frequency.value=frequency;
        gain.gain.setValueAtTime(0,start);gain.gain.linearRampToValueAtTime(0.065*this.volume,start+0.012);gain.gain.exponentialRampToValueAtTime(0.0001,start+0.26);
        oscillator.connect(gain);gain.connect(this.context.destination);this.voices.add(oscillator);
        oscillator.onended=()=>{this.voices.delete(oscillator);oscillator.disconnect();gain.disconnect();};
        oscillator.start(start);oscillator.stop(start+0.28);
      }
      document.documentElement.dataset.giftAudio='playing';
      document.documentElement.dataset.giftPlays=String(Number(document.documentElement.dataset.giftPlays||0)+1);return true;
    }catch{document.documentElement.dataset.giftAudio='blocked';return false;}
  }
  close(){this.stop();document.removeEventListener('pointerdown',this.unlock);document.removeEventListener('keydown',this.unlock);void this.context?.close().catch(()=>{});}
}

export class GiftFeedback {
  constructor(anchor,catalog){
    this.catalog=catalog;this.seen=new Set();this.pending=[];this.active=new Set();this.timers=new Set();this.sound=new GiftChime();
    this.root=document.createElement('div');this.root.className='gift-bubbles';this.root.setAttribute('role','log');this.root.setAttribute('aria-live','polite');this.root.setAttribute('aria-label','Hediye destekleri');anchor.append(this.root);
  }
  clear(){for(const timer of this.timers)clearTimeout(timer);this.timers.clear();this.active.clear();this.pending=[];this.root.replaceChildren();this.sound.stop();}
  update(snapshot,allowSound=true){
    const receipts=snapshot.giftReceipts||[],presentation=snapshot.presentation||{};
    this.sound.enabled=allowSound&&presentation.giftSoundEnabled!==false&&snapshot.state.phase!=='finished';
    this.sound.volume=presentation.giftVolume??0.4;
    if(!this.sound.enabled||this.sound.volume===0)this.sound.stop();
    const epoch=snapshot.epoch||'',run=snapshot.state.runId||'';
    if(!this.initialized||epoch!==this.epoch){
      this.clear();this.seen=new Set(receipts.map(event=>event.id));this.initialized=true;this.epoch=epoch;this.run=run;return;
    }
    if(this.run!==run){this.clear();this.run=run;}
    if(presentation.giftBubbles===false||snapshot.state.phase==='finished')this.clear();
    for(const event of receipts){
      if(this.seen.has(event.id))continue;this.seen.add(event.id);
      if(this.seen.size>512)this.seen.delete(this.seen.values().next().value);
      const age=(snapshot.time||Date.now())-event.at;
      if(age<0||age>12000||event.runId!==run||snapshot.state.phase==='finished')continue;
      if(this.sound.enabled)void this.sound.play();
      if(presentation.giftBubbles!==false)this.pending.push({...event,expires:Date.now()+Math.max(0,12000-age)});
    }
    this.pending=this.pending.slice(-96);this.pump();
  }
  later(callback,ms){const timer=setTimeout(()=>{this.timers.delete(timer);callback();},ms);this.timers.add(timer);}
  pump(){
    while(this.active.size<3&&this.pending.length){
      const event=this.pending.shift();if(event.expires<Date.now())continue;
      const gift=this.catalog.find(g=>g.id===event.giftId),bubble=document.createElement('div');bubble.className='gift-bubble';bubble.dataset.receipt=event.id;
      bubble.style.setProperty('--gift-color',SLOT_COLORS[event.slot]||'#e7b44f');
      const target=event.slot===null?'Yayına hediye gönderdi':`${event.slot+1} · ${event.target||'Desteklenen profil'}`;
      const status=event.scored?'+'+format(event.points)+' FPS':event.status==='no-choice'?'Henüz çerçeve seçmedi':event.status==='paused'?'Duraklatıldı · FPS eklenmedi':event.status==='unknown-value'?'Coin bilgisi bekleniyor':'Tur dışında · FPS eklenmedi';
      bubble.innerHTML=`<span class="gift-bubble-art">${gift?`<img src="${esc(gift.image)}" alt="">`:icon('gift')}</span><div class="gift-bubble-copy"><strong dir="auto">${esc(event.sender)}</strong><span class="gift-bubble-target">${icon('arrow-up-right')}<span dir="auto">${esc(target)}</span></span><small>${esc(event.giftName)} ×${format(event.repeat)}</small></div><strong class="gift-bubble-points ${event.scored?'':'unscored'}">${esc(status)}</strong>`;
      this.active.add(bubble);this.root.append(bubble);icons();
      this.later(()=>{bubble.classList.add('leaving');this.later(()=>{bubble.remove();this.active.delete(bubble);this.pump();},240);},3400);
    }
  }
  close(){this.clear();this.sound.close();this.root.remove();}
}
