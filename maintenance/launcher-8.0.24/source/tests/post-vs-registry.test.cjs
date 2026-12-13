'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');
const { validateCatalog } = require('../lib/content-catalog.cjs');

const root = path.resolve(__dirname, '..');
const baseline = process.env.TIKMNG_POST_VS_BASELINE ||
    'D:/TikMnG-PostVS-Release-20261211/baseline-8.0.22';
const read = (directory, relative) => fs.readFileSync(path.join(directory, relative), 'utf8');
const json = (directory, relative) => JSON.parse(read(directory, relative));
const published = json(root, 'lib/published-games.json');
const catalog = json(root, 'lib/catalog-defaults.json');
const id = 'post-vs';
const modes = ['profiles', 'bar', 'votes', 'queue'];
const packageURL = 'https://github.com/maNgao7/mng-license-server1/releases/download/post-vs-0.1.0/post-vs.zip';

function element() {
    return {
        innerHTML: '', fragments: [], dataset: {},
        querySelector() { return this; },
        querySelectorAll() { return []; },
        insertAdjacentHTML(_position, html) { this.fragments.push(html); },
        addEventListener() {}
    };
}

function workspace(directory = root) {
    const filename = path.join(directory, 'renderer/workspace.js');
    const source = fs.readFileSync(filename, 'utf8');
    const plays = [];
    const context = {
        window: {
            mngAPI: {}, addEventListener() {},
            TikMnGEntryVideos: { create: () => ({}) },
            oynaButonu: async gameId => plays.push(gameId)
        },
        document: { getElementById: () => null, addEventListener() {} }, URL
    };
    assert.match(source, /\}\)\(\);\s*$/);
    vm.runInNewContext(source.replace(/\}\)\(\);\s*$/, `
        renderMedia = () => {};
        globalThis.subject = { state, covers, gameDescriptions, gameInstructions, newGames,
            cover, description, gameCategory, renderGame, click };
    })();`), context, { filename });
    return { ...context.subject, plays };
}

test('only Post VS is added; all existing catalog entries, metadata and renderer definitions retain their baseline values', () => {
    for (const relative of ['lib/published-games.json', 'lib/catalog-defaults.json']) {
        const current = json(root, relative), previous = json(baseline, relative);
        assert.equal(current.games.filter(game => game.id === id).length, 1, relative);
        assert.equal(JSON.stringify(current.games.filter(game => game.id !== id)),
            JSON.stringify(previous.games), `${relative}: existing entries and field order`);
        const { games: currentGames, ...currentMetadata } = current;
        const { games: previousGames, ...previousMetadata } = previous;
        assert.equal(JSON.stringify(currentMetadata), JSON.stringify(previousMetadata), `${relative}: metadata, media and Launcher`);
        assert.doesNotMatch(JSON.stringify(current.games), /turnuva|tournament/i);
    }
    const current = workspace(), previous = workspace(baseline);
    for (const key of ['covers', 'gameDescriptions', 'gameInstructions']) {
        assert.equal(JSON.stringify(Object.fromEntries(Object.entries(current[key]).filter(([gameId]) => gameId !== id))),
            JSON.stringify(previous[key]), key);
    }
    assert.deepEqual([...current.newGames].filter(gameId => gameId !== id), [...previous.newGames]);
    for (const game of json(baseline, 'lib/published-games.json').games) {
        assert.equal(current.cover(game), previous.cover(game), game.id);
        assert.equal(current.gameCategory(game), previous.gameCategory(game), game.id);
    }
});

test('Post VS has matching public and schema-valid catalog packages without Steam requirements', () => {
    const game = published.games.find(game => game.id === id);
    const entry = catalog.games.find(game => game.id === id);
    assert.equal(game.title, 'Gönderi VS');
    assert.equal(game.cover, id);
    assert.equal(game.announcementId, 'post-vs-0.1.0');
    assert.deepEqual(game.definition, {
        id, klasor: id, boyut: 'Masaüstü oyunu · Steam gerekmez', paketSurumu: '0.1.0'
    });
    assert.equal(game.definition.adminOnly, undefined);
    for (const key of Object.keys(entry)) assert.deepEqual(game[key], entry[key], key);
    assert.equal(entry.version, '0.1.0');
    assert.equal(entry.url, packageURL);
    assert.match(entry.requirements, /Steam veya başka bir oyun kurulumu gerekmez/);
    assert.match(entry.requirements, /Launcher 8\.0\.23/);
    assert.deepEqual(entry.resources, []);
    assert.match(entry.sha256, /^(?!0{64}$)[a-f0-9]{64}$/);
    assert.ok(Number.isSafeInteger(entry.bytes) && entry.bytes > 0, 'real archive size replaces the placeholder');
    const validated = validateCatalog(catalog, { serverURL: 'https://tikmng.com', known: gameId => gameId === id });
    assert.deepEqual(validated.games, [entry]);
});

test('Post VS renders its WebP cover, four widget instructions and free-vote winner rules through the existing Play UI', async () => {
    const ui = workspace();
    const entry = catalog.games.find(game => game.id === id);
    const game = { ...entry, ad: 'Gönderi VS', installed: true };
    assert.ok(ui.newGames.has(id));
    assert.equal(ui.gameCategory(game), 'tikmng');
    for (const item of [game, { ...game, cover: id }]) {
        assert.match(ui.cover(item), /assets\/game-covers\/post-vs\.webp/);
    }
    const coverBytes = fs.readFileSync(path.join(root, 'renderer/assets/game-covers/post-vs.webp'));
    assert.equal(coverBytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(coverBytes.toString('ascii', 8, 12), 'WEBP');
    assert.ok(coverBytes.length > 12, 'mapped cover contains an actual WebP image');
    assert.equal(ui.description(game), entry.description);
    assert.match(ui.description({ id }), /ücretsiz 1\/2 sohbet oyları/);
    ui.state.data = { games: [game] };
    ui.state.game = id;
    const body = element();
    ui.renderGame(body);
    const markup = body.innerHTML + body.fragments.join('');
    assert.match(markup, /<h2>Gönderi VS<\/h2>/);
    assert.match(markup, /data-play="post-vs"/);
    assert.match(markup, /data-install="post-vs"/);
    for (const mode of modes) assert.ok(markup.includes(`(${mode})`), mode);
    assert.match(markup, /Hediye gönderen kimliği profil veya kullanıcı adına \(username\) eşlenmez/);
    assert.match(markup, /hediyeler profil seçmez ve sıraya katılımcı eklemez/);
    assert.match(markup, /sohbetten ücretsiz 1 veya 2 yazarak oy verir/);
    assert.match(markup, /kazananını yalnız bu oylar belirler; beraberlikte iki gönderi de kalır/);
    assert.match(markup, /Hediye gönderenin kimliği ve hediye puanları gönderinin oyuna veya kazananına etki etmez/);
    assert.match(markup, /Hediye barı ve oylar, profil seçilmeden de çalışır/);
    assert.doesNotMatch(markup, /turnuva|tournament|Steam’den Demoyu İndir|arena-demo-refresh/i);
    await ui.click({ target: { closest: () => ({ dataset: { play: id }, hasAttribute: () => false }) } });
    assert.deepEqual(ui.plays, [id]);
});
