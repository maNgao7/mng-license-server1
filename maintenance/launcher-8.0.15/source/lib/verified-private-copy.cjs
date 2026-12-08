'use strict';
const fs=require('node:fs'),path=require('node:path');
// A Steam update is not permission to replace an already working private base.
// Callers authenticate the receipt and package before this read-only check.
async function verifyPrivateCopy({game,base,prior,indexHash,signal,assertSafePath,metadata,hashFile,expectedHash=item=>item.sha256}){
    // A cancelled support update can leave a valid base with complete:false.
    // Require the earlier authenticated receipt and check the entire base again.
    if(!prior||prior.indexHash!==indexHash||!prior.files||typeof prior.source!=='string')return null;
    const receipts={};
    for(const item of base.values()){
        signal?.throwIfAborted();
        const file=assertSafePath(path.join(game,item.path));
        let before;
        try{before=await metadata(file);}catch(error){if(error.code==='ENOENT')return null;throw error;}
        if((await fs.promises.stat(file)).size!==item.bytes)return null;
        // Recheck actual bytes when Steam changed, including the native DLL and
        // metadata. A receipt alone does not authorize unknown native content.
        if(await hashFile(file,signal)!==expectedHash(item)||await metadata(file)!==before)return null;
        receipts[item.path]={source:prior.files[item.path]?.source||'',target:before};
    }
    return receipts;
}
module.exports={verifyPrivateCopy};
