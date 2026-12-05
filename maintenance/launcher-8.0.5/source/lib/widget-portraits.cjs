'use strict';
const path=require('node:path');
const fs=require('node:fs');
const clean=value=>String(value||'').replace(/^@/,'').trim().toLowerCase();
function createWidgetPortraits({folder,BrowserWindow,session,folders=[],engine=require('./portrait-engine.cjs'),now=Date.now}={}){
    const cache=new engine.PortraitCache(folder),desktop=BrowserWindow&&session?engine.createDesktopPortraits({BrowserWindow,session}):null;
    const sources=new engine.ProfileSources({render:desktop?name=>desktop.get(name):undefined}),vs=new engine.VsPortraits({folders});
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
            people.set(username,{image:item.image,width:item.width,verified:false,profile:item.nickname?{nickname:String(item.nickname).slice(0,128)}:undefined});
        }
    }catch{}
    function savePeople(immediate=false){
        if(!peopleFile||closed)return;
        if(!immediate){if(!saveTimer){saveTimer=setTimeout(()=>{saveTimer=null;savePeople(true);},100);saveTimer.unref?.();}return;}
        try{
            fs.mkdirSync(folder,{recursive:true});
            fs.writeFileSync(peopleFile+'.tmp',JSON.stringify({schemaVersion:1,people:[...people].map(([username,p])=>({username,image:p.image,width:p.width,nickname:p.profile?.nickname||''}))}),{mode:0o600});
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
    function apply(username,image){
        if(closed||!image)return;
        const size=cache.info(image),width=Math.min(size.width,size.height),old=people.get(username);
        if(!width||(old&&old.width>=width))return;
        const id=image.split('/').pop();people.set(username,{...old,image:'/widget/gift-assets/portrait-'+id+'.png',width,verified:true});
        while(people.size>1500)people.delete(people.keys().next().value);
        savePeople();
    }
    async function resolve(username,candidates){
        const urls=candidates.flatMap(group=>group.urls);
        const cached=vs.cached(username);if(cached)apply(username,cache.import(cached.bytes));
        for(const group of candidates){const image=await cache.get(group.urls,{priority:group.rank>=3});apply(username,image);if((people.get(username)?.width||0)>=512)break;}
        if((people.get(username)?.width||0)>=512||closed)return;
        const known=await vs.get(username,urls);if(known)apply(username,cache.import(known.bytes));
        if((people.get(username)?.width||0)>=512||closed)return;
        const originals=await sources.get(username,{preferRender:true});
        for(const group of originals){apply(username,await cache.get(group.urls,{priority:true}));const person=people.get(username);if(person&&group.profile){person.profile=group.profile;savePeople();}}
    }
    function observe(data,{priority=false}={}){
        data=input(data);if(closed||!data)return;const username=data.username;
        if(now()-windowStart>=600000){windowStart=now();budget=0;}
        if(now()-priorityStart>=60000){priorityStart=now();priorityBudget=0;}
        const candidates=engine.portraitCandidates(data);
        if(candidates.length){
            liveCandidates.delete(username);
            liveCandidates.set(username,candidates);
            while(liveCandidates.size>1500)liveCandidates.delete(liveCandidates.keys().next().value);
        }
        // A late real event portrait must not wait behind a slow username-only
        // public-page lookup or its retry timer. The cache deduplicates URLs.
        const signature=JSON.stringify(candidates);
        if(candidates.length&&(people.get(username)?.width||0)<512&&(pending.has(username)||(retryAfter.get(username)||0)>now()||budget>=60||pending.size>=8)&&
            !directPending.has(username)&&directPending.size<8&&(directAttempted.get(username)?.signature!==signature||now()-directAttempted.get(username).at>=60000)){
            directAttempted.set(username,{signature,at:now()});while(directAttempted.size>1500)directAttempted.delete(directAttempted.keys().next().value);
            const task=cache.get(candidates.flatMap(group=>group.urls),{priority:true}).then(image=>apply(username,image)).catch(()=>{}).finally(()=>directPending.delete(username));
            directPending.set(username,task);
        }
        if((people.get(username)?.width||0)>=512||pending.has(username)||(retryAfter.get(username)||0)>now())return;
        if(pending.size>=8)return;
        if(budget>=60){if(!priority||priorityBudget>=12)return;priorityBudget++;}else budget++;
        retryAfter.set(username,now()+60000);while(retryAfter.size>1500)retryAfter.delete(retryAfter.keys().next().value);
        const task=resolve(username,candidates).catch(()=>{}).finally(()=>pending.delete(username));pending.set(username,task);
    }
    // Race participants can use the portrait attached to their live event immediately.
    // The shared lookup still improves the image later when a larger source is available.
    async function racePortrait(username,data,{priority=false}={}){
        if(closed||!(/^[a-z0-9_.]{1,64}$/).test(username))return '';
        const cachedFile=()=>{
            const image=row({username})?.avatar;
            return image?file(path.basename(image)):'';
        };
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
            apply(username,image);
            return cachedFile();
        };
        const eventPortrait=await Promise.any([get(preferred),get(quick)]).catch(()=>'');
        if(eventPortrait)return eventPortrait;
        observe({...data,username});
        if(priority && !pending.has(username)){
            const known=vs.cached(username);
            if(known)apply(username,cache.import(known.bytes));
            if(!cachedFile()){
                const originals=await sources.get(username);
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
        if(saved&&Number(value.avatarWidth)>=(photo?.width||0))return {...rest,avatar:cachedAvatar};
        return photo?{...rest,...photo.profile,avatar:photo.image,avatarWidth:photo.width}:rest;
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
    function lookup(username){username=clean(username);row({username});observe({username},{priority:true});return row({username});}
    function close(){if(saveTimer)clearTimeout(saveTimer);saveTimer=null;savePeople(true);closed=true;cache.close();sources.close();vs.close();desktop?.close();}
    return {observe,snapshot,row,file,close,racePortrait,lookup,idle:username=>username?Promise.all([pending.get(clean(username)),directPending.get(clean(username))]):Promise.all([...pending.values(),...directPending.values()])};
}
module.exports={createWidgetPortraits};
