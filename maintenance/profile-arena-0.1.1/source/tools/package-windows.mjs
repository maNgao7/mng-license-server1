import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';

const source=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const version=JSON.parse(fs.readFileSync(path.join(source,'package.json'),'utf8')).version;
const root=process.env.ARENA_PACKAGE_ROOT || `D:/TikMnG-ProfileArena-${version}-release`;
const stage=path.join(root,`Profil-Arenasi-${version}-Windows`);
const app=path.join(stage,'resources','app');
const runtime=process.env.ARENA_ELECTRON_RUNTIME || 'D:/TikMnG-ProfileArena-0.1.0-preview/desktop-runtime';
const excluded=new Set(['.bin','.cache','.nx','.git','nx','rxjs','fast-check','pure-rand','@types']);
fs.mkdirSync(stage,{recursive:true});
function copy(from,to,{dependencies=false}={}){
  if(dependencies&&excluded.has(path.basename(from))||/\.(?:log|tmp)$/i.test(from))return;
  const resolved=fs.realpathSync(from),stat=fs.statSync(resolved);
  if(stat.isDirectory()){
    fs.mkdirSync(to,{recursive:true});
    for(const entry of fs.readdirSync(resolved))copy(path.join(resolved,entry),path.join(to,entry),{dependencies});
  }else{fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(resolved,to);}
}
for(const item of fs.readdirSync(runtime,{withFileTypes:true})){
  if(item.name==='resources')continue;
  copy(path.join(runtime,item.name),path.join(stage,item.name));
}
fs.mkdirSync(app,{recursive:true});
for(const name of ['src','web'])copy(path.join(source,name),path.join(app,name));
const tools=path.join(app,'tools');fs.mkdirSync(tools,{recursive:true});
for(const name of ['desktop.cjs','desktop-live.cjs','desktop-portraits.cjs','launcher-portraits.cjs',
  'broadcast-relay.cjs','game-access.cjs','licensed-signing.cjs','live-retry-policy.cjs','tiktok-connection.cjs',
  'portrait-cache','runtime'])copy(path.join(source,'tools',name),path.join(tools,name));
copy(fs.realpathSync(path.join(source,'node_modules')),path.join(app,'node_modules'),{dependencies:true});
const metadata=JSON.parse(fs.readFileSync(path.join(source,'package.json'),'utf8'));
delete metadata.devDependencies;delete metadata.scripts;
metadata.main='tools/portable-entry.cjs';
fs.writeFileSync(path.join(app,'package.json'),JSON.stringify(metadata,null,2));
fs.writeFileSync(path.join(tools,'portable-entry.cjs'),`'use strict';
const path = require('node:path');
const local = process.env.LOCALAPPDATA || path.join(require('node:os').homedir(), 'AppData', 'Local');
process.env.PROFILE_ARENA_DATA_ROOT = process.env.PROFILE_ARENA_TEST_DATA_ROOT || path.join(local, 'TikMnG', 'ProfileArena');
require('./desktop.cjs');
`);
// The published widget is built here, not by a tool installed on the recipient's PC.
const {broadcastDocument}=await import('../src/broadcast.mjs');
fs.writeFileSync(path.join(app,'web','broadcast-document.html'),broadcastDocument({fresh:true}));
const appRequire=createRequire(path.join(app,'package.json'));
for(const dep of Object.keys(metadata.dependencies))appRequire.resolve(dep);
for(const dep of ['tiktok-live-connector','tiktok-live-api-sdk'])await import(new URL('file:///'+appRequire.resolve(dep).replaceAll('\\','/')));
const notes=`PROFİL ARENASI — Windows 64 bit\r\n\r\n1. ZIP dosyasını bilgisayarınıza indirin.\r\n2. Sağ tıklayıp Tümünü Ayıkla ile klasörü çıkarın.\r\n3. Klasörün içindeki ProfilArenasi.exe dosyasını açın.\r\n\r\nTikTok yayınına bağlanmak için internet ve geçerli TikMnG hesabı/lisansı gerekir.\r\nOyun lisansı bölümünden kendi lisansınızı etkinleştirebilirsiniz.\r\nYayın hesabını yazın, Bağlan'a basın. İki profili seçin, süreyi belirleyip turu başlatın.\r\nSohbette 1 ve 2 oyları ile seçilen hediyeler ortak bara eklenir.\r\nKazanan kendi yerinde kalır; yeni rakibi yayıncı seçer. Seri yenilince sıfırlanır.\r\nProfil, ortak bar ve kazananlar bağlantıları panelden ayrı ayrı kopyalanır.\r\nFotoğrafın küçük sürümü hemen görünür; TikTok'un sağladığı daha yüksek çözünürlük hazır olunca değişir.\r\n\r\nBu pakette kişisel hesap, lisans anahtarı, sohbet kaydı veya izleyici fotoğrafı bulunmaz.\r\nAyar ve önbellek her bilgisayarda yerel kullanıcı klasöründe tutulur.\r\n`;
fs.writeFileSync(path.join(stage,'BASLAMADAN-OKU.txt'),notes,'utf8');
fs.writeFileSync(path.join(stage,'manifest.json'),JSON.stringify({id:'profile-arena',title:'Profil Arenası',version:metadata.version,type:'tikmng-standalone-game',platform:'win32-x64',executable:'ProfilArenasi.exe',launcherSource:'resources/app',saveDirectory:'%LOCALAPPDATA%/TikMnG/ProfileArena'},null,2));
const forbidden=/^(?:desktop-ready\.json|license-v1\.bin|settings-v1\.json|overlay-v1\.json|people-v1\.json|mng-config\.json|index\.json|content-index\.json)$/;
const files=[];
function walk(dir){for(const e of fs.readdirSync(dir,{withFileTypes:true})){
  const file=path.join(dir,e.name),rel=path.relative(stage,file).replaceAll('\\','/');
  if(fs.lstatSync(file).isSymbolicLink())throw Error('Linked file remains: '+rel);
  if(e.isDirectory()){if(['user-data','portraits','.avatar-cache','session'].includes(e.name))throw Error('Private directory: '+rel);walk(file);}
  else{if(forbidden.test(e.name))throw Error('Private filename: '+rel);const bytes=fs.readFileSync(file);files.push({path:rel,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')});}
}}
walk(stage);
fs.writeFileSync(path.join(root,'package-files.json'),JSON.stringify({version:metadata.version,createdAt:new Date().toISOString(),files},null,2));
console.log(JSON.stringify({stage,files:files.length,bytes:files.reduce((n,f)=>n+f.bytes,0),linkedFiles:0,privateFiles:0,bundledWidget:true}));
