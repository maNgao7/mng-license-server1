'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const filename = path.join(__dirname, '../renderer/workspace.js');
const source = fs.readFileSync(filename, 'utf8');
const webIds = ['profile-duel', 'profile-contest', 'puanlama', 'vs'];
const newGames = [
    { id: 'yukari-bak', ad: 'Yukarı Bak' },
    { id: 'lazer-kopru', ad: 'Lazer Köprü' }
];

function element() {
    return {
        innerHTML: '', fragments: [], dataset: {},
        querySelector() { return this; },
        querySelectorAll() { return []; },
        insertAdjacentHTML(_position, html) { this.fragments.push(html); },
        addEventListener() {}
    };
}

function workspace() {
    const nodes = new Map(['librarySearch', 'libraryFilter', 'libraryGroups'].map(id => [id, element()]));
    const calls = [];
    const plays = [];
    const context = {
        window: {
            mngAPI: { workspace: async (action, data) => { calls.push({ action, data }); return {}; } },
            TikMnGEntryVideos: { create: () => ({}) },
            addEventListener() {},
            oynaButonu: async id => { plays.push(id); }
        },
        document: { getElementById: id => nodes.get(id) || null, addEventListener() {} },
        URL
    };
    // Expose the renderer closure only in this VM; do not initialize the launcher or media UI.
    assert.match(source, /\}\)\(\);\s*$/);
    const instrumented = source.replace(/\}\)\(\);\s*$/, `
        renderMedia = () => {};
        globalThis.subject = { state, gameCategory, description, cover, newGames, renderGames, renderGame, click };
    })();`);
    vm.runInNewContext(instrumented, context, { filename });
    return { ...context.subject, nodes, calls, plays };
}

function game(id, extra = {}) {
    return { id, ad: id, installed: false, requirements: 'Windows 10/11', ...extra };
}

test('Web contains only the four requested games; every other game belongs to TikMnG', () => {
    const ui = workspace();
    for (const id of webIds) assert.equal(ui.gameCategory(game(id, { minecraft: true })), 'web', id);
    for (const id of ['ring', 'fetih', 'hapisten-kac', 'turkish-forza-05', 'yaratik-arena', 'caahr',
        'gelene-gecene', 'frog-river', 'battle-royale', 'snow-war', 'zombie-war', 'minecraft-snake-arena',
        'orbit', 'battle-game', 'duck-hunt', 'pony-life', 'penalty-kick', 'tightrope-balance', 'crowd-control',
        'yukari-bak', 'lazer-kopru', 'future-native-game']) {
        assert.equal(ui.gameCategory(game(id)), 'tikmng', id);
    }
});

test('library tabs, counts, search and installation filters share the same categories', () => {
    const ui = workspace();
    ui.state.data = { games: [...webIds.map(id => game(id)),
        ...newGames.map(item => game(item.id, item)), game('ring', { installed: true })] };
    const body = element();
    ui.renderGames(body);
    assert.deepEqual([...body.innerHTML.matchAll(/data-category="([^"]+)"/g)].map(match => match[1]),
        ['all', 'tikmng', 'web']);
    assert.match(body.innerHTML, />Tümü<small>7<\/small>/);
    assert.match(body.innerHTML, />TikMnG<small>3<\/small>/);
    assert.match(body.innerHTML, />Web<small>4<\/small>/);
    const visibleIds = () => [...ui.nodes.get('libraryGroups').innerHTML.matchAll(/data-game-id="([^"]+)"/g)]
        .map(match => match[1]);
    for (const [category, expected] of [['web', webIds], ['tikmng', ['yukari-bak', 'lazer-kopru', 'ring']]]) {
        ui.state.category = category;
        ui.renderGames(body);
        assert.deepEqual(visibleIds().sort(), [...expected].sort());
    }
    ui.state.filter = 'installed';
    ui.renderGames(body);
    assert.deepEqual(visibleIds(), ['ring']);
    ui.state.filter = 'available';
    ui.state.search = 'lazer';
    ui.renderGames(body);
    assert.deepEqual(visibleIds(), ['lazer-kopru']);
});

test('new native games use WebP covers and retain the common installed game and resources UI', async () => {
    const ui = workspace();
    for (const item of newGames) {
        assert.ok(ui.newGames.has(item.id));
        assert.match(ui.cover(item), new RegExp(`assets/game-covers/${item.id}\\.webp`));
        assert.match(ui.cover({ ...item, cover: item.id }), new RegExp(`${item.id}\\.webp`));
        const resourceURL = `https://tikmng.com/resources/${item.id}.png`;
        const entry = game(item.id, { ...item, installed: true, giftGuide: { available: true },
            resources: [{ title: 'Hazır yayın görseli', url: resourceURL }] });
        ui.state.data = { games: [entry] };
        ui.state.game = item.id;
        const body = element();
        ui.renderGame(body);
        const markup = body.innerHTML + body.fragments.join('');
        assert.match(markup, new RegExp(`<h2>${item.ad}</h2>`));
        assert.match(markup, new RegExp(`data-play="${item.id}"`));
        assert.match(markup, new RegExp(`data-install="${item.id}"`));
        assert.ok(markup.includes(`data-url="${resourceURL}"`));
        assert.match(markup, new RegExp(`data-gift-guide="${item.id}"`));
        assert.match(markup, /Hediye görsellerini düzenle/);
        assert.doesNotMatch(markup, /Steam’den Demoyu İndir|arena-demo-refresh/);
        await ui.click({ target: { closest: () => ({ dataset: { play: item.id }, hasAttribute: () => false }) } });
        assert.equal(ui.plays.at(-1), item.id);
    }
    assert.equal(ui.calls.length, 0);
    assert.match(ui.cover(game('ring')), /assets\/game-covers\/ring-v1\.png/);
    assert.match(ui.cover(game('vs')), /assets\/game-covers\/vs-v4\.png/);
});

test('game descriptions and guides explain the actual balloon and manual laser workflows', () => {
    const ui = workspace();
    const descriptions = [];
    for (const item of newGames) {
        descriptions.push(ui.description(item));
        assert.equal(ui.description({ ...item, description: 'Katalog açıklaması' }), 'Katalog açıklaması');
        ui.state.data = { games: [game(item.id, item)] };
        ui.state.game = item.id;
        const body = element();
        ui.renderGame(body);
        const guide = body.fragments.join('');
        if (item.id === 'yukari-bak') {
            assert.match(guide, /10 silahla/);
            assert.match(guide, /Oyna ile aç/);
            assert.match(guide, /WIN/);
            assert.match(guide, /süreli yardımcı/);
            assert.match(guide, /B panelinde balon ekleme, balon patlatma/);
        } else {
            assert.match(guide, /isimlerini ve kalplerini.*elle düzenle/);
            assert.match(guide, /LIVE bağlantısı kullanmaz/);
            assert.match(guide, /9:16 gösteri penceresi/);
            assert.match(guide, /lazer eylemlerini/);
            assert.doesNotMatch(guide, /TikTok kullanıcı adını bağla|Hediye görseli/);
        }
    }
    assert.match(descriptions[0], /10 silahla.*balon/);
    assert.match(descriptions[1], /LIVE bağlantısı gerektirmeyen 9:16/);
});
