const winCount = new Intl.NumberFormat('tr-TR');
const PAGE_SIZE = 5;

function createWinnerRow() {
  const item = document.createElement('li');
  item.className = 'winners-row';
  item.innerHTML = `
    <span class="winners-rank"><span class="winners-sr-only">Sıra </span><span></span></span>
    <span class="winners-face" aria-hidden="true"><span></span><img alt="" decoding="async" hidden></span>
    <span class="winners-result"><strong class="winners-total"></strong><small class="winners-status" hidden></small></span>
  `;
  const [rank, face, result] = item.children;
  const [total, status] = result.children;
  const [fallback, image] = face.children;
  const row = { item, rank: rank.lastElementChild, fallback, image, total, status };
  image.onload = () => { image.hidden = false; };
  image.onerror = () => {
    image.hidden = true;
    if (row.avatarFallbackUrl && image.getAttribute('src') !== row.avatarFallbackUrl)
      image.src = row.avatarFallbackUrl;
  };
  return row;
}

export function mountTournamentWinners({ streamUrl, stateUrl, leaders = false }) {
  const title = leaders ? 'Şampiyonlar' : 'Kazananlar';
  const emptyMessage = leaders ? 'Turnuva şampiyonları burada görünür.' : 'Maç kazananları burada görünür.';
  document.body.classList.add('tournament-winners-view');
  const panel = document.createElement('main');
  panel.className = 'winners-panel';
  document.title = 'Gönderi VS · ' + title;
  if (leaders) panel.classList.add('leaders-panel');
  panel.innerHTML = `
    <header>
      <div class="winners-title"><h1>${title}</h1></div>
      <b class="winners-limit" hidden></b>
    </header>
    <div class="winners-columns" aria-hidden="true" hidden>
      <span>Sıra</span><span>Profil</span><span>${leaders ? 'Şampiyonluk' : 'Galibiyet'}</span>
    </div>
    <ol role="list" hidden></ol>
    <p class="winners-empty" role="status">${emptyMessage}</p>
  `;
  document.body.append(panel);
  const frame = window.frameElement;
  let previewSize;
  if (frame?.matches('.tournament-winners-preview, .tournament-leaders-preview')) {
    document.body.classList.add('standings-preview');
    previewSize = new ResizeObserver(([entry]) => {
      frame.style.height = Math.ceil(entry.borderBoxSize[0].blockSize) + 'px';
    });
    previewSize.observe(panel, { box: 'border-box' });
  }
  const columns = panel.querySelector('.winners-columns');
  const list = panel.querySelector('ol');
  const waiting = panel.querySelector('.winners-empty');
  const counter = panel.querySelector('.winners-limit');
  let rowsByKey = new Map();
  let signature;
  let visibleRows = [];
  let pageIndex = 0;
  let rotate;
  let updateReceived = false;
  let closed = false;

  function renderPage() {
    const offset = PAGE_SIZE * pageIndex;
    const nextRows = new Map();
    const items = visibleRows.slice(offset, offset + PAGE_SIZE).map(({ key, avatarUrl, avatarFallbackUrl, wins, status }, index) => {
      const row = rowsByKey.get(key) || createWinnerRow();
      const rank = String(offset + index + 1);
      row.rank.textContent = rank;
      row.fallback.textContent = rank;
      row.total.textContent = Number.isFinite(wins) ? winCount.format(wins) + '×' : '—';
      row.status.textContent = status;
      row.status.hidden = !status;
      if (avatarUrl !== row.avatarUrl || avatarFallbackUrl !== row.avatarFallbackUrl) {
        row.avatarUrl = avatarUrl;
        row.avatarFallbackUrl = avatarFallbackUrl;
        row.image.hidden = true;
        if (avatarUrl || avatarFallbackUrl) row.image.src = avatarUrl || avatarFallbackUrl;
        else row.image.removeAttribute('src');
      }
      nextRows.set(key, row);
      return row.item;
    });
    list.replaceChildren(...items);
    rowsByKey = nextRows;
  }

  function render(state) {
    if (closed || !Array.isArray(state?.winners)) return false;
    const enabled = !leaders || state.enabled === true;
    const champion = !leaders && (state.phase === 'ko' || state.phase === 'champion') && state.champion;
    const advancing = Array.isArray(state.advancing) ? state.advancing : null;
    let source = state.winners;
    let status = '';
    if (leaders) {
      source = enabled ? source.slice(0, PAGE_SIZE) : [];
    } else if (champion || advancing?.length) {
      status = champion ? 'ŞAMPİYON' : 'ÜST TUR';
      const totals = new Map(source.map(entry => [entry.profile.username, entry]));
      source = (champion ? [champion] : advancing).map(profile => {
        const entry = totals.get(profile.username);
        return { profile: entry?.profile.avatarUrl || entry?.profile.avatarFallbackUrl ? entry.profile : profile, wins: entry?.wins };
      });
    }
    const rows = source.map(({ profile, wins }, index) => ({
      key: profile?.username || index + 1,
      avatarUrl: profile?.avatarUrl || '',
      avatarFallbackUrl: profile?.avatarFallbackUrl || '',
      wins, status,
    }));
    const next = JSON.stringify([enabled, state.phase, rows]);
    if (next === signature) return true;
    signature = next;
    const showChampion = Boolean(champion);
    visibleRows = rows;
    pageIndex = 0;
    renderPage();
    clearInterval(rotate);
    if (!leaders && rows.length > PAGE_SIZE) {
      rotate = setInterval(() => {
        pageIndex = (pageIndex + 1) % Math.ceil(visibleRows.length / PAGE_SIZE);
        renderPage();
      }, 4500);
    }
    const hasWinners = rows.length > 0;
    columns.hidden = list.hidden = !hasWinners;
    waiting.hidden = hasWinners;
    waiting.textContent = enabled ? emptyMessage : 'Şampiyonlar kapalı.';
    counter.hidden = !hasWinners || showChampion;
    counter.textContent = String(rows.length);
    panel.dataset.champion = String(showChampion);
    return true;
  }

  const events = new EventSource(streamUrl);
  events.onmessage = event => {
    try {
      if (render(JSON.parse(event.data))) updateReceived = true;
    } catch {}
  };
  fetch(stateUrl, { cache: 'no-store' }).then(response => response.ok ? response.json() : null)
    .then(state => { if (!updateReceived) render(state); }).catch(() => {});
  return { destroy() { closed = true; events.close(); clearInterval(rotate); previewSize?.disconnect(); } };
}
