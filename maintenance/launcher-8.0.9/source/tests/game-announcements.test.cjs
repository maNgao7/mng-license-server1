'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const { createGameAnnouncements } = require('../lib/game-announcements.cjs');
const KEY = 'game_announcements_v1';
const game = (id, addedAt, extra = {}) => ({ id, announcementId: id + '-0.1.0',
    ...(addedAt ? { addedAt } : {}), ...extra });
const announcement = entry => ({ id: entry.announcementId, gameId: entry.id });

function memory(initial = {}) {
    let state = structuredClone(initial);
    const writes = [];
    return {
        get: (key, fallback) => structuredClone(Object.hasOwn(state, key) ? state[key] : fallback),
        set(key, value) { state[key] = structuredClone(value); writes.push(key); },
        saved: () => structuredClone(state), writes,
    };
}

test('empty or non-announcing catalogs return nothing without unnecessary writes', () => {
    const store = memory();
    for (const games of [[], [{ id: 'existing-without-announcement' }]]) {
        const subject = createGameAnnouncements({ store, games });
        assert.deepEqual(subject.pending(), []);
        assert.throws(() => subject.dismiss('missing'), /Duyuru bulunamadi/);
    }
    assert.deepEqual(store.writes, []);
});

test('fresh installation gets only the latest addition and persists suppression of the entire backlog', () => {
    // The shipped undated registry is newest-first, not sorted by package version.
    const games = [game('newest'), game('older'), game('oldest'), { id: 'existing-unannounced' }];
    const store = memory();
    const subject = createGameAnnouncements({ store, games });
    assert.deepEqual(subject.pending(), [announcement(games[0])]);
    assert.deepEqual(store.get(KEY), {
        'game:older': true, 'game:oldest': true, 'game:existing-unannounced': true,
    });
    const writes = store.writes.length;
    assert.deepEqual(subject.pending(), [announcement(games[0])]);
    assert.equal(store.writes.length, writes);
    assert.deepEqual(subject.dismiss(games[0].announcementId), { ok: true });
    assert.deepEqual(subject.pending(), []);
    assert.deepEqual(createGameAnnouncements({ store: memory(store.saved()), games }).pending(), []);
});

test('unsorted addedAt dates choose the actual latest addition, ignoring package updates', () => {
    const games = [game('old-updated', '2026-10-01', {
        version: '99.0.0', updatedAt: '2099-01-01', publishedAt: '2099-01-01',
    }), game('latest', '2026-12-05T10:00:00Z'), game('middle', '2026-11-01')];
    const original = structuredClone(games);
    const store = memory();
    assert.deepEqual(createGameAnnouncements({ store, games }).pending(), [announcement(games[1])]);
    assert.deepEqual(games, original);
    assert.equal(store.get(KEY)['game:old-updated'], true);
});

test('equivalent addition timestamps have a stable game-ID tie break independent of input order', () => {
    const a = game('alpha', '2026-12-05T10:00:00Z');
    const b = game('beta', '2026-12-05T13:00:00+03:00');
    for (const games of [[b, a], [a, b]])
        assert.deepEqual(createGameAnnouncements({ store: memory(), games }).pending(), [announcement(a)]);
});

test('missing or malformed addition dates use registry order, never update dates or version numbers', () => {
    const games = [game('actual-newest', 'invalid-date'), game('updated-old', null, {
        version: '999.9.9', updatedAt: '2099-01-01', publishedAt: '2099-01-01',
    })];
    assert.deepEqual(createGameAnnouncements({ store: memory(), games }).pending(), [announcement(games[0])]);
});

test('dismissing the latest never exposes older unseen games on the next launch', () => {
    const games = [game('latest', '2026-12-05'), game('older', '2026-10-01')];
    const store = memory({ [KEY]: { 'game:latest': true } });
    assert.deepEqual(createGameAnnouncements({ store, games }).pending(), []);
    assert.equal(store.get(KEY)['game:older'], true);
    assert.deepEqual(createGameAnnouncements({ store: memory(store.saved()), games }).pending(), []);
});

test('a genuinely added catalog game announces once while historical games remain suppressed', () => {
    const games = [game('current', '2026-12-05'), game('old', '2026-10-01')];
    const store = memory();
    const first = createGameAnnouncements({ store, games });
    first.pending();
    first.dismiss(games[0].announcementId);
    const next = game('added-later', '2026-12-06');
    games.push(next); // Dates, not array position, determine new dated additions.
    const refreshed = createGameAnnouncements({ store, games });
    assert.deepEqual(refreshed.pending(), [announcement(next)]);
    refreshed.dismiss(next.announcementId);
    for (let launch = 0; launch < 3; launch++)
        assert.deepEqual(createGameAnnouncements({ store: memory(store.saved()), games }).pending(), []);
});

test('an undated new registration at the head of the shipped registry announces once', () => {
    const old = game('old'), newest = game('new');
    const store = memory();
    createGameAnnouncements({ store, games: [old] }).dismiss(old.announcementId);
    const subject = createGameAnnouncements({ store, games: [newest, old] });
    assert.deepEqual(subject.pending(), [announcement(newest)]);
    subject.dismiss(newest.announcementId);
    assert.deepEqual(subject.pending(), []);
});

test('legacy account-scoped dismissals migrate without losing previous settings or resurrecting the latest game', () => {
    const games = [game('latest', '2026-12-05'), game('old', '2026-10-01')];
    const legacy = { ['first-account:' + games[0].announcementId]: true, unrelated: true };
    const store = memory({ [KEY]: legacy, account: 'second-account', graphics: { quality: 'high' } });
    const subject = createGameAnnouncements({ store, games, getChannel: () => 'second-account' });
    assert.deepEqual(subject.pending(), []);
    assert.deepEqual(store.get(KEY), { ...legacy, 'game:latest': true, 'game:old': true });
    assert.equal(store.get('account'), 'second-account');
    assert.deepEqual(store.get('graphics'), { quality: 'high' });
    assert.ok(store.writes.every(key => key === KEY));
    assert.deepEqual(createGameAnnouncements({ store: memory(store.saved()), games }).pending(), []);
});

test('game version and announcement-ID upgrades preserve dismissal and do not announce old packages', () => {
    const games = [game('latest', '2026-12-05'), game('old', '2026-10-01')];
    const store = memory();
    const subject = createGameAnnouncements({ store, games });
    subject.pending();
    subject.dismiss(games[0].announcementId);
    const updated = games.map(entry => ({ ...entry, version: '9.9.9',
        announcementId: entry.id + '-9.9.9', updatedAt: '2099-01-01' }));
    assert.deepEqual(createGameAnnouncements({ store, games: updated }).pending(), []);
});

test('legacy dismissal of an earlier version migrates after an upgrade without matching a different game prefix', () => {
    const latest = game('latest', '2026-12-05', { announcementId: 'latest-0.2.0' });
    const store = memory({ [KEY]: { 'first-account:latest-0.1.0': true } });
    assert.deepEqual(createGameAnnouncements({ store, games: [latest] }).pending(), []);
    assert.equal(store.get(KEY)['game:latest'], true);
    const other = memory({ [KEY]: { 'first-account:latest-other-0.1.0': true } });
    assert.deepEqual(createGameAnnouncements({ store: other, games: [latest] }).pending(), [announcement(latest)]);
});

test('suppression survives a real persisted-store reload before and after dismissal', t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tikmng-announcements-'));
    t.after(() => {
        assert.equal(path.dirname(root), path.resolve(os.tmpdir()));
        assert.match(path.basename(root), /^tikmng-announcements-/);
        fs.rmSync(root, { recursive: true, force: true });
    });
    const file = path.join(root, 'settings.json');
    const games = [game('latest'), game('old-a'), game('old-b')];
    function diskStore() {
        const store = memory(fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {});
        const set = store.set;
        store.set = (key, value) => { set(key, value); fs.writeFileSync(file, JSON.stringify(store.saved())); };
        return store;
    }
    assert.deepEqual(createGameAnnouncements({ store: diskStore(), games }).pending(), [announcement(games[0])]);
    const restarted = createGameAnnouncements({ store: diskStore(), games });
    assert.deepEqual(restarted.pending(), [announcement(games[0])]);
    restarted.dismiss(games[0].announcementId);
    for (let launch = 0; launch < 3; launch++)
        assert.deepEqual(createGameAnnouncements({ store: diskStore(), games }).pending(), []);
});

test('the active bundled registry announces Korku Seansı once, not every historical game', () => {
    const games = require('../lib/published-games.json').games;
    const store = memory();
    const subject = createGameAnnouncements({ store, games });
    assert.deepEqual(subject.pending(), [{ id: 'korku-seansi-0.1.0', gameId: 'korku-seansi' }]);
    subject.dismiss('korku-seansi-0.1.0');
    assert.deepEqual(createGameAnnouncements({ store: memory(store.saved()), games }).pending(), []);
});

test('normal workspace announcement open/dismiss/refresh cannot drain into historical popups', async () => {
    const games = [game('carrot-planet'), game('yukari-bak')];
    const subject = createGameAnnouncements({ store: memory(), games });
    const dialog = { dataset: {}, open: false, innerHTML: '', shown: 0,
        showModal() { this.open = true; this.shown++; }, close() { this.open = false; } };
    const context = {
        window: { tikmngAuthenticated: true, addEventListener() {},
            TikMnGEntryVideos: { create: () => ({}) },
            TikMNGGiftCatalog: { group: rows => rows },
            mngAPI: { workspace: async (action, data) => {
                assert.equal(action, 'announcement-dismiss');
                return subject.dismiss(data.id);
            } } },
        document: { getElementById: id => id === 'gameAnnouncement' ? dialog : null, addEventListener() {} },
    };
    const filename = path.join(__dirname, '../renderer/workspace.js');
    const source = fs.readFileSync(filename, 'utf8').replace(/\}\)\(\);\s*$/,
        'globalThis.subject = { state, showGameAnnouncement, dismissGameAnnouncement }; })();');
    vm.runInNewContext(source, context, { filename });
    const ui = context.subject;
    const refresh = () => { ui.state.data = { games: games.map(entry => ({ ...entry, ad: entry.id })),
        gameAnnouncements: subject.pending(), widgetAnnouncements: [] }; };
    refresh();
    ui.showGameAnnouncement();
    assert.equal(dialog.open, true);
    assert.equal(dialog.dataset.announcementId, games[0].announcementId);
    ui.dismissGameAnnouncement();
    await Promise.resolve();
    for (let refreshes = 0; refreshes < 3; refreshes++) { refresh(); ui.showGameAnnouncement(); }
    assert.equal(dialog.open, false);
    assert.equal(dialog.shown, 1);
});
