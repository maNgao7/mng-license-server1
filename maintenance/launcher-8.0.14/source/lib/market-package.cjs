'use strict';
const {verifyPrivateCopy}=require('./verified-private-copy.cjs');

const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const vdf = require('./vendor/steam-vdf/lib/index.js');
const { assertSafePath, safeRelativePath, hashFile } = require('./download.cjs');

const POLICY = require('./market-policy.json');
const APP_ID = POLICY.appId;
const STORE_URL = 'https://store.steampowered.com/app/5603940/';
const TYPE = 'tikmng-market-support';
const EXECUTABLE = POLICY.executable;
const DATA = POLICY.dataDirectory;
const NATIVE_COMPATIBILITY = { schemaVersion: 1, verified: true, steamBuildId: POLICY.steamBuildId,
    nativeHashes: POLICY.pins, windowPatch: POLICY.windowPatch,
    evidence: 'prepare-preview.ps1 native pins; window-player-setting.json offset; source-only compatibility, not new startup QA' };
const REQUIRED_BASE = [EXECUTABLE, ...Object.keys(POLICY.pins), POLICY.windowPatch.path];
const REQUIRED = ['support/winhttp.dll', 'support/doorstop_config.ini', 'support/BepInEx/config/BepInEx.cfg',
    ...POLICY.runtimeCore.map(name => 'support/BepInEx/core/' + name),
    'support/BepInEx/plugins/TikMnGMarket/TikMnG.Market.dll',
    'support/BepInEx/plugins/TikMnGMarket/TikMnG.SoundFilePicker.exe',
    ...['menu-logo.png', 'gift-guide.png', 'default-actions-v1.json', 'sounds/catalog.json']
        .map(name => 'support/BepInEx/plugins/TikMnGMarket/TikMnGAssets/' + name),
    'support/TikMnGAssets/gifts.json', 'support/TikMnGAssets/korku-seansi-menu-v1.png', 'support/TikMnGLauncher/owner.cjs',
    'support/initial-data/story-voice/selected.json', 'support/initial-data/announcer-voice/selected.json',
    ...POLICY.bridge.map(name => 'support/TikMnGLauncher/bridge/' + name),
    ...POLICY.imagePackages.map(name => 'support/TikMnGLauncher/bridge/image-runtime/node_modules/' + name + '/package.json')];
const PRESERVED_PATHS = ['game'];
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
    if (/(?:^|\/)(?:control|logs|userdata|saves|portraits|qa|private_decompile|\.git|\.env[^/]*)(?:\/|$)/i.test(relative)
        || /(?:^|\/)(?:LastCall|Assembly-CSharp|GameAssembly|UnityPlayer|steam_api(?:64)?)\.dll$/i.test(relative)
        || /(?:^|\/)(?:LastCallMarket\.exe|[^/]*_Data|globalgamemanagers)(?:\/|$)/i.test(relative))
        throw new Error('Original Steam files and private data cannot be distributed.');
    if (relative === 'README.md' || /^(?:licenses|provenance)\/[a-zA-Z0-9_.-]+\.(?:txt|md|json)$/.test(relative)) return relative;
    if (REQUIRED.includes(relative)) return relative;
    if (/^support\/(?:TikMnGAssets|BepInEx\/plugins\/TikMnGMarket\/TikMnGAssets)\/gifts\/[a-zA-Z0-9_.-]+\.(?:png|jpg|webp)$/.test(relative)
        || /^support\/BepInEx\/plugins\/TikMnGMarket\/TikMnGAssets\/sounds\/[a-zA-Z0-9_-]{1,64}\.wav$/.test(relative)
        || /^support\/initial-data\/(?:story-voice|announcer-voice)\/(?:selected\.json|[a-zA-Z0-9_-]{1,64}\.wav)$/.test(relative)) return relative;
    const image = 'support/TikMnGLauncher/bridge/image-runtime/node_modules/';
    if (POLICY.imagePackages.some(name => relative.startsWith(image + name + '/'))) return relative;
    throw new Error('Unknown Market package file: ' + relative);
}
function baseFile(relative) {
    safeRelativePath(relative);
    if (!(POLICY.baseRootFiles.includes(relative) || POLICY.basePrefixes.some(prefix => relative.startsWith(prefix))))
        throw new Error('Invalid original demo file: ' + relative);
    return relative;
}

function entries(items, validate) {
    if (!Array.isArray(items) || !items.length || items.length > 25000) throw new Error('Invalid market file index.');
    const result = new Map();
    for (const item of items) {
        const relative = validate(item?.path);
        const id = relative.normalize('NFC').toLowerCase();
        if (result.has(id) || !/^[a-f0-9]{64}$/.test(item.sha256) || !Number.isSafeInteger(item.bytes) || item.bytes < 0)
            throw new Error('Invalid market file descriptor.');
        result.set(id, item);
    }
    for (const name of result.keys()) {
        const parts = name.split('/');
        while (parts.pop() && parts.length) if (result.has(parts.join('/'))) throw new Error('Market index contains overlapping paths.');
    }
    return result;
}

function readManifest(directory) {
    const file = assertSafePath(path.join(directory, 'manifest.json'));
    if (fs.statSync(file).size > 8 * 1024 ** 2) throw new Error('Market manifest is too large.');
    const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (manifest.type !== TYPE || manifest.schemaVersion !== 1 || manifest.platform !== 'win32-x64'
        || !/^\d+\.\d+\.\d+$/.test(manifest.version) || manifest.steam?.appId !== APP_ID || !/^\d+$/.test(manifest.steam.buildId))
        throw new Error('Invalid market manifest.');
    const patch = manifest.windowPatch;
    if (!patch || patch.path !== POLICY.windowPatch.path || !Number.isSafeInteger(patch.offset) || patch.offset < 0
        || patch.before !== 0 || patch.after !== 1
        || ![patch.originalSha256, patch.patchedSha256].every(value => /^[a-f0-9]{64}$/.test(value || '')))
        throw new Error('Invalid Market window patch descriptor.');
    const files = entries(manifest.files, allowedFile), base = entries(manifest.baseFiles, baseFile);
    for (const file of REQUIRED) if (!files.has(file.toLowerCase()) || !files.get(file.toLowerCase()).bytes) throw new Error('Market package is incomplete: ' + file);
    for (const file of REQUIRED_BASE) if (!base.has(file.toLowerCase()) || !base.get(file.toLowerCase()).bytes) throw new Error('Demo file index is incomplete.');
    for (const prefix of ['licenses/', 'provenance/']) if (![...files.values()].some(file => file.path.startsWith(prefix) && file.bytes > 0)) throw new Error('Market package requires ' + prefix);
    const verified = { manifest, files, base };
    // A present but malformed package proof must never fall back to bundled pins.
    if (Object.hasOwn(manifest, 'nativeCompatibility'))
        assertCompatibility(verified, manifest.nativeCompatibility, true);
    return verified;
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
        if (entry.isSymbolicLink()) throw new Error('Market package links are forbidden.');
        if (skipMutable && !prefix && PRESERVED_PATHS.includes(entry.name) && entry.isDirectory()) continue;
        if (entry.isDirectory()) files.push(...await walk(path.join(directory, entry.name), name + '/', skipMutable));
        else if (entry.isFile()) files.push(name);
        else throw new Error('Unsupported market package entry.');
    }
    return files;
}

async function verifyPackage(directory, verified, cached, signal, allowMutable = true) {
    const actual = await walk(directory, '', allowMutable);
    if (actual.some(file => !['manifest.json', '.tikmng-package.json'].includes(file) && !verified.files.has(file.normalize('NFC').toLowerCase()))
        || actual.length !== verified.files.size + 1 + Number(actual.includes('.tikmng-package.json'))) throw new Error('Market package contains unlisted files.');
    const receipts = {};
    const items = [...verified.files.values()];
    for (let offset = 0; offset < items.length; offset += 8) {
        const batch = items.slice(offset, offset + 8);
        const checks = await Promise.allSettled(batch.map(async item => {
            signal?.throwIfAborted();
            const file = path.join(directory, item.path);
            const before = await fileIdentity(file);
            if (before.stat.size !== BigInt(item.bytes)) throw new Error('Market package integrity failed: ' + item.path);
            if (cached[item.path] !== before.key &&
                (await hashFile(file, signal) !== item.sha256 || await metadata(file) !== before.key)) {
                throw new Error('Market package integrity failed: ' + item.path);
            }
            return before.key;
        }));
        checks.forEach((check, index) => {
            if (check.status === 'rejected') throw check.reason;
            receipts[batch[index].path] = check.value;
        });
    }
    return receipts;
}

async function verifyPackageDirectory(directory, { signal, allowMutable = false } = {}) {
    const verified = readManifest(directory);
    // The owner enters here after prepareLaunch. Reuse only our authenticated
    // receipt, bound to this exact index and each file's current NTFS identity.
    // Archive/install verification (allowMutable=false) always reads all bytes.
    let cached = {};
    if (allowMutable) {
        const prior = await readPackageReceipt(directory);
        if (prior?.packageIndexHash === packageIndex(verified)) cached = prior.packageFiles || {};
    }
    await verifyPackage(directory, verified, cached, signal, allowMutable);
    return verified.manifest;
}

const packageIndex = verified => crypto.createHash('sha256').update(JSON.stringify([...verified.files.values()])).digest('hex');

async function readPackageReceipt(directory) {
    try {
        const markerFile = assertSafePath(path.join(directory, 'game/.tikmng-steam-copy.json'));
        const marker = JSON.parse(await fsp.readFile(markerFile, 'utf8'));
        if (marker.appId !== APP_ID || marker.complete !== true) return null;
        const file = path.join(directory, 'game/.tikmng-runtime/verification-key');
        const before = await fileIdentity(file);
        if (before.stat.size !== 32n) return null;
        const secret = await fsp.readFile(file);
        if (await metadata(file) !== before.key || !authentic(secret, marker.receipt)) return null;
        return marker.receipt.value;
    } catch (error) {
        if (error.code === 'ENOENT' || error instanceof SyntaxError) return null;
        throw error;
    }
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
    const file = assertSafePath(path.join(directory, 'game/.tikmng-runtime/verification-key'));
    await fsp.mkdir(path.dirname(file), { recursive: true });
    try { await fsp.writeFile(file, crypto.randomBytes(32), { flag: 'wx', mode: 0o600 }); }
    catch (error) { if (error.code !== 'EEXIST') throw error; }
    const bytes = await fsp.readFile(assertSafePath(file));
    if (bytes.length !== 32 || (await fsp.stat(file)).nlink !== 1) throw new Error('Invalid market verification key.');
    return bytes;
}

async function fileIdentity(file) {
    const stat = await fsp.lstat(assertSafePath(file), { bigint: true });
    if (!stat.isFile() || stat.nlink !== 1n) throw new Error('Market files must be regular, unlinked files: ' + file);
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
    const pinNames = Object.keys(POLICY.pins);
    const hashes = proof?.nativeHashes;
    const patch = proof?.windowPatch;
    const verified = proof?.schemaVersion === 1 && proof.verified === true && /^\d+$/.test(proof.steamBuildId || '')
        && hashes && typeof hashes === 'object' && !Array.isArray(hashes)
        && Object.keys(hashes).length === pinNames.length
        && pinNames.every(name => Object.hasOwn(hashes, name) && /^[a-f0-9]{64}$/.test(hashes[name]))
        && patch && patch.path === POLICY.windowPatch.path && Number.isSafeInteger(patch.offset) && patch.offset >= 0
        && patch.before === 0 && patch.after === 1
        && [patch.originalSha256, patch.patchedSha256].every(hash => /^[a-f0-9]{64}$/.test(hash || ''))
        && patch.originalSha256 !== patch.patchedSha256
        && typeof proof.evidence === 'string' && proof.evidence.trim().length > 0;
    return { verified: !!verified, message: verified ? 'Korku Seansı: pinned Steam Mono demo support.'
        : 'Korku Seansı güncel Steam demosu için native uyumluluk doğrulaması bekliyor.' };
}
function assertCompatibility(verified, proof, packaged = false) {
    if (!compatibilityStatus(proof).verified) throw new Error(compatibilityStatus(proof).message);
    const patch = proof.windowPatch;
    const indexedWindow = verified.base.get(patch.path.toLowerCase());
    const patchKeys = ['path', 'offset', 'before', 'after', 'originalSha256', 'patchedSha256'];
    if (verified.manifest.steam.buildId !== proof.steamBuildId
        || Object.entries(proof.nativeHashes).some(([name, hash]) => {
            const item = verified.base.get(name.toLowerCase());
            return item?.path !== name || item.sha256 !== hash;
        })
        || patchKeys.some(name => verified.manifest.windowPatch[name] !== patch[name])
        || indexedWindow?.path !== patch.path || indexedWindow.sha256 !== patch.originalSha256 || patch.offset >= indexedWindow.bytes
        || (packaged && (!/^[a-f0-9]{64}$/.test(proof.modSha256 || '')
            || verified.files.get('support/bepinex/plugins/tikmngmarket/tikmng.market.dll')?.sha256 !== proof.modSha256)))
        throw new Error('Market native compatibility proof does not match this Steam file index.');
}
function resolveCompatibility(verified, override) {
    const packaged = override === undefined && Object.hasOwn(verified.manifest, 'nativeCompatibility');
    const proof = override === undefined ? (packaged ? verified.manifest.nativeCompatibility : NATIVE_COMPATIBILITY) : override;
    assertCompatibility(verified, proof, packaged);
    return proof;
}
async function installBase(source, target, item, patch, signal) {
    if (item.path !== patch.path) return atomicCopy(source, target, item.sha256, signal);
    const bytes = await fsp.readFile(assertSafePath(source));
    if (crypto.createHash('sha256').update(bytes).digest('hex') !== patch.originalSha256
        || bytes[patch.offset] !== patch.before) throw new Error('Unknown Unity window settings layout.');
    bytes[patch.offset] = patch.after;
    if (crypto.createHash('sha256').update(bytes).digest('hex') !== patch.patchedSha256)
        throw new Error('Unity one-byte window transformation failed.');
    await fsp.mkdir(path.dirname(target), { recursive: true });
    const temporary = target + '.tikmng-' + crypto.randomUUID();
    try { signal?.throwIfAborted(); await fsp.writeFile(assertSafePath(temporary), bytes, { flag: 'wx' });
        signal?.throwIfAborted(); await fsp.rename(temporary, assertSafePath(target)); }
    finally { await fsp.rm(temporary, { force: true }).catch(() => {}); }
}

async function prepareLaunch({ directory, steam = findSteamDemo(), signal, onProgress = () => {},
    compatibility }) {
    signal?.throwIfAborted();
    if (!steam) throw new Error('Önce Steam’den ücretsiz Last Call Market Demo (5603940) kurun.');
    directory = assertSafePath(directory);
    assertSafePath(steam.directory);
    if (overlaps(directory, steam.directory)) throw new Error('Steam original and Market mod directories must be separate.');
    const verified = readManifest(directory);
    compatibility = resolveCompatibility(verified, compatibility);
    const game = assertSafePath(path.join(directory, 'game'));
    const markerFile = path.join(game, '.tikmng-steam-copy.json');
    let marker;
    if (fs.existsSync(markerFile)) {
        try { marker = JSON.parse(await fsp.readFile(assertSafePath(markerFile), 'utf8')); }
        catch { throw new Error('Unrecognized Market installation marker.'); }
        if (marker?.appId !== APP_ID || typeof marker.complete !== 'boolean') throw new Error('Unrecognized Market installation marker.');
    }
    if (fs.existsSync(game) && !marker && (await fsp.readdir(game)).some(name => name !== '.tikmng-runtime'))
        throw new Error('Market game directory contains an unrecognized installation. No files were changed.');
    const previousKey = marker?.receipt ? await cacheKey(directory) : null;
    const prior = previousKey && authentic(previousKey, marker.receipt) ? marker.receipt.value : null;
    onProgress({ phase: 'package' });
    const packageIndexHash = packageIndex(verified);
    const packageFiles = await verifyPackage(directory, verified,
        prior?.packageIndexHash === packageIndexHash ? prior.packageFiles || {} : {}, signal);
    const indexHash = crypto.createHash('sha256').update(JSON.stringify({ baseFiles: [...verified.base.values()],
        windowPatch: compatibility.windowPatch })).digest('hex');
    const cache = prior?.indexHash === indexHash && prior.source === key(steam.directory) ? prior.files || {} : {};
    const steamChanged = String(steam.buildId) !== verified.manifest.steam.buildId;
    let hashedPrivateFiles = 0;
    const privateFiles = new Map([...verified.base.values()].map(item => [key(path.join(game, item.path)), item]));
    onProgress({ phase: 'base' });
    const preserved = steamChanged ? await verifyPrivateCopy({game,base:verified.base,prior,indexHash,complete:marker?.complete === true,signal,assertSafePath,metadata,
        hashFile: async (file, abort) => {
            const item = privateFiles.get(key(file));
            // The helper still checks size and identity before AND after this
            // check. Changed/replaced files must pass a real content hash.
            if (item && prior?.files?.[item.path]?.target === await metadata(file))
                return item.path === compatibility.windowPatch.path ? compatibility.windowPatch.patchedSha256 : item.sha256;
            hashedPrivateFiles++;
            return hashFile(file, abort);
        }, expectedHash:item=>item.path===compatibility.windowPatch.path?compatibility.windowPatch.patchedSha256:item.sha256}) : null;
    if (steamChanged && !preserved)
        throw new Error('Steam demosunun bu sürümü desteklenmiyor. Korku Seansı güncellemesini kontrol edin.');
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
            onProgress({phase:'base',copiedBytes:copied,verifiedBytes,totalBytes:totalBytes,cachedFiles,hashedBaseFiles,preservedBase:true});continue;
        }
        const source = assertSafePath(path.join(steam.directory, item.path));
        const sourceMeta = await metadata(source);
        let targetMeta = fs.existsSync(target) ? await metadata(target) : '';
        if ((await fsp.stat(source)).size !== item.bytes) throw new Error('Steam demo files are incomplete. Verify the demo in Steam.');
        if (cache[item.path]?.source === sourceMeta && cache[item.path]?.target === targetMeta && targetMeta) cachedFiles++;
        else {
            if (await hashFile(source, signal) !== item.sha256 || await metadata(source) !== sourceMeta)
                throw new Error('Steam demo integrity failed: ' + item.path);
            hashedBaseFiles++;
            const expected = item.path === compatibility.windowPatch.path ? compatibility.windowPatch.patchedSha256 : item.sha256;
            if (!targetMeta || (await fsp.stat(target)).size !== item.bytes || await hashFile(target, signal) !== expected) {
                await installBase(source, target, item, compatibility.windowPatch, signal);
                copied += item.bytes;
            }
            if (await metadata(source) !== sourceMeta) throw new Error('Steam demo changed during preparation.');
            targetMeta = await metadata(target);
        }
        receipts[item.path] = { source: sourceMeta, target: targetMeta };
        verifiedBytes += item.bytes;
        onProgress({ phase: 'base', copiedBytes: copied, verifiedBytes, totalBytes, cachedFiles, hashedBaseFiles });
    }
    onProgress({ phase: 'support' });
    const supportItems = [...verified.files.values()].filter(item => item.path.startsWith('support/'));
    const installedSupport = supportItems.map(item => item.path.slice(8)), supportTargets = {};
    const supportCache = prior?.packageIndexHash === packageIndexHash ? prior.supportTargets || {} : {};
    let cachedSupportFiles = 0, hashedSupportFiles = 0;
    const installSupport = async item => {
        signal?.throwIfAborted();
        const relative = item.path.slice(8);
        const target = assertSafePath(path.join(game, relative));
        const before = fs.existsSync(target) ? await fileIdentity(target) : null;
        let targetMeta;
        if (before && before.stat.size === BigInt(item.bytes) && supportCache[relative] === before.key) {
            cachedSupportFiles++;
            targetMeta = before.key;
        } else if (!before || before.stat.size !== BigInt(item.bytes))
            await atomicCopy(path.join(directory, item.path), target, item.sha256, signal);
        else {
            hashedSupportFiles++;
            const hash = await hashFile(target, signal);
            if (await metadata(target) !== before.key) throw new Error('Market support changed during preparation: ' + relative);
            if (hash !== item.sha256) await atomicCopy(path.join(directory, item.path), target, item.sha256, signal);
            else targetMeta = before.key;
        }
        // Keep the identity actually verified above, never a later unverified
        // identity if another writer replaces a cached file during preparation.
        supportTargets[relative] = targetMeta || await metadata(target);
    };
    for (let offset = 0; offset < supportItems.length; offset += 8) {
        const checks = await Promise.allSettled(supportItems.slice(offset, offset + 8).map(installSupport));
        for (const check of checks) if (check.status === 'rejected') throw check.reason;
        onProgress({ phase: 'support', cachedSupportFiles, hashedSupportFiles });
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
    const value = { indexHash, source: preserved ? prior.source : key(steam.directory), files: receipts, packageIndexHash, packageFiles, supportFiles: installedSupport, supportTargets };
    await atomicJson(markerFile, { appId: APP_ID, buildId: verified.manifest.steam.buildId, complete: true, version: verified.manifest.version,
        receipt: { value, mac: mac(secret, value) } });
    return { directory, game, copiedBytes: copied, cachedFiles, hashedBaseFiles, hashedPrivateFiles,
        cachedSupportFiles, hashedSupportFiles, preservedBase:Boolean(preserved), version: verified.manifest.version };
}

async function readGameProcesses() {
    const { stdout } = await new Promise((resolve, reject) => {
        require('node:child_process').execFile(path.join(process.env.SystemRoot || 'C:/Windows', 'System32/WindowsPowerShell/v1.0/powershell.exe'), ['-NoProfile', '-NonInteractive', '-Command',
            "$ErrorActionPreference='Stop'; [Console]::OutputEncoding=[System.Text.UTF8Encoding]::new($false); ConvertTo-Json -Compress -InputObject @(Get-CimInstance Win32_Process -Filter \"Name = 'LastCallMarket.exe'\" -ErrorAction Stop | Select-Object ProcessId,ExecutablePath)"],
        { windowsHide: true, timeout: 15000, encoding: 'utf8', maxBuffer: 1024 * 1024 }, (error, stdout) => error ? reject(error) : resolve({ stdout }));
    });
    return JSON.parse(stdout.replace(/^\uFEFF/, ''));
}

function matchingProcesses(rows, executable) {
    if (!Array.isArray(rows)) throw new Error('Market game processes could not be verified.');
    const normalize = value => path.win32.normalize(value.replace(/^\\\\\?\\/, '')).toLowerCase();
    const target = normalize(executable);
    const matches = [];
    for (const row of rows) {
        if (!Number.isSafeInteger(row?.ProcessId) || row.ProcessId <= 0 || typeof row.ExecutablePath !== 'string'
            || !path.win32.isAbsolute(row.ExecutablePath)) throw new Error('A LastCallMarket.exe path could not be verified; refusing a second game.');
        if (normalize(row.ExecutablePath) === target) matches.push(row.ProcessId);
    }
    return matches;
}

async function acquireLock(directory) {
    const file = assertSafePath(path.join(directory, 'game/.tikmng-runtime/launch.lock'));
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
            if (!Number.isSafeInteger(old.pid) || old.pid <= 0) throw new Error('Invalid Market launch lock.');
            let alive = true;
            try { process.kill(old.pid, 0); } catch (failure) { if (failure.code === 'ESRCH') alive = false; }
            if (alive) throw new Error('Korku Seansı zaten açık veya başlatılıyor.');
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
    for (const name of Object.keys(env)) if (/^(?:NODE_OPTIONS|NODE_PATH|ELECTRON_RUN_AS_NODE|BALLOON_NODE_MODULES|BALLOON_LIVE_RUNTIME|MNG_TIKTOK_USER)$|^(?:CARROT_|MARKET_|MNG_SHARED_LIVE_|MNG_LIVE_OWNER_|MNG_FORZA_PUBLISHER_|BALLOON_LAUNCH_)/i.test(name)) delete env[name];
    return env;
}

async function waitForReady({ game, executable, child, session, startedAt, signal, readProcesses, timeoutMs = 90000 }) {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
        signal?.throwIfAborted();
        if (session.closed || child.exitCode != null || child.signalCode != null) throw session.error || new Error('Korku Seansı hazır olmadan kapandı.');
        try {
            const heartbeatFile = assertSafePath(path.join(game, 'control/market-owner-ready.json'));
            const stateFile = assertSafePath(path.join(game, 'control/state.json'));
            const heartbeat = JSON.parse(await fsp.readFile(heartbeatFile, 'utf8'));
            // The preserved game folder can contain the previous owner's error.
            // Authenticate the current launch before treating any status as fatal.
            const currentHeartbeat = heartbeat.schema === 1
                && Number.isFinite(heartbeat.at) && heartbeat.at >= startedAt
                && heartbeat.at <= Date.now() + 5000 && Date.now() - heartbeat.at < 5000
                && Number.isSafeInteger(heartbeat.ownerPid) && heartbeat.ownerPid > 0
                && (!Number.isSafeInteger(child.pid) || heartbeat.ownerPid === child.pid);
            if (currentHeartbeat && heartbeat.error)
                throw new Error('Market bridge: ' + String(heartbeat.error).slice(0,512));
            const state = JSON.parse(await fsp.readFile(stateFile, 'utf8'));
            const diagnosticFile = assertSafePath(path.join(game, 'control/diagnostics.json'));
            const diagnostics = JSON.parse(await fsp.readFile(diagnosticFile, 'utf8'));
            const stamp = (await fsp.stat(stateFile)).mtimeMs;
            const diagnosticStamp = (await fsp.stat(diagnosticFile)).mtimeMs;
            if (currentHeartbeat && state.ready === true && Date.parse(state.at) >= startedAt && Date.parse(diagnostics.at) >= startedAt
                && diagnosticStamp >= startedAt && Date.now() - diagnosticStamp < 5000
                && heartbeat.gamePid > 0 && stamp >= startedAt && Date.now() - stamp < 5000
                && Number.isFinite(heartbeat.at) && heartbeat.at >= startedAt && heartbeat.at <= Date.now() + 5000
                && Date.now() - heartbeat.at < 5000) {
                const matches = matchingProcesses(await readProcesses(), executable);
                if (matches.length > 1) throw new Error('Birden fazla Korku Seansı süreci bulundu.');
                if (matches.length === 1 && heartbeat.gamePid === matches[0]) return matches[0];
            }
        } catch (error) { if (error.code !== 'ENOENT' && !(error instanceof SyntaxError)) throw error; }
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw new Error('Korku Seansı 90 saniyede hazır sinyali vermedi. Kayıt: ' + path.join(game, 'market-player.log'));
}

async function launchMarket({ directory, session, username = session?.tiktokUser || '', appData = process.env.APPDATA,
    getStatus, observe, getGifts, env = process.env, electronPath = process.execPath, launchEntry = null,
    compatibility, readProcesses = readGameProcesses, prepare = prepareLaunch,
    spawnProcess = spawn, lock = acquireLock, ready = waitForReady,
    resolveDependency = name => require.resolve(name),
    createSharedServer = options => require('./game-live-server.cjs').createGameLiveServer(options) }) {
    const controller = new AbortController();
    session.disposers.add(() => controller.abort());
    let unlock;
    try {
        compatibility = resolveCompatibility(readManifest(directory), compatibility);
        if (session.closed) throw new Error('Korku Seansı açılışı iptal edildi.');
        const selected = String(username).trim().replace(/^@/, '').toLowerCase();
        if (selected && !/^[a-z0-9_.]{2,32}$/.test(selected)) throw new Error('Geçerli bir yayın hesabı seçin.');
        if (!appData || !path.isAbsolute(appData)) throw new Error('Market AppData path is required.');
        unlock = await lock(directory);
        const executable = path.join(directory, 'game', EXECUTABLE);
        const processRows = await readProcesses();
        const existing = matchingProcesses(processRows, executable);
        if (processRows.length !== existing.length) throw new Error('Başka bir Last Call Market süreci açık; ikinci oyun başlatılmadı.');
        if (existing.length > 1) throw new Error('Birden fazla Korku Seansı süreci bulundu; ikinci kopya açılmadı.');
        if (existing.length === 1) {
            if ((await Promise.all(Object.entries(compatibility.nativeHashes).map(async ([name, hash]) =>
                await hashFile(path.join(directory, 'game', name)) === hash))).some(ok => !ok))
                throw new Error('Açık Korku Seansı sürümü desteklenen Steam demosuyla eşleşmiyor.');
            const pid = await ready({ game: path.join(directory, 'game'), executable,
                child: { exitCode: null, signalCode: null }, session, startedAt: Date.now(),
                signal: controller.signal, readProcesses });
            session.nativeChild = { pid };
            session.markReady('Açık Korku Seansı kullanılıyor; ikinci kopya açılmadı.');
            const monitor = setInterval(() => {
                readProcesses().then(rows => {
                    if (!matchingProcesses(rows, executable).length) void session.close();
                }).catch(error => { void session.close(error); });
            }, 2500);
            monitor.unref();
            session.disposers.add(() => clearInterval(monitor));
            return { basarili: true, attached: true };
        }
        let lastProgress = '', lastProgressAt = 0;
        const prepared = await prepare({ directory, signal: controller.signal, compatibility,
            onProgress: progress => {
                const phase = progress?.phase || 'package';
                if (phase === lastProgress && Date.now() - lastProgressAt < 500) return;
                lastProgress = phase; lastProgressAt = Date.now();
                session.progress('mod', ({ package: 'Korku Seansı paketi doğrulanıyor…',
                    base: 'Korku Seansı Steam kopyası doğrulanıyor…', support: 'Korku Seansı mod dosyaları hazırlanıyor…' })[phase]);
            } });
        if (session.closed) throw new Error('Korku Seansı açılışı iptal edildi.');
        const server = await createSharedServer({ ensureLive: session.ensureLive, getStatus, observe, getGifts });
        if (session.closed) { await server.close(); throw new Error('Korku Seansı açılışı iptal edildi.'); }
        session.disposers.add(() => server.close());
        const childEnv = { ...executableEnvironment(env),
            MARKET_GAME_ROOT: prepared.game,
            MARKET_USER_DATA: path.join(appData, 'TikMnG/LastCallMarket/v1'),
            MARKET_LAUNCH_USERNAME: selected,
            MNG_SHARED_LIVE_URL: server.url, MNG_SHARED_LIVE_TOKEN: server.token,
            BALLOON_NODE_MODULES: path.dirname(path.dirname(resolveDependency('ws/package.json'))),
            MARKET_QA: '0', MARKET_IMAGE_MODULES: path.join(prepared.game, 'TikMnGLauncher/bridge/image-runtime/node_modules'),
            SteamAppId: APP_ID, SteamGameId: APP_ID };
        if (session.closed) throw new Error('Korku Seansı açılışı iptal edildi.');
        session.progress('owner', 'Korku Seansı oyun süreci başlatılıyor…');
        const startedAt = Date.now();
        const ownerArgs = [...(launchEntry ? [launchEntry] : []), '--tikmng-market-owner'];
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
        session.markReady('Korku Seansı hazır. Yayın hesabı launcher üzerinden paylaşılır; B ile eylemleri aç.');
        return { basarili: true };
    } catch (error) {
        controller.abort();
        await session.close(error);
        throw session.error || error;
    } finally { if (unlock) await unlock(); }
}

module.exports = { APP_ID, STORE_URL, TYPE, REQUIRED, REQUIRED_BASE, PRESERVED_PATHS,
    validatePackageDirectory, verifyPackageDirectory, findSteamDemo, prepareLaunch, launchMarket, compatibilityStatus,
    matchingProcesses, waitForReady, executableEnvironment, allowedFile, baseFile, NATIVE_COMPATIBILITY };

