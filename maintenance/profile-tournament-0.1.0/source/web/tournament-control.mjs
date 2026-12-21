import { followTournamentState } from './tournament-state-feed.mjs';
import { mountTournamentGiftPicker } from './tournament-gift-picker.mjs';
import { mountTournamentSound } from './tournament-sfx.mjs';
import { createSeatRemovalEffect } from './tournament-seat-effect.mjs';

const byId = id => document.getElementById(id);
const key = new URL(location.href).searchParams.get('key') || '';
const api = path => './api/' + path + '?key=' + encodeURIComponent(key);
const duelModeLink = byId('duel-mode-link');
const liveForm = byId('tournament-live-form');
const liveUsername = byId('tournament-live-username');
const liveConnect = byId('tournament-connect-live');
const liveDisconnect = byId('tournament-disconnect-live');
const liveStatus = byId('tournament-live');
const liveFeedback = byId('tournament-live-feedback');
const addPanel = byId('tournament-add-panel');
const form = byId('tournament-add-form');
const username = byId('tournament-username');
const add = form.querySelector('button[type="submit"]');
const roster = byId('tournament-admin-entrants');
const nextRoster = byId('next-tournament-entrants');
const observedList = byId('tournament-observed-profiles');
const observedStatus = byId('tournament-observed-status');
const reset = byId('tournament-reset');
const giftToggle = byId('tournament-gifts');
const giftState = byId('tournament-gifts-state');
const giftFeedback = byId('tournament-gift-feedback');
const championsToggle = byId('tournament-champions-enabled');
const standingEditors = [...document.querySelectorAll('[data-standings]')];
const standingSignatures = new Map();
const standingNumber = new Intl.NumberFormat('tr-TR');
const giftsPreview = byId('tournament-gifts-preview');
const widgetSources = ['tournament', 'tournament-gifts', 'tournament-winners', 'tournament-leaders', 'tournament-alltime'].map(view => ({
  view,
  field: byId(view + '-widget-url'),
  scope: byId(view + '-widget-scope'),
  button: byId('copy-' + view + '-url'),
  open: byId('open-' + view),
  url: null,
}));
function setWidgetSources(address, local) {
  let base = null;
  try { if (address) base = new URL(address, location.href); } catch {}
  for (const source of widgetSources) {
    const url = base ? new URL(base.href) : null;
    url?.searchParams.set('view', source.view);
    source.url = url;
    source.scope.hidden = !local;
    const label = url?.href || 'HTTPS widget bağlantısı hazırlanıyor…';
    if (source.field.textContent !== label) source.field.textContent = label;
    source.button.disabled = !url;
    if (source.open) source.open.href = url?.href || './widget?view=' + source.view;
  }
}
// Show usable local desktop widget URLs before the first metadata request finishes.
if (location.pathname === '/tournament') setWidgetSources('./widget', true);
let state;
let busy = false;
let metadataPending = false;
let live;
let liveAction = '';
let liveRevision = 0;
let liveUnavailable = false;
let rosterSignature = '';
let nextRosterSignature = '';
let resultsSignature = '';
let stopEvents;
let lifecycle = 0;
let metadataTimer;
let settingsDirty = false;
let giftsDirty = false;
let giftEditing = false;
let giftConfigFromMeta;
let giftSignature = '';
let addTrigger;
let observedProfiles;
let observedRequest;
let observedTimer;
let observedEpoch = 0;
let observedSignature = '';
let sound;
let volumeDraft = null;
let volumeSaving = false;
const capacityInput = byId('tournament-capacity');
const durationInput = byId('tournament-duration');
const volumeInput = byId('tournament-volume');
const volumeLabel = byId('tournament-volume-value');
const startButton = byId('tournament-start');
const capacitySteps = document.querySelectorAll('[data-capacity-step]');
const minimumCapacity = Number(capacityInput.min);
const maximumCapacity = Number(capacityInput.max);
const chatJoinButton = byId('tournament-chat-join');
const holidayButton = byId('tournament-holiday');
const loveButton = byId('tournament-love');
const askButton = byId('tournament-ask');
const giftPicker = mountTournamentGiftPicker({
  endpoint: path => path + '?key=' + encodeURIComponent(key),
  onChange: () => { giftsDirty = true; },
});

duelModeLink.href = './control?key=' + encodeURIComponent(key);
renderGiftConfig();

async function request(path, body, timeout = 8000) {
  const options = { cache: 'no-store', signal: AbortSignal.timeout(timeout) };
  if (body !== undefined) Object.assign(options, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const response = await fetch(api(path), options);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || data.reason || 'İşlem tamamlanamadı.');
  return data;
}

function renderLive() {
  const account = live?.username ? '@' + live.username : '';
  const offline = live?.status === 'waiting' || ['offline', 'stream-ended'].includes(live?.reason);
  const phase = liveAction || (liveUnavailable ? 'unavailable' : offline ? 'offline' : live?.status || 'loading');
  const messages = {
    loading: 'Yayın durumu kontrol ediliyor…',
    unavailable: 'Yayın durumu alınamadı. Oyun bağlantısı yeniden kontrol ediliyor…',
    connect: 'Yayına bağlanılıyor…',
    disconnect: 'Yayın bağlantısı kesiliyor…',
    connecting: live?.message || 'Yayına bağlanılıyor…',
    connected: account ? 'Yayın açık · ' + account : 'Yayın bağlantısı açık.',
    offline: live?.message || (account ? account + ' şu anda canlı yayında değil.' : 'Yayının açılması bekleniyor.'),
    error: live?.message || 'Yayın bağlantısı kurulamadı.',
    disconnected: 'Yayın bağlantısı kapalı.',
  };
  const message = messages[phase] || messages.unavailable;
  if (liveStatus.textContent !== message) liveStatus.textContent = message;
  liveStatus.dataset.state = phase === 'unavailable' ? 'error' : phase;
  liveUsername.readOnly = Boolean(liveAction);
  liveConnect.disabled = Boolean(liveAction);
  liveDisconnect.disabled = Boolean(liveAction) || (!liveUnavailable && (!live?.status || live.status === 'disconnected'));
}

function updateLive(next, owner) {
  live = next || { status: 'disconnected' };
  liveUnavailable = false;
  const name = live.username || owner?.username;
  if (!liveUsername.value && document.activeElement !== liveUsername && name && name !== 'tikmng_preview')
    liveUsername.value = '@' + name;
  renderLive();
}

async function changeLive(action, body) {
  if (liveAction) return;
  liveAction = action;
  liveRevision++;
  liveFeedback.textContent = '';
  renderLive();
  try {
    const result = await request('live/' + action, body, action === 'connect' ? 45000 : 8000);
    updateLive(result.live, result.owner);
  } catch (error) {
    if (error.name === 'TimeoutError' || error instanceof TypeError || error instanceof SyntaxError) {
      liveUnavailable = true;
      liveFeedback.textContent = error.name === 'TimeoutError'
        ? 'Yayın isteği zaman aşımına uğradı.' : 'Oyun sunucusundan yayın isteğine yanıt alınamadı.';
    } else {
      liveFeedback.textContent = error.message;
    }
  } finally {
    liveAction = '';
    renderLive();
    void loadMeta();
  }
}

liveUsername.addEventListener('input', () => {
  liveUsername.removeAttribute('aria-invalid');
  liveFeedback.textContent = '';
});
liveForm.addEventListener('submit', event => {
  event.preventDefault();
  if (liveAction) return;
  const name = liveUsername.value.trim();
  if (!/^@?[a-z0-9_.]{2,32}$/i.test(name)) {
    liveUsername.setAttribute('aria-invalid', 'true');
    liveFeedback.textContent = 'Geçerli bir TikTok kullanıcı adı girin.';
    liveUsername.focus();
    return;
  }
  void changeLive('connect', { username: name });
});
liveDisconnect.addEventListener('click', () => void changeLive('disconnect', {}));

function status(message, error = false) {
  const node = byId('tournament-admin-status');
  node.textContent = message;
  node.dataset.state = error ? 'error' : '';
  const panelStatus = byId('tournament-add-status');
  panelStatus.textContent = addPanel.open ? message : '';
  panelStatus.dataset.state = node.dataset.state;
}

function showFeedback(node, message, error) {
  node.textContent = message;
  node.dataset.state = error ? 'error' : '';
}

function syncControls() {
  const editing = Boolean(state && state.phase === 'lobby');
  const queueSize = editing ? state.entrants.length : state?.nextEntrants?.length || 0;
  add.disabled = busy || !state || queueSize >= state.capacity;
  if (addPanel.open) byId('tournament-add-title').textContent = editing
    ? 'Sıraya profil ekle' : 'Sonraki turnuvaya profil ekle';
  capacityInput.disabled = busy || !editing;
  durationInput.disabled = busy || !editing;
  const capacity = capacityInput.valueAsNumber;
  for (const button of capacitySteps) {
    const atLimit = Number(button.dataset.capacityStep) < 0 ? capacity <= minimumCapacity : capacity >= maximumCapacity;
    button.disabled = capacityInput.disabled || atLimit;
  }
  championsToggle.disabled = busy || !state;
  for (const editor of standingEditors) editor.querySelector('fieldset').disabled = busy || !state;
  chatJoinButton.disabled = busy || !state;
  holidayButton.disabled = busy || !state;
  loveButton.disabled = busy || !state;
  askButton.disabled = busy || !state;
  byId('tournament-save-settings').disabled = busy || !state;
  startButton.disabled = busy || !editing || state.entrants.length < 2 || !durationInput.validity.valid;
  byId('tournament-pause').disabled = busy || !state?.currentMatch || state.paused;
  byId('tournament-resume').disabled = busy || !state?.currentMatch || !state.paused;
  const canEditGifts = !busy && editing;
  if (giftEditing !== canEditGifts) {
    giftEditing = canEditGifts;
    giftPicker.setDisabled(!giftEditing);
  }
  byId('tournament-save-gifts').disabled = !giftEditing;
  reset.disabled = busy || !state;
}

function renderStandings(standings) {
  for (const editor of standingEditors) {
    const list = editor.dataset.standings;
    const rows = standings[list] ?? [];
    const signature = JSON.stringify(rows);
    if (standingSignatures.get(list) === signature) continue;
    standingSignatures.set(list, signature);
    editor.querySelector('.tournament-standing-empty').hidden = rows.length > 0;
    editor.querySelector('ul').replaceChildren(...rows.map(({ username, wins }) => {
      const item = document.createElement('li');
      item.dataset.username = username;
      const name = document.createElement('span');
      name.textContent = '@' + username;
      const count = document.createElement('strong');
      count.textContent = standingNumber.format(wins) + '×';
      item.append(name, count);
      const unit = list === 'winners' ? 'galibiyet' : 'şampiyonluk';
      for (const [action, label, description] of [
        ['decrease', '−', unit + ' sayısını azalt'],
        ['increase', '+', unit + ' sayısını artır'],
        ['remove', '×', 'listeden çıkar'],
      ]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'button button-quiet';
        button.dataset.action = action;
        button.textContent = label;
        button.setAttribute('aria-label', '@' + username + ' ' + description);
        button.disabled = action === 'decrease' && wins === 0;
        item.append(button);
      }
      return item;
    }));
  }
}

function makeSlot(entry, index, editable, queue = 'current') {
  const slot = document.createElement('li');
  slot.className = 'tournament-admin-entrant';
  if (!entry) {
    slot.dataset.empty = '';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'tournament-add-slot';
    button.dataset.addSlot = String(index + 1);
    button.setAttribute('aria-label', `${index + 1}. boş yer · Profil ekle`);
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', addPanel.id);
    const number = document.createElement('b');
    number.textContent = String(index + 1).padStart(2, '0');
    button.append(number, '+ Ekle');
    slot.append(button);
    return slot;
  }
  const profile = entry.profile;
  const face = document.createElement('b');
  face.className = 'tournament-admin-fallback';
  face.textContent = (profile.nickname || profile.username)[0].toUpperCase();
  const handle = document.createElement('span');
  handle.textContent = '@' + profile.username;
  handle.title = handle.textContent;
  slot.append(face, handle);
  if (profile.avatarUrl) {
    const img = document.createElement('img');
    img.alt = '';
    img.onload = () => { img.dataset.ready = ''; face.hidden = true; };
    img.onerror = () => { delete img.dataset.ready; face.hidden = false; };
    img.src = profile.avatarUrl;
    slot.prepend(img);
  }
  if (editable) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.remove = profile.username;
    button.dataset.queue = queue;
    button.title = 'Sıradan çıkar';
    button.setAttribute('aria-label', handle.textContent + ' sıradan çıkar');
    button.textContent = '×';
    slot.append(button);
  }
  return slot;
}

function renderGiftConfig() {
  if (giftsDirty) return;
  const config = { ...(state?.giftConfig || giftConfigFromMeta) };
  for (const [prefix, defaultId] of [['rose', '5655'], ['tiktok', '5269']]) {
    const ids = prefix + 'GiftIds';
    if (!config[ids]?.length) config[ids] = [defaultId];
    const giftId = String(config[ids][0]);
    config[prefix + 'GiftImage'] ||= ['5655', '5269'].includes(giftId)
      ? './gifts/' + giftId + '.png' : './api/gift-image?id=' + encodeURIComponent(giftId);
  }
  const signature = JSON.stringify(config);
  if (giftSignature === signature) return;
  giftSignature = signature;
  giftPicker.setConfig(config);
}

function renderGiftToggle(enabled) {
  if (giftToggle.dataset.saving || typeof enabled !== 'boolean') return;
  giftToggle.checked = enabled;
  giftToggle.disabled = false;
  giftState.textContent = enabled ? 'Açık' : 'Kapalı';
}

function renderRosters(state) {
  const entrants = state.entrants || [];
  const nextEntrants = state.nextEntrants || [];
  const editing = state.phase === 'lobby';
  const capacity = state.capacity || 16;
  const rosterKey = JSON.stringify([capacity, editing, entrants.map(({profile})=>profile)]);
  if (rosterKey !== rosterSignature) {
    rosterSignature = rosterKey;
    roster.replaceChildren(...Array.from({length:capacity}, (_,index)=>makeSlot(entrants[index],index,editing)));
  }
  const nextKey = JSON.stringify([capacity, editing, nextEntrants]);
  if (nextKey !== nextRosterSignature) {
    nextRosterSignature = nextKey;
    nextRoster.replaceChildren(...(editing ? [] : Array.from({length:capacity}, (_,index)=>{
      const profile = nextEntrants[index];
      return makeSlot(profile && {profile},index,true,'next');
    })));
  }
}
const rosterRemoval = createSeatRemovalEffect(renderRosters);

function renderGiftsPreview() {
  if (!state) return;
  const { giftBar, giftConfig, giftsEnabled, phase, paused, matchSeconds, shield, currentMatch, holidayMode, loveMode, askMode } = state;
  const match = currentMatch && {
    hp: currentMatch.hp, points: currentMatch.points,
    startsAt: currentMatch.startsAt, remainingMs: currentMatch.remainingMs, clockSeconds: currentMatch.clockSeconds,
  };
  giftsPreview.contentWindow?.postMessage({
    type: 'post-vs-tournament-gifts',
    state: { giftBar, giftConfig, giftsEnabled, phase, paused, matchSeconds, match, holidayMode, loveMode, askMode, shieldSide: shield?.side },
  }, location.origin);
}
giftsPreview.addEventListener('load', renderGiftsPreview);

const standingsPreviews = [...document.querySelectorAll('[data-standings-preview]')];
function renderStandingsPreviews() {
  if (!state) return;
  for (const frame of standingsPreviews) {
    const view = new URL(frame.src).searchParams.get('view');
    let projected;
    if (view === 'tournament-winners') {
      const winners = [...(state.winners || [])];
      for (const profile of state.champion ? [state.champion] : state.advancing || []) {
        if (winners.some(row => row.profile.username === profile.username)) continue;
        const saved = state.standings?.winners?.find(row => row.username === profile.username);
        if (saved) winners.push({ profile, wins: saved.wins });
      }
      projected = { winners, advancing: state.advancing, champion: state.champion, phase: state.phase };
    } else if (view === 'tournament-leaders') {
      projected = { enabled: state.championsEnabled, winners: state.champions };
    } else {
      projected = { enabled: true, winners: state.alltime };
    }
    frame.contentWindow?.postMessage({ type: 'post-vs-standings', view, state: { ...projected,
      holidayMode: state.holidayMode, loveMode: state.loveMode, askMode:state.askMode } }, location.origin);
  }
}
for (const frame of standingsPreviews) frame.addEventListener('load', renderStandingsPreviews);

function render(next) {
  if (!next) return;
  state = next;
  syncVolume(volumeDraft ?? next.volume ?? 100);
  sound?.render(next);
  const entrants = state.entrants || [];
  const eliminated = state.eliminated || [];
  const editing = state.phase === 'lobby';
  const capacity = state.capacity || 16;
  byId('tournament-count').textContent = entrants.length + ' / ' + capacity;
  if (!settingsDirty) {
    capacityInput.value = String(capacity);
    durationInput.value = String(state.matchSeconds ?? 15);
  }
  byId('tournament-advance-label').textContent = state.advanceWinners === false
    ? 'Üst tur kapalı.' : 'Kazananlar otomatik olarak üst tura çıkar.';
  if (!championsToggle.dataset.saving) championsToggle.checked = state.championsEnabled === true;
  byId('tournament-champions-label').textContent = state.championsEnabled ? 'AÇIK' : 'KAPALI';
  if (state.standings) renderStandings(state.standings);
  const joinOpen = state.chatJoinOpen !== false;
  chatJoinButton.textContent = joinOpen ? 'Katılımı kapat' : 'Katılımı aç';
  chatJoinButton.classList.toggle('button-primary', !joinOpen);
  holidayButton.setAttribute('aria-pressed', String(next.holidayMode === true));
  holidayButton.textContent = next.holidayMode ? '❄ Yılbaşı açık · Normal moda dön' : '❄ Yılbaşı moduna geç';
  loveButton.setAttribute('aria-pressed', String(next.loveMode === true));
  loveButton.textContent = next.loveMode ? '♥ Love açık · Normal moda dön' : '♥ Love moduna geç';
  askButton.setAttribute('aria-pressed',String(next.askMode===true));
  askButton.textContent=next.askMode?'♡ Aşk açık · Normal moda dön':'♡ Aşk moduna geç';
  byId('chat-join-status').textContent = joinOpen ? 'Sohbete katıl yazanlar otomatik eklenir.' : 'Katılım kapalı';
  renderGiftConfig();
  renderGiftToggle(state.giftsEnabled);
  renderGiftsPreview();
  renderStandingsPreviews();
  byId('tournament-phase-text').textContent = editing
    ? entrants.length === capacity ? 'Sıra doldu. Hazır olduğunda Turnuvayı başlat düğmesine bas.'
      : 'Turnuva sen başlatana kadar bekler. En az 2 oyuncu gerekir.'
    : state.champion ? 'Şampiyon belli oldu'
      : `${state.roundTitle} · Maç ${state.matchIndex + 1} · ${entrants.length - eliminated.length} yarışmacı kaldı`;
  if (state.paused && !editing) byId('tournament-phase-text').textContent += ' · DURAKLATILDI';
  if (state.nextEntrants?.length) byId('tournament-phase-text').textContent += ' · Sonraki turnuvada ' + state.nextEntrants.length + ' kişi';
  rosterRemoval.update(state, event => {
    const list = event.queue === 'next' ? nextRoster : roster;
    const button = list.querySelector(`[data-remove="${CSS.escape(event.profile.username)}"]`);
    return button?.closest('li');
  });
  const nextEntrants = state.nextEntrants || [];
  byId('next-tournament').hidden = editing;
  byId('next-tournament-count').textContent = nextEntrants.length + ' / ' + capacity;
  const rows = state.champion ? [{ place: 1, profile: state.champion }, ...eliminated] : eliminated;
  const resultKey = JSON.stringify(rows);
  if (resultsSignature !== resultKey) {
    resultsSignature = resultKey;
    const list = byId('tournament-results-list');
    list.replaceChildren(...rows.map(entry => {
      const row = document.createElement('li');
      row.className = 'tournament-admin-entrant';
      const number = document.createElement('b');
      number.textContent = entry.place + '.';
      row.append(number);
      if (entry.profile.avatarUrl) {
        const portrait = document.createElement('img');
        portrait.alt = '';
        portrait.onload = () => { portrait.dataset.ready = ''; };
        portrait.src = entry.profile.avatarUrl;
        row.append(portrait);
      }
      return row;
    }));
    byId('tournament-results').hidden = !rows.length;
  }
  syncControls();
}

async function loadMeta() {
  if (metadataPending || liveAction) return;
  metadataPending = true;
  const revision = liveRevision;
  try {
    const meta = await request('meta');
    if (revision !== liveRevision) return;
    const fixedTournament = meta.desktopMode === 'tournament';
    duelModeLink.hidden = fixedTournament;
    const local = !meta.broadcastUrl && !meta.broadcastUrlSupported;
    const address = local ? './widget' : meta.broadcastUrl;
    setWidgetSources(address, local);
    updateLive(meta.live, meta.owner);
    giftConfigFromMeta = meta.tournamentGiftConfig;
    renderGiftConfig();
    renderGiftToggle(state?.giftsEnabled ?? meta.tournamentGiftsEnabled);
  } catch {
    if (revision === liveRevision) {
      liveUnavailable = true;
      renderLive();
    }
  } finally { metadataPending = false; }
}

async function change(path, body, message, report = status) {
  if (busy) return;
  busy = true;
  syncControls();
  report('');
  try {
    const result = await request('tournament/' + path, body);
    render(result.tournament);
    report(result.duplicate ? 'Bu profil zaten sırada.' : result.queued ? 'Profil sonraki turnuva sırasına eklendi.' : message);
    return result;
  } catch (error) { report(error.message, true); }
  finally { busy = false; syncControls(); }
}

function renderObservedProfiles() {
  if (!observedProfiles || !state) return;
  const query = username.value.trim().replace(/^@/, '').toLowerCase();
  const queued = state.phase === 'lobby' ? state.entrants.map(entry => entry.profile) : state.nextEntrants || [];
  const queuedNames = new Set(queued.map(profile => profile.username));
  const matches = observedProfiles.filter(profile =>
    [profile.username, profile.nickname].some(value => value?.toLowerCase().includes(query)));
  const signature = JSON.stringify(matches.map(profile => [profile.username, profile.nickname,
    profile.avatarUrl, profile.avatarFallbackUrl, queuedNames.has(profile.username)]));
  const count = matches.length;
  observedStatus.textContent = count ? `${standingNumber.format(count)} profil${query ? ' bulundu' : ' sohbete yazdı'}`
    : query ? 'Bu adla eşleşen profil yok.' : 'Henüz sohbete yazan yok.';
  if (signature === observedSignature) return;
  observedSignature = signature;
  const focused = observedList.contains(document.activeElement) ? document.activeElement.dataset.profile : null;
  const scrollTop = observedList.scrollTop;
  const existing = new Map([...observedList.children].map(button => [button.dataset.profile, button]));
  observedList.replaceChildren(...matches.map(profile => {
    const button = existing.get(profile.username) || document.createElement('button');
    button.type = 'button';
    button.className = 'button button-quiet tournament-observed-profile';
    button.dataset.profile = profile.username;
    const inQueue = queuedNames.has(profile.username);
    button.disabled = inQueue;
    button.setAttribute('aria-label', '@' + profile.username + (inQueue ? ' sırada' : ' sıraya ekle'));
    const card = JSON.stringify([profile.nickname, profile.avatarUrl, profile.avatarFallbackUrl, inQueue]);
    if (button.dataset.card !== card) {
      button.dataset.card = card;
      const avatar = document.createElement('span');
      avatar.className = 'tournament-observed-avatar';
      avatar.setAttribute('aria-hidden', 'true');
      avatar.textContent = (profile.nickname || profile.username).slice(0, 2).toLocaleUpperCase('tr');
      if (profile.avatarUrl) {
        const image = document.createElement('img');
        image.alt = ''; image.loading = 'lazy'; image.decoding = 'async';
        image.addEventListener('error', () => {
          if (profile.avatarFallbackUrl && image.getAttribute('src') !== profile.avatarFallbackUrl) image.src = profile.avatarFallbackUrl;
          else image.remove();
        });
        image.src = profile.avatarUrl;
        avatar.append(image);
      }
      const name = document.createElement('strong');
      name.className = 'tournament-observed-name'; name.textContent = profile.nickname || profile.username;
      const handle = document.createElement('span');
      handle.className = 'tournament-observed-handle'; handle.textContent = '@' + profile.username;
      const action = document.createElement('span');
      action.className = 'tournament-observed-action'; action.textContent = inQueue ? 'Sırada' : 'Sıraya ekle';
      button.replaceChildren(avatar, name, handle, action);
    }
    return button;
  }));
  observedList.scrollTop = scrollTop;
  if (focused) [...observedList.children].find(button => button.dataset.profile === focused)?.focus({ preventScroll: true });
}

async function refreshObservedProfiles() {
  if (!addPanel.open || observedRequest) return;
  clearTimeout(observedTimer);
  const epoch = observedEpoch;
  const pending = request('tournament/chat-profiles');
  observedRequest = pending;
  try {
    const data = await pending;
    if (!addPanel.open || epoch !== observedEpoch) return;
    observedProfiles = Array.isArray(data.participants) ? data.participants : [];
    renderObservedProfiles();
  } catch {
    if (addPanel.open && epoch === observedEpoch) observedStatus.textContent = 'Liste yenilenemedi. Yeniden deneniyor…';
  } finally {
    if (epoch === observedEpoch) {
      observedRequest = null;
      if (addPanel.open) observedTimer = setTimeout(refreshObservedProfiles, 2000);
    }
  }
}

async function openAddPanel(trigger) {
  if (add.disabled) return;
  addTrigger = trigger;
  observedEpoch++;
  observedRequest = null;
  observedSignature = '';
  observedProfiles = null;
  observedList.replaceChildren();
  observedStatus.textContent = 'Profiller yükleniyor…';
  username.value = '';
  addPanel.showModal();
  syncControls();
  username.focus();
  status('');
  void refreshObservedProfiles();
}

byId('tournament-close-add').addEventListener('click', () => addPanel.close());
addPanel.addEventListener('close', () => {
  if (addPanel.open) return;
  observedEpoch++;
  observedRequest = null;
  observedProfiles = null;
  clearTimeout(observedTimer);
  const activeRoster = state?.phase === 'lobby' ? roster : nextRoster;
  const nextFocus = addTrigger?.isConnected ? addTrigger : activeRoster.querySelector('[data-add-slot]');
  (nextFocus || byId('queue-title')).focus();
});
username.addEventListener('input', () => { if (observedProfiles) renderObservedProfiles(); });
observedList.addEventListener('click', event => {
  const button = event.target.closest('[data-profile]');
  if (!button || add.disabled) return;
  username.value = button.dataset.profile;
  form.requestSubmit(add);
});
form.addEventListener('submit', async event => {
  event.preventDefault();
  const name = username.value.trim();
  if (!/^@?[a-z0-9_.]{1,64}$/i.test(name)) return status('Geçerli bir TikTok kullanıcı adı girin.', true);
  const result = await change('entrant', { username: name }, 'Profil sıraya eklendi.');
  if (result && !result.duplicate) addPanel.close();
});
for (const list of [roster, nextRoster]) {
  list.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-add-slot')) void openAddPanel(button);
    if (button.dataset.remove) void change('remove', { username: button.dataset.remove, queue: button.dataset.queue }, 'Profil sıradan çıkarıldı.');
  });
}
reset.addEventListener('click', () => {
  if (state?.phase !== 'lobby' && !state?.champion && !window.confirm('Devam eden turnuva sıfırlansın mı?')) return;
  void change('reset', {}, 'Sıra yeniden açıldı.');
});
giftToggle.addEventListener('change', async () => {
  const enabled = giftToggle.checked;
  let saved = !enabled;
  giftToggle.dataset.saving = 'true';
  giftToggle.disabled = true;
  giftState.textContent = 'Kaydediliyor…';
  showFeedback(giftFeedback, '');
  try {
    const result = await request('tournament/gifts', { enabled });
    saved = result.enabled;
    showFeedback(giftFeedback, saved ? 'Hediye barı açıldı.' : 'Hediye barı kapatıldı.');
  } catch (error) {
    showFeedback(giftFeedback, error.message, true);
  } finally {
    delete giftToggle.dataset.saving;
    renderGiftToggle(saved);
  }
});
for (const action of ['pause', 'resume']) {
  byId('tournament-' + action).addEventListener('click', () => void change(action, {},
    { pause: 'Turnuva duraklatıldı.', resume: 'Turnuva devam ediyor.' }[action]));
}
startButton.addEventListener('click', async () => {
  void sound?.activate?.();
  if (!durationInput.reportValidity()) return;
  const seconds = durationInput.valueAsNumber;
  if (seconds !== (state.matchSeconds ?? 15) && !await change('settings', { matchSeconds: seconds }, 'Maç süresi kaydedildi.')) return;
  await change('start', {}, 'Turnuva başladı.');
});
capacityInput.addEventListener('input', () => { settingsDirty = true; syncControls(); });
durationInput.addEventListener('input', () => { settingsDirty = true; syncControls(); });
for (const button of capacitySteps) {
  button.addEventListener('click', () => {
    const current = Number.isFinite(capacityInput.valueAsNumber) ? capacityInput.valueAsNumber : state.capacity;
    const capacity = Math.round(current) + Number(button.dataset.capacityStep);
    capacityInput.value = String(Math.min(maximumCapacity, Math.max(minimumCapacity, capacity)));
    settingsDirty = true;
    syncControls();
  });
}
chatJoinButton.addEventListener('click', () => {
  const chatJoinOpen = state.chatJoinOpen === false;
  void change('settings', { chatJoinOpen }, chatJoinOpen ? 'Katılım açık.' : 'Katılım kapalı.');
});
holidayButton.addEventListener('click', () => {
  const holidayMode = state?.holidayMode !== true;
  void change('settings', { holidayMode }, holidayMode ? 'Yılbaşı modu açık.' : 'Normal tema açık.');
});
loveButton.addEventListener('click', () => {
  const loveMode = state?.loveMode !== true;
  void change('settings', { loveMode, holidayMode: false }, loveMode ? 'Love modu açık.' : 'Normal tema açık.');
});
askButton.addEventListener('click',()=>{
  const askMode=state?.askMode!==true;
  void change('settings',{askMode,holidayMode:false,loveMode:false},askMode?'Aşk modu açık.':'Normal tema açık.');
});
championsToggle.addEventListener('change', async () => {
  const championsEnabled = championsToggle.checked;
  championsToggle.dataset.saving = '';
  await change('settings', { championsEnabled }, championsEnabled ? 'Şampiyonluk sayımı açıldı.' : 'Şampiyonluk sayımı kapatıldı.',
    (message, error) => showFeedback(byId('tournament-champions-status'), message, error));
  delete championsToggle.dataset.saving;
  if (state) championsToggle.checked = state.championsEnabled === true;
});
for (const editor of standingEditors) {
  editor.querySelector('ul').addEventListener('click', async event => {
    const action = event.target.closest('button')?.dataset.action;
    if (!action) return;
    const username = event.target.closest('[data-username]').dataset.username;
    await change('standings', { list: editor.dataset.standings, username, action },
      action === 'remove' ? 'Profil listeden çıkarıldı.' : 'Sayı güncellendi.',
      (message, error) => showFeedback(editor.querySelector('.tournament-standing-status'), message, error));
    if (document.activeElement !== document.body) return;
    const row = [...editor.querySelectorAll('[data-username]')].find(item => item.dataset.username === username);
    const button = row?.querySelector('button[data-action="' + action + '"]:enabled');
    (button || row?.querySelector('button:enabled') || editor.querySelector('summary')).focus();
  });
}
byId('tournament-settings').addEventListener('submit', async event => {
  event.preventDefault();
  const settings = {};
  if (!capacityInput.disabled) {
    settings.capacity = capacityInput.valueAsNumber;
    settings.matchSeconds = durationInput.valueAsNumber;
  }
  const result = await change('settings', settings, 'Turnuva ayarları kaydedildi.');
  if (result) { settingsDirty = false; render(result.tournament); }
});
byId('tournament-save-gifts').addEventListener('click', async () => {
  try {
    const result = await change('gift-settings', giftPicker.getSettings(), 'Tarafların hediyeleri kaydedildi.',
      (message, error) => showFeedback(giftFeedback, message, error));
    if (result) { giftsDirty = false; giftSignature = ''; render(result.tournament); }
  } catch (error) { showFeedback(giftFeedback, error.message, true); }
});
function bindCopy(source) {
  const { button, field } = source;
  const label = button.textContent;
  let feedback;
  button.addEventListener('click', async () => {
    if (!source.url) return;
    clearTimeout(feedback);
    try {
      await navigator.clipboard.writeText(source.url.href);
      button.textContent = 'Kopyalandı';
    } catch {
      const selection = getSelection();
      const range = document.createRange();
      range.selectNodeContents(field);
      selection.removeAllRanges();
      selection.addRange(range);
      button.textContent = 'Adresi kopyalamak için Ctrl+C';
    }
    feedback = setTimeout(() => { button.textContent = label; }, 1400);
  });
}
for (const source of widgetSources) bindCopy(source);

function syncVolume(level) {
  volumeInput.value = String(level);
  volumeLabel.value = '%' + level;
  sound?.setVolume?.(level);
}

volumeInput.addEventListener('input', () => {
  volumeDraft = volumeInput.valueAsNumber;
  syncVolume(volumeDraft);
});

async function saveVolume() {
  if (volumeSaving || volumeDraft === null) return;
  const level = volumeDraft;
  volumeSaving = true;
  try {
    const result = await request('tournament/settings', { volume: level });
    if (volumeDraft === level) volumeDraft = null;
    render(result.tournament);
  } catch (error) {
    if (volumeDraft === level) {
      volumeDraft = null;
      syncVolume(state?.volume ?? 100);
      status(error.message, true);
    }
  } finally {
    volumeSaving = false;
    if (volumeDraft !== null && volumeDraft !== level) void saveVolume();
  }
}

volumeInput.addEventListener('change', () => { void saveVolume(); });

async function start() {
  const attempt = ++lifecycle;
  stopEvents?.(); clearInterval(metadataTimer);
  sound?.destroy(); sound = mountTournamentSound({ button: byId('tournament-audio'), autoplay: true });
  syncControls();
  void loadMeta();
  metadataTimer = setInterval(loadMeta, 3000);
  try { await request('play-mode', { mode: 'tournament' }); }
  catch (error) { return status(error.message, true); }
  if (attempt !== lifecycle) return;
  const query = '?view=tournament-admin&key=' + encodeURIComponent(key);
  stopEvents = followTournamentState({ streamUrl: './api/events' + query, stateUrl: './api/state' + query, render, window });
  if (addPanel.open) void refreshObservedProfiles();
}
window.addEventListener('pageshow', () => void start());
window.addEventListener('pagehide', () => {
  lifecycle++;
  observedEpoch++; observedRequest = null; clearTimeout(observedTimer);
  stopEvents?.(); clearInterval(metadataTimer); sound?.destroy(); sound = null;
  rosterRemoval.destroy();
});
