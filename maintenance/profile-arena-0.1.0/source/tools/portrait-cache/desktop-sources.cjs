'use strict';
const valid=name=>typeof name==='string'&&/^[a-z0-9_.]{1,64}$/.test(name);
const {avatarUrl}=require('../runtime/lib/avatars.cjs');

function createDesktopPortraits({BrowserWindow,session,timeout=10000,log=()=>{},profileReader,isSelected=()=>true,maxConcurrent=5}={}){
  const partition=session.fromPartition('tikmng-profile-portraits');
  partition.setPermissionRequestHandler((_contents,_permission,callback)=>callback(false));
  partition.setPermissionCheckHandler(()=>false);
  partition.on('will-download',event=>event.preventDefault());
  partition.webRequest?.onBeforeRequest((details,callback)=>callback({cancel:details.resourceType==='media'}));
  let active=0,closed=false,sessionReady=false;const windows=new Set(),pending=new Map(),queue=[],running=new Set();
  const closeWaiters=new Set();
  function closeSignal(){
    let stop;const promise=new Promise(resolve=>{stop=()=>resolve([]);});
    closeWaiters.add(stop);return {promise,dispose:()=>closeWaiters.delete(stop)};
  }
  // Read the public page in the same isolated browser session. The shared
  // reader bounds the response and verifies the exact account in its JSON.
  async function readProfile(username,end){
    if(!profileReader||closed||Date.now()>=end)return [];
    let timer;const stop=closeSignal();
    try{
      const groups=await Promise.race([Promise.resolve().then(()=>closed?[]:profileReader.read(username)),stop.promise,
        new Promise(resolve=>{timer=setTimeout(()=>resolve([]),Math.min(6500,Math.max(1,end-Date.now())));})]);
      if(closed||Date.now()>=end)return [];
      const candidates=groups.filter(group=>group.urls.length)
        .map(group=>group.rank>=2?{...group,rank:Math.max(3,group.rank)}:group);
      if(candidates.some(group=>group.rank>=3))sessionReady=true;
      return candidates;
    }catch{return [];}finally{clearTimeout(timer);stop.dispose();}
  }
  async function resolve({username,documentOnly,excludedUrls}){
    const started=Date.now();
    const deadline=started+timeout;
    const end=()=>isSelected(username)?deadline:Math.min(deadline,started+5000);
    if(sessionReady&&!documentOnly){
      const groups=await readProfile(username,end());
      if(groups.some(group=>group.rank>=3))return groups;
    }
    for(let attempt=0;attempt<2&&!closed&&Date.now()<end();attempt++){
      const result=await readDocument(username,end,{documentOnly,excludedUrls});
      if(result!==null)return result;
      if(attempt===0&&!closed&&Date.now()<end())log('Portrait document retry: '+username);
    }
    return [];
  }
  async function readDocument(username,end,{documentOnly,excludedUrls}){
    const target='https://www.tiktok.com/@'+encodeURIComponent(username);
    const current=new BrowserWindow({show:false,width:1000,height:800,webPreferences:{session:partition,sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false,autoplayPolicy:'user-gesture-required'}});
    windows.add(current);current.webContents.setWindowOpenHandler(()=>({action:'deny'}));
    const stop=closeSignal(),stopped=stop.promise;
    let loaded=false,domReady=false,failed=false,inspectFailedDocument=false,finished=false,navigationDenied=false,wakeFailure,wakeDom;
    const failure=new Promise(resolve=>{wakeFailure=resolve;});
    const ready=new Promise(resolve=>{wakeDom=resolve;});
    let reading,verified,wakeProfile,reads=0,readerPending=0,emptySince=null,thumbnail=[];
    const early=new Promise(resolve=>{wakeProfile=resolve;});
    function inspectProfile(){
      if(documentOnly||!profileReader||reads>=2||finished||closed||navigationDenied||current.webContents.getURL?.()!==target)return;
      reads++;readerPending++;
      reading=readProfile(username,end()).then(groups=>{
        if(!groups.length||closed||finished||navigationDenied)return;
        // Account verification alone does not make a thumbnail an original.
        // Keep it as a fallback while the same document can still hydrate.
        if(!groups.some(group=>group.rank>=3)){thumbnail=groups;return;}
        verified=groups;
        wakeProfile(null);
      }).finally(()=>{readerPending--;});
    }
    function fail(reason, mayHaveDocument=false){
      if(finished||closed||failed)return;
      inspectFailedDocument=mayHaveDocument && domReady && current.webContents.getURL?.()===target;
      failed=true;wakeFailure(null);log('Portrait document failed: '+username+' '+reason);
    }
    function allowNavigation(event,url){
      try{const u=new URL(url);if(u.origin==='https://www.tiktok.com'&&u.pathname==='/@'+username)return;}catch{}
      navigationDenied=true;event.preventDefault();fail('navigation-denied');
    }
    current.webContents.on('will-navigate',allowNavigation);
    current.webContents.on('will-redirect',allowNavigation);
    current.webContents.on('did-fail-load',(_event,code,_description,_url,mainFrame)=>{if(mainFrame)fail('main-frame '+code,code===-2||code===-3);});
    current.webContents.on('render-process-gone',(_event,details)=>fail('renderer '+details.reason+' '+details.exitCode));
    current.webContents.on('dom-ready',()=>{
      domReady=true;wakeDom();log('Portrait document ready: '+username);
      // A page can replace its bootstrap document before the renderer
      // completes loadURL. Do not lose the public data on that transition.
      inspectProfile();
    });
    void current.loadURL(target).then(()=>{loaded=true;}).catch(error=>fail(error.code||error.name,['ERR_FAILED','ERR_ABORTED'].includes(error.code)));
    try{
      while(!closed&&!current.isDestroyed()&&Date.now()<end()){
        if(navigationDenied)return [];
        if(verified)return verified;
        if(failed&&inspectFailedDocument&&reading){
          let remainingTimer;
          await Promise.race([reading,new Promise(resolve=>{remainingTimer=setTimeout(resolve,Math.max(1,end()-Date.now()));})]);
          clearTimeout(remainingTimer);
          if(navigationDenied||closed)return [];
          if(verified)return verified;
        }
        const readingFailedDocument=failed&&inspectFailedDocument;
        if(failed&&!readingFailedDocument)return navigationDenied?[]:null;
        if(domReady||!current.webContents.isLoadingMainFrame()||loaded){
          let inspectionTimer;
          const result=await Promise.race([current.webContents.executeJavaScript(`(() => {
            const name=${JSON.stringify(username)};
            const excluded=new Set(${JSON.stringify(excludedUrls)});
            const normalize=value=>String(value||'').replace(/^@/,'').toLowerCase();
            const urls=value=>typeof value==='string'?[value]:Array.isArray(value)?value.flatMap(urls):value&&typeof value==='object'?urls(value.urlList||value.url_list||value.urls||value.url):[];
            for(const id of ['__UNIVERSAL_DATA_FOR_REHYDRATION__','SIGI_STATE'])try{
              const text=document.getElementById(id)?.textContent;if(!text||text.length>1500000)continue;
              const data=JSON.parse(text),user=id==='SIGI_STATE'?data.UserModule?.users?.[name]:data.__DEFAULT_SCOPE__?.['webapp.user-detail']?.userInfo?.user;
              if(normalize(user?.uniqueId)!==name)continue;
              const sources=urls([user.avatarLarger,user.avatarLarge,user.avatar_larger,user.avatar_large,user.avatarMedium,user.avatar_medium]).filter(url=>!excluded.has(url));
              if(sources.length)return {sources:sources.map(url=>({url,width:0,height:0}))};
            }catch{}
            const label=document.querySelector('[data-e2e="user-subtitle"]');
            if(label&&label.textContent.trim().replace(/^@/,'').toLowerCase()===name){
              const images=[...document.images].filter(i=>i.complete&&Math.min(i.naturalWidth,i.naturalHeight)>=512&&i.getBoundingClientRect().width>0);
              const profileImages=images.filter(i=>i.getBoundingClientRect().y<=label.getBoundingClientRect().bottom+200);
              return {sources:profileImages.map(i=>({url:i.currentSrc||i.src,width:i.naturalWidth,height:i.naturalHeight})).filter(i=>{try{return !excluded.has(i.url)&&new URL(i.url).pathname.includes('-avt-');}catch{return false;}})};
            }
            const challenge=document.querySelector('iframe[src*="captcha"],[id*="captcha"],[class*="captcha-verify"]');
            return {blocked:!!challenge,emptyProfile:document.readyState==='complete'&&!document.getElementById('__UNIVERSAL_DATA_FOR_REHYDRATION__')&&!document.getElementById('SIGI_STATE')&&!label};
          })()`,false).catch(()=>null),early,stopped,...(readingFailedDocument?[]:[failure]),new Promise(resolve=>{inspectionTimer=setTimeout(()=>resolve(null),Math.min(readingFailedDocument?350:2000,Math.max(1,end()-Date.now())));})]);
          clearTimeout(inspectionTimer);
          if(navigationDenied||closed)return [];
          if(verified)return verified;
          if(failed&&!readingFailedDocument)continue;
          if(result?.blocked)return [];
          // Completion can precede ordinary profile hydration. Selected/next
          // players retain their existing deadline; background empty shells
          // keep the short grace, unless a bounded account read is pending.
          if(result?.emptyProfile){
            emptySince??=Date.now();
            if(!isSelected(username)&&!readerPending&&Date.now()-emptySince>=1600){log('Portrait document empty: '+username);return thumbnail;}
          }else if(result)emptySince=null;
          if(result?.sources?.length){const urls=result.sources.sort((a,b)=>Math.min(b.width,b.height)-Math.min(a.width,a.height)).map(i=>avatarUrl(i.url)?.href).filter(url=>url&&!excludedUrls.includes(url)).slice(0,4);if(urls.length)return [{rank:4,urls}];}
          if(readingFailedDocument)return null;
        }
        let pollTimer;
        await Promise.race([failure,early,stopped,...(domReady?[]:[ready]),new Promise(resolve=>{pollTimer=setTimeout(resolve,Math.min(300,Math.max(1,end()-Date.now())));})]);
        clearTimeout(pollTimer);
      }
      return closed?[]:thumbnail;
    }finally{finished=true;stop.dispose();if(!current.isDestroyed())current.destroy();windows.delete(current);}
  }
  function pump(){
    while(!closed&&active<maxConcurrent&&queue.length){
      let index=queue.findIndex(job=>isSelected(job.username));
      if(index<0){
        // Preserve two browser slots for the actual/next match. Idle
        // audience and roster lookups must not occupy every renderer.
        if([...running].filter(job=>!isSelected(job.username)).length>=Math.max(1,maxConcurrent-2))return;
        index=0;
      }
      const [job]=queue.splice(index,1);active++;running.add(job);
      void resolve(job).catch(()=>[]).then(result=>job.done(result)).finally(()=>{
        pending.delete(job.key);running.delete(job);active--;pump();
      });
    }
  }
  return {
    get(username,{documentOnly=false,excludedUrls=[]}={}){
      if(!valid(username)||closed)return Promise.resolve([]);
      const key=documentOnly?'document:'+username:username;
      if(pending.has(key)){pump();return pending.get(key);}
      if(pending.size>=(isSelected(username)?12:8))return Promise.resolve([]);
      let done;const promise=new Promise(resolve=>done=resolve);pending.set(key,promise);
      queue.push({key,username,documentOnly,excludedUrls,done});pump();return promise;
    },
    close(){closed=true;for(const stop of closeWaiters)stop();closeWaiters.clear();for(const window of windows)if(!window.isDestroyed())window.destroy();for(const job of queue){job.done([]);pending.delete(job.key);}queue.length=0;}
  };
}
module.exports={createDesktopPortraits};

