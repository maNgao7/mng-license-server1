'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const resources = require('../lib/game-resources.cjs');

function workspace() {
    const nodes = new Map();
    const fragments = [], notes = [];
    function element() {
        return { innerHTML: '', disabled: false, fragments,
            setAttribute() {}, addEventListener() {},
            before: node => notes.push(node),
            insertAdjacentHTML: (_position, html) => fragments.push(html),
            querySelector(selector) {
                if (!nodes.has(selector)) nodes.set(selector, element());
                return nodes.get(selector);
            },
            querySelectorAll: () => [] };
    }
    const context = { window: { mngAPI: {}, addEventListener() {}, TikMnGEntryVideos: { create: () => ({}) } },
        document: { getElementById: () => null, createElement: element, addEventListener() {} }, URL };
    const filename = path.join(__dirname, '../renderer/workspace.js');
    const source = fs.readFileSync(filename, 'utf8').replace(/\}\)\(\);\s*$/, `
        renderMedia = () => {};
        globalThis.subject = { state, cover, description, gameCategory, renderGame, newGames };
    })();`);
    vm.runInNewContext(source, context, { filename });
    return { ...context.subject, nodes, fragments, notes, body: element() };
}

test('Carrot detail resolves its own PNG, native instructions and official demo without any legacy card', () => {
    const ui = workspace();
    const game = { id: 'carrot-planet', ad: 'HavuçGezegeni', installed: true, steamDemo: { installed: true },
        nativeCompatibility: { verified: true }, giftGuide: resources.getGuide('carrot-planet') };
    assert.equal(game.giftGuide.filename, 'TikMnG-Havuc-Gezegeni-Hediyeler.png');
    assert.equal(game.giftGuide.sha256, '160a20acfad53b92b1296f3409ea4c32bed54523871f992820fe29bc9fdfdcf1');
    ui.state.data = { games: [game] }; ui.state.game = game.id;
    assert.equal(ui.gameCategory(game), 'tikmng');
    assert.equal(ui.newGames.has(game.id), true);
    assert.match(ui.cover(game), /assets\/game-covers\/carrot-planet\.png/);
    assert.match(ui.description(game), /havuçları topla/);
    ui.renderGame(ui.body);
    const markup = ui.body.innerHTML + ui.fragments.join('');
    assert.match(markup, /<h2>HavuçGezegeni<\/h2>/);
    assert.match(markup, /https:\/\/store.steampowered.com\/app\/5533940\//);
    assert.match(markup, /data-action="arena-demo-refresh"/);
    assert.match(markup, /oyun içindeki B panelinden/);
    assert.match(markup, /seçtiğin hesap oyunla paylaşılır/);
    assert.match(markup, /data-gift-guide="carrot-planet"/);
    assert.equal(ui.nodes.get('[data-play]'), undefined, 'verified installed game is not disabled');
});

test('Carrot catalogs cannot downgrade the bundled hotfix; current/newer remote packages and other game precedence remain supported', () => {
    const source = fs.readFileSync(path.join(__dirname, '../lib/platform.cjs'), 'utf8');
    const match = source.match(/const gameData = id => \{[\s\S]*?\n    \};/);
    assert.ok(match, 'platform catalog resolver remains present');
    const fallback = require('../lib/published-games.json').games.find(game => game.id === 'carrot-planet');
    const current = { id: 'carrot-planet', version: '0.1.9', url: 'https://github.com/example/new.zip', bytes: 12345, sha256: 'a'.repeat(64) };
    const context = { require, adminGames: [], catalog: { games: [] }, bundledCatalog: { games: [] },
        releasedGames: [fallback, { id: 'other', title: 'existing public title' }] };
    const resolve = vm.runInNewContext('(' + match[0].replace('const gameData = ', '').replace(/;$/, '') + ')', context);
    assert.equal(resolve('carrot-planet').url, fallback.url);
    for (const version of ['0.1.0', '0.1.1', '0.1.2', '0.1.3', '0.1.4', '0.1.5', '0.1.6', '0.1.7', '0.1.8', 'legacy']) {
        context.catalog.games = [{ ...current, version }];
        for (const key of ['version', 'url', 'bytes', 'sha256']) assert.equal(resolve('carrot-planet')[key], fallback[key]);
    }
    for (const version of ['0.1.9', '0.1.10']) {
        context.catalog.games = [{ ...current, version }, { id: 'other', title: 'old catalog title' }];
        for (const key of ['version', 'url', 'bytes', 'sha256']) assert.equal(resolve('carrot-planet')[key], { ...current, version }[key]);
    }
    assert.equal(resolve('carrot-planet').cover, 'carrot-planet');
    assert.equal(resolve('other').title, 'existing public title');
});

test('Carrot still offers Play without Steam and blocks unverified compatibility or unpublished downloads', () => {
    for (const [installed, verified] of [[false, true], [true, false]]) {
        const ui = workspace();
        const game = { id: 'carrot-planet', ad: 'HavuçGezegeni', installed: true, downloadReady: false, updateAvailable: true,
            steamDemo: { installed }, nativeCompatibility: { verified, message: 'native proof pending' } };
        ui.state.data = { games: [game] }; ui.state.game = game.id;
        ui.renderGame(ui.body);
        assert.equal(Boolean(ui.nodes.get('[data-play]')?.disabled), !verified);
        assert.match(ui.body.innerHTML, /data-play=/);
        assert.doesNotMatch(ui.body.innerHTML, /Zorunlu/);
        assert.equal(ui.nodes.get('[data-install]').disabled, true);
        assert.match(ui.fragments.join(''), /https:\/\/store.steampowered.com\/app\/5533940\//);
        if (!verified) assert.equal(ui.notes.at(-1).textContent, 'native proof pending');
    }
});
