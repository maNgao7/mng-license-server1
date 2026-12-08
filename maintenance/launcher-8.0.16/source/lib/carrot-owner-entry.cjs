'use strict';
const fs=require('node:fs'),path=require('node:path');
const {assertSafePath,hashFile}=require('./download.cjs');

// A packaged Electron executable runs its bundled main, ignoring a JS filename
// argument. Dispatch this explicit mode before creating any launcher window or
// reading its profile. External owner code must match the reviewed mod manifest.
async function start(electron,{env=process.env,load=require,verify}={}){
 const game=env.CARROT_GAME_ROOT;
 if(typeof game!=='string'||!path.isAbsolute(game)||path.basename(game).toLowerCase()!=='game')throw Error('Geçerli Havuç Gezegeni klasörü gerekli.');
 const directory=assertSafePath(path.dirname(game)),safeGame=assertSafePath(game);
 const manifest=await (verify||require('./carrot-package.cjs').verifyPackageDirectory)(directory,{allowMutable:true});
 if(manifest.type!=='tikmng-carrot-support')throw Error('Havuç Gezegeni paketi doğrulanamadı.');
 const code=manifest.files.filter(row=>row.path==='support/TikMnGLauncher/desktop.cjs'||row.path.startsWith('support/TikMnGLauncher/bridge/'));
 if(!code.some(row=>row.path==='support/TikMnGLauncher/desktop.cjs'))throw Error('Bağlantı bileşeni eksik.');
 for(const row of code){const staged=assertSafePath(path.join(safeGame,row.path.slice('support/'.length)));
  if(await hashFile(staged)!==row.sha256)throw Error('Bağlantı bileşeni değişmiş; oyunu onarın.');
 }
 env.BALLOON_NODE_MODULES=path.dirname(path.dirname(require.resolve('ws/package.json')));
 load(path.join(safeGame,'TikMnGLauncher/desktop.cjs'));
}
module.exports={start};
