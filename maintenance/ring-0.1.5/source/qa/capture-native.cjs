'use strict';
const {app,desktopCapturer}=require('electron'),fs=require('node:fs'),path=require('node:path');
app.whenReady().then(async()=>{try{const sources=await desktopCapturer.getSources({types:['window'],thumbnailSize:{width:1440,height:900}});const game=sources.find(s=>s.name==='Online Boxing 3D');if(!game)throw Error('No native game window');fs.writeFileSync(path.join(__dirname,'posture-0018',process.argv[2]||'native.png'),game.thumbnail.toPNG());app.exit(0);}catch(e){console.error(e);app.exit(1);}});
