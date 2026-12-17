import {winnerAudioURL} from './media.mjs';

export class WinnerSound {
  constructor(room){
    this.room=room;this.initialized=false;this.previous='';this.lastKey='';
    this.audio=new Audio(winnerAudioURL());this.audio.id='winner-audio';this.audio.preload='auto';this.audio.hidden=true;this.audio.volume=0.75;document.body.append(this.audio);
    this.audio.addEventListener('ended',()=>document.documentElement.dataset.winnerAudio='ended');
  }
  update(snapshot,allowAuto=true){
    const state=snapshot.state,presentation=snapshot.presentation||{};
    this.audio.volume=Math.max(0,Math.min(1,presentation.soundVolume??0.75));
    this.audio.muted=presentation.soundEnabled===false;
    if(this.audio.muted)this.audio.pause();
    if(state.phase!=='finished'&&this.previous==='finished'){this.audio.pause();this.audio.currentTime=0;document.documentElement.dataset.winnerAudio='stopped';}
    const key=this.room+':'+(state.runId||'legacy-'+state.round);
    if(state.phase==='finished'&&state.winners.length&&key!==this.lastKey){
      this.lastKey=key;let stored='';try{stored=sessionStorage.getItem('winner-sound:'+this.room)||'';}catch{}
      if(this.initialized&&['running','paused'].includes(this.previous)&&stored!==key){
        try{sessionStorage.setItem('winner-sound:'+this.room,key);}catch{}
        if(allowAuto&&!this.audio.muted&&this.audio.volume>0)void this.play();
      }
    }
    this.previous=state.phase;this.initialized=true;
  }
  async play(){
    this.audio.currentTime=0;
    try{await this.audio.play();document.documentElement.dataset.winnerAudio='playing';document.documentElement.dataset.winnerPlays=String(Number(document.documentElement.dataset.winnerPlays||0)+1);return true;}
    catch{document.documentElement.dataset.winnerAudio='blocked';return false;}
  }
}
