const key = new URL(location.href).searchParams.get('key') || '';
const toggle = document.getElementById('queue-enabled');
const status = document.getElementById('queue-status');
const list = document.getElementById('join-queue-admin-list');
const preview = document.querySelector('[data-join-queue-preview]');
const search = document.getElementById('queue-search');
const rowViews = new Map();
const portraits = new Map();
let current, signature = '', pending = false;
const sendPreview = () => { if (current) preview?.contentWindow?.postMessage({type:'post-vs-queue',state:current}, location.origin); };
preview?.addEventListener('load', sendPreview);

function filterRows() {
  const query = (search?.value || '').trim().replace(/^@/,'').toLocaleLowerCase('tr-TR');
  let found = 0;
  for (const [username,row] of rowViews) {
    row.hidden = !!query && !username.includes(query);
    if (!row.hidden) found++;
  }
  if (current) status.textContent = current.enabled
    ? `${current.entries.length} kişi sırada${query ? ` · ${found} sonuç` : ' · Başlat, sıradan iki kişiyi rastgele eşleştirir.'}`
    : 'Katılım kapalı. Profilleri gönderi kartlarından elle seçebilirsin; bekleyen sıra korunur.';
}
search?.addEventListener('input',filterRows);

async function request(route, body) {
  const response = await fetch('./api/' + route + '?key=' + encodeURIComponent(key), body === undefined
    ? { cache: 'no-store' }
    : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const result = await response.json();
  if (!response.ok) throw Error(result.error || 'Sıra güncellenemedi.');
  return result;
}

function createPortrait(face) {
  const requests = new Set(), timers = new Set();
  let source, fallback, requestedWidth = 0, size = 0, version = 0, identity = '';
  function clear() {
    version++;
    for (const cancel of requests) cancel();
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
  }
  function portraitUrl(value) {
    if (typeof value !== 'string' || !value) return '';
    try {
      const url = new URL(value, location.href);
      return /^https?:$/.test(url.protocol) ? url.href : '';
    } catch { return ''; }
  }
  return {
    update(profile) {
      const nextIdentity = profile.avatarIdentity || identity;
      if (identity && nextIdentity !== identity) { size = 0; requestedWidth = 0; }
      identity = nextIdentity;
      const nextFallback = portraitUrl(profile.avatarFallbackUrl);
      let nextSource = portraitUrl(profile.avatarUrl) || nextFallback;
      let nextWidth = Number.isFinite(profile.avatarWidth) ? profile.avatarWidth : 0;
      // Late thumbnails must not cancel an original already displayed or loading.
      if (nextSource && nextWidth < 512 && (size >= 512 || requestedWidth >= 512)) {
        nextSource = source;
        nextWidth = requestedWidth;
      }
      if (source === nextSource && fallback === nextFallback && requestedWidth === nextWidth) return;
      clear();
      source = nextSource;
      fallback = nextFallback;
      requestedWidth = nextWidth;
      const generation = version;
      function load(url, isFallback, attempt = 0) {
        // Detached eager images load even when the admin section is collapsed.
        // Keep the displayed image until its replacement has actually decoded.
        const image = document.createElement('img');
        image.alt = ''; image.decoding = 'async'; image.loading = 'eager';
        let settled = false;
        const finish = () => {
          if (settled) return false;
          settled = true;
          clearTimeout(timeout);
          image.onload = image.onerror = null;
          requests.delete(cancel);
          return true;
        };
        const cancel = () => { if (finish()) image.removeAttribute('src'); };
        const failed = () => {
          if (!finish() || version !== generation) return;
          image.removeAttribute('src');
          if (!isFallback) requestedWidth = size;
          if (attempt >= 2) return;
          const timer = setTimeout(() => {
            timers.delete(timer);
            if (version === generation) load(url, isFallback, attempt + 1);
          }, 600 * (attempt + 1));
          timers.add(timer);
        };
        const timeout = setTimeout(failed, 8000);
        image.onload = () => {
          const width = Math.min(image.naturalWidth || 0, image.naturalHeight || 0);
          if (!width) { failed(); return; }
          if (!finish() || version !== generation) return;
          if ((size >= 512 && width < 512) || (isFallback && width <= size)) return;
          size = width;
          face.replaceChildren(image);
        };
        image.onerror = failed;
        requests.add(cancel);
        image.src = url;
      }
      // Start the usable thumbnail without waiting for the HD request to fail.
      if (fallback && fallback !== source) load(fallback, true);
      if (source) load(source, false);
    },
    dispose: clear,
  };
}

export function renderQueue(state) {
  if (!state || !toggle) return;
  current = state;
  if (!pending) toggle.checked = state.enabled;
  toggle.disabled = pending;
  const next = JSON.stringify([state.enabled, state.entries]);
  if (next === signature) return;
  signature = next;
  sendPreview();
  const names = new Set(state.entries.map(row=>row.profile.username));
  for (const [username,row] of rowViews) if (!names.has(username)) {
    portraits.get(username)?.dispose(); portraits.delete(username);
    row.remove(); rowViews.delete(username);
  }
  state.entries.forEach(({ profile }, index) => {
    let row = rowViews.get(profile.username);
    if (!row) {
    row = document.createElement('li');
    row.dataset.username = profile.username;
    const rank = document.createElement('b'); rank.textContent = index + 1;
    const face = document.createElement('span'); face.className = 'queue-admin-face';
    const image = document.createElement('img'); image.alt = ''; image.hidden = true;
    face.append(image);
    portraits.set(profile.username, createPortrait(face));
    const name = document.createElement('span'); name.textContent = '@' + profile.username;
    row.append(rank, face, name);
    for (const [label, side] of [['P1 seç', 'left'], ['P2 seç', 'right'], ['Çıkar', null]]) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'button button-quiet'; button.textContent = label;
      if (side) button.dataset.queueSide = side;
      button.addEventListener('click', async () => {
        button.disabled = true;
        try {
          await request(side ? 'live/player' : 'queue/remove', { username: profile.username, ...(side ? { side } : {}) });
          if (side) window.dispatchEvent(new Event('post-vs-manual-pair'));
          renderQueue(await request('queue'));
          status.textContent = side ? `Profil ${side === 'left' ? 'P1' : 'P2'} tarafına seçildi.` : 'Profil sıradan çıkarıldı.';
        } catch (error) { status.textContent = error.message; }
        finally { button.disabled = false; }
      });
      row.append(button);
    }
    rowViews.set(profile.username,row);
    list.append(row);
    }
    row.querySelector('b').textContent = index+1;
    portraits.get(profile.username).update(profile);
  });
  filterRows();
}

toggle?.addEventListener('change', async () => {
  if (pending) return;
  pending = true; toggle.disabled = true;
  try { const data = await request('queue/settings', { enabled: toggle.checked }); renderQueue(data.queue); }
  catch (error) { if (current) toggle.checked = current.enabled; status.textContent = error.message; }
  finally { pending = false; toggle.disabled = false; if (current) toggle.checked = current.enabled; }
});
window.addEventListener('pagehide',()=>{ for(const portrait of portraits.values()) portrait.dispose(); },{once:true});
