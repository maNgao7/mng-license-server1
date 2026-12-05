'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const web = path.resolve(__dirname, '../web');
const launcher = path.resolve(process.argv[2] || '../launcher');
const catalog = JSON.parse(fs.readFileSync(path.join(web, 'game-catalog.json'), 'utf8'));
const published = JSON.parse(fs.readFileSync(path.resolve(web, '../content-defaults.json'), 'utf8')).games;
const current = JSON.parse(fs.readFileSync(path.join(launcher, 'renderer/assets/game-covers/artwork-current.json'), 'utf8'));
const sharp = require(process.env.SHARP_MODULE || 'C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp');
const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const coverWidth = game => game.id === 'hapisten-kac' ? 480 : 500;
const icon = name => `<svg class="portal-icon" width="24" height="24" aria-hidden="true"><use href="/portal-icons-v1.svg#${name}"></use></svg>`;

async function main() {
  const ids = catalog.games.map(game => game.id);
  if (!ids.length || new Set(ids).size !== ids.length) throw new Error('Expected unique games.');
  if (ids.length !== published.length || published.some(game => !ids.includes(game.id))) throw new Error('Public catalogue must match published content-defaults games.');
  const coverRoot = path.join(web, 'game-covers');
  fs.mkdirSync(coverRoot, {recursive:true});
  const manifestPath = path.join(coverRoot, 'manifest.json');
  const manifest = fs.existsSync(manifestPath) ? JSON.parse(fs.readFileSync(manifestPath, 'utf8')) : [];
  let converted = 0;
  for (const game of catalog.games) {
    const approved = current.covers.find(cover => cover.id === game.id);
    if (approved && path.parse(approved.currentFile).name !== game.cover) throw new Error(`Outdated cover: ${game.id}`);
    for (const width of [coverWidth(game), 1000]) {
      const target = path.join(coverRoot, `${game.cover}-${width}.webp`);
      // Reuse existing published artwork; convert only missing sizes.
      if (fs.existsSync(target)) continue;
      const name = approved?.currentFile || ['png','webp'].map(ext => `${game.cover}.${ext}`).find(file => fs.existsSync(path.join(launcher, 'renderer/assets/game-covers', file)));
      if (!name) throw new Error(`Missing local cover: ${game.id}`);
      const source = fs.readFileSync(path.join(launcher, 'renderer/assets/game-covers', name));
      await sharp(source).resize({width, withoutEnlargement:true}).webp({quality:84}).toFile(target);
      manifest.push({id:game.id, file:path.basename(target), bytes:fs.statSync(target).size, sourceSha256:crypto.createHash('sha256').update(source).digest('hex')});
      converted++;
    }
  }
  if (converted) fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  const categories = [...new Set(catalog.games.map(game => game.category))];
  const cards = catalog.games.map(game => `
    <article class="catalog-card" data-game="${game.id}" data-category="${esc(game.category)}">
      <a class="catalog-open" href="/oyunlar/${game.id}" data-game-open="${game.id}" aria-label="${esc(game.title)} oyununu incele" aria-haspopup="dialog">
        <div class="catalog-art"><img src="/game-covers/${game.cover}-${coverWidth(game)}.webp" srcset="/game-covers/${game.cover}-${coverWidth(game)}.webp ${coverWidth(game)}w, /game-covers/${game.cover}-1000.webp 1000w" sizes="(max-width:600px) calc(100vw - 40px), (max-width:1000px) 50vw, 33vw" width="1000" height="563" loading="lazy" alt="${esc(game.title)} oyun kapağı">${game.isNew ? '<span class="catalog-new">Yeni</span>' : ''}</div>
        <div class="catalog-copy"><span class="catalog-category">${esc(game.category)}</span><h3>${esc(game.title)}</h3><p>${esc(game.tagline)}</p><span class="catalog-command">Oyunu incele ${icon('arrow-up-right')}</span></div>
      </a>
    </article>`).join('');
  const section = `<section id="games" aria-labelledby="catalogTitle">
    <div class="container catalog-container">
      <div class="catalog-heading"><div><span class="catalog-eyebrow">OYUN KÜTÜPHANESİ · ${ids.length} OYUN</span><h2 id="catalogTitle">${esc(catalog.heading)}</h2><p>Yarış, rekabet, hayatta kalma. Yayınına uygun oyunu seç.</p></div><label class="catalog-search">${icon('search')}<input type="search" id="gameSearch" placeholder="Oyun veya kategori ara" aria-label="Oyun ara" autocomplete="off"><span class="catalog-search-count" aria-hidden="true">${ids.length}</span></label></div>
      <div class="catalog-toolbar"><div class="catalog-filters" role="group" aria-label="Oyun kategorileri"><button type="button" data-filter="" aria-pressed="true">Tümü <span>${ids.length}</span></button>${categories.map(category => `<button type="button" data-filter="${esc(category)}" aria-pressed="false">${esc(category)} <span>${catalog.games.filter(game => game.category === category).length}</span></button>`).join('')}</div><span id="catalogCount" role="status" aria-live="polite">${ids.length} oyun</span></div>
      <div class="catalog-grid">${cards}</div>
      <div id="catalogEmpty" class="catalog-empty" hidden><h3>Oyun bulunamadı.</h3><p>Başka bir ad dene veya tüm oyunlara dön.</p><button type="button" id="clearGameFilters">Filtreleri temizle</button></div>
      <p class="catalog-requirements">Windows 10 / 11 · Oyunlar ayrı indirilir. Bazı oyunlar Steam üzerinden temel oyun kurulumu gerektirir.</p>
    </div>
  </section>`;
  let html = fs.readFileSync(path.join(web, 'index.html'), 'utf8');
  const start = html.indexOf('<section id="games"');
  const end = html.indexOf('</section>', start) + '</section>'.length;
  if (start < 0 || end <= start) throw new Error('Public catalogue boundaries missing.');
  html = html.slice(0, start) + section + html.slice(end);
  html = html.replace(/<!-- TIKMNG-CATALOG-ANNOUNCEMENT -->[\s\S]*?<!-- \/TIKMNG-CATALOG-ANNOUNCEMENT -->/, '');
  const featured = ['carrot-planet', 'yukari-bak', 'lazer-kopru', 'profile-contest'].map(id => catalog.games.find(game => game.id === id)).filter(Boolean);
  const showcase = `<div class="hero-showcase" aria-label="Öne çıkan oyunlar"><div class="showcase-heading"><span>Kütüphanede yeni</span><a href="#games">Tüm ${ids.length} oyun ${icon('arrow-right')}</a></div><div class="showcase-grid">${featured.map((game, i) => `<a class="showcase-game${i === 0 ? ' showcase-main' : ''}" href="/oyunlar/${game.id}" data-game-open="${game.id}" aria-haspopup="dialog"><img src="/game-covers/${game.cover}-${i === 0 ? 1000 : 500}.webp" width="1000" height="563" alt="${esc(game.title)} oyun kapağı" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'}><span><strong>${esc(game.title)}</strong>${i === 0 ? `<small>${esc(game.tagline)}</small>` : ''}</span>${i === 0 ? icon('arrow-up-right') : ''}</a>`).join('')}</div></div>`;
  html = html.replace(/<!-- PORTAL-FEATURED-GAMES -->[\s\S]*?<!-- \/PORTAL-FEATURED-GAMES -->/, `<!-- PORTAL-FEATURED-GAMES -->\n${showcase}\n<!-- /PORTAL-FEATURED-GAMES -->`);
  html = html.replace(/<script id="publicGameCatalog"[^>]*>[\s\S]*?<\/script>/, `<script id="publicGameCatalog" type="application/json">${JSON.stringify(catalog).replace(/</g, '\\u003c')}</script>`);
  fs.writeFileSync(path.join(web, 'index.html'), html.replace(/\r?\n/g, '\r\n'));
  console.log(JSON.stringify({games:ids.length, convertedCoverFiles:converted}));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
