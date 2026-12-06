(function(root) {
  'use strict';
  const HIT_COOLDOWN_MS=650, HIT_FLASH_MS=180, RECOIL_MS=360, CONTACT_SCALE=1.18;
  const inertia=item=>Math.sqrt(Math.max(300,Math.min(120000,Number(item.mass)||300))/300);
  // Separate touching metal rims without injecting velocity every frame.
  function contact(first,second,radius) {
    const dx=first.x-second.x,dy=first.y-second.y,distance=Math.hypot(dx,dy);
    const a=radius(first.mass)*CONTACT_SCALE,b=radius(second.mass)*CONTACT_SCALE;
    if(distance>a+b)return null;
    const nx=distance>.001?dx/distance:(String(first.id)<String(second.id)?-1:1),ny=distance>.001?dy/distance:0;
    const invA=1/inertia(first),invB=1/inertia(second),weight=invA+invB;
    return {nx,ny,depth:Math.max(0,a+b-distance),shareA:invA/weight,shareB:invB/weight,
      x:first.x-nx*a,y:first.y-ny*a};
  }
  function separateContact(first,second,touch) {
    const depth=touch.depth+.05;
    first.x+=touch.nx*depth*touch.shareA;first.y+=touch.ny*depth*touch.shareA;
    second.x-=touch.nx*depth*touch.shareB;second.y-=touch.ny*depth*touch.shareB;
  }
  function rebound(first,second,touch,now) {
    const closing=Math.max(0,-((first.vx-second.vx)*touch.nx+(first.vy-second.vy)*touch.ny));
    const separationSpeed=460+Math.min(180,closing*.22),impulse=closing+separationSpeed;
    first.vx+=touch.nx*impulse*touch.shareA;first.vy+=touch.ny*impulse*touch.shareA;
    second.vx-=touch.nx*impulse*touch.shareB;second.vy-=touch.ny*impulse*touch.shareB;
    for(const item of [first,second]){
      const speed=Math.hypot(item.vx,item.vy);
      if(speed>820){item.vx*=820/speed;item.vy*=820/speed;}
      item.recoilUntil=now+RECOIL_MS;
      item.recoilSpeedLimit=Math.max(250,Math.hypot(item.vx,item.vy));
    }
  }
  function stats(mass) {
    const value=Number.isFinite(mass)&&mass>0?mass:300;
    return {maxHp:Math.max(1,Math.round(value/3)),damage:Math.max(1,Math.round(value/30))};
  }
  function growHealth(item,nextMass) {
    const previousMax=Number.isFinite(item.maxHp)?item.maxHp:stats(item.mass).maxHp;
    const previousHp=Number.isFinite(item.hp)?item.hp:previousMax;
    const next=stats(nextMass);
    return {...next,hp:previousHp<=0?0:Math.max(0,Math.min(next.maxHp,previousHp+next.maxHp-previousMax))};
  }
  // Compute both hits from the same living pair, before removing either profile.
  function exchange(first,second) {
    if(!Number.isFinite(first.hp)||!Number.isFinite(second.hp)||first.hp<=0||second.hp<=0)return null;
    return {firstHp:Math.max(0,first.hp-stats(second.mass).damage),secondHp:Math.max(0,second.hp-stats(first.mass).damage)};
  }
  function opponents(item,others) {
    let similar=null,smaller=null,threat=null,similarDistance=Infinity,smallerDistance=Infinity,threatDistance=Infinity;
    for(const other of others){
      if(other===item||other.hp<=0)continue;
      const distance=Math.hypot(other.x-item.x,other.y-item.y),ratio=other.mass/item.mass;
      if(ratio>=.7&&ratio<=1.43&&distance<similarDistance){similar=other;similarDistance=distance;}
      if(ratio<1&&distance<smallerDistance){smaller=other;smallerDistance=distance;}
      if(ratio>1.45&&distance<threatDistance){threat=other;threatDistance=distance;}
    }
    return {target:similar||smaller,threat:threatDistance<900?threat:null};
  }
  class PairCooldown {
    hits=new Map();
    nextPrune=0;
    tryHit(first,second,now) {
      if(!Number.isFinite(now)||first===second)return false;
      if(now>=this.nextPrune){
        for(const [key,entry] of this.hits)if(now-entry.at>=HIT_COOLDOWN_MS)this.hits.delete(key);
        this.nextPrune=now+1000;
      }
      const ids=[String(first),String(second)].sort(),key=JSON.stringify(ids),last=this.hits.get(key);
      if(last&&now-last.at<HIT_COOLDOWN_MS)return false;
      this.hits.set(key,{ids,at:now});return true;
    }
    forget(id){for(const [key,entry] of this.hits)if(entry.ids.includes(String(id)))this.hits.delete(key);}
    reset(){this.hits.clear();this.nextPrune=0;}
  }
  root.OrbitCombatRules=Object.freeze({HIT_COOLDOWN_MS,HIT_FLASH_MS,RECOIL_MS,CONTACT_SCALE,stats,growHealth,exchange,opponents,contact,separateContact,rebound,PairCooldown});
})(globalThis);
