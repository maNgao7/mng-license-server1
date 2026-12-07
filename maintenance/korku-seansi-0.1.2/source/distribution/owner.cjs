'use strict';
// Headless Electron helper; LIVE, normalization and durable receipts stay in
// the existing bridge. The launcher owns the only actual LIVE connection.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFile } = require('node:child_process');
const { createRequire } = require('node:module');

function safePath(target) {
  if (typeof target !== 'string' || !path.isAbsolute(target)) throw Error('An absolute local path is required.');
  const absolute = path.resolve(target), root = path.parse(absolute).root;
  let current = root;
  for (const part of path.relative(root, absolute).split(path.sep)) {
    if (!part) continue;
    current = path.join(current, part);
    if (!fs.existsSync(current)) continue;
    const stat = fs.lstatSync(current);
    if (stat.isSymbolicLink() || (!stat.isDirectory() && !stat.isFile()) || (stat.isFile() && stat.nlink !== 1))
      throw Error('Linked or special runtime paths are forbidden.');
  }
  return absolute;
}
const sha = file => crypto.createHash('sha256').update(fs.readFileSync(safePath(file))).digest('hex');
function readJSON(file, limit = 65536) {
  if (fs.statSync(safePath(file)).size > limit) throw Error('Runtime JSON is too large.');
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}
function seedVoices(source, data) {
  for (const channel of ['story-voice', 'announcer-voice']) {
    const from = safePath(path.join(source, channel)), to = safePath(path.join(data, channel));
    const selected = path.join(to, 'selected.json');
    if (fs.existsSync(selected)) continue; // Existing user selection is authoritative, including silence.
    const manifest = readJSON(path.join(from, 'selected.json'));
    if (manifest.schemaVersion !== 1 || !manifest.clips || typeof manifest.clips !== 'object' || Array.isArray(manifest.clips))
      throw Error('Invalid selected voice manifest.');
    const names = Object.values(manifest.clips);
    if (!names.length || names.length > 64 || names.some(name => typeof name !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}\.wav$/.test(name)))
      throw Error('Invalid selected voice clip.');
    // Preflight all collisions before writing anything; selected.json is committed last.
    for (const name of names) {
      const src = safePath(path.join(from, name)), dst = safePath(path.join(to, name));
      if (!fs.statSync(src).isFile() || (fs.existsSync(dst) && sha(src) !== sha(dst)))
        throw Error('Existing voice clip differs; user files were preserved.');
    }
    fs.mkdirSync(to, { recursive: true });
    for (const name of new Set(names)) {
      const dst = safePath(path.join(to, name));
      if (!fs.existsSync(dst)) fs.copyFileSync(path.join(from, name), dst, fs.constants.COPYFILE_EXCL);
    }
    fs.copyFileSync(path.join(from, 'selected.json'), safePath(selected), fs.constants.COPYFILE_EXCL);
  }
}
function readGameProcesses({ run = execFile, env = process.env } = {}) {
  const script = "$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false); ConvertTo-Json -InputObject @(Get-CimInstance Win32_Process -Filter \"Name = 'LastCallMarket.exe'\" -ErrorAction Stop | Select-Object ProcessId,ExecutablePath) -Compress";
  return new Promise((resolve, reject) => run(path.join(env.SystemRoot || 'C:/Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe'),
    ['-NoLogo', '-NoProfile', '-NonInteractive', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
    { windowsHide: true, encoding: 'utf8', timeout: 5000, maxBuffer: 1048576 }, (error, stdout) => {
      if (error) return reject(Error('Game processes could not be verified; no second game was started.'));
      try {
        const rows = JSON.parse(stdout.replace(/^\uFEFF/, ''));
        if (!Array.isArray(rows) || rows.some(row => !Number.isSafeInteger(row.ProcessId) || row.ProcessId < 1
          || typeof row.ExecutablePath !== 'string' || !path.win32.isAbsolute(row.ExecutablePath))) throw Error();
        resolve(rows);
      } catch { reject(Error('Invalid game process inventory.')); }
    }));
}
function ownerOptions(env) {
  const game = safePath(env.MARKET_GAME_ROOT), data = safePath(env.MARKET_USER_DATA);
  if (path.basename(game).toLowerCase() !== 'game' || game.toLowerCase() === data.toLowerCase()
      || data.toLowerCase().startsWith(game.toLowerCase() + path.sep)) throw Error('Invalid Market runtime/data directories.');
  const url = new URL(env.MNG_SHARED_LIVE_URL || 'invalid:');
  if (url.protocol !== 'http:' || !['127.0.0.1', '[::1]'].includes(url.hostname) || !url.port
      || url.username || url.password || url.pathname !== '/' || url.search || url.hash
      || !/^[a-f0-9]{64}$/i.test(env.MNG_SHARED_LIVE_TOKEN || '')) throw Error('A launcher-owned local LIVE session is required.');
  const username = String(env.MARKET_LAUNCH_USERNAME || '').trim().replace(/^@/, '').toLowerCase();
  if (username && !/^[a-z0-9_.]{2,32}$/.test(username)) throw Error('Invalid launcher account.');
  const modules = safePath(env.BALLOON_NODE_MODULES);
  const resolver = createRequire(path.join(modules, '__market_owner.cjs'));
  for (const name of ['ws', 'tiktok-live-connector']) resolver.resolve(name);
  return { game, data, username };
}
async function startRuntime({ env = process.env, start = spawn, readProcesses = readGameProcesses,
  bridgeFactory, quit = () => {}, writeHeartbeat, seed = seedVoices } = {}) {
  const { game, data } = ownerOptions(env);
  if ((await readProcesses()).length) throw Error('Last Call Market is already open; no second game was started.');
  fs.mkdirSync(data, { recursive: true });
  seed(path.join(game, 'initial-data'), data);
  env.MARKET_QA = '0'; env.SteamAppId = '5603940'; env.SteamGameId = '5603940';
  env.MARKET_IMAGE_MODULES = path.join(game, 'TikMnGLauncher/bridge/image-runtime/node_modules');
  const bridge = (bridgeFactory || require('./bridge/main.cjs').createBridge)({ game, data, liveOptions: { env } });
  let child, timer, stopped = false;
  const close = () => { if (stopped) return; stopped = true; clearInterval(timer); bridge.close(); };
  try {
    if (bridge.fatalError) throw Error(bridge.fatalError);
    child = start(path.join(game, 'LastCallMarket.exe'), ['-screen-fullscreen', '0', '-screen-width', '1280',
      '-screen-height', '800', '-offline', '-autohost', '-logFile', path.join(data, 'market-player.log')],
      { cwd: game, env, windowsHide: false, stdio: 'ignore' });
    if (!Number.isSafeInteger(child.pid) || child.pid < 1) throw Error('Unity process failed to start.');
    child.once('error', error => { process.stderr.write(error.message + '\n'); close(); quit(1); });
    child.once('exit', (code, signal) => { close(); quit(code === 0 && !signal ? 0 : 1); });
    const { atomicJSON } = require('./bridge/storage.cjs');
    const heartbeat = writeHeartbeat || (value => atomicJSON(path.join(game, 'control/market-owner-ready.json'), value));
    // A selected/saved account is not a LIVE request. Only the in-game
    // B/menu Connect action may enqueue one; offline opening stays independent.
    bridge.start();
    const pulse = () => heartbeat({ schema: 1, at: Date.now(), gamePid: child.pid, ownerPid: process.pid,
      // LIVE failures stay visible in B and remain retryable. Only durable
      // bridge faults may fail Launcher readiness.
      error: bridge.fatalError || '' });
    pulse(); timer = setInterval(pulse, 500);
    return { child, bridge, close };
  } catch (error) { close(); throw error; }
}
let running;
function runOwner(electron, options = {}) {
  if (running) return running;
  const { app, dialog } = electron, env = options.env || process.env;
  const data = safePath(env.MARKET_USER_DATA);
  app.setName('TikMnG Korku Seansı Owner');
  app.setPath('userData', path.join(data, 'owner-v1'));
  if (!app.requestSingleInstanceLock()) { app.quit(); return Promise.resolve(null); }
  let runtime;
  app.on('before-quit', () => runtime?.close());
  app.on('window-all-closed', () => {}); // This helper has no BrowserWindow.
  running = app.whenReady().then(() => startRuntime({ ...options, env, quit: code => app.exit(code) }))
    .then(value => (runtime = value)).catch(error => {
      process.stderr.write(error.message + '\n');
      dialog?.showErrorBox('TikMnG Korku Seansı', error.message);
      app.exit(1); throw error;
    });
  return running;
}
module.exports = { runOwner, startRuntime, seedVoices, ownerOptions, readGameProcesses, safePath };
if (process.versions.electron && process.argv.includes('--tikmng-market-owner'))
  void runOwner(require('electron')).catch(() => {});
