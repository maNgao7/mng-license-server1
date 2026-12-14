'use strict';
const fs = require('./game-file-system.cjs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFile } = require('node:child_process');
const { assertSafePath, safeRelativePath, hashFile } = require('./download.cjs');
const { terminateOwnedChild } = require('./game-launch-session.cjs');

// A full authorized package: no Steam discovery, base-game download, or DRM edits.
const TYPE = 'tikmng-ant-full';
const ENTRY = 'TikMnG-Karinca-Bahcesi.exe';
const EXECUTABLE = 'Summer For Ant.exe';
const DATA = 'Summer For Ant_Data/';
const PRESERVED_PATHS = ['control', 'saves', 'settings.json', 'config.json'];
const REQUIRED = [ENTRY, EXECUTABLE, 'GameAssembly.dll', 'UnityPlayer.dll',
    DATA + 'il2cpp_data/Metadata/global-metadata.dat', 'TikMnG.Ant.dll', 'winhttp.dll',
    'doorstop_config.ini', 'dotnet/coreclr.dll', 'dotnet/System.Private.CoreLib.dll',
    'TikMnGLauncher/electron.exe', 'TikMnGLauncher/package.json', 'TikMnGLauncher/desktop.cjs',
    'TikMnGLauncher/resources.pak', 'TikMnGLauncher/icudtl.dat',
    'TikMnGLauncher/assets/settings/default-actions-v1.json', 'TikMnGAssets/gifts.json',
    ...['actions', 'outgoing', 'catalog', 'sender-profiles', 'portraits', 'dependencies', 'live', 'viewer-join', 'owner-handoff']
        .map(name => 'TikMnGLauncher/bridge/lib/' + name + '.cjs'),
    ...['live-session', 'game-live-client', 'owner', 'gift-normalizer', 'like-normalizer', 'pk-profiles', 'live-failure']
        .map(name => 'TikMnGLauncher/bridge/runtime/' + name + '.cjs'),
    'TikMnGLauncher/bridge/runtime/DEPENDENCIES.json', 'TikMnGLauncher/assets/settings/gifts.json'];

function mutable(name) {
    name = name.toLowerCase();
    return PRESERVED_PATHS.some(p => name === p || name.startsWith(p + '/'))
        || /^(?:ant-player|ant-runtime)\.log$/.test(name)
        || /^tikmnglauncher\/debug\.log$/.test(name);
}
function packagePath(name) {
    safeRelativePath(name);
    if (mutable(name) || /(?:^|\/)(?:\.git|\.env[^/]*|qa|logs|userdata|\.nx)(?:\/|$)/i.test(name))
        throw Error('Özel kayıt veya geçici dosya pakete eklenemez: ' + name);
    return name;
}
function readManifest(directory) {
    const file = assertSafePath(path.join(directory, 'ant-package.json'));
    if (fs.statSync(file).size > 16 * 1024 ** 2) throw Error('Karınca paket manifesti çok büyük.');
    const data = fs.readFileSync(file), manifest = JSON.parse(data.toString('utf8'));
    if (manifest.schemaVersion !== 1 || manifest.type !== TYPE || manifest.id !== 'ant-garden'
        || manifest.platform !== 'win32-x64' || !/^\d+\.\d+\.\d+$/.test(manifest.version)
        || manifest.entry !== ENTRY || manifest.nativeExecutable !== EXECUTABLE
        || !Array.isArray(manifest.files) || !manifest.files.length || manifest.files.length > 50000)
        throw Error('Karınca tam oyun paketi manifesti geçersiz.');
    const files = new Map();
    for (const item of manifest.files) {
        const name = packagePath(item?.path), key = name.normalize('NFC').toLowerCase();
        if (key === 'ant-package.json' || key === '.tikmng-package.json' || files.has(key)
            || !/^[a-f0-9]{64}$/.test(item.sha256) || !Number.isSafeInteger(item.bytes) || item.bytes < 0)
            throw Error('Karınca dosya indeksi geçersiz: ' + name);
        files.set(key, item);
    }
    for (const name of files.keys()) {
        const parts = name.split('/');
        while (parts.pop() && parts.length) if (files.has(parts.join('/'))) throw Error('Çakışan paket yolları.');
    }
    for (const name of REQUIRED) if (!files.get(name.toLowerCase())?.bytes)
        throw Error('Karınca paketi eksik: ' + name);
    require('./ant-payload.cjs').validatePayload(directory, files);
    return { manifest, files, digest: crypto.createHash('sha256').update(data).digest('hex') };
}
function validatePackageDirectory(directory) {
    try {
        const { files } = readManifest(directory);
        return REQUIRED.every(name => {
            const stat = fs.statSync(assertSafePath(path.join(directory, name)));
            return stat.isFile() && stat.size === files.get(name.toLowerCase()).bytes;
        });
    } catch { return false; }
}
async function walk(directory, prefix = '', allowMutable = false) {
    const found = [];
    for (const entry of await fsp.readdir(assertSafePath(directory), { withFileTypes: true })) {
        const name = prefix + entry.name;
        safeRelativePath(name);
        assertSafePath(path.join(directory, entry.name));
        if (allowMutable && mutable(name)) continue;
        if (entry.isDirectory()) found.push(...await walk(path.join(directory, entry.name), name + '/', allowMutable));
        else if (entry.isFile()) found.push(name);
        else throw Error('Karınca paketinde bağlantı veya özel dosya var.');
    }
    return found;
}
async function verifyPackageDirectory(directory, { signal, allowMutable = false } = {}) {
    const verified = readManifest(directory);
    const actual = await walk(directory, '', allowMutable);
    const expected = new Set([...verified.files.values()].map(item => item.path));
    for (const name of actual) if (name !== 'ant-package.json' && name !== '.tikmng-package.json' && !expected.has(name))
        throw Error('Karınca paketinde listelenmemiş dosya: ' + name);
    if (actual.length !== expected.size + 1 + Number(actual.includes('.tikmng-package.json')))
        throw Error('Karınca paketi eksik veya dosya yolları farklı.');
    const items = [...verified.files.values()];
    for (let start = 0; start < items.length; start += 6) {
        const results = await Promise.allSettled(items.slice(start, start + 6).map(async item => {
            signal?.throwIfAborted();
            const file = assertSafePath(path.join(directory, item.path));
            const before = await fsp.lstat(file, { bigint: true });
            if (!before.isFile() || before.nlink !== 1n || before.size !== BigInt(item.bytes)
                || await hashFile(file, signal) !== item.sha256)
                throw Error('Karınca dosyası doğrulanamadı: ' + item.path);
            const after = await fsp.lstat(file, { bigint: true });
            if (['dev', 'ino', 'size', 'mtimeNs', 'ctimeNs'].some(key => before[key] !== after[key]))
                throw Error('Doğrulama sırasında dosya değişti: ' + item.path);
        }));
        for (const result of results) if (result.status === 'rejected') throw result.reason;
    }
    if (await hashFile(path.join(directory, 'ant-package.json'), signal) !== verified.digest)
        throw Error('Doğrulama sırasında manifest değişti.');
    return verified.manifest;
}

const normalized = value => path.win32.normalize(value.replace(/^\\\\\?\\/, '')).toLowerCase();
function matchingProcesses(rows, executable) {
    if (!Array.isArray(rows)) throw Error('Karınca oyun süreçleri doğrulanamadı.');
    const target = normalized(executable), matches = [];
    for (const row of rows) {
        if (!Number.isSafeInteger(row?.ProcessId) || row.ProcessId <= 0
            || typeof row.ExecutablePath !== 'string' || !path.win32.isAbsolute(row.ExecutablePath))
            throw Error('Oyun süreç yolu okunamadı; ikinci kopya açılmadı.');
        if (normalized(row.ExecutablePath) === target) matches.push(row.ProcessId);
    }
    return matches;
}
function readGameProcesses() {
    const script = "$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false); ConvertTo-Json -Compress -InputObject @(Get-CimInstance Win32_Process -Filter \"Name = 'Summer For Ant.exe' OR Name = 'electron.exe'\" -ErrorAction Stop | Where-Object { $_.Name -eq 'Summer For Ant.exe' -or $_.ExecutablePath } | Select-Object ProcessId,ExecutablePath)";
    return new Promise((resolve, reject) => execFile(path.join(process.env.SystemRoot || 'C:/Windows',
        'System32/WindowsPowerShell/v1.0/powershell.exe'), ['-NoProfile', '-NonInteractive', '-EncodedCommand',
        Buffer.from(script, 'utf16le').toString('base64')],
    { windowsHide: true, timeout: 10000, encoding: 'utf8', maxBuffer: 1024 ** 2 }, (error, stdout) => {
        if (error) return reject(Error('Karınca süreçleri okunamadı: ' + error.message));
        try { resolve(JSON.parse(stdout.replace(/^\uFEFF/, ''))); } catch (failure) { reject(failure); }
    }));
}
async function acquireLock(dataRoot) {
    const file = assertSafePath(path.join(dataRoot, 'launcher-launch.lock'));
    await fsp.mkdir(path.dirname(file), { recursive: true });
    const claim = { pid: process.pid, token: crypto.randomUUID() };
    try { await fsp.writeFile(file, JSON.stringify(claim), { flag: 'wx' }); }
    catch (error) {
        if (error.code !== 'EEXIST') throw error;
        const recovery = await fsp.open(assertSafePath(file + '.recovery'), 'wx');
        try {
            const old = JSON.parse(await fsp.readFile(file, 'utf8'));
            if (!Number.isSafeInteger(old.pid) || old.pid <= 0) throw Error('Karınca açılış kilidi geçersiz.');
            let alive = true;
            try { process.kill(old.pid, 0); } catch (failure) { if (failure.code === 'ESRCH') alive = false; }
            if (alive) throw Error('Karınca Bahçesi zaten açık veya başlatılıyor.');
            await fsp.unlink(file);
            await fsp.writeFile(file, JSON.stringify(claim), { flag: 'wx' });
        } finally { await recovery.close(); await fsp.unlink(file + '.recovery'); }
    }
    return async () => {
        const current = JSON.parse(await fsp.readFile(file, 'utf8'));
        if (current.token === claim.token) await fsp.unlink(file);
    };
}
function executableEnvironment(source) {
    const result = { ...source };
    for (const key of Object.keys(result)) if (/^(?:NODE_OPTIONS|NODE_PATH|ELECTRON_RUN_AS_NODE|MNG_TIKTOK_USER|BALLOON_NODE_MODULES|BALLOON_LIVE_RUNTIME)$|^(?:ANT_|CARROT_|MARKET_|MNG_SHARED_LIVE_|MNG_LIVE_OWNER_|MNG_FORZA_PUBLISHER_|BALLOON_LAUNCH_)/i.test(key)) delete result[key];
    return result;
}
async function waitForReady({ directory, executable, session, startedAt, signal, readProcesses,
    launchFailure = () => null, timeoutMs = 60000 }) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        signal?.throwIfAborted();
        if (session.closed || launchFailure()) throw launchFailure() || session.error || Error('Karınca açılışı iptal edildi.');
        try {
            const stateFile = assertSafePath(path.join(directory, 'control/state.json'));
            const state = JSON.parse(await fsp.readFile(stateFile, 'utf8'));
            const heartbeat = JSON.parse(await fsp.readFile(assertSafePath(path.join(directory, 'control/bridge-ready.json')), 'utf8'));
            if (state.error || state.Error) throw Error(String(state.error || state.Error));
            const stamp = (await fsp.stat(stateFile)).mtimeMs, now = Date.now();
            if ((state.ready === true || state.Ready === true) && stamp >= startedAt && now - stamp < 5000
                && Number.isFinite(heartbeat.at) && heartbeat.at >= startedAt && heartbeat.at <= now + 5000 && now - heartbeat.at < 5000) {
                const pids = matchingProcesses(await readProcesses(), executable);
                if (pids.length > 1) throw Error('Birden fazla Karınca oyun süreci bulundu.');
                if (pids.length === 1) return pids[0];
            }
        } catch (error) { if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error; }
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw Error('Karınca Bahçesi hazır sinyali vermedi. Temel oyun veya platform hatası olabilir; ant-player.log ve ant-runtime.log dosyalarını kontrol edin.');
}

async function launchAnt({ directory, session, username = session?.tiktokUser || '', appData = process.env.APPDATA,
    getStatus, observe, getGifts, env = process.env, readProcesses = readGameProcesses,
    verify = verifyPackageDirectory, spawnProcess = spawn, lock = acquireLock, ready = waitForReady,
    terminate = terminateOwnedChild, handoff = handoffOwner,
    createSharedServer = options => require('./game-live-server.cjs').createGameLiveServer(options) }) {
    const controller = new AbortController();
    session.disposers.add(() => controller.abort());
    let unlock, cleanupPromise = Promise.resolve();
    try {
        directory = assertSafePath(directory);
        if (!appData || !path.isAbsolute(appData)) throw Error('Karınca kayıt klasörü gerekli.');
        const selected = String(username).trim().replace(/^@/, '').toLowerCase();
        if (selected && !/^[a-z0-9_.]{2,32}$/.test(selected)) throw Error('Geçerli yayın hesabı seçin.');
        const dataRoot = path.join(appData, 'TikMnG/AntGarden/v1');
        unlock = await lock(dataRoot);
        const executable = path.join(directory, EXECUTABLE), owner = path.join(directory, 'TikMnGLauncher/electron.exe');
        const rows = await readProcesses(), existing = matchingProcesses(rows, executable);
        if (existing.length > 1) throw Error('Birden fazla Karınca süreci var; ikinci kopya açılmadı.');
        // An older managed version or a manually opened base game must not race a new version.
        if (rows.some(row => path.win32.basename(row.ExecutablePath).toLowerCase() === EXECUTABLE.toLowerCase()
            && normalized(row.ExecutablePath) !== normalized(executable))) throw Error('Başka klasörde Karınca oyunu açık. Önce açık oyunu kapatın.');
        session.progress('verifying', 'Karınca Bahçesi tam oyun paketi doğrulanıyor…');
        await verify(directory, { signal: controller.signal, allowMutable: true });
        if (session.closed) throw Error('Karınca açılışı iptal edildi.');
        const attached = existing.length === 1;
        let launchError = null;
        const startedAt = attached ? Date.now() - 4000 : Date.now();
        {
            const server = await createSharedServer({ ensureLive: session.ensureLive, getStatus, observe, getGifts });
            if (session.closed) { await server.close(); throw Error('Karınca açılışı iptal edildi.'); }
            session.disposers.add(() => server.close());
            if(attached){await handoff({directory,server,username:selected,signal:controller.signal});}
            else {
            const childEnv = { ...executableEnvironment(env), ANT_GAME_ROOT: directory,
                ANT_USER_DATA: dataRoot, ANT_CONTROL_ROOT: path.join(directory, 'control'), ANT_LAUNCH_USERNAME: selected,
                MNG_SHARED_LIVE_URL: server.url, MNG_SHARED_LIVE_TOKEN: server.token };
            // LaunchAnt exits after handing off to bundled Electron. Its normal exit is not game exit.
            const child = spawnProcess(path.join(directory, ENTRY), [],
                { cwd: directory, env: childEnv, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
            const failed = error => { launchError = Error('Karınca başlatıcısı açılamadı: ' + error.message); };
            const exited = code => { if (code !== 0) launchError = Error('Karınca başlatıcısı hata ile kapandı: ' + code); };
            child.on('error', failed); child.once('exit', exited);
            session.disposers.add(() => { cleanupPromise = (async () => {
                child.removeListener('exit', exited);
                await terminate(child);
                const current = await readProcesses();
                for (const pid of [...matchingProcesses(current, executable), ...matchingProcesses(current, owner)]) {
                    // A prior taskkill /t may already have reaped bundled Electron helpers.
                    const remaining = await readProcesses();
                    if (remaining.some(row => row.ProcessId === pid && [executable, owner].some(file => normalized(row.ExecutablePath) === normalized(file))))
                        await terminate({ pid, exitCode: null, signalCode: null });
                }
            })(); return cleanupPromise; });
            }
        }
        const pid = await ready({ directory, executable, session, startedAt, signal: controller.signal,
            readProcesses, launchFailure: () => launchError });
        session.nativeChild = { pid };
        session.markReady(attached ? 'Açık Karınca Bahçesi kullanılıyor; ikinci kopya açılmadı.' : 'Karınca Bahçesi hazır. B ile yayın ve eylemleri aç.');
        let checking = false;
        const monitor = setInterval(async () => {
            if (checking || session.closed) return;
            checking = true;
            try { if (!matchingProcesses(await readProcesses(), executable).length) await session.close(); }
            catch (error) { await session.close(error); }
            finally { checking = false; }
        }, 2500);
        monitor.unref(); session.disposers.add(() => clearInterval(monitor));
        const release = unlock; session.disposers.add(async () => { await cleanupPromise; await release(); }); unlock = null;
        return { basarili: true, attached };
    } catch (error) { controller.abort(); await session.close(error); throw session.error || error; }
    finally { if (unlock) await unlock(); }
}
async function handoffOwner({directory,server,username,signal,timeoutMs=12000}){
    const root=path.join(directory,'control');
    const beat=JSON.parse(await fsp.readFile(assertSafePath(path.join(root,'bridge-ready.json')),'utf8'));
    if(beat.ownerHandoff!==1||Date.now()-beat.at>5000)throw Error('Açık Karınca köprüsü yayın devralmayı desteklemiyor. Oyunu güncelleyip yeniden açın.');
    const id=crypto.randomUUID(),file=assertSafePath(path.join(root,'owner-handoff.request.json')),temp=file+'.'+id+'.tmp';
    await fsp.writeFile(temp,JSON.stringify({schema:1,id,at:Date.now(),url:server.url,token:server.token,username}),{flag:'wx',mode:0o600});
    await fsp.rename(temp,file);
    const deadline=Date.now()+timeoutMs;
    try{while(Date.now()<deadline){signal?.throwIfAborted();try{const response=JSON.parse(await fsp.readFile(assertSafePath(path.join(root,'owner-handoff.result.json')),'utf8'));if(response.id===id){if(!response.accepted)throw Error('Açık oyunun yayın bağlantısı devralınamadı.');return;}}catch(error){if(error.code!=='ENOENT'&&!(error instanceof SyntaxError))throw error;}await new Promise(resolve=>setTimeout(resolve,100));}throw Error('Açık oyunun yayın devralma yanıtı gelmedi.');}
    finally{try{const pending=JSON.parse(await fsp.readFile(file,'utf8'));if(pending.id===id)await fsp.unlink(file);}catch(error){if(error.code!=='ENOENT'&&!(error instanceof SyntaxError))throw error;}}
}
module.exports = { TYPE, ENTRY, EXECUTABLE, REQUIRED, PRESERVED_PATHS, validatePackageDirectory,
    verifyPackageDirectory, matchingProcesses, readGameProcesses, acquireLock, executableEnvironment, waitForReady, handoffOwner, launchAnt };
