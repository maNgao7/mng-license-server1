import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';

const source = fileURLToPath(new URL('../', import.meta.url));
const {version} = JSON.parse(await fs.readFile(path.join(source, 'package.json'), 'utf8'));
const output = path.resolve(process.argv[2] || `D:/TikMnG-ProfileTournament-${version}-release/game`);
if (output === path.resolve(source)) throw Error('Choose a separate package directory.');
const topTools = ['desktop-live.cjs','desktop-portraits.cjs','launcher-portraits.cjs',
  'broadcast-relay.cjs','licensed-signing.cjs','tiktok-connection.cjs','live-retry-policy.cjs'];
const files = [];
async function collect(relative) {
  for (const entry of await fs.readdir(path.join(source, relative), {withFileTypes:true})) {
    const name = relative + '/' + entry.name;
    if (entry.isDirectory()) await collect(name);
    else if (entry.isFile() && !name.endsWith('.map') && name !== 'web/broadcast-document.html') files.push(name);
  }
}
for (const folder of ['src','web','tools/portrait-cache','tools/runtime/shared','tools/runtime/lib']) await collect(folder);
files.push(...topTools.map(name => 'tools/' + name));
await fs.mkdir(output, {recursive:true});
const {broadcastDocument} = await import('../src/broadcast.mjs');
await fs.writeFile(path.join(source,'web/broadcast-document.html'), broadcastDocument({fresh:true}));
files.push('web/broadcast-document.html');
for (const relative of files) {
  const destination = path.join(output, relative);
  await fs.mkdir(path.dirname(destination), {recursive:true});
  await fs.copyFile(path.join(source, relative), destination);
}
const manifest = {schema:1,id:'profile-tournament',title:'Profil Turnuvası',version,
  type:'tikmng-launcher-web-game',launcherMinimumVersion:'8.0.32',steamRequired:false,
  desktopMode:'tournament',views:['tournament','tournament-gifts','tournament-winners','tournament-leaders','tournament-alltime'],
  runtime:'launcher-electron',entry:'src/server.mjs',files:[]};
for (const relative of [...new Set(files)].sort()) {
  const bytes = await fs.readFile(path.join(output, relative));
  manifest.files.push({path:relative,bytes:bytes.length,sha256:crypto.createHash('sha256').update(bytes).digest('hex')});
}
await fs.writeFile(path.join(output,'manifest.json'), JSON.stringify(manifest,null,2)+'\n');
await fs.copyFile(path.join(source,'package.json'), path.join(output,'package.json'));
console.log(JSON.stringify({directory:output,id:manifest.id,version:manifest.version,files:manifest.files.length}));
