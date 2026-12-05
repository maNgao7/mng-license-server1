'use strict';
document.addEventListener('DOMContentLoaded', () => {
  const catalog = JSON.parse(document.getElementById('publicGameCatalog').textContent);
  const games = catalog.games;
  const esc = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const icon = name => `<svg class="portal-icon" width="24" height="24" aria-hidden="true"><use href="/portal-icons-v1.svg#${name}"></use></svg>`;
  const search = document.getElementById('gameSearch');
  let category = '';
  const normalize = value => value.toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ı/g,'i');
  for (const game of games) {
    const copy = document.querySelector(`[data-game="${game.id}"] .catalog-copy`);
    if (!copy) continue;
    const details = document.createElement('ul'); details.className='catalog-features';
    for (const feature of (game.features || []).slice(0,2)) {
      const item=document.createElement('li'); item.textContent=feature; details.append(item);
    }
    copy.querySelector('.catalog-command')?.before(details);
  }
  function filterGames() {
    let count = 0;
    for (const game of games) {
      const visible = (!category || game.category === category) && normalize([game.title,game.category,game.description].join(' ')).includes(normalize(search.value.trim()));
      document.querySelector(`[data-game="${game.id}"]`).hidden = !visible;
      if (visible) count++;
    }
    document.getElementById('catalogCount').textContent = `${count} oyun`;
    document.querySelector('.catalog-search-count').textContent = count;
    document.getElementById('catalogEmpty').hidden = Boolean(count);
    document.querySelectorAll('[data-filter]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.filter === category)));
  }
  search.addEventListener('input', filterGames);
  document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => { category = button.dataset.filter; filterGames(); }));
  document.getElementById('clearGameFilters').addEventListener('click', () => { category = ''; search.value = ''; filterGames(); search.focus(); });

  const dialog = document.createElement('dialog');
  dialog.className = 'portal-dialog';
  dialog.id = 'portalDetail';
  dialog.setAttribute('aria-labelledby','portalDialogTitle');
  document.body.append(dialog);
  let opener;
  function openDialog(content, source) {
    opener = source;
    dialog.innerHTML = `<button type="button" class="portal-dialog-close" aria-label="Kapat" autofocus>${icon('x')}</button>${content}`;
    dialog.showModal();
    document.documentElement.classList.add('portal-modal-open');
    dialog.querySelector('.portal-dialog-close').addEventListener('click', () => dialog.close());
  }
  dialog.addEventListener('close', () => { if (dialog.open) return; document.documentElement.classList.remove('portal-modal-open'); opener?.focus(); });
  dialog.addEventListener('click', event => { if (event.target === dialog) { const rect = dialog.getBoundingClientRect(); if(event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close(); } });
  function openGame(id, source) {
    const game = games.find(game => game.id === id);
    if (!game) return;
    openDialog(`<div class="game-dialog-layout"><img class="game-dialog-art" src="/game-covers/${game.cover}-1000.webp" alt="${esc(game.title)} kapağı" width="1000" height="667"><div class="game-dialog-content"><span class="catalog-eyebrow">${esc(game.category)}</span><h2 id="portalDialogTitle">${esc(game.title)}</h2><p>${esc(game.description)}</p><ul>${game.features.map(feature => `<li>${icon('check')}${esc(feature)}</li>`).join('')}</ul><p class="game-dialog-requirement">${esc(game.requirements)}</p><a class="portal-command primary" href="/download/setup">${icon('download')} Launcher'ı indir</a></div></div>`, source);
    if (game.id !== 'lazer-kopru') gameSetup(game);
    const content = dialog.querySelector('.game-dialog-content');
    const details = document.createElement('a');
    details.className = 'portal-command';
    details.href = '/oyunlar/' + game.id;
    details.textContent = 'Oyun sayfasını aç';
    content.append(details);
    if (game.steamUrl) {
      const demo = document.createElement('a'); demo.className='portal-command'; demo.href=game.steamUrl;
      demo.target='_blank'; demo.rel='noopener noreferrer'; demo.textContent="Steam'den ücretsiz demoyu indir";
      content.append(demo);
    }
    if (game.wishesGuide) {
      const guide = document.createElement('a');
      guide.className = 'portal-command';
      guide.href = game.wishesGuide;
      guide.textContent = 'İzleyici dilekleri';
      content.append(guide);
    } else if (game.giftGuide) {
      const guide = document.createElement('a'); guide.className='portal-command'; guide.href=game.giftGuide;
      guide.download=game.id === 'yaratik-arena' ? 'Yaratik-Arena-Hediye-Gorseli.png' : game.giftGuide.split('/').pop();
      guide.textContent='Hediye görselini indir';
      content.append(guide);
    }
  }
  function gameSetup(game) {
    const content = dialog.querySelector('.game-dialog-content');
    if (!content || content.querySelector('.game-setup-notes')) return;
    const notes = document.createElement('ol'); notes.className = 'game-setup-notes';
    const controls = game.id === 'yaratik-arena'
      ? 'B ile ayarları aç; P ile otomatik oynanışı aç veya kapat. E ile vakumla topla. Ctrl ile eğil, havadayken ikinci Space ile baktığın yöne atıl.'
      : game.id === 'minecraft-snake-arena'
      ? 'Tab ile 300 kütleyle yayıncı yılan olarak katıl, WASD ile oyna. O ile savaşın 10 saniyelik geri sayımını başlat; B ile ayarları aç.'
      : game.id === 'carrot-planet' || game.id === 'yukari-bak'
      ? 'Oyna ile aç; B ile yayın ve kayıtlı eylem ayarlarını kontrol edip başla.'
      : 'Oyna ile aç; oyun içindeki hediye eşleşmelerini kontrol edip başla.';
    for (const text of ['Launcher üzerinden oyunu seçip yüklemeyi tamamla.', game.wishesGuide ? 'İzleyici dilekleri örneğini aç ve kendi hediye eşleşmelerini seç.' : 'Hazır hediye görseli varsa oyun sayfasından indir; yoksa Hediye Tasarımı bölümünde hazırla.', 'Canlı yayını açıp launcher içinden TikTok yayın hesabını bağla.', controls]) {
      const step = document.createElement('li'); step.textContent = text; notes.append(step);
    }
    content.append(notes);
  }
  const plainClick = event => event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
  document.querySelectorAll('[data-game-open]').forEach(link => link.addEventListener('click', event => {
    if (!plainClick(event) || typeof dialog.showModal !== 'function') return;
    event.preventDefault();
    openGame(link.dataset.gameOpen, link);
  }));
  const newsButton = document.createElement('button');
  newsButton.type = 'button';
  newsButton.className = 'portal-news-button';
  newsButton.setAttribute('aria-label','Yenilikler');
  newsButton.title = 'Yenilikler';
  newsButton.innerHTML = icon('bell');
  document.querySelector('.nav-actions').prepend(newsButton);
  try { newsButton.classList.toggle('is-read',localStorage.getItem('tikmng-website-news') === catalog.revision); } catch {}
  function openNews(source) {
    openDialog(`<div class="portal-news-content"><span class="catalog-eyebrow">TIKMNG'DE YENİLİKLER</span><h2 id="portalDialogTitle">${games.length} oyun, yepyeni bir keşif alanı.</h2><p>Havuç Gezegeni, Yukarı Bak, Lazer Köprü ve Profil Yarışması kütüphanede. Oyunların özelliklerini ve kurulum gereksinimlerini incele; sıradaki yayının için seç.</p><div class="portal-news-list">${games.map(game => `<a href="/oyunlar/${game.id}" data-news-game="${game.id}"><img src="/game-covers/${game.cover}-${game.id === 'hapisten-kac' ? 480 : 500}.webp" alt="" width="72" height="48" loading="lazy"><span>${esc(game.title)}<small>${esc(game.category)}${game.isNew ? ' · Yeni' : ''}</small></span></a>`).join('')}</div><a class="portal-command primary" href="/hediye-tasarimi">${icon('gift')} Hediye tasarımını aç</a></div>`,source);
    try { localStorage.setItem('tikmng-website-news',catalog.revision); newsButton.classList.add('is-read'); } catch {}
    dialog.querySelectorAll('[data-news-game]').forEach(link => link.addEventListener('click', event => {
      if (!plainClick(event)) return;
      event.preventDefault(); const id = link.dataset.newsGame; dialog.close(); openGame(id,source);
    }));
  }
  newsButton.addEventListener('click', () => openNews(newsButton));
  document.querySelectorAll('[data-news-open]').forEach(button => button.addEventListener('click', () => openNews(button)));
  // Keep catalogue and responsive canvas measurements in sync.
  window.dispatchEvent(new Event('resize'));
});
