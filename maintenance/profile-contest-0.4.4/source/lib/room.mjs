import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {TopList} from './top.mjs';
import * as engine from '../dist/core.mjs';
import {frameStyles} from '../dist/frame-styles.mjs';
import {catalog,profiles as examples} from '../dist/data.mjs';
import {interaction,clearInteractions} from '../dist/people.mjs';
import {portraitCandidates} from './portrait-cache.mjs';
import identityTools from './portrait-identity.cjs';
const {portraitIdentity,candidateIdentity,samePortrait}=identityTools;
import liveSession from './vendor/live-session.cjs';
import mapping from './vendor/normalize.cjs';
const {createLiveSession}=liveSession;
const {normalizeProfile,normalizeGift,terminalGift}=mapping;
const clean=value=>engine.normalizeUser(value);
const validUsername=value=>/^[a-z0-9_.]{1,64}$/.test(value);
const limit=(n,max=Number.MAX_SAFE_INTEGER-100000)=>Number.isSafeInteger(n)&&n>=0&&n<=max;

export class ContestRoom {
  constructor({id,folder,portraits,profileSources,vsPortraits,resolvePortrait,createConnection,createOverlay,onChange=()=>{},port=()=>0,accessKey='',offline=false}){
    Object.assign(this,{id,folder,portraits,profileSources,vsPortraits,resolvePortrait,onChange});this.epoch=crypto.randomUUID();this.sources=new Map();this.portraitSequence=0;this.upgrades=new Set();this.portraitRetry=new Map();this.widgetClients=0;
    this.profiles=new Map();this.state=engine.createState([],catalog);this.source='live';this.version=0;this.fresh=true;this.observed=0;this.profileEpoch=0;this.statistics={chat:0,like:0,gift:0,member:0};this.broadcastViewers=0;this.saveTimer=null;this.notifyTimer=null;this.closed=false;
    this.offline=offline;this.overlayStatus={status:'idle',ready:false,message:'HTTPS bağlantısı henüz hazırlanmadı.',publicBase:''};
    this.portraitVersions=new Map();this.interactionEvents=new Set();this.portraitQueue=[];this.warmBudget={at:Date.now(),count:0};
    this.giftReceipts=[];this.receiptKeys=new Set();this.comboCounts=new Map();this.settings={};this.top=new TopList();this.load();this.top.award(this.state,this.profiles);
    this.live=createLiveSession({createConnection,onStatus:status=>{
      const previous=this.liveStatus;this.liveStatus=status;
      const relevant=!previous||['status','username','roomId','reason','attempt','nextRetryAt'].some(key=>previous[key]!==status[key]);
      if(status.roomId&&this.liveRoom&&this.liveRoom!==status.roomId){engine.reset(this.state);this.profileEpoch++;this.sources.clear();this.portraitQueue=[];this.interactionEvents.clear();this.profiles=new Map([...this.profiles].filter(([id])=>this.state.slots.includes(id)).map(([id,p])=>[id,clearInteractions(p)]));}
      if(status.roomId)this.liveRoom=status.roomId;if(relevant)this.changed();
    },onEvent:(type,data)=>this.receive(type,data)});
    this.liveStatus=this.live.status();
    this.overlay=!offline&&createOverlay?createOverlay({store:{get:(key,fallback)=>this.settings[key]??fallback,set:(key,value)=>{this.settings[key]=value;this.save();}},port:port(),accessKey,namespace:'profile-contest-test',getChannel:()=>this.channel(),onStatus:status=>{this.overlayStatus=status;this.changed();}}):null;
  }
  channel(){return 'profil-yarismasi-'+this.id.slice(0,8);}
  load(){
    try{
      const saved=JSON.parse(fs.readFileSync(path.join(this.folder,this.id+'.json'),'utf8'));
      if(![2,3,4].includes(saved.version))return;
      this.top=new TopList(saved.top);
      this.profiles=new Map((saved.profiles||[]).filter(p=>p&&validUsername(p.id)&&typeof p.name==='string'&&typeof p.image==='string'&&(p.image===''||p.image==='assets/logo.png'||/^\.\/tikmng\/media\/file\/[a-f0-9-]{36}$/.test(p.image)||/^assets\/photos\/\d+\.(png|jpg|webp)$/.test(p.image))).slice(-1500).map(p=>{const next={...p,imageSequence:0};delete next.lastComment;if(Array.isArray(p.portraitSources))this.sources.set(p.id,p.portraitSources.slice(0,4));return [p.id,next];}));
      this.state=engine.restore(saved.state,[...this.profiles.values()],catalog);
      const old=saved.state,active=this.state.slots.slice(0,this.state.mode);
      if(old&&['idle','running','paused','finished'].includes(old.phase)&&old.giftPoints?.length===4&&old.giftPoints.every(n=>limit(n))){
        this.state.giftPoints=[...old.giftPoints];
        if(old.likePoints?.length===4&&old.likePoints.every(n=>limit(n)))this.state.likePoints=[...old.likePoints];
        for(const [user,count] of Object.entries(old.likeRemainders||{}).slice(0,20000))if(validUsername(user)&&limit(count,1000000))Object.defineProperty(this.state.likeRemainders,user,{value:count,writable:true,enumerable:true,configurable:true});
        this.state.testRound=old.testRound===true;
        this.state.votes=Object.create(null);
        for(const [user,slot] of Object.entries(old.votes||{}).slice(0,20000))if(validUsername(user)&&Number.isInteger(slot)&&slot>=0&&slot<this.state.mode&&active[slot])Object.defineProperty(this.state.votes,user,{value:slot,writable:true,enumerable:true,configurable:true});
        this.state.phase=old.phase==='running'?'paused':old.phase;
        this.state.remainingMs=limit(old.remainingMs,3600000)?old.remainingMs:this.state.duration*1000;
        this.state.processed=(old.processed||[]).filter(s=>typeof s==='string'&&s.length<200).slice(-2048);
        this.state.activity=(old.activity||[]).filter(a=>a&&Number.isInteger(a.slot)&&a.slot>=0&&a.slot<4&&typeof a.id==='string').slice(0,30);
        this.state.round=limit(old.round,1000000)&&old.round>0?old.round:1;
        this.state.runId=typeof old.runId==='string'&&old.runId.length<100?old.runId:'';
        this.state.winners=(old.winners||[]).filter(n=>Number.isInteger(n)&&n>=0&&n<this.state.mode);
        this.state.resultEndsAt=this.state.phase==='finished'?Date.now()+8000:null;
        if(old.lastResult&&Array.isArray(old.lastResult.totals)&&old.lastResult.totals.length===4&&old.lastResult.totals.every(row=>limit(row?.total)))this.state.lastResult={totals:old.lastResult.totals,winners:[...this.state.winners],endedAt:limit(old.lastResult.endedAt)?old.lastResult.endedAt:Date.now()};
        this.state.revision=limit(old.revision)?old.revision+1:1;
        if(saved.version===2&&this.state.phase==='finished'&&this.state.runId)this.top.awarded.add(this.state.runId);
      }
      // Saved Top identities can outlive the bounded audience list; recover photos without interactions or selection.
      for(const row of this.top.rows.values())if(!this.profiles.has(row.id))this.profiles.set(row.id,{id:row.id,name:row.name,image:row.image,source:'live'});
      this.source=saved.source==='demo'?'demo':'live';this.settings=saved.settings||{};this.liveRoom=String(saved.liveRoom||'');this.fresh=false;
      for(const key of (saved.giftEvents||[]).slice(-2048))if(typeof key==='string'&&/^gift:[a-f0-9]{64}$/.test(key))this.interactionEvents.add(key);
      for(const [key,count] of (saved.comboCounts||[]).slice(-4096))if(/^[a-f0-9]{64}$/.test(key)&&limit(count,2147483647))this.comboCounts.set(key,count);
    }catch{}
  }
  save(){
    clearTimeout(this.saveTimer);if(this.closed)return;
    this.saveTimer=setTimeout(()=>this.flush(),200);this.saveTimer.unref?.();
  }
  flush(){
    clearTimeout(this.saveTimer);
    try{fs.mkdirSync(this.folder,{recursive:true});const file=path.join(this.folder,this.id+'.json'),temp=file+'.tmp';const state={...this.state,remainingMs:engine.remaining(this.state)};
      fs.writeFileSync(temp,JSON.stringify({version:4,top:this.top.saved(),state,source:this.source,profiles:[...this.profiles.values()],settings:this.settings,liveRoom:this.liveRoom,giftEvents:[...this.interactionEvents].filter(k=>k.startsWith('gift:')).slice(-2048),comboCounts:[...this.comboCounts].slice(-4096)}),{mode:0o600});fs.renameSync(temp,file);
    }catch{this.storageError=true;}
  }
  changed(){if(this.closed)return;this.top.award(this.state,this.profiles);this.version++;this.fresh=false;this.save();if(!this.notifyTimer)this.notifyTimer=setTimeout(()=>{this.notifyTimer=null;this.onChange(this);},16);}
  presentation(){return {soundEnabled:this.settings.soundEnabled!==false,soundVolume:Math.max(0,Math.min(1,Number.isFinite(this.settings.soundVolume)?this.settings.soundVolume:0.75)),giftSoundEnabled:this.settings.giftSoundEnabled!==false,giftVolume:Math.max(0,Math.min(1,Number.isFinite(this.settings.giftVolume)?this.settings.giftVolume:0.4)),giftBubbles:this.settings.giftBubbles!==false,shortcutEnabled:this.settings.shortcutEnabled!==false,shortcut:['KeyP','Space','F8'].includes(this.settings.shortcut)?this.settings.shortcut:'KeyP'};}
  engagement(){return {likesPerFps:this.settings.likesPerFps||100,fpsPerReward:this.settings.fpsPerReward||1};}
  receipts(){return this.giftReceipts.filter(event=>event.at>Date.now()-20000);}
  giftReceipt(event,result,key){
    if(this.receiptKeys.has(key))return;
    this.receiptKeys.add(key);if(this.receiptKeys.size>2048)this.receiptKeys.delete(this.receiptKeys.values().next().value);
    const chosen=engine.giftCountMode(this.state)?result?.slot:Object.hasOwn(this.state.votes,event.user)?this.state.votes[event.user]:null;
    const slot=Number.isInteger(chosen)&&chosen<this.state.mode&&(engine.giftCountMode(this.state)||this.state.slots[chosen])?chosen:null;
    const sender=this.profiles.get(event.user),target=slot===null?null:this.profiles.get(this.state.slots[slot]);
    this.giftReceipts.push({id:crypto.randomUUID(),at:Date.now(),runId:this.state.runId,sender:String(sender?.name||event.user).slice(0,80),target:String(target?.name||'').slice(0,80),slot,giftId:String(event.giftId),giftName:String(event.giftName||'Hediye').slice(0,80),repeat:Math.max(1,Math.min(2147483647,Math.trunc(Number(event.repeat)||1))),points:result?.ok?result.points:0,scored:!!result?.ok,status:result?.ok?'scored':this.state.phase!=='running'?this.state.phase:slot===null?'no-choice':'unknown-value'});
    this.giftReceipts=this.receipts().slice(-96);
  }
  snapshot(){return {type:'state',room:this.id,epoch:this.epoch,engagement:this.engagement(),top:this.top.snapshot(),state:this.state,profiles:[...this.profiles.values()].map(({portraitSources,lastComment,originalImage,...p})=>p),giftReceipts:this.receipts(),source:this.source,live:this.liveStatus,observed:this.observed,viewerCount:this.broadcastViewers,overlay:this.overlayStatus,lastUsername:this.settings.lastUsername||'',presentation:this.presentation(),widgetClients:this.widgetClients,networkEnabled:!this.offline,version:this.version,fresh:this.fresh,storageError:!!this.storageError,time:Date.now()};}
  publicSnapshot(){
    const totals=engine.scores(this.state),state=this.state;
    const profiles=state.slots.slice(0,state.mode).flatMap((id,i)=>id?[{id:'frame'+i,username:id,name:this.profiles.get(id)?.name||id,image:this.profiles.get(id)?.image||''}]:[]);
    const event=state.activity[0];
    return {type:'state',room:this.id,epoch:this.epoch,engagement:this.engagement(),top:this.top.snapshot(),profiles,giftReceipts:this.receipts(),presentation:this.presentation(),state:{schema:1,scoringMode:state.scoringMode,slotGifts:state.slotGifts,lastResult:state.lastResult,mode:state.mode,frameStyle:state.frameStyle,hideEmptySlots:false,duration:state.duration,phase:state.phase,remainingMs:engine.remaining(state),endsAt:state.endsAt,resultEndsAt:state.resultEndsAt,round:state.round,runId:state.runId,slots:state.slots.map((id,i)=>id&&i<state.mode?'frame'+i:null),totals,winners:state.winners,activity:event?[{id:event.id,kind:event.kind,slot:event.slot,points:event.points,giftId:event.giftId,moved:event.moved}]:[]},version:this.version,time:Date.now()};
  }
  observe(data,type){
    const profile=normalizeProfile(data),id=profile.username;if(!validUsername(id))return '';
    const old=this.profiles.get(id),next=interaction({...old,id,name:profile.nickname||id,image:old?.image||'',source:'live',lastSeen:Date.now()},type,data);
    this.profiles.set(id,next);this.top.refresh(next);this.observed++;
    if(this.profiles.size>1500){const expired=[...this.profiles].find(([name])=>!this.state.slots.includes(name));if(expired)this.profiles.delete(expired[0]);}
    const candidates=portraitCandidates(data);if(candidates.length){this.sources.set(id,candidates);next.portraitSources=candidates;}
    if(this.sources.size>1500)this.sources.delete(this.sources.keys().next().value);
    const token=this.portraitToken(id,candidates);
    if(token)void this.updatePortrait(id,candidates.length?candidates:(this.sources.get(id)||next.portraitSources||[]),this.profileEpoch,++this.portraitSequence,this.state.slots.includes(id),token);
    if(['chat','like','gift'].includes(type))this.warmPortrait(id);
    return id;
  }
  portraitToken(id,candidates=[],identityOverride='',authoritative=false){
    const identity=identityOverride||candidateIdentity(candidates);let token=this.portraitVersions.get(id);
    if(!token){token={identity:this.profiles.get(id)?.imageIdentity||'',generation:0,retired:[]};this.portraitVersions.set(id,token);while(this.portraitVersions.size>1500)this.portraitVersions.delete(this.portraitVersions.keys().next().value);}
    if(identity&&identity!==token.identity){if(!authoritative&&token.retired.includes(identity))return null;if(token.identity)token.retired=[...token.retired,token.identity].slice(-8);token.identity=identity;token.generation++;}
    return {...token};
  }
  portraitCurrent(id,token){return token&&this.portraitVersions.get(id)?.generation===token.generation&&this.portraitVersions.get(id)?.identity===token.identity;}
  async updatePortrait(id,candidates,epoch,sequence,thorough=false,token=this.portraitToken(id,candidates)){
    if(!token)return;
    if(token.identity)candidates=samePortrait(candidates,token.identity);
    for(const candidate of candidates){
      const current=this.profiles.get(id);if(this.closed||epoch!==this.profileEpoch||!current||current.photoOverride||!this.portraitCurrent(id,token))return;
      if(!thorough&&current.image&&current.imageIdentity===token.identity&&candidate.rank<(current.imageRank||0))continue;
      const image=await this.portraits.get(candidate.urls,{priority:this.state.slots.includes(id)?'selected':thorough});
      if(!image)continue;
      const latest=this.profiles.get(id);if(this.closed||epoch!==this.profileEpoch||!latest||latest.photoOverride||!this.portraitCurrent(id,token))return;
      const rank=latest.imageRank||0,size=this.portraits.info?.(image)||{width:0,height:0},old=this.portraits.info?.(latest.image)||{width:latest.imageWidth||0,height:latest.imageHeight||0};
      const pixels=Math.min(size.width,size.height),previous=Math.min(old.width,old.height);
      const worse=previous>0?(pixels<previous||pixels===previous&&(candidate.rank<rank||candidate.rank===rank&&sequence<(latest.imageSequence||0))):(candidate.rank<rank||candidate.rank===rank&&sequence<(latest.imageSequence||0));
      if(latest.image&&latest.imageIdentity===token.identity&&worse){if(thorough)continue;return;}
      const changed=latest.image!==image||latest.imageRank!==candidate.rank;
      latest.imageRank=candidate.rank;latest.imageSequence=sequence;latest.imageIdentity=token.identity;
      latest.imageWidth=size.width;latest.imageHeight=size.height;if(changed)latest.imageCheckedAt=Date.now();
      if(changed){latest.image=image;this.top.refresh(latest);this.changed();}
      if(!thorough)return;
    }
  }
  warmPortrait(id,priority=false){
    const p=this.profiles.get(id);
    if(this.offline||this.closed||p?.source!=='live'||p.photoOverride||(!this.resolvePortrait&&Math.min(p.imageWidth||0,p.imageHeight||0)>=512&&Date.now()-(p.imageCheckedAt||0)<600000)||this.upgrades.has(id))return;
    if(!priority&&(this.portraitRetry.get(id)||0)>Date.now())return;
    const queued=this.portraitQueue.indexOf(id);
    if(queued>=0){if(priority){this.portraitQueue.splice(queued,1);this.portraitQueue.unshift(id);}return;}
    if(Date.now()-this.warmBudget.at>600000)this.warmBudget={at:Date.now(),count:0};
    if(!priority&&(this.portraitQueue.length>=24||this.warmBudget.count>=60))return;
    p.imageStatus='queued';
    if(priority)this.portraitQueue.unshift(id);else{this.portraitQueue.push(id);this.warmBudget.count++;}
    this.pumpPortraits();
  }
  pumpPortraits(){
    while(!this.closed&&this.upgrades.size<4&&this.portraitQueue.length){const id=this.portraitQueue.shift();void this.upgradePortrait(id);}
  }
  async upgradePortrait(id){
    const person=this.profiles.get(id);
    if(this.offline||this.closed||this.upgrades.has(id)||person?.source!=='live'||person.photoOverride)return;
    if(!this.resolvePortrait&&Math.min(person.imageWidth||0,person.imageHeight||0)>=512&&Date.now()-(person.imageCheckedAt||0)<600000)return;
    this.upgrades.add(id);person.imageStatus='loading';this.changed();const epoch=this.profileEpoch;let token=this.portraitToken(id);
    try{
      const candidates=this.sources.get(id)||person.portraitSources||[];
      if(candidates.length)person.portraitSources=candidates;
      // Read the launcher's existing cache; this hook must not open an SDK session.
      // Pending/blank associations never overwrite this game's last valid image.
      let shared;try{shared=await this.resolvePortrait?.(id,{forceRefresh:Date.now()-(person.imageCheckedAt||0)>=600000});}catch{}
      if(!shared?.bytes&&Math.min(person.imageWidth||0,person.imageHeight||0)<512)shared=await this.vsPortraits?.get(id,candidates.flatMap(c=>c.urls));
      if(this.closed||epoch!==this.profileEpoch||!this.profiles.has(id)||!this.portraitCurrent(id,token))return;
      const current=this.profiles.get(id);
      if(shared?.url&&!shared.identity)shared={...shared,identity:portraitIdentity(shared.url)};
      if(shared?.bytes&&current&&!current.photoOverride){
        if(shared.identity&&shared.identity!==token.identity){token=this.portraitToken(id,[],shared.identity,true);if(!token)return;}
        const image=this.portraits.importCached?.(shared.bytes)??this.portraits.import(shared.bytes),size=this.portraits.info(image);
        const digest=crypto.createHash('sha256').update(shared.bytes).digest('hex');
        const replaced=shared.identity?shared.identity!==current.imageIdentity:!current.imageIdentity&&current.imageDigest&&current.imageDigest!==digest;
        if(image&&(replaced||Math.min(size.width,size.height)>=Math.min(current.imageWidth||0,current.imageHeight||0))&&current.image!==image){
          Object.assign(current,{image,imageWidth:size.width,imageHeight:size.height,imageRank:4,imageIdentity:shared.identity||token.identity,imageDigest:digest,imageSource:shared.source||'launcher-cache'});this.changed();
        }
      }
      if(shared?.bytes&&Math.min(current?.imageWidth||0,current?.imageHeight||0)>=512)return;
      const publicSources=await this.profileSources?.get(id,{preferRender:true,forceRefresh:Date.now()-(current?.imageCheckedAt||0)>=600000})||[];
      if(this.closed||epoch!==this.profileEpoch||!this.profiles.has(id)||!this.portraitCurrent(id,token))return;
      const nextToken=publicSources.length?this.portraitToken(id,publicSources,'',true):token;
      await this.updatePortrait(id,publicSources.length?publicSources:candidates,epoch,++this.portraitSequence,true,nextToken);
      const after=this.profiles.get(id);
      if(!after?.photoOverride&&Math.min(after?.imageWidth||0,after?.imageHeight||0)<512){const rendered=await this.profileSources?.get(id,{renderOnly:true})||[];if(!this.closed&&epoch===this.profileEpoch&&this.profiles.has(id)&&this.portraitCurrent(id,nextToken)){const renderedToken=rendered.length?this.portraitToken(id,rendered):nextToken;await this.updatePortrait(id,rendered,epoch,++this.portraitSequence,true,renderedToken);}}
    }catch{}finally{const current=this.profiles.get(id);if(!this.closed&&epoch===this.profileEpoch&&current){current.imageCheckedAt=Date.now();current.imageStatus=Math.min(current.imageWidth||0,current.imageHeight||0)>=512?'ready':'unavailable';this.changed();}this.portraitRetry.set(id,Date.now()+(this.resolvePortrait?5000:60000));this.upgrades.delete(id);this.pumpPortraits();}
  }
  importPortrait(id,bytes){
    const person=this.profiles.get(id);if(!person||!this.state.slots.includes(id))return {ok:false,reason:'Önce fotoğrafı değiştirilecek profili bir çerçeveye seç.'};
    try{const image=this.portraits.import(bytes),size=this.portraits.info(image);
      if(!person.photoOverride)person.originalImage=person.image;
      Object.assign(person,{photoOverride:true,image,imageWidth:size.width,imageHeight:size.height});this.changed();return {ok:true};
    }catch(error){return {ok:false,reason:error.message};}
  }
  receive(type,data){
    if(this.closed)return;
    if(Object.hasOwn(this.statistics,type))this.statistics[type]++;
    if(type==='viewer'){this.broadcastViewers=Math.max(0,Math.trunc(Number(data.viewerCount??data.viewer_count??data.total??0))||0);this.changed();return;}
    const message=data.common?.msgId||data.msgId;
    if(['chat','like'].includes(type)&&message){const key=type+':'+this.liveStatus.roomId+':'+String(message).slice(0,200);if(this.interactionEvents.has(key))return;this.interactionEvents.add(key);if(this.interactionEvents.size>2048)this.interactionEvents.delete(this.interactionEvents.values().next().value);}
    let gift,coins;
    if(type==='gift'){
      gift=normalizeGift(data,this.id,this.liveStatus.roomId,{anonymous:engine.giftCountMode(this.state)});
      if(!gift)return;
      if(gift.combo){
        if(this.interactionEvents.has('gift:'+gift.combo))return;
        const total=gift.event.repeatCount, previous=this.comboCounts.get(gift.combo)||0;
        if(total<=previous)return;
        gift.event.repeatCount=total-previous;
        gift.event.eventId=crypto.createHash('sha256').update(gift.combo+':'+total).digest('hex');
        gift.keys=[gift.event.eventId];
        this.comboCounts.delete(gift.combo);this.comboCounts.set(gift.combo,total);
        if(this.comboCounts.size>4096)this.comboCounts.delete(this.comboCounts.keys().next().value);
      }
      if(gift.keys.some(key=>this.interactionEvents.has('gift:'+key)))return;
      for(const key of gift.keys)this.interactionEvents.add('gift:'+key);
      while(this.interactionEvents.size>4096)this.interactionEvents.delete(this.interactionEvents.values().next().value);
      const details=[data.gift,data.giftDetails,data.extendedGiftInfo].filter(Boolean),configured=catalog.find(g=>g.id===gift.event.giftId);
      coins=[data.diamondCount,data.diamond_count,...details.flatMap(d=>[d.diamondCount,d.diamond_count]),configured?.coins].map(Number).find(n=>Number.isSafeInteger(n)&&n>0);
    }
    const user=this.observe(type==='gift'?{...data,giftCount:gift.event.repeatCount,coins:coins?Math.min(1000000000,coins*gift.event.repeatCount):0}:data,type);if(!user&&!(type==='gift'&&engine.giftCountMode(this.state)))return;
    let result;
    if(type==='chat')result=engine.vote(this.state,{user,text:data.comment??data.content??data.message,id:crypto.createHash('sha256').update('chat:'+this.liveStatus.roomId+':'+String(data.common?.msgId||data.msgId||crypto.randomUUID())).digest('hex')});
    if(type==='like')result=engine.like(this.state,{user,count:data.likeCount??data.like_count??data.count,id:message?'live:'+this.liveStatus.roomId+':'+message:crypto.randomUUID()},this.engagement());
    if(type==='gift'){
      if(gift){const details=[data.gift,data.giftDetails,data.extendedGiftInfo].filter(Boolean),configured=catalog.find(g=>g.id===gift.event.giftId);
        const event={user,giftId:gift.event.giftId,repeat:gift.event.repeatCount,id:gift.keys.at(-1),coinValue:coins,giftName:String(data.giftName||details.find(d=>d.name)?.name||configured?.name||'Hediye')};
        result=engine.gift(this.state,event);this.giftReceipt(event,result,'live:'+event.id);}
    }
    if(result?.ok)this.state.activity[0].source='live';
    this.changed();
  }
  command(action,args={}){
    this.top.award(this.state,this.profiles);
    const s=this.state,locked=['running','paused'].includes(s.phase),no=reason=>({ok:false,reason});let result={ok:true};
    switch(action){
      case 'import-settings':
        if(!this.fresh)return no('Kayıtlı ayarlar zaten mevcut.');
        if(args.saved?.schema===1){const saved=args.saved.frameLayout===2?args.saved:{...args.saved,slots:[null,null,null,null]};for(const p of examples)if(saved.slots?.includes(p.id))this.profiles.set(p.id,{...p,source:'demo'});const mode=this.state.scoringMode,gifts=this.state.slotGifts;this.state=engine.restore(saved,[...this.profiles.values()],catalog);this.state.scoringMode=mode;this.state.slotGifts=gifts;}
        break;
      case 'examples': if(!this.offline)return no('Test katılımcıları normal oturumda kapalı.');if(locked)return no('Önce turu bitir.');for(const [i,p] of examples.entries())this.profiles.set(p.id,interaction({...p,source:'demo'},i<4?'chat':'like',i<4?{comment:'Merhaba'}:{likeCount:5},i+1));this.source='demo';break;
      case 'source':if(args.value==='demo'&&!this.offline)return no('Test görünümü normal oturumda kapalı.');this.source=args.value==='demo'?'demo':'live';break;
      case 'portraits':for(const id of (Array.isArray(args.ids)?args.ids:[]).slice(0,12))if(this.profiles.has(id)&&Date.now()-(this.profiles.get(id).pickerCheckedAt||0)>5000){const p=this.profiles.get(id);p.pickerCheckedAt=Date.now();p.imageCheckedAt=0;this.warmPortrait(id,true);}break;
      case 'assign':if(!this.profiles.has(args.id))return no('Bu profil listede yok.');if(!engine.assign(s,Number(args.slot),args.id))return no('Tur sırasında profil değiştirilemez.');this.warmPortrait(args.id,true);break;
      case 'unassign':if(!engine.unassign(s,Number(args.slot)))return no('Tur sırasında profil kaldırılamaz.');break;
      case 'mode':if(!engine.setMode(s,args.mode))return no('Tur sırasında mod değiştirilemez.');break;
      case 'frame-style':if(!frameStyles.some(frame=>frame.id===args.id))return no('Geçerli bir çerçeve seç.');s.frameStyle=args.id;s.revision++;break;
      case 'duration':if(locked)return no('Tur sırasında süre değiştirilemez.');s.duration=Math.max(10,Math.min(3600,Math.trunc(Number.isFinite(Number(args.seconds))?Number(args.seconds):120)));if(s.phase==='idle'){if(engine.giftCountMode(s))engine.resetTimer(s);else engine.reset(s);}break;
      case 'remaining-time':if(engine.tick(s))this.changed();if(!['running','paused'].includes(s.phase))return no('Başlatılmış bir tur yok.');s.remainingMs=Math.max(1,Math.min(3600,Math.trunc(Number(args.seconds)||1)))*1000;if(s.phase==='running')s.endsAt=Date.now()+s.remainingMs;s.revision++;break;
      case 'pause':if(!locked)return no('Başlatılmış bir tur yok.');engine.pause(s);break;
      case 'sound':this.settings.soundEnabled=args.enabled!==false;this.settings.soundVolume=Math.max(0,Math.min(1,Number.isFinite(Number(args.volume))?Number(args.volume):0.75));break;
      case 'gift-feedback':this.settings.giftSoundEnabled=args.enabled!==false;this.settings.giftVolume=Math.max(0,Math.min(1,Number.isFinite(Number(args.volume))?Number(args.volume):0.4));this.settings.giftBubbles=args.bubbles!==false;break;
      case 'shortcut':this.settings.shortcutEnabled=args.enabled!==false;if(['KeyP','Space','F8'].includes(args.key))this.settings.shortcut=args.key;break;
      case 'restore-portrait':{const person=this.profiles.get(args.id);if(!person||!s.slots.includes(args.id))return no('Profil seçili değil.');if(person.photoOverride){const original=person.originalImage||'';person.image=/^\.\/tikmng\/media\/file\/[a-f0-9-]{36}$/.test(original)||/^assets\/photos\/\d+\.(png|jpg|webp)$/.test(original)?original:'';person.photoOverride=false;person.imageRank=0;const size=this.portraits.info(person.image);person.imageWidth=size.width;person.imageHeight=size.height;delete person.originalImage;void this.upgradePortrait(args.id);}break;}
      case 'toggle':if(locked)engine.pause(s);else if(s.phase==='finished')engine.nextRound(s);else result=engine.start(s);break;
      case 'timer-reset':engine.resetTimer(s);break;
      case 'scoring-mode':
        if(locked)return no('Önce turu bitir.');
        if(!['normal','gift-count'].includes(args.mode))return no('Geçerli bir sayım modu seç.');
        if(s.scoringMode!==args.mode){s.scoringMode=args.mode;engine.reset(s);}break;
      case 'gift-settings':
        if(args.activate===true&&!engine.giftCountMode(s)&&s.phase!=='idle')return no('Hediye adedi modunu açmadan önce yeni turu hazırla.');
        result=engine.configureGifts(s,args.giftIds,catalog);
        if(result.ok&&args.activate===true&&!engine.giftCountMode(s)){s.scoringMode='gift-count';engine.reset(s);}break;
      case 'reset':engine.reset(s);break;
      case 'finish':engine.finish(s);break;
      case 'vote':if(!this.offline)return no('Test eylemleri normal oturumda kapalı.');s.testRound=true;result=engine.vote(s,{...args,user:clean(args.user),id:args.id||crypto.randomUUID()});if(result.ok)s.activity[0].source='test';break;
      case 'gift':{if(!this.offline)return no('Test eylemleri normal oturumda kapalı.');s.testRound=true;const gift=catalog.find(g=>g.id===String(args.giftId));if(!gift)return no('Hediye katalogda yok.');const event={...args,user:clean(args.user),id:args.id||crypto.randomUUID(),coinValue:gift.coins,giftName:gift.name};result=engine.gift(s,event);if(result.ok){s.activity[0].source='test';this.giftReceipt(event,result,'test:'+event.id);}break;}
      case 'like':if(!this.offline)return no('Test eylemleri normal oturumda kapalı.');s.testRound=true;result=engine.like(s,{...args,user:clean(args.user),id:args.id||crypto.randomUUID()},this.engagement());break;
      case 'like-settings':{
        const threshold=Number(args.likesPerFps),reward=Number(args.fpsPerReward);
        if(!Number.isInteger(threshold)||threshold<1||threshold>1000000||!Number.isInteger(reward)||reward<1||reward>1000000)return no('Beğeni ve FPS değerleri 1–1.000.000 arasında olmalı.');
        this.settings.likesPerFps=threshold;this.settings.fpsPerReward=reward;
        // A settings change applies only to future likes, never retroactively.
        s.likeRemainders=Object.create(null);break;
      }
      case 'top-add':{const profile=this.profiles.get(args.id)||this.top.rows.get(args.id);if(!this.top.add(profile))return no('Geçerli bir katılımcı seç.');break;}
      case 'top-remove':if(!this.top.rows.delete(args.id))return no('Bu kişi Top listesinde yok.');break;
      case 'top-reset':this.top.rows.clear();break;
      case 'top-limit':if(!Number.isInteger(Number(args.limit))||Number(args.limit)<1||Number(args.limit)>100)return no('Gösterilecek kişi sayısı 1–100 arasında olmalı.');this.top.limit=Number(args.limit);break;
      case 'connect':{const username=clean(args.username);if(!validUsername(username))return no('Geçerli bir TikTok kullanıcı adı gir.');if(locked&&this.liveStatus.username&&username!==clean(this.liveStatus.username))return no('Yayıncıyı değiştirmeden önce turu bitir.');this.source='live';this.settings.lastUsername=username;if(!(['connected','connecting'].includes(this.liveStatus.status)&&username===clean(this.liveStatus.username)))void this.live.start(username);break;}
      case 'disconnect':this.live.stop();if(s.phase==='running')engine.pause(s);break;
      case 'prepare-widget':if(!this.overlay)return no('HTTPS bağlantısı bu test oturumunda kapalı.');this.overlay.start(this.channel());break;
      default:return no('Geçersiz işlem.');
    }
    if(result.ok)this.changed();return result;
  }
  tick(){if(engine.tick(this.state))this.changed();if(!this.offline)for(const id of new Set([...this.state.slots.slice(0,this.state.mode),...this.top.snapshot().rows.slice(0,this.top.limit).map(row=>row.id)])){let p=this.profiles.get(id);const row=this.top.rows.get(id);if(!p&&row){p={id,name:row.name,image:row.image,source:'live'};this.profiles.set(id,p);}if(p?.source==='live'&&!p.photoOverride&&(this.resolvePortrait||Math.min(p.imageWidth||0,p.imageHeight||0)<512)&&(this.portraitRetry.get(id)||0)<=Date.now())this.warmPortrait(id,true);}}
  close(){if(this.state.phase==='running')engine.pause(this.state);this.live.close();this.overlay?.close();clearTimeout(this.notifyTimer);this.flush();this.closed=true;clearTimeout(this.saveTimer);}
}
