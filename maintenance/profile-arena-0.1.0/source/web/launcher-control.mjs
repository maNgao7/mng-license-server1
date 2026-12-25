import { mountGiftPicker } from './gift-picker.mjs';
import { mountDurationControl } from './duration-control.mjs';
import { render as renderVoting } from './voting-control.mjs';
import { renderQueue } from './join-queue-control.mjs';
import { localArenaUrl } from './arena-preview.mjs';

// The admin and embedded previews are silent; no audio context is created.
const duration = mountDurationControl(document.getElementById('duration'), document.getElementById('duration-unit'));

const key = new URL(location.href).searchParams.get('key') || '';
const modeLink = document.getElementById('tournament-mode-link');
modeLink.hidden = true;
const endpoint = path => `${path}?key=${encodeURIComponent(key)}`;
const status = document.getElementById('connection-status');
const liveLabel = document.getElementById('live-state');
const result = document.getElementById('test-result');
const pause = document.getElementById('pause-round');
const next = document.getElementById('next-round');
const ownerInput = document.getElementById('owner-name');
const opponentInput = document.getElementById('opponent-name');
const widgetUrl = new URL('./widget', location.href); widgetUrl.search = '';
const widgetAddress = document.getElementById('widget-url');
const barWidgetAddress = document.getElementById('bar-widget-url');
const copyButton = document.getElementById('copy-url');
const copyBarButton = document.getElementById('copy-bar-url');
const giftBarToggle = document.getElementById('gifts-enabled');
const queueEntryForm = document.getElementById('queue-entry-form');
const queueMatchMode = document.getElementById('queue-match-mode');
queueMatchMode.value = 'manual';
const queueEntryUsername = document.getElementById('queue-entry-username');
const queueEntryAdd = document.getElementById('queue-entry-add');
const queueEntryStatus = document.getElementById('queue-entry-status');
let queueEntryPending = false;
let queueEntryMessage = '';
queueMatchMode.addEventListener('change', () => { if (snapshot) render(snapshot); });
window.addEventListener('post-vs-manual-pair', () => {
  queueMatchMode.value = 'manual';
  void refresh();
});
const giftBarStatus = document.getElementById('gift-bar-status');
let giftBarPending = false;
const votesWidgetAddress=document.getElementById('votes-widget-url');
const copyVotesButton=document.getElementById('copy-votes-url');
const winnersAddress = document.getElementById('winners-widget-url');
const copyWinnersButton = document.getElementById('copy-winners-url');
const winnersTheme = document.getElementById('winners-theme');
const winnersPreview = document.querySelector('iframe[data-preview-view="winners"]');
const winnersPreviewLink = document.getElementById('winners-preview-link');
try {
  const saved = localStorage.getItem('profile-arena-winners-theme-v1');
  if ([...winnersTheme.options].some(option => option.value === saved)) winnersTheme.value = saved;
} catch {}
const connectButton = document.getElementById('connect-live');
const disconnectButton=document.getElementById('disconnect-live');
const connectingText = 'Yayına bağlanılıyor, lütfen bekleyin…';
let liveIsPending = false;

function showLiveStatus(live = {}, participants = 0) {
  const connected = live.status === 'connected';
  liveIsPending = !connected && (connectButton.disabled || live.status === 'connecting'
    || live.status === 'waiting' || Number.isFinite(live.nextRetryAt));
  if (connected) {
    const account = live.username ? '@' + live.username + ' yayınına bağlanıldı' : 'Yayın bağlantısı aktif';
    liveLabel.textContent = account + (participants ? ' · ' + participants.toLocaleString('tr-TR') + ' katılımcı seçilebilir' : ' · İlk katılımcı bekleniyor');
    if (result.textContent === connectingText) result.textContent = account + '.';
    return;
  }
  if (live.status === 'error' && live.message) {
    liveLabel.textContent = live.message;
    if (result.textContent === connectingText) result.textContent = live.message;
    return;
  }
  liveLabel.textContent = liveIsPending ? connectingText
    : live.reason === 'broker-unavailable' ? 'Launcher yayın bağlantısı şu an hazır değil.'
    : live.reason === 'stopped' ? 'Yayın bağlantısı kapalı.'
    : 'Yayın hesabı bekleniyor.';
}
let broadcastUrl = null;
let broadcastSupported = null;
let installationBroadcast = false;
let broadcastStatus = '';
let broadcastWaitingSince = performance.now();
let displayedOwner = '';
let switchingWidgetOwner = false;
const retryWidget = document.getElementById('retry-widget-links');
let snapshot = null;
let startPending = false;
const barPreviews = [...document.querySelectorAll('iframe[data-bar-preview]')];
const barPreviewKeys = new WeakMap();
function previewView(preview) {
  return preview.dataset.previewView || new URL(preview.src, location.href).searchParams.get('view');
}
function renderBarPreviews(state, force = false) {
  if (!state) return;
  for (const preview of barPreviews) {
    const vote = previewView(preview) === 'votes';
    const projected = state.scoreMode === 'combined' ? { phase:state.phase, scoreMode:state.scoreMode,
      scores:state.totalScores, giftConfig:state.giftConfig, voting:state.voting, activity:state.activity } : {phase:state.phase,
      ...(vote ? {voting:state.voting} : {scores:state.scores,giftConfig:state.giftConfig,activity:state.activity})};
    const key = JSON.stringify(projected);
    if (!force && barPreviewKeys.get(preview) === key) continue;
    barPreviewKeys.set(preview, key);
    preview.contentWindow?.postMessage({type:'post-vs-bar-preview',state:{...projected,revision:state.revision}},location.origin);
  }
}
for (const preview of barPreviews) preview.addEventListener('load',()=>renderBarPreviews(snapshot,true));
let eventNumber = 0;
let savedGiftConfig = {};
const saveGifts = document.getElementById('save-gifts');
const settingsStatus = document.getElementById('settings-status');
const giftPicker = mountGiftPicker({ endpoint, onChange: () => {
  settingsStatus.textContent = 'Seçim değişti. Uygulamak için kaydedin.';
} });

function applyGiftConfig(config) {
  savedGiftConfig = config;
  giftPicker.setConfig(config);
  for (const button of document.querySelectorAll('.gift-test[data-side]')) {
    const left = button.dataset.side === 'left';
    button.textContent = `${config[left ? 'roseGiftLabel' : 'tiktokGiftLabel'] || (left ? 'Gül' : 'TikTok')} · ${left ? 'sol' : 'sağ'}`;
  }
}
const editorUrl = localArenaUrl(location.href);
document.querySelector('.preview-frame iframe').src = editorUrl;
for (const link of document.querySelectorAll('[data-local-view]')) {
  link.href = localArenaUrl(location.href, link.dataset.localView, {simulation: link.hasAttribute('data-animation-preview')});
}

function updateWinnersPreview() {
  const address = localArenaUrl(location.href, 'winners', {theme: winnersTheme.value});
  winnersPreviewLink.href = address;
  const preview = new URL(address); preview.searchParams.set('preview', '1');
  winnersPreview.src = preview.href;
}
winnersTheme.addEventListener('change', () => {
  try { localStorage.setItem('profile-arena-winners-theme-v1', winnersTheme.value); } catch {}
  updateWinnersPreview(); renderBroadcastUrl();
});
updateWinnersPreview();

function renderBroadcastUrl() {
  const url = switchingWidgetOwner ? null : broadcastUrl;
  const slow = performance.now() - broadcastWaitingSince >= 10_000;
  let pending = 'Widget bağlantısı kontrol ediliyor…';
  if (switchingWidgetOwner) pending = 'Yeni yayın hesabının widget bağlantısı bekleniyor…';
  else if (broadcastStatus === 'license-required') pending = 'HTTPS bağlantısı için oyun lisansını kontrol et.';
  else if (broadcastStatus === 'unavailable') pending = 'HTTPS widget bağlantısı kullanılamıyor. Yeniden deneyin.';
  else if (broadcastStatus === 'retrying' || slow) pending = 'HTTPS bağlantısı henüz hazır değil. Otomatik yeniden kontrol ediliyor.';
  else if (broadcastSupported) pending = 'HTTPS widget bağlantısı hazırlanıyor…';
  const message = url ? widgetViewUrl(url, 'profiles') : pending;
  retryWidget.hidden = Boolean(url || switchingWidgetOwner || (!slow && !['retrying', 'license-required', 'unavailable'].includes(broadcastStatus)));
  retryWidget.disabled = metaPending;
  if (widgetAddress.textContent !== message) widgetAddress.textContent = message;
  const barMessage = url ? widgetViewUrl(url, 'bar') : message;
  if (barWidgetAddress.textContent !== barMessage) barWidgetAddress.textContent = barMessage;
  copyButton.disabled = !url;
  copyBarButton.disabled = !url;
  votesWidgetAddress.textContent = 'Sohbet ve hediyeler ortak puan barında.';
  copyVotesButton.disabled = true;
  winnersAddress.textContent = url ? widgetViewUrl(url, 'winners') : message;
  copyWinnersButton.disabled = !url;
}

function widgetViewUrl(address, view) {
  const url = new URL(address);
  url.searchParams.set('view', view);
  url.searchParams.delete('key');
  url.searchParams.delete('preview');
  if (view === 'winners') url.searchParams.set('theme', winnersTheme.value);
  return url.href;
}

async function post(path, body = {}) {
  const response = await fetch(endpoint(path), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || data.result?.reason || 'İşlem tamamlanamadı.');
  return data;
}

function renderQueueEntry(queue) {
  const full = queue && queue.entries.length >= queue.capacity;
  const unavailable = !queue?.enabled || full;
  queueEntryUsername.disabled = unavailable;
  queueEntryUsername.readOnly = queueEntryPending;
  queueEntryAdd.disabled = unavailable || queueEntryPending;
  const feedback = [queueEntryMessage, full && queue.enabled ? 'Katılım sırası dolu.' : ''].filter(Boolean).join(' ');
  if (queueEntryStatus.textContent !== feedback) queueEntryStatus.textContent = feedback;
}

queueEntryUsername.addEventListener('input', () => {
  queueEntryUsername.removeAttribute('aria-invalid');
  queueEntryMessage = '';
  renderQueueEntry(snapshot?.joinQueue);
});

queueEntryForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (queueEntryAdd.disabled) return;
  const username = queueEntryUsername.value.trim();
  if (!/^@?[a-z0-9_.]{1,64}$/i.test(username)) {
    queueEntryUsername.setAttribute('aria-invalid', 'true');
    queueEntryMessage = 'Geçerli bir TikTok kullanıcı adı girin.';
    renderQueueEntry(snapshot?.joinQueue);
    queueEntryUsername.focus();
    return;
  }
  queueEntryPending = true;
  queueEntryMessage = '';
  renderQueueEntry(snapshot?.joinQueue);
  try {
    await post('./api/queue/entrant', { username });
    queueEntryUsername.value = '';
    queueEntryMessage = 'Profil sıraya eklendi.';
  } catch (error) {
    queueEntryMessage = error.message;
  } finally {
    queueEntryPending = false;
    renderQueueEntry(snapshot?.joinQueue);
  }
});

function render(state) {
  if (state && !state.joinQueue && snapshot?.joinQueue) state = {...state,joinQueue:snapshot.joinQueue};
  renderVoting(state);
  renderQueue(state?.joinQueue);
  renderQueueEntry(state?.joinQueue);
  if (!state) return;
  duration.sync(state.durationSeconds);
  const previous = snapshot;
  snapshot = state;
  document.querySelector('[aria-labelledby="votes-link-title"]').hidden = true;
  renderBarPreviews(state);
  giftBarToggle.checked = state.giftConfig?.enabled !== false;
  giftBarToggle.disabled = giftBarPending;
  window.dispatchEvent(new CustomEvent('profile-arena-state', { detail: state }));
  for (const [side, profile] of [['left', state.owner], ['right', state.opponent]]) {
    document.getElementById('arena-' + side + '-name').textContent = profile ? '@' + profile.username : (side === 'left' ? 'Sol' : 'Sağ') + ' profili seç';
  }
  const phase = state.phase;
  if (!previous || previous.owner?.username !== state.owner?.username) ownerInput.value = state.owner?.username || '';
  if (!previous || previous.opponent?.username !== state.opponent?.username) opponentInput.value = state.opponent?.username || '';
  const queued = state.joinQueue || previous?.joinQueue;
  const automatic = queued?.enabled === true && queueMatchMode.value === 'random';
  const start = document.getElementById('start-round');
  start.textContent = automatic ? 'Rastgele eşleştir ve başlat' : 'Turu başlat';
  start.disabled = startPending || !['idle','finished'].includes(phase)
    || (automatic ? queued.entries.length < 2 : state.scoreMode === 'combined' && (!state.owner || !state.opponent));
  next.textContent = automatic ? 'Yeni eşleşmeye hazırlan' : 'Sonraki tur';
  status.textContent = ({ idle: 'Hazır', running: 'Tur yayında', paused: 'Duraklatıldı', finished: 'Tur tamamlandı' })[phase] || 'Bağlanıyor';
  pause.disabled = !['running', 'paused'].includes(phase);
  pause.textContent = phase === 'paused' ? 'Devam et' : 'Duraklat';
  next.disabled = phase !== 'finished';
  if (phase === 'finished' && state.lastResult) {
    result.textContent = state.lastResult.winner ? 'Toplam puanla kazanan: @' + state.lastResult.winner.username : 'Tur berabere tamamlandı.';
  }
}

let metaPending = false;
let latestMetaRequest = 0;
let lastMetaCheckAt = -Infinity;
async function fetchLiveMeta() {
  const requestId = ++latestMetaRequest;
  lastMetaCheckAt = performance.now();
  metaPending = true;
  retryWidget.disabled = true;
  try {
    const response = await fetch(endpoint('./api/meta'), { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!response.ok) throw new Error('Oyun oturumu doğrulanamadı.');
    const meta = await response.json();
    if (requestId !== latestMetaRequest) return meta;
    modeLink.hidden = true;
    broadcastSupported = meta.broadcastUrlSupported === true;
    installationBroadcast = meta.broadcastScope === 'installation';
    displayedOwner = meta.owner?.username || '';
    broadcastStatus = meta.broadcastStatus?.status || (installationBroadcast && !broadcastSupported ? 'unavailable' : '');
    let nextUrl = null;
    try {
      const candidate = new URL(meta.broadcastUrl);
      if (broadcastSupported && candidate.protocol === 'https:' && !candidate.username && !candidate.password) nextUrl = candidate.href;
    } catch {}
    if (broadcastUrl && !nextUrl) broadcastWaitingSince = performance.now();
    broadcastUrl = nextUrl;
    renderBroadcastUrl();
    const live = meta.live || {}, diagnostics = meta.diagnostics || {};
    disconnectButton.disabled=live.status==='disconnected';
    const usernameField = document.getElementById('live-username');
    if (!usernameField.value && document.activeElement !== usernameField && meta.owner?.username && meta.owner.username !== 'tikmng_preview')
      usernameField.value = '@' + meta.owner.username;
    const count = value => Math.max(0, Number(value) || 0).toLocaleString('tr-TR');
    showLiveStatus(live, Number(diagnostics.participants) || 0);
    document.getElementById('chat-receipts').textContent=count(diagnostics.acceptedVotes)+' sohbet oyu';
    const chatWarning=document.getElementById('chat-limit-warning');chatWarning.hidden=diagnostics.lastVoteReason!=='receipt-capacity';chatWarning.textContent='Bu oturumun güvenli oy limiti doldu. Oy toplamak için yeni oyun oturumu açın.';
    return meta;
  } catch (error) {
    if (requestId === latestMetaRequest) broadcastStatus = 'retrying';
    throw error;
  } finally {
    if (requestId === latestMetaRequest) {
      metaPending = false;
      renderBroadcastUrl();
    }
  }
}

retryWidget.addEventListener('click', () => {
  if (!metaPending) void fetchLiveMeta().catch(() => {});
});

async function loadMeta() {
  const meta = await fetchLiveMeta();
  status.textContent = liveLabel.textContent;
  document.getElementById('synthetic-panel').hidden = !meta.allowSyntheticTest;
  applyGiftConfig(meta.giftConfig || {});
  giftPicker.setDisabled(false); saveGifts.disabled = false;
}

async function refresh() {
  try { const response = await fetch(endpoint('./api/state')+'&view=admin', { cache: 'no-store' }); if (!response.ok) throw new Error('Oyun durumu alınamadı.'); render(await response.json()); }
  catch { status.textContent = 'Oyun bağlantısı yenileniyor'; }
}

document.getElementById('start-round').addEventListener('click', async () => {
  if (startPending) return;
  startPending = true;
  document.getElementById('start-round').disabled = true;
  try {
    const selection = snapshot?.joinQueue?.enabled && queueMatchMode.value === 'random' ? 'queue' : 'manual';
    const data = await post('./api/live/start', { durationSeconds: duration.readSeconds(), selection });
    render(data.snapshot); result.textContent = selection === 'queue'
      ? 'Sıradan iki kişi rastgele eşleşti. Karşılaşma başladı.' : 'Seçtiğiniz iki profilin karşılaşması başladı.';
  } catch (error) { result.textContent = error.message; }
  finally { startPending = false; if (snapshot) render(snapshot); }
});

document.getElementById('game-activate')?.addEventListener('click', async event => {
  const button=event.currentTarget, input=document.getElementById('game-license-code'), status=document.getElementById('game-license-status');
  button.disabled=true;
  try { await post('./api/live/activate',{code:input.value.trim()});input.value='';status.textContent='Lisans etkin. Yayına bağlanabilirsiniz.'; void fetchLiveMeta().catch(() => {}); }
  catch(error){status.textContent=error.message;} finally{button.disabled=false;}
});
connectButton.addEventListener('click', async () => {
  const username = document.getElementById('live-username').value.trim();
  if (!/^@?[a-z0-9_.]{2,32}$/i.test(username)) {
    liveLabel.textContent = 'Geçerli bir TikTok kullanıcı adı girin.';
    document.getElementById('live-username').focus();
    return;
  }
  connectButton.disabled = true;
  connectButton.textContent = 'Bağlanılıyor…';
  connectButton.setAttribute('aria-busy', 'true');
  liveLabel.textContent = result.textContent = connectingText;
  liveIsPending = true;
  switchingWidgetOwner = broadcastSupported === true && !installationBroadcast
    && username.replace(/^@/, '').toLowerCase() !== displayedOwner;
  renderBroadcastUrl();
  try {
    const data = await post('./api/live/connect', { username }); render(data.snapshot);
    // Show a confirmed room immediately, even if widget metadata is still loading.
    if (data.live?.status === 'connected' && data.live.roomId) showLiveStatus(data.live);
    if (switchingWidgetOwner) {
      broadcastUrl = null;
      broadcastWaitingSince = performance.now();
    }
    await fetchLiveMeta();
  } catch { result.textContent = liveLabel.textContent = 'Yayın bağlantısının durumu alınıyor…'; }
  finally {
    connectButton.disabled = false;
    switchingWidgetOwner = false;
    connectButton.textContent = 'Yayına bağlan';
    connectButton.removeAttribute('aria-busy');
    renderBroadcastUrl();
  }
});

disconnectButton.addEventListener('click',async()=>{disconnectButton.disabled=true;try{await post('./api/live/disconnect');await fetchLiveMeta();result.textContent='Yayın bağlantısı kesildi; tur ve seçilen profiller korundu.';}catch(error){result.textContent=error.message;}finally{await fetchLiveMeta().catch(()=>{});}});

pause.addEventListener('click', async () => {
  try { const data = await post('./api/live/pause'); render(data.snapshot); }
  catch (error) { result.textContent = error.message; }
});

next.addEventListener('click', async () => {
  try {
    const data = await post('./api/live/next');
    render(data.snapshot);
    result.textContent = 'Barlar yeni tur için hazır.';
  }
  catch (error) { result.textContent = error.message; }
});

document.getElementById('reset-round').addEventListener('click', async () => {
  try { const data = await post('./api/live/reset'); render(data.snapshot); result.textContent = 'Skor ve tur sıfırlandı.'; }
  catch (error) { result.textContent = error.message; }
});

document.getElementById('reset-timer').addEventListener('click',async()=>{
  try {const data=await post('./api/live/reset-timer',{durationSeconds:duration.readSeconds()});render(data.snapshot);result.textContent='Süre sıfırlandı; puanlar ve profiller korundu.';}
  catch(error){result.textContent=error.message;}
});

giftBarToggle.addEventListener('change', async () => {
  if (giftBarPending) return;
  giftBarPending = true;
  giftBarToggle.disabled = true;
  try {
    const data = await post('./api/live/gifts-enabled', { enabled: giftBarToggle.checked });
    savedGiftConfig = data.giftConfig;
    render(data.snapshot);
    giftBarStatus.textContent = data.giftConfig.enabled
      ? 'Hediyeler ortak puana ekleniyor.'
      : 'Hediye puanlaması kapalı. Açık olan sohbet oylaması ortak barda devam eder.';
  } catch (error) {
    giftBarToggle.checked = snapshot?.giftConfig?.enabled !== false;
    giftBarStatus.textContent = error.message;
  } finally { giftBarPending = false; giftBarToggle.disabled = false; }
});

saveGifts.addEventListener('click', async () => {
  if (saveGifts.disabled) return;
  try {
    const config = giftPicker.getSettings();
    saveGifts.disabled = true; giftPicker.setDisabled(true); settingsStatus.textContent = 'Kaydediliyor…';
    const data = await post('./api/live/settings', config);
    applyGiftConfig(data.giftConfig || data.snapshot?.giftConfig || config);
    render(data.snapshot); settingsStatus.textContent = 'Hediye seçimleri kaydedildi.';
  } catch (error) { settingsStatus.textContent = error.message; }
  finally { saveGifts.disabled = false; giftPicker.setDisabled(false); }
});

async function copyWidgetAddress(address) {
  try { await navigator.clipboard.writeText(address); return true; }
  catch {
    const focus = document.activeElement;
    const field = document.createElement('textarea');
    field.readOnly = true;
    field.className = 'clipboard-buffer';
    field.value = address;
    document.body.append(field);
    field.select();
    try { return document.execCommand('copy'); }
    catch { return false; }
    finally { field.remove(); focus?.focus(); }
  }
}
for (const [button, view] of [[copyButton, 'profiles'], [copyBarButton, 'bar'], [copyWinnersButton, 'winners']]) {
  const label = button.textContent;
  let feedback;
  button.addEventListener('click', async () => {
    if (button.disabled || !broadcastUrl) return;
    clearTimeout(feedback);
    button.textContent = await copyWidgetAddress(widgetViewUrl(broadcastUrl, view)) ? 'Kopyalandı' : 'Adresi seçip kopyala';
    feedback = setTimeout(() => { button.textContent = label; }, 1400);
  });
}

document.querySelectorAll('.gift-test[data-side]').forEach(button => button.addEventListener('click', async () => {
  const count = Math.max(1, Math.min(1000000, Math.trunc(Number(document.getElementById('test-coins').value)) || 1));
  const side = button.dataset.side;
  eventNumber++;
  try {
    const prefix = side === 'left' ? 'rose' : 'tiktok';
    const eventId = `preview-${Date.now()}-${eventNumber}`;
    const data = await post('./api/live/test-event', { eventId, giftId: savedGiftConfig[`${prefix}GiftIds`]?.[0], giftName: savedGiftConfig[`${prefix}GiftLabel`], coins: count, giftType: 1, repeatEnd: true, repeatCount: count });
    const scored = data.snapshot?.activity.find(event => event.eventId === eventId);
    render(data.snapshot);
    result.textContent = scored ? `${scored.points} sentetik puan ön izlemeye eklendi.` : 'Sentetik hediye puanlanmadı.';
  } catch (error) { result.textContent = error.message; }
}));

const events = new EventSource(endpoint('./api/events')+'&view=admin');
events.onmessage = event => { try { render(JSON.parse(event.data)); } catch {} };
events.onerror = () => { status.textContent = 'Oyun bağlantısı yenileniyor'; };
const metaTimer = setInterval(async () => {
  if (metaPending || performance.now() - lastMetaCheckAt < (liveIsPending ? 700 : 3000)) return;
  try { await fetchLiveMeta(); }
  catch {
    liveLabel.textContent = liveIsPending ? connectingText : 'Yayın durumu bekleniyor.';
  }
}, 750);
window.addEventListener('pagehide', () => { events.close(); clearInterval(metaTimer); giftPicker.destroy(); }, { once: true });
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
// The local state and embedded previews must not wait for the external HTTPS
// widget metadata. Public links remain disabled until loadMeta has validated it.
void refresh();
loadMeta().catch(error => { status.textContent = error.message; });
