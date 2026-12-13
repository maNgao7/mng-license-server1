'use strict';
const {candidateIdentity}=require('./portrait-identity.cjs');
const clean=value=>String(value||'').trim().replace(/^@/,'').toLowerCase();

// Reuse the single shared byte/identity cache, so control and HTTPS widgets
// resolve exactly the same verified file. This helper owns no LIVE session.
function createTekeTekPortraits({cache,BrowserWindow,session,engine=require('./portrait-engine.cjs'),now=Date.now,log=()=>{}}) {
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
  function pump() {
    if(closed)return;
    queue.sort((a,b)=>Number(b.selected)-Number(a.selected));
    while(queue.length) {
      const index=queue.findIndex(job=>job.selected?activeSelected<2:activeVisible<1);
      if(index<0)return;
      const [job]=queue.splice(index,1),lane=job.selected?'selected':'visible';
      if(lane==='selected')activeSelected++;else activeVisible++;
      job.running=true;
      void load(job).finally(()=>{
        jobs.delete(job.username);
        if(lane==='selected')activeSelected--;else activeVisible--;
        job.done();pump();
      });
    }
  }
  async function load(job) {
    const before=cache.observationIdentity(job.username);
    try {
      const source=sources[job.selected?'selected':'visible'];
      const groups=await source.get(job.username,{preferRender:true,forceRefresh:true});
      if(closed)return;
      const current=cache.observationIdentity(job.username);
      if(current!==before&&candidateIdentity(groups)!==current)return;
      job.groups=groups;
      await cache.applyOriginals(job.username,groups,{forceRefresh:true,
        selectedPortrait:()=>job.selected,preferredWidth:job.selected?768:512});
    } catch(error) {log('Teke Tek portrait: '+(error?.name||'Error'));}
    finally {
      const width=cache.lookup(job.username,{cacheOnly:true})?.avatarWidth||0;
      cooldown.set(job.username,{until:now()+(width>=512?60000:10000),selected:job.selected,upgraded:width>=512});
      while(cooldown.size>1500)cooldown.delete(cooldown.keys().next().value);
      if(!closed&&width<512&&!job.retry&&retries.size<40) {
        const timer=setTimeout(()=>{
          retries.delete(job.username);
          if(!closed&&!cache.hasFreshOriginal(job.username))request(job.username,{selectedPortrait:job.selected,visiblePortrait:true,retry:true});
        },5500);
        timer.unref?.();retries.set(job.username,timer);
      }
    }
  }
  function request(username,options={}) {
    username=clean(username);
    if(closed||!/^[a-z0-9_.]{1,64}$/.test(username))return;
    const selected=!!(options.selectedPortrait||options.matchPortrait),old=jobs.get(username);
    if(old) {
      old.selected||=selected;
      if(selected&&old.groups)cache.prioritizeOriginals(old.groups);
      pump();return old.promise;
    }
    const saved=cache.lookup(username,{cacheOnly:true});
    if(!options.forceRefresh&&cache.hasFreshOriginal(username)&&(saved?.avatarWidth||0)>=(selected?768:512))return;
    const previous=cooldown.get(username),promoted=selected&&!previous?.selected&&!previous?.upgraded;
    if(previous?.until>now()&&!promoted&&!options.retry)return;
    if(jobs.size>=(selected?44:40))return;
    clearTimeout(retries.get(username));retries.delete(username);
    let done;const promise=new Promise(resolve=>{done=resolve;});
    const job={username,selected,retry:!!options.retry,done,promise};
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
      for(const source of Object.values(sources))source.close();
      reader?.close();desktop?.close();
    }
  };
}
module.exports={createTekeTekPortraits};
