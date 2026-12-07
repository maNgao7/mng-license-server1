const splitView=new URL(location.href).searchParams.get('view')==='bar'?'bar':'profiles';
document.body.dataset.splitView=splitView;
let splitBar={scores:{left:0,right:0},gifts:{}},splitTimer={kalanSaniye:60,calisiyorMu:false},splitReceived=Date.now();
function receive(message){
 if(message.type==='battleState'){battleState=message.state||{};if(battleState.bar)splitBar=battleState.bar;}
 else if(message.type==='timerState'){splitTimer=message.state||splitTimer;splitReceived=Date.now();}
 else if(message.type==='barState'){splitBar=message.state||message.bar||{};if(Number.isFinite(splitBar.remainingMs)){splitTimer={...splitTimer,kalanSaniye:splitBar.remainingMs/1000,calisiyorMu:splitBar.phase==='running'};splitReceived=Date.now();}}
 else if(message.type==='gift-animasyon-ayarla'){applyGiftAnim(message.tur,message.hiz);}
 else return;
 renderSplit();
}
function renderSplit(){
 const selected=[];
 for(const side of ['left','right']){
  const state=battleState||{},identity=String(state[side+'PhotoUser']||state[side+'Username']||'').replace(/^@+/,''),raw=state[side+'PhotoUrl'];
  const present=typeof state[side+'Selected']==='boolean'?state[side+'Selected']:!!raw||!!state[side+'Link']||!!(identity&&!/^OYUNCU\s*[12]$/i.test(identity));
  const card=document.querySelector('.player.'+side);card.hidden=!present;selected.push(present);
  const photo=document.getElementById(side+'Avatar');
  if(present)setNativePortrait(photo,identity||side,picture(side,state),fallback(side));else{photo.removeAttribute('src');}
  document.getElementById(side+'Name').textContent='';document.getElementById(side+'Score').textContent='';
  const gift=splitBar.gifts?.[side]||{id:side==='left'?'5655':'5269',image:'/assets/gift-images/'+(side==='left'?'5655':'5269')+'.png'};
  const giftImage=document.getElementById(side+'BarGift'),source=asset(gift.image||'');
  if(source&&giftImage.getAttribute('src')!==source)giftImage.src=source;
  giftImage.hidden=!source;
  const count=splitBar.phase==='finished'?0:Math.max(0,Number(splitBar.scores?.[side])||0);
  document.getElementById(side+'BarCount').textContent=count.toLocaleString('tr-TR');
 }
 document.querySelector('.arena').hidden=!selected.some(Boolean);
 const left=splitBar.phase==='finished'?0:Number(splitBar.scores?.left)||0,right=splitBar.phase==='finished'?0:Number(splitBar.scores?.right)||0,share=left+right?left/(left+right)*100:50;
 document.getElementById('powerLeft').style.width=share+'%';document.getElementById('powerRight').style.width=(100-share)+'%';
 if(splitView==='profiles')background(battleState?.backgroundVideo||'');
 applyGiftAnim(battleState?.giftAnimasyonTuru||'yok',battleState?.giftAnimasyonHizi||3);
 updateSplitClock();
}
function updateSplitClock(){
 const elapsed=splitTimer.calisiyorMu?(Date.now()-splitReceived)/1000:0;
 document.getElementById('timer').textContent=time(Math.ceil(Math.max(0,Number(splitTimer.kalanSaniye||0)-elapsed)));
 document.getElementById('timer').classList.toggle('warning',splitTimer.calisiyorMu&&splitTimer.kalanSaniye<=10&&splitTimer.kalanSaniye>0);
}
const splitClockLoop=setInterval(updateSplitClock,200);
window.addEventListener('pagehide',()=>{clearInterval(splitClockLoop);clearTimeout(reconnectTimer);ws?.close();},{once:true});
