'use strict';
const path=require('node:path');
const fs=require('node:fs');
const {candidateIdentity,portraitIdentity,samePortrait}=require('./portrait-identity.cjs');
const clean=value=>String(value||'').replace(/^@/,'').trim().toLowerCase();
function createWidgetPortraits({folder,BrowserWindow,session,folders=[],engine=require('./portrait-engine.cjs'),now=Date.now}={}){
    const cache=new engine.PortraitCache(folder,{now}),desktop=BrowserWindow&&session?engine.createDesktopPortraits({BrowserWindow,session}):null;
    const sources=new engine.ProfileSources({now,render:desktop?name=>desktop.get(name):undefined}),vs=new engine.VsPortraits({folders,now});
    const versions=new Map();
    const portraitListeners = new Set();
    function version(username,identity='',{authoritative=false}={}){
        let value=versions.get(username);
        if(!value){value={identity:people.get(username)?.identity||'',generation:0,retired:[]};versions.set(username,value);while(versions.size>1500)versions.delete(versions.keys().next().value);}
        if(identity&&identity!==value.identity){if(!authoritative&&value.retired.includes(identity))return null;value.retired=value.retired.filter(old=>old!==identity);if(value.identity)value.retired=[...value.retired,value.identity].slice(-8);value.identity=identity;value.generation++;}
        return {...value};
    }
    const current=(username,token)=>!closed&&token&&versions.get(username)?.generation===token.generation&&versions.get(username)?.identity===token.identity;
    const people=new Map(),pending=new Map(),retryAfter=new Map(),liveCandidates=new Map(),directPending=new Map(),directAttempted=new Map();let closed=false,windowStart=now(),budget=0,priorityStart=now(),priorityBudget=0;
    const peopleFile=typeof folder==='string'?path.join(folder,'people-v1.json'):null;let saveTimer=null;
    // The URL->file cache already survives restart. Retain its verified owner
    // association too, so selected profiles and persistent winners can reuse it.
    if(peopleFile)try{
        if(fs.statSync(peopleFile).size>1024*1024)throw Error('Portrait owner index too large');
        const saved=JSON.parse(fs.readFileSync(peopleFile,'utf8'));
        if(saved.schemaVersion===1&&Array.isArray(saved.people))for(const item of saved.people.slice(-1500)){
            const username=clean(item?.username),id=/^\/widget\/gift-assets\/portrait-([a-f0-9-]{36})\.png$/.exec(item?.image||'')?.[1];
            if(!/^[a-z0-9_.]{1,64}$/.test(username)||!id||!Number.isFinite(item.width)||item.width<1||item.width>8192)continue;
            people.set(username,{image:item.image,width:item.width,identity:String(item.identity||'').slice(0,4096),checkedAt:Number(item.checkedAt)||now(),verified:false,profile:item.nickname?{nickname:String(item.nickname).slice(0,128)}:undefined});
        }
    }catch{}
    function savePeople(immediate=false){
        if(!peopleFile||closed)return;
        if(!immediate){if(!saveTimer){saveTimer=setTimeout(()=>{saveTimer=null;savePeople(true);},100);saveTimer.unref?.();}return;}
        try{
            fs.mkdirSync(folder,{recursive:true});
            fs.writeFileSync(peopleFile+'.tmp',JSON.stringify({schemaVersion:1,people:[...people].map(([username,p])=>({username,image:p.image,width:p.width,identity:p.identity,checkedAt:p.checkedAt,nickname:p.profile?.nickname||''}))}),{mode:0o600});
            fs.renameSync(peopleFile+'.tmp',peopleFile);
        }catch{}
    }
    function input(data){
        const user=data?.user||data?.userInfo||data?.userDetails||{};
        const handles=[data?.username,data?.uniqueId,data?.unique_id,user.username,user.uniqueId,user.unique_id].filter(v=>typeof v==='string'&&v.trim()).map(clean);
        if(new Set(handles).size>1)return null;
        const username=handles[0]||clean(typeof data?.id==='string'&&!/^\d+$/.test(data.id)?data.id:'');
        if(!/^[a-z0-9_.]{1,64}$/.test(username))return null;
        return {...data,username,user,avatar:data?.avatar||data?.avatarUrl||user.avatar||user.avatarUrl,
            profilePictureUrls:data?.profilePictureUrls||user.profilePictureUrls};
    }
    function apply(username,image,token=version(username)){
        if(!current(username,token)||!image)return;
        const size=cache.info(image),width=Math.min(size.width,size.height),old=people.get(username);
        if(!width||(old&&old.identity===token.identity&&(old.width>width||old.image.endsWith(image.split('/').pop()+'.png'))))return;
        const id=image.split('/').pop();people.set(username,{...old,image:'/widget/gift-assets/portrait-'+id+'.png',width,identity:token.identity,checkedAt:now(),verified:true});
        while(people.size>1500)people.delete(people.keys().next().value);
        savePeople();
        for (const listener of portraitListeners) {
            try { listener(username); } catch {}
        }
    }
    async function resolve(username,candidates,token,{refresh=false,forceRefresh=false}={}){
        const urls=candidates.flatMap(group=>group.urls);
        for(const group of candidates){const image=await cache.get(group.urls,{priority:group.rank>=3,forceRefresh});apply(username,image,token);if(!current(username,token))return;}
        if(!current(username,token)||!refresh&&(people.get(username)?.width||0)>=512)return;
        if(!refresh){const known=await vs.get(username,urls);if(known)apply(username,cache.importCached?.(known.bytes)||cache.import(known.bytes),token);}
        if(!current(username,token))return;
        const originals=await sources.get(username,{preferRender:true,forceRefresh:refresh||forceRefresh});
        if(!current(username,token))return;
        const identity=candidateIdentity(originals);
        if(identity){token=version(username,identity,{authoritative:refresh||forceRefresh});if(!token)return;}
        for(const group of identity?samePortrait(originals,identity):originals){apply(username,await cache.get(group.urls,{priority:true,forceRefresh}),token);if(!current(username,token))return;const person=people.get(username);if(person&&group.profile){person.profile=group.profile;savePeople();}}
        const person=people.get(username);if(person&&current(username,token))person.checkedAt=now();
    }
    function observe(data,{priority=false,forceRefresh=false}={}){
        data=input(data);if(closed||!data)return;const username=data.username;
        if(now()-windowStart>=600000){windowStart=now();budget=0;}
        if(now()-priorityStart>=60000){priorityStart=now();priorityBudget=0;}
        let candidates=engine.portraitCandidates(data);
        const identity=candidateIdentity(candidates),token=version(username,identity,{authoritative:forceRefresh});if(!token)return;
        if(identity)candidates=samePortrait(candidates,identity);
        const person=people.get(username),changed=identity&&person?.identity!==identity;
        const refresh=forceRefresh||!!person&&now()-(person.checkedAt||0)>=600000;
        if(candidates.length){
            liveCandidates.delete(username);
            liveCandidates.set(username,candidates);
            while(liveCandidates.size>1500)liveCandidates.delete(liveCandidates.keys().next().value);
        }
        // A late real event portrait must not wait behind a slow username-only
        // public-page lookup or its retry timer. The cache deduplicates URLs.
        const signature=JSON.stringify(candidates),directKey=username+'|'+token.generation;
        if(candidates.length&&(changed||(people.get(username)?.width||0)<512)&&(pending.has(username)||(retryAfter.get(username)||0)>now()||budget>=60||pending.size>=8)&&
            !directPending.has(directKey)&&directPending.size<8&&(directAttempted.get(username)?.signature!==signature||now()-directAttempted.get(username).at>=60000)){
            directAttempted.set(username,{signature,at:now()});while(directAttempted.size>1500)directAttempted.delete(directAttempted.keys().next().value);
            const task=cache.get(candidates.flatMap(group=>group.urls),{priority:true,forceRefresh}).then(image=>apply(username,image,token)).catch(()=>{}).finally(()=>directPending.delete(directKey));
            directPending.set(directKey,task);
        }
        if(!changed&&!refresh&&(people.get(username)?.width||0)>=512||pending.has(username)||!changed&&!forceRefresh&&(retryAfter.get(username)||0)>now())return;
        if(pending.size>=8)return;
        if(budget>=60){if(!priority||priorityBudget>=12)return;priorityBudget++;}else budget++;
        retryAfter.set(username,now()+60000);while(retryAfter.size>1500)retryAfter.delete(retryAfter.keys().next().value);
        const task=resolve(username,candidates,token,{refresh,forceRefresh}).catch(()=>{}).finally(()=>pending.delete(username));pending.set(username,task);
    }
    // Race participants can use the portrait attached to their live event immediately.
    // The shared lookup still improves the image later when a larger source is available.
    async function racePortrait(username,data,{priority=false}={}){
        if(closed||!(/^[a-z0-9_.]{1,64}$/).test(username))return '';
        const cachedFile=()=>{
            const image=row({username})?.avatar;
            return image?file(path.basename(image)):'';
        };
        observe({...data,username},{priority});
        const token=version(username);
        const cached=cachedFile();
        if(cached)return cached;
        data=input({...data,username});if(!data)return '';const user=data.user;
        const direct=engine.portraitCandidates({
            ...data, user, avatar:data?.avatar||data?.avatarUrl||user.avatar||user.avatarUrl,
            profilePictureUrls:data?.profilePictureUrls||user.profilePictureUrls,
        });
        const observed=liveCandidates.get(username)||[];
        const groups=[...observed,...direct].sort((a,b)=>b.rank-a.rank);
        const highest=groups[0]?.rank;
        const preferred=groups.filter(group=>group.rank===highest).flatMap(group=>group.urls);
        const preferredSet=new Set(preferred);
        const quick=[...groups].reverse().flatMap(group=>group.urls).filter(url=>!preferredSet.has(url));
        const get=async urls=>{
            if(!urls.length)throw Error('No portrait URL');
            const image=await cache.get(urls,{priority:true});
            if(!image)throw Error('Portrait unavailable');
            apply(username,image,token);
            return cachedFile();
        };
        const eventPortrait=await Promise.any([get(preferred),get(quick)]).catch(()=>'');
        if(eventPortrait)return eventPortrait;
        observe({...data,username});
        if(priority && !pending.has(username)){
            const known=vs.cached(username,groups.flatMap(group=>group.urls));
            if(known)apply(username,cache.import(known.bytes),token);
            if(!cachedFile()){
                const originals=await sources.get(username);
                if(!current(username,token))return cachedFile();
                await get(originals.flatMap(group=>group.urls)).catch(()=>'');
            }
        }
        await pending.get(username);
        return cachedFile();
    }
    function row(value){
        if(!value||typeof value!=='object')return value;
        const {cachedAvatar,...rest}=value;
        const username=clean(value.username||value.uniqueId||value.id);let photo=people.get(username);
        if(photo&&!photo.verified){
            const id=/^\/widget\/gift-assets\/portrait-([a-f0-9-]{36})\.png$/.exec(photo.image)?.[1];
            const size=id&&cache.file(id)?cache.info('./tikmng/media/file/'+id):null;
            const width=size?Math.min(size.width,size.height):0;
            if(!width){people.delete(username);photo=null;}else{photo.width=width;photo.verified=true;}
        }
        const saved=typeof cachedAvatar==='string'&&cachedAvatar.startsWith('/widget/gift-assets/')&&file(path.basename(cachedAvatar));
        if(saved&&!photo)return {...rest,avatar:cachedAvatar};
        return photo?{...rest,...photo.profile,avatar:photo.image,avatarWidth:photo.width,avatarIdentity:photo.identity}:rest;
    }
    function snapshot(state){
        for(const value of [state.topGift,...Object.values(state.studio?.royalLeaders||{}),...(state.studio?.raconRanking||[]).slice(0,3),...(state.studio?.pk?.players||[])])if(value)observe(value);
        const result={...state};for(const name of ['activities','audience','jarGifts','topLikes','topGifters','ranking'])if(Array.isArray(state[name]))result[name]=state[name].map(row);
        if(state.topGift)result.topGift=row(state.topGift);
        const studio=state.studio;if(studio)result.studio={...studio,royalLeaders:Object.fromEntries(Object.entries(studio.royalLeaders||{}).map(([key,value])=>[key,row(value)])),raconRanking:(studio.raconRanking||[]).map(row),tests:Object.fromEntries(Object.entries(studio.tests||{}).map(([key,value])=>[key,{...value,events:(value.events||[]).map(row)}]))};
        if(result.studio?.pk)result.studio.pk={...result.studio.pk,players:(result.studio.pk.players||[]).map(row)};
        return result;
    }
    function file(name){const id=/^portrait-([a-f0-9-]{36})\.png$/.exec(name)?.[1];return id?cache.file(id):'';}
    function lookup(username,{forceRefresh=false,cacheOnly=false}={}){username=clean(username);row({username});if(!cacheOnly)observe({username},{priority:true,forceRefresh});return row({username});}
    // A public original already resolved by the bounded visible-profile queue
    // must not be submitted again as a LIVE observation. observe() is best
    // effort and may decline work while thumbnail resolutions occupy its slots.
    async function applyOriginals(username,groups,{forceRefresh=true,selectedPortrait=false,downloadPriority,preferredWidth=512,verifiedAccount=false}={}){
        username=clean(username);
        if(closed||!(/^[a-z0-9_.]{1,64}$/).test(username)||!Array.isArray(groups))return false;
        groups=groups.slice(0,16).filter(g=>g&&g.rank>=3&&Array.isArray(g.urls))
            .map(g=>({...g,urls:g.urls.filter(u=>typeof u==='string'&&u.length<=4096).slice(0,16)}));
        const identity=candidateIdentity(groups);if(!identity)return false;
        let token=version(username);
        // A public-page URL can belong to a different CDN identity. Keep the
        // currently displayed identity until the new file actually qualifies.
        // This leaves another source free to upgrade the existing portrait.
        const candidates=verifiedAccount?groups:samePortrait(groups,identity);
        const urls=[...new Set(candidates.flatMap(group=>group.urls))].slice(0,16);
        // A verified page can list several paths for one account. Measure
        // renditions of the currently visible asset first, before adopting a
        // different path and retiring the original that may still offer HD.
        if(verifiedAccount&&token.identity)urls.sort((a,b)=>
            Number(portraitIdentity(b)===token.identity)-Number(portraitIdentity(a)===token.identity));
        let extraAttempts=2;
        for(const [index,url] of urls.entries()){
            const candidate=portraitIdentity(url);
            if(!candidate||verifiedAccount&&token.retired.includes(candidate))continue;
            const known=people.get(username);
            const currentWidth=known?.identity===token.identity?known.width:0;
            if(index>0&&currentWidth>=512){
                if(known.width>=preferredWidth||extraAttempts===0)break;
                extraAttempts--;
            }
            const selected=typeof selectedPortrait==='function'?selectedPortrait():selectedPortrait;
            const image=await cache.get([url],{priority:downloadPriority?.()??(selected?'selected':true),forceRefresh});
            if(!current(username,token))return false;
            const size=cache.info(image);
            const width=Math.min(size.width,size.height);
            if(!width)continue;
            if(token.identity!==candidate){
                // Changing CDN paths requires an actual original (or the
                // first available portrait when there is no current identity).
                if(token.identity&&width<Math.max(512,index>0?currentWidth+1:0))continue;
                token=version(username,candidate,{authoritative:true});
            }
            apply(username,image,token);
            if(width>=preferredWidth)break;
        }
        const person=people.get(username);
        return current(username,token)&&person?.identity===token.identity&&person.width>=512;
    }
    function applyCachedOriginal(username,bytes,url){
        username=clean(username);const identity=candidateIdentity([{urls:[url]}]);
        if(closed||!(/^[a-z0-9_.]{1,64}$/).test(username)||!identity)return false;
        const token=version(username,identity);if(!token)return false;
        const image=cache.import(bytes);apply(username,image,token);
        return current(username,token)&&(people.get(username)?.width||0)>=512;
    }
    function close(){if(saveTimer)clearTimeout(saveTimer);saveTimer=null;savePeople(true);closed=true;portraitListeners.clear();cache.close();sources.close();vs.close();desktop?.close();}
    return {observe,snapshot,row,file,close,racePortrait,lookup,applyOriginals,applyCachedOriginal,
        prioritizeOriginals:(groups,priority)=>cache.promoteOriginals?.(groups.flatMap(group=>group.urls),priority),
        readPortraitDocument:(username,excludedUrls)=>desktop?.get(username,{documentOnly:true,excludedUrls}),
        normalizeObservation:input,
        hasFreshOriginal(username) {
            const person=people.get(username);
            return !!person?.verified && person.width>=512 && now()-person.checkedAt<600000
                && (!versions.get(username)?.identity || versions.get(username).identity===person.identity);
        },
        observationIdentity:username=>versions.get(clean(username))?.identity || '',
        subscribePortraits(listener) {
            portraitListeners.add(listener);
            return () => portraitListeners.delete(listener);
        },
        idle:username=>username?Promise.all([pending.get(clean(username)),...[...directPending].filter(([key])=>key.startsWith(clean(username)+'|')).map(([,task])=>task)]):Promise.all([...pending.values(),...directPending.values()])};
}
module.exports={createWidgetPortraits};
