'use strict';

const fs = require('./game-file-system.cjs');
const fsp = fs.promises;
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const { assertSafePath, safeRelativePath, hashFile, throwIfAborted } = require('./download.cjs');

const MANIFEST = 'bolge-package.json';
const MARKER = '.tikmng-package.json';
const ENTRY = 'game/Bolge-Savasi.exe';
const REQUIRED = [ENTRY, 'game/Bolge-Savasi.pck', 'bridge/node.exe', 'bridge/bridge.cjs'];

function regularFile(file) {
    const stat = fs.lstatSync(assertSafePath(file));
    if (!stat.isFile() || stat.nlink !== 1) throw Error('Bölge Savaşı paketinde geçersiz dosya: ' + file);
    return stat;
}

function readManifest(directory) {
    const file = path.join(directory, MANIFEST);
    if (regularFile(file).size > 16 * 1024 ** 2) throw Error('Bölge Savaşı manifesti çok büyük.');
    const data = fs.readFileSync(file);
    const manifest = JSON.parse(data.toString('utf8').replace(/^\uFEFF/, ''));
    if (manifest?.schemaVersion !== 1 || manifest.id !== 'bolge-savasi' || manifest.entry !== ENTRY
        || typeof manifest.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(manifest.version)
        || !Array.isArray(manifest.files) || !manifest.files.length || manifest.files.length > 50000)
        throw Error('Bölge Savaşı paket manifesti geçersiz.');

    const files = new Map();
    const keys = new Set([MANIFEST, MARKER]);
    for (const item of manifest.files) {
        const name = safeRelativePath(item?.path);
        const key = name.normalize('NFC').toLowerCase();
        if (keys.has(key) || !Number.isSafeInteger(item.bytes) || item.bytes < 0
            || typeof item.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(item.sha256))
            throw Error('Bölge Savaşı dosya indeksi geçersiz: ' + name);
        keys.add(key);
        files.set(name, item);
    }
    for (const key of keys) {
        for (let i = key.indexOf('/'); i !== -1; i = key.indexOf('/', i + 1))
            if (keys.has(key.slice(0, i))) throw Error('Çakışan paket yolları: ' + key);
    }
    for (const name of REQUIRED) {
        if (!files.get(name)?.bytes) throw Error('Bölge Savaşı paketi eksik: ' + name);
    }
    return { manifest, files, data };
}

// The library scan runs synchronously. Leave the full bridge tree and hashes to verification.
function validatePackageDirectory(directory) {
    try {
        const { files } = readManifest(directory);
        return REQUIRED.every(name => regularFile(path.join(directory, name)).size === files.get(name).bytes);
    } catch { return false; }
}

async function checkInventory(directory, files, signal, prefix = '') {
    const entries = await fsp.readdir(assertSafePath(path.join(directory, prefix)), { withFileTypes: true });
    for (const entry of entries) {
        throwIfAborted(signal);
        const name = safeRelativePath(prefix + entry.name);
        if (entry.isDirectory()) await checkInventory(directory, files, signal, name + '/');
        else if (!entry.isFile()) throw Error('Bölge Savaşı paketinde bağlantı veya özel dosya: ' + name);
        else if (name === MARKER) regularFile(path.join(directory, name));
        else if (name !== MANIFEST && !files.delete(name))
            throw Error('Bölge Savaşı paketinde listelenmemiş dosya: ' + name);
    }
}

async function verifyFile(directory, item, signal) {
    throwIfAborted(signal);
    const file = assertSafePath(path.join(directory, item.path));
    const before = await fsp.lstat(file, { bigint: true });
    if (!before.isFile() || before.nlink !== 1n || before.size !== BigInt(item.bytes)
        || await hashFile(file, signal) !== item.sha256)
        throw Error('Bölge Savaşı dosyası doğrulanamadı: ' + item.path);
    const after = await fsp.lstat(file, { bigint: true });
    if (['dev', 'ino', 'size', 'mtimeNs', 'ctimeNs'].some(key => before[key] !== after[key]))
        throw Error('Doğrulama sırasında dosya değişti: ' + item.path);
}

// Saves live outside the installation. Both allowMutable modes require the same inventory.
async function verifyPackageDirectory(directory, { signal } = {}) {
    throwIfAborted(signal);
    directory = assertSafePath(directory);
    const { manifest, files, data } = readManifest(directory);
    await checkInventory(directory, files, signal);
    if (files.size) throw Error('Bölge Savaşı dosyası eksik: ' + files.keys().next().value);
    for (let i = 0; i < manifest.files.length; i += 6) {
        const batch = manifest.files.slice(i, i + 6).map(item => verifyFile(directory, item, signal));
        for (const result of await Promise.allSettled(batch)) {
            if (result.status === 'rejected') throw result.reason;
        }
    }
    const file = path.join(directory, MANIFEST);
    if (regularFile(file).size !== data.length || !data.equals(await fsp.readFile(file)))
        throw Error('Doğrulama sırasında Bölge Savaşı manifesti değişti.');
    throwIfAborted(signal);
    return manifest;
}

function childEnvironment(session, owner, readyFile) {
    const env = { ...process.env };
    for (const key of Object.keys(env)) {
        if (/^(?:NODE_OPTIONS$|NODE_PATH$|ELECTRON_RUN_AS_NODE$|MNG_TIKTOK_USER$|MNG_SHARED_LIVE_|MNG_LIVE_OWNER_|BOLGE_)/i.test(key))
            delete env[key];
    }
    return { ...env, MNG_LIVE_OWNER_URL: owner.url, MNG_LIVE_OWNER_TOKEN: owner.token,
        BOLGE_ACCOUNT: String(session.tiktokUser || ''), BOLGE_READY_FILE: readyFile };
}

async function waitForReady(child, file, signal) {
    for (;;) {
        throwIfAborted(signal);
        try {
            // The game can be between creating the file and finishing the PID write.
            if (regularFile(file).size <= 32 && child.pid > 0
                && (await fsp.readFile(file, 'utf8')).trim() === String(child.pid)) return;
        } catch (error) {
            if (error.code !== 'ENOENT' && error.code !== 'EBUSY') throw error;
        }
        await delay(100, undefined, { signal });
    }
}

async function launchBolge({ directory, session, getStatus, getChannel, observe, subscribeSharedEvents,
    createOwner = options => require('./bolge-owner.cjs').createOwner(options),
    spawnProcess = spawn, showWindow = require('./native-window.cjs').showNativeWindow,
    readyTimeoutMs = 90000 }) {
    const controller = new AbortController();
    const { signal } = controller;
    try {
        session.progress('verifying', 'Bölge Savaşı paketi doğrulanıyor…');
        session.disposers.add(() => controller.abort());
        directory = assertSafePath(directory);
        await verifyPackageDirectory(directory, { signal, allowMutable: true });
        session.progress('starting', 'Bölge Savaşı başlatılıyor…');
        const owner = await createOwner({ session, getStatus, getChannel, observe, subscribeSharedEvents });
        if (session.closed) {
            await owner.close();
            throw session.error || Error('Bölge Savaşı açılışı iptal edildi.');
        }
        session.disposers.add(() => owner.close());
        if (!owner.url || !owner.token) throw Error('Bölge Savaşı yayın bağlantısı hazırlanamadı.');

        const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'tikmng-bolge-'));
        const readyFile = path.join(temp, 'ready.pid');
        const cleanup = async () => {
            await fsp.rm(readyFile, { force: true });
            await fsp.rmdir(temp);
        };
        session.disposers.add(cleanup);
        const executable = path.join(directory, ENTRY);
        const child = session.ownChild(spawnProcess(executable, [], {
            cwd: path.dirname(executable), env: childEnvironment(session, owner, readyFile),
            // This is the game GUI. SW_HIDE suppresses Godot's first ShowWindow on Windows.
            windowsHide: false, stdio: ['ignore', 'pipe', 'pipe']
        }), { name: 'Bölge Savaşı', normalExit: true });
        session.nativeChild = child;
        await session.wait(waitForReady(child, readyFile, signal), readyTimeoutMs,
            'Bölge Savaşı hazır sinyali vermedi. Açılış zaman aşımına uğradı.');
        const shown = await session.stage('window', 'Bölge Savaşı ekrana getiriliyor…',
            () => showWindow(child.pid, { timeoutMs: 12000 }), 24000);
        if (!shown?.visible || shown.pid !== child.pid)
            throw Error('Bölge Savaşı penceresi ekranda doğrulanamadı.');
        if (session.disposers.delete(cleanup)) await cleanup();
        session.markReady('Bölge Savaşı hazır. B ile yayın ve eylemleri aç.');
        return { basarili: true };
    } catch (error) {
        await session.close(error);
        throw session.error || error;
    }
}

module.exports = { validatePackageDirectory, verifyPackageDirectory, launchBolge };
