'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{execFileSync}=require('node:child_process');
const root=__dirname,source=path.join(root,'source'),artifacts=path.join(root,'artifacts');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const baseline=JSON.parse(fs.readFileSync(path.join(root,'assets-baseline.json'),'utf8'));
for(const entry of baseline.files){const bytes=fs.readFileSync(path.join(source,entry.path));if(hash(bytes)!==entry.sha256||bytes.length!==entry.bytes)throw Error('Asset baseline mismatch: '+entry.path);}
execFileSync(process.execPath,['build-release.cjs'],{cwd:source,stdio:'inherit'});
fs.mkdirSync(artifacts,{recursive:true});const archive=path.join(artifacts,'profile-contest-0.4.1.zip');
const quote=value=>"'"+value.replaceAll("'","''")+"'";
const items=['dist','host.cjs','package.json'].map(p=>quote(path.join(source,p))).join(',');
execFileSync('pwsh',['-NoProfile','-Command',`$ErrorActionPreference='Stop'; Compress-Archive -LiteralPath ${items} -DestinationPath ${quote(archive)} -Force`],{stdio:'inherit'});
const files=[];function walk(relative){const file=path.join(source,relative);if(fs.statSync(file).isDirectory())for(const name of fs.readdirSync(file).sort())walk(relative+'/'+name);else{const bytes=fs.readFileSync(file);files.push({path:relative,bytes:bytes.length,sha256:hash(bytes)});}}
for(const file of ['dist','host.cjs','package.json'])walk(file);
const bytes=fs.readFileSync(archive);const manifest={version:'0.4.1',archive:path.relative(root,archive).replaceAll('\\','/'),bytes:bytes.length,sha256:hash(bytes),unchangedAssets:baseline.files.length,files};
fs.writeFileSync(path.join(root,'package-contents.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(JSON.stringify({archive:manifest.archive,bytes:manifest.bytes,sha256:manifest.sha256,unchangedAssets:manifest.unchangedAssets,files:files.length}));
