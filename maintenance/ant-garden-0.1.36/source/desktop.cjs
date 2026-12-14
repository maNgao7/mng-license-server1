// Adapted from apps/carrot-planet/desktop.cjs; headless native-menu owner.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFile } = require('node:child_process');
const { createActions, validateRules, validateInteractions, helperLevel } = require('./bridge/lib/actions.cjs');
const { createOutgoing } = require('./bridge/lib/outgoing.cjs');
const { loadPickerCatalog, mergeCatalog } = require('./bridge/lib/catalog.cjs');
const { handle } = require('./bridge/lib/sender-profiles.cjs');
const { queueChatAction, nativeChatAction } = require('./bridge/lib/viewer-join.cjs');
const DEFAULT_GAME_ROOT = path.basename(__dirname).toLowerCase() === 'tikmnglauncher'
  ? path.dirname(__dirname) : path.resolve(__dirname, '../game');
const DEFAULT_SETTINGS = fs.existsSync(path.join(__dirname, 'assets/settings/default-actions-v1.json'))
  ? path.join(__dirname, 'assets/settings/default-actions-v1.json')
  : path.resolve(__dirname, '../TikMnGAssets/default-actions-v1.json');
const defaults = () => JSON.parse(fs.readFileSync(DEFAULT_SETTINGS, 'utf8'));
const DEFAULT_GIFT_VISUAL = path.join(__dirname, 'assets', 'KARINCA-1797266623042.png');
async function saveGiftVisual({ app, dialog, source = DEFAULT_GIFT_VISUAL }) {
  if (!dialog?.showSaveDialog) throw new Error('Hediye görseli kaydetme penceresi açılamadı.');
  if (!fs.existsSync(source)) throw new Error('Paketli hediye görseli bulunamadı.');
  const result = await dialog.showSaveDialog({
    title: 'Hediye Görselini Kaydet', buttonLabel: 'Kaydet',
    defaultPath: path.join(app.getPath('downloads'), 'Karinca-Bahcesi-Hediye-Gorseli.png'),
    filters: [{ name: 'PNG görseli', extensions: ['png'] }],
    properties: ['showOverwriteConfirmation']
  });
  if (result.canceled || !result.filePath) return { status: 'cancelled', message: 'Hediye görselini kaydetme iptal edildi.' };
  const filePath = path.extname(result.filePath) ? result.filePath : result.filePath + '.png';
  if (path.extname(filePath).toLowerCase() !== '.png') throw new Error('PNG uzantılı bir dosya adı seçin.');
  try {
    // Preserve the supplied PNG bytes; an existing file is never replaced.
    fs.copyFileSync(source, filePath, fs.constants.COPYFILE_EXCL);
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error('Bu dosya zaten var. Başka bir dosya adı seçin.');
    throw new Error('Hediye görseli kaydedilemedi: ' + error.message);
  }
  return { status: 'saved', message: 'Hediye görseli kaydedildi.', filePath };
}
function launcherUsername(env) {
  const name = String(env.ANT_LAUNCH_USERNAME || env.MNG_TIKTOK_USER || '').trim().replace(/^@/, '').toLowerCase();
  const owner = env.MNG_SHARED_LIVE_URL && env.MNG_SHARED_LIVE_TOKEN
    || env.MNG_LIVE_OWNER_URL && env.MNG_LIVE_OWNER_TOKEN
    || env.MNG_FORZA_PUBLISHER_URL && env.MNG_FORZA_PUBLISHER_TOKEN;
  return owner && /^[a-z0-9_.]{2,32}$/.test(name) ? name : '';
}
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
function checkedAction(action, amount, level) {
  validateRules([{ giftId: '1', action, amount, level }]);
  const selectedLevel = helperLevel(action, level);
  return { action, amount, ...(selectedLevel === undefined ? {} : { level: selectedLevel }) };
}
function normalizeSettings(next) {
  if (!next || typeof next !== 'object' || Array.isArray(next) || next.schema !== 1)
    throw new Error('Eylem ayar sürümü geçersiz.');
  return { schema: 1, rules: [...validateRules(next.rules).values()],
    interactions: validateInteractions(next.interactions) };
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
        configure(next.rules, next.interactions, undefined); current = next;
      } else {
        const next = normalizeSettings(defaults());
        // Seed once, before the native menu opens. Existing files (including
        // a deliberately empty rule list) always remain the user's choice.
        write(file, next);
        configure(next.rules, next.interactions, undefined); current = next;
      }
      return this.current;
    },
    save(value) {
      const next = normalizeSettings(value);
      // A failed write must never activate settings the user could not save.
      write(file, next);
      configure(next.rules, next.interactions, undefined); current = next;
      return this.current;
    }
  };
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
      throw new Error('Bir Summer For Ant.exe süreç yolu okunamadı; ikinci kopya açılmadı.');
    if (windowsPath(row.ExecutablePath) === target) matches.push(row.ProcessId);
  }
  return matches;
}
async function readGameProcesses({ run = execFile, env = process.env } = {}) {
  // Fixed read-only script. User paths never become PowerShell source.
  const script = "$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false); $rows=@(Get-CimInstance Win32_Process -Filter \"Name = 'Summer For Ant.exe'\" -ErrorAction Stop | Select-Object ProcessId,ExecutablePath); ConvertTo-Json -InputObject $rows -Compress";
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
  const child = start(executable, ['-force-d3d11', '-screen-fullscreen', '0',
    '-logFile', path.join(gameRoot, 'ant-player.log')],
  { cwd: gameRoot, env: { ...process.env, ANT_USER_DATA: dataRoot }, stdio: 'ignore' });
  return { attached: false, child };
}

function runDesktop({ app, nativeImage, dialog }, effects = {}) {
  const env = effects.env || process.env;
  const gameRoot = path.resolve(env.ANT_GAME_ROOT || DEFAULT_GAME_ROOT);
  const dataRoot = path.resolve(env.ANT_USER_DATA || path.join(app.getPath('appData'), 'TikMnG', 'AntGarden', 'v1'));
  app.setName('TikMnG Summer For Ant');
  app.setPath('userData', path.join(dataRoot, 'launcher-v1'));
  if (!app.requestSingleInstanceLock()) { app.quit(); return; }
  const io = path.resolve(env.ANT_CONTROL_ROOT || path.join(gameRoot, 'control')), executable = path.join(gameRoot, 'Summer For Ant.exe');
  const interval = effects.setInterval || setInterval, clear = effects.clearInterval || clearInterval;
  const portraits = nativeImage ? require('./bridge/lib/portraits.cjs')
    .createPortraitCache(path.join(io, 'portraits'), nativeImage, effects.loadPortrait) : null;
  const actions = createActions({ onPortrait: (key, sources) => portraits?.observe(key, sources),
    isPortraitTracked: key => portraits?.has(key) === true,
    isViewerActive(username) { try { const state=JSON.parse(fs.readFileSync(path.join(io,'state.json'),'utf8'));
      return state.helperState?.some(h=>h.username===username&&h.seconds>0) === true;
    } catch { return false; } },
  });
  const settingsFile = path.join(dataRoot, 'tikmng-actions-v1.json');
  const store = createSettingsStore(settingsFile, { write: effects.writeSettings || atomic,
    configure: (rules, interactions) => actions.configure(rules, interactions) });
  let selectedUsername = launcherUsername(env), live, liveOptions, liveFactory, liveEnvironment=env, handoffId='', timer, monitor;
  let busy = false, checking = false, stopping = false, gameStarted = false, outgoingError = false, connectionRequest = 0;
  let status = { status: 'disconnected', username: selectedUsername, roomId: '', message: 'Yayın: bağlantı kapalı.' };
  let launcher = { ready: false, message: 'Oyun kontrol ediliyor…' };
  let gifts = [], catalogError = '', settingsError = '', lastCommand = null, menuSignature = '';
  let giftVisual = null;
  const outgoing = createOutgoing(path.join(dataRoot, 'tikmng-outgoing-v1.json'), {
    write: effects.writePending || atomic,
    snapshotState: () => actions.snapshot(), restoreState: value => actions.restore(value), stateVersion: () => actions.revision,
    send: action => command(action), onAccepted: action => preparePortrait(action)
  });
  const state = () => ({ schema: 1, settings: store.current, gifts, status, launcher,
    catalogError, settingsError, pendingActions: outgoing.count, outgoingError: outgoing.error, lastCommand, giftVisual });
  function publishMenu() {
    const value = state(), signature = JSON.stringify(value);
    if (signature === menuSignature) return;
    atomic(path.join(io, 'menu-state.json'), value);
    menuSignature = signature;
  }
  function publishStatus(value) {
    status = { status: value.status, username: value.username || selectedUsername,
      roomId: value.roomId ?? (value.status === status.status ? status.roomId || '' : ''),
      message: ('Yayın: ' + String(value.message || value.status)).slice(0, 512) };
    atomic(path.join(io, 'bridge-status.json'), status);
    publishMenu();
  }
  function preparePortrait({ sender }) {
    try {
      const verified = sender?.portraitKey ? actions.portraitSources(sender.portraitKey) : [];
      return sender?.portraitKey
        ? portraits?.getFor(sender.portraitKey, [...verified,
          { url: sender.avatarUrl, rank: sender.avatarRank || 1 }], { fallback: !verified.length }) : portraits?.get(sender?.avatarUrl);
    } catch {
      // A portrait disk failure never consumes or delays the accepted action.
      return /^[a-f0-9]{64}$/.test(sender?.portraitKey || '') ? sender.portraitKey : '';
    }
  }
  function command(action) {
    if (!launcher.ready) return false;
    const inbox = path.join(io, 'inbox');
    if (fs.readdirSync(inbox).filter(name => name.endsWith('.json')).length >= 128) return false;
    const { sender, presentation } = action;
    const avatar = preparePortrait(action), level = helperLevel(action.action, action.level);
    (effects.writeInbox || atomic)(path.join(inbox, crypto.createHash('sha256').update(action.id).digest('hex') + '.json'), {
      Id: action.id, Action: nativeChatAction(action), Amount: action.amount, Text: '',
      ...(level === undefined ? {} : { Level: level }),
      IssuedAtMs: action.joinIssuedAtMs || 0,
      Sender: String(sender?.nickname || sender?.username || '').slice(0, 96), SenderHandle: handle(sender?.username),
      Source: ['like', 'gift', 'follow', 'chat'].includes(presentation?.source) ? presentation.source : '',
      TriggerCount: Number.isSafeInteger(presentation?.triggerCount) && presentation.triggerCount > 0 ? presentation.triggerCount : 0,
      GiftName: String(presentation?.giftName || '').slice(0, 96),
      GiftId: /^\d{1,20}$/.test(String(presentation?.giftId || '')) ? String(presentation.giftId) : '',
      Avatar: avatar || '', Triggers: presentation?.actionCount || 1, GiftCount: presentation?.giftCount || 1
    });
  }
  function outgoingFailure(error) {
    outgoingError = true; live?.stop();
    publishStatus({ status: 'error', message: error.message });
  }
  function flushOutgoing() {
    outgoing.flush();
    if (outgoingError) {
      outgoingError = false;
      publishStatus({ status: 'disconnected', message: 'Bekleyen eylemler korundu; yayına yeniden bağlanabilirsiniz.' });
    }
  }
  function deliver(normalize) {
    try { outgoing.accept(normalize); flushOutgoing(); publishMenu(); }
    catch (error) { outgoingFailure(error); }
  }
  function refreshReadiness() {
    if (!gameStarted) return;
    try {
      const file = path.join(io, 'state.json'), stat = fs.statSync(file);
      if (stat.size > 1048576 || Date.now() - stat.mtimeMs > 10000) throw new Error('Native oyun durumu bekleniyor.');
      const native = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (native.ready !== true && native.Ready !== true) throw new Error(native.error || native.Error || 'Native oyun hazırlanıyor.');
      launcher = { ready: true, message: 'Oyun hazır · B ile yayın ve eylemler.' };
    } catch (error) { launcher = { ready: false, message: String(error.message).slice(0, 512) }; }
  }
  async function connect(name) {
    outgoing.save();
    selectedUsername = require('./bridge/lib/live.cjs').username(name);
    await live.start(selectedUsername);
  }
  async function drain() {
    if (busy || stopping) return;
    busy = true;
    const pendingConnections = [];
    try {
      refreshReadiness();
      try { flushOutgoing(); } catch (error) { outgoingFailure(error); }
      const handoffFile=path.join(io,'owner-handoff.request.json');
      if(fs.existsSync(handoffFile)){
        let request;
        try{
          if(fs.statSync(handoffFile).size>4096)throw Error('Yayın devralma isteği çok büyük.');
          request=JSON.parse(fs.readFileSync(handoffFile,'utf8'));
          const next=require('./bridge/lib/owner-handoff.cjs').validateHandoff(request);
          if(handoffId!==next.id){
            outgoing.save();connectionRequest++;live.close();
            liveEnvironment=require('./bridge/lib/owner-handoff.cjs').ownerEnvironment(liveEnvironment,next.owner);
            selectedUsername=next.username;
            live=liveFactory({...liveOptions,env:liveEnvironment});handoffId=next.id;
            if(selectedUsername)pendingConnections.push(connect(selectedUsername).catch(()=>publishStatus({status:'error',message:'Ortak yayın bağlantısı kurulamadı; B panelinden yeniden bağlanabilirsiniz.'})));
          }
          atomic(path.join(io,'owner-handoff.result.json'),{id:next.id,accepted:true,at:Date.now()});
        }catch{
          atomic(path.join(io,'owner-handoff.result.json'),{id:/^[a-f0-9-]{36}$/.test(request?.id||'')?request.id:'',accepted:false,at:Date.now(),message:'Yayın devralma isteği kabul edilmedi.'});
        }
        fs.unlinkSync(handoffFile);
      }
      // Carrot's original outbox is retained. ui-inbox is a native-UI alias;
      // neither directory is the bridge->game inbox.
      for (const folder of ['outbox', 'ui-inbox']) {
        const root = path.join(io, folder);
        const names = fs.readdirSync(root).filter(name => /^[a-zA-Z0-9_-]{1,128}\.json$/.test(name)).sort();
        for (const name of names.slice(0, 32)) {
          if (stopping) break;
          const file = path.join(root, name);
          let request, valid = false;
          try {
            if (fs.statSync(file).size > 65536) throw new Error('Oyun komutu çok büyük.');
            request = JSON.parse(fs.readFileSync(file, 'utf8'));
            if (!request || typeof request !== 'object' || Array.isArray(request)) throw new Error('Geçersiz oyun komutu.');
            const op = request.Action;
            if (op === 'reload_rules') { store.load(); settingsError = ''; }
            else if (op === 'save_rules') {
              store.save(request.Settings ?? JSON.parse(request.Text)); settingsError = '';
            } else if (op === 'connect') {
              const run = ++connectionRequest;
              const connection = connect(request.Text);
              pendingConnections.push(connection.catch(error => {
                if (!stopping && run === connectionRequest) publishStatus({ status: 'error', message: error.message });
              }));
            } else if (op === 'disconnect') { connectionRequest++; live.stop(); }
            else if (op === 'save_gift_visual') {
              const id = String(request.Id || name).slice(0, 128);
              if (giftVisual?.id !== id) {
                if (giftVisual?.status === 'saving') throw new Error('Hediye görseli için kaydetme penceresi zaten açık.');
                giftVisual = { id, status: 'saving', message: 'Kaydetme konumunu seçin…' };
                // Do not await a user's dialog inside the command poll: LIVE,
                // disconnect and readiness processing must keep running.
                void Promise.resolve().then(() => saveGiftVisual({ app, dialog })).then(result => {
                  giftVisual = { id, ...result };
                }, error => {
                  giftVisual = { id, status: 'error', message: String(error.message).slice(0, 512) };
                }).then(() => { if (!stopping) publishMenu(); }).catch(error => {
                  // The regular poll retries publication; keep the disk error visible.
                  console.error('Hediye görseli sonucu yazılamadı:', error.message);
                });
              }
            }
            else if (op === 'test_action') {
              const action = checkedAction(request.TestAction || request.Text, request.Amount, request.Level ?? undefined);
              const id = crypto.createHash('sha256').update('ant-ui:' + String(request.Id || folder + '/' + name)).digest('hex');
              outgoing.accept(() => ({ type: 'action', id, ...action }));
              flushOutgoing();
            } else if (!['open_rules', 'get_state'].includes(op)) throw new Error('Bilinmeyen oyun komutu.');
            valid = true;
          } catch (error) {
            if (request?.Action === 'reload_rules') { actions.clearRules({ preserveProgress: true }); settingsError = error.message; }
            lastCommand = { id: String(request?.Id || name).slice(0, 128), ok: false, error: String(error.message).slice(0, 512) };
            publishMenu();
            // Persistence/delivery failures retain the command for retry. Bad
            // input is quarantined so one bad file cannot starve later commands.
            if (outgoing.error) { outgoingFailure(error); continue; }
            fs.renameSync(file, path.join(io, 'ui-errors', folder + '-' + name));
          }
          if (valid) {
            lastCommand = { id: String(request.Id || name).slice(0, 128), ok: true, error: '' };
            publishMenu();
            fs.unlinkSync(file);
          }
        }
      }
      publishMenu();
    } catch (error) { publishStatus({ status: 'error', message: error.message }); }
    finally { busy = false; }
    // A slow owner handshake must not prevent a later disconnect/replacement.
    await Promise.all(pendingConnections);
  }
  app.on('second-instance', () => { try { publishMenu(); } catch {} });
  app.on('window-all-closed', () => {});
  app.on('before-quit', event => {
    try { outgoing.save(); }
    catch (error) { outgoingFailure(error); if (outgoing.unsaved) { event?.preventDefault(); return; } }
    stopping = true; clear(timer); clear(monitor); live?.close();
    try { publishStatus({ status: 'disconnected', message: 'Bağlantı kapatıldı.' }); } catch {}
  });
  const ready = app.whenReady().then(async () => {
    fs.mkdirSync(dataRoot, { recursive: true });
    for (const folder of ['inbox', 'outbox', 'ui-inbox', 'ui-errors']) fs.mkdirSync(path.join(io, folder), { recursive: true });
    publishStatus({ status: 'disconnected', message: 'Bağlantı kapalı.' });
    try { store.load(); }
    catch (error) { actions.configure([], {}); settingsError = error.message; }
    try { outgoing.load(); } catch (error) { outgoingFailure(error); }
    try {
      const catalog = loadPickerCatalog(gameRoot);
      gifts = catalog.entries;
      catalogError = catalog.error;
    } catch (error) { catalogError = error.message; }
    atomic(path.join(io, 'gift-catalog.json'), gifts.map(g => ({ id: g.id, name: g.name, coins: g.coins ?? 0 })));
    liveFactory = effects.createLive || require('./bridge/lib/live.cjs').createLive;
    liveOptions = { env:liveEnvironment,
      onStatus(value) {
        if (stopping) return;
        if (value.status === 'connected') actions.confirmRoom(value);
        publishStatus(outgoing.error ? { status: 'error', message: outgoing.error } : value);
      },
      onGifts(value) {
        gifts = mergeCatalog(gifts, value);
        atomic(path.join(io, 'gift-catalog.json'), gifts.map(g => ({ id: g.id, name: g.name, coins: g.coins ?? 0 })));
        publishMenu();
      },
      onGift(payload, context) { if (!stopping && !outgoingError) deliver(() => actions.ingest(payload, context)); },
      onLike(payload, context) { if (!stopping && !outgoingError) deliver(() => actions.ingestInteraction('like', payload, context)); },
      onFollow(payload, context) { if (!stopping && !outgoingError) deliver(() => actions.ingestInteraction('follow', payload, context)); }
      ,onChat(payload, context) { if (stopping) return;const prepare=actions.prepareChat(payload, context);
        if(prepare&&!outgoingError)deliver(()=>queueChatAction(prepare())); }
    };
    live = liveFactory(liveOptions);
    try {
      const game = await (effects.ensureGame || ensureGame)({ executable, gameRoot, dataRoot });
      if (stopping) return;
      gameStarted = true; refreshReadiness();
      if (game.child) {
        game.child.once('error', error => { gameStarted = false; launcher = { ready: false, message: error.message }; publishMenu(); });
        game.child.once('exit', () => { gameStarted = false; launcher.ready = false; app.quit(); });
      } else {
        monitor = interval(async () => {
          if (checking || stopping) return;
          checking = true;
          try { if (!matchingProcesses(await (effects.readGameProcesses || readGameProcesses)(), executable).length) app.quit(); }
          catch (error) { launcher = { ...launcher, message: error.message }; publishMenu(); }
          finally { checking = false; }
        }, 2500);
      }
    } catch (error) { launcher = { ready: false, message: error.message }; }
    timer = interval(() => {
      if (stopping) return;
      try { atomic(path.join(io, 'bridge-ready.json'), { at: Date.now(), ownerHandoff:1 }); }
      catch (error) { launcher = { ...launcher, ready: false, message: error.message }; }
      void drain();
    }, 150);
    publishMenu();
    if (selectedUsername && gameStarted && !outgoing.error) await connect(selectedUsername);
  }).catch(error => {
    launcher = { ready: false, message: 'Başlatıcı hatası: ' + error.message };
    publishStatus({ status: 'error', message: launcher.message });
  });
  return { ready, state, drain };
}

function isDesktopEntry(argv = process.argv, root = __dirname) {
  // Electron loads a package's main CJS module without guaranteeing require.main.
  // An imported diagnostic module must still remain passive.
  if (typeof argv?.[1] !== 'string' || !argv[1]) return false;
  const entry = path.resolve(argv[1]), directory = path.resolve(root);
  return entry === directory || entry === path.join(directory, 'desktop.cjs');
}
module.exports = { atomic, checkedAction, normalizeSettings, createSettingsStore, DEFAULT_SETTINGS, DEFAULT_GIFT_VISUAL, saveGiftVisual,
  windowsPath, matchingProcesses, readGameProcesses, ensureGame, runDesktop, DEFAULT_GAME_ROOT, launcherUsername, isDesktopEntry };
if (process.versions.electron && process.type === 'browser' && isDesktopEntry()) runDesktop(require('electron'));
