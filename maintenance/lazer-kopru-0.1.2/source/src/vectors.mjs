const lerp=(a,b,t)=>a+(b-a)*t;
export function curvePath(commands){
  const paths=[];let points=[],cursor=[0,0],start=[0,0];
  for(const {command,args:a} of commands){
    if(command==='moveTo'){if(points.length>1)paths.push(points);cursor=[a[0],a[1]];start=[...cursor];points=[cursor];}
    else if(command==='lineTo'){cursor=[a[0],a[1]];points.push(cursor);}
    else if(command==='quadraticCurveTo'){
      const p=cursor;for(let j=1;j<=10;j++){const t=j/10,k=1-t;points.push([k*k*p[0]+2*k*t*a[0]+t*t*a[2],k*k*p[1]+2*k*t*a[1]+t*t*a[3]]);}cursor=[a[2],a[3]];
    }else if(command==='bezierCurveTo'){
      const p=cursor;for(let j=1;j<=14;j++){const t=j/14,k=1-t;points.push([k*k*k*p[0]+3*k*k*t*a[0]+3*k*t*t*a[2]+t*t*t*a[4],k*k*k*p[1]+3*k*k*t*a[1]+3*k*t*t*a[3]+t*t*t*a[5]]);}cursor=[a[4],a[5]];
    }else if(command==='closePath'){points.push([...start]);cursor=[...start];}
  }if(points.length>1)paths.push(points);return paths;
}
export function heartPath(){return Array.from({length:101},(_,i)=>{const t=i*Math.PI*2/100;return [16*Math.sin(t)**3/18,-(13*Math.cos(t)-5*Math.cos(2*t)-2*Math.cos(3*t)-Math.cos(4*t))/18];});}
export function textPaths(text,font){
  const chars=Array.from(text.toLocaleUpperCase('tr-TR'));
  const advances=chars.map(char=>['♡','♥','❤'].includes(char)?880:(font.glyphs[char]||font.glyphs['?']).advance+65);
  const width=advances.reduce((a,b)=>a+b,0),scale=Math.min(960/Math.max(1,width),112/font.units);
  let x=(1000-width*scale)/2;const paths=[];
  for(let i=0;i<chars.length;i++){
    if(['♡','♥','❤'].includes(chars[i]))paths.push(heartPath().map(([u,v])=>[x+440*scale+u*420*scale,60+v*420*scale]));
    else for(const path of curvePath((font.glyphs[chars[i]]||font.glyphs['?']).commands))paths.push(path.map(([u,v])=>[x+u*scale,94-v*scale]));
    x+=advances[i]*scale;
  }return paths;
}
export function mapBridge([x,y]){const u=x/1000,v=y/110;return [.07+.69*u,.461+.073*u+.043*v*(1-.38*u)];}
export function transformPaths(paths,fn){return paths.map(path=>path.map(fn));}
export function clipPathsX(paths,min,max){
  const result=[];
  for(const path of paths){
    let line=[];const flush=()=>{if(line.length>1)result.push(line);line=[];};
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],dx=b[0]-a[0];let lo=0,hi=1;
      if(Math.abs(dx)<1e-10){if(a[0]<min||a[0]>max){flush();continue;}}
      else {const t0=(min-a[0])/dx,t1=(max-a[0])/dx;lo=Math.max(0,Math.min(t0,t1));hi=Math.min(1,Math.max(t0,t1));if(lo>hi){flush();continue;}}
      const first=[lerp(a[0],b[0],lo),lerp(a[1],b[1],lo)],last=[lerp(a[0],b[0],hi),lerp(a[1],b[1],hi)];
      if(line.length&&Math.hypot(line.at(-1)[0]-first[0],line.at(-1)[1]-first[1])>1e-7)flush();
      if(!line.length)line.push(first);line.push(last);if(hi<1)flush();
    }flush();
  }return result;
}
export function marqueePaths(paths,progress,{entry=100,exit=0}={}){
  const points=paths.flat();if(!points.length)return [];
  const left=Math.min(...points.map(p=>p[0])),right=Math.max(...points.map(p=>p[0])),width=right-left;
  const start=entry*10+4,end=exit*10-width-4,offset=start+(end-start)*Math.max(0,Math.min(1,progress))-left;
  return clipPathsX(transformPaths(paths,([x,y])=>[x+offset,y]),exit*10,entry*10);
}
export function wingPaths(sign=1,phase=0){
  const spread=1+Math.sin(phase)*.09;
  const line=[[.40,-.28],[.56,-.58],[.83,-.79],[1.24,-.94],[1.45,-.90],[1.46,-.80],[1.30,-.71],[.95,-.56],[1.45,-.70],[1.57,-.65],[1.55,-.54],[1.13,-.35],[1.48,-.42],[1.60,-.34],[1.54,-.24],[1.13,-.13],[1.45,-.14],[1.51,-.04],[1.42,.03],[1.05,.03],[1.25,.09],[1.25,.19],[1.14,.23],[.72,.11],[.48,-.08]];
  return [line.map(([x,y])=>[x*sign*spread,y])];
}
export function rabbitPaths(phase){
  const cycle=Math.sin(phase),stretch=Math.cos(phase)*.12;
  const cmds=[
    {command:'moveTo',args:[-.68,.18]},
    {command:'bezierCurveTo',args:[-.96,.12,-.97,-.12,-.77,-.17]},
    {command:'bezierCurveTo',args:[-.55,-.65,.05,-.60,.24,-.34]},
    {command:'bezierCurveTo',args:[.18,-.69,.26,-1.12,.37,-1.25]},
    {command:'bezierCurveTo',args:[.47,-1.35,.54,-1.23,.49,-1.03]},
    {command:'lineTo',args:[.43,-.55]},
    {command:'bezierCurveTo',args:[.57,-.91,.72,-1.17,.81,-1.13]},
    {command:'bezierCurveTo',args:[.98,-1.06,.68,-.58,.63,-.41]},
    {command:'bezierCurveTo',args:[.88,-.38,1.00,-.25,1.08,-.09]},
    {command:'lineTo',args:[.91,.03]},
    {command:'bezierCurveTo',args:[.80,.19,.63,.17,.47,.12]},
    {command:'lineTo',args:[.39,.32+cycle*.16]},
    {command:'lineTo',args:[.73+cycle*.28,.52]},
    {command:'lineTo',args:[.45+cycle*.28,.57]},
    {command:'lineTo',args:[.02,.25]},
    {command:'bezierCurveTo',args:[-.17,.36,-.30,.32,-.40,.24]},
    {command:'lineTo',args:[-.32-cycle*.3,.53]},
    {command:'lineTo',args:[-.75-cycle*.25,.58]},
    {command:'lineTo',args:[-.87-cycle*.25,.51]},
    {command:'lineTo',args:[-.60,.37]},
    {command:'lineTo',args:[-.68,.18]},
  ];
  const paths=curvePath(cmds);paths.push([[.71,-.27],[.73,-.29],[.76,-.27],[.73,-.25],[.71,-.27]]);
  paths.push([[.35,-.56],[.39,-1.06]],[[.58,-.52],[.80,-.98]]);
  return paths.map(p=>p.map(([x,y])=>[x*(1+stretch),y]));
}
export function butterflyPaths(phase){
  const flap=.20+.80*Math.abs(Math.sin(phase)),paths=[];
  for(const sign of [-1,1]){
    const commands=[{command:'moveTo',args:[.02,0]},
      {command:'bezierCurveTo',args:[.34,-1.06,1.30,-1.04,1.15,-.28]},
      {command:'bezierCurveTo',args:[1.10,.13,.57,.08,.18,.16]},
      {command:'bezierCurveTo',args:[.76,-.06,1.08,.67,.65,.73]},
      {command:'bezierCurveTo',args:[.23,.76,.10,.30,.02,0]}];
    for(const p of curvePath(commands))paths.push(p.map(([x,y])=>[x*flap*sign,y]));
    paths.push([[.04*sign,-.10],[.28*sign,-.22],[.73*flap*sign,-.45]],[[.05*sign,.14],[.40*flap*sign,.45]]);
  }
  paths.push([[0,.44],[0,-.31]],[[0,-.26],[-.12,-.56],[-.19,-.60]],[[0,-.26],[.12,-.56],[.19,-.60]]);return paths;
}
export function pathLength(paths){let length=0;for(const p of paths)for(let i=1;i<p.length;i++)length+=Math.hypot(p[i][0]-p[i-1][0],p[i][1]-p[i-1][1]);return length;}
export function partialPaths(paths,ratio){
  let budget=pathLength(paths)*Math.max(0,Math.min(1,ratio));const result=[];
  for(const p of paths){const line=[p[0]];for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i],len=Math.hypot(b[0]-a[0],b[1]-a[1]);if(budget<len){if(budget>0)line.push([lerp(a[0],b[0],budget/len),lerp(a[1],b[1],budget/len)]);if(line.length>1)result.push(line);return result;}line.push(b);budget-=len;}if(line.length>1)result.push(line);}
  return result;
}
