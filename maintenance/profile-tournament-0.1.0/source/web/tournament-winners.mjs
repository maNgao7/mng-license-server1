import { followTournamentState } from './tournament-state-feed.mjs';
import {ensureAskAtmosphere} from './tournament-ask-art.mjs';
const winCount = new Intl.NumberFormat('tr-TR');
const PAGE_SIZE = 5;
export const tournamentStandingsViews = ['tournament-winners', 'tournament-leaders', 'tournament-alltime'];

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
  const row = { item, rank: rank.lastElementChild, fallback, image, total, status, retry: undefined };
  function retryPrimary() {
    if (row.retry || !row.avatarUrl) return;
    const source = row.avatarUrl;
    row.retry = setTimeout(() => {
      if (!image.isConnected || row.avatarUrl !== source) return;
      const probe = new Image();
      probe.src = source;
      void probe.decode().then(() => {
        if (image.isConnected && row.avatarUrl === source) image.src = source;
      }).catch(() => {});
    }, 1500);
  }
  image.onload = () => {
    image.hidden = false;
    if (image.getAttribute('src') !== row.avatarUrl) retryPrimary();
  };
  image.onerror = () => {
    image.hidden = true;
    if (row.avatarFallbackUrl && image.getAttribute('src') !== row.avatarFallbackUrl) {
      image.src = row.avatarFallbackUrl;
      return;
    }
    retryPrimary();
  };
  return row;
}

export function mountTournamentWinners({ streamUrl, stateUrl, view, scopeImage = value => value, connect = true }) {
  const leaders = view !== 'tournament-winners';
  const alltime = view === 'tournament-alltime';
  const title = alltime ? 'Kalıcı Şampiyonlar' : leaders ? 'Şampiyonlar' : 'Kazananlar';
  const emptyMessage = alltime ? 'Henüz kalıcı şampiyonluk yok.'
    : leaders ? 'Turnuva şampiyonları burada görünür.' : 'Maç kazananları burada görünür.';
  document.body.classList.add('tournament-winners-view');
  const panel = document.createElement('main');
  panel.className = 'winners-panel';
  document.title = 'Gönderi VS · ' + title;
  if (leaders) panel.classList.add('leaders-panel');
  if (alltime) panel.classList.add('alltime-panel');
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
  if (frame?.matches('[data-standings-preview]')) {
    document.body.classList.add('standings-preview');
    previewSize = new ResizeObserver(([entry]) => {
      const borderBox = Array.isArray(entry.borderBoxSize) ? entry.borderBoxSize[0] : entry.borderBoxSize;
      frame.style.height = Math.ceil(borderBox?.blockSize ?? panel.getBoundingClientRect().height) + 'px';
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
  let pageMotion;
  let closed = false;

  function renderPage({ animate = false } = {}) {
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
        clearTimeout(row.retry);
        row.retry = undefined;
        row.avatarUrl = avatarUrl;
        row.avatarFallbackUrl = avatarFallbackUrl;
        row.image.hidden = true;
        if (avatarUrl || avatarFallbackUrl) row.image.src = avatarUrl || avatarFallbackUrl;
        else row.image.removeAttribute('src');
      }
      nextRows.set(key, row);
      return row.item;
    });
    for (const [key, row] of rowsByKey) if (!nextRows.has(key)) clearTimeout(row.retry);
    list.replaceChildren(...items);
    rowsByKey = nextRows;
    pageMotion?.cancel();
    pageMotion = undefined;
    const reducedMotion = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (animate && !reducedMotion && typeof list.animate === 'function') {
      pageMotion = list.animate(
        [{ transform: 'translateY(13px)' }, { transform: 'translateY(0)' }],
        { duration: 850, easing: 'cubic-bezier(.2,.68,.24,1)' },
      );
    }
  }

  function render(state) {
    if (closed || !Array.isArray(state?.winners)) return false;
    panel.classList.toggle('holiday-mode', state.holidayMode === true);
    panel.classList.toggle('love-mode', state.loveMode === true && state.holidayMode !== true);
    panel.classList.toggle('ask-mode',state.askMode===true);
    ensureAskAtmosphere(panel,state.askMode===true);
    const enabled = !leaders || state.enabled === true;
    const champion = !leaders && (state.phase === 'ko' || state.phase === 'champion') && state.champion;
    const advancing = Array.isArray(state.advancing) ? state.advancing : null;
    let source = state.winners;
    let status = '';
    if (leaders) {
      source = enabled ? source.slice(0, 10) : [];
    } else if (champion || advancing?.length) {
      status = champion ? 'ŞAMPİYON' : 'ÜST TUR';
      const totals = new Map(source.map(entry => [entry.profile.username, entry]));
      source = (champion ? [champion] : advancing).filter(profile => totals.has(profile.username)).map(profile => {
        const entry = totals.get(profile.username);
        return { profile: entry?.profile.avatarUrl || entry?.profile.avatarFallbackUrl ? entry.profile : profile, wins: entry?.wins };
      });
    }
    const rows = source.map(({ profile, wins }, index) => ({
      key: profile?.username || index + 1,
      avatarUrl: scopeImage(profile?.avatarUrl || ''),
      avatarFallbackUrl: scopeImage(profile?.avatarFallbackUrl || ''),
      wins, status,
    }));
    const next = JSON.stringify([enabled, rows]);
    if (next === signature) return true;
    signature = next;
    const showChampion = Boolean(champion);
    visibleRows = rows;
    pageIndex = 0;
    renderPage();
    clearInterval(rotate);
    if (rows.length > PAGE_SIZE) {
      rotate = setInterval(() => {
        pageIndex = (pageIndex + 1) % Math.ceil(visibleRows.length / PAGE_SIZE);
        renderPage({ animate: true });
      }, 8000);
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

  const stopFeed = connect ? followTournamentState({ streamUrl, stateUrl, render,
    window, valid: state => Array.isArray(state?.winners) }) : null;
  return { render, destroy() {
    closed = true;
    stopFeed?.();
    ensureAskAtmosphere(panel,false);
    clearInterval(rotate);
    for (const row of rowsByKey.values()) clearTimeout(row.retry);
    pageMotion?.cancel();
    previewSize?.disconnect();
  } };
}
