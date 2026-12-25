'use strict';
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { createHash } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { createDesktopLive, DATA_ROOT, DEFAULT_MODULES } = require('./desktop-live.cjs');
const { readJson, atomicWrite } = require('./runtime/lib/storage.cjs');
const projectRoot = path.resolve(__dirname, '..');
const isTournament = process.argv.includes('--turnuva') || /^Turnuva\.exe$/i.test(path.basename(process.execPath));
const desktopMode = isTournament ? 'tournament' : 'duel';
const gameName = 'Profil Arenası';
const tournamentRoot = path.join(path.dirname(DATA_ROOT), 'turnuva-user-data');
const gameDataRoot = isTournament ? tournamentRoot : DATA_ROOT;
const otherGameDataRoot = isTournament ? DATA_ROOT : tournamentRoot;
const LOG_PATH = path.join(path.dirname(gameDataRoot), isTournament ? 'turnuva-desktop.log' : 'desktop.log');
const READY_PATH = path.join(gameDataRoot, 'desktop-ready.json');
const QA_ROOT = path.join(path.dirname(gameDataRoot), 'qa');

function claimDesktopLive(username, ownerScope = path.dirname(DATA_ROOT)) {
  // The OS releases the Windows named pipe when the owning game closes.
  if (process.platform !== 'win32') return Promise.resolve(() => {});
  const key = createHash('sha256').update(path.resolve(ownerScope).toLowerCase()).update('\0').update(username).digest('hex');
  const name = '\\\\.\\pipe\\tikmng-desktop-live-' + key;
  return new Promise((resolve, reject) => {
    const lease = net.createServer(connection => connection.destroy());
    lease.once('error', error => error.code === 'EADDRINUSE' ? resolve(null) : reject(error));
    lease.listen(name, () => { lease.unref(); resolve(() => lease.close()); });
  });
}

function widgetWindowOptions(target, baseUrl, openCatalog, mode) {
  if (target === 'https://tikmng.com/widgetlar') {
    openCatalog?.(target);
    return { action: 'deny' };
  }
  let url;
  try { url = new URL(target); } catch { return { action: 'deny' }; }
  const view = url.searchParams.get('view');
  const titles = { profiles:'Profil Arenası · Yayın görünümü', bar:'Profil Arenası · Hediye barı', votes:'Profil Arenası · Sohbet oylaması',
    queue:'Profil Arenası · Katılım sırası', winners:'Profil Arenası · Kazananlar', preview:'Profil Arenası · Birleşik önizleme',
    tournament:'Profil Arenası · Turnuva yayın görünümü', 'tournament-gifts':'Profil Arenası · Hediye barı',
    'tournament-winners':'Profil Arenası · Kazananlar',
    'tournament-leaders':'Profil Arenası · Şampiyonlar', 'tournament-alltime':'Profil Arenası · Kalıcı Şampiyonlar' };
  const tournamentPreview = view === 'tournament' && url.searchParams.get('preview') === '1';
  const arenaPreview = view === 'preview';
  const simulation = arenaPreview && url.searchParams.get('effects') === '1';
  const allowedQuery = tournamentPreview || arenaPreview ? { view, preview: '1' } : { view };
  if (arenaPreview) {
    // Only the app's loopback host may open an admin preview. The rehearsal
    // has no API access; the real preview carries the existing control key.
    if (url.protocol !== 'http:' || !['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)) return { action: 'deny' };
    if (simulation) allowedQuery.effects = '1';
    const key = url.searchParams.get('key');
    if (key && /^[a-zA-Z0-9_-]{1,128}$/.test(key)) allowedQuery.key = key;
    else if (!simulation) return { action: 'deny' };
  }
  if (view === 'winners') {
    if (url.searchParams.has('theme')) {
      const theme = url.searchParams.get('theme');
      if (!['default', 'love', 'holiday', 'ko'].includes(theme)) return { action: 'deny' };
      allowedQuery.theme = theme;
    }
    if (url.searchParams.has('preview')) allowedQuery.preview = '1';
  }
  const queryIsAllowed = Object.keys(allowedQuery).length === [...url.searchParams.keys()].length
    && Object.entries(allowedQuery).every(([name, value]) => url.searchParams.getAll(name).length === 1
      && url.searchParams.get(name) === value);
  if (url.origin !== baseUrl || url.pathname !== '/widget' || url.username || url.password || url.hash
    || !queryIsAllowed || !Object.hasOwn(titles, view)) {
    return { action: 'deny' };
  }
  const standings = ['tournament-winners', 'tournament-leaders', 'tournament-alltime'].includes(view);
  if (mode && (mode === 'tournament') !== (standings || view === 'tournament' || view === 'tournament-gifts')) return { action: 'deny' };
  return { action: 'allow', overrideBrowserWindowOptions: {
    title: simulation ? 'Profil Arenası · Animasyon denemesi'
      : tournamentPreview ? (mode === 'tournament' ? 'Turnuva · Efekt provası' : 'Profil Arenası · Efekt provası')
      : mode === 'tournament' ? titles[view].replace('Profil Arenası · ', 'Turnuva · ') : titles[view],
    width: standings ? 304 : 960,
    height: arenaPreview || view === 'winners' ? 820
      : tournamentPreview || view === 'tournament-leaders' || view === 'tournament-alltime' ? 760
      : view === 'tournament' ? 620 : standings ? 510 : view === 'profiles' ? 660 : 240,
    autoHideMenuBar: true, backgroundColor: '#101014',
    webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true,
      partition: 'profile-arena-widget-' + view, backgroundThrottling: false },
  } };
}

function loadChampions(file) {
  try {
    const stored = readJson(file, 4 * 1024 * 1024);
    if (stored?.schemaVersion === 1 && Array.isArray(stored.entries)) return stored.entries;
  } catch {}
  return [];
}

function saveChampions(file, entries) {
  atomicWrite(file, { schemaVersion: 1, entries });
}

function log(message) {
  try {
    fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
    fs.appendFileSync(LOG_PATH, `${new Date().toISOString()} ${String(message).slice(0, 2000)}\n`);
  } catch { /* A logging failure must not terminate the game. */ }
}

async function recordDesktopReady({ host, live, window }, { dataRoot = gameDataRoot, qaRoot = QA_ROOT, game = desktopMode } = {}) {
  const base = new URL(host.baseUrl), control = new URL(host.controlUrl);
  if (base.protocol !== 'http:' || base.hostname !== '127.0.0.1' || base.username || base.password
    || control.origin !== base.origin || control.username || control.password) {
    throw new Error('Desktop readiness requires local host URLs.');
  }
  const readyPath = path.join(dataRoot, 'desktop-ready.json');
  const ready = { schemaVersion: 1, ready: true, mode: 'desktop', game,
    baseUrl: host.baseUrl, controlUrl: host.controlUrl,
    pid: process.pid, nativeWindowPid: process.pid,
    rendererPid: window.webContents.getOSProcessId(), windowId: window.id,
    readyAt: new Date().toISOString(), live: live.getLiveStatus(), state: host.getBroadcastState(),
    capturePath: null };
  function write() {
    fs.mkdirSync(dataRoot, { recursive: true });
    // The control key is kept only in this app's private local readiness file.
    fs.writeFileSync(readyPath + '.tmp', JSON.stringify(ready, null, 2), { mode: 0o600 });
    fs.renameSync(readyPath + '.tmp', readyPath);
  }
  write();
  try {
    const image = await window.webContents.capturePage();
    fs.mkdirSync(qaRoot, { recursive: true });
    const capturePath = path.join(qaRoot, game === 'tournament' ? 'turnuva-desktop.png' : 'desktop.png');
    fs.writeFileSync(capturePath, image.toPNG());
    ready.capturePath = capturePath;
    ready.capturedAt = new Date().toISOString();
  } catch { ready.captureError = 'Native capture unavailable.'; }
  // Closing the window during capture must not leave a stale ready marker.
  if (!window.isDestroyed()) write();
  else { try { fs.unlinkSync(readyPath); } catch {} }
  return ready;
}

async function runDesktop({ app, BrowserWindow, screen, session, shell, safeStorage }) {
  app.setName('TikMnG ' + gameName);
  fs.mkdirSync(gameDataRoot, { recursive: true });
  fs.mkdirSync(path.join(gameDataRoot, 'session'), { recursive: true });
  app.setPath('userData', gameDataRoot);
  app.setPath('sessionData', path.join(gameDataRoot, 'session'));
  app.setAppUserModelId?.('TikMnG.ProfileArena.Desktop');
  if (!app.requestSingleInstanceLock()) { app.quit(); return null; }
  try { fs.unlinkSync(READY_PATH); } catch { /* Remove only our stale marker. */ }

  process.env.BALLOON_NODE_MODULES = DEFAULT_MODULES;
  process.env.NODE_PATH = [process.env.BALLOON_NODE_MODULES, process.env.NODE_PATH].filter(Boolean).join(path.delimiter);
  require('node:module').Module._initPaths();
  // GUI launchers may have a closed stdout pipe; all host diagnostics go to D:.
  for (const stream of [process.stdout, process.stderr]) stream?.on('error', error => {
    if (error.code !== 'EPIPE') log('Output stream error: ' + error.code);
  });

  let window, live, host, relay, stopping = false;
  const close = async () => {
    if (stopping) return;
    stopping = true;
    try { relay?.close(); } catch (error) { log('HTTPS close: ' + error.message); }
    try { live?.close(); } catch (error) { log('LIVE close: ' + error.message); }
    try { await host?.close(); } catch (error) { log('Server close: ' + error.message); }
    try { fs.unlinkSync(READY_PATH); } catch {}
  };
  app.on('second-instance', () => {
    if (window && !window.isDestroyed()) {
      if (window.isMinimized()) window.restore();
      window.show(); window.focus();
    }
  });
  app.on('before-quit', event => {
    if (!stopping) { event.preventDefault(); void close().finally(() => app.quit()); }
  });
  app.on('window-all-closed', () => app.quit());
  process.once('SIGINT', () => app.quit());
  process.once('SIGTERM', () => app.quit());
  process.on('uncaughtException', error => { log('Uncaught: ' + error.message); app.quit(); });
  process.on('unhandledRejection', error => { log('Unhandled: ' + (error?.message || 'unknown')); app.quit(); });

  try {
    await app.whenReady();
    const { createLauncherServer } = await import(pathToFileURL(path.resolve(__dirname, '../src/server.mjs')).href);
    const { createChatVotes } = await import(pathToFileURL(path.resolve(__dirname, '../src/chat-votes.mjs')).href);
    const configPath = path.join(gameDataRoot, 'settings-v1.json');
    const championsPath = path.join(gameDataRoot, 'alltime-champions-v1.json');
    let settings = { schemaVersion: 1, giftConfig: {}, voteConfig: createChatVotes().snapshot().config };
    const migrateTournament = isTournament && !fs.existsSync(configPath);
    try {
      const source = migrateTournament ? path.join(DATA_ROOT, 'settings-v1.json') : configPath;
      if (fs.statSync(source).size <= 256 * 1024) {
        const saved = JSON.parse(fs.readFileSync(source, 'utf8'));
        if (saved.schemaVersion === 1) {
          if (saved.giftConfig && typeof saved.giftConfig === 'object' && !Array.isArray(saved.giftConfig)) {
            settings.giftConfig = migrateTournament ? {tournamentSettings: saved.giftConfig.tournamentSettings || {}} : saved.giftConfig;
          }
          if (!isTournament) {
            try { settings.voteConfig = createChatVotes(saved.voteConfig || {}).snapshot().config; }
            catch { log('Invalid saved vote settings; defaults used.'); }
          }
        }
      }
    } catch { /* First start or damaged config uses safe defaults. */ }
    function save(key, value) {
      const next = { ...settings, [key]: value };
      fs.writeFileSync(configPath + '.tmp', JSON.stringify(next, null, 2), { mode: 0o600 });
      fs.renameSync(configPath + '.tmp', configPath);
      settings = next;
    }
    if (migrateTournament) save('giftConfig', settings.giftConfig);
    const access = require('./game-access.cjs').gameAccess({root:gameDataRoot, appData:app.getPath('appData'), safeStorage,
      fallbackRoot:isTournament ? DATA_ROOT : undefined});
    live = createDesktopLive({ desktopIndependent:true, claimStandalone:claimDesktopLive,
      signingToken:access.sign, appData: app.getPath('appData'),
      folder: path.join(gameDataRoot, 'portraits'), siblingPortraitFolder: path.join(otherGameDataRoot, 'portraits'),
      portraitContext: { BrowserWindow, session,
      folders: [path.join(app.getPath('appData'), 'mng-tiktok-game/games/tiktok-vs/.avatar-cache'),
        path.join(gameDataRoot, '.avatar-cache')] }, log });
    // Keep the default observation of every chat, including 1/2 votes. The
    // portrait cache works asynchronously; event delivery never waits for HD.
    host = await createLauncherServer({ standaloneDesktop:true, desktopMode, activateLicense:access.activate, ...live, disconnectLive: live.disconnectLive,
      getBroadcastURL(username) {
        const url = relay?.urlFor(username) || '';
        return { url, status: relay?.status().status };
      },
      port: Number((isTournament ? process.env.TURNUVA_PORT : process.env.POST_VS_PORT) || (isTournament ? 44232 : 44235)),
      channel: 'tikmng_preview', autoSelectOwner: false,
      allowSyntheticTest: true, giftConfig: settings.giftConfig, voteConfig: settings.voteConfig,
      alltimeChampions: isTournament ? loadChampions(championsPath) : [],
      saveAlltimeChampions(entries) {
        saveChampions(championsPath, entries);
      },
      onAlltimeSaveError: error => log('Kalıcı şampiyon kaydı: ' + (error.code || error.name)),
      onGiftConfig: value => save('giftConfig', value), onVoteConfig: value => save('voteConfig', value) });
    relay = require('./broadcast-relay.cjs').createBroadcastRelay({appData:app.getPath('appData'),
      serverURL:()=>access.server, getCredentials:access.credentials, dataRoot:gameDataRoot,
      baseUrl:host.baseUrl, controlUrl:host.controlUrl, desktopMode, log});
    if (stopping) { await host.close(); return null; }
    // The local window can load while the Launcher account is being resolved.
    // An explicit connect/disconnect made during discovery takes precedence.
    void live.getInheritedUsername().then(username => {
      if (username && !stopping && live.getLiveStatus().reason === 'idle') return live.connectLive(username);
    }).catch(() => log('Inherited LIVE attach failed.'));
    const area = screen?.getPrimaryDisplay().workAreaSize || { width: 1200, height: 900 };
    window = new BrowserWindow({ title: gameName,
      icon: path.join(projectRoot, 'web', 'brand-logo.png'),
      width: Math.min(isTournament ? 1200 : 1080, area.width), height: Math.min(isTournament ? 900 : 800, area.height),
      minWidth: 780, minHeight: 650,
      resizable: true, minimizable: true, maximizable: true, autoHideMenuBar: true,
      backgroundColor: '#101014', show: false,
      webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true,
        autoplayPolicy: isTournament ? 'document-user-activation-required' : 'no-user-gesture-required',
        partition: isTournament ? 'persist:turnuva-desktop' : 'persist:profile-arena-desktop' } });
    window.removeMenu();
    window.on('page-title-updated', event => event.preventDefault());
    window.webContents.setWindowOpenHandler(({ url }) => widgetWindowOptions(url, host.baseUrl,
      address => { void shell.openExternal(address).catch(error => log('Widget catalog: ' + error.message)); }, desktopMode));
    window.webContents.on('did-create-window', (child, { url }) => {
      child.removeMenu();
      child.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
      child.webContents.on('will-navigate', (event, target) => {
        if (target !== url) event.preventDefault();
      });
    });
    window.webContents.on('will-navigate', (event, url) => {
      try { if (new URL(url).origin !== host.baseUrl) event.preventDefault(); }
      catch { event.preventDefault(); }
    });
    window.once('ready-to-show', () => window.show());
    window.on('closed', () => { window = null; void close().finally(() => app.quit()); });
    await window.loadURL(host.controlUrl);
    await recordDesktopReady({ host, live, window }).catch(error => {
      log('Desktop diagnostic record unavailable: ' + (error.code || error.name));
    });
    log(gameName + ' desktop ready.');
    return { host, live, close, get window() { return window; } };
  } catch (error) { await close(); log('Desktop startup failed: ' + error.message); app.quit(); throw error; }
}

module.exports = { runDesktop, recordDesktopReady, widgetWindowOptions, claimDesktopLive, loadChampions, saveChampions, log };
if (require.main === module || process.versions.electron) {
  void runDesktop(require('electron')).catch(error => { log(error.message); process.exitCode = 1; });
}
