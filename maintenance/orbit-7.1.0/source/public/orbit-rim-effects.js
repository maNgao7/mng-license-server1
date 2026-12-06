/* MNG Orbit — layered metallic rotor rims, revision 3.
 * API: {tierForMass, draw, tiers, outerScale}. Tiers are ONE-BASED 1..5.
 * Draw ALL rims BEFORE ALL portraits, then labels; x/y/radius in caller coordinates.
 * time is deterministic seconds. Caller owns animation and culling.
 * Reserve outerScale * radius (2.35r) for culling AND labels.
 * Solid metal stays within 1.31r; electricity/sparks use the full 2.35r.
 * Optional impact=0..1 is the caller's fading contact intensity (default 0).
 * Pass a continuously accumulated time for smooth pre-/post-battle speed changes.
 * Face + one-screen-pixel gap is clipped out. No gameplay writes, clock,
 * RNG, timers or retained particles. quality='low' / numeric <.75 batches
 * geometry and cuts fixed counts for 100 players, keeping both blade layers,
 * branching electricity, flames and flying hot sparks at EVERY tier.
 * Caller state/transform/clip/alpha are preserved; current path is reset.
 */
(function (root) {
  'use strict';
  const TAU = Math.PI * 2, INNER = 1.025, OUTER = 2.35;
  const tiers = Object.freeze([
    Object.freeze({id:1,key:'wireblade',name:'Kıvılcım Testeresi',minMass:300}),
    Object.freeze({id:2,key:'razor',name:'Voltaj Rotoru',minMass:500}),
    Object.freeze({id:3,key:'arc',name:'Yıldırım Tacı',minMass:1000}),
    Object.freeze({id:4,key:'inferno',name:'Cehennem Türbini',minMass:2500}),
    Object.freeze({id:5,key:'storm',name:'Fırtına Reaktörü',minMass:5000})
  ]);
  function tierForMass(mass) {
    if(typeof mass!=='number'||Number.isNaN(mass))return 1;
    for(let i=tiers.length-1;i>0;i--)if(mass>=tiers[i].minMass)return tiers[i].id;
    return 1;
  }
  function color(h,s,l,a){return 'hsla('+h+','+s+'%,'+l+'%,'+a+')';}
  function fract(n){return n-Math.floor(n);}
  function point(ctx,r,a,move){
    const x=Math.cos(a)*r,y=Math.sin(a)*r;
    if(move)ctx.moveTo(x,y);else ctx.lineTo(x,y);
  }
  function circle(ctx,r,ink,width,start=0,end=TAU){
    ctx.beginPath();ctx.arc(0,0,r,start,end);ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.stroke();
  }
  function annulus(ctx,inside,outside,ink){
    ctx.beginPath();ctx.arc(0,0,outside,0,TAU);ctx.moveTo(inside,0);
    ctx.arc(0,0,inside,0,TAU,true);ctx.fillStyle=ink;ctx.fill('evenodd');
  }
  function metal(ctx,hue,low){
    if(low)return '#b4c9d7';
    const g=ctx.createLinearGradient(-1.3,-.9,1.3,1.1);
    g.addColorStop(0,'#f5fbff');g.addColorStop(.2,'#536c80');
    g.addColorStop(.37,'#c8dce7');g.addColorStop(.46,'#f4fcff');
    g.addColorStop(.52,'#51687d');g.addColorStop(.73,color(hue,18,66,1));
    g.addColorStop(.89,'#2d4358');g.addColorStop(1,'#d5e3ed');return g;
  }
  // Sculpted crescent wings, with air between blades instead of a cog outline.
  // Each entire layer is batched; the reverse layer remains readable at 80px.
  function bladeLayer(ctx,count,base,reach,phase,direction,finish,accent,low){
    ctx.beginPath();
    for(let i=0;i<count;i++){
      const a=phase+i*TAU/count,d=direction;
      point(ctx,base,a-.06*d,true);
      ctx.bezierCurveTo(Math.cos(a+.04*d)*(base+.045),Math.sin(a+.04*d)*(base+.045),
        Math.cos(a+.2*d)*(reach-.015),Math.sin(a+.2*d)*(reach-.015),
        Math.cos(a+.36*d)*reach,Math.sin(a+.36*d)*reach);
      ctx.bezierCurveTo(Math.cos(a+.41*d)*(reach-.02),Math.sin(a+.41*d)*(reach-.02),
        Math.cos(a+.53*d)*(base+.045),Math.sin(a+.53*d)*(base+.045),
        Math.cos(a+.49*d)*base,Math.sin(a+.49*d)*base);
      point(ctx,base+.018,a+.28*d);
      ctx.bezierCurveTo(Math.cos(a+.22*d)*(base+.025),Math.sin(a+.22*d)*(base+.025),
        Math.cos(a+.08*d)*(base+.012),Math.sin(a+.08*d)*(base+.012),
        Math.cos(a-.06*d)*base,Math.sin(a-.06*d)*base);
      ctx.closePath();
    }
    ctx.fillStyle=finish;ctx.fill('evenodd');
    ctx.strokeStyle='#182c40';ctx.lineWidth=low?.014:.02;ctx.stroke();
    if(low){ctx.strokeStyle='#d4e6f0';ctx.lineWidth=.006;ctx.stroke();return;}
    // Silver bevel and recessed colored inlay are independent of the body fill.
    ctx.beginPath();
    for(let i=0;i<count;i++){
      const a=phase+i*TAU/count,d=direction;
      point(ctx,base+.025,a+.065*d,true);
      ctx.bezierCurveTo(Math.cos(a+.13*d)*(reach-.06),Math.sin(a+.13*d)*(reach-.06),
        Math.cos(a+.23*d)*(reach-.012),Math.sin(a+.23*d)*(reach-.012),
        Math.cos(a+.36*d)*reach,Math.sin(a+.36*d)*reach);
    }
    ctx.strokeStyle='#eefaff';ctx.lineWidth=low?.008:.011;ctx.stroke();
    ctx.beginPath();
    for(let i=0;i<count;i++){
      const a=phase+i*TAU/count,d=direction;
      point(ctx,base+.026,a+.16*d,true);point(ctx,reach-.045,a+.31*d);
    }
    ctx.strokeStyle=accent;ctx.lineWidth=low?.012:.015;ctx.stroke();
  }
  function rotorFilaments(ctx,phase,low,tier){
    const count=low?3:5;
    for(let layer=0;layer<2;layer++){
      const r=layer?1.267:1.116,spin=phase*(layer?-.83:.61);
      ctx.beginPath();
      for(let i=0;i<count;i++){
        const a=spin+i*TAU/count;
        point(ctx,r,a,true);ctx.arc(0,0,r,a,a+.2+layer*.12+tier*.008);
      }
      ctx.strokeStyle=layer?'rgba(207,227,243,.48)':'rgba(117,158,184,.72)';
      ctx.lineWidth=low?.007:.008;ctx.stroke();
    }
  }
  function energyTrails(ctx,r,phase,hue,low){
    // Tapered comet arcs replace the continuous neon zigzag / gear outline.
    const segments=low?2:3,count=low?2:3;
    for(let j=0;j<segments;j++){
      ctx.beginPath();
      for(let i=0;i<count;i++){
        const a=phase+i*TAU/count+j*.18;
        point(ctx,r,a,true);ctx.arc(0,0,r,a,a+.18);
      }
      ctx.strokeStyle=color(hue,95,76,.18+.25*j);ctx.lineWidth=.008+j*.006;ctx.stroke();
    }
  }
  function lightning(ctx,count,tier,phase,time,hue,low){
    const segments=low?5:9,tick=Math.floor(time*18);
    ctx.beginPath();
    for(let i=0;i<count;i++){
      const a=-phase*.54+i*TAU/count,span=.56+tier*.035;
      for(let j=0;j<=segments;j++){
        const p=j/segments,jitter=Math.sin(tick*1.7+i*8.3+j*19.7);
        point(ctx,1.46+Math.sin(p*Math.PI)*(.16+tier*.022)+jitter*.065,a+p*span,j===0);
      }
      // Two outward zigzag forks per bolt, also present in tier 1 / low detail.
      for(let b=0;b<2;b++){
        const origin=a+span*(.33+b*.34);
        const reach=1.87+tier*.034+.065*Math.sin(tick+i*2.8+b);
        point(ctx,1.62,origin,true);point(ctx,1.76,origin+.065);
        point(ctx,1.73,origin+.13);point(ctx,reach,origin+.19);
      }
    }
    ctx.strokeStyle=color(hue,100,60,.2);ctx.lineWidth=low?.055:.075;ctx.stroke();
    ctx.strokeStyle=color(hue,100,72,.95);ctx.lineWidth=low?.023:.025;ctx.stroke();
    if(!low){ctx.strokeStyle='#f4ffff';ctx.lineWidth=.008;ctx.stroke();}
  }
  function sparkPath(ctx,count,time,phase,heads){
    ctx.beginPath();
    for(let i=0;i<count;i++){
      const life=time*1.35+i*.618034,age=fract(life);
      const a=i*2.399963+Math.floor(life)*.73+phase*.16+age*.21,r=1.36+age*.85;
      if(heads){
        const size=.012+.015*(1-age);
        ctx.moveTo(Math.cos(a)*r+size,Math.sin(a)*r);ctx.arc(Math.cos(a)*r,Math.sin(a)*r,size,0,TAU);
      }else{point(ctx,r-.08-age*.12,a-.035-age*.035,true);point(ctx,r,a);}
    }
  }
  function sparks(ctx,count,time,phase,low,spectral){
    sparkPath(ctx,count,time,phase,false);
    ctx.strokeStyle=spectral?'rgba(183,93,255,.55)':'rgba(255,106,21,.7)';
    ctx.lineWidth=low?.035:.045;ctx.stroke();
    ctx.strokeStyle=spectral?'#8cffff':'#ffce62';ctx.lineWidth=.013;ctx.stroke();
    if(!low){sparkPath(ctx,count,time,phase,true);ctx.fillStyle=spectral?'#f4f2ff':'#fff4c6';ctx.fill();}
  }
  function flamePath(ctx,count,phase,time,length,core){
    ctx.beginPath();
    for(let i=0;i<count;i++){
      const a=phase+i*TAU/count,flicker=.5+.5*Math.sin(time*10+i*2.7);
      const tip=1.4+length*(core?.63:1)*(.72+flicker*.28),bend=a+.3+(core?.18:.31);
      point(ctx,1.32,a-.035,true);
      ctx.bezierCurveTo(Math.cos(a-.07)*1.65,Math.sin(a-.07)*1.65,
        Math.cos(bend-.19)*tip,Math.sin(bend-.19)*tip,Math.cos(bend)*tip,Math.sin(bend)*tip);
      ctx.bezierCurveTo(Math.cos(bend-.22)*(tip-.19),Math.sin(bend-.22)*(tip-.19),
        Math.cos(a+.03)*1.5,Math.sin(a+.03)*1.5,Math.cos(a+.025)*1.32,Math.sin(a+.025)*1.32);
      ctx.closePath();
    }
  }
  function flames(ctx,count,phase,time,length,low,spectral){
    flamePath(ctx,count,phase,time,length,false);
    ctx.fillStyle=spectral?'rgba(129,65,255,.52)':'rgba(255,56,9,.68)';ctx.fill();
    ctx.strokeStyle=spectral?'rgba(201,124,255,.5)':'rgba(255,131,17,.5)';
    ctx.lineWidth=low?.02:.035;ctx.stroke();
    flamePath(ctx,count,phase,time,length,true);ctx.fillStyle=spectral?'rgba(95,224,255,.8)':'#ffb52e';ctx.fill();
    if(!low){ctx.strokeStyle=spectral?'#e8f9ff':'#fff3ab';ctx.lineWidth=.012;ctx.stroke();}
  }
  function plasma(ctx,count,phase,time,hue,low){
    for(let i=0;i<count;i++){
      const a=-phase*.74+i*TAU/count,reach=1.97+.085*Math.sin(time*4+i);
      ctx.beginPath();point(ctx,1.48,a,true);
      ctx.bezierCurveTo(Math.cos(a+.13)*2.15,Math.sin(a+.13)*2.15,
        Math.cos(a+.48)*2.25,Math.sin(a+.48)*2.25,Math.cos(a+.86)*reach,Math.sin(a+.86)*reach);
      ctx.strokeStyle=color(hue+(i%2?65:0),100,62,.2);ctx.lineWidth=low?.05:.085;ctx.stroke();
      ctx.strokeStyle=i%2?'#f0b4ff':'#89f9ff';ctx.lineWidth=.021;ctx.stroke();
      if(!low){ctx.strokeStyle='#f5faff';ctx.lineWidth=.009;ctx.stroke();}
    }
  }
  function contactGlints(ctx,impact,phase,low){
    const count=low?3:6;
    ctx.beginPath();
    for(let i=0;i<count;i++){
      const a=phase*.17+i*TAU/count;
      point(ctx,1.22,a-.035,true);point(ctx,1.29+impact*.11,a);
      point(ctx,1.22,a+.035);point(ctx,1.26,a);ctx.closePath();
      point(ctx,1.36,a+.07,true);point(ctx,1.48+impact*.17,a+.12);
    }
    ctx.strokeStyle='rgba(255,211,140,'+impact*.9+')';ctx.lineWidth=.017;ctx.stroke();
  }
  function draw(ctx,options){
    if(!ctx||!options)return;
    const {x=0,y=0,radius,mass=300,selected=false,boosted=false,quality='high'}=options;
    if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(radius)||radius<=0||radius>1e6)return;
    const tier=tierForMass(mass);
    const low=quality==='low'||quality==='reduced'||quality===false||(typeof quality==='number'&&quality<.75);
    const time=Number.isFinite(options.time)?Math.max(-1e7,Math.min(1e7,options.time)):0;
    const impact=Number.isFinite(options.impact)?Math.max(0,Math.min(1,options.impact)):0;
    const hue=Number.isFinite(options.hue)?((options.hue%360)+360)%360:185;
    const nextMass=tier<5?tiers[tier].minMass:10000;
    const growth=Number.isFinite(mass)?Math.max(0,Math.min(1,(mass-tiers[tier-1].minMass)/(nextMass-tiers[tier-1].minMass))):0;
    const phase=time*(1.04+tier*.19)*(boosted?1.6:1);
    const energyHue=tier===2?42:tier===4?24:tier===5?265:187+(hue-180)*.12;
    const view=ctx.getTransform();
    const viewScale=Math.max(1e-6,Math.min(Math.hypot(view.a,view.b),Math.hypot(view.c,view.d)));
    const inner=Math.min(1.5,Math.max(INNER,1+1/(radius*viewScale)));
    ctx.save();
    try{
      ctx.translate(x,y);ctx.scale(radius,radius);
      ctx.globalCompositeOperation='source-over';ctx.shadowBlur=0;ctx.shadowOffsetX=0;ctx.shadowOffsetY=0;
      ctx.filter='none';ctx.lineCap='round';ctx.lineJoin='round';ctx.miterLimit=2;ctx.setLineDash([]);ctx.lineDashOffset=0;
      ctx.beginPath();ctx.arc(0,0,OUTER,0,TAU);ctx.moveTo(inner,0);ctx.arc(0,0,inner,0,TAU,true);ctx.clip('evenodd');
      // Energy sits behind exposed rotating metal and is restricted to the annulus.
      ctx.globalCompositeOperation='lighter';
      if(tier<=2)flames(ctx,tier+2,phase*.64,time,tier===1?.34:.48,low,false);
      if(tier===4)flames(ctx,low?7:12,phase*.67,time,.79,low,false);
      if(tier===5){flames(ctx,low?5:8,phase*.59,time,.73,low,true);plasma(ctx,low?4:8,phase,time,energyHue,low);}
      lightning(ctx,low?(tier===3?5:2+Math.floor(tier/2)):3+tier,tier,phase,time,energyHue,low);
      ctx.globalCompositeOperation='source-over';
      const finish=metal(ctx,hue,low);
      bladeLayer(ctx,low?Math.min(6,tier+2):tier+2,1.137,1.272+tier*.003+growth*.008,
        -phase*.71,-1,tier===4?'#8297a9':'#617b91',color(energyHue,75,74,.85),low);
      bladeLayer(ctx,low?Math.min(6,tier+2):tier+2,1.071,1.215+tier*.004+growth*.01,
        phase,1,finish,color(energyHue,70,72,.8),low);
      annulus(ctx,1.039,1.071,finish);circle(ctx,1.044,'#e5f3fc',.008);circle(ctx,1.078,'#344f65',.008);
      rotorFilaments(ctx,phase,low,tier);
      ctx.globalCompositeOperation='lighter';
      energyTrails(ctx,1.32,-phase*1.34,energyHue,low);
      if(tier>=2)energyTrails(ctx,1.57,phase*.5,energyHue,low);
      if(tier===3&&!low)lightning(ctx,4,tier,-phase*.67,time+.17,207,false);
      sparks(ctx,low?6+tier*2:20+tier*5,time,phase,low,tier===5);
      if(impact>0)contactGlints(ctx,impact,phase,low);
      ctx.globalCompositeOperation='source-over';
      if(selected){
        circle(ctx,Math.max(1.036,inner+.011),'#fff1ae',.025);
        for(let i=0;i<4;i++)circle(ctx,2.16,'#fff1ae',.025,i*TAU/4-.09,i*TAU/4+.09);
      }
      if(boosted){
        ctx.beginPath();for(let i=0;i<2;i++){
          const a=-phase+i*Math.PI;point(ctx,2.02,a-.12,true);point(ctx,2.28,a);point(ctx,2.02,a+.12);
        }ctx.strokeStyle='#d6fff5';ctx.lineWidth=.035;ctx.stroke();
      }
    }finally{ctx.restore();ctx.beginPath();}
  }
  root.OrbitRimEffects=Object.freeze({tierForMass,draw,tiers,outerScale:OUTER});
})(globalThis);
