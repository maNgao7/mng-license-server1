'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { createRequire } = require('node:module');
const { checkRelease } = require('./update-carrot-release.cjs');

async function main() {
    const contract = checkRelease();
    const builderRequire = createRequire('D:/TikMnG-Forza-0.5.5/launcher/node_modules/electron-builder/package.json');
    const asar = builderRequire('@electron/asar');
    const archive = path.join(__dirname, 'release/win-unpacked/resources/app.asar');
    const json = relative => JSON.parse(asar.extractFile(archive, relative).toString('utf8'));
    assert.equal(json('package.json').version, contract.launcherVersion);
    const proof = json('lib/carrot-native-compatibility.json');
    assert.equal(proof.verified, true);
    assert.equal(proof.steamBuildId, contract.nativeTarget.steamBuildId);
    assert.equal(proof.gameAssemblySha256, contract.nativeTarget.gameAssemblySha256);
    assert.equal(proof.metadataSha256, contract.nativeTarget.metadataSha256);
    for (const relative of ['lib/catalog-defaults.json', 'lib/published-games.json']) {
        const record = json(relative).games.find(game => game.id === contract.game.id);
        for (const key of ['version', 'url', 'sha256', 'bytes']) assert.equal(record[key], contract.game[key], relative + ': ' + key);
    }
    for (const relative of ['main.js', 'lib/platform.cjs', 'lib/carrot-package.cjs', 'lib/carrot-native-compatibility.json', 'lib/carrot-owner-entry.cjs', 'lib/live-session.cjs', 'lib/shared-live-connection.cjs']) {
        const source = fs.readFileSync(path.join(__dirname, 'launcher', relative));
        assert.deepEqual(asar.extractFile(archive, relative), source, 'Packaged bytes differ: ' + relative);
    }
    const artifacts = [];
    for (const name of ['TikMnG-Setup-8.0.4.exe', 'TikMnG-8.0.4-Portable.exe', 'TikMnG-Setup-8.0.4.exe.blockmap', 'latest.yml']) {
        const file = path.join(__dirname, 'release', name);
        const data = fs.readFileSync(file);
        assert.ok(data.length > 0, 'Empty artifact: ' + name);
        artifacts.push({ file: name, bytes: data.length, sha256: crypto.createHash('sha256').update(data).digest('hex') });
    }
    const latest = fs.readFileSync(path.join(__dirname, 'release/latest.yml'), 'utf8');
    assert.match(latest, /version: 8\.0\.4(?:\r?\n|$)/);
    assert.match(latest, /TikMnG-Setup-8\.0\.4\.exe/);
    const setupBytes = fs.readFileSync(path.join(__dirname, 'release/TikMnG-Setup-8.0.4.exe'));
    assert.equal(latest.match(/^sha512:\s*(\S+)/m)?.[1], crypto.createHash('sha512').update(setupBytes).digest('base64'));
    const metadata = { launcherVersion: contract.launcherVersion, game: contract.game, artifacts,
        asarVerified: true, published: false, verifiedAt: new Date().toISOString() };
    fs.mkdirSync(path.join(__dirname, 'verification'), { recursive: true });
    fs.writeFileSync(path.join(__dirname, 'verification/artifacts.json'), JSON.stringify(metadata, null, 2) + '\n');
    console.log(JSON.stringify(metadata, null, 2));
}

main().catch(error => { console.error(error); process.exitCode = 1; });
