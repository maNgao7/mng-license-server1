'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const context = path.join(root, '.release-test-context');
const historical = path.join(context, 'historical-carrot-8.0.4/launcher');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const approved = read(path.join(context, 'approved-split-games.json'));
const targets = new Map([['profile-contest', approved['profile-contest']], ['vs', approved['tiktok-vs']], ['puanlama', approved['tiktok-vs']]]);

test('8.0.5 current metadata matches the approved split packages and preserves Carrot, Duel and unrelated games', () => {
    const pkg = read(path.join(root, 'package.json'));
    const lock = read(path.join(root, 'package-lock.json'));
    assert.deepEqual([pkg.version, lock.version, lock.packages[''].version], ['8.0.5', '8.0.5', '8.0.5']);
    assert.equal(read(path.join(historical, 'package.json')).version, '8.0.4');
    assert.equal(approved['profile-contest'].version, '0.4.2');
    assert.equal(approved['tiktok-vs'].version, '7.0.5');
    for (const relative of ['lib/catalog-defaults.json', 'lib/published-games.json']) {
        const current = read(path.join(root, relative));
        const before = read(path.join(historical, relative));
        assert.equal(current.schemaVersion, before.schemaVersion);
        assert.deepEqual(current.launcher, before.launcher, 'embedded installer record remains unchanged before build');
        assert.deepEqual(current.media, before.media);
        assert.deepEqual(current.games.filter(game => !targets.has(game.id)), before.games.filter(game => !targets.has(game.id)), 'unrelated games including Carrot 0.1.4 and Duel 0.5.16 stay identical');
        for (const [id, metadata] of targets) {
            const rows = current.games.filter(game => game.id === id);
            // VS/Puanlama are existing catalog aliases, absent from the
            // historical published-native-game definitions. Do not invent rows.
            if (relative.endsWith('published-games.json') && !before.games.some(game => game.id === id)) {
                assert.equal(rows.length, 0);
                continue;
            }
            assert.equal(rows.length, 1, relative + ': ' + id);
            const row = rows[0];
            assert.match(metadata.sha256, /^[a-f0-9]{64}$/);
            assert.ok(Number.isSafeInteger(metadata.bytes) && metadata.bytes > 0);
            assert.equal(row.version, metadata.version);
            assert.equal(row.sha256, metadata.sha256);
            assert.equal(row.bytes, metadata.bytes);
            assert.equal(row.url, 'https://github.com/maNgao7/mng-license-server1/releases/download/' + metadata.id + '-' + metadata.version + '/' + metadata.file);
            assert.equal(row.files, undefined, 'stale runtime patches cannot overwrite the new package');
            if (row.definition) assert.equal(row.definition.paketSurumu, metadata.version);
        }
        if (relative.endsWith('catalog-defaults.json')) {
            require('../lib/content-catalog.cjs').validateCatalog(current, {serverURL: 'https://tikmng.com/'});
        }
    }
    assert.deepEqual(read(path.join(root, 'lib/carrot-native-compatibility.json')), read(path.join(historical, 'lib/carrot-native-compatibility.json')));
    assert.deepEqual(pkg.dependencies, read(path.join(historical, 'package.json')).dependencies);
    assert.deepEqual(lock.packages[''].dependencies, read(path.join(historical, 'package-lock.json')).packages[''].dependencies);
});
