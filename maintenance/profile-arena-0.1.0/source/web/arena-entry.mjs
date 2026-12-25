import {mountDuelWidget,followPostBar} from './arena-widget.mjs';
import {mountProfilePicker} from './profile-picker.mjs';
import {arenaViewOptions,mountArenaPreview} from './arena-preview.mjs';

export function mountArenaEntry({doc=document,win=window,address=win.location.href,
  mount=mountDuelWidget,follow=followPostBar,mountPicker=mountProfilePicker,mountSimulation=mountArenaPreview}={}) {
  const {viewMode,editor,simulation,key}=arenaViewOptions(address,win.parent!==win);
  if(simulation){
    const preview=mountSimulation(doc);
    win.addEventListener('pagehide',()=>preview.destroy(),{once:true});
    return preview;
  }
  const view=mount(doc,{viewMode,editor});
  let picker;
  if(editor)picker=mountPicker({render:state=>{view.render(state);picker?.render(state);}});
  const suffix='?view='+(viewMode==='preview'?'admin':viewMode)+(key?'&key='+encodeURIComponent(key):'');
  const stop=follow({stateUrl:'./api/state'+suffix,streamUrl:'./api/events'+suffix,render:s=>{view.render(s);picker?.render(s);}});
  const destroy=()=>{stop();picker?.destroy();view.destroy();};
  win.addEventListener('pagehide',destroy,{once:true});
  return {destroy};
}

if(typeof window!=='undefined'&&typeof document!=='undefined')mountArenaEntry();
