'use strict';
const {verifyPrivateCopy}=require('./verified-private-copy.cjs');

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const vdf = require('./vendor/steam-vdf/lib/index.js');
const { assertSafePath, safeRelativePath, hashFile } = require('./download.cjs');

const APP_ID = '5533940';
const STORE_URL = 'https://store.steampowered.com/app/5533940/';
const TYPE = 'tikmng-carrot-support';
const EXECUTABLE = 'Game.exe';
const DATA = 'Game_Data/';
const NATIVE_COMPATIBILITY = require('./carrot-native-compatibility.json');
const REQUIRED_BASE = [EXECUTABLE, 'GameAssembly.dll', 'UnityPlayer.dll', DATA + 'il2cpp_data/Metadata/global-metadata.dat'];
const REQUIRED = ['support/TikMnG.Carrot.dll', 'support/winhttp.dll', 'support/doorstop_config.ini',
    'support/BepInEx/core/dobby.dll', 'support/dotnet/coreclr.dll', 'support/dotnet/System.Private.CoreLib.dll',
    ...['System.Text.Json', 'System.Text.Encodings.Web', 'System.Collections', 'System.Linq', 'System.Memory',
        'System.Runtime.CompilerServices.Unsafe'].map(name => 'support/' + name + '.dll'),
    'support/TikMnGAssets/gifts.json', 'support/TikMnGLauncher/desktop.cjs',
    ...['actions', 'outgoing', 'catalog', 'sender-profiles', 'portraits', 'dependencies', 'live']
        .map(name => 'support/TikMnGLauncher/bridge/lib/' + name + '.cjs'),
    ...['game-live-client', 'owner', 'live-session', 'gift-normalizer', 'like-normalizer', 'pk-profiles']
        .map(name => 'support/TikMnGLauncher/bridge/runtime/' + name + '.cjs')];
const PRESERVED_PATHS = ['game', 'saves'];
const key = value => path.resolve(value).toLowerCase();
const overlaps = (a, b) => key(a) === key(b) || key(a).startsWith(key(b) + path.sep) || key(b).startsWith(key(a) + path.sep);

function findSteamDemo({ roots, env = process.env, readFile = file => fs.readFileSync(file, 'utf8'),
    isFile = file => { try { const s = fs.statSync(assertSafePath(file)); return s.isFile() && s.size > 0; } catch { return false; } } } = {}) {
    const candidates = roots ? [...roots] : [path.join(env['ProgramFiles(x86)'] || 'C:/Program Files (x86)', 'Steam'),
        path.join(env.ProgramFiles || 'C:/Program Files', 'Steam')];
    if (!roots) {
        try {
            const text = execFileSync('reg.exe', ['query', 'HKCU\\Software\\Valve\\Steam', '/v', 'SteamPath'],
                { encoding: 'utf8', windowsHide: true, timeout: 1500, stdio: ['ignore', 'pipe', 'ignore'] });
            const match = /SteamPath\s+REG_SZ\s+(.+)/i.exec(text);
            if (match) candidates.unshift(match[1].trim());
        } catch {}
        for (let code = 67; code <= 90; code++) candidates.push(String.fromCharCode(code) + ':/SteamLibrary');
    }
    const seen = new Set();
    for (let index = 0; index < candidates.length && index < 256; index++) {
        const root = candidates[index];
        if (typeof root !== 'string' || !path.isAbsolute(root) || seen.has(key(root))) continue;
        seen.add(key(root));
        try {
            const folders = vdf.parse(readFile(path.join(root, 'steamapps/libraryfolders.vdf'))).libraryfolders;
            for (const item of Object.values(folders || {})) {
                const folder = typeof item === 'string' ? item : item?.path;
                if (typeof folder === 'string' && path.isAbsolute(folder) && !seen.has(key(folder))) candidates.push(folder);
            }
        } catch {}
        try {
            const state = vdf.parse(readFile(path.join(root, `steamapps/appmanifest_${APP_ID}.acf`))).AppState;
            if (String(state?.appid) !== APP_ID || !(Number(state.StateFlags) & 4) || !/^\d+$/.test(String(state.buildid))) continue;
            const name = state.installdir;
            if (typeof name !== 'string' || name.length > 200) continue;
            safeRelativePath(name);
            if (name.includes('/')) continue;
            const directory = assertSafePath(path.join(root, 'steamapps/common', name));
            if (REQUIRED_BASE.every(file => isFile(path.join(directory, file)))) return { directory, buildId: String(state.buildid) };
        } catch {}
    }
    return null;
}

function allowedFile(relative) {
    safeRelativePath(relative);
    if (/(?:^|\/)(?:control|interop|unity-libs|cache|logs|userdata|saves|portraits|qa|\.git|\.env[^/]*)(?:\/|$)/i.test(relative)
        || /(?:^|\/)(?:GameAssembly|Assembly-CSharp|UnityPlayer|steam_api(?:64)?)\.dll$/i.test(relative)
        || /(?:^|\/)(?:Game\.exe|[^/]*_Data)(?:\/|$)/i.test(relative))
        throw new Error('Original Steam files and private data cannot be distributed.');
    if (relative === 'README.md' || /^(?:licenses|provenance)\/.+/.test(relative)
        || /^verification\/[A-Za-z0-9._-]+\.json$/.test(relative)) return relative;
    if (/^support\/(?:TikMnG\.Carrot\.dll|winhttp\.dll|doorstop_config\.ini|BepInEx\/core\/dobby\.dll|System\.[A-Za-z.]+\.dll|dotnet\/.+|TikMnGAssets\/.+|TikMnGLauncher\/(?:desktop\.cjs|package\.json|bridge\/.+))$/.test(relative)) return relative;
    throw new Error('Unknown Carrot package file: ' + relative);
}

function baseFile(relative) {
    safeRelativePath(relative);
    if (!([EXECUTABLE, 'GameAssembly.dll', 'UnityPlayer.dll', 'UnityCrashHandler64.exe', 'baselib.dll',
        'dstorage.dll', 'dstoragecore.dll', 'FishNet.SDK.Id', 'steam_appid.txt', 'CREDITS.txt'].includes(relative)
        || [DATA, 'D3D12/', 'Licenses/'].some(prefix => relative.startsWith(prefix))))
        throw new Error('Invalid original demo file: ' + relative);
    return relative;
}

function entries(items, validate) {
    if (!Array.isArray(items) || !items.length || items.length > 25000) throw new Error('Invalid carrot file index.');
    const result = new Map();
    for (const item of items) {
        const relative = validate(item?.path);
        const id = relative.normalize('NFC').toLowerCase();
        if (result.has(id) || !/^[a-f0-9]{64}$/.test(item.sha256) || !Number.isSafeInteger(item.bytes) || item.bytes < 0)
            throw new Error('Invalid carrot file descriptor.');
        result.set(id, item);
    }
    for (const name of result.keys()) {
        const parts = name.split('/');
        while (parts.pop() && parts.length) if (result.has(parts.join('/'))) throw new Error('Carrot index contains overlapping paths.');
    }
    return result;
}

function readManifest(directory) {
    const file = assertSafePath(path.join(directory, 'manifest.json'));
    if (fs.statSync(file).size > 8 * 1024 ** 2) throw new Error('Carrot manifest is too large.');
    const bytes = fs.readFileSync(file);
    const manifest = JSON.parse(bytes.toString('utf8'));
    if (manifest.type !== TYPE || manifest.schemaVersion !== 1 || manifest.platform !== 'win32-x64'
        || !/^\d+\.\d+\.\d+$/.test(manifest.version) || manifest.steam?.appId !== APP_ID || !/^\d+$/.test(manifest.steam.buildId))
        throw new Error('Invalid carrot manifest.');
    const files = entries(manifest.files, allowedFile), base = entries(manifest.baseFiles, baseFile);
    for (const file of REQUIRED) if (!files.has(file.toLowerCase()) || !files.get(file.toLowerCase()).bytes) throw new Error('Carrot package is incomplete: ' + file);
    for (const file of REQUIRED_BASE) if (!base.has(file.toLowerCase()) || !base.get(file.toLowerCase()).bytes) throw new Error('Demo file index is incomplete.');
    for (const prefix of ['licenses/', 'provenance/']) if (![...files.values()].some(file => file.path.startsWith(prefix) && file.bytes > 0)) throw new Error('Carrot package requires ' + prefix);
    const result = { manifest, files, base, manifestBytes: bytes.length,
        manifestHash: crypto.createHash('sha256').update(bytes).digest('hex') };
    // Validate declarations here, but do not authorize native startup until
    // verifyPackage has checked their indexed evidence and runtime files.
    if (Object.hasOwn(manifest, 'nativeCompatibility')) packageCompatibility(result);
    return result;
}

function validatePackageDirectory(directory) {
    try {
        const { files } = readManifest(directory);
        return REQUIRED.every(file => {
            const s = fs.statSync(assertSafePath(path.join(directory, file)));
            return s.isFile() && s.size === files.get(file.toLowerCase()).bytes;
        });
    } catch { return false; }
}

async function walk(directory, prefix = '', skipMutable = false) {
    const files = [];
    for (const entry of await fsp.readdir(assertSafePath(directory), { withFileTypes: true })) {
        const name = prefix + entry.name;
        safeRelativePath(name);
        if (entry.isSymbolicLink()) throw new Error('Carrot package links are forbidden.');
        if (skipMutable && !prefix && ['game', 'saves', 'qa', 'userdata'].includes(entry.name) && entry.isDirectory()) continue;
        if (entry.isDirectory()) files.push(...await walk(path.join(directory, entry.name), name + '/', skipMutable));
        else if (entry.isFile()) files.push(name);
        else throw new Error('Unsupported carrot package entry.');
    }
    return files;
}

async function verifyPackage(directory, verified, cached, signal, allowMutable = true) {
    const actual = await walk(directory, '', allowMutable);
    if (actual.some(file => !['manifest.json', '.tikmng-package.json'].includes(file) && !verified.files.has(file.normalize('NFC').toLowerCase()))
        || actual.length !== verified.files.size + 1 + Number(actual.includes('.tikmng-package.json'))) throw new Error('Carrot package contains unlisted files.');
    const receipts = {};
    const items = [...verified.files.values()];
    for (let offset = 0; offset < items.length; offset += 8) {
        const batch = items.slice(offset, offset + 8);
        const checks = await Promise.allSettled(batch.map(async item => {
            signal?.throwIfAborted();
            const file = path.join(directory, item.path);
            const before = await fileIdentity(file);
            if (before.stat.size !== BigInt(item.bytes)) throw new Error('Carrot package integrity failed: ' + item.path);
            if (cached[item.path] !== before.key &&
                (await hashFile(file, signal) !== item.sha256 || await metadata(file) !== before.key)) {
                throw new Error('Carrot package integrity failed: ' + item.path);
            }
            return before.key;
        }));
        checks.forEach((check, index) => {
            if (check.status === 'rejected') throw check.reason;
            receipts[batch[index].path] = check.value;
        });
    }
    if (Object.hasOwn(verified.manifest, 'nativeCompatibility')) await verifyCompatibilityEvidence(directory, verified, signal);
    if (await hashFile(path.join(directory, 'manifest.json'), signal) !== verified.manifestHash)
        throw new Error('Carrot package manifest changed during verification.');
    return receipts;
}

async function verifyPackageDirectory(directory, { signal, allowMutable = false } = {}) {
    const verified = readManifest(directory);
    await verifyPackage(directory, verified, {}, signal, allowMutable);
    return verified.manifest;
}

async function atomicCopy(source, target, sha256, signal) {
    signal?.throwIfAborted();
    assertSafePath(source); assertSafePath(target);
    await fsp.mkdir(path.dirname(target), { recursive: true });
    const temporary = target + '.tikmng-' + crypto.randomUUID();
    try {
        await fsp.copyFile(source, temporary);
        if (sha256 && await hashFile(temporary, signal) !== sha256) throw new Error('File verification failed: ' + source);
        signal?.throwIfAborted();
        await fsp.rename(temporary, target);
    } finally { await fsp.rm(temporary, { force: true }).catch(() => {}); }
}

async function atomicJson(file, value) {
    assertSafePath(file);
    const temporary = file + '.' + crypto.randomUUID();
    try { await fsp.writeFile(temporary, JSON.stringify(value)); await fsp.rename(temporary, file); }
    finally { await fsp.rm(temporary, { force: true }).catch(() => {}); }
}

// Only launcher-created, MAC-authenticated receipts may skip content reads.
// Package archives cannot contain saves or this key. Timestamps alone are not
// sufficient: include NTFS identity, change time and link count as well.
async function cacheKey(directory) {
    const file = assertSafePath(path.join(directory, 'saves/carrot-planet/.verification-key'));
    await fsp.mkdir(path.dirname(file), { recursive: true });
    try { await fsp.writeFile(file, crypto.randomBytes(32), { flag: 'wx', mode: 0o600 }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    const bytes = await fsp.readFile(assertSafePath(file));
    if (bytes.length !== 32 || (await fsp.stat(file)).nlink !== 1) throw new Error('Invalid carrot verification key.');
    return bytes;
}

async function fileIdentity(file) {
    const stat = await fsp.lstat(assertSafePath(file), { bigint: true });
    if (!stat.isFile() || stat.nlink !== 1n) throw new Error('Carrot files must be regular, unlinked files: ' + file);
    const key = ['dev', 'ino', 'size', 'mtimeNs', 'ctimeNs', 'birthtimeNs', 'nlink'].map(name => String(stat[name])).join(':');
    return { stat, key };
}

async function metadata(file) {
    return (await fileIdentity(file)).key;
}

const mac = (key, value) => crypto.createHmac('sha256', key).update(JSON.stringify(value)).digest('hex');
function authentic(key, receipt) {
    if (!receipt?.value || typeof receipt.mac !== 'string' || !/^[a-f0-9]{64}$/.test(receipt.mac)) return false;
    return crypto.timingSafeEqual(Buffer.from(receipt.mac, 'hex'), Buffer.from(mac(key, receipt.value), 'hex'));
}

function compatibilityStatus(proof = NATIVE_COMPATIBILITY) {
    return { verified: proof?.schemaVersion === 1 && proof.verified === true
        && typeof proof.steamBuildId === 'string' && /^\d+$/.test(proof.steamBuildId)
        && [proof.gameAssemblySha256, proof.metadataSha256].every(hash => typeof hash === 'string' && /^[a-f0-9]{64}$/.test(hash))
        && typeof proof.evidence === 'string' && proof.evidence.trim().length > 0,
    message: 'HavuçGezegeni güncel Steam demosu için native uyumluluk doğrulaması bekliyor.' };
}

function assertCompatibility(verified, proof) {
    if (!compatibilityStatus(proof).verified) throw new Error(compatibilityStatus(proof).message);
    if (verified.manifest.steam.buildId !== proof.steamBuildId
        || verified.base.get('gameassembly.dll').sha256 !== proof.gameAssemblySha256
        || verified.base.get((DATA + 'il2cpp_data/Metadata/global-metadata.dat').toLowerCase()).sha256 !== proof.metadataSha256)
        throw new Error('Carrot native compatibility proof does not match this Steam file index.');
}

function packageCompatibility(verified) {
    const proof = verified.manifest.nativeCompatibility;
    assertCompatibility(verified, proof);
    // A package may certify a new complete tuple, never contradict the already
    // verified embedded tuple for the same build or mix its native file pins.
    if (proof.steamBuildId === NATIVE_COMPATIBILITY.steamBuildId
        && (proof.gameAssemblySha256 !== NATIVE_COMPATIBILITY.gameAssemblySha256
            || proof.metadataSha256 !== NATIVE_COMPATIBILITY.metadataSha256))
        throw new Error('Carrot package conflicts with the embedded native compatibility proof.');
    const evidence = verified.files.get(proof.evidence.normalize('NFC').toLowerCase());
    if (!evidence || evidence.path !== proof.evidence || !evidence.bytes
        || !/^verification\/[A-Za-z0-9._-]+\.json$/.test(proof.evidence))
        throw new Error('Carrot native compatibility evidence must be an indexed verification JSON file.');
    return proof;
}

async function verifyCompatibilityEvidence(directory, verified, signal) {
    signal?.throwIfAborted();
    const proof = packageCompatibility(verified), descriptor = verified.files.get(proof.evidence.toLowerCase());
    if (descriptor.bytes > 8 * 1024 ** 2) throw new Error('Carrot native compatibility evidence is too large.');
    const bytes = await fsp.readFile(assertSafePath(path.join(directory, proof.evidence)));
    if (bytes.length !== descriptor.bytes || crypto.createHash('sha256').update(bytes).digest('hex') !== descriptor.sha256)
        throw new Error('Carrot package integrity failed: ' + proof.evidence);
    let report;
    try { report = JSON.parse(bytes.toString('utf8')); }
    catch { throw new Error('Carrot native compatibility evidence is not a JSON report.'); }
    const steps = report?.steps;
    if (report?.status !== 'passed' || report.steamBuildId !== proof.steamBuildId
        || (Object.hasOwn(report, 'steamBuild') && report.steamBuild !== proof.steamBuildId)
        || report.gameAssemblySha256 !== proof.gameAssemblySha256 || report.metadataSha256 !== proof.metadataSha256
        || report.settingsUnchanged !== true || report.originalSteamReadOnly !== true || report.error || report.worldError
        || !Array.isArray(steps) || !steps.length || steps.length > 10000
        || steps.some(step => typeof step?.name !== 'string' || !step.name.trim() || step.passed !== true
            || (Object.hasOwn(step, 'status') && step.status !== 'passed') || step.error || step.worldError)
        || new Set(steps.map(step => step.name)).size !== steps.length || !steps.some(step => step.exercised !== false))
        throw new Error('Carrot native compatibility evidence must report passed checks for the exact Steam tuple.');
    signal?.throwIfAborted();
}

// Reuse the launcher's existing catalog authority, never package-supplied
// metadata or .tikmng-package.json. Read the existing store without allowing
// construction, recovery, defaults or migrations to write any settings.
function trustedPackages() {
    const catalogs = [require('./published-games.json'), require('./catalog-defaults.json')];
    try {
        const { app } = require('electron');
        if (app && fs.existsSync(assertSafePath(path.join(app.getPath('userData'), 'mng-config.json')))) {
            const Store = require('electron-store');
            class ReadOnlyStore extends Store {
                get store() { return super.store; }
                set store(_) { throw new Error('Carrot compatibility cannot write launcher settings.'); }
            }
            const store = new ReadOnlyStore({ name: 'mng-config', encryptionKey: 'mng-electron-secret-key-2024',
                clearInvalidConfig: false, watch: false });
            catalogs.unshift(store.get('content_catalog_v1', null));
        }
    } catch { /* No cached authority: only bundled packages remain trusted. */ }
    return catalogs.flatMap(catalog => Array.isArray(catalog?.games)
        ? catalog.games.filter(game => game.id === 'carrot-planet') : []);
}

async function archiveManifestMatches(archive, manifestHash, signal) {
    const { createRequire } = require('node:module');
    const yauzl = createRequire(require.resolve('extract-zip'))('yauzl');
    return new Promise((resolve, reject) => {
        yauzl.open(archive, { lazyEntries: true, strictFileNames: true }, (error, zip) => {
            if (error) { reject(error); return; }
            let matches = 0, settled = false;
            const finish = (error) => {
                if (settled) return;
                settled = true;
                signal?.removeEventListener('abort', abort);
                zip.close();
                if (error) reject(error); else resolve(matches === 1);
            };
            const abort = () => finish(signal.reason || new Error('Carrot package verification cancelled.'));
            signal?.addEventListener('abort', abort, { once: true });
            zip.on('error', finish);
            zip.on('end', () => finish());
            zip.on('entry', entry => {
                if (settled) return;
                if (!/(?:^|\/)manifest\.json$/.test(entry.fileName)) { zip.readEntry(); return; }
                if (entry.uncompressedSize > 8 * 1024 ** 2) { finish(new Error('Carrot archive manifest is too large.')); return; }
                zip.openReadStream(entry, (error, stream) => {
                    if (error) { finish(error); return; }
                    const hash = crypto.createHash('sha256');
                    let bytes = 0;
                    stream.on('error', finish);
                    stream.on('data', chunk => {
                        bytes += chunk.length;
                        if (bytes > 8 * 1024 ** 2) { stream.destroy(new Error('Carrot archive manifest is too large.')); return; }
                        hash.update(chunk);
                    });
                    stream.on('end', () => {
                        if (settled) return;
                        if (hash.digest('hex') === manifestHash) matches++;
                        zip.readEntry();
                    });
                });
            });
            if (signal?.aborted) abort(); else zip.readEntry();
        });
    });
}

async function authenticatePackageProof(directory, verified, prior, packageTrust, signal) {
    signal?.throwIfAborted();
    // Only this launcher's MAC can retain a catalog-authenticated manifest when
    // the download cache is cleared or the catalog moves on to another version.
    if (prior?.packageIndexHash === verified.manifestHash && /^[a-f0-9]{64}$/.test(prior.packageSha256 || ''))
        return prior.packageSha256;
    const candidates = packageTrust ? [packageTrust] : trustedPackages();
    for (const pkg of candidates) {
        if (!pkg || pkg.version !== verified.manifest.version || typeof pkg.sha256 !== 'string'
            || !/^[a-f0-9]{64}$/.test(pkg.sha256) || !Number.isSafeInteger(pkg.bytes) || pkg.bytes <= 0) continue;
        // Content installs already use catalog-authenticated per-file hashes.
        const manifest = Array.isArray(pkg.files) ? pkg.files.find(file => file?.path === 'manifest.json') : null;
        if (manifest?.sha256 === verified.manifestHash && manifest.bytes === verified.manifestBytes) return pkg.sha256;
        // An explicit trust argument is launcher/test authority, never read
        // from the package. Normal installs locate the library's cached ZIP.
        let archive = packageTrust ? pkg.archive : null;
        if (!archive) {
            const versions = path.dirname(directory), root = path.dirname(versions);
            if (path.basename(versions) !== 'versions' || path.basename(root) !== 'carrot-planet'
                || path.basename(path.dirname(root)) !== '.game-library' || typeof pkg.url !== 'string') continue;
            const identity = crypto.createHash('sha256').update(JSON.stringify([pkg.version, pkg.url, pkg.sha256, pkg.bytes])).digest('hex');
            archive = path.join(root, 'downloads', identity + '.zip');
        }
        if (!path.isAbsolute(archive) || !fs.existsSync(assertSafePath(archive))) continue;
        const before = await fileIdentity(archive);
        if (before.stat.size !== BigInt(pkg.bytes) || await hashFile(archive, signal) !== pkg.sha256) continue;
        if (await archiveManifestMatches(archive, verified.manifestHash, signal) && await metadata(archive) === before.key)
            return pkg.sha256;
    }
    throw new Error('Carrot native compatibility proof is not bound to a trusted catalog package SHA. Repair the game.');
}

async function prepareLaunch({ directory, steam, signal, onProgress = () => {},
    compatibility = NATIVE_COMPATIBILITY, packageTrust }) {
    signal?.throwIfAborted();
    directory = assertSafePath(directory);
    const verified = readManifest(directory);
    const hasPackageProof = Object.hasOwn(verified.manifest, 'nativeCompatibility');
    if (!hasPackageProof) assertCompatibility(verified, compatibility);
    const game = assertSafePath(path.join(directory, 'game'));
    const markerFile = path.join(game, '.tikmng-steam-copy.json');
    let marker;
    if (fs.existsSync(markerFile)) {
        try { marker = JSON.parse(await fsp.readFile(assertSafePath(markerFile), 'utf8')); }
        catch { throw new Error('Unrecognized Carrot installation marker.'); }
        if (marker?.appId !== APP_ID || typeof marker.complete !== 'boolean') throw new Error('Unrecognized Carrot installation marker.');
    }
    if (fs.existsSync(game) && !marker && (await fsp.readdir(game)).length)
        throw new Error('Carrot game directory contains an unrecognized installation. No files were changed.');
    const previousKey = marker?.receipt ? await cacheKey(directory) : null;
    const prior = previousKey && authentic(previousKey, marker.receipt) ? marker.receipt.value : null;
    // The library authenticates the ZIP (including manifest.json) against the
    // catalog SHA before installing it. Package declarations are not a separate
    // trust source: verify every indexed file before using them. Bind our MAC
    // cache to the entire manifest, including proof, evidence, build and base
    // tuples, so a prior package's receipt cannot authorize changed declarations.
    const packageIndexHash = verified.manifestHash;
    const packageFiles = await verifyPackage(directory, verified,
        prior?.packageIndexHash === packageIndexHash ? prior.packageFiles : {}, signal);
    const packageSha256 = hasPackageProof
        ? await authenticatePackageProof(directory, verified, prior, packageTrust, signal) : null;
    if (hasPackageProof) packageCompatibility(verified);
    const indexHash = crypto.createHash('sha256').update(JSON.stringify([...verified.base.values()])).digest('hex');
    const preserved = await verifyPrivateCopy({
        game, base: verified.base, prior, indexHash, signal, assertSafePath, metadata, hashFile,
        identitiesTrusted: marker?.complete === true
    });
    let sourceDirectory;
    if (!preserved) {
        const demo = steam === undefined ? findSteamDemo() : steam;
        if (!demo) throw new Error(`Yerel oyun kopyası hazırlanamıyor. İlk kurulum veya onarım için Steam’den ücretsiz Carrot Planet Demo (${APP_ID}) kurun.`);
        sourceDirectory = assertSafePath(demo.directory);
        if (overlaps(directory, sourceDirectory)) throw new Error('Steam original and mod directories must be separate.');
        if (String(demo.buildId) !== verified.manifest.steam.buildId)
            throw new Error(`Yerel oyun kopyası yok ya da onarım gerekiyor. Bu Steam demo sürümü ilk kurulum veya onarım için desteklenmiyor. Kurulu derleme: ${demo.buildId || 'bilinmiyor'}. Havuç Gezegeni paketinin desteklediği derleme: ${verified.manifest.steam.buildId}.`);
    }
    const sourceKey = preserved ? prior.source : key(sourceDirectory);
    const cache = prior?.indexHash === indexHash && prior.source === sourceKey ? prior.files || {} : {};
    const secret = previousKey || await cacheKey(directory);
    const receipts = {};
    let copied = 0, cachedFiles = 0, hashedBaseFiles = 0, verifiedBytes = 0;
    const totalBytes = [...verified.base.values()].reduce((sum, item) => sum + item.bytes, 0);
    await fsp.mkdir(game, { recursive: true });
    await atomicJson(markerFile, { appId: APP_ID, complete: false, receipt: marker?.receipt });
    for (const item of verified.base.values()) {
        signal?.throwIfAborted();
        const target = assertSafePath(path.join(game, item.path));
        if(preserved){
            receipts[item.path]=preserved[item.path];cachedFiles++;verifiedBytes+=item.bytes;
            onProgress({copiedBytes:copied,verifiedBytes,totalBytes:totalBytes,cachedFiles,hashedBaseFiles,preservedBase:true});continue;
        }
        const source = assertSafePath(path.join(sourceDirectory, item.path));
        const sourceMeta = await metadata(source);
        let targetMeta = fs.existsSync(target) ? await metadata(target) : '';
        if ((await fsp.stat(source)).size !== item.bytes) throw new Error('Steam demo files are incomplete. Verify the demo in Steam.');
        if (cache[item.path]?.source === sourceMeta && cache[item.path]?.target === targetMeta && targetMeta) cachedFiles++;
        else {
            if (await hashFile(source, signal) !== item.sha256 || await metadata(source) !== sourceMeta)
                throw new Error('Steam demo integrity failed: ' + item.path);
            hashedBaseFiles++;
            if (!targetMeta || (await fsp.stat(target)).size !== item.bytes || await hashFile(target, signal) !== item.sha256) {
                await atomicCopy(source, target, item.sha256, signal);
                copied += item.bytes;
            }
            if (await metadata(source) !== sourceMeta) throw new Error('Steam demo changed during preparation.');
            targetMeta = await metadata(target);
        }
        receipts[item.path] = { source: sourceMeta, target: targetMeta };
        verifiedBytes += item.bytes;
        onProgress({ copiedBytes: copied, verifiedBytes, totalBytes, cachedFiles, hashedBaseFiles });
    }
    const installedSupport = [];
    for (const item of verified.files.values()) {
        if (!item.path.startsWith('support/')) continue;
        const relative = item.path.slice(8);
        installedSupport.push(relative);
        const target = assertSafePath(path.join(game, relative));
        if (!fs.existsSync(target) || await hashFile(target, signal) !== item.sha256)
            await atomicCopy(path.join(directory, item.path), target, item.sha256, signal);
    }
    // Only a previous authenticated index can authorize removal of obsolete support.
    // Mutable control files and all AppData saves remain outside this index.
    for (const relative of prior?.supportFiles || []) {
        allowedFile('support/' + relative);
        if (installedSupport.includes(relative)) continue;
        const target = assertSafePath(path.join(game, relative));
        if (fs.existsSync(target)) await fsp.unlink(target);
    }
    signal?.throwIfAborted();
    const value = { indexHash, source: sourceKey, files: receipts, packageIndexHash, packageSha256,
        packageFiles, supportFiles: installedSupport };
    await atomicJson(markerFile, { appId: APP_ID, buildId: verified.manifest.steam.buildId, complete: true, version: verified.manifest.version,
        receipt: { value, mac: mac(secret, value) } });
    return { directory, game, copiedBytes: copied, cachedFiles, hashedBaseFiles, preservedBase:Boolean(preserved), version: verified.manifest.version };
}

async function readGameProcesses() {
    const { stdout } = await new Promise((resolve, reject) => {
        require('node:child_process').execFile(path.join(process.env.SystemRoot || 'C:/Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command',
            "$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false); ConvertTo-Json -Compress -InputObject @(Get-CimInstance Win32_Process -Filter \"Name = 'Game.exe'\" -ErrorAction Stop | Select-Object ProcessId,ExecutablePath)"],
        { windowsHide: true, timeout: 15000, encoding: 'utf8', maxBuffer: 1024 * 1024 }, (error, stdout) => error ? reject(error) : resolve({ stdout }));
    });
    return JSON.parse(stdout.replace(/^\uFEFF/, ''));
}

function matchingProcesses(rows, executable) {
    if (!Array.isArray(rows)) throw new Error('Carrot game processes could not be verified.');
    const normalize = value => path.win32.normalize(value.replace(/^\\\\\?\\/, '')).toLowerCase();
    const target = normalize(executable);
    const matches = [];
    for (const row of rows) {
        if (!Number.isSafeInteger(row?.ProcessId) || row.ProcessId <= 0 || typeof row.ExecutablePath !== 'string'
            || !path.win32.isAbsolute(row.ExecutablePath)) throw new Error('A Game.exe path could not be verified; refusing a second game.');
        if (normalize(row.ExecutablePath) === target) matches.push(row.ProcessId);
    }
    return matches;
}

async function acquireLock(directory) {
    const file = assertSafePath(path.join(directory, 'saves/carrot-planet/launch.lock'));
    await fsp.mkdir(path.dirname(file), { recursive: true });
    const claim = { pid: process.pid, token: crypto.randomUUID() };
    try { await fsp.writeFile(file, JSON.stringify(claim), { flag: 'wx' }); }
    catch (error) {
        if (error.code !== 'EEXIST') throw error;
        const recovery = assertSafePath(file + '.recovery');
        let handle;
        try {
            handle = await fsp.open(recovery, 'wx');
            const old = JSON.parse(await fsp.readFile(file, 'utf8'));
            if (!Number.isSafeInteger(old.pid) || old.pid <= 0) throw new Error('Invalid Carrot launch lock.');
            let alive = true;
            try { process.kill(old.pid, 0); } catch (failure) { if (failure.code === 'ESRCH') alive = false; }
            if (alive) throw new Error('HavuçGezegeni zaten açık veya başlatılıyor.');
            await fsp.unlink(file);
            await fsp.writeFile(file, JSON.stringify(claim), { flag: 'wx' });
        } finally { if (handle) { await handle.close(); await fsp.unlink(recovery); } }
    }
    return async () => {
        const current = JSON.parse(await fsp.readFile(file, 'utf8'));
        if (current.token === claim.token) await fsp.unlink(file);
    };
}

function executableEnvironment(source) {
    const env = { ...source };
    for (const name of Object.keys(env)) if (/^(?:NODE_OPTIONS|NODE_PATH|ELECTRON_RUN_AS_NODE|BALLOON_NODE_MODULES|BALLOON_LIVE_RUNTIME|MNG_TIKTOK_USER)$|^(?:CARROT_|MNG_SHARED_LIVE_|MNG_LIVE_OWNER_|MNG_FORZA_PUBLISHER_|BALLOON_LAUNCH_)/i.test(name)) delete env[name];
    return env;
}

async function waitForReady({ game, executable, child, session, startedAt, signal, readProcesses, timeoutMs = 45000 }) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        signal?.throwIfAborted();
        if (session.closed || child.exitCode != null || child.signalCode != null) throw session.error || new Error('HavuçGezegeni hazır olmadan kapandı.');
        try {
            const heartbeatFile = assertSafePath(path.join(game, 'control/bridge-ready.json'));
            const stateFile = assertSafePath(path.join(game, 'control/state.json'));
            const heartbeat = JSON.parse(await fsp.readFile(heartbeatFile, 'utf8'));
            const state = JSON.parse(await fsp.readFile(stateFile, 'utf8'));
            const stamp = (await fsp.stat(stateFile)).mtimeMs;
            if (state.ready === true && stamp >= startedAt && Date.now() - stamp < 5000
                && Number.isFinite(heartbeat.at) && heartbeat.at >= startedAt && heartbeat.at <= Date.now() + 5000
                && Date.now() - heartbeat.at < 5000) {
                const matches = matchingProcesses(await readProcesses(), executable);
                if (matches.length > 1) throw new Error('Birden fazla HavuçGezegeni süreci bulundu.');
                if (matches.length === 1) return matches[0];
            }
        } catch (error) { if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error; }
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('HavuçGezegeni 45 saniyede hazır sinyali vermedi. Kayıt: ' + path.join(game, 'carrot-runtime.log'));
}

async function launchCarrot({ directory, session, username = session?.tiktokUser || '', appData = process.env.APPDATA,
    getStatus, observe, getGifts, env = process.env, electronPath = process.execPath, launchEntry = null,
    compatibility = NATIVE_COMPATIBILITY, packageTrust, readProcesses = readGameProcesses, prepare = prepareLaunch,
    spawnProcess = spawn, lock = acquireLock, ready = waitForReady,
    resolveDependency = name => require.resolve(name),
    createSharedServer = options => require('./game-live-server.cjs').createGameLiveServer(options) }) {
    const controller = new AbortController();
    session.disposers.add(() => controller.abort());
    let unlock;
    try {
        const verified = readManifest(directory);
        const hasPackageProof = Object.hasOwn(verified.manifest, 'nativeCompatibility');
        if (!hasPackageProof) assertCompatibility(verified, compatibility);
        if (session.closed) throw new Error('HavuçGezegeni açılışı iptal edildi.');
        const selected = String(username).trim().replace(/^@/, '').toLowerCase();
        if (selected && !/^[a-z0-9_.]{2,32}$/.test(selected)) throw new Error('Geçerli bir yayın hesabı seçin.');
        if (!appData || !path.isAbsolute(appData)) throw new Error('Carrot AppData path is required.');
        unlock = await lock(directory);
        const executable = path.join(directory, 'game', EXECUTABLE);
        const existing = matchingProcesses(await readProcesses(), executable);
        if (existing.length > 1) throw new Error('Birden fazla HavuçGezegeni süreci bulundu; ikinci kopya açılmadı.');
        if (existing.length === 1) {
            let proof = compatibility;
            if (hasPackageProof) {
                await verifyPackage(directory, verified, {}, controller.signal);
                const marker = JSON.parse(await fsp.readFile(assertSafePath(path.join(directory, 'game/.tikmng-steam-copy.json')), 'utf8'));
                const secret = marker?.receipt ? await cacheKey(directory) : null;
                const prior = secret && authentic(secret, marker.receipt) ? marker.receipt.value : null;
                await authenticatePackageProof(directory, verified, prior, packageTrust, controller.signal);
                proof = packageCompatibility(verified);
            }
            if (await hashFile(path.join(directory, 'game/GameAssembly.dll')) !== proof.gameAssemblySha256
                || await hashFile(path.join(directory, 'game', DATA + 'il2cpp_data/Metadata/global-metadata.dat')) !== proof.metadataSha256)
                throw new Error('Açık HavuçGezegeni sürümü desteklenen Steam demosuyla eşleşmiyor.');
            const pid = await ready({ game: path.join(directory, 'game'), executable,
                child: { exitCode: null, signalCode: null }, session, startedAt: Date.now(),
                signal: controller.signal, readProcesses });
            session.nativeChild = { pid };
            session.markReady('Açık HavuçGezegeni kullanılıyor; ikinci kopya açılmadı.');
            const monitor = setInterval(() => {
                readProcesses().then(rows => {
                    if (!matchingProcesses(rows, executable).length) void session.close();
                }).catch(error => { void session.close(error); });
            }, 2500);
            monitor.unref();
            session.disposers.add(() => clearInterval(monitor));
            return { basarili: true, attached: true };
        }
        const prepared = await prepare({ directory, signal: controller.signal, compatibility, packageTrust,
            onProgress: () => session.progress('mod', 'HavuçGezegeni dosyaları doğrulanıyor…') });
        if (session.closed) throw new Error('HavuçGezegeni açılışı iptal edildi.');
        const server = await createSharedServer({ ensureLive: session.ensureLive, getStatus, observe, getGifts });
        if (session.closed) { await server.close(); throw new Error('HavuçGezegeni açılışı iptal edildi.'); }
        session.disposers.add(() => server.close());
        const childEnv = { ...executableEnvironment(env),
            CARROT_GAME_ROOT: prepared.game,
            CARROT_USER_DATA: path.join(appData, 'TikMnG/CarrotPlanet/million-v3-r140-dense'),
            CARROT_LAUNCH_USERNAME: selected,
            MNG_SHARED_LIVE_URL: server.url, MNG_SHARED_LIVE_TOKEN: server.token,
            BALLOON_NODE_MODULES: path.dirname(path.dirname(resolveDependency('ws/package.json'))),
            SteamAppId: APP_ID, SteamGameId: APP_ID };
        if (session.closed) throw new Error('HavuçGezegeni açılışı iptal edildi.');
        const startedAt = Date.now();
        const ownerArgs = [...(launchEntry ? [launchEntry] : []), '--tikmng-carrot-owner'];
        const child = session.ownChild(spawnProcess(electronPath, ownerArgs,
            { cwd: prepared.game, env: childEnv, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }), { normalExit: true });
        const release = unlock;
        session.disposers.add(async () => {
            if (child.pid && child.exitCode == null && child.signalCode == null) await new Promise(resolve => {
                const timer = setTimeout(() => { child.removeListener('exit', exited); resolve(); }, 6000);
                const exited = () => { clearTimeout(timer); resolve(); };
                child.once('exit', exited);
            });
            if (!child.pid || child.exitCode != null || child.signalCode != null) await release();
        });
        unlock = null;
        const pid = await ready({ game: prepared.game, executable, child, session, startedAt,
            signal: controller.signal, readProcesses });
        session.nativeChild = { pid };
        session.markReady('HavuçGezegeni hazır. Yayın hesabı launcher üzerinden paylaşılır; B ile eylemleri aç.');
        return { basarili: true };
    } catch (error) {
        controller.abort();
        await session.close(error);
        throw session.error || error;
    } finally { if (unlock) await unlock(); }
}

module.exports = { APP_ID, STORE_URL, TYPE, REQUIRED, REQUIRED_BASE, PRESERVED_PATHS,
    validatePackageDirectory, verifyPackageDirectory, findSteamDemo, prepareLaunch, launchCarrot, compatibilityStatus,
    matchingProcesses, waitForReady, executableEnvironment };

