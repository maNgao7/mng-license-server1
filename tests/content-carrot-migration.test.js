import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { registerContentRoutes } from '../content-management.js';

const read = file => JSON.parse(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'));
const before = read('content-bootstrap-pre-carrot-0.1.0.json');
const current = read('content-defaults.json');
const stateFor = catalog => ({ draft: structuredClone(catalog), published: structuredClone(catalog) });

// Exercise normal content startup and its actual GET handlers without opening
// a listener, launching the server/game, or using any real account/settings.
function fixture(t, initialState) {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tikmng-carrot-catalog-'));
    t.after(() => {
        assert.equal(path.dirname(path.resolve(dataDir)), path.resolve(os.tmpdir()));
        assert.ok(path.basename(dataDir).startsWith('tikmng-carrot-catalog-'));
        fs.rmSync(dataDir, { recursive: true, force: true });
    });
    const stateFile = path.join(dataDir, 'content-state.json');
    const backupFile = path.join(dataDir, 'content-state.backup.json');
    if (initialState !== undefined) fs.writeFileSync(stateFile, JSON.stringify(initialState));
    let handlers;
    function start() {
        handlers = new Map();
        const app = {
            get(route, ...chain) { handlers.set(route, chain.at(-1)); },
            put() {}, post() {}, use() {}
        };
        registerContentRoutes(app, { dataDir, adminKontrol() {} });
    }
    start();
    return {
        stateFile, backupFile, start,
        revisions: () => fs.readdirSync(path.join(dataDir, 'content-revisions')),
        async get(route = '/api/content/catalog', capability) {
            let body;
            const headers = {};
            const response = {
                set(name, value) { Object.assign(headers, typeof name === 'object' ? name : { [name]: value }); return this; },
                type() { return this; },
                send(value) { body = JSON.parse(value); return this; },
                json(value) { body = structuredClone(value); return this; }
            };
            await handlers.get(route)({ get: name => name === 'X-TikMnG-Content' ? capability : undefined }, response);
            return { body, headers };
        }
    };
}

test('Carrot extends the latest rev2026120303 baseline and preserves existing games, media and order', () => {
    const current = read('content-bootstrap-pre-profile-duel-0.5.13.json');
    assert.equal(before.revision, 2026120303);
    assert.equal(before.games.find(game => game.id === 'profile-duel').version, '0.5.12');
    assert.equal(before.games.find(game => game.id === 'fetih').version, '0.1.7');
    assert.equal(before.games.some(game => game.id === 'carrot-planet'), false);
    assert.equal(current.revision, 2026120402);
    assert.ok(Date.parse(current.publishedAt) > Date.parse(before.publishedAt));
    const carrot = current.games.find(game => game.id === 'carrot-planet');
    assert.deepEqual(current, { ...before, revision: current.revision, publishedAt: current.publishedAt, launcher: current.launcher,
        games: [carrot, ...before.games] });
    assert.equal(new Set(current.games.map(game => game.id)).size, before.games.length + 1);
    assert.equal(carrot.title, 'Havuç Gezegeni');
    assert.equal(carrot.version, '0.1.1');
    assert.match(carrot.url, /\/carrot-planet-0\.1\.1\/TikMnG-Havuc-Gezegeni-Mod-0\.1\.1\.zip$/);
    assert.equal(carrot.sha256, '3c2ac609beee68ffcf35e0ff5ef9c7aa511a60bf83af53fc5071873624b6b3d3');
    assert.equal(carrot.bytes, 52076747);
    assert.match(carrot.requirements, /ücretsiz Carrot Planet Demo \(5533940\), build 27127388/);
    assert.deepEqual(carrot.resources, [{ title: 'Steam · Ücretsiz Carrot Planet Demo indir',
        url: 'https://store.steampowered.com/app/5533940/Carrot_Planet_Demo/' }]);
    // Final installer/package integrity belongs to the packaging owner, not this migration test.
});

test('web is current while existing Launcher retains its published embedded fallback', () => {
    assert.deepEqual(read('web/content-catalog-7.0.0.json'), current);
    const bundled = read('maintenance/launcher-8.0.5/source/lib/catalog-defaults.json');
    assert.deepEqual(bundled.games, read('content-bootstrap-pre-carrot-0.1.5.json').games);
    assert.deepEqual(bundled.media, current.media);
    assert.equal(bundled.launcher.version, '8.0.3'); // Installer cannot embed its own final hash.
    assert.equal(current.launcher.version, read('package.json').version);
    const png = fs.readFileSync(new URL('../maintenance/launcher-8.0.1/renderer/assets/game-covers/carrot-planet.png', import.meta.url));
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
});

test('normal content startup migrates the exact pre-Carrot catalog once with a full backup', async t => {
    const initialState = stateFor(before);
    const retained = structuredClone(initialState);
    const f = fixture(t, initialState);
    assert.deepEqual((await f.get()).body, current);
    assert.deepEqual((await f.get('/api/admin/content')).body, stateFor(current));
    assert.deepEqual(JSON.parse(fs.readFileSync(f.stateFile)), stateFor(current));
    assert.deepEqual(JSON.parse(fs.readFileSync(f.backupFile)), initialState);
    assert.deepEqual(initialState, retained);
    assert.deepEqual(f.revisions(), []);
    const stateBytes = fs.readFileSync(f.stateFile);
    const backupBytes = fs.readFileSync(f.backupFile);
    for (let attempt = 0; attempt < 2; attempt++) {
        f.start();
        assert.deepEqual((await f.get()).body, current);
        assert.deepEqual(fs.readFileSync(f.stateFile), stateBytes);
        assert.deepEqual(fs.readFileSync(f.backupFile), backupBytes);
        assert.deepEqual(f.revisions(), []);
    }
});

test('fresh content startup serves Carrot without generating migration backups or revision history', async t => {
    const f = fixture(t);
    const response = await f.get();
    assert.deepEqual(response.body, current);
    assert.equal(response.headers['Cache-Control'], 'no-store');
    assert.equal(response.headers.ETag, '"' + createHash('sha256').update(JSON.stringify(response.body)).digest('hex') + '"');
    const bytes = fs.readFileSync(f.stateFile);
    f.start();
    assert.deepEqual(fs.readFileSync(f.stateFile), bytes);
    assert.equal(fs.existsSync(f.backupFile), false);
    assert.deepEqual(f.revisions(), []);
});

test('previous game and launcher bootstraps reach the current catalog', async t => {
    for (const filename of ['content-bootstrap-pre-carrot-0.1.4.json', 'content-bootstrap-pre-profile-duel-0.5.12.json', 'content-bootstrap-pre-fetih-0.1.7.json',
        'content-bootstrap-pre-launcher-8.0.19.json', 'content-bootstrap-pre-launcher-8.0.20.json']) {
        const previous = read(filename);
        const f = fixture(t, stateFor(previous));
        assert.deepEqual((await f.get()).body, current, filename);
        assert.deepEqual(JSON.parse(fs.readFileSync(f.backupFile)), stateFor(previous));
        const retained = fs.readFileSync(f.backupFile);
        f.start();
        assert.deepEqual(fs.readFileSync(f.backupFile), retained);
    }
});

test('customized draft or published catalogs remain byte-for-byte unchanged on startup and restart', async t => {
    const changes = [
        catalog => catalog.revision++,
        catalog => catalog.publishedAt = null,
        catalog => catalog.games[0].title = 'Administrator title',
        catalog => catalog.games.find(game => game.id === 'profile-duel').version = '0.5.12-custom',
        catalog => catalog.games.find(game => game.id === 'fetih').description = 'Administrator description',
        catalog => catalog.games[0].resources.push({ title: 'Custom guide', url: 'https://github.com/custom/guide' }),
        catalog => catalog.games.reverse(),
        catalog => catalog.games.pop(),
        catalog => catalog.media[0].title = 'Administrator media',
        catalog => catalog.launcher.changelog = 'Administrator launcher'
    ];
    for (const field of ['draft', 'published']) for (const change of changes) {
        const initialState = stateFor(before);
        change(initialState[field]);
        const f = fixture(t, initialState);
        const retained = fs.readFileSync(f.stateFile);
        for (let attempt = 0; attempt < 2; attempt++) {
            assert.deepEqual((await f.get('/api/admin/content')).body, initialState);
            assert.deepEqual((await f.get()).body, initialState.published);
            assert.deepEqual(fs.readFileSync(f.stateFile), retained);
            assert.equal(fs.existsSync(f.backupFile), false);
            assert.deepEqual(f.revisions(), []);
            if (attempt === 0) f.start();
        }
    }
});

test('mixed previous/current draft and published state is never treated as an untouched baseline', async t => {
    const previousLauncher = read('content-bootstrap-pre-launcher-8.0.19.json');
    const customized = { ...previousLauncher, launcher: { ...previousLauncher.launcher, changelog: 'Administrator launcher' } };
    for (const initialState of [
        { draft: current, published: before }, { draft: before, published: current },
        { draft: customized, published: previousLauncher }, { draft: previousLauncher, published: customized }
    ]) {
        const f = fixture(t, initialState);
        const retained = fs.readFileSync(f.stateFile);
        f.start();
        assert.deepEqual((await f.get('/api/admin/content')).body, initialState);
        assert.deepEqual((await f.get()).body, initialState.published);
        assert.deepEqual(fs.readFileSync(f.stateFile), retained);
        assert.equal(fs.existsSync(f.backupFile), false);
    }
});

test('0.1.4 preserves custom and mixed 0.1.3 catalogs instead of replacing administrator edits', async t => {
    const previous = read('content-bootstrap-pre-carrot-0.1.4.json');
    assert.equal(previous.games.find(game => game.id === 'carrot-planet').version, '0.1.3');
    assert.equal(current.games.find(game => game.id === 'carrot-planet').version, '0.1.9');
    const edited = stateFor(previous);
    edited.draft.games[0].title = 'Administrator custom title';
    for (const state of [edited, { draft: current, published: previous }, { draft: previous, published: current }]) {
        const f = fixture(t, state);
        const original = fs.readFileSync(f.stateFile);
        f.start();
        assert.deepEqual((await f.get('/api/admin/content')).body, state);
        assert.deepEqual(fs.readFileSync(f.stateFile), original);
        assert.equal(fs.existsSync(f.backupFile), false);
    }
});
