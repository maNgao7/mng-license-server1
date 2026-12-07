'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const baseline = path.resolve(__dirname, '../.release-test-context/widget-split-launcher-compat-8.0.5');
const { updateRelease, checkRelease, files, read, write, digest, NATIVE } = require('../.release-test-context/update-carrot-release.cjs');

function fixture(t) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tikmng-carrot-806-contract-'));
    t.after(() => {
        assert.equal(path.dirname(root), path.resolve(os.tmpdir()));
        assert.match(path.basename(root), /^tikmng-carrot-806-contract-/);
        fs.rmSync(root, { recursive: true, force: true });
    });
    const locations = files(root);
    for (const relative of ['package.json', 'package-lock.json', 'lib/catalog-defaults.json', 'lib/published-games.json']) {
        const destination = path.join(root, 'launcher', relative);
        fs.mkdirSync(path.dirname(destination), { recursive: true });
        fs.copyFileSync(path.join(baseline, relative), destination);
    }
    // Every write, including positive proof fixtures, stays under this unique
    // temporary root. These files are never candidate native acceptance.
    write(locations.proof, { schemaVersion: 1, verified: false, ...NATIVE,
        evidence: 'verification/synthetic-native-evidence.json', scope: 'synthetic unit fixture only' });
    const archive = path.join(root, 'synthetic.zip');
    fs.writeFileSync(archive, 'synthetic mod integrity fixture; not a native game package');
    const options = { root, archive, sha256: digest(archive), bytes: fs.statSync(archive).size };
    return { root, locations, options };
}

test('current release helper advances only Carrot from 8.0.5 and keeps native acceptance separate from mod integrity', t => {
    const { root, locations, options } = fixture(t);
    const before = Object.fromEntries(['package', 'lock', 'catalog', 'published', 'proof'].map(key => [key, fs.readFileSync(locations[key])]));
    assert.throws(() => updateRelease({ ...options, sha256: 'a'.repeat(64) }), /SHA-256/);
    for (const [key, bytes] of Object.entries(before)) assert.deepEqual(fs.readFileSync(locations[key]), bytes, key + ': failed integrity must not write');
    assert.equal(fs.existsSync(locations.contract), false);

    const contract = updateRelease(options);
    assert.equal(contract.launcherVersion, '8.0.7');
    assert.equal(contract.game.version, '0.1.6');
    assert.deepEqual(contract.nativeTarget, NATIVE);
    assert.equal(contract.rollback.launcherVersion, '8.0.5');
    assert.deepEqual(contract.artifacts, ['release/TikMnG-Setup-8.0.7.exe', 'release/TikMnG-8.0.7-Portable.exe', 'release/latest.yml']);
    assert.equal(checkRelease(root, { requireNative: false }).status, 'metadata-ready');
    assert.throws(() => checkRelease(root), /Native acceptance pending/);
    assert.deepEqual(fs.readFileSync(locations.proof), before.proof, 'updating metadata never enables compatibility');
    for (const key of ['catalog', 'published']) {
        const previous = JSON.parse(before[key]), current = read(locations[key]);
        assert.deepEqual(current.games.filter(game => game.id !== 'carrot-planet'), previous.games.filter(game => game.id !== 'carrot-planet'), key);
        assert.deepEqual(current.media, previous.media);
        assert.deepEqual(current.launcher, previous.launcher);
    }
    assert.deepEqual(read(locations.package).dependencies, JSON.parse(before.package).dependencies);
    const priorLock = JSON.parse(before.lock), currentLock = read(locations.lock);
    currentLock.version = priorLock.version;
    currentLock.packages[''].version = priorLock.packages[''].version;
    assert.deepEqual(currentLock, priorLock, 'updating the release cannot change locked dependencies');
});

test('current release check rejects old and mixed proof, contract and evidence hashes without changing files', t => {
    const { root, locations, options } = fixture(t);
    updateRelease(options);
    const proof = { ...read(locations.proof), verified: true };
    write(locations.proof, proof);
    assert.throws(() => checkRelease(root), /evidence file is missing/);
    const evidenceFile = path.join(root, 'launcher', proof.evidence);
    fs.mkdirSync(path.dirname(evidenceFile), { recursive: true });
    const evidence = { schemaVersion: 1, ...NATIVE, scope: 'synthetic unit fixture only; not native certification' };
    write(evidenceFile, evidence);
    assert.equal(checkRelease(root).game.version, '0.1.6', 'matching synthetic fixture exercises the complete checker');

    const prior = read(path.join(baseline, 'lib/carrot-native-compatibility.json'));
    const oldPins = Object.fromEntries(Object.keys(NATIVE).map(key => [key, prior[key]]));
    const variants = [oldPins, ...Object.keys(NATIVE).map(key => ({ [key]: prior[key] }))];
    const contract = read(locations.contract);
    for (const pins of variants) {
        for (const target of ['proof', 'contract', 'evidence']) {
            const file = target === 'evidence' ? evidenceFile : locations[target];
            const original = target === 'proof' ? proof : target === 'contract' ? contract : evidence;
            write(file, target === 'contract' ? { ...contract, nativeTarget: { ...NATIVE, ...pins } } : { ...original, ...pins });
            const before = Object.fromEntries([...Object.values(locations), evidenceFile].map(name => [name, fs.readFileSync(name)]));
            assert.throws(() => checkRelease(root), target === 'proof' ? /Native target mismatch/
                : target === 'contract' ? /Native contract target mismatch/ : /Native acceptance evidence target mismatch/, target + ': ' + JSON.stringify(pins));
            for (const [name, bytes] of Object.entries(before)) assert.deepEqual(fs.readFileSync(name), bytes, 'check is read-only: ' + name);
            write(file, original);
        }
    }
    assert.equal(checkRelease(root).game.version, '0.1.6');
});
