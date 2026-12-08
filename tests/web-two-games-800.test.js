import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';
const read = p => fs.readFileSync(new URL('../' + p, import.meta.url));
const json = p => JSON.parse(read(p));
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const ids = ['yukari-bak', 'lazer-kopru'];
test('8.0.0 public catalog adds exactly two games and preserves every previous public descriptor and order', () => {
 const catalog = json('web-game-catalog-pre-profile-split-20261206.json');
 const old = catalog.games.filter(g => !ids.includes(g.id));
 assert.deepEqual(old.map(g => g.id), ["ring","fetih","hapisten-kac","rezervuar-01","turkish-forza-05","profile-duel","yaratik-arena","minecraft-snake-arena","caahr","zombie-war","battle-royale","snow-war","vs","puanlama","orbit","gelene-gecene","pony-life","duck-hunt","frog-river"]);
 assert.equal(hash(JSON.stringify(old)), '93513d82e31e9431450d6f0fbe7dcaf3c9a5b3b351c34c9a2b04f121ee1a9bf5');
 assert.deepEqual(catalog.games.filter(g => ids.includes(g.id)).map(g => g.id), ids);
 const defaults = json('content-bootstrap-pre-launcher-8.0.13.json');
 for (const id of ids) { const g = catalog.games.find(g => g.id === id); const source = defaults.games.find(g => g.id === id); for (const key of ['title','description','requirements']) assert.equal(g[key], source[key], id + ':' + key); assert.equal(g.isNew, true); assert.equal(g.cover, id); for (const width of [480,720,1000,1440,500]) { const image = read('web/game-covers/' + id + '-' + width + '.webp'); assert.equal(image.subarray(0,4).toString(), 'RIFF'); assert.equal(image.subarray(8,12).toString(), 'WEBP'); } }
 const balloon = catalog.games.find(g => g.id === ids[0]);
 assert.match([balloon.tagline,...balloon.features].join(' '), /[Mm]ilyon balon/);
 assert.match(balloon.description, /On silahla/);
 assert.match(balloon.description, /WIN/);
 const laser = catalog.games.find(g => g.id === ids[1]);
 assert.match(laser.description, /elle yönet/);
 assert.match(laser.requirements, /Yayın hesabı bağlamak gerekmez/);
 assert.doesNotMatch(JSON.stringify(laser), /TikTok LIVE|hediye|beğeni/i);
 const html = read('web/index.html').toString();
 const latest=json('web/game-catalog.json');
 for (const category of new Set(latest.games.map(g => g.category))) { const escaped = category.replaceAll('&','&amp;'); const count = latest.games.filter(g => g.category === category).length; assert.ok(html.includes('data-filter="' + escaped + '" aria-pressed="false">' + escaped + ' <span>' + count + '</span>'), category); }
 assert.ok(html.includes('Tümü <span>'+latest.games.length+'</span>'));
 assert.ok(html.includes('aria-hidden="true">'+latest.games.length+'</span>'));
 assert.ok(html.includes('aria-live="polite">'+latest.games.length+' oyun</span>'));
});
test('Yukarı Bak gift guide is a byte-exact copy of the supplied PNG', () => {
 const game = json('web/game-catalog.json').games.find(g => g.id === ids[0]);
 assert.equal(game.giftGuide, '/gift-guides/yukari-bak.png');
 const source = read('maintenance/launcher-8.0.0/renderer/assets/gift-guides/yukari-bak.png');
 assert.equal(source.subarray(0,8).toString('hex'), '89504e470d0a1a0a');
 assert.equal(hash(read('web' + game.giftGuide)), hash(source));
});
