import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const read=file=>JSON.parse(fs.readFileSync(path.join(root,file),'utf8'));
test('ant 0.1.36 has one verified full package in server, web and Launcher catalogs',()=>{
 const sources=['content-defaults.json','web/content-catalog-7.0.0.json','maintenance/launcher-8.0.27/source/lib/catalog-defaults.json','maintenance/launcher-8.0.27/source/lib/published-games.json'];
 const records=sources.map(file=>read(file).games.find(game=>game.id==='ant-garden'));
 for(const game of records){assert.equal(game.version,'0.1.36');assert.equal(game.bytes,588260231);assert.equal(game.sha256,'cb68f7dc2e3b9b9b558b276d63ffbcde9b4dc057d033ab10e293f4c428a9a791');assert.match(game.url,/ant-garden-0\.1\.36\/Ant-Garden-Windows-x64\.zip$/);assert.match(game.requirements,/8\.0\.27/);}
 assert.equal(read('web/game-catalog.json').games.find(game=>game.id==='ant-garden').isNew,true);
});
test('saved 14 action defaults and both published gift guides remain exact',()=>{
 const defaults=fs.readFileSync(path.join(root,'maintenance/ant-garden-0.1.36/source/assets/settings/default-actions-v1.json'));
 assert.equal(crypto.createHash('sha256').update(defaults).digest('hex'),'dda7449c1626b7e95747f7dd6252e90be1e470863b7580f67fc14bf8948a4075');assert.equal(JSON.parse(defaults).rules.length,14);
 assert.equal(read('maintenance/ant-garden-0.1.36/source/assets/settings/gifts.json').length,905);
 for(const file of ['web/gift-guides/ant-garden.png','maintenance/launcher-8.0.27/source/renderer/assets/gift-guides/ant-garden.png'])assert.equal(crypto.createHash('sha256').update(fs.readFileSync(path.join(root,file))).digest('hex'),'d86abfd085a955e02e22dc2acdf6c41b50dc053c9728692cc339a5797700859a');
});
