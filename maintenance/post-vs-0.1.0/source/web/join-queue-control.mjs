const key = new URL(location.href).searchParams.get('key') || '';
const toggle = document.getElementById('queue-enabled');
const status = document.getElementById('queue-status');
const list = document.getElementById('join-queue-admin-list');
const preview = document.querySelector('[data-join-queue-preview]');
const search = document.getElementById('queue-search');
const rowViews = new Map();
const imageRetries = new Map();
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
    ? `${current.entries.length} kişi sırada${query ? ` · ${found} sonuç` : ' · Listeyi aşağı kaydırarak tümünü görebilirsin.'}`
    : 'Katılım kapalı; sıra widget’ı gizlendi. Bekleyen kişiler korunur.';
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
    clearTimeout(imageRetries.get(username)); imageRetries.delete(username);
    row.remove(); rowViews.delete(username);
  }
  state.entries.forEach(({ profile }, index) => {
    let row = rowViews.get(profile.username);
    if (!row) {
    row = document.createElement('li');
    row.dataset.username = profile.username;
    const rank = document.createElement('b'); rank.textContent = index + 1;
    const face = document.createElement('span'); face.className = 'queue-admin-face';
    const image = document.createElement('img'); image.alt = ''; image.loading = 'lazy'; image.hidden = true;
    face.append(image);
    const name = document.createElement('span'); name.textContent = '@' + profile.username;
    row.append(rank, face, name);
    for (const [label, side] of [['P1 seç', 'left'], ['P2 seç', 'right'], ['Çıkar', null]]) {
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'button button-quiet'; button.textContent = label;
      button.addEventListener('click', async () => {
        button.disabled = true;
        try {
          await request(side ? 'live/player' : 'queue/remove', { username: profile.username, ...(side ? { side } : {}) });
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
    const image = row.querySelector('img');
    const source = profile.avatarUrl || profile.avatarFallbackUrl || '';
    if (image.dataset.source !== source) {
      clearTimeout(imageRetries.get(profile.username)); imageRetries.delete(profile.username);
      let attempts = 0;
      image.dataset.source = source;
      image.onload = () => { image.hidden = false; };
      image.onerror = () => {
        if (profile.avatarFallbackUrl && image.getAttribute('src') !== profile.avatarFallbackUrl) image.src = profile.avatarFallbackUrl;
        else {
          image.hidden = true;
          if (++attempts <= 2) imageRetries.set(profile.username,setTimeout(() => {
            imageRetries.delete(profile.username);
            if (row.isConnected && image.dataset.source === source) image.src = source;
          },600*attempts));
        }
      };
      if (source) image.src = source;
    }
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
window.addEventListener('pagehide',()=>{ for(const timer of imageRetries.values()) clearTimeout(timer); imageRetries.clear(); },{once:true});
