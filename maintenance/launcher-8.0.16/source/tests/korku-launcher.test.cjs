'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const crypto = require('node:crypto');
const { createRequire } = require('node:module');
const root = path.resolve(__dirname, '..');
const localRequire = createRequire(path.join(root, 'main.js'));
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const published = JSON.parse(read('lib/published-games.json')).games;
const game = published.find(row => row.id === 'korku-seansi');
const zipURL = 'https://github.com/maNgao7/mng-license-server1/releases/download/korku-seansi-0.1.4/TikMnG-Korku-Seansi-Mod-0.1.4.zip';
const pngURL = 'https://github.com/maNgao7/mng-license-server1/releases/download/korku-seansi-0.1.0/TikMnG-Korku-Seansi-Hediye-Listesi.png';
const steamURL = 'https://store.steampowered.com/app/5603940/';
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const plain = value => JSON.parse(JSON.stringify(value));
function store(initial = {}) {
    const values = { ...initial };
    return { get: (key, fallback) => Object.hasOwn(values, key) ? values[key] : fallback,
        set: (key, value) => { values[key] = value; } };
}
async function temporary(t) {
    const directory = await fsp.mkdtemp(path.join(os.tmpdir(), 'tikmng-market-launcher-'));
    t.after(async () => {
        assert.equal(path.dirname(directory), path.resolve(os.tmpdir()));
        assert.ok(path.basename(directory).startsWith('tikmng-market-launcher-'));
        await fsp.rm(directory, { recursive: true, force: true });
    });
    return directory;
}

// Execute the production platform with its I/O services injected; do not contact
// Steam, TikTok, a license server, or the user's installed launcher.
function platformFixture(t, remote = [], gameIds = ['korku-seansi','carrot-planet']) {
    let libraryOptions, installs = 0, rechecks = 0;
    const handlers = new Map(), probes = [];
    const cache = store({ content_catalog_v1: { schemaVersion: 1, revision: Number.MAX_SAFE_INTEGER, games: remote } });
    const steam = (moduleName, appId, storeUrl) => {
        probes.push({ moduleName, appId, storeUrl });
        return { appId, storeUrl, installed: true, checking: false };
    };
    steam.invalidate = () => { rechecks++; };
    const studio = { list: () => [], listSounds: () => [], listAssets: () => [], close() {} };
    const entries = { list: () => [], status: () => ({}), close() {} };
    const modules = {
        './game-library.cjs': { createGameLibrary: options => {
            libraryOptions = options;
            return { state: id => ({ installed: false, availableVersion: options.getPackage(id).version }),
                install: async id => { installs++; return { installedVersion: options.getPackage(id).version }; } };
        } },
        './media-studio.cjs': { createMediaStudio: () => studio },
        './tikfinity.cjs': { TikfinityBridge: class { on() {} close() {} } },
        './media-archive.cjs': {},
        './tts-audience.cjs': { createSpeechAudience: () => ({ configure() {} }) },
        './speech-service.cjs': {},
        './steam-installation-cache.cjs': { createSteamInstallationCache: () => steam },
        './preview-package.cjs': { createPreviewPackages: () => ({ descriptor: () => null }) },
        './widget-announcements.cjs': { createWidgetAnnouncements: () => ({ pending: () => [] }) },
        './entry-videos.cjs': { createEntryVideos: () => entries },
        './media-downloads.cjs': { createMediaDownloads: () => ({ snapshot: () => ({}), close() {}, suspend: async () => () => {} }) },
        './sound-effects.cjs': { CATALOG: [] },
        './market-package.cjs': { STORE_URL: steamURL, PRESERVED_PATHS: ['game'], compatibilityStatus: () => ({ verified: true }) },
        './carrot-package.cjs': { STORE_URL: 'https://store.steampowered.com/app/5533940/', PRESERVED_PATHS: ['game', 'saves'], compatibilityStatus: () => ({ verified: true }) }
    };
    const context = { module: { exports: {} }, __dirname: path.join(root, 'lib'),
        require: name => Object.hasOwn(modules, name) ? modules[name] : createRequire(path.join(root, 'lib/platform.cjs'))(name),
        process, URL, AbortController, setInterval, clearInterval, setTimeout, clearTimeout };
    vm.runInNewContext(read('lib/platform.cjs'), context, { filename: 'lib/platform.cjs' });
    const definitions = Object.fromEntries(published.filter(row => gameIds.includes(row.id))
        .map(row => [row.id, { ...row.definition, ad: row.title }]));
    for(const id of gameIds)if(!definitions[id])definitions[id]={id,klasor:id==='vs'||id==='puanlama'?'tiktok-vs':id,paketSurumu:'7.0.5',ad:id};
    const platform = context.module.exports.createPlatform({ definitions, store: cache,
        app: { isPackaged: false, getPath: () => os.tmpdir(), getVersion: () => '8.0.16' },
        ipcMain: { handle: (name, fn) => handlers.set(name, fn) }, dialog: {},
        serverURL: () => 'https://tikmng.com/', getWindow: () => null, getChannel: () => 'selected',
        getActiveGame: () => '', gameResources: { getGuide: () => null },
        speechService: { cancel() {}, close() {} }, voicePacks: { close() {} } });
    t.after(() => platform.close());
    return { platform, handlers, probes, cache, options: libraryOptions,
        get installs() { return installs; }, get rechecks() { return rechecks; } };
}

test('8.0.16 registers only Korku as the current new-game announcement and exposes the remote PNG', () => {
    const pkg = JSON.parse(read('package.json'));
    assert.equal(pkg.version, '8.0.16');
    assert.equal(path.resolve(pkg.build.directories.output), path.resolve(root, '../dist'));
    assert.equal(published.filter(row => row.id === game.id).length, 1);
    assert.equal(game.title, 'Korku Seansı');
    assert.equal(game.definition.klasor, 'korku-seansi');
    assert.equal(game.definition.paketSurumu, '0.1.4');
    assert.equal(game.version, '0.1.4');
    assert.equal(game.definition.adminOnly, undefined);
    assert.ok(game.resources.some(row => row.url === pngURL && /indir.*PNG/.test(row.title)));
    assert.ok(game.resources.some(row => row.url === steamURL));
    assert.equal(localRequire('./lib/game-resources.cjs').getGuide(game.id).sha256, 'fe83bed155c1e38167c80771c75f08ffa3a39268fb15601b4143c62407f1e550');
    const png = fs.readFileSync(path.join(root, 'renderer/assets/game-covers/korku-seansi.png'));
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    const saved = store({ game_announcements_v1: { 'game:carrot-planet': true } });
    const create = () => localRequire('./lib/game-announcements.cjs').createGameAnnouncements({ store: saved, games: published });
    assert.deepEqual(create().pending(), [{ id: game.announcementId, gameId: game.id }]);
    create().dismiss(game.announcementId);
    assert.deepEqual(create().pending(), [], 'restart does not resurface old announcements');
});

test('platform keeps download closed until exact ZIP integrity is staged; it preserves game and uses cached Steam status', async t => {
    for (const metadata of [{}, { url: zipURL }, { url: zipURL, sha256: 'a'.repeat(64), bytes: 0 },
        { url: zipURL, sha256: 'invalid', bytes: 30 }]) {
        const fixture = platformFixture(t, [{ ...game, url: null, sha256: null, bytes: null, ...metadata }]);
        const status = fixture.platform.statuses()[game.id];
        assert.equal(status.downloadReady, false);
        assert.equal((await fixture.platform.install(game.id)).basarili, false);
        assert.equal(fixture.installs, 0);
    }
    const remote = { id: game.id, title: game.title, version: '0.1.4', url: zipURL, sha256: 'b'.repeat(64), bytes: 300,
        resources: game.resources };
    const fixture = platformFixture(t, [remote]);
    const status = fixture.platform.statuses()[game.id];
    assert.equal(status.downloadReady, true);
    assert.equal(status.steamDemo.appId, '5603940');
    assert.equal(status.steamDemo.storeUrl, steamURL);
    assert.equal(status.nativeCompatibility.verified, true);
    assert.deepEqual(plain(status.resources), game.resources);
    assert.deepEqual(plain(fixture.options.preservePaths(game.id)), ['game']);
    assert.deepEqual(plain(fixture.options.preservePaths('carrot-planet')), ['game', 'saves']);
    assert.equal(fixture.options.getPackage(game.id).url, zipURL);
    assert.equal((await fixture.platform.install(game.id)).basarili, true);
    assert.equal(fixture.installs, 1);
    await fixture.handlers.get('workspace-arena-demo-refresh')({});
    assert.equal(fixture.rechecks, 1);
    assert.ok(fixture.probes.some(row => row.moduleName === 'market-package.cjs' && row.appId === '5603940'));
    assert.equal(fixture.platform.statuses()['carrot-planet'].steamDemo.appId, '5533940');
});

test('Korku accepts current/newer server packages without downgrading the bundled release', t => {
    for (const version of ['0.0.9', '0.1.4', '0.1.5']) {
        const remote = { id: game.id, version, url: zipURL, sha256: 'c'.repeat(64), bytes: 500 };
        const fixture = platformFixture(t, [remote]);
        const resolved = fixture.options.getPackage(game.id);
        assert.equal(resolved.version, version === '0.0.9' ? game.version : version);
        assert.equal(fixture.platform.statuses()[game.id].downloadReady, version !== '0.0.9' || Boolean(game.url && game.sha256 && game.bytes));
    }
});

test('main validates Korku installs and hands launch options to one shared LIVE owner', async () => {
    const source = read('main.js');
    const validation = source.slice(source.indexOf('function oyunAnaDosyalariVar('), source.indexOf('\nfunction oyunKlasoruBul('));
    const calls = [];
    const validate = vm.runInNewContext('(' + validation + ')', { require: name => {
        assert.equal(name, './lib/market-package.cjs');
        return { validatePackageDirectory: directory => { calls.push(directory); return directory === 'valid-mod'; } };
    } });
    assert.equal(validate('valid-mod', game.id), true);
    assert.equal(validate('broken-mod', game.id), false);
    assert.deepEqual(calls, ['valid-mod', 'broken-mod']);
    const launchSource = source.slice(source.indexOf('async function uygulamayiAc('), source.indexOf('\n// =====================================================================\n// HTTP / HTTPS'));
    for (const isPackaged of [false, true]) {
        const observers = new Set(), requests = [], liveRequests = [], stages = [];
        const session = { ready: false, closed: false, stage: async (phase, message, fn, timeout) => {
            stages.push({ phase, timeout }); return fn();
        }, close: async error => { session.error = error; session.closed = true; } };
        const status = { connected: true, username: 'chosen' };
        const context = { app: { isPackaged, getPath: name => 'app-path-' + name },
            process: { execPath: 'electron.exe' }, __filename: path.join(root, 'main.js'),
            store: store({ lisans_kod: 'fixture-license' }), oyunKuruluMu: () => true,
            oyunOturumu: null, platform: null, oyunOturumuOlustur: () => session,
            oyunKlasoruBul: () => 'valid-mod', widgetChannel: 'chosen', widgetLiveStatus: status,
            widgetKanaliniDegistir() {}, selectedGameLive: name => { liveRequests.push(name); return status; },
            sharedLiveObservers: observers, path, readGameGifts: () => [{ id: 5655 }],
            createScopedGameLiveServer: () => {},
            fs: { readFileSync: () => '[{"id":5655}]' }, oyunDurumunuGonder() {},
            gameLiveOwner: { bind: options => name => options.ensureLive(name) },
            require: name => {
                assert.equal(name, './lib/market-package.cjs');
                return { launchMarket: async options => { requests.push(options); return { basarili: true }; } };
            } };
        const launch = vm.runInNewContext('(' + launchSource + ')', context);
        assert.equal((await launch({ uygulama: game.id, tiktokUser: '@chosen' })).basarili, true);
        assert.equal(requests.length, 1);
        assert.equal(stages[0].phase, game.id);
        assert.equal(stages[0].timeout, 540000);
        const options = requests[0];
        assert.equal(options.session, session);
        assert.equal(options.directory, 'valid-mod');
        assert.equal(options.username, 'chosen');
        assert.equal(options.electronPath, 'electron.exe');
        assert.equal(options.appData, 'app-path-appData');
        assert.equal(options.launchEntry, isPackaged ? null : path.join(root, 'main.js'));
        assert.equal(options.getStatus(), status);
        assert.equal(options.createSharedServer, context.createScopedGameLiveServer);
        assert.deepEqual(plain(options.getGifts()), [{ id: 5655 }]);
        const observer = () => {};
        const dispose = options.observe(observer);
        assert.equal(observers.has(observer), true);
        dispose(); assert.equal(observers.size, 0);
        assert.equal(await session.ensureLive('chosen'), status);
        assert.deepEqual(liveRequests, ['chosen']);
    }
});

test('owner dispatch verifies staged owner/bridge/image runtime before loading and fails closed', async t => {
    const directory = await temporary(t), gameDirectory = path.join(directory, 'game');
    const files = ['owner.cjs', 'bridge/runtime/owner.cjs', 'image-runtime/image.cjs'].map(relative => {
        const staged = path.join(gameDirectory, 'TikMnGLauncher', relative);
        fs.mkdirSync(path.dirname(staged), { recursive: true });
        fs.writeFileSync(staged, 'reviewed-' + relative);
        return { path: 'support/TikMnGLauncher/' + relative, sha256: sha256(fs.readFileSync(staged)) };
    });
    const manifest = { type: 'tikmng-market-support', files };
    const source = (read('main.js').split("} else if (process.argv.includes('--tikmng-carrot-owner'))")[0] + '}')
        .replace('startMarketOwner().catch(', 'globalThis.ownerCompletion = startMarketOwner().catch(');
    async function run({ env = { MARKET_GAME_ROOT: gameDirectory }, proof = manifest, verifyError } = {}) {
        const loaded = [], errors = [], exits = [];
        const dependency = name => {
            if (name === 'electron') return { app: { exit: code => exits.push(code) } };
            if (name === './lib/market-package.cjs') return { verifyPackageDirectory: async (dir, options) => {
                assert.equal(dir, directory); assert.equal(options.allowMutable, true);
                if (verifyError) throw verifyError;
                return proof;
            } };
            if (name === path.join(gameDirectory, 'TikMnGLauncher/owner.cjs')) { loaded.push(name); return {}; }
            return localRequire(name);
        };
        dependency.resolve = localRequire.resolve;
        const context = { process: { argv: ['electron', '--tikmng-market-owner'], env }, require: dependency,
            console: { error: (...args) => errors.push(args.join(' ')) } };
        vm.runInNewContext(source, context, { filename: 'main-market-owner.js' });
        await context.ownerCompletion;
        return { loaded, errors, exits, env };
    }
    const ok = await run();
    assert.equal(ok.loaded.length, 1);
    assert.deepEqual(ok.exits, []);
    assert.equal(ok.env.BALLOON_NODE_MODULES, path.dirname(path.dirname(localRequire.resolve('ws/package.json'))));
    for (const options of [{ env: {} }, { env: { MARKET_GAME_ROOT: 'relative/game' } },
        { env: { MARKET_GAME_ROOT: path.join(directory, 'other') } }, { proof: { ...manifest, type: 'other' } },
        { proof: { ...manifest, files: files.slice(1) } }, { verifyError: new Error('invalid package') }]) {
        const result = await run(options);
        assert.equal(result.loaded.length, 0);
        assert.deepEqual(result.exits, [1]);
        assert.equal(result.errors.length, 1);
    }
    for (const file of files) {
        const staged = path.join(gameDirectory, file.path.slice('support/'.length));
        const original = fs.readFileSync(staged);
        fs.writeFileSync(staged, 'tampered');
        const result = await run();
        assert.deepEqual(result.exits, [1]);
        assert.equal(result.loaded.length, 0);
        assert.match(result.errors[0], /değişmiş/);
        fs.writeFileSync(staged, original);
    }
});

function workspaceFixture() {
    const nodes = new Map(), fragments = [], notes = [];
    function element() {
        return { innerHTML: '', disabled: false, setAttribute() {}, addEventListener() {},
            before: node => notes.push(node), insertAdjacentHTML: (_position, html) => fragments.push(html),
            querySelector(selector) { if (!nodes.has(selector)) nodes.set(selector, element()); return nodes.get(selector); },
            querySelectorAll: () => [] };
    }
    const context = { window: { mngAPI: {}, addEventListener() {}, TikMnGEntryVideos: { create: () => ({}) } },
        document: { getElementById: () => null, createElement: element, addEventListener() {} }, URL };
    const source = read('renderer/workspace.js').replace(/\}\)\(\);\s*$/, `
        renderMedia = () => {};
        globalThis.subject = { state, cover, description, gameCategory, renderGame, newGames };
    })();`);
    vm.runInNewContext(source, context, { filename: 'renderer/workspace.js' });
    return { ...context.subject, nodes, fragments, notes, body: element() };
}

test('Korku shows its Steam guide while native verification controls play from the local copy', () => {
    for (const [installed, verified, ready] of [[true, true, true], [false, true, true], [true, false, true], [true, true, false]]) {
        const ui = workspaceFixture();
        const status = { id: game.id, ad: game.title, installed: true, downloadReady: ready, updateAvailable: true,
            steamDemo: { installed }, nativeCompatibility: { verified }, resources: game.resources };
        ui.state.data = { games: [status] }; ui.state.game = game.id;
        assert.equal(ui.gameCategory(status), 'tikmng');
        assert.equal(ui.newGames.has(game.id), true);
        assert.match(ui.cover(status), /assets\/game-covers\/korku-seansi\.png/);
        ui.renderGame(ui.body);
        const markup = ui.body.innerHTML + ui.fragments.join('');
        assert.ok(markup.includes(pngURL));
        assert.ok(markup.includes(steamURL));
        assert.match(markup, /data-action="arena-demo-refresh"/);
        assert.match(markup, /P: tur sayacını başlat\/durdur/);
        assert.match(markup, /V: mikrofonu aç\/kapat/);
        assert.match(markup, /Yayın Dosyaları bölümünde/);
        assert.equal(markup.includes('data-gift-guide="korku-seansi"'), false, 'download uses generic resources, not bundled guide IPC');
        assert.equal(Boolean(ui.nodes.get('[data-play]')?.disabled), !verified);
        assert.match(markup, /data-play=/);
        assert.doesNotMatch(markup, /Zorunlu/);
        assert.equal(Boolean(ui.nodes.get('[data-install]')?.disabled), !ready);
    }
});

for(const [id,next]of [['profile-duel','0.5.17'],['profile-contest','0.4.3'],['vs','7.0.6'],['puanlama','7.0.6']]){
 test('remote game package stays authoritative for '+id,async t=>{
 const old=published.find(g=>g.id===id),remote={...old,id,version:next,url:'https://example.com/'+id+'.zip',sha256:'b'.repeat(64),bytes:123};
 const f=platformFixture(t,[remote],[id]);assert.equal(f.options.getPackage(id).version,next);assert.equal(f.options.getPackage(id).sha256,remote.sha256);assert.equal(f.options.getPackage(id).url,remote.url);
 if(old){const older=platformFixture(t,[{...remote,version:'0.0.1'}],[id]);assert.equal(older.options.getPackage(id).version,old.version);}
 });
}
