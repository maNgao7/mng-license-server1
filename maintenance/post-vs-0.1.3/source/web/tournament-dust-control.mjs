import { mountDust } from './tournament-dust.mjs';

const byId = id => document.getElementById(id);
const key = new URL(location.href).searchParams.get('key') || '';
const endpoint = './api/tournament/dust?key=' + encodeURIComponent(key);
const link = byId('dust-url');
const status = byId('dust-status');
const render = mountDust(byId('dust-preview'));
const controls = Object.fromEntries(['speed', 'intensity'].map(name => [name, byId('dust-' + name)]));
let saveTimer;
let saving = false;
let pending;

link.value = new URL('./tournament-dust.html', location.href).href;
byId('copy-dust-url').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(link.value);
    status.textContent = 'Bağlantı kopyalandı.';
  } catch {
    link.select();
    status.textContent = 'Bağlantıyı Ctrl+C ile kopyala.';
  }
});

function preview(value) {
  for (const name of Object.keys(controls)) byId('dust-' + name + '-value').value = String(value[name]);
  render(value);
}

async function save() {
  if (saving || !pending) return;
  saving = true;
  const value = pending;
  pending = undefined;
  try {
    const response = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw Error();
    if (!pending) status.textContent = 'Yayın katmanına uygulandı.';
  } catch {
    if (!pending) status.textContent = 'Ayar kaydedilemedi. Tekrar kaydetmek için bir kaydırıcıyı değiştir.';
  } finally {
    saving = false;
    if (pending) void save();
  }
}

for (const control of Object.values(controls)) {
  control.addEventListener('input', () => {
    pending = { speed: Number(controls.speed.value), intensity: Number(controls.intensity.value) };
    preview(pending);
    status.textContent = 'Kaydediliyor…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 180);
  });
}

async function init() {
  try {
    const response = await fetch(endpoint, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw Error();
    const value = await response.json();
    preview(value);
    for (const [name, input] of Object.entries(controls)) {
      input.value = String(value[name]);
      input.disabled = false;
    }
  } catch {
    status.textContent = 'Toz ayarları yüklenemedi. Turnuva panelini tekrar aç.';
  }
}
void init();
