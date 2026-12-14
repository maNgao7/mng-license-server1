'use strict';
const fs=require('node:fs'),path=require('node:path');
function validatePayload(directory,files){
 const requireFile=name=>{if(!files.get(name.toLowerCase())?.bytes)throw Error('Karınca paket içeriği eksik: '+name);};
 const read=name=>{requireFile(name);return JSON.parse(fs.readFileSync(path.join(directory,name),'utf8'));};
 const gifts=read('TikMnGLauncher/assets/settings/gifts.json');
 if(!Array.isArray(gifts)||!gifts.length)throw Error('Karınca hediye kataloğu boş.');
 const ids=new Set();
 for(const gift of gifts){const id=String(gift.id);if(!/^\d+$/.test(id)||ids.has(id))throw Error('Karınca hediye kataloğu geçersiz.');ids.add(id);requireFile('TikMnGLauncher/assets/settings/gifts/'+id+'.png');requireFile('TikMnGAssets/gifts/'+id+'.png');}
 const defaults=read('TikMnGLauncher/assets/settings/default-actions-v1.json');
 if(defaults.schema!==1||!Array.isArray(defaults.rules))throw Error('Karınca eylem ayarları geçersiz.');
 for(const rule of defaults.rules)if(!ids.has(String(rule.giftId)))throw Error('Eylemin hediyesi katalogda yok: '+rule.giftId);
 const dependencies=read('TikMnGLauncher/bridge/runtime/DEPENDENCIES.json');
 if(!Array.isArray(dependencies.packages)||!dependencies.packages.length)throw Error('Karınca yayın çalışma zamanı boş.');
 const required=new Set(['tiktok-live-connector','ws']);
 for(const item of dependencies.packages){if(typeof item.path!=='string'||!/^node_modules\/(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+(?:\/node_modules\/(?:@[a-z0-9_.-]+\/)?[a-z0-9_.-]+)*$/.test(item.path))throw Error('Karınca bağımlılık yolu geçersiz.');requireFile('TikMnGLauncher/bridge/runtime/'+item.path+'/package.json');required.delete(item.name);}
 if(required.size)throw Error('Karınca yayın bağımlılıkları eksik.');
}
module.exports={validatePayload};
