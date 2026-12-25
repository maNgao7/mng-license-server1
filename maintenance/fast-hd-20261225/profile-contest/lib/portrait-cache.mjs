import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {imageSize} from 'image-size';
import avatarTools from './vendor/avatars.cjs';
const {avatarUrl,downloadAvatar,imageExtension}=avatarTools;
const downloadLanes=['selected','original','thumbnail'];
const downloadLimits={selected:4,original:2,thumbnail:1};
const pendingLimits={selected:132,original:128,thumbnail:96};

const imageUrls=value=>typeof value==='string'?[value]:Array.isArray(value)?value.filter(url=>typeof url==='string'):value&&typeof value==='object'?imageUrls(value.urlList||value.url_list||value.urls||value.url):[];
export function portraitCandidates(data){
  const u=data.user||{},seen=new Set();
  return [
    [4,[u.avatarLarger,u.avatar_larger,data.avatarLarger,data.avatar_larger]],
    [3,[u.avatarLarge,u.avatar_large,data.avatarLarge,data.avatar_large]],
    [2,[u.avatarMedium,u.avatar_medium,u.avatarUrls,u.profilePicture,u.profilePictureUrl,u.profilePictureUrls,data.avatarUrls,data.profilePictureUrl,data.profilePictureUrls,data.profilePicture,data.avatar]],
    [1,[u.avatarThumb,u.avatar_thumb,data.avatarThumb,data.avatar_thumb]],
  ].map(([rank,values])=>({rank,urls:values.flatMap(imageUrls).filter(url=>{if(!avatarUrl(url)||seen.has(url))return false;seen.add(url);return true;}).slice(0,16)})).filter(candidate=>candidate.urls.length);
}

export class PortraitCache {
  constructor(folder,{download=downloadAvatar,maxEntries=1500,now=Date.now,maxAge=600000}={}){
    this.now=now;this.maxAge=maxAge;this.checked=new Map();this.forced=new Map();this.folder=folder;this.download=download;this.maxEntries=Math.max(1,maxEntries);this.active={selected:0,original:0,thumbnail:0};this.jobs=[];this.pending=new Map();this.index=new Map();this.content=new Map();this.dimensions=new Map();this.closed=false;this.failures=new Map();
    fs.mkdirSync(folder,{recursive:true});
    try{const index=JSON.parse(fs.readFileSync(path.join(folder,'index.json'),'utf8'));for(const [key,file] of Object.entries(index))if(/^[a-f0-9]{64}$/.test(key)&&/^[a-f0-9-]{36}\.(png|jpg|webp|gif)$/.test(file)&&fs.existsSync(path.join(folder,file)))this.index.set(key,file);}catch{}
    try{for(const [key,file] of Object.entries(JSON.parse(fs.readFileSync(path.join(folder,'content-index.json'),'utf8'))))if(/^[a-f0-9]{64}$/.test(key)&&/^[a-f0-9-]{36}\.(png|jpg|webp|gif)$/.test(file)&&fs.existsSync(path.join(folder,file)))this.content.set(key,file);}catch{}
  }
  async get(urls,{priority=false,forceRefresh=false,minEdge=0}={}){
    if(this.closed)return '';
    const candidates=[...new Set(urls||[])].slice(0,16).map(avatarUrl).filter(Boolean);
    const lane=()=>{
      const current=typeof priority==='function'?priority():priority;
      return current==='selected'?'selected':current?'original':'thumbnail';
    };
    const meetsMinimum=image=>{
      if(!image)return false;
      const {width,height}=this.info(image);
      return Math.min(width,height)>=minEdge;
    };
    if(!forceRefresh)for(const url of candidates){
      const file=this.index.get(createHash('sha256').update(url.href).digest('hex'));
      if(!file||!fs.existsSync(path.join(this.folder,file)))continue;
      const image='./tikmng/media/file/'+file.split('.')[0];
      if(meetsMinimum(image))return image;
    }
    if(minEdge){
      // Bound the race while allowing a later signed variant to supply the original.
      for(let offset=0;offset<candidates.length&&!this.closed;offset+=3){
        const image=await Promise.any(candidates.slice(offset,offset+3).map(async url=>{
          const image=await this.getOne(url,lane(),forceRefresh);
          if(!meetsMinimum(image))throw new Error('No HD portrait at this URL');
          return image;
        })).catch(()=>'');
        if(image)return image;
      }
      return '';
    }
    for(const url of candidates){
      if(this.closed)return '';
      const image=await this.getOne(url,lane(),forceRefresh);
      if(meetsMinimum(image))return image;
    }
    return '';
  }
  promote(urls){
    const keys=new Set(urls.map(avatarUrl).filter(Boolean).map(url=>createHash('sha256').update(url.href).digest('hex')));
    for(const job of this.jobs)if(keys.has(job.key)&&job.lane==='original')job.lane='selected';
    this.pump();
  }
  getOne(url,lane,forceRefresh){
    const key=createHash('sha256').update(url.href).digest('hex');let fallback='';
    if(this.pending.has(key)){
      const job=this.jobs.find(job=>job.key===key);
      if(job&&downloadLanes.indexOf(lane)<downloadLanes.indexOf(job.lane)){job.lane=lane;this.pump();}
      return this.pending.get(key);
    }
    if(this.index.has(key)){
      const file=this.index.get(key);
      if(fs.existsSync(path.join(this.folder,file))){
        fallback='./tikmng/media/file/'+file.split('.')[0];
        if((!forceRefresh&&(this.checked.get(key)||0)>this.now())||(this.forced.get(key)||0)>this.now())return Promise.resolve(fallback);
      }else this.index.delete(key);
      }
    if((this.failures.get(key)||0)>this.now())return Promise.resolve(fallback);
    if(this.pending.size>=pendingLimits[lane])return Promise.resolve(fallback);
    let done;const promise=new Promise(resolve=>done=resolve);this.pending.set(key,promise);if(forceRefresh){this.forced.set(key,this.now()+5000);while(this.forced.size>this.maxEntries)this.forced.delete(this.forced.keys().next().value);}
    this.jobs.push({key,url:url.href,done,lane,fallback});this.pump();return promise;
  }
  pump(){
    for(const lane of downloadLanes)while(!this.closed&&this.active[lane]<downloadLimits[lane]){
      const index=this.jobs.findIndex(job=>job.lane===lane);
      if(index<0)break;
      const [job]=this.jobs.splice(index,1);
      this.active[lane]++;
      this.run(job).finally(()=>{this.pending.delete(job.key);this.active[lane]--;this.pump();});
    }
  }
  async run(job){
    try{
      const image=await this.download(job.url,{signal:AbortSignal.timeout(job.lane==='thumbnail'?4000:10000)});if(this.closed)return job.done('');
      const size=imageSize(image.bytes);if(!size.width||!size.height||size.width>8192||size.height>8192)throw new Error('Invalid portrait dimensions');
      this.checked.set(job.key,this.now()+this.maxAge);while(this.checked.size>this.maxEntries)this.checked.delete(this.checked.keys().next().value);job.done(this.store(image.bytes,image.extension,size,job.key));this.failures.delete(job.key);
    }catch{this.failures.set(job.key,this.now()+20000);while(this.failures.size>256)this.failures.delete(this.failures.keys().next().value);job.done(job.fallback||'');}
  }
  store(bytes,extension,size,key){
    const digest=createHash('sha256').update(bytes).digest('hex');let file=this.content.get(digest);
    if(!file||!fs.existsSync(path.join(this.folder,file))){
      file=randomUUID()+'.'+extension;
      // Original photo files stay valid even when old signed-URL lookup entries expire.
      fs.writeFileSync(path.join(this.folder,file),bytes,{flag:'wx',mode:0o600});
    }
    this.content.delete(digest);this.content.set(digest,file);this.index.delete(key);this.index.set(key,file);
    for(const map of [this.index,this.content])while(map.size>this.maxEntries)map.delete(map.keys().next().value);
    this.dimensions.set(file.split('.')[0],{width:size.width,height:size.height});
    for(const [name,map] of [['index',this.index],['content-index',this.content]]){const temp=path.join(this.folder,name+'.tmp');fs.writeFileSync(temp,JSON.stringify(Object.fromEntries(map)));fs.renameSync(temp,path.join(this.folder,name+'.json'));}
    return './tikmng/media/file/'+file.split('.')[0];
  }
  file(id){if(!/^[a-f0-9-]{36}$/.test(id))return '';for(const extension of ['png','jpg','webp','gif']){const file=path.join(this.folder,id+'.'+extension);if(fs.existsSync(file))return file;}return '';}
  info(image){
    const id=/^\.\/tikmng\/media\/file\/([a-f0-9-]{36})$/.exec(image||'')?.[1];if(!id)return {width:0,height:0};
    if(this.dimensions.has(id))return this.dimensions.get(id);
    try{const file=this.file(id);if(!file||fs.statSync(file).size>5*1024*1024)return {width:0,height:0};const size=imageSize(fs.readFileSync(file)),result={width:size.width,height:size.height};this.dimensions.set(id,result);return result;}catch{return {width:0,height:0};}
  }
  importCached(bytes){return this.import(bytes,{minimum:1});}
  import(bytes,{minimum=512}={}){
    if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>5*1024*1024)throw new Error('Fotoğraf en fazla 5 MB olabilir.');
    const extension=imageExtension(bytes);if(!['png','jpg','webp'].includes(extension))throw new Error('PNG, JPEG veya WebP fotoğraf seç.');
    let size;try{size=imageSize(bytes);}catch{throw new Error('Fotoğraf dosyası okunamadı.');}
    if(Math.min(size.width||0,size.height||0)<minimum)throw new Error('Net görüntü için en az 512 × 512 piksel fotoğraf seç.');
    if(Math.max(size.width,size.height)>4096)throw new Error('Fotoğraf en fazla 4096 × 4096 piksel olabilir.');
    const key=createHash('sha256').update('manual:').update(bytes).digest('hex');
    const existing=this.index.get(key);
    if(existing&&fs.existsSync(path.join(this.folder,existing)))return './tikmng/media/file/'+existing.split('.')[0];
    return this.store(bytes,extension,size,key);
  }
  close(){this.closed=true;for(const job of this.jobs)job.done('');this.jobs=[];}
}
