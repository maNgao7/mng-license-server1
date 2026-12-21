const HD_SIZE = 512;

function portraitUrl(value) {
  return typeof value === 'string' && /^(?:https?:\/\/|\.?\/[^/])/i.test(value) ? value : '';
}

/** Read-only OBS view. Opaque profile keys are never inserted into the DOM. */
export function mountJoinQueueWidget(root = document, {
  stateUrl = './api/state?view=queue', streamUrl = './api/events?view=queue', connect = true, embedded = false,
} = {}) {
  const doc = root.ownerDocument || root;
  const stage = doc.createElement('main');
  stage.id = 'join-queue-stage';
  stage.classList.toggle('join-queue-embedded', embedded);
  stage.hidden = true;
  stage.setAttribute('aria-label', 'Katılım sırası');
  const header = doc.createElement('header');
  const title = doc.createElement('h1');
  title.textContent = 'KATIL yaz, sıraya gir';
  const count = doc.createElement('p');
  count.className = 'join-queue-count';
  header.append(title, count);
  const list = doc.createElement('ol');
  list.className = 'join-queue-list';
  list.setAttribute('aria-label', 'Sıradaki profiller');
  const pageStatus = doc.createElement('p');
  pageStatus.className = 'join-queue-page';
  pageStatus.setAttribute('role','status');
  stage.append(header, list, pageStatus);
  (root.body || root).replaceChildren(stage);

  let rows = new Map();
  let closed = false;
  let received = false;
  const abort = new AbortController();
  let stream;
  const loads = [];
  const retryTimers = new Set();
  let activeLoads = 0;
  let latestState, pageIndex = 0, pageSize = 16;
  let pageTimer;
  const observer = new ResizeObserver(() => {
    const columns = embedded
      ? Math.max(2, Math.min(6, Math.floor(stage.clientWidth / 130)))
      : Math.max(3, Math.min(10, Math.floor((stage.clientWidth - 24) / 84)));
    const nextSize = columns * 2;
    stage.style.setProperty('--queue-columns', String(columns));
    if (nextSize !== pageSize) { pageSize = nextSize; pageIndex = 0; if (latestState) render(latestState); }
  });
  observer.observe(stage);

  function pumpLoads() {
    while (!closed && activeLoads < 6 && loads.length) {
      const start = loads.shift();
      start();
    }
  }

  function clearRequests(row) {
    row.version++;
    for (const cancel of [...row.requests]) cancel();
    row.requests.clear();
  }

  function createRow() {
    const item = doc.createElement('li');
    item.className = 'join-queue-entry';
    const rank = doc.createElement('span');
    rank.className = 'join-queue-rank';
    const face = doc.createElement('span');
    face.className = 'join-queue-face';
    face.setAttribute('aria-hidden', 'true');
    item.append(rank, face);
    return { item, rank, face, requests: new Set(), version: 0, size: 0, width: 0 };
  }

  function portrait(row, profile) {
    const source = portraitUrl(profile?.avatarUrl);
    const fallback = portraitUrl(profile?.avatarFallbackUrl);
    const primary = source || fallback;
    const width = source && Number.isFinite(profile?.avatarWidth) ? profile.avatarWidth : 0;
    const identity = profile?.avatarIdentity || row.identity || '';
    if (row.identity && identity !== row.identity) { row.size = 0; row.width = 0; }
    row.identity = identity;
    // Keep a displayed original, or an original still loading, through late thumbnails.
    if (primary && width < HD_SIZE && (row.size >= HD_SIZE || row.width >= HD_SIZE)) return;
    if (row.source === primary && row.fallback === fallback) return;
    clearRequests(row);
    row.source = primary;
    row.fallback = fallback;
    row.width = width;
    if (!primary) return;
    const version = row.version;

    function load(url, isFallback, attempt = 0) {
      loads.push(() => {
      if (closed || version !== row.version) return;
      activeLoads++;
      const image = doc.createElement('img');
      image.alt = '';
      image.decoding = 'async';
      let settled = false;
      const finish = () => {
        if (settled) return false;
        settled = true;
        clearTimeout(timer);
        image.onload = image.onerror = null;
        row.requests.delete(cancel);
        activeLoads--;
        pumpLoads();
        return true;
      };
      const cancel = () => { if (finish()) image.removeAttribute('src'); };
      const failed = () => {
        if (!finish() || closed || version !== row.version) return;
        if (!isFallback) row.width = row.size;
        if (attempt < 2) {
          const retry = setTimeout(() => {
            retryTimers.delete(retry);
            if (!closed && version === row.version) { load(url, isFallback, attempt + 1); pumpLoads(); }
          }, 500 * (attempt + 1));
          retryTimers.add(retry);
        } else if (!isFallback) row.source = undefined;
      };
      const timer = setTimeout(() => { image.removeAttribute('src'); failed(); }, 8000);
      image.onload = () => {
        if (!finish()) return;
        if (closed || version !== row.version) return;
        const size = Math.min(image.naturalWidth || 0, image.naturalHeight || 0);
        if (!size || (row.size >= HD_SIZE && size < HD_SIZE)) return;
        if (isFallback && row.image && size <= row.size) return;
        row.size = size;
        row.image = image;
        row.face.replaceChildren(image);
      };
      image.onerror = failed;
      row.requests.add(cancel);
      image.src = url;
      });
    }

    if (fallback && fallback !== primary) load(fallback, true);
    load(primary, false);
    pumpLoads();
  }

  function render(snapshot) {
    if (closed) return false;
    const state = snapshot?.joinQueue ?? snapshot;
    if (typeof state?.enabled !== 'boolean' || !Array.isArray(state.entries)) return false;
    stage.hidden = !state.enabled;
    latestState = state;
    const entries = state.entries.slice(0,256);
    const pages = Math.max(1,Math.ceil(entries.length/pageSize));
    pageIndex = Math.min(pageIndex,pages-1);
    const offset = pageIndex*pageSize;
    count.textContent = entries.length ? `${entries.length} KİŞİ SIRADA` : 'İLK KATILIMCI BEKLENİYOR';
    pageStatus.textContent = entries.length ? `${offset+1}–${Math.min(offset+pageSize,entries.length)} / ${entries.length} · ${pageIndex+1}/${pages}` : '';
    if (state.enabled && pages > 1 && !pageTimer) pageTimer = setInterval(() => {
      if (!latestState?.enabled) return;
      pageIndex = (pageIndex+1)%Math.max(1,Math.ceil(latestState.entries.length/pageSize));
      render(latestState);
    },6000);
    if ((!state.enabled || pages === 1) && pageTimer) { clearInterval(pageTimer); pageTimer = undefined; }
    const next = new Map();
    const items = [];
    for (const entry of entries.slice(offset,offset+pageSize)) {
      const key = entry?.profile?.username;
      if (typeof key !== 'string' || !key || next.has(key)) continue;
      const row = rows.get(key) || createRow();
      const rank = String(offset + items.length + 1);
      row.rank.textContent = rank;
      row.item.setAttribute('aria-label', 'Sıra ' + rank);
      portrait(row, entry.profile);
      next.set(key, row);
      items.push(row.item);
    }
    for (const [key, row] of rows) if (!next.has(key)) clearRequests(row);
    rows = next;
    list.replaceChildren(...items);
    return true;
  }

  if (connect) {
    stream = new EventSource(streamUrl);
    stream.onmessage = event => {
      try { if (render(JSON.parse(event.data))) received = true; } catch {}
    };
    fetch(stateUrl, { cache: 'no-store', signal: abort.signal })
      .then(response => response.ok ? response.json() : null)
      .then(state => { if (!received) render(state); }).catch(() => {});
  }

  return { render, destroy() {
    if (closed) return;
    closed = true;
    observer.disconnect();
    clearInterval(pageTimer);
    abort.abort();
    for (const timer of retryTimers) clearTimeout(timer);
    retryTimers.clear();
    loads.length = 0;
    if (stream) { stream.onmessage = null; stream.close(); }
    for (const row of rows.values()) clearRequests(row);
    rows.clear();
    stage.remove();
  } };
}
