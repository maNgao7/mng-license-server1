'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFile } = require('node:child_process');
const { createRequire } = require('node:module');
const { createActions, validateRules, validateInteractions } = require('./bridge/lib/actions.cjs');
const { createOutgoing } = require('./bridge/lib/outgoing.cjs');
const { loadCatalog, mergeCatalog } = require('./bridge/lib/catalog.cjs');
const { handle } = require('./bridge/lib/sender-profiles.cjs');
const { validateViewerJoin, viewerIsActive, queueChatAction, nativeChatAction } = require('./bridge/lib/viewer-join.cjs');

const DEFAULT_GAME_ROOT = path.basename(__dirname) === 'TikMnGLauncher'
  ? path.dirname(__dirname)
  : path.resolve(__dirname, '../../outputs/carrot-planet-preview-0.1.0/game');
const LAUNCHER_MODULES = path.resolve(__dirname, '../../outputs/launcher-update-8.0.0/launcher/node_modules');
const PRODUCER_URL = 'https://www.tiktok.com/@mangao7tv';
function launcherUsername(env) {
  const value = env.CARROT_LAUNCH_USERNAME || env.MNG_TIKTOK_USER || env.BALLOON_LAUNCH_USERNAME || '';
  const name = String(value).trim().replace(/^@/, '').toLowerCase();
  const sharedOwner = env.MNG_SHARED_LIVE_URL && env.MNG_SHARED_LIVE_TOKEN
    || env.MNG_LIVE_OWNER_URL && env.MNG_LIVE_OWNER_TOKEN
    || env.MNG_FORZA_PUBLISHER_URL && env.MNG_FORZA_PUBLISHER_TOKEN;
  return sharedOwner && /^[a-z0-9_.]{2,32}$/.test(name) ? name : '';
}
const DEFAULT_SETTINGS = path.basename(__dirname) === 'TikMnGLauncher'
  ? path.resolve(__dirname, '../TikMnGAssets/default-actions-v1.json')
  : path.join(__dirname, 'assets/settings/default-actions-v1.json');
const defaults = () => JSON.parse(fs.readFileSync(DEFAULT_SETTINGS, 'utf8'));
function atomic(file, value, io = fs) {
  io.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.' + crypto.randomUUID() + '.tmp';
  let fd;
  try {
    fd = io.openSync(tmp, 'wx', 0o600);
    io.writeFileSync(fd, JSON.stringify(value));
    io.fsyncSync(fd);
    io.closeSync(fd); fd = undefined;
    io.renameSync(tmp, file);
  } finally {
    if (fd !== undefined) io.closeSync(fd);
    if (io.existsSync(tmp)) io.unlinkSync(tmp);
  }
}
function checkedAction(action, amount) {
  validateRules([{ giftId: '1', action, amount }]);
  if (action.endsWith('_tool') && amount > 11) throw new Error('En fazla 11 kademe seçebilirsin.');
  return { action, amount };
}
function normalizeSettings(next) {
  if (!next || typeof next !== 'object') throw new Error('Eylem ayarları geçersiz.');
  const retainedRules = Array.isArray(next.rules) ? next.rules.filter(r => !['sell','show_remaining','machine'].includes(r?.action)).map(r=>r.action==='helper'?{...r,action:'helper_timed',amount:30}:r) : next.rules;
  const rules = [...validateRules(retainedRules).values()];
  const retainedInteractions = structuredClone(next.interactions);
  for (const key of ['like','follow']) if (['sell','show_remaining'].includes(retainedInteractions?.[key]?.action)) retainedInteractions[key] = { ...retainedInteractions[key], enabled:false, action:'plant', amount:1 };
  for (const key of ['like','follow']) if (retainedInteractions?.[key]?.action==='helper') retainedInteractions[key] = { ...retainedInteractions[key],action:'helper_timed',amount:30 };

  const interactions = validateInteractions(retainedInteractions);
  for (const rule of [...rules, interactions.like, interactions.follow]) checkedAction(rule.action, rule.amount);
  const viewerJoin = validateViewerJoin(next.viewerJoin);
  return { schema: 1, rules, interactions, viewerJoin };
}
function createSettingsStore(file, { write = atomic, configure = () => {} } = {}) {
  let current = normalizeSettings(defaults());
  return {
    get current() { return structuredClone(current); },
    load() {
      if (fs.existsSync(file)) {
        const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
        if (saved.schema !== 1) throw new Error('Ayar sürümü desteklenmiyor.');
        const next = normalizeSettings(saved);
        configure(next.rules, next.interactions, next.viewerJoin); current = next;
      } else {
        const next = normalizeSettings(defaults());
        // Seed once, before the native menu opens. Existing files (including
        // a deliberately empty rule list) always remain the user's choice.
        write(file, next);
        configure(next.rules, next.interactions, next.viewerJoin); current = next;
      }
      return this.current;
    },
    save(value) {
      const next = normalizeSettings(value);
      // A failed write must never activate settings the user could not save.
      write(file, next);
      configure(next.rules, next.interactions, next.viewerJoin); current = next;
      return this.current;
    }
  };
}
function configureDependencies(env = process.env, modules = LAUNCHER_MODULES) {
  if (env.BALLOON_NODE_MODULES) return env.BALLOON_NODE_MODULES;
  const resolver = createRequire(path.join(modules, '__carrot_resolver.cjs'));
  // Resolve only; never import launcher, SDK, credentials or account state.
  for (const dependency of ['tiktok-live-connector', 'ws']) resolver.resolve(dependency);
  env.BALLOON_NODE_MODULES = modules;
  return modules;
}
function windowsPath(value) {
  return path.win32.normalize(value.replace(/^\\\\\?\\/, '')).toLowerCase();
}
function matchingProcesses(rows, executable) {
  if (!Array.isArray(rows)) throw new Error('Oyun süreçleri doğrulanamadı.');
  const target = windowsPath(executable), matches = [];
  for (const row of rows) {
    if (!row || !Number.isSafeInteger(row.ProcessId) || row.ProcessId < 1
      || typeof row.ExecutablePath !== 'string' || !path.win32.isAbsolute(row.ExecutablePath))
      throw new Error('Bir Game.exe süreç yolu okunamadı; ikinci kopya açılmadı.');
    if (windowsPath(row.ExecutablePath) === target) matches.push(row.ProcessId);
  }
  return matches;
}
async function readGameProcesses({ run = execFile, env = process.env } = {}) {
  // Fixed read-only script. User paths never become PowerShell source.
  const script = "$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false); $rows=@(Get-CimInstance Win32_Process -Filter \"Name = 'Game.exe'\" -ErrorAction Stop | Select-Object ProcessId,ExecutablePath); ConvertTo-Json -InputObject $rows -Compress";
  const shell = path.win32.join(env.SystemRoot || 'C:\\Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe');
  return new Promise((resolve, reject) => run(shell,
    ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
    { windowsHide: true, timeout: 5000, maxBuffer: 1048576, encoding: 'utf8' }, (error, stdout) => {
      if (error) return reject(new Error('Oyun süreçleri okunamadı; güvenlik için ikinci kopya açılmadı.'));
      try {
        const rows = JSON.parse(stdout.replace(/^\uFEFF/, '').trim());
        if (!Array.isArray(rows)) throw new Error();
        resolve(rows);
      } catch { reject(new Error('Oyun süreç yanıtı doğrulanamadı; ikinci kopya açılmadı.')); }
    }));
}
async function ensureGame({ executable, gameRoot, dataRoot, platform = process.platform,
  readProcesses = readGameProcesses, start = spawn }) {
  if (platform === 'win32') {
    const pids = matchingProcesses(await readProcesses(), executable);
    if (pids.length) return { attached: true, pids };
  }
  const child = start(executable, ['-force-d3d11', '-screen-fullscreen', '0', '-screen-width', '1280', '-screen-height', '720',
    '-logFile', path.join(gameRoot, 'carrot-player.log')],
  { cwd: gameRoot, env: { ...process.env, CARROT_USER_DATA: dataRoot }, stdio: 'ignore' });
  return { attached: false, child };
}

function runDesktop({ app, BrowserWindow, ipcMain, nativeImage, shell }, effects = {}) {
  app.setName('TikMnG Carrot Planet');
  app.setPath('userData', path.join(app.getPath('appData'),'TikMnG','CarrotPlanet','launcher-v1'));
  if (!app.requestSingleInstanceLock()) { app.quit(); return; }
  const env = effects.env || process.env;
  const gameRoot = path.resolve(env.CARROT_GAME_ROOT || DEFAULT_GAME_ROOT);
  const executable = path.join(gameRoot, 'Game.exe'), io = path.join(gameRoot, 'control');
  const dataRoot = env.CARROT_USER_DATA ? path.resolve(env.CARROT_USER_DATA) : path.join(app.getPath('appData'), 'TikMnG', 'CarrotPlanet', 'million-v3-r140-dense');
  let selectedUsername = launcherUsername(env);
  const portraitCache = nativeImage ? require('./bridge/lib/portraits.cjs')
    .createPortraitCache(path.join(io, 'portraits'), nativeImage, effects.loadPortrait) : null;
  const actions = createActions({ onPortrait: (key, sources) => portraitCache?.observe(key, sources),
    isViewerActive(username) {
      try {
        const file = path.join(io, 'state.json');
        if (fs.statSync(file).size > 1048576) return false;
        return viewerIsActive(JSON.parse(fs.readFileSync(file, 'utf8')), username);
      } catch { return false; } // Native membership also arbitrates missing/partial/stale snapshots.
    } });
  const store = createSettingsStore(path.join(dataRoot, 'tikmng-actions-v1.json'), {
    configure: (rules, interactions, viewerJoin) => actions.configure(rules, interactions, viewerJoin)
  });
  let panel, timer, monitor, busy = false, checking = false, stopping = false, live, connectionRequest = 0;
  let local = { entries: [], icon: () => '' }, gifts = [], catalogError = '';
  let status = { status: 'disconnected', message: 'Yayın: bağlantı kapalı.' };
  let launcher = { ready: false, message: 'Oyun kontrol ediliyor…' };
  const outgoing = createOutgoing(path.join(dataRoot, 'tikmng-outgoing-v1.json'), {
    write: effects.writePending || atomic,
    snapshotState: () => actions.snapshot(), restoreState: value => actions.restore(value), stateVersion: () => actions.revision,
    send: a => command(nativeChatAction(a), a.amount, '', a.id, a, true)
  });
  let outgoingError = false;
  const state = () => ({ settings: store.current, gifts, status, launcher, catalogError, pendingActions: outgoing.count });
  function sendState() { if (panel && !panel.isDestroyed()) panel.webContents.send('carrot:state', state()); }
  function publishCatalog() { atomic(path.join(io,'gift-catalog.json'),gifts.map(g=>({id:g.id,name:g.name,coins:g.coins??0}))); }
  function publishStatus(value) {
    status = { status: value.status, username: value.username || selectedUsername,
      roomId: value.roomId ?? (value.status === status.status ? status.roomId || '' : ''),
      message: ('Yayın: ' + String(value.message || value.status)).slice(0, 512) };
    try { atomic(path.join(io, 'bridge-status.json'), status); }
    catch (error) { launcher = { ...launcher, message: 'Durum dosyası yazılamadı: ' + error.message }; }
    sendState();
  }
  function command(action, amount, text = '', id = 'manual-' + crypto.randomUUID(), details = {}, canWait = false) {
    if (!launcher.ready) {
      if (canWait) return false;
      throw new Error('Oyun hazır değil; eylem gönderilmedi.');
    }
    const inbox = path.join(io, 'inbox');
    if (fs.readdirSync(inbox).filter(x => x.endsWith('.json')).length >= 128) {
      if (canWait) return false;
      throw new Error('Oyun eylem kuyruğu dolu; bekleyen eylemlerin tamamlanmasını bekle.');
    }
    const { sender, presentation } = details;
    const avatar = sender?.portraitKey
      ? portraitCache?.getFor(sender.portraitKey, [...actions.portraitSources(sender.portraitKey),
        { url: sender.avatarUrl, rank: sender.avatarRank || 1 }])
      : portraitCache?.get(sender?.avatarUrl);
    (effects.writeInbox || atomic)(path.join(inbox, crypto.createHash('sha256').update(id).digest('hex') + '.json'),
      { Id: id, Action: action, Amount: amount, Text: text,
        ...(action === 'viewer_join' ? { IssuedAtMs: details.joinIssuedAtMs } : {}),
        Sender: String(sender?.nickname || sender?.username || '').slice(0, 96),
        SenderHandle: handle(sender?.username),
        Source: ['like', 'gift', 'follow', 'chat'].includes(presentation?.source) ? presentation.source : '',
        TriggerCount: Number.isSafeInteger(presentation?.triggerCount) && presentation.triggerCount > 0 ? presentation.triggerCount : 0,
        GiftName: String(presentation?.giftName || '').slice(0, 96),
        GiftId: /^\d{1,20}$/.test(String(presentation?.giftId || '')) ? String(presentation.giftId) : '',
        Avatar: avatar || '',
        Triggers: Number.isSafeInteger(presentation?.actionCount) ? presentation.actionCount : 1,
        GiftCount: Number.isSafeInteger(presentation?.giftCount) ? presentation.giftCount : 1 });
  }
  function openPanel() {
    if (launcher.ready) command('open_panel',1);
  }
  function allowed(event) { if (!panel || event.sender !== panel.webContents) throw new Error('Geçersiz pencere.'); }
  ipcMain.handle('carrot:state:get', event => { allowed(event); return state(); });
  ipcMain.handle('carrot:icon', (event, id) => { allowed(event); return local.icon(id); });
  async function connect(name) { outgoing.save(); await live.start(name); }
  ipcMain.handle('carrot:connect', async (event, name) => { allowed(event); await connect(name); return true; });
  ipcMain.handle('carrot:disconnect', event => { allowed(event); live.stop(); return true; });
  ipcMain.handle('carrot:close', event => { allowed(event); panel.close(); return true; });
  ipcMain.handle('carrot:save', (event, next) => { allowed(event); const saved = store.save(next); sendState(); return saved; });
  ipcMain.handle('carrot:test', (event, value) => {
    allowed(event); const action = checkedAction(value?.action, value?.amount);
    command(action.action, action.amount); return true;
  });
  function deliver(fn) {
    try { outgoing.accept(fn); flushOutgoing(); }
    catch (error) { outgoingFailure(error); }
  }
  function outgoingFailure(error) {
    outgoingError = true; live?.stop();
    publishStatus({ status: 'error', message: error.message });
  }
  function flushOutgoing() {
    outgoing.flush();
    if (outgoingError) {
      outgoingError = false;
      publishStatus({ status: 'disconnected', message: 'Bekleyen eylemler kaydedildi ve teslim sırası sürdürülüyor. Yayına yeniden bağlanabilirsiniz.' });
    }
  }
  async function drain() {
    if (busy || stopping) return;
    busy = true;
    const pendingConnections = [];
    try {
      try { flushOutgoing(); } catch (error) { outgoingFailure(error); }
      for (const name of fs.readdirSync(path.join(io, 'outbox')).filter(n => /^\d{12}\.json$/.test(n)).sort()) {
        if (stopping) break;
        const file = path.join(io, 'outbox', name);
        if (fs.statSync(file).size > 16384) throw new Error('Geçersiz oyun komutu.');
        const request = JSON.parse(fs.readFileSync(file, 'utf8'));
        fs.unlinkSync(file);
        if (request.Action === 'open_rules') openPanel();
        else if (request.Action === 'reload_rules') { store.load(); publishStatus({status:status.status,message:'Hediye eylemleri kaydedildi.'}); }
        else if (request.Action === 'disconnect') { connectionRequest++; live.stop(); }
        else if (request.Action === 'connect') {
          selectedUsername = String(request.Text || '').trim().replace(/^@/, '').toLowerCase();
          const run = ++connectionRequest;
          pendingConnections.push(connect(selectedUsername).catch(error => {
            if (!stopping && run === connectionRequest) publishStatus({ status: 'error', message: error.message });
          }));
        }
        else if (request.Action === 'download_gift_poster') {
          try {
            require('./bridge/lib/poster.cjs').exportGiftPoster(
              path.join(gameRoot, 'TikMnGAssets', 'presentation', 'gift-guide.png'), app.getPath('downloads'));
            publishStatus({ status: status.status, message: "Hediye görseli İndirilenler klasörüne kaydedildi." });
          } catch (error) { publishStatus({ status: status.status, message: 'Hediye görseli kaydedilemedi: ' + error.message }); }
        }
        else if (request.Action === 'open_producer') {
          const openExternal = effects.openExternal || (shell && shell.openExternal.bind(shell));
          if (!openExternal) throw new Error('Yapımcı sayfası açılamadı.');
          await openExternal(PRODUCER_URL);
        }
      }
    } catch (error) { publishStatus({ status: 'error', message: error.message }); }
    finally { busy = false; }
    // A slow SDK/shared-owner handshake must not lock out a later native
    // disconnect or account replacement. Callers can still await this drain.
    await Promise.all(pendingConnections);
  }
  app.on('second-instance', openPanel);
  app.on('activate', openPanel);
  app.on('window-all-closed', () => {});
  app.on('before-quit', event => {
    try { outgoing.save(); }
    catch (error) {
      outgoingFailure(error);
      if (outgoing.unsaved) { event?.preventDefault(); return; }
    }
    stopping = true; clearInterval(timer); clearInterval(monitor); live?.close();
    publishStatus({ status: 'disconnected', message: 'Bağlantı kapatıldı.' });
    try { atomic(path.join(io,'panel-state.json'),{open:false}); } catch {}
  });
  const ready = app.whenReady().then(async () => {
    fs.mkdirSync(dataRoot, { recursive: true });
    for (const folder of ['inbox', 'outbox']) fs.mkdirSync(path.join(io, folder), { recursive: true });
    publishStatus({ status: 'disconnected', message: 'Bağlantı kapalı.' });
    try { store.load(); } catch {
      actions.configure([], {}, { enabled: false, seconds: 60 });
      publishStatus({ status: 'error', message: 'Kayıtlı eylemler okunamadı; eylemler devre dışı.' });
    }
    try { outgoing.load(); } catch (error) { outgoingFailure(error); }
    try {
      const installedCatalog = path.join(gameRoot, 'TikMnGAssets', 'gifts.json');
      local = loadCatalog(fs.existsSync(installedCatalog) ? installedCatalog : undefined);
      gifts = mergeCatalog(local.entries, []);
    }
    catch (error) { catalogError = 'Yerel hediye kataloğu okunamadı: ' + error.message; }
    // Existing bridge owns the sole LIVE session/subscription.
    try { configureDependencies(env); } catch { /* Shared-owner sessions need no direct SDK. */ }
    const factory = effects.createLive || require('./bridge/lib/live.cjs').createLive;
    live = factory({ env, onStatus(value) { if (stopping) return; if (value.status === 'connected') actions.confirmRoom(value); publishStatus(outgoing.error ? { status: 'error', message: outgoing.error } : value); },
      onGifts(value) { gifts = mergeCatalog(local.entries, value); publishCatalog(); sendState(); },
      onGift(payload, context) { deliver(() => actions.ingest(payload, context)); },
      onLike(payload, context) { deliver(() => actions.ingestInteraction('like', payload, context)); },
      onFollow(payload, context) { deliver(() => actions.ingestInteraction('follow', payload, context)); },
      onChat(payload, context) {
        const accept = actions.prepareChat(payload, context);
        if (accept) deliver(() => queueChatAction(accept()));
      } });
    try {
      const game = await (effects.ensureGame || ensureGame)({ executable, gameRoot, dataRoot });
      if (stopping) return;
      launcher = { ready: true, message: game.attached ? 'Açık oyuna bağlandı · ikinci kopya açılmadı.' : 'Oyun açıldı · B ile yayın ve eylemler.' };
      if (game.child) {
        game.child.once('error', error => { launcher = { ready: false, message: 'Oyun açılamadı: ' + error.message }; sendState(); openPanel(); });
        game.child.once('exit', () => { launcher.ready = false; app.quit(); });
      } else {
        monitor = setInterval(async () => {
          if (checking || stopping) return;
          checking = true;
          try { if (!matchingProcesses(await readGameProcesses(), executable).length) app.quit(); }
          catch (error) { launcher = { ...launcher, message: error.message }; sendState(); }
          finally { checking = false; }
        }, 2500);
      }
    } catch (error) { launcher = { ready: false, message: error.message }; openPanel(); }
    timer = setInterval(() => { if (!stopping) { try { atomic(path.join(io, 'bridge-ready.json'), {at:Date.now()}); } catch {} } drain(); }, 150);
    sendState();
    if (gifts.length) publishCatalog();
    if (catalogError) openPanel();
    try { flushOutgoing(); } catch (error) { outgoingFailure(error); }
    if (selectedUsername && launcher.ready && !outgoing.error) await connect(selectedUsername);
  }).catch(error => { launcher = { ready: false, message: 'Başlatıcı hatası: ' + error.message }; openPanel(); });
  return { ready, state, drain };
}
module.exports = { atomic, checkedAction, normalizeSettings, createSettingsStore, DEFAULT_SETTINGS, configureDependencies,
  windowsPath, matchingProcesses, readGameProcesses, ensureGame, runDesktop, LAUNCHER_MODULES, launcherUsername, PRODUCER_URL };
if (process.versions.electron && process.type === 'browser') {
  try { runDesktop(require('electron')); }
  catch(error) { fs.appendFileSync(path.join(process.env.CARROT_GAME_ROOT || DEFAULT_GAME_ROOT,'carrot-desktop.log'),new Date().toISOString()+' '+error.stack+'\n'); throw error; }
}

