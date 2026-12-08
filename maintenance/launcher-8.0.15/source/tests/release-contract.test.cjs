'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
// This is the historical Carrot 8.0.4 helper contract. The current 8.0.5
// package/catalog contract is checked separately in release-current-metadata.
const historicalRoot = path.resolve(__dirname, '../.release-test-context/historical-carrot-8.0.4');
const { updateRelease, checkRelease } = require(path.join(historicalRoot, 'update-carrot-release.cjs'));

test('release helper rejects missing/mismatched integrity before writes and updates only the Carrot contract', t => {
    const candidate = historicalRoot;
    const fixtures = path.join(candidate, 'verification');
    fs.mkdirSync(fixtures, { recursive: true });
    const root = fs.mkdtempSync(path.join(fixtures, 'contract-fixture-'));
    t.after(() => {
        assert.equal(path.dirname(root), fixtures);
        fs.rmSync(root, { recursive: true, force: true });
    });
    const relative = ['launcher/package.json', 'launcher/package-lock.json', 'launcher/lib/catalog-defaults.json', 'launcher/lib/published-games.json', 'launcher/lib/carrot-native-compatibility.json'];
    for (const file of relative) {
        fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
        fs.copyFileSync(path.join(candidate, file), path.join(root, file));
    }
    const before = relative.map(file => fs.readFileSync(path.join(root, file), 'utf8'));
    assert.throws(() => updateRelease({ root }), /Supply --archive/);
    updateRelease({ root, prepare: true });
    assert.throws(() => checkRelease(root), /pending/);
    assert.throws(() => updateRelease({ root, prepare: true }), /already prepared/);
    const archive = path.join(root, 'mismatch.zip');
    fs.writeFileSync(archive, 'synthetic fixture');
    assert.throws(() => updateRelease({ root, sha256: 'a'.repeat(64), bytes: 12, archive }), /byte count/);
    assert.throws(() => updateRelease({ root, sha256: 'a'.repeat(64), bytes: fs.statSync(archive).size, archive }), /SHA-256/);
    assert.throws(() => checkRelease(root), /pending/, 'mismatched ZIP cannot promote the candidate');
    const proofFile = path.join(root, 'launcher/lib/carrot-native-compatibility.json');
    const proof = JSON.parse(fs.readFileSync(proofFile, 'utf8'));
    proof.verified = false; proof.evidence = '';
    fs.writeFileSync(proofFile, JSON.stringify(proof));
    const result = updateRelease({ root, sha256: crypto.createHash('sha256').update(fs.readFileSync(archive)).digest('hex'), bytes: fs.statSync(archive).size, archive });
    assert.equal(result.status, 'metadata-ready');
    assert.throws(() => checkRelease(root), /Native acceptance pending/);
    proof.verified = true; proof.evidence = 'synthetic-native-evidence.json';
    fs.writeFileSync(path.join(root, proof.evidence), JSON.stringify({ scope: 'synthetic test only' }));
    fs.writeFileSync(proofFile, JSON.stringify(proof));
    assert.equal(checkRelease(root).game.version, '0.1.4');
    for (let index = 0; index < relative.length; index++) {
        const old = JSON.parse(before[index]), current = JSON.parse(fs.readFileSync(path.join(root, relative[index]), 'utf8'));
        if (old.games) assert.deepEqual(current.games.filter(game => game.id !== 'carrot-planet'), old.games.filter(game => game.id !== 'carrot-planet'));
        else assert.deepEqual(current.dependencies, old.dependencies, 'existing dependencies are preserved');
    }
});
