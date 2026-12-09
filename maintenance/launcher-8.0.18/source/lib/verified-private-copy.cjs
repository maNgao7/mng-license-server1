'use strict';
const fs=require('node:fs'),path=require('node:path');
// A Steam update is not permission to replace an already working private base.
// Callers authenticate the receipt and package before this read-only check.
async function verifyPrivateCopy({game,base,prior,indexHash,signal,assertSafePath,metadata,hashFile,identitiesTrusted=false,expectedHash=item=>item.sha256}){
    // A cancelled support update can leave a valid base with complete:false.
    // Require the earlier authenticated receipt and check the entire base again.
    if(!prior||prior.indexHash!==indexHash||!prior.files||typeof prior.source!=='string')return null;
    const receipts={};
    for(const item of base.values()){
        signal?.throwIfAborted();
        const file=assertSafePath(path.join(game,item.path));
        const recorded = prior.files[item.path];
        try {
            const before = await metadata(file);
            if ((await fs.promises.stat(file)).size !== item.bytes) return null;
            // Authenticate unchanged identities from a completed copy. Rehash
            // changed files or every file after interrupted preparation.
            const unchanged = identitiesTrusted && recorded?.target === before;
            if (!unchanged && await hashFile(file, signal) !== expectedHash(item)) return null;
            if (await metadata(file) !== before) return null;
            receipts[item.path] = { source: recorded?.source || '', target: before };
        } catch (error) {
            if (error.code === 'ENOENT') return null;
            throw error;
        }
    }
    return receipts;
}
module.exports={verifyPrivateCopy};
