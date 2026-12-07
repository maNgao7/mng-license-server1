'use strict';
const {portraitIdentity}=require('./portrait-identity.cjs');
const imageSize=require('./portrait-dimensions.cjs');
function pixels(photo){try{const size=imageSize(photo.buffer);return Math.min(size.width,size.height)||0;}catch{return 0;}}
function choosePortrait(previous,next){
    if(!next)return previous;
    if(!previous)return next;
    if(!portraitIdentity(previous.url)||portraitIdentity(previous.url)!==portraitIdentity(next.url))return next;
    const oldSize=pixels(previous),newSize=pixels(next);
    return oldSize>newSize||oldSize===newSize&&previous.buffer.length>next.buffer.length?previous:next;
}
function createPortraitGuard({now=Date.now}={}){
    const people=new Map(),pending=new Map(),attempts=new Map();
    function observe(user,url,{authoritative=false}={}){
        let state=people.get(user);const identity=portraitIdentity(url);
        if(!state){state={identity,url,generation:0,retired:[]};people.set(user,state);while(people.size>5000)people.delete(people.keys().next().value);}
        else if(identity&&identity!==state.identity){if(!authoritative&&state.retired.includes(identity))return {...state};state.retired=[...state.retired,state.identity].slice(-8);Object.assign(state,{identity,url,generation:state.generation+1});}
        else if(identity)state.url=url;
        return {...state};
    }
    const current=(user,token)=>people.get(user)?.generation===token.generation&&people.get(user)?.identity===token.identity;
    async function download(url,load){
        if(pending.has(url))return pending.get(url);
        const task=Promise.resolve().then(load).finally(()=>pending.delete(url));pending.set(url,task);return task;
    }
    function refresh(user){const last=attempts.get(user);if(last!==undefined&&now()-last<5000)return false;attempts.set(user,now());while(attempts.size>5000)attempts.delete(attempts.keys().next().value);return true;}
    return {observe,current,download,refresh,peek:user=>people.get(user)};
}
module.exports={choosePortrait,createPortraitGuard,portraitIdentity};
