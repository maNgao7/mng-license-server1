import crypto from 'node:crypto';
import {ShowQueue} from './show-queue.mjs';
import {normalizeSettings} from './settings.mjs';
// Manual controls only. No stream account, event feed, SDK or remote service.
export function createController({saved={},onSettings=()=>{},now=Date.now}={}) {
  let settings=normalizeSettings(saved),revision=0,closed=false;
  const queue=new ShowQueue(),listeners=new Set(),epoch=crypto.randomUUID();
  const notify=()=>{revision++;for(const listener of listeners)listener();};
  return {
    snapshot(){return {epoch,revision,time:now(),settings:{...settings},queue:queue.snapshot(now()),mode:'manual'};},
    command(action,args={}){
      if(closed)return {ok:false,reason:'closed'};
      let result={ok:true};
      if(action==='enqueue')result=queue.enqueue({id:'manual:'+crypto.randomUUID(),type:args.type,text:typeof args.text==='string'?args.text:settings.text,duration:settings.duration,source:'manual'},now());
      else if(action==='skip')queue.skip(now());
      else if(action==='clear')queue.clear();
      else if(action==='settings'){
        const next=normalizeSettings({...settings,...args});
        try{onSettings(next);}catch{return {ok:false,reason:'save-failed'};}settings=next;
      }else return {ok:false,reason:'unknown-command'};
      if(result.ok)notify();return result;
    },
    update(){const before=queue.snapshot(now()).current?.id;queue.update(now());if(before!==queue.snapshot(now()).current?.id)notify();},
    subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);},
    close(){closed=true;listeners.clear();queue.clear();},
  };
}
