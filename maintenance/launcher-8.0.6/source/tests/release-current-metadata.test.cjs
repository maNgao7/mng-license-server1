'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const context = path.join(root, '.release-test-context');
const historical = path.join(context, 'historical-carrot-8.0.4/launcher');
const baseline = path.resolve(root, '../widget-split-launcher-compat-8.0.5');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const { checkRelease, NATIVE } = require(path.join(context, 'update-carrot-release.cjs'));

test('8.0.6 versions and dependencies preserve the 8.0.5 baseline and historical 8.0.4 fixture', () => {
    const pkg = read(path.join(root, 'package.json'));
    const lock = read(path.join(root, 'package-lock.json'));
    assert.deepEqual([pkg.version, lock.version, lock.packages[''].version], ['8.0.6', '8.0.6', '8.0.6']);
    assert.equal(read(path.join(baseline, 'package.json')).version, '8.0.5');
    assert.equal(read(path.join(historical, 'package.json')).version, '8.0.4');
    assert.deepEqual(pkg.dependencies, read(path.join(baseline, 'package.json')).dependencies);
    assert.deepEqual(lock.packages[''].dependencies, read(path.join(baseline, 'package-lock.json')).packages[''].dependencies);
    // All locked dependency records, not only root dependency ranges, stay pinned.
    const dependencyRecords = value => Object.fromEntries(Object.entries(value.packages).filter(([name]) => name !== ''));
    assert.deepEqual(dependencyRecords(lock), dependencyRecords(read(path.join(baseline, 'package-lock.json'))));
});

test('8.0.6 final Carrot 0.1.6 metadata and native evidence match Steam 27175814', () => {
    const contract = checkRelease(context);
    assert.equal(contract.game.version, '0.1.6');
    assert.deepEqual(contract.nativeTarget, NATIVE);
    const game = read(path.join(root, 'lib/catalog-defaults.json')).games.find(row => row.id === 'carrot-planet');
    assert.match(game.requirements, /build 27175814\b/);
    assert.equal(game.files, undefined, 'stale runtime patches cannot overwrite the new package');
    const published = read(path.join(root, 'lib/published-games.json')).games.find(row => row.id === 'carrot-planet');
    assert.equal(published.files, undefined);
});

test('8.0.6 preserves every unrelated game, split package, media and embedded installer from 8.0.5', () => {
    for (const relative of ['lib/catalog-defaults.json', 'lib/published-games.json']) {
        const current = read(path.join(root, relative));
        const before = read(path.join(baseline, relative));
        assert.equal(current.schemaVersion, before.schemaVersion, relative);
        assert.deepEqual(current.launcher, before.launcher, relative + ': embedded installer');
        assert.deepEqual(current.media, before.media, relative + ': media');
        assert.deepEqual(current.games.filter(game => game.id !== 'carrot-planet'),
            before.games.filter(game => game.id !== 'carrot-planet'), relative + ': only Carrot may change');
    }
});

test('8.0.6 keeps all four existing widget products and shared widget sources byte identical to 8.0.5', () => {
    const files = ['lib/game-widget-host.cjs', 'lib/game-widget-specs.cjs', 'lib/native-game-widget.cjs',
        'lib/widget-changes.cjs', 'lib/widget-delta.cjs', 'renderer/widgets/native-game-transport.js',
        'renderer/widgets/change-transport.js', 'renderer/widgets/state-patch.js',
        'renderer/widgets/native/vs-split.html', 'renderer/widgets/native/puan.mp3',
        ...['vs', 'vs-winners', 'puanlama', 'puanlama-leaderboard'].map(name => 'renderer/widgets/native/' + name + '.html')];
    for (const relative of files) {
        assert.deepEqual(fs.readFileSync(path.join(root, relative)), fs.readFileSync(path.join(baseline, relative)), relative);
    }
});
