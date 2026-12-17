import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {broadcastDocument} from '../src/broadcast.mjs';

const source = fileURLToPath(new URL('../', import.meta.url));
const { version } = JSON.parse(await fs.readFile(path.join(source, 'package.json'), 'utf8'));
if (!process.argv[2]) throw new Error('Supply a new package staging directory.');
const destination = path.resolve(process.argv[2]);
await fs.mkdir(destination, {recursive:true});
if ((await fs.readdir(destination)).length) throw new Error('Package staging directory must be empty.');
const directories = ['src','web','tools/portrait-cache','tools/runtime/shared','tools/runtime/lib'];
const topTools = ['desktop-live.cjs','desktop-portraits.cjs','launcher-portraits.cjs',
  'broadcast-relay.cjs','licensed-signing.cjs','tiktok-connection.cjs'];
const files = [];
async function collect(folder) {
  for (const entry of await fs.readdir(path.join(source,folder),{withFileTypes:true})) {
    const name = folder + '/' + entry.name;
    if (entry.isDirectory()) await collect(name);
    else if (entry.isFile() && !name.endsWith('.map')) files.push(name);
  }
}
for (const folder of directories) await collect(folder);
files.push(...topTools.map(name=>'tools/'+name));
for (const name of files) {
  const output = path.join(destination,name);
  await fs.mkdir(path.dirname(output),{recursive:true});
  await fs.copyFile(path.join(source,name),output);
}
await fs.writeFile(path.join(destination,'web/broadcast-document.html'),broadcastDocument());
const manifest = {schema:1,id:'post-vs',title:'Gönderi VS',version,
  type:'tikmng-launcher-web-game',launcherMinimumVersion:'8.0.23',steamRequired:false,
  desktopMode:'duel',views:['profiles','bar','votes','queue'],
  runtime:'launcher-electron',entry:'src/server.mjs',files:[]};
for (const name of [...new Set([...files,'web/broadcast-document.html'])].sort()) {
  const bytes = await fs.readFile(path.join(destination,name));
  manifest.files.push({path:name,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
}
await fs.writeFile(path.join(destination,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
await fs.writeFile(path.join(destination,'package.json'),JSON.stringify({name:'tikmng-post-vs',version,private:true,type:'module'},null,2)+'\n');
console.log(JSON.stringify({directory:destination,files:manifest.files.length,views:manifest.views,steamRequired:false}));
