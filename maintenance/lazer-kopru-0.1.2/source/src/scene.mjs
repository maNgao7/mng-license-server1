import * as THREE from '../assets/three.module.js';
import {textPaths,mapBridge,transformPaths,partialPaths,marqueePaths,heartPath,wingPaths,rabbitPaths,butterflyPaths} from './vectors.mjs';
const clamp=x=>Math.max(0,Math.min(1,x));
const ease=x=>{x=clamp(x);return x*x*(3-2*x);};
export class LaserScene {
  constructor(canvas,onError){
    this.canvas=canvas;this.settings={intensity:.8,water:.6,beams:.65,quality:'high',showHearts:true};this.current=null;this.font=null;this.lastText='';this.text=[];this.frameTimes=[];this.frameCount=0;
    this.renderer=new THREE.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'});
    this.renderer.setClearColor(0x05070b);this.renderer.setPixelRatio(1);
    this.layer=document.createElement('canvas');this.layer.width=1080;this.layer.height=1920;this.ctx=this.layer.getContext('2d',{alpha:true});
    this.texture=new THREE.CanvasTexture(this.layer);this.texture.minFilter=THREE.LinearFilter;this.texture.generateMipmaps=false;
    this.trafficLayer=document.createElement('canvas');this.trafficLayer.width=720;this.trafficLayer.height=1280;this.trafficCtx=this.trafficLayer.getContext('2d');this.trafficTexture=new THREE.CanvasTexture(this.trafficLayer);this.trafficTexture.minFilter=THREE.LinearFilter;this.trafficTexture.generateMipmaps=false;
    this.uniforms={photo:{value:null},laser:{value:this.texture},trafficTex:{value:this.trafficTexture},time:{value:0},water:{value:.6},rocking:{value:.45},strength:{value:.8}};
    this.material=new THREE.ShaderMaterial({uniforms:this.uniforms,vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`
      precision highp float;
      uniform sampler2D photo;uniform sampler2D laser;uniform sampler2D trafficTex;uniform float time;uniform float water;uniform float rocking;uniform float strength;varying vec2 vUv;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      void main(){
        float roll=(sin(time*.71)*.0032+sin(time*1.29+.7)*.0011)*rocking;
        vec2 boat=vUv-.5;boat.x*=.5625;
        boat=mat2(cos(roll),-sin(roll),sin(roll),cos(roll))*boat;
        boat.x/=.5625;boat=boat*(.990-max(0.,rocking-1.)*.012)+.5;
        boat.y+=(sin(time*.93)*.0018+sin(time*.47)*.0011)*rocking;
        vec2 uv=boat;float y=1.-uv.y;float sea=smoothstep(.700,.714,y);float depth=clamp((y-.705)/.295,0.,1.);
        float wave=sin(uv.y*760.+sin(uv.x*30.+time*.5)*2.+time*1.7)+sin(uv.y*1300.+time*2.8+uv.x*120.)*.35;
        uv.x+=wave*(.00022+.0018*depth)*sea*water;
        uv.y+=sin(uv.x*80.+time*.7+uv.y*180.)*.0005*sea*water;
        vec3 bg=texture2D(photo,clamp(uv,0.,1.)).rgb;
        float glimmer=(sin(uv.x*310.+uv.y*510.+time*2.)*.5+.5)*sea*depth*water;
        bg*=1.+(glimmer-.25)*.033;
        vec4 light=texture2D(laser,boat);light.rgb*=light.a;
        vec4 traffic=texture2D(trafficTex,boat);bg=mix(bg,traffic.rgb,traffic.a);
        // Fragmented green reflection follows the current projection, over real water.
        float projectedX=uv.x+wave*.008*(.3+depth);
        vec4 projection=texture2D(laser,vec2(projectedX,1.-(.484+projectedX*.100)));
        vec3 reflected=projection.rgb*projection.a;
        float ripple=pow(max(0.,sin(uv.y*1100.+uv.x*40.+time*2.5)),14.)*.65+.10;
        bg+=reflected*vec3(.12,.8,.18)*sea*ripple*(1.-depth*.72)*.12*strength;
        vec3 result=bg+light.rgb*strength;
        float grain=(hash(gl_FragCoord.xy+floor(time*12.))-.5)*.006;
        gl_FragColor=vec4(result+grain,1.);
      }`});
    this.scene=new THREE.Scene();this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2,2),this.material));this.camera=new THREE.Camera();
    canvas.addEventListener('webglcontextlost',event=>{event.preventDefault();this.contextLost=true;onError?.('Görüntü bağlantısı kesildi. Pencereyi yeniden aç.');});
    this.resizeObserver=new ResizeObserver(()=>this.resize());this.resizeObserver.observe(canvas.parentElement);
    this.ready=Promise.all([new THREE.TextureLoader().loadAsync('./assets/bridge-reference-v2.webp'),fetch('./assets/laser-glyphs.json').then(r=>{if(!r.ok)throw Error('Lazer yazı tipi yüklenemedi.');return r.json();})]).then(([photo,font])=>{photo.minFilter=THREE.LinearFilter;photo.generateMipmaps=false;this.photo=photo;this.font=font;this.uniforms.photo.value=photo;this.resize();this.running=true;this.startTime=performance.now();this.previous=this.startTime;this.animate(this.startTime);}).catch(error=>{onError?.(error.message);throw error;});
  }
  drawTraffic(t){
    const ctx=this.trafficCtx,w=this.trafficLayer.width,h=this.trafficLayer.height;ctx.clearRect(0,0,w,h);
    const density=this.settings.traffic??.65;if(density<=0)return;
    const count=Math.round(10+density*20);
    for(let i=0;i<count;i++){
      const lane=i%2,direction=lane===0?1:-1,seed=(i*.61803398875)%1,truck=i%9===0;
      const speed=(truck ? .0105 : .015)+(i%4)*.0012,u=((seed+t*speed*direction)%1+1)%1;
      const x=(-.04+u*.84)*w,y=(.454+u*.088+lane*.003)*h;
      const scale=1-u*.48,bodyW=(truck?14:7)*scale,bodyH=(truck?6.0:2.6)*scale;
      ctx.save();ctx.translate(x,y);ctx.rotate(.218);
      ctx.fillStyle=truck?'#4b5257':'#30353a';ctx.fillRect(-bodyW/2,-bodyH,bodyW,bodyH);
      if(truck){ctx.fillStyle='#73787a';ctx.fillRect(-bodyW/2,-bodyH,bodyW*.72,bodyH*.72);ctx.fillStyle='#222a2f';ctx.fillRect(bodyW*.23,-bodyH*.65,bodyW*.24,bodyH*.65);}
      const front=direction*bodyW*.5;
      const glow=ctx.createRadialGradient(front,-bodyH*.23,0,front,-bodyH*.23,5.5*scale);glow.addColorStop(0,lane===0?'rgba(235,247,231,.85)':'rgba(255,45,32,.7)');glow.addColorStop(1,'rgba(255,160,90,0)');ctx.fillStyle=glow;ctx.fillRect(front-6*scale,-bodyH-6*scale,12*scale,12*scale);
      ctx.fillStyle=lane===0?'#eff9de':'#ff4539';ctx.fillRect(front-.5,-bodyH*.65,1.6*scale,1.1*scale);ctx.fillRect(front-.5,-bodyH*.10,1.6*scale,1.1*scale);
      ctx.strokeStyle=lane===0?'rgba(255,248,209,.20)':'rgba(255,45,35,.22)';ctx.lineWidth=.7;ctx.beginPath();ctx.moveTo(front,0);ctx.lineTo(front-direction*6*scale,0);ctx.stroke();ctx.restore();
    }
  }
  resize(){const box=this.canvas.parentElement.getBoundingClientRect(),max=this.settings.quality==='balanced'?720:1080;const w=Math.min(max,Math.round(box.width*Math.min(devicePixelRatio,1.75)));this.renderer.setSize(w,Math.round(w*16/9),false);}
  update(snapshot){this.current=snapshot.queue.current;const previous=this.settings.quality;this.settings=snapshot.settings;this.timeOffset=snapshot.time-Date.now();if(previous!==this.settings.quality)this.resize();}
  drawPaths(paths,alpha=1){
    const ctx=this.ctx,w=this.layer.width,h=this.layer.height;
    const stroke=(width,color,blur)=>{ctx.beginPath();for(const p of paths){if(!p.length)continue;ctx.moveTo(p[0][0]*w,p[0][1]*h);for(let i=1;i<p.length;i++)ctx.lineTo(p[i][0]*w,p[i][1]*h);}ctx.lineWidth=width;ctx.strokeStyle=color;ctx.shadowColor='#24ff34';ctx.shadowBlur=blur;ctx.stroke();};
    ctx.globalAlpha=alpha;ctx.lineJoin='round';ctx.lineCap='round';
    ctx.globalAlpha=alpha*.22;stroke(2.4,'#13d431',3);ctx.globalAlpha=alpha*.94;stroke(1.9,'#44fb53',.75);ctx.globalAlpha=alpha*.42;stroke(.48,'#b0ff9d',0);ctx.shadowBlur=0;ctx.globalAlpha=1;
  }
  lasers(paths,t,alpha){
    const ctx=this.ctx,w=this.layer.width,h=this.layer.height,beam=this.settings.beams*alpha;
    if(beam<.01||!paths.length)return;
    const points=paths.flat(),source=[.26+Math.sin(t*.13)*.025,1.04];
    ctx.globalCompositeOperation='lighter';
    // A faint fan, then thin individually scanned beams: no solid green wash.
    const gradient=ctx.createLinearGradient(source[0]*w,h,.5*w,.40*h);gradient.addColorStop(0,'rgba(18,230,45,0)');gradient.addColorStop(.45,'rgba(18,230,45,.008)');gradient.addColorStop(1,'rgba(18,230,45,.016)');
    ctx.globalAlpha=beam;ctx.fillStyle=gradient;ctx.beginPath();ctx.moveTo(source[0]*w,source[1]*h);const first=points[0],last=points.at(-1);ctx.lineTo(first[0]*w,first[1]*h);ctx.lineTo(last[0]*w,last[1]*h);ctx.fill();
    const total=32;for(let i=0;i<total;i++){
      const index=Math.floor((i/total+Math.sin(t*1.3+i*2.4)*.022+2)%1*points.length),p=points[index];
      ctx.strokeStyle=`rgba(42,255,63,${.07+.09*(.5+.5*Math.sin(i*2.17+t))})`;ctx.lineWidth=i%5===0?1.2:.7;
      ctx.beginPath();ctx.moveTo(source[0]*w,source[1]*h);ctx.lineTo(p[0]*w,p[1]*h);ctx.stroke();
    }ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';
  }
  draw(t){
    const ctx=this.ctx;ctx.clearRect(0,0,this.layer.width,this.layer.height);if(!this.font||!this.current)return;
    const current=this.current,elapsed=current?(Date.now()+(this.timeOffset||0)-current.startedAt)/1000:0;
    const duration=current?.duration||10;
    const envelope=current?ease(elapsed/.5)*ease((duration-elapsed)/.7):.55;
    if(envelope<=0)return;
    const writing=current?ease(elapsed/1.6):1;
    const text=current?.text||'';
    if(this.lastText!==text){this.lastText=text;this.text=textPaths(text,this.font);}
    const projected=transformPaths(marqueePaths(this.text,elapsed/duration,this.settings),mapBridge);
    const decorations=[];
    if(current?.type==='heart'){
      if(current?.type==='heart'){
        const pulse=1+Math.sin(t*3.5)*.025;
        const shape=[heartPath(),...wingPaths(-1,t*1.8),...wingPaths(1,t*1.8)];
        for(const offset of [.30,.64])for(const p of shape)decorations.push(p.map(([x,y])=>[offset+x*.115*pulse,.391+y*.048*pulse]));
      }
    }
    if(current?.type==='rabbit'){
      const run=(elapsed*.15)%1.4-.2,hop=Math.max(0,Math.sin(t*10.5))*.013;
      for(const p of rabbitPaths(t*10.5))decorations.push(p.map(([x,y])=>[.1+run*.8+x*.12,.430+y*.055-hop]));
    }
    if(current?.type==='butterfly'){
      for(let i=0;i<3;i++){
        const cx=.46+Math.sin(elapsed*.65+i*2.5)*.20,cy=.37+Math.sin(elapsed*.83+i*1.9)*.05-i*.018;
        for(const p of butterflyPaths(t*7.5+i*2))decorations.push(p.map(([x,y])=>[cx+x*.074,cy+y*.044]));
      }
    }
    this.lasers([...projected,...decorations],t,envelope);
    this.drawPaths(projected,envelope);
    if(decorations.length)this.drawPaths(partialPaths(decorations,writing),envelope*.95);
    // A moving scanner dot follows the written contour and adds the real laser sparkle.
    const vertices=projected.flat();if(vertices.length){const p=vertices[Math.floor((t*.48%1)*vertices.length)],x=p[0]*this.layer.width,y=p[1]*this.layer.height;ctx.globalAlpha=envelope*.8;ctx.fillStyle='#d9ffd8';ctx.shadowColor='#3aff52';ctx.shadowBlur=7;ctx.beginPath();ctx.arc(x,y,.9,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.globalAlpha=1;}
  }
  animate(now){
    if(!this.running||this.contextLost)return;this.raf=requestAnimationFrame(t=>this.animate(t));
    const delta=now-this.previous;this.previous=now;if(delta<1000&&delta>0){this.frameTimes.push(delta);if(this.frameTimes.length>120)this.frameTimes.shift();}
    const t=(now-this.startTime)/1000;this.draw(t);this.drawTraffic(t);this.texture.needsUpdate=true;this.trafficTexture.needsUpdate=true;this.uniforms.time.value=t;this.uniforms.water.value=this.settings.water;this.uniforms.rocking.value=this.settings.rocking??.45;this.uniforms.strength.value=this.settings.intensity;this.renderer.render(this.scene,this.camera);this.frameCount++;
  }
  metrics(){const a=[...this.frameTimes].sort((a,b)=>a-b);return {engine:'Three.js r170 / WebGL',width:this.canvas.width,height:this.canvas.height,frames:this.frameCount,meanFrameMs:a.length?a.reduce((a,b)=>a+b)/a.length:0,p95FrameMs:a[Math.floor(a.length*.95)]||0,drawCalls:this.renderer.info.render.calls};}
  close(){this.running=false;cancelAnimationFrame(this.raf);this.resizeObserver.disconnect();this.renderer.dispose();this.texture.dispose();this.trafficTexture.dispose();this.photo?.dispose();this.material.dispose();}
}
