'use strict';

const fs = require('./game-file-system.cjs');
const fsp = fs.promises;
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawn } = require('node:child_process');

const { assertSafePath, safeRelativePath, hashFile, throwIfAborted } = require('./download.cjs');

const MANIFEST = 'game-package.json';
const MARKER = '.tikmng-package.json';
function godot(name) {
    const entry = name + '.exe';
    return { entry, shared: true, required: [entry, name + '.pck', 'bridge/node.exe', 'bridge/server.cjs', 'bridge/gifts.json'] };
}
const registry = {
    'sivilce-savasi': godot('SivilceSavasi'),
    'paspas-ustasi': godot('PaspasUstasi'),
    'bacak-temizleme': { entry: 'TikMnGBacak.exe', shared: false, required: ['TikMnGBacak.exe', 'BacakTemizleme.exe'] }
};
const supports = id => Object.hasOwn(registry, id);
function spec(id) {
    if (!supports(id)) throw Error('Tanımsız oyun paketi.');
    return registry[id];
}

function regularFile(file) {
    const stat = fs.lstatSync(assertSafePath(file));
    if (!stat.isFile() || stat.nlink !== 1) throw Error('Oyun paketinde geçersiz dosya: ' + file);
    return stat;
}

function readManifest(directory, id) {
    const { entry: ENTRY, required: REQUIRED } = spec(id);
    const file = path.join(directory, MANIFEST);
    if (regularFile(file).size > 16 * 1024 ** 2) throw Error('Oyun manifesti çok büyük.');
    const data = fs.readFileSync(file);
    const manifest = JSON.parse(data.toString('utf8').replace(/^\uFEFF/, ''));
    if (manifest?.schemaVersion !== 1 || manifest.id !== id || manifest.entry !== ENTRY
        || typeof manifest.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(manifest.version)
        || !Array.isArray(manifest.files) || !manifest.files.length || manifest.files.length > 50000)
        throw Error('Oyun paket manifesti geçersiz.');

    const files = new Map();
    const keys = new Set([MANIFEST, MARKER]);
    for (const item of manifest.files) {
        const name = safeRelativePath(item?.path);
        const key = name.normalize('NFC').toLowerCase();
        if (keys.has(key) || !Number.isSafeInteger(item.bytes) || item.bytes < 0
            || typeof item.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(item.sha256))
            throw Error('Oyun dosya indeksi geçersiz: ' + name);
        keys.add(key);
        files.set(name, item);
    }
    for (const key of keys) {
        for (let i = key.indexOf('/'); i !== -1; i = key.indexOf('/', i + 1))
            if (keys.has(key.slice(0, i))) throw Error('Çakışan paket yolları: ' + key);
    }
    for (const name of REQUIRED) {
        if (!files.get(name)?.bytes) throw Error('Oyun paketi eksik: ' + name);
    }
    return { manifest, files, data };
}

// The library scan runs synchronously. Leave the full bridge tree and hashes to verification.
function validatePackageDirectory(directory, id) {
    try {
        const { files } = readManifest(directory, id);
        return spec(id).required.every(name => regularFile(path.join(directory, name)).size === files.get(name).bytes);
    } catch { return false; }
}

async function checkInventory(directory, files, signal, prefix = '') {
    const entries = await fsp.readdir(assertSafePath(path.join(directory, prefix)), { withFileTypes: true });
    for (const entry of entries) {
        throwIfAborted(signal);
        const name = safeRelativePath(prefix + entry.name);
        if (entry.isDirectory()) await checkInventory(directory, files, signal, name + '/');
        else if (!entry.isFile()) throw Error('Oyun paketinde bağlantı veya özel dosya: ' + name);
        else if (name === MARKER) regularFile(path.join(directory, name));
        else if (name !== MANIFEST && !files.delete(name))
            throw Error('Oyun paketinde listelenmemiş dosya: ' + name);
    }
}

async function verifyFile(directory, item, signal) {
    throwIfAborted(signal);
    const file = assertSafePath(path.join(directory, item.path));
    const before = await fsp.lstat(file, { bigint: true });
    if (!before.isFile() || before.nlink !== 1n || before.size !== BigInt(item.bytes)
        || await hashFile(file, signal) !== item.sha256)
        throw Error('Oyun dosyası doğrulanamadı: ' + item.path);
    const after = await fsp.lstat(file, { bigint: true });
    if (['dev', 'ino', 'size', 'mtimeNs', 'ctimeNs'].some(key => before[key] !== after[key]))
        throw Error('Doğrulama sırasında dosya değişti: ' + item.path);
}

// Saves live outside the installation. Both allowMutable modes require the same inventory.
async function verifyPackageDirectory(directory, id, { signal, version } = {}) {
    throwIfAborted(signal);
    directory = assertSafePath(directory);
    const { manifest, files, data } = readManifest(directory, id);
    if (version && version !== manifest.version) throw Error('Oyun sürümü katalogla eşleşmiyor.');
    const published = require('./published-games.json').games.find(g => g.id === id);
    if (manifest.version === published?.version && createHash('sha256').update(data).digest('hex') !== published.manifestSha256)
        throw Error('Oyun dosya listesi doğrulanamadı.');
    await checkInventory(directory, files, signal);
    if (files.size) throw Error('Oyun dosyası eksik: ' + files.keys().next().value);
    for (let i = 0; i < manifest.files.length; i += 6) {
        const batch = manifest.files.slice(i, i + 6).map(item => verifyFile(directory, item, signal));
        for (const result of await Promise.allSettled(batch)) {
            if (result.status === 'rejected') throw result.reason;
        }
    }
    const file = path.join(directory, MANIFEST);
    if (regularFile(file).size !== data.length || !data.equals(await fsp.readFile(file)))
        throw Error('Doğrulama sırasında Oyun manifesti değişti.');
    throwIfAborted(signal);
    return manifest;
}

async function launch({ id, directory, session, createSharedServer, getStatus, observe, getGifts,
    spawnProcess = spawn, showWindow = require('./native-window.cjs').showNativeWindow }) {
    const controller = new AbortController();
    session.disposers.add(() => controller.abort());
    try {
        const game = spec(id);
        const title = session.title;
        directory = assertSafePath(directory);
        session.progress('verifying', title + ' dosyaları kontrol ediliyor…');
        const markerPath = path.join(directory, MARKER);
        const marker = JSON.parse(fs.readFileSync(markerPath, 'utf8').replace(/^\uFEFF/, ''));
        if (!marker?.version || marker.game !== id) throw Error('Kurulum kaydı bulunamadı. Dosyaları onarın.');
        await verifyPackageDirectory(directory, id, { signal: controller.signal, version: marker.version });
        const env = { ...process.env };
        for (const key of Object.keys(env)) {
            if (/^(?:NODE_OPTIONS$|NODE_PATH$|ELECTRON_RUN_AS_NODE$|MNG_(?:TIKTOK_USER|SHARED_LIVE_|LIVE_OWNER_|FORZA_PUBLISHER_)|BOLGE_)/i.test(key))
                delete env[key];
        }
        if (game.shared) {
            const shared = await createSharedServer({ ensureLive: session.ensureLive, getStatus, observe, getGifts, giftProgress: true });
            if (session.closed) {
                await shared.close();
                throw session.error || Error('Oyun açılışı iptal edildi.');
            }
            session.disposers.add(() => shared.close());
            if (!shared.url || !shared.token) throw Error('Ortak yayın bağlantısı hazırlanamadı.');
            Object.assign(env, { MNG_SHARED_LIVE_URL: shared.url, MNG_SHARED_LIVE_TOKEN: shared.token,
                MNG_TIKTOK_USER: String(session.tiktokUser || '') });
        }
        session.progress('starting', title + ' başlatılıyor…');
        const child = session.ownChild(spawnProcess(path.join(directory, game.entry), [], {
            cwd: directory, env, windowsHide: false, stdio: ['ignore', 'pipe', 'pipe']
        }), { name: title, normalExit: true });
        session.nativeChild = child;
        const shown = await session.stage('window', title + ' ekrana getiriliyor…',
            () => showWindow(child.pid, { timeoutMs: 45000 }), 60000);
        if (!shown?.visible || shown.pid !== child.pid)
            throw Error(title + ' penceresi görüntülenemedi.');
        session.markReady(title + ' hazır.');
        return { basarili: true };
    } catch (error) {
        await session.close(error);
        throw session.error || error;
    }
}
module.exports = { supports, validatePackageDirectory, verifyPackageDirectory, launch };
