'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const { PassThrough } = require('node:stream');
const http = require('node:http');
const carrot = require('../lib/carrot-package.cjs');
const vdf = require('../lib/vendor/steam-vdf/lib/index.js');
const { GameLaunchSession } = require('../lib/game-launch-session.cjs');
const { createGameLibrary } = require('../lib/game-library.cjs');
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
const put = async (file, data) => { await fsp.mkdir(path.dirname(file), { recursive: true }); await fsp.writeFile(file, data); };

async function fixture(t) {
    const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'tikmng-carrot-test-'));
    t.after(async () => {
        assert.equal(path.dirname(root), path.resolve(os.tmpdir()));
        assert.match(path.basename(root), /^tikmng-carrot-test-/);
        await fsp.rm(root, { recursive: true, force: true });
    });
    const directory = path.join(root, 'mod');
    const source = path.join(root, 'Steam/steamapps/common/Carrot Planet Demo');
    const manifest = { schemaVersion: 1, type: carrot.TYPE, version: '0.1.0', platform: 'win32-x64',
        steam: { appId: carrot.APP_ID, buildId: '27127388' }, files: [], baseFiles: [] };
    for (const relative of [...carrot.REQUIRED, 'licenses/runtime-notices.txt', 'provenance/mod-source.txt',
        'support/TikMnGAssets/audio/normal.pcm', 'support/TikMnGAssets/gifts/1.png']) {
        const bytes = Buffer.from('our-runtime:' + relative);
        await put(path.join(directory, relative), bytes);
        manifest.files.push({ path: relative, bytes: bytes.length, sha256: sha(bytes) });
    }
    for (const relative of [...carrot.REQUIRED_BASE, 'Game_Data/data.unity3d', 'dstorage.dll', 'dstoragecore.dll', 'FishNet.SDK.Id']) {
        const bytes = relative === 'FishNet.SDK.Id' ? Buffer.alloc(0) : Buffer.from('owned-Steam-fixture:' + relative);
        await put(path.join(source, relative), bytes);
        manifest.baseFiles.push({ path: relative, bytes: bytes.length, sha256: sha(bytes) });
    }
    const proof = { schemaVersion: 1, verified: true, steamBuildId: manifest.steam.buildId,
        gameAssemblySha256: manifest.baseFiles.find(row => row.path === 'GameAssembly.dll').sha256,
        metadataSha256: manifest.baseFiles.find(row => row.path.endsWith('global-metadata.dat')).sha256,
        evidence: 'synthetic-fixture-only; never native certification' };
    const steam = { directory: source, buildId: manifest.steam.buildId };
    const saveManifest = () => put(path.join(directory, 'manifest.json'), JSON.stringify(manifest));
    await saveManifest();
    const f = { root, directory, source, manifest, proof, steam, saveManifest };
    f.prepare = options => carrot.prepareLaunch({ directory, steam, compatibility: proof, packageTrust: f.packageTrust, ...options });
    return f;
}

async function bindPackageTrust(f) {
    const bytes = zip(await Promise.all(['manifest.json', ...f.manifest.files.map(row => row.path)]
        .map(async file => [file, await fsp.readFile(path.join(f.directory, file))])));
    const archive = path.join(f.root, 'trusted-catalog-package.zip');
    await put(archive, bytes);
    f.packageTrust = { version: f.manifest.version, sha256: sha(bytes), bytes: bytes.length, archive };
}

test('Steam update keeps the authenticated private Carrot base and saved actions; damaged copy still fails',async t=>{
 const f=await fixture(t);const first=await f.prepare();
 const actions=path.join(first.game,'control/actions.json');await put(actions,'USER ACTIONS');
 const changed={...f.steam,buildId:'99999998'};
 await put(path.join(f.source,'GameAssembly.dll'),'NEW UNREVIEWED STEAM VERSION');
 const before=await fsp.readFile(path.join(first.game,'GameAssembly.dll'));
 const markerFile=path.join(first.game,'.tikmng-steam-copy.json');
 const marker=JSON.parse(await fsp.readFile(markerFile,'utf8'));await put(markerFile,JSON.stringify({...marker,complete:false}));
 const kept=await f.prepare({steam:changed});assert.equal(kept.preservedBase,true);assert.equal(kept.copiedBytes,0);
 for (const steam of [null, { get directory(){ throw new Error('Steam must not be consulted'); } }]) {
    const local=await f.prepare({steam});
    assert.equal(local.preservedBase,true);assert.equal(local.hashedBaseFiles,0);assert.equal(local.copiedBytes,0);
 }
 assert.deepEqual(await fsp.readFile(path.join(first.game,'GameAssembly.dll')),before);assert.equal(await fsp.readFile(actions,'utf8'),'USER ACTIONS');
 await put(path.join(first.game,'GameAssembly.dll'),'DAMAGED');await assert.rejects(f.prepare({steam:changed}),/desteklenmiyor/);
 await assert.rejects(f.prepare({steam:null}),/İlk kurulum veya onarım/);
 const fresh=await fixture(t);await assert.rejects(fresh.prepare({steam:null}),/İlk kurulum veya onarım/);
 assert.equal(fs.existsSync(path.join(fresh.directory,'game','Game.exe')),false);
});

async function addPackageProof(f, buildId = '99999999') {
    // Synthetic files and a deliberately fictional build, never native acceptance.
    f.manifest.steam.buildId = f.steam.buildId = buildId;
    const evidence = 'verification/native-acceptance.json';
    f.manifest.nativeCompatibility = { ...f.proof, steamBuildId: buildId, evidence,
        status: 'synthetic-fixture-only' };
    const bytes = Buffer.from(JSON.stringify({ ...f.manifest.nativeCompatibility, status: 'passed',
        steps: [{ name: 'synthetic-loader-fixture-only', passed: true }],
        settingsUnchanged: true, originalSteamReadOnly: true,
        note: 'Synthetic loader regression; does not certify Steam or native gameplay.' }));
    await put(path.join(f.directory, evidence), bytes);
    f.manifest.files.push({ path: evidence, bytes: bytes.length, sha256: sha(bytes) });
    await f.saveManifest();
    await bindPackageTrust(f);
}

// Stored ZIP fixture for the real library's path preflight and extraction.
function zip(files) {
    const local = [], central = [];
    let offset = 0;
    for (const [relative, bytes] of files) {
        const name = Buffer.from(relative);
        let crc = 0xffffffff;
        for (const byte of bytes) {
            crc ^= byte;
            for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
        }
        crc = (crc ^ 0xffffffff) >>> 0;
        const entry = Buffer.alloc(30), index = Buffer.alloc(46);
        entry.writeUInt32LE(0x04034b50); entry.writeUInt16LE(20, 4); entry.writeUInt32LE(crc, 14);
        entry.writeUInt32LE(bytes.length, 18); entry.writeUInt32LE(bytes.length, 22); entry.writeUInt16LE(name.length, 26);
        index.writeUInt32LE(0x02014b50); index.writeUInt16LE(20, 4); index.writeUInt16LE(20, 6);
        index.writeUInt32LE(crc, 16); index.writeUInt32LE(bytes.length, 20); index.writeUInt32LE(bytes.length, 24);
        index.writeUInt16LE(name.length, 28); index.writeUInt32LE(offset, 42);
        local.push(entry, name, bytes); central.push(index, name);
        offset += entry.length + name.length + bytes.length;
    }
    const index = Buffer.concat(central), end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
    end.writeUInt32LE(index.length, 12); end.writeUInt32LE(offset, 16);
    return Buffer.concat([...local, index, end]);
}

function session(t) {
    const value = new GameLaunchSession({ game: 'carrot-planet', title: 'HavuçGezegeni', terminate: async child => {
        child.exitCode = 0;
        child.emit('exit', 0);
    } });
    value.ensureLive = () => assert.fail('Launcher fixture must not connect to LIVE');
    t.after(() => value.close());
    return value;
}

test('carrot manifest separates runtime from Steam and rejects missing, duplicate, private and unsafe entries', async t => {
    const f = await fixture(t);
    assert.equal(carrot.validatePackageDirectory(f.directory), true);
    await carrot.verifyPackageDirectory(f.directory);
    const original = JSON.parse(JSON.stringify(f.manifest));
    const cases = [
        m => { m.steam.appId = '5283980'; },
        m => { m.type = 'other-game'; },
        m => { m.files[0].size = m.files[0].bytes; delete m.files[0].bytes; },
        m => { m.files.shift(); },
        m => { m.baseFiles.shift(); },
        m => { m.files.push({ ...m.files[0], path: m.files[0].path.toUpperCase() }); },
        ...['../escape', 'support/Game.exe', 'support/GameAssembly.dll', 'support/Game_Data/data.unity3d',
            'support/TikMnGLauncher/bridge/.env', 'support/TikMnGAssets/control/state.json', 'saves/settings.json']
            .map(file => m => { m.files[0].path = file; }),
        m => { m.files = m.files.filter(row => !row.path.startsWith('licenses/')); },
        m => { m.files = m.files.filter(row => !row.path.startsWith('provenance/')); }
    ];
    for (const change of cases) {
        const changed = JSON.parse(JSON.stringify(original));
        change(changed);
        await put(path.join(f.directory, 'manifest.json'), JSON.stringify(changed));
        assert.equal(carrot.validatePackageDirectory(f.directory), false);
    }
    await f.saveManifest();
    await put(path.join(f.directory, 'unexpected.txt'), 'unlisted');
    await assert.rejects(carrot.verifyPackageDirectory(f.directory), /unlisted/);
});

test('carrot Steam discovery follows libraryfolders, validates app/state, and rejects traversing install names', async t => {
    const f = await fixture(t);
    const launcher = path.join(f.root, 'SteamClient');
    const library = path.join(f.root, 'Steam');
    await put(path.join(launcher, 'steamapps/libraryfolders.vdf'), vdf.stringify({ libraryfolders: { 0: { path: library } } }));
    const state = { appid: carrot.APP_ID, StateFlags: '4', buildid: f.steam.buildId, installdir: 'Carrot Planet Demo' };
    const manifest = path.join(library, 'steamapps/appmanifest_5533940.acf');
    await put(manifest, vdf.stringify({ AppState: state }));
    assert.deepEqual(carrot.findSteamDemo({ roots: [launcher] }), f.steam);
    for (const invalid of [{ installdir: '../escape' }, { appid: '5283980' }, { StateFlags: '2' }, { buildid: '' }]) {
        await put(manifest, vdf.stringify({ AppState: { ...state, ...invalid } }));
        assert.equal(carrot.findSteamDemo({ roots: [launcher] }), null);
    }
});

test('carrot refuses an unverified proof, mismatched native pins/build and overlapping Steam destination before staging', async t => {
    const f = await fixture(t);
    await assert.rejects(f.prepare({ compatibility: { ...f.proof, verified: false } }), /native uyumluluk/);
    await assert.rejects(f.prepare({ compatibility: { ...f.proof, evidence: '' } }), /native uyumluluk/);
    await assert.rejects(f.prepare({ compatibility: { ...f.proof, gameAssemblySha256: 'f'.repeat(64) } }), /does not match/);
    await assert.rejects(f.prepare({ steam: { ...f.steam, buildId: '1' } }), /desteklenmiyor/);
    await assert.rejects(f.prepare({ steam: { ...f.steam, directory: f.directory } }), /must be separate/);
    assert.equal(fs.existsSync(path.join(f.directory, 'game')), false);
    assert.equal(fs.existsSync(path.join(f.directory, 'saves')), false);
});

test('Steam build 27175814 refuses old and mixed native pins before staging and accepts matching synthetic proof', async t => {
    const f = await fixture(t);
    const pinned = require('../lib/carrot-native-compatibility.json');
    const prior = { schemaVersion: 1, verified: true, steamBuildId: '27155743',
        gameAssemblySha256: '222060590ba62060f3f0f396b02cc887072727809bbfd2bd8523c5f1a83b6fa7',
        metadataSha256: 'd1b4423d3349b826ea9c9501bd5204417e239ad3f29b9869bb16259478b82879',
        evidence: 'historical-tuple-rejection-fixture-only' };
    assert.equal(pinned.steamBuildId, '27175814');
    assert.equal(pinned.gameAssemblySha256, '4b762c1a1ba34e1537142e44c34709bdba8ef06ad9d6dfe405d03c2fe1dc4ef2');
    assert.equal(pinned.metadataSha256, '65f6b63747054c5a76aa95772d0c904d4048b3cb29043d7f7b3e7c91f874a593');
    const assembly = f.manifest.baseFiles.find(row => row.path === 'GameAssembly.dll');
    const metadata = f.manifest.baseFiles.find(row => row.path.endsWith('global-metadata.dat'));
    f.manifest.version = '0.1.6'; f.manifest.steam.buildId = f.steam.buildId = pinned.steamBuildId;
    assembly.sha256 = pinned.gameAssemblySha256; metadata.sha256 = pinned.metadataSha256;
    await f.saveManifest();
    // Only this temporary package index uses the real pins. Rejection happens
    // before staging; these dummy files cannot certify actual native startup.
    for (const compatibility of [prior, { ...prior, steamBuildId: pinned.steamBuildId },
        { ...prior, ...pinned, verified: true, gameAssemblySha256: prior.gameAssemblySha256 },
        { ...prior, ...pinned, verified: true, metadataSha256: prior.metadataSha256 }]) {
        await assert.rejects(f.prepare({ compatibility }), /does not match/);
        assert.equal(fs.existsSync(path.join(f.directory, 'game')), false);
        assert.equal(fs.existsSync(path.join(f.directory, 'saves')), false);
    }
    assembly.sha256 = f.proof.gameAssemblySha256; metadata.sha256 = f.proof.metadataSha256;
    await f.saveManifest();
    const result = await f.prepare({ compatibility: { ...f.proof, steamBuildId: pinned.steamBuildId } });
    assert.equal(result.version, '0.1.6');
});

test('legacy packages use the embedded fallback and unknown builds cannot bypass compatibility', async t => {
    const f = await fixture(t);
    assert.equal(Object.hasOwn(f.manifest, 'nativeCompatibility'), false);
    await assert.rejects(carrot.prepareLaunch({ directory: f.directory, steam: f.steam }), /does not match/);
    const pinned = require('../lib/carrot-native-compatibility.json');
    f.manifest.steam.buildId = f.steam.buildId = pinned.steamBuildId;
    f.manifest.baseFiles.find(row => row.path === 'GameAssembly.dll').sha256 = pinned.gameAssemblySha256;
    f.manifest.baseFiles.find(row => row.path.endsWith('global-metadata.dat')).sha256 = pinned.metadataSha256;
    await f.saveManifest();
    // The default embedded proof now permits preparation, but synthetic Steam
    // bytes still fail integrity. This is not native opening evidence.
    await assert.rejects(carrot.prepareLaunch({ directory: f.directory, steam: f.steam }), /Steam demo integrity/);
    assert.equal(JSON.parse(await fsp.readFile(path.join(f.directory, 'game/.tikmng-steam-copy.json'))).complete, false);
});

test('future package proof matches its complete manifest tuple and verifies indexed evidence before staging', async t => {
    const f = await fixture(t);
    await addPackageProof(f);
    const sourceBefore = await Promise.all(f.manifest.baseFiles.map(async row => {
        const file = path.join(f.source, row.path);
        const s = await fsp.stat(file, { bigint: true });
        return [sha(await fsp.readFile(file)), s.ino, s.size, s.mtimeNs, s.ctimeNs, s.birthtimeNs, s.nlink];
    }));
    assert.equal(carrot.validatePackageDirectory(f.directory), true);
    await carrot.verifyPackageDirectory(f.directory);
    const prepare = () => carrot.prepareLaunch({ directory: f.directory, steam: f.steam, packageTrust: f.packageTrust });
    const first = await prepare();
    assert.equal(first.hashedBaseFiles, f.manifest.baseFiles.length);
    assert.equal((await prepare()).cachedFiles, f.manifest.baseFiles.length);
    const evidence = path.join(f.directory, f.manifest.nativeCompatibility.evidence);
    const bytes = await fsp.readFile(evidence), stat = await fsp.stat(evidence);
    await fsp.writeFile(evidence, Buffer.alloc(bytes.length, 88));
    await fsp.utimes(evidence, stat.atime, stat.mtime);
    await assert.rejects(prepare(), /package integrity.*verification\/native-acceptance.json/);
    await fsp.writeFile(evidence, bytes);
    const before = JSON.stringify(f.manifest);
    let reads = 0;
    const readFile = fs.createReadStream;
    // Changing only the proof must invalidate the authenticated package hash
    // cache even when all file descriptors and file identities stay unchanged.
    t.mock.method(fs, 'createReadStream', function (file, ...args) {
        if (file === evidence) reads++;
        return readFile.call(this, file, ...args);
    });
    await prepare();
    const priorReads = reads;
    f.manifest.nativeCompatibility.status = 'synthetic-revised-report-label';
    await f.saveManifest();
    await assert.rejects(prepare(), /not bound to a trusted catalog package SHA/);
    await bindPackageTrust(f);
    await prepare();
    assert.ok(reads > priorReads, 'a changed proof rehashes its evidence');
    assert.notEqual(JSON.stringify(f.manifest), before);
    assert.deepEqual(await Promise.all(f.manifest.baseFiles.map(async row => {
        const file = path.join(f.source, row.path);
        const s = await fsp.stat(file, { bigint: true });
        return [sha(await fsp.readFile(file)), s.ino, s.size, s.mtimeNs, s.ctimeNs, s.birthtimeNs, s.nlink];
    })), sourceBefore, 'original Steam bytes and metadata remain read-only');
});

test('invalid, mixed and conflicting package proofs fail closed instead of falling back to a supplied valid proof', async t => {
    const f = await fixture(t);
    await addPackageProof(f, f.proof.steamBuildId);
    const original = structuredClone(f.manifest);
    const changes = [
        m => { m.nativeCompatibility = null; },
        m => { m.nativeCompatibility = []; },
        m => { m.nativeCompatibility.schemaVersion = 2; },
        m => { m.nativeCompatibility.schemaVersion = '1'; },
        m => { m.nativeCompatibility.verified = false; },
        m => { m.nativeCompatibility.verified = 'true'; },
        m => { m.nativeCompatibility.evidence = ''; },
        m => { m.nativeCompatibility.evidence = ' '; },
        m => { m.nativeCompatibility.evidence = '../verification/native-acceptance.json'; },
        m => { m.nativeCompatibility.evidence = 'verification/missing.json'; },
        m => { m.nativeCompatibility.evidence = 'support/TikMnG.Carrot.dll'; },
        m => { m.nativeCompatibility.evidence = 'Verification/native-acceptance.json'; },
        m => { m.files = m.files.filter(row => row.path !== m.nativeCompatibility.evidence); },
        m => { m.files.find(row => row.path === m.nativeCompatibility.evidence).bytes = 0; },
        m => { m.nativeCompatibility.steamBuildId = 'unknown'; },
        m => { m.nativeCompatibility.steamBuildId = Number(m.steam.buildId); },
        m => { m.nativeCompatibility.steamBuildId = '99999999'; },
        m => { m.nativeCompatibility.gameAssemblySha256 = 'a'.repeat(64); },
        m => { m.nativeCompatibility.metadataSha256 = 'b'.repeat(64); },
        m => { m.nativeCompatibility.gameAssemblySha256 = 'f'.repeat(63); },
        m => { m.nativeCompatibility.metadataSha256 = 'B'.repeat(64); },
        m => { m.steam.buildId = '99999999'; },
        m => { m.baseFiles.find(row => row.path === 'GameAssembly.dll').sha256 = 'a'.repeat(64); },
        m => { m.baseFiles.find(row => row.path.endsWith('global-metadata.dat')).sha256 = 'b'.repeat(64); },
        m => {
            const pinned = require('../lib/carrot-native-compatibility.json');
            m.steam.buildId = m.nativeCompatibility.steamBuildId = pinned.steamBuildId;
        }
    ];
    for (const change of changes) {
        const manifest = structuredClone(original); change(manifest);
        await put(path.join(f.directory, 'manifest.json'), JSON.stringify(manifest));
        assert.equal(carrot.validatePackageDirectory(f.directory), false);
        await assert.rejects(f.prepare(), /native uyumluluk|compatibility|evidence/);
        assert.equal(fs.existsSync(path.join(f.directory, 'game')), false);
        assert.equal(fs.existsSync(path.join(f.directory, 'saves')), false);
    }
});

test('a declared future proof never authorizes damaged evidence or runtime files and checks the installed Steam build', async t => {
    const f = await fixture(t);
    await addPackageProof(f);
    await assert.rejects(f.prepare({ steam: { ...f.steam, buildId: '99999998' } }), /desteklenmiyor/);
    for (const relative of [f.manifest.nativeCompatibility.evidence, 'support/TikMnG.Carrot.dll']) {
        const file = path.join(f.directory, relative), bytes = await fsp.readFile(file);
        await fsp.writeFile(file, Buffer.alloc(bytes.length, 88));
        await assert.rejects(f.prepare(), /package integrity/);
        assert.equal(fs.existsSync(path.join(f.directory, 'game')), false);
        await fsp.writeFile(file, bytes);
    }
});

test('changing a package manifest during evidence hashing cannot authorize native preparation', async t => {
    const f = await fixture(t);
    await addPackageProof(f);
    const readStream = fs.createReadStream;
    t.mock.method(fs, 'createReadStream', function (file, ...args) {
        if (file === path.join(f.directory, f.manifest.nativeCompatibility.evidence)) {
            const changed = { ...f.manifest, version: '0.1.1' };
            fs.writeFileSync(path.join(f.directory, 'manifest.json'), JSON.stringify(changed));
        }
        return readStream.call(this, file, ...args);
    });
    await assert.rejects(f.prepare(), /manifest changed during verification/);
    assert.equal(fs.existsSync(path.join(f.directory, 'game')), false);
    assert.equal(fs.existsSync(path.join(f.directory, 'saves')), false);
});

test('package proof requires catalog SHA authority and only a MAC-bound manifest receipt survives cache removal', async t => {
    const f = await fixture(t);
    await addPackageProof(f);
    const prepare = packageTrust => carrot.prepareLaunch({ directory: f.directory, steam: f.steam, packageTrust });
    await assert.rejects(prepare(), /not bound to a trusted catalog package SHA/);
    for (const invalid of [{ ...f.packageTrust, sha256: '0'.repeat(64) },
        { ...f.packageTrust, bytes: f.packageTrust.bytes + 1 }, { ...f.packageTrust, version: '0.0.0' },
        { ...f.packageTrust, sha256: null }, { ...f.packageTrust, archive: 'relative.zip' }])
        await assert.rejects(prepare(invalid), /not bound to a trusted catalog package SHA/);
    assert.equal(fs.existsSync(path.join(f.directory, 'game')), false);
    assert.equal(fs.existsSync(path.join(f.directory, 'saves')), false);
    const good = f.packageTrust;
    await prepare(good);
    const marker = path.join(f.directory, 'game/.tikmng-steam-copy.json');
    const receipt = JSON.parse(await fsp.readFile(marker));
    assert.equal(receipt.receipt.value.packageSha256, good.sha256);
    assert.equal(receipt.receipt.value.packageIndexHash, sha(await fsp.readFile(path.join(f.directory, 'manifest.json'))));
    await fsp.unlink(good.archive);
    assert.equal((await prepare()).cachedFiles, f.manifest.baseFiles.length);
    const changed = JSON.parse(await fsp.readFile(marker));
    changed.receipt.value.packageSha256 = '1'.repeat(64);
    await put(marker, JSON.stringify(changed));
    await assert.rejects(prepare(), /not bound to a trusted catalog package SHA/);
    await put(marker, JSON.stringify(receipt));
    f.manifest.nativeCompatibility.status = 'untrusted-local-proof-rewrite';
    await f.saveManifest();
    await assert.rejects(prepare(), /not bound to a trusted catalog package SHA/);
    // A catalog's authenticated content manifest hash is sufficient even if
    // its ZIP is absent, as used by the existing per-file update installer.
    const manifest = await fsp.readFile(path.join(f.directory, 'manifest.json'));
    await prepare({ version: f.manifest.version, sha256: '2'.repeat(64), bytes: 100,
        files: [{ path: 'manifest.json', bytes: manifest.length, sha256: sha(manifest) }] });
});

test('hash-valid evidence rejects failed or pending actual checks and mixed native tuples', async t => {
    const f = await fixture(t);
    await addPackageProof(f);
    const row = f.manifest.files.find(row => row.path === f.manifest.nativeCompatibility.evidence);
    const original = JSON.parse(await fsp.readFile(path.join(f.directory, row.path)));
    const changes = [
        r => { r.status = 'failed'; }, r => { r.status = 'pending'; }, r => { r.status = true; },
        r => { r.steamBuildId = '99999998'; }, r => { r.steamBuild = '99999998'; },
        r => { r.gameAssemblySha256 = 'a'.repeat(64); }, r => { r.metadataSha256 = 'b'.repeat(64); },
        r => { r.settingsUnchanged = false; }, r => { r.originalSteamReadOnly = false; },
        r => { r.error = 'native timeout'; }, r => { r.worldError = 'native hook failed'; },
        r => { r.steps = []; }, r => { r.steps = {}; }, r => { delete r.steps; },
        r => { r.steps[0].passed = false; }, r => { r.steps[0].passed = 'true'; },
        r => { delete r.steps[0].passed; }, r => { r.steps[0].name = ''; },
        r => { r.steps[0].status = 'pending'; }, r => { r.steps[0].worldError = 'failed'; },
        r => { r.steps[0].error = 'failed'; }, r => { r.steps[0].exercised = false; },
        r => { r.steps.push({ ...r.steps[0] }); }, r => { r.steps.push(null); }
    ];
    for (const change of changes) {
        const report = structuredClone(original); change(report);
        const bytes = Buffer.from(JSON.stringify(report));
        row.bytes = bytes.length; row.sha256 = sha(bytes);
        await put(path.join(f.directory, row.path), bytes);
        await f.saveManifest();
        await assert.rejects(carrot.verifyPackageDirectory(f.directory), /evidence must report passed checks/);
    }
    original.steps.push({ name: 'optional-native-special-not-nearby', passed: true, exercised: false });
    const bytes = Buffer.from(JSON.stringify(original));
    row.bytes = bytes.length; row.sha256 = sha(bytes);
    await put(path.join(f.directory, row.path), bytes);
    await f.saveManifest();
    await carrot.verifyPackageDirectory(f.directory);
});

test('default proof authentication reads the real encrypted catalog store without changing settings', async t => {
    const f = await fixture(t);
    await addPackageProof(f);
    const userData = path.join(f.root, 'encrypted-launcher-profile');
    const Module = require('node:module'), load = Module._load;
    const storeFile = require.resolve('electron-store'), cached = require.cache[storeFile];
    delete require.cache[storeFile];
    t.after(() => { if (cached) require.cache[storeFile] = cached; else delete require.cache[storeFile]; });
    const electron = { app: { getPath: () => userData, getVersion: () => '8.0.12' }, ipcMain: { on() {} } };
    t.mock.method(Module, '_load', function (name, ...args) {
        return name === 'electron' ? electron : load.call(this, name, ...args);
    });
    const Store = require('electron-store');
    const store = new Store({ name: 'mng-config', encryptionKey: 'mng-electron-secret-key-2024' });
    const bytes = await fsp.readFile(path.join(f.directory, 'manifest.json'));
    store.set('content_catalog_v1', { games: [{ id: 'carrot-planet', ...f.packageTrust,
        files: [{ path: 'manifest.json', bytes: bytes.length, sha256: sha(bytes) }] }] });
    const before = await fsp.readFile(store.path), stat = await fsp.stat(store.path);
    assert.throws(() => JSON.parse(before.toString('utf8')), 'fixture must actually be encrypted');
    await carrot.prepareLaunch({ directory: f.directory, steam: f.steam });
    assert.deepEqual(await fsp.readFile(store.path), before);
    assert.equal((await fsp.stat(store.path)).mtimeMs, stat.mtimeMs);
});

test('carrot installs from Steam, reuses verified copies, repairs changes and updates only its indexed runtime', async t => {
    const f = await fixture(t);
    const appData = path.join(f.root, 'profile/TikMnG/CarrotPlanet/million-v3-r140-dense/tikmng-actions-v1.json');
    const settings = JSON.stringify({ schema: 1, rules: Array.from({ length: 13 }, (_, i) => ({ giftId: String(i + 1), action: 'collect', amount: i + 1 })) });
    const otherGame = path.join(f.root, 'other-game/settings.json');
    await put(appData, settings);
    await put(otherGame, 'keep other game');
    const sourceHashes = await Promise.all(f.manifest.baseFiles.map(async row => sha(await fsp.readFile(path.join(f.source, row.path)))));
    const first = await f.prepare();
    assert.equal(first.hashedBaseFiles, f.manifest.baseFiles.length);
    assert.ok(first.copiedBytes > 0);
    assert.equal(await fsp.readFile(path.join(first.game, 'TikMnG.Carrot.dll'), 'utf8'), 'our-runtime:support/TikMnG.Carrot.dll');
    const control = path.join(first.game, 'control/inbox/pending.json');
    await put(control, 'pending action');
    const cached = await f.prepare();
    assert.equal(cached.copiedBytes, 0);
    assert.equal(cached.hashedBaseFiles, 0);
    assert.equal(cached.cachedFiles, f.manifest.baseFiles.length);
    const target = path.join(first.game, 'Game.exe');
    const stat = await fsp.stat(target);
    const bytes = await fsp.readFile(target);
    await fsp.writeFile(target, Buffer.alloc(bytes.length, 88));
    await fsp.utimes(target, stat.atime, stat.mtime);
    const repaired = await f.prepare();
    assert.equal(repaired.hashedBaseFiles, 1);
    assert.deepEqual(await fsp.readFile(target), bytes);
    const obsolete = 'support/TikMnGAssets/audio/normal.pcm';
    await fsp.unlink(path.join(f.directory, obsolete));
    f.manifest.files = f.manifest.files.filter(row => row.path !== obsolete);
    const mod = f.manifest.files.find(row => row.path === 'support/TikMnG.Carrot.dll');
    const updated = Buffer.from('new mod revision');
    mod.bytes = updated.length;
    mod.sha256 = sha(updated);
    f.manifest.version = '0.1.1';
    await put(path.join(f.directory, mod.path), updated);
    await f.saveManifest();
    await f.prepare();
    assert.equal(fs.existsSync(path.join(first.game, obsolete.slice(8))), false);
    assert.equal(await fsp.readFile(path.join(first.game, 'TikMnG.Carrot.dll'), 'utf8'), 'new mod revision');
    assert.equal(await fsp.readFile(appData, 'utf8'), settings, 'all 13 saved bindings survive install/repair/update');
    assert.equal(await fsp.readFile(control, 'utf8'), 'pending action');
    await assert.rejects(carrot.verifyPackageDirectory(f.directory), /unlisted/);
    await carrot.verifyPackageDirectory(f.directory, { allowMutable: true });
    assert.equal(await fsp.readFile(otherGame, 'utf8'), 'keep other game');
    assert.deepEqual(await Promise.all(f.manifest.baseFiles.map(async row => sha(await fsp.readFile(path.join(f.source, row.path))))), sourceHashes);
});

test('real game library installs and updates only the Carrot ZIP while preserving another game and Carrot work', async t => {
    const f = await fixture(t), routes = new Map(), packages = new Map();
    await addPackageProof(f, '99999998');
    const server = http.createServer((request, response) => {
        const bytes = routes.get(request.url);
        if (!bytes) { response.writeHead(404).end(); return; }
        response.writeHead(200, { 'Content-Length': bytes.length }); response.end(bytes);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
    const base = 'http://127.0.0.1:' + server.address().port;
    const userData = path.join(f.root, 'launcher-profile'), config = path.join(userData, 'mng-config.json');
    await put(config, 'read-only-catalog-fixture');
    const configStat = await fsp.stat(config);
    const Module = require('node:module'), load = Module._load;
    // The real launcher reads this catalog from its existing encrypted store.
    // This scoped adapter supplies only synthetic catalog authority, never LIVE.
    class Store {
        get store() { return { content_catalog_v1: { games: [...packages].map(([id, pkg]) => ({ id, ...pkg })) } }; }
        get(name) { return this.store[name]; }
    }
    t.mock.method(Module, '_load', function (name, ...args) {
        if (name === 'electron') return { app: { getPath: key => { assert.equal(key, 'userData'); return userData; } } };
        if (name === 'electron-store') return Store;
        return load.call(this, name, ...args);
    });
    const publish = (id, version, bytes) => {
        const route = '/' + id + '-' + version + '.zip';
        routes.set(route, bytes);
        packages.set(id, { version, url: base + route, bytes: bytes.length, sha256: sha(bytes) });
    };
    const archive = async () => zip(await Promise.all(['manifest.json', ...f.manifest.files.map(row => row.path)]
        .map(async file => [file, await fsp.readFile(path.join(f.directory, file))])));
    publish('carrot-planet', '0.1.0', await archive());
    publish('other-game', '1.0.0', zip([['run.txt', Buffer.from('unrelated original')]]));
    const library = createGameLibrary({ root: path.join(f.root, 'library'),
        definitions: { 'carrot-planet': { klasor: 'carrot-planet' }, 'other-game': { klasor: 'other-game' } },
        getPackage: id => packages.get(id),
        preservePaths: id => id === 'carrot-planet' ? carrot.PRESERVED_PATHS : ['saves'],
        validate: (dir, id) => id === 'carrot-planet' ? carrot.validatePackageDirectory(dir) : fs.existsSync(path.join(dir, 'run.txt')) });
    const other = await library.install('other-game');
    await put(path.join(other.path, 'saves/user.json'), 'other user settings');
    const first = await library.install('carrot-planet');
    await carrot.prepareLaunch({ directory: first.path, steam: f.steam });
    await put(path.join(first.path, 'game/control/inbox/queued.json'), 'pending user action');
    const appData = path.join(f.root, 'AppData/TikMnG/CarrotPlanet/million-v3-r140-dense/tikmng-actions-v1.json');
    await put(appData, '13 saved user bindings');
    f.manifest.version = '0.1.1';
    f.manifest.steam.buildId = f.steam.buildId = f.manifest.nativeCompatibility.steamBuildId = '99999999';
    const evidence = f.manifest.files.find(row => row.path === f.manifest.nativeCompatibility.evidence);
    const report = JSON.parse(await fsp.readFile(path.join(f.directory, evidence.path)));
    report.steamBuildId = '99999999';
    const reportBytes = Buffer.from(JSON.stringify(report));
    evidence.sha256 = sha(reportBytes); evidence.bytes = reportBytes.length;
    await put(path.join(f.directory, evidence.path), reportBytes);
    const mod = f.manifest.files.find(row => row.path === 'support/TikMnG.Carrot.dll');
    const updated = Buffer.from('updated Carrot DLL'); mod.bytes = updated.length; mod.sha256 = sha(updated);
    await put(path.join(f.directory, mod.path), updated); await f.saveManifest();
    publish('carrot-planet', '0.1.1', await archive());
    const next = await library.install('carrot-planet');
    assert.notEqual(next.path, first.path);
    assert.equal(next.installedVersion, '0.1.1');
    await carrot.prepareLaunch({ directory: next.path, steam: f.steam });
    assert.equal(await fsp.readFile(path.join(next.path, 'game/TikMnG.Carrot.dll'), 'utf8'), 'updated Carrot DLL');
    assert.equal(await fsp.readFile(path.join(next.path, 'game/control/inbox/queued.json'), 'utf8'), 'pending user action');
    assert.equal(await fsp.readFile(appData, 'utf8'), '13 saved user bindings');
    assert.equal(library.state('other-game').path, other.path);
    assert.equal(library.state('other-game').installedVersion, '1.0.0');
    assert.equal(await fsp.readFile(path.join(other.path, 'run.txt'), 'utf8'), 'unrelated original');
    assert.equal(await fsp.readFile(path.join(other.path, 'saves/user.json'), 'utf8'), 'other user settings');
    packages.set('carrot-planet', { ...packages.get('carrot-planet'), sha256: '0'.repeat(64) });
    await assert.rejects(library.install('carrot-planet', { repair: true }));
    assert.equal(library.state('carrot-planet').path, next.path, 'failed verification never switches the active game');
    assert.equal(await fsp.readFile(config, 'utf8'), 'read-only-catalog-fixture');
    assert.equal((await fsp.stat(config)).mtimeMs, configStat.mtimeMs, 'catalog reads never write launcher settings');
});

test('carrot rejects altered support and original files despite unchanged lengths and restored mtimes', async t => {
    const f = await fixture(t);
    await f.prepare();
    for (const [file, failure] of [[path.join(f.directory, 'support/TikMnG.Carrot.dll'), /package integrity/],
        [path.join(f.source, 'GameAssembly.dll'), /Steam demo integrity/]]) {
        const bytes = await fsp.readFile(file), stat = await fsp.stat(file);
        await fsp.writeFile(file, Buffer.alloc(bytes.length, 88));
        await fsp.utimes(file, stat.atime, stat.mtime);
        if (file.startsWith(f.source)) {
            assert.equal((await f.prepare()).preservedBase, true);
            await fsp.unlink(path.join(f.directory, 'game/GameAssembly.dll'));
        }
        await assert.rejects(f.prepare(), failure);
        await fsp.writeFile(file, bytes);
    }
    await f.prepare();
    const marker = path.join(f.directory, 'game/.tikmng-steam-copy.json');
    const recorded = JSON.parse(await fsp.readFile(marker));
    recorded.receipt.value.files = {};
    await put(marker, JSON.stringify(recorded));
    assert.equal((await f.prepare()).hashedBaseFiles, f.manifest.baseFiles.length, 'unauthenticated receipt cannot skip source hashing');
});

test('carrot cancellation leaves incomplete staging recoverable and refuses redirecting package roots', async t => {
    const f = await fixture(t), controller = new AbortController();
    await assert.rejects(f.prepare({ signal: controller.signal, onProgress: () => controller.abort() }), { name: 'AbortError' });
    const marker = path.join(f.directory, 'game/.tikmng-steam-copy.json');
    assert.equal(JSON.parse(await fsp.readFile(marker)).complete, false);
    await f.prepare();
    assert.equal(JSON.parse(await fsp.readFile(marker)).complete, true);
    const link = path.join(f.root, 'redirected');
    await fsp.symlink(f.directory, link, 'junction');
    assert.equal(carrot.validatePackageDirectory(link), false);
    await assert.rejects(carrot.verifyPackageDirectory(link), { code: 'EUNSAFEPATH' });
});

test('carrot launch uses trusted Electron/dependencies, selected account and one shared owner then releases resources', async t => {
    const f = await fixture(t), s = session(t);
    let spawnOptions, prepareCalls = 0, closes = 0;
    const child = Object.assign(new EventEmitter(), { pid: 900001, exitCode: null, signalCode: null, stdout: new PassThrough(), stderr: new PassThrough() });
    const selected = '@Fixture_Host';
    const getStatus = () => ({ status: 'connected' }), observe = () => () => {}, getGifts = () => [];
    const result = await carrot.launchCarrot({ directory: f.directory, session: s, compatibility: f.proof,
        username: selected, appData: path.join(f.root, 'profile'), electronPath: 'C:/trusted/electron.exe',
        env: { KEEP: 'yes', NODE_OPTIONS: '--require evil', node_path: 'evil', ELECTRON_RUN_AS_NODE: '1',
            CARROT_USER_DATA: 'evil', MNG_LIVE_OWNER_URL: 'stale', MNG_FORZA_PUBLISHER_TOKEN: 'stale', BALLOON_NODE_MODULES: 'evil' },
        readProcesses: async () => [], getStatus, observe, getGifts,
        prepare: async options => { prepareCalls++; return f.prepare(options); },
        resolveDependency: name => { assert.equal(name, 'ws/package.json'); return 'C:/trusted/node_modules/ws/package.json'; },
        createSharedServer: async options => {
            assert.equal(options.ensureLive, s.ensureLive);
            assert.equal(options.getStatus, getStatus); assert.equal(options.observe, observe); assert.equal(options.getGifts, getGifts);
            return { url: 'http://127.0.0.1:33444', token: 'synthetic', close: async () => { closes++; } };
        },
        spawnProcess: (file, args, options) => {
            assert.equal(file, 'C:/trusted/electron.exe');
            assert.deepEqual(args, ['--tikmng-carrot-owner']);
            spawnOptions = options; return child;
        },
        ready: async options => { assert.equal(options.executable, path.join(f.directory, 'game/Game.exe')); return 900002; }
    });
    assert.deepEqual(result, { basarili: true });
    assert.equal(prepareCalls, 1); assert.equal(s.ready, true); assert.equal(s.nativeChild.pid, 900002);
    const env = spawnOptions.env;
    assert.equal(env.CARROT_USER_DATA, path.join(f.root, 'profile/TikMnG/CarrotPlanet/million-v3-r140-dense'));
    assert.equal(env.CARROT_LAUNCH_USERNAME, 'fixture_host');
    assert.equal(env.MNG_SHARED_LIVE_URL, 'http://127.0.0.1:33444');
    assert.equal(path.normalize(env.BALLOON_NODE_MODULES), path.normalize('C:/trusted/node_modules'));
    assert.equal(env.SteamAppId, '5533940'); assert.equal(env.KEEP, 'yes');
    assert.equal(Object.keys(env).some(name => /^(NODE_OPTIONS|NODE_PATH|ELECTRON_RUN_AS_NODE|MNG_LIVE_OWNER_URL|MNG_FORZA_PUBLISHER_TOKEN)$/i.test(name)), false);
    assert.equal(spawnOptions.windowsHide, true);
    await s.close();
    assert.equal(closes, 1);
    assert.equal(fs.existsSync(path.join(f.directory, 'saves/carrot-planet/launch.lock')), false);
});

test('normal launch and reattach use an integrity-checked future package proof without a launcher pin override', async t => {
    const f = await fixture(t), s = session(t);
    await addPackageProof(f);
    let prepares = 0, spawns = 0, owners = 0, closed = 0;
    const child = Object.assign(new EventEmitter(), { pid: 900010, exitCode: null, signalCode: null,
        stdout: new PassThrough(), stderr: new PassThrough() });
    const executable = path.join(f.directory, 'game/Game.exe');
    const options = { directory: f.directory, session: s, appData: path.join(f.root, 'profile'), packageTrust: f.packageTrust,
        readProcesses: async () => [],
        prepare: options => { prepares++; return carrot.prepareLaunch({ ...options, steam: f.steam }); },
        spawnProcess: () => { spawns++; return child; },
        createSharedServer: async options => {
            owners++; assert.equal(options.ensureLive, s.ensureLive);
            return { url: 'http://127.0.0.1:33444', token: 'synthetic', close: async () => { closed++; } };
        },
        resolveDependency: () => 'C:/trusted/node_modules/ws/package.json',
        ready: async options => { assert.equal(options.executable, executable); return 900011; } };
    assert.deepEqual(await carrot.launchCarrot(options), { basarili: true });
    assert.equal(s.ready, true);
    assert.deepEqual([prepares, spawns, owners], [1, 1, 1]);
    await s.close();
    assert.equal(closed, 1);
    const attach = session(t);
    const existing = { ...options, session: attach,
        readProcesses: async () => [{ ProcessId: 900011, ExecutablePath: executable }],
        prepare: () => assert.fail('No preparation of a running game'),
        spawnProcess: () => assert.fail('No second process'),
        createSharedServer: () => assert.fail('No second LIVE owner') };
    assert.deepEqual(await carrot.launchCarrot(existing), { basarili: true, attached: true });
    assert.equal(attach.children.size, 0);
    await attach.close();
    const nativeFile = path.join(f.directory, 'game/GameAssembly.dll');
    const native = await fsp.readFile(nativeFile);
    await fsp.writeFile(nativeFile, Buffer.alloc(native.length, 88));
    await assert.rejects(carrot.launchCarrot({ ...existing, session: session(t) }), /desteklenen Steam demosuyla/);
    await fsp.writeFile(nativeFile, native);
    const evidence = path.join(f.directory, f.manifest.nativeCompatibility.evidence);
    const bytes = await fsp.readFile(evidence);
    await fsp.writeFile(evidence, Buffer.alloc(bytes.length, 88));
    await assert.rejects(carrot.launchCarrot({ ...existing, session: session(t) }), /package integrity/);
    assert.equal(fs.existsSync(path.join(f.directory, 'saves/carrot-planet/launch.lock')), false);
});

test('carrot reuses an exact supported game and refuses unreadable process identity without spawning or staging', async t => {
    const f = await fixture(t), s = session(t);
    await f.prepare();
    const executable = path.join(f.directory, 'game/Game.exe');
    const options = { directory: f.directory, session: s, compatibility: f.proof, appData: path.join(f.root, 'profile'),
        readProcesses: async () => [{ ProcessId: 900002, ExecutablePath: executable }],
        ready: async options => { assert.equal(options.executable, executable); return 900002; },
        prepare: () => assert.fail('Running game cannot be prepared'), spawnProcess: () => assert.fail('No duplicate process'),
        createSharedServer: () => assert.fail('No second LIVE owner') };
    assert.deepEqual(await carrot.launchCarrot(options), { basarili: true, attached: true });
    await s.close();
    const invalid = session(t);
    await assert.rejects(carrot.launchCarrot({ ...options, session: invalid,
        readProcesses: async () => [{ ProcessId: 900002, ExecutablePath: null }] }), /could not be verified/);
    assert.equal(invalid.closed, true);
    const stale = session(t);
    await assert.rejects(carrot.launchCarrot({ ...options, session: stale,
        ready: async () => { throw new Error('existing bridge heartbeat missing'); } }), /heartbeat missing/);
    assert.equal(stale.ready, false);
    assert.equal(stale.children.size, 0, 'an attached user process is never owned or terminated');
});

test('carrot refuses concurrent launches and readiness failure cleans the shared server and lock', async t => {
    const f = await fixture(t), s = session(t);
    const lock = path.join(f.directory, 'saves/carrot-planet/launch.lock');
    await put(lock, JSON.stringify({ pid: process.pid, token: 'another-owner' }));
    await assert.rejects(carrot.launchCarrot({ directory: f.directory, session: s, compatibility: f.proof,
        appData: f.root, readProcesses: async () => [] }), /zaten açık/);
    assert.equal(JSON.parse(await fsp.readFile(lock)).token, 'another-owner');
    await fsp.unlink(lock);
    const retry = session(t);
    let closed = 0;
    const child = Object.assign(new EventEmitter(), { pid: 900005, exitCode: null, signalCode: null, stdout: new PassThrough(), stderr: new PassThrough() });
    await assert.rejects(carrot.launchCarrot({ directory: f.directory, session: retry, compatibility: f.proof,
        appData: f.root, readProcesses: async () => [], prepare: options => f.prepare(options),
        createSharedServer: async () => ({ url: 'http://127.0.0.1:1', token: 'test', close: async () => { closed++; } }),
        spawnProcess: () => child, resolveDependency: () => 'C:/trusted/node_modules/ws/package.json',
        ready: async () => { throw new Error('synthetic ready timeout'); } }), /synthetic ready timeout/);
    assert.equal(closed, 1); assert.equal(retry.closed, true); assert.equal(fs.existsSync(lock), false);
});

test('carrot readiness requires fresh native state, bridge heartbeat and exactly one matching Game.exe', async t => {
    const f = await fixture(t), s = session(t), game = path.join(f.directory, 'game');
    const executable = path.join(game, 'Game.exe');
    const child = { exitCode: null, signalCode: null };
    const old = Date.now() - 10000;
    await put(path.join(game, 'control/state.json'), JSON.stringify({ ready: true }));
    await put(path.join(game, 'control/bridge-ready.json'), JSON.stringify({ at: old }));
    const options = { game, executable, child, session: s, startedAt: Date.now() - 100,
        readProcesses: async () => [{ ProcessId: 900003, ExecutablePath: executable }], timeoutMs: 1 };
    await assert.rejects(carrot.waitForReady(options), /hazır sinyali/);
    await put(path.join(game, 'control/bridge-ready.json'), JSON.stringify({ at: Date.now() }));
    assert.equal(await carrot.waitForReady({ ...options, timeoutMs: 1000 }), 900003);
    await assert.rejects(carrot.waitForReady({ ...options, timeoutMs: 1000,
        readProcesses: async () => [{ ProcessId: 900003, ExecutablePath: executable }, { ProcessId: 900004, ExecutablePath: executable }] }), /Birden fazla/);
    await assert.rejects(carrot.waitForReady({ ...options, child: { exitCode: 1 }, timeoutMs: 1000 }), /hazır olmadan/);
});

test('configured extracted Carrot release package has a complete runtime-only inventory and matching hashes',
    { skip: !process.env.TIKMNG_CARROT_TEST_PACKAGE && 'Main must configure TIKMNG_CARROT_TEST_PACKAGE after building the mod ZIP' }, async () => {
        const manifest = await carrot.verifyPackageDirectory(path.resolve(process.env.TIKMNG_CARROT_TEST_PACKAGE));
        assert.equal(manifest.version, require('../lib/published-games.json').games.find(game => game.id === 'carrot-planet').version);
        assert.equal(manifest.steam.appId, '5533940');
        const proof = manifest.nativeCompatibility || require('../lib/carrot-native-compatibility.json');
        assert.equal(carrot.compatibilityStatus(proof).verified, true);
        assert.equal(manifest.steam.buildId, proof.steamBuildId);
        assert.equal(manifest.baseFiles.find(row => row.path === 'GameAssembly.dll')?.sha256, proof.gameAssemblySha256);
        assert.equal(manifest.baseFiles.find(row => row.path.endsWith('global-metadata.dat'))?.sha256, proof.metadataSha256);
    });
