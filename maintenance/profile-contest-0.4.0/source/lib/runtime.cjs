'use strict';
const path=require('node:path'),os=require('node:os');
const unavailable=()=>{throw new Error('Profil Yarışması TikMnG Launcher üzerinden açılmalıdır.');};
module.exports={defaultData:path.join(os.homedir(),'AppData/Local/TikMnG/profile-contest'),vsPortraitFolders:()=>[],createConnection:unavailable,createOverlay:unavailable};
