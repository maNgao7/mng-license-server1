import {followWidgetState} from './tournament-state-feed.mjs';
import {createPostArenaEffects} from './post-arena-effects.mjs';
const fmt=new Intl.NumberFormat('tr-TR'),n=v=>Math.max(0,Number(v)||0);
const WINNER_MS=2000;
const VOTE_BUBBLE_MS=1200,VOTE_BUBBLE_LIMIT=4;
const flameIcon='<svg class="streak-icon" viewBox="0 0 32 48" aria-hidden="true"><path fill="#ee7d22" d="M18 1c3 11-6 15-3 23 3-2 5-6 5-10 7 7 11 13 11 21 0 8-6 13-15 13S1 42 1 34c0-8 5-14 9-19-1 7 0 10 2 12C9 15 20 11 18 1Z"/><path fill="#ffc845" d="M18 16c1 8-5 11-3 17 2-1 4-3 5-6 4 4 6 7 6 11 0 6-4 9-10 9S6 43 6 37c0-5 3-9 6-12-1 5 0 7 2 8-1-7 5-11 4-17Z"/><path fill="#fff2a6" d="M17 31c-1 5 4 7 4 11 0 3-2 5-5 5s-5-2-5-5c0-4 4-6 6-11Z"/></svg>';
const profileFor=(s,side)=>side==='left'?s.owner:s.opponent;
export const safeImage=v=>typeof v==='string'&&/^(https:|data:image\/|\.?\/)/.test(v)?v:'';
export function setPortrait(img,p,quality){
  if(!p){img.hidden=true;img.removeAttribute('src');delete img.dataset.pending;return;}
  const src=safeImage(p.avatarUrl)||safeImage(p.avatarFallbackUrl);
  if(!src||src===img.dataset.pending||src===img.getAttribute('src'))return;
  img.dataset.pending=src;const pending=new Image();
  pending.onload=()=>{if(img.dataset.pending!==src)return;img.src=src;img.hidden=false;img.dataset.ready='';img.dataset.quality=Math.min(pending.naturalWidth,pending.naturalHeight)>=512?'hd':'preview';if(quality)quality.textContent=img.dataset.quality==='hd'?'HD':'Fotoğraf';};
  pending.onerror=()=>{if(img.dataset.pending===src&&p.avatarFallbackUrl&&p.avatarFallbackUrl!==src)setPortrait(img,{...p,avatarUrl:p.avatarFallbackUrl,avatarFallbackUrl:''},quality);};pending.src=src;
}
export function followPostBar({streamUrl,stateUrl,render}){return followWidgetState({streamUrl,stateUrl,render,valid:s=>typeof s?.phase==='string',isActive:s=>s.phase==='running'||s.phase==='paused',snapshotKey:s=>JSON.stringify(s)});}
function createVoteBubbles(stage){
  const pools={left:[],right:[]};let round,sequence=0,serverTime=null,observedAt=performance.now();
  function remove(entry){clearTimeout(entry.timer);setPortrait(entry.img,null);entry.node.remove();const pool=pools[entry.side],index=pool.indexOf(entry);if(index>=0)pool.splice(index,1);}
  function clear(){for(const pool of Object.values(pools))for(const entry of [...pool])remove(entry);}
  return {
    render(s){
      const stamp=Number(s.time);if(Number.isFinite(stamp)&&(serverTime===null||stamp>serverTime)){serverTime=stamp;observedAt=performance.now();}
      const arena=s.postArena,cue=arena?.impact,key=JSON.stringify([arena?.roundId,arena?.startedAt]);
      const next=Number.isSafeInteger(cue?.sequence)?cue.sequence:0;
      // Seed every initial/round snapshot: reconnects must not replay old votes.
      if(key!==round){clear();round=key;sequence=next;return;}
      const fresh=next>sequence;sequence=Math.max(sequence,next);
      if(s.phase!=='running'||!s.owner||!s.opponent){clear();return;}
      const pool=pools[cue?.side];if(!pool)return;
      if(!fresh){const entry=pool.find(item=>item.sequence===next);if(entry&&cue.voter)setPortrait(entry.img,cue.voter);return;}
      const time=serverTime===null?Date.now():serverTime+Math.max(0,performance.now()-observedAt);
      const age=time-Number(cue.at);if(!Number.isFinite(age)||age<0||age>=VOTE_BUBBLE_MS)return;
      const frame=stage.querySelector('.duelist-'+cue.side+' .portrait-wrap');if(!frame)return;
      if(pool.length>=VOTE_BUBBLE_LIMIT)remove(pool[0]);
      const slot=[0,1,2,3].find(value=>!pool.some(entry=>entry.slot===value));
      const node=stage.ownerDocument.createElement('span');node.className='arena-vote-bubble';node.setAttribute('aria-hidden','true');
      node.style.setProperty('--vote-slot',slot);node.style.animationDelay=-age+'ms';
      node.innerHTML='<span class="arena-vote-avatar"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 23v-3a8 8 0 0 1 16 0v3Z"/></svg><img alt="" hidden></span><b>+1</b>';
      const img=node.querySelector('img'),entry={node,img,side:cue.side,sequence:next,slot,timer:null};
      frame.append(node);pool.push(entry);if(cue.voter)setPortrait(img,cue.voter);
      entry.timer=setTimeout(()=>remove(entry),VOTE_BUBBLE_MS-age);
    },
    destroy:clear,
  };
}
function renderDonors(ol,rows=[]){
  const key=JSON.stringify(rows);if(ol.dataset.key===key)return;ol.dataset.key=key;ol.replaceChildren();
  if(!rows.length){const p=document.createElement('p');p.className='donors-empty';p.textContent='İlk desteğin burada parlasın';ol.append(p);return;}
  for(const [i,row] of rows.slice(0,100).entries()){
    const li=document.createElement('li');li.className='arena-donor';if(!i)li.classList.add('donor-leader');
    const img=document.createElement('img');img.alt='';setPortrait(img,row.profile);
    const body=document.createElement('div'),name=document.createElement('b');name.textContent=row.profile?.nickname||row.profile?.username||'İzleyici';body.append(name);
    for(const g of (row.gifts||[]).slice(0,3)){const line=document.createElement('small'),icon=document.createElement('img');icon.alt='';icon.src=safeImage(g.image)||'./api/gift-image?id='+encodeURIComponent(g.id);icon.onerror=()=>{icon.hidden=true;};line.append(icon,document.createTextNode(`${g.name||'Hediye'} ×${fmt.format(n(g.count))}`));body.append(line);}
    const total=document.createElement('strong');total.textContent=fmt.format(n(row.coins));total.title='Yayın boyunca gönderilen coin';body.append(total);li.append(img,body);ol.append(li);
  }
}
export function mountDuelWidget(root=document,{viewMode='profiles',editor=false}={}){
  const host=root.querySelector?.('#duel-stage')||root.body||root;host.className='arena-viewport';host.dataset.view=viewMode;
  host.innerHTML=`<div class="arena-stage"><div class="arena-surface"></div><i class="arena-light light-left"></i><i class="arena-light light-right"></i>
    <section class="arena-score-header" aria-label="Oy dağılımı">
      ${['left','right'].map((s,i)=>`<div class="vote-call vote-${s}"><span class="vote-word"><b>${i+1}</b> yaz</span></div>`).join('')}
      <div class="arena-clock" role="timer" aria-label="Tur süresi"><svg class="clock-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><circle cx="12" cy="13" r="8"/><path d="M9 2h6M12 5V2m0 6v5l3 2" stroke-linecap="round"/></svg><div><small data-phase>Süre</small><strong data-clock>2:00</strong></div></div>
      <div class="duel-share-track"><i data-side-fill="left"></i><i data-side-fill="right"></i>${['left','right'].map(s=>`<div class="arena-score ${s}-score"><b data-score="${s}">0</b><span data-percent="${s}">%50</span></div>`).join('')}<i class="bar-divider"></i></div>
    </section>
    ${['left','right'].map((s,i)=>`<aside class="arena-supporters supporters-${s}"><h3>${i?'Sağın':'Solun'} yıldızları ✧</h3><ol data-donors="${s}"></ol></aside>`).join('')}
    <section class="arena-profiles">${['left','right'].map((s,i)=>`<article class="duelist duelist-${s}" data-side="${s}"><div class="profile-rim"><div class="portrait-wrap"><span class="profile-placeholder"><b>${i+1}</b><span>Bir profil seç</span></span><img class="profile-image" data-avatar="${s}" alt="" hidden><div class="portrait-shade"></div><span class="profile-gift" aria-hidden="true"><img src="${i?'./gifts/5269.png':'./gifts/5655.png'}" alt=""></span><span class="quality-chip" data-quality="${s}">Fotoğraf</span><span class="streak-chip" data-streak="${s}" hidden>${flameIcon}<b data-streak-count="${s}">0</b><span>seri</span></span><div class="profile-name"><strong data-name="${s}">Oyuncu bekleniyor</strong></div></div></div>${editor?`<button class="profile-select-button" data-pick="${s}">＋ Profil seç</button>`:''}</article>`).join('')}<div class="arena-versus" aria-label="Karşılaşma"><span>VS</span></div></section>
    <footer class="arena-queue" hidden><div data-queue></div></footer>
    <section class="arena-result" hidden role="status" aria-live="polite"><div class="winner-rays" aria-hidden="true"></div><div class="winner-content"><small class="winner-label">KAZANAN</small><img data-winner-avatar alt="" hidden><strong data-winner-name></strong></div></section>
    <section class="arena-winners" hidden><header><span>♛</span><div><small>Kazananlar</small><h2>Yayının yıldızları</h2></div><span>✦</span></header><ol data-winners></ol><p data-winners-empty>Yeni bir hikâye, yeni bir yıldız.</p></section></div>`;
  const stage=host.firstElementChild,$=q=>stage.querySelector(q),effects=createPostArenaEffects(stage),voteBubbles=createVoteBubbles(stage);let state,seenAt=0,lastResult='',winnerTimer=null,queueKey='',winnersKey='',closed=false;
  const resize=()=>{const k=(host.clientWidth||1180)/1180;stage.style.transform=`scale(${k})`;host.style.height=820*k+'px';};const observer=new ResizeObserver(resize);observer.observe(host);resize();
  const clock=()=>{if(!state)return;const idle=state.phase==='idle',ms=idle?n(state.durationSeconds??120)*1000:Math.max(0,n(state.remainingMs)-(state.phase==='running'?performance.now()-seenAt:0)),seconds=Math.ceil(ms/1000);$('[data-clock]').textContent=idle||seconds>=60?`${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,'0')}`:String(seconds);$('.arena-clock').classList.toggle('clock-final',state.phase==='running'&&ms<=5000);};const timer=setInterval(clock,100);
  function renderStreaks(s){
    if(!s||closed)return;
    const streaks=Object.fromEntries(['left','right'].map(side=>{const value=Number(s.arena?.streaks?.[side]);return[side,profileFor(s,side)&&Number.isFinite(value)?Math.max(0,Math.floor(value)):0];}));
    const preferred=s.lastResult?.winnerSide,incumbent=streaks[preferred]>0?preferred:streaks.left||streaks.right?(streaks.right>streaks.left?'right':'left'):null;
    for(const side of ['left','right']){const chip=$('[data-streak="'+side+'"]');chip.hidden=side!==incumbent||!$('.arena-result').hidden;$('[data-streak-count="'+side+'"]').textContent=fmt.format(streaks[side]);}
  }
  function render(s){
    if(!s||closed)return;state=s;seenAt=performance.now();host.dataset.phase=s.phase||'idle';clock();$('[data-phase]').textContent=({running:'Kalan süre',paused:'Duraklatıldı',finished:'Tur bitti',idle:'Süre'})[s.phase]||'Süre';
    const scores=s.totalScores||s.scores||{},sum=n(scores.left)+n(scores.right),pct=sum?Math.round(n(scores.left)/sum*100):50;
    $('[data-percent="left"]').textContent=`%${pct}`;$('[data-percent="right"]').textContent=`%${100-pct}`;
    $('[data-side-fill="left"]').style.width=pct+'%';$('[data-side-fill="right"]').style.width=(100-pct)+'%';
    $('.duel-share-track').style.setProperty('--balance',pct+'%');
    const leader=n(scores.left)===n(scores.right)?'tie':n(scores.left)>n(scores.right)?'left':'right';
    $('.arena-score-header').dataset.leading=leader;
    for(const side of ['left','right']){
      $('[data-score="'+side+'"]').textContent=fmt.format(n(scores[side]));
      const p=profileFor(s,side);
      const card=$('.duelist-'+side);card.classList.toggle('has-profile',!!p);$('[data-name="'+side+'"]').textContent=p?.nickname||p?.username||'Oyuncu bekleniyor';setPortrait($('[data-avatar="'+side+'"]'),p,$('[data-quality="'+side+'"]'));
      $('[data-quality="'+side+'"]').hidden=!p;
      renderDonors($('[data-donors="'+side+'"]'),s.arena?.donors?.[side]);
    }
    const queue=s.participation?.entries||s.joinQueue?.entries||[],signature=JSON.stringify(queue);if(signature!==queueKey){queueKey=signature;const holder=$('[data-queue]');holder.replaceChildren();const label=document.createElement('small');label.textContent='Sırada';holder.append(label);for(const e of queue.slice(0,6)){const img=document.createElement('img');img.alt=e.profile?.username||'';setPortrait(img,e.profile);holder.append(img);}if(queue.length>6){const b=document.createElement('b');b.textContent='+'+(queue.length-6);holder.append(b);}}
    effects.render(s);voteBubbles.render(s);const result=s.phase==='finished'&&s.lastResult?.winner,overlay=$('.arena-result');
    if(!result){clearTimeout(winnerTimer);winnerTimer=null;overlay.hidden=true;}
    else{const key=result.username+':'+s.lastResult.winnerSide+':'+s.lastResult.endedAt;if(lastResult!==key){
      lastResult=key;clearTimeout(winnerTimer);winnerTimer=null;
      const endedAt=Number(s.lastResult.endedAt),time=Number(s.time),age=Number.isFinite(endedAt)?Math.max(0,(Number.isFinite(time)?time:Date.now())-endedAt):WINNER_MS,remaining=Math.max(0,WINNER_MS-age);
      overlay.hidden=!remaining;
      if(remaining){setPortrait($('[data-winner-avatar]'),result);$('[data-winner-name]').textContent=result.nickname||result.username;winnerTimer=setTimeout(()=>{overlay.hidden=true;winnerTimer=null;renderStreaks(state);},remaining);}
    }}
    renderStreaks(s);
    const winners=s.winners||s.arena?.winners||[],wk=JSON.stringify(winners);$('.arena-winners').hidden=viewMode!=='winners';
    if(wk!==winnersKey){winnersKey=wk;$('[data-winners]').replaceChildren();$('[data-winners-empty]').hidden=!!winners.length;for(const [i,row] of winners.slice(0,20).entries()){const li=document.createElement('li'),img=document.createElement('img'),name=document.createElement('strong'),wins=document.createElement('span'),rank=document.createElement('b');img.alt='';setPortrait(img,row.profile);name.textContent=row.profile?.nickname||row.profile?.username;wins.textContent=fmt.format(n(row.wins))+' galibiyet';rank.textContent=i?String(i+1):'♛';li.append(rank,img,name,wins);$('[data-winners]').append(li);}}
  }
  return {render,destroy(){closed=true;clearInterval(timer);clearTimeout(winnerTimer);observer.disconnect();effects.destroy();voteBubbles.destroy();host.replaceChildren();}};
}
