(() => {
    'use strict';
    const nativeFetch=window.fetch.bind(window),cache=new Map(),requests=new Map(),scopes=new Map(),failures=new Map();
    const maxSnapshotBytes=2*1024*1024,maxCacheBytes=8*1024*1024,encoder=new TextEncoder();let cacheBytes=0;
    const patch=typeof window.TikMnGStatePatch?.apply==='function'?window.TikMnGStatePatch:null;
    const preview=new URLSearchParams(location.search).get('preview')==='1';let disposed=false,generation=0,advertisedChanges=false;
    Object.defineProperty(window,'TikMnGWidgetTransport',{configurable:true,value:Object.freeze({get changesSupported(){return advertisedChanges&&cache.size>0&&!disposed;}})});
    const sourcePrefix=(location.pathname||new URL(location.href).pathname).match(/^\/overlays\/[A-Za-z0-9_-]{43}(?=\/)/)?.[0]||'';
    function response(body){return new Response(body,{status:200,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});}
    function canceled(signal){return signal?.reason||new DOMException('Source closed','AbortError');}
    function object(value){return value!==null&&typeof value==='object'&&!Array.isArray(value);}
    function revision(value){return typeof value==='string'&&/^[a-f0-9]{32}$/.test(value);}
    function token(value){return revision(value);}
    function forget(key){const saved=cache.get(key);if(saved){cacheBytes-=saved.bytes;cache.delete(key);}}
    function current(request){return !disposed&&request.generation===request.scope.generation;}
    function invalidate(request){if(current(request)){forget(request.key);if(request.patchKey)forget(request.patchKey);}}
    function recovered(request){if(current(request))failures.delete(request.scopeKey);}
    function failed(request){
        if(!current(request))return;
        const count=Math.min(6,(failures.get(request.scopeKey)?.count||0)+1),delay=count<2?0:Math.min(5000,500*2**(count-2));
        failures.delete(request.scopeKey);failures.set(request.scopeKey,{count,retryAt:Date.now()+delay});
        while(failures.size>64)failures.delete(failures.keys().next().value);
    }
    function remember(request,body,value){
        if(request.controller.signal.aborted||!current(request))return;
        invalidate(request);
        if(typeof body==='string'&&body.length<=maxSnapshotBytes&&object(value)&&revision(value.__stateRevision)){
            const bytes=encoder.encode(body).byteLength;if(bytes>maxSnapshotBytes)return;
            const exact=patch&&token(value.__stateToken)?value.__stateToken:null;
            cache.set(exact?request.patchKey:request.key,{revision:value.__stateRevision,token:exact,body,bytes});cacheBytes+=bytes;
            while(cache.size>4||cacheBytes>maxCacheBytes)forget(cache.keys().next().value);
        }
    }
    function stateURL(input,options){
        if(options?.method&&options.method.toUpperCase()!=='GET'||typeof input!=='string'&&!(input instanceof URL))return null;
        if(Object.keys(options).some(key=>!['method','cache','signal'].includes(key)))return null;
        try{const url=new URL(input,location.href),prefix=url.pathname.match(/^\/overlays\/[A-Za-z0-9_-]{43}(?=\/)/)?.[0]||'',pathname=url.pathname.slice(prefix.length);
            return url.origin===location.origin&&(!prefix||prefix===sourcePrefix)&&!['transport','after','patch','base'].some(key=>url.searchParams.has(key))&&/^\/(?:api\/)?widget\/(?:state|(?:top-gift|top-likes|leaderboard|activity)\/state)$/.test(pathname)?url:null;
        }catch{return null;}
    }
    async function exchange(url,options,key,request){
        const {controller}=request;let timedOut=false,networkStarted=false,timeout;
        const arm=()=>{timeout=setTimeout(()=>{timedOut=true;controller.abort();},14000);};arm();
        try{
            if(preview&&document.hidden)await new Promise((resolve,reject)=>{
                const clear=()=>{document.removeEventListener('visibilitychange',visible);controller.signal.removeEventListener('abort',canceled);};
                const visible=()=>{if(!document.hidden){clear();resolve();}};
                const canceled=()=>{clear();reject(new DOMException('Preview suspended','AbortError'));};
                document.addEventListener('visibilitychange',visible);controller.signal.addEventListener('abort',canceled,{once:true});if(controller.signal.aborted)canceled();
            });
            if(controller.signal.aborted)throw canceled(controller.signal);
            const delay=Math.max(0,(failures.get(request.scopeKey)?.retryAt||0)-Date.now());
            if(delay){
                clearTimeout(timeout);
                await new Promise((resolve,reject)=>{
                    const clear=()=>{clearTimeout(timer);controller.signal.removeEventListener('abort',abort);};
                    const abort=()=>{clear();reject(canceled(controller.signal));};
                    const timer=setTimeout(()=>{clear();resolve();},delay);
                    controller.signal.addEventListener('abort',abort,{once:true});if(controller.signal.aborted)abort();
                });
            }
            if(controller.signal.aborted)throw canceled(controller.signal);
            // Retry/preview waits must not consume the next long poll's network deadline.
            clearTimeout(timeout);arm();
            let previous=(request.patchKey&&cache.get(request.patchKey))||cache.get(key);
            for(let attempt=0;attempt<2;attempt++){
                const target=new URL(url);
                target.searchParams.set('transport','changes');if(patch)target.searchParams.set('patch','1');
                if(previous){target.searchParams.set('after',previous.revision);if(previous.token)target.searchParams.set('base',previous.token);}
                networkStarted=true;
                const result=await nativeFetch(target.href,{...options,signal:controller.signal});
                if(result.headers?.get?.('x-tikmng-changes')==='1')advertisedChanges=true;
                if(controller.signal.aborted)throw canceled(controller.signal);
                if(result.status===204&&previous){recovered(request);return response(previous.body);}
                if(result.status!==200){
                    remember(request);
                    if(attempt)throw new Error('Widget state recovery did not return a full snapshot');
                    if(result.status>=500||[408,425,429].includes(result.status))failed(request);
                    return result;
                }
                let body,value;
                try{
                    body=await result.clone().text();
                    if(controller.signal.aborted)throw canceled(controller.signal);
                    value=JSON.parse(body);
                }catch(error){
                    if(controller.signal.aborted)throw canceled(controller.signal);
                    remember(request);
                    if(attempt)throw error;
                    if(!patch)return result;
                    previous=null;continue;
                }
                if(object(value)&&Object.prototype.hasOwnProperty.call(value,'__statePatch')){
                    try{
                        const delta=value.__statePatch;
                        if(!patch||!previous?.token||!revision(value.__stateRevision)||!token(value.__stateToken)||
                            !object(delta)||delta.version!==1||delta.base!==previous.token||!Array.isArray(delta.operations))throw new Error('Invalid widget state patch base');
                        // Preserve the exact saved body, including metadata, across concurrent responses and failed patches.
                        const rebuilt=patch.apply(JSON.parse(previous.body),delta.operations);
                        if(!object(rebuilt))throw new Error('Invalid widget state patch result');
                        const full={...rebuilt,__stateRevision:value.__stateRevision,__stateToken:value.__stateToken};
                        delete full.__statePatch;
                        body=JSON.stringify(full);
                        if(controller.signal.aborted)throw canceled(controller.signal);
                        remember(request,body,full);
                        recovered(request);
                        return response(body);
                    }catch(error){
                        if(controller.signal.aborted)throw canceled(controller.signal);
                        remember(request);
                        if(attempt)throw error;
                        previous=null;continue;
                    }
                }
                if(attempt&&!object(value)){remember(request);throw new Error('Invalid widget state recovery snapshot');}
                remember(request,body,value);
                recovered(request);
                return result;
            }
        }catch(error){
            if(!controller.signal.aborted||timedOut&&networkStarted){invalidate(request);failed(request);}
            throw error;
        }finally{
            clearTimeout(timeout);request.settled=true;if(requests.get(request.pendingKey)===request)requests.delete(request.pendingKey);
            if(!--request.scope.active&&scopes.get(request.scopeKey)===request.scope)scopes.delete(request.scopeKey);
        }
    }
    function subscribe(request,signal){
        request.users++;
        return new Promise((resolve,reject)=>{
            let done=false;
            const finish=()=>{
                if(done)return false;done=true;signal?.removeEventListener('abort',abort);request.users--;
                if(!request.users&&!request.settled){request.controller.abort();if(requests.get(request.pendingKey)===request)requests.delete(request.pendingKey);}
                return true;
            };
            const abort=()=>{if(finish())reject(canceled(signal));};
            signal?.addEventListener('abort',abort,{once:true});
            request.promise.then(result=>{if(finish())try{resolve(result.clone());}catch(error){reject(error);}},error=>{if(finish())reject(error);});
            if(signal?.aborted)abort();
        });
    }
    window.fetch=async(input,options={})=>{
        options=options||{};
        const url=stateURL(input,options);if(!url)return nativeFetch(input,options);
        if(disposed)throw new DOMException('Source closed','AbortError');
        if(options.signal?.aborted)throw canceled(options.signal);
        url.searchParams.delete('t');url.searchParams.sort();const key=url.href,pendingKey=key+'\n'+(options.cache||'default');
        let request=requests.get(pendingKey);
        if(!request||request.controller.signal.aborted){
            let patchKey=null;
            if(patch){const canonical=new URL(url);canonical.searchParams.delete('eventsAfter');canonical.searchParams.delete('history');patchKey='patch\n'+canonical.href;}
            const scopeKey=patchKey||key,scope=scopes.get(scopeKey)||{active:0,generation:0};
            scope.active++;scope.generation=++generation;scopes.set(scopeKey,scope);
            request={controller:new AbortController(),users:0,settled:false,pendingKey,key,patchKey,scopeKey,scope,generation};requests.set(pendingKey,request);
            request.promise=exchange(url,options,key,request);
        }
        // Interval-based legacy sources can join one long poll without sharing cancellation or bodies.
        return subscribe(request,options.signal);
    };
    if(preview)document.addEventListener('visibilitychange',()=>{if(document.hidden)for(const request of requests.values())request.controller.abort();});
    addEventListener('pagehide',()=>{disposed=true;for(const request of requests.values())request.controller.abort();requests.clear();cache.clear();cacheBytes=0;scopes.clear();failures.clear();},{once:true});
})();
