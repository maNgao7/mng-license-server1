'use strict';
// Rebuild static posters from the game's existing videos; never edits originals.
const fs=require('node:fs'),path=require('node:path'),{spawn}=require('node:child_process');
const root=path.resolve(__dirname,'..'),out=path.join(root,'public/background-previews');
fs.mkdirSync(out,{recursive:true});
const videos=[...fs.readdirSync(path.join(root,'public/background-library')).filter(f=>/\.mp4$/i.test(f)).map(f=>path.join(root,'public/background-library',f)),
  ...fs.readdirSync(path.join(root,'public/assets/backgrounds')).filter(f=>/\.mp4$/i.test(f)).map(f=>path.join(root,'public/assets/backgrounds',f))];
let next=0;
async function worker(){while(next<videos.length){const input=videos[next++],target=path.join(out,path.basename(input,'.mp4')+'.jpg');
  await new Promise((resolve,reject)=>{const child=spawn('ffmpeg',['-hide_banner','-loglevel','error','-nostdin','-y','-ss','2','-i',input,'-frames:v','1','-vf','scale=320:180:force_original_aspect_ratio=increase,crop=320:180,thumbnail=60','-q:v','4',target],{windowsHide:true,stdio:['ignore','ignore','pipe']});let error='';child.stderr.on('data',d=>error+=d);child.on('error',reject);child.on('exit',code=>code===0&&fs.existsSync(target)?resolve():reject(Error(input+': '+error)));});
}}
Promise.all([worker(),worker(),worker()]).then(()=>console.log(videos.length+' background posters rebuilt.')).catch(e=>{console.error(e);process.exitCode=1});
