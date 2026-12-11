import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {upgradedBootstrapState} from '../content-bootstrap.js';
import {promoLicense,findLauncherLicense} from '../promo-license.js';
const read=name=>JSON.parse(fs.readFileSync(new URL('../'+name,import.meta.url),'utf8'));
const catalog=read('content-defaults.json'),before=read('content-bootstrap-pre-post-vs-0.1.0.json');

test('Post VS is the only added game and has a verified Steam-free release package',()=>{
 assert.deepEqual(catalog.games.filter(game=>game.id!=='post-vs'),before.games);
 const games=catalog.games.filter(game=>game.id==='post-vs');assert.equal(games.length,1);
 const game=games[0];assert.equal(game.title,'Gönderi VS');assert.equal(game.version,'0.1.0');
 assert.match(game.url,/\/post-vs-0\.1\.0\/post-vs\.zip$/);assert.match(game.sha256,/^[a-f0-9]{64}$/);
 assert.ok(game.bytes>900000);assert.match(game.requirements,/Steam veya başka bir oyun kurulumu gerekmez/);
 assert.equal(catalog.launcher.version,'8.0.23');assert.ok(!catalog.games.some(game=>/turnuva|tournament/i.test(game.id)));
 const original={draft:before,published:before};
 assert.deepEqual(upgradedBootstrapState(original,before,catalog,{allowReleasedBaseline:true}),{draft:catalog,published:catalog});
 const edited=structuredClone(original);edited.draft.games[0].title+=' özel';
 assert.equal(upgradedBootstrapState(edited,before,catalog,{allowReleasedBaseline:true}),null);
});
test('Post VS has public cover assets and the site no longer offers a surprise trial box',()=>{
 const site=read('web/game-catalog.json');assert.equal(site.games.filter(game=>game.id==='post-vs').length,1);
 for(const width of [500,1000])assert.ok(fs.statSync(new URL('../web/game-covers/post-vs-'+width+'.webp',import.meta.url)).size>1000);
 const html=fs.readFileSync(new URL('../web/index.html',import.meta.url),'utf8');
 assert.doesNotMatch(html,/data-trial-open|id="trial-dialog"|Sürpriz Kutu|src="\/promo-license\.js/);
 assert.equal(promoLicense.enabled,false);
 const trial={kod:'MNGTR-'+ 'A'.repeat(20),promo_code:promoLicense.code,cihaz_kimlik:'a'.repeat(32)};
 const paid={kod:'PAID',cihaz_kimlik:'b'.repeat(32)};
 assert.equal(findLauncherLicense([trial,paid],promoLicense.code,trial.cihaz_kimlik),trial);
 assert.equal(findLauncherLicense([trial,paid],paid.kod,paid.cihaz_kimlik),paid);
 assert.equal(findLauncherLicense([trial,paid],promoLicense.code,'c'.repeat(32)),undefined);
});
