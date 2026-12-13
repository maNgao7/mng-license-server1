'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { createRequire } = require('node:module');

const root = path.resolve(__dirname, '..');
const registry = require('../lib/published-games.json').games;
const bundled = require('../lib/catalog-defaults.json');
const source = fs.readFileSync(path.join(root, 'lib/platform.cjs'), 'utf8');
const start = source.indexOf('    const gameData = id => {');
const end = source.indexOf('    function makeLibrary(', start);
assert.ok(start >= 0 && end > start, 'production package resolver is present');

function resolve(id, remote) {
    const context = {
        catalog: { games: remote }, bundledCatalog: bundled,
        releasedGames: registry, adminGames: [],
        definitions: Object.fromEntries(registry.map(game => [game.id, game.definition])),
        previewPackages: { descriptor: () => null },
        ctx: { serverURL: () => 'https://mng-license-server1.onrender.com/' },
        require: createRequire(path.join(root, 'lib/platform.cjs')), URL
    };
    vm.runInNewContext(source.slice(start, end) + '\nthis.resolvePackage = packageFor;', context,
        { filename: 'lib/platform.cjs', timeout: 1000 });
    return context.resolvePackage(id, { hasExisting: false });
}

test('metadata-only registry entries keep verified remote and bundled download descriptors', () => {
    const metadataOnly = registry.filter(game => !game.version
        && bundled.games.some(pkg => pkg.id === game.id));
    assert.ok(metadataOnly.some(game => game.id === 'rezervuar-01'));
    const uslu = bundled.games.find(game => game.id === 'rezervuar-01');
    assert.equal(uslu.version, '0.2.10');
    assert.equal(uslu.url, 'https://github.com/maNgao7/mng-license-server1/releases/download/uslu-yaratik-0.2.10/uslu-yaratik.zip');
    assert.equal(uslu.sha256, '9af0e88b203d39b846399665a61fbce1551b4438b0c45177048b28647c299c8b');
    assert.equal(uslu.bytes, 133790898);
    for (const game of metadataOnly) {
        const expected = bundled.games.find(pkg => pkg.id === game.id);
        for (const [origin, remote] of [['remote', bundled.games], ['bundled', []]]) {
            const actual = resolve(game.id, remote);
            for (const key of ['version', 'url', 'sha256', 'bytes']) {
                assert.equal(actual[key], expected[key], `${game.id} ${origin} ${key}`);
            }
            assert.equal(actual.cover, game.cover, `${game.id} retains its cover`);
            assert.equal(actual.title, game.title, `${game.id} retains its display title`);
            assert.ok(!actual.url.includes('/download/game/'), `${game.id} avoids legacy fallback`);
        }
    }
});
