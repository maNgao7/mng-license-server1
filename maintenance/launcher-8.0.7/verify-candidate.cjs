'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const Module = require('node:module');
const { createRequire } = Module;
const source = path.join(__dirname, 'source');
const output = 'D:/TikMnG-Orbit-Preview-20261206/launcher-8.0.7';
const builderRoot = 'D:/TikMnG-Forza-0.5.5/launcher/node_modules';
const builderRequire = createRequire(path.join(builderRoot, 'electron-builder/package.json'));
const asar = builderRequire('@electron/asar');
const archive = path.join(output, 'win-unpacked/resources/app.asar');
const previousArchive = 'D:/TikMnG-Carrot-016-Release-20261206/launcher/win-unpacked/resources/app.asar';
const extract = relative => asar.extractFile(archive, path.normalize(relative));
const json = relative => JSON.parse(extract(relative).toString('utf8'));
const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

assert.equal(json('package.json').version, '8.0.7');
const critical = ['main.js', 'preload.js', 'lib/game-announcements.cjs', 'lib/platform.cjs',
    'lib/catalog-defaults.json', 'lib/published-games.json', 'lib/carrot-package.cjs',
    'lib/carrot-native-compatibility.json', 'lib/live-session.cjs', 'lib/shared-live-connection.cjs',
    'lib/game-widget-host.cjs', 'lib/game-widget-specs.cjs', 'lib/native-game-widget.cjs',
    'renderer/workspace.js', 'renderer/widgets/native/vs-split.html'];
for (const relative of critical)
    assert.deepEqual(extract(relative), fs.readFileSync(path.join(source, relative)), 'packaged bytes: ' + relative);

const entries = asar.listPackage(archive);
const paths = new Set(entries.map(name => name.replaceAll('\\', '/').replace(/^\//, '')));
const previousPaths = new Set(asar.listPackage(previousArchive).map(name => name.replaceAll('\\', '/').replace(/^\//, '')));
const extraDependencyFiles = [...paths].filter(name => name.startsWith('node_modules/') && !previousPaths.has(name));
const missingDependencyFiles = [...previousPaths].filter(name => name.startsWith('node_modules/') && !paths.has(name));
assert.deepEqual(missingDependencyFiles, [], 'no shipped dependency files may disappear');
// Reused approved dependencies contain five legacy debug-package ancillary
// files absent from the last archive. Existing dependency bytes and versions
// must still match the shipped build, not just the declared semver ranges.
assert.deepEqual(extraDependencyFiles.sort(), ['Makefile', 'component.json', 'node.js', 'src/debug.js', 'src/inspector-log.js']
    .map(name => 'node_modules/debug/' + name).sort());
let verifiedDependencyFiles = 0;
for (const name of previousPaths) {
    if (!name.startsWith('node_modules/') || !asar.statFile(previousArchive, path.normalize(name)).size) continue;
    assert.equal(hash(extract(name)), hash(asar.extractFile(previousArchive, path.normalize(name))), 'dependency bytes: ' + name);
    verifiedDependencyFiles++;
}
for (const prefix of ['/tests/', '/.release-test-context/', '/verification/'])
    assert.ok(!entries.some(name => name.replaceAll('\\', '/').startsWith(prefix)), 'test data packaged: ' + prefix);

const lock = JSON.parse(fs.readFileSync(path.join(source, 'package-lock.json')));
let productionDependencies = 0;
const omittedBuildMetadata = [];
for (const [relative, expected] of Object.entries(lock.packages)) {
    if (!relative || expected.dev) continue;
    if (!paths.has(relative + '/package.json')) {
        assert.ok(!previousPaths.has(relative + '/package.json'), 'dependency unexpectedly removed: ' + relative);
        assert.ok(!Object.hasOwn(json('package.json').dependencies, relative.replace(/^node_modules\//, '')),
            'direct runtime dependency missing: ' + relative);
        omittedBuildMetadata.push(relative);
        continue;
    }
    assert.equal(json(relative + '/package.json').version, expected.version, 'locked dependency: ' + relative);
    productionDependencies++;
}

// Execute the exact bundled module bytes against the exact bundled registry.
const moduleFilename = path.join(source, 'lib/game-announcements.cjs');
const subject = new Module(moduleFilename, module);
subject._compile(extract('lib/game-announcements.cjs').toString('utf8'), moduleFilename);
const values = new Map();
const store = { get: (key, fallback) => values.get(key) ?? fallback, set: (key, value) => values.set(key, value) };
const games = json('lib/published-games.json').games;
const announcements = subject.exports.createGameAnnouncements({ store, games });
assert.deepEqual(announcements.pending(), [{ id: 'carrot-planet-0.1.0', gameId: 'carrot-planet' }]);
announcements.dismiss('carrot-planet-0.1.0');
assert.deepEqual(subject.exports.createGameAnnouncements({ store, games }).pending(), []);

const artifacts = [];
for (const name of ['TikMnG-Setup-8.0.7.exe', 'TikMnG-8.0.7-Portable.exe', 'TikMnG-Setup-8.0.7.exe.blockmap', 'latest.yml']) {
    const bytes = fs.readFileSync(path.join(output, name));
    assert.ok(bytes.length);
    if (name.endsWith('.exe')) assert.equal(bytes.subarray(0, 2).toString(), 'MZ');
    artifacts.push({ file: name, path: path.join(output, name), bytes: bytes.length, sha256: hash(bytes) });
}
const latest = fs.readFileSync(path.join(output, 'latest.yml'), 'utf8');
assert.match(latest, /^version: 8\.0\.7\r?$/m);
assert.match(latest, /TikMnG-Setup-8\.0\.7\.exe/);
const setup = fs.readFileSync(path.join(output, 'TikMnG-Setup-8.0.7.exe'));
assert.equal(latest.match(/^sha512:\s*(\S+)/m)?.[1], crypto.createHash('sha512').update(setup).digest('base64'));
const result = { launcherVersion: '8.0.7', output, source, published: false,
    asarVerified: true, packagedAnnouncementRegression: 'passed', productionDependencies,
    omittedBuildMetadata, shippedDependencyFilesPreserved: true, verifiedDependencyFiles, extraDependencyFiles,
    criticalFiles: critical.map(file => ({ file, sha256: hash(extract(file)) })), artifacts,
    dependencies: { runtime: fs.realpathSync(path.join(source, 'node_modules')),
        builder: JSON.parse(fs.readFileSync(path.join(builderRoot, 'electron-builder/package.json'))).version,
        electron: '31.7.7', dependencyUpgrades: false }, verifiedAt: new Date().toISOString() };
fs.mkdirSync(path.join(__dirname, 'verification'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'verification/artifacts.json'), JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ launcherVersion: result.launcherVersion, asarVerified: true,
    productionDependencies, artifacts, published: false }, null, 2));
