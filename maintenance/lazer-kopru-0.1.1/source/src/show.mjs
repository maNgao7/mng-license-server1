import {LaserScene} from './scene.mjs';
const failure=document.getElementById('failure');
const scene=new LaserScene(document.getElementById('scene'),message=>{failure.textContent=message;failure.hidden=false;});
window.laserDiagnostics=()=>scene.metrics();
let revision=-1,epoch='',connected=false;
function accept(snapshot){if(!snapshot?.queue)return;if(snapshot.epoch!==epoch){epoch=snapshot.epoch;revision=-1;}if(snapshot.revision<revision)return;revision=snapshot.revision;scene.update(snapshot);}
try{
 await scene.ready;accept(await(await fetch('/api/state')).json());document.documentElement.dataset.ready='true';
 const events=new EventSource('/api/events');events.onopen=()=>connected=true;events.onmessage=e=>{try{accept(JSON.parse(e.data));}catch{}};events.onerror=()=>connected=false;
 const timer=setInterval(async()=>{if(!connected)try{accept(await(await fetch('/api/state')).json());}catch{}},2000);
 window.addEventListener('pagehide',()=>{events.close();clearInterval(timer);scene.close();});
}catch(error){failure.textContent=error.message;failure.hidden=false;}
