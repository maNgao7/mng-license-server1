'use strict';
const {samePortrait}=require('./portrait-identity.cjs');
const clean=value=>String(value||'').trim().replace(/^@/,'').toLowerCase();

// Reuse the single shared byte/identity cache, so control and HTTPS widgets
// resolve exactly the same verified file. This helper owns no LIVE session.
function createTekeTekPortraits({cache,BrowserWindow,session,engine=require('./portrait-engine.cjs'),canRender=false,now=Date.now,log=()=>{}}) {
  const jobs=new Map(),queue=[],cooldown=new Map(),retries=new Map();
  let closed=false,activeSelected=0,activeVisible=0,desktop;
  const partition=session?.fromPartition?.('tikmng-profile-portraits');
  const reader=partition?.fetch?new engine.ProfileSources({fetch:(url,init)=>partition.fetch(url.href,{...init,headers:{Accept:'text/html'}})}):null;
  if(BrowserWindow&&session)desktop=require('./teke-tek-desktop-sources.cjs').createDesktopPortraits({
    BrowserWindow,session,profileReader:reader,log,isSelected:name=>Boolean(jobs.get(name)?.selected)
  });
  // Two selected lookups and the visible picker lane cannot fill one another.
  const sources={selected:new engine.ProfileSources({now,render:desktop?name=>desktop.get(name):undefined}),
    visible:new engine.ProfileSources({now,render:desktop?name=>desktop.get(name):undefined})};
  const renderSources={selected:new engine.ProfileSources({now}),visible:new engine.ProfileSources({now})};
  function pump() {
    if(closed)return;
    queue.sort((a,b)=>Number(b.selected)-Number(a.selected)||Number(b.visible)-Number(a.visible)||b.order-a.order);
    while(queue.length) {
      const index=queue.findIndex(job=>job.selected?activeSelected<2:activeVisible<1);
      if(index<0)return;
      const [job]=queue.splice(index,1),lane=job.selected?'selected':'visible';
      if(lane==='selected')activeSelected++;else activeVisible++;
      void load(job,lane).finally(()=>{
        jobs.delete(job.username);
        if(lane==='selected')activeSelected--;else activeVisible--;
        job.done();pump();
      });
    }
  }
  async function load(job,lane) {
    const before=cache.observationIdentity(job.username);
    const fresh=()=>cache.hasFreshOriginal(job.username);
    const publish=async groups=>{
      if(closed||!groups.length)return;
      const current=cache.observationIdentity(job.username);
      if(current!==before)groups=samePortrait(groups,current);
      if(!groups.length)return;
      job.groups.push(...groups);
      await cache.applyOriginals(job.username,groups,{selectedPortrait:()=>job.selected});
    };
    let timer, startRender, renderStarted=false;
    const rendered=new Promise(resolve=>{
      startRender=()=>{
        if(renderStarted)return;
        renderStarted=true;
        if(timer)clearTimeout(timer);
        if(!canRender||closed||fresh()&&!job.refresh)return resolve();
        const source=renderSources[job.selected?'selected':lane];
        resolve(source.get(job.username,{renderOnly:true,forceRefresh:job.retry||job.refresh}).then(publish));
      };
    });
    try {
      job.promote=()=>{ if(!timer&&canRender)timer=setTimeout(startRender,350); };
      if(job.selected)job.promote();
      const direct=sources[lane].get(job.username,{readOnly:true,forceRefresh:job.retry||job.refresh});
      const directResult=direct.then(publish).finally(startRender);
      await Promise.allSettled([directResult,rendered]);
    } finally {
      clearTimeout(timer);
      const upgraded=fresh();
      cooldown.set(job.username,{until:now()+(upgraded?60000:4000),selected:job.selected,upgraded});
      while(cooldown.size>1500)cooldown.delete(cooldown.keys().next().value);
      if(!closed&&!upgraded&&!job.retry&&retries.size<40) {
        const timer=setTimeout(()=>{
          retries.delete(job.username);
          if(!closed&&!fresh())request(job.username,{selectedPortrait:job.selected,visiblePortrait:job.visible,retry:true});
        },5500);
        timer.unref?.();retries.set(job.username,timer);
      }
    }
  }
  let order=0;
  function request(username,options={}) {
    username=clean(username);
    if(closed||!/^[a-z0-9_.]{1,64}$/.test(username))return;
    const selected=!!(options.selectedPortrait||options.matchPortrait),old=jobs.get(username);
    if(old) {
      const promoted=selected&&!old.selected;
      old.selected||=selected;
      old.visible||=!!options.visiblePortrait;
      if(promoted) {
        old.promote?.();
        cache.prioritizeOriginals(old.groups,username);
      }
      pump();return old.promise;
    }
    if(!options.forceRefresh&&cache.hasFreshOriginal(username))return;
    const previous=cooldown.get(username),promoted=selected&&!previous?.selected&&!previous?.upgraded;
    if(previous?.until>now()&&!promoted&&!options.retry&&!options.forceRefresh)return;
    if(jobs.size>=(selected?44:40)) {
      let replace=-1;
      for(let i=queue.length-1;i>=0;i--) {
        if(!queue[i].selected&&(selected||options.visiblePortrait)){replace=i;break;}
      }
      if(replace<0)return;
      const [removed]=queue.splice(replace,1);
      jobs.delete(removed.username);removed.done();
    }
    clearTimeout(retries.get(username));retries.delete(username);
    let done;const promise=new Promise(resolve=>{done=resolve;});
    const job={username,selected,visible:!!options.visiblePortrait,retry:!!options.retry,refresh:!!options.forceRefresh,done,promise,order:++order,groups:[]};
    jobs.set(username,job);queue.push(job);pump();return promise;
  }
  return {
    lookup(username,options={}) {
      username=clean(username);
      const saved=cache.lookup(username,{cacheOnly:true});
      if(!options.cacheOnly)request(username,options);
      return saved;
    },
    idle:username=>username?jobs.get(clean(username))?.promise||Promise.resolve():Promise.all([...jobs.values()].map(job=>job.promise)),
    close() {
      closed=true;for(const timer of retries.values())clearTimeout(timer);retries.clear();
      for(const job of queue.splice(0)){jobs.delete(job.username);job.done();}
      for(const source of [...Object.values(sources),...Object.values(renderSources)])source.close();
      reader?.close();desktop?.close();
    }
  };
}
module.exports={createTekeTekPortraits};
