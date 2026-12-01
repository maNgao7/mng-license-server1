'use strict';
const fs=require('node:fs'),path=require('node:path');
// Source snapshots move; reuse the workspace's installed test dependencies.
function find(relative){
 for(let dir=__dirname;;dir=path.dirname(dir)){
  const candidate=path.join(dir,relative);
  if(fs.existsSync(candidate))return candidate;
  if(path.dirname(dir)===dir)throw Error('Local dependency missing: '+relative);
 }
}
module.exports={find};
