import {mountDuelWidget,followPostBar} from './arena-widget.mjs';
function startBroadcast(){
  const requested=new URL(location.href).searchParams.get('view'),viewMode=['bar','votes','winners'].includes(requested)?requested:'profiles',prefix=location.pathname.split('/widget/')[0];
  function assets(v){if(typeof v==='string')return v.startsWith('/widget/')?prefix+v:v;if(Array.isArray(v))return v.map(assets);if(v&&typeof v==='object')return Object.fromEntries(Object.entries(v).map(([k,w])=>[k,assets(w)]));return v;}
  const view=mountDuelWidget(document,{viewMode}),url=prefix+'/widget/state?type=post-vs&view='+viewMode;
  const stop=followPostBar({stateUrl:url,streamUrl:url+'&transport=events',render:s=>view.render(assets(s))});
  window.addEventListener('pagehide',()=>{stop();view.destroy();},{once:true});
}
// The approved widget bundles modules inline in <head>; wait for its canvas.
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startBroadcast,{once:true});
else startBroadcast();
