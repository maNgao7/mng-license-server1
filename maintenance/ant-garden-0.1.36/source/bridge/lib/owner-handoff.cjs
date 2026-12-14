'use strict';
function validateHandoff(request,now=Date.now()){
 if(!request||request.schema!==1||!/^[a-f0-9-]{36}$/.test(request.id||'')||!Number.isSafeInteger(request.at)||Math.abs(now-request.at)>15000)throw Error('Yayın devralma isteği geçersiz veya süresi dolmuş.');
 const base=new URL(request.url);
 if(base.protocol!=='http:'||base.hostname!=='127.0.0.1'||!base.port||base.username||base.password||base.pathname!=='/'||base.search||base.hash||!/^[a-f0-9]{64}$/.test(request.token||''))throw Error('Ortak yayın adresi geçersiz.');
 const username=String(request.username||'').trim().replace(/^@/,'').toLowerCase();
 if(username&&!/^[a-z0-9_.]{2,32}$/.test(username))throw Error('Yayın hesabı geçersiz.');
 return {id:request.id,username,owner:{MNG_SHARED_LIVE_URL:base.href,MNG_SHARED_LIVE_TOKEN:request.token}};
}
function ownerEnvironment(env,owner){const next={...env};for(const key of Object.keys(next))if(/^(MNG_SHARED_LIVE_|MNG_LIVE_OWNER_|MNG_FORZA_PUBLISHER_)/.test(key))delete next[key];return {...next,...owner};}
module.exports={validateHandoff,ownerEnvironment};
