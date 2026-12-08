'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { EventEmitter, once } = require('node:events');
const { PassThrough } = require('node:stream');
const { setTimeout: delay } = require('node:timers/promises');
const integration = require('../lib/two-new-games.cjs');
const launcher = path.resolve(__dirname, '..');
// Maintenance releases are overlays. Prefer the assembled release when present.
function baseFile(relative) {
    const file = [launcher, path.join(launcher, '../launcher-7.0.41'), path.join(launcher, '../launcher-7.0.40')]
        .map(root => path.join(root, relative)).find(file => fs.existsSync(file));
    assert.ok(file, `Missing existing launcher dependency: ${relative}`);
    return file;
}
const { GameLaunchSession } = require(baseFile('lib/game-launch-session.cjs'));
const worktree = path.resolve(launcher, '../..');
const sourceRoot = [process.env.TIKMNG_TEST_WORKSPACE, worktree, path.resolve(worktree, '../..'), path.resolve(launcher, '../../..')].filter(Boolean)
    .find(root => fs.existsSync(path.join(root, 'apps/balloon-house/bridge/server.cjs')));
const requiredFiles = {
    'yukari-bak': ['BalonluEv.exe', 'BalonluEv.pck', 'bridge/server.cjs', 'bridge/lib/actions.cjs',
        'bridge/lib/dependencies.cjs', 'bridge/lib/live.cjs', 'bridge/runtime/game-live-client.cjs',
        'bridge/runtime/gift-normalizer.cjs', 'bridge/runtime/like-normalizer.cjs',
        'bridge/runtime/live-session.cjs', 'bridge/runtime/owner.cjs', 'bridge/runtime/pk-profiles.cjs'],
    'lazer-kopru': ['LazerKopru.exe', 'resources/app/package.json', 'resources/app/desktop.cjs',
        'resources/app/src/server.mjs']
};
const marker = id => id === 'yukari-bak' ? 'STARTUP_STAGE ready 1.23' : 'TIKMNG_GAME_READY lazer-kopru';
const missing = () => Object.assign(new Error('Missing fixture file'), { code: 'ENOENT' });
const gifts = [{ id: 5655, name: 'Rose', coins: 1 }];
let nextPid = 900000;

function fixture(t, gameId = 'yukari-bak', options = {}) {
    const directory = path.resolve('C:/synthetic-games', gameId);
    const appData = path.resolve('C:/synthetic-profile/AppData');
    const dataDirectory = path.resolve('C:/synthetic-profile/startup');
    const files = new Map(requiredFiles[gameId].map(file => [path.join(directory, file), Buffer.alloc(0)]));
    const writes = [], spawned = [], progress = [], closed = [], killed = [], budgets = [];
    const resources = { bridge: 0, shared: 0 };
    let bridgeOptions, sharedOptions, spawnReady;
    const didSpawn = new Promise(resolve => { spawnReady = resolve; });
    const read = file => { if (!files.has(file)) throw missing(); return files.get(file); };
    const io = {
        statSync: file => { read(file); return { isFile: () => true }; },
        readFileSync: file => read(file).toString(),
        mkdirSync() {},
        writeFileSync(file, value, flags) {
            if (flags?.flag === 'wx' && files.has(file)) throw new Error('File already exists');
            writes.push(file); files.set(file, Buffer.from(value));
        },
        openSync(file) { read(file); return file; },
        readSync(file, target, offset, length, position) { return read(file).copy(target, offset, position, position + length); },
        closeSync() {}
    };
    const terminate = async child => {
        if (child.exitCode !== null) return;
        killed.push(child); child.exitCode = 0; child.emit('exit', 0);
    };
    class Session extends GameLaunchSession {
        constructor(config) { super({ ...config, terminate }); }
        wait(operation, timeout, message) {
            budgets.push(timeout);
            return super.wait(operation, Math.min(timeout, options.timeout || 2000), message);
        }
    }
    const session = new Session({ game: gameId, title: gameId,
        onProgress: value => progress.push(value), onClosed: error => closed.push(error) });
    session.tiktokUser = 'host';
    session.ensureLive = async () => assert.fail('No independent LIVE connection during launch');
    t.after(() => session.close());
    const dependencies = {
        io,
        env: { KEEP: 'yes', NODE_OPTIONS: '--require evil', node_path: 'evil', ELECTRON_RUN_AS_NODE: '1',
            MNG_SHARED_LIVE_URL: 'stale', MNG_SHARED_LIVE_TOKEN: 'stale', BALLOON_NODE_MODULES: 'evil',
            BALLOON_BRIDGE_PORT: '1', BALLOON_LAUNCH_USERNAME: 'stale' },
        resolveDependency: name => { assert.equal(name, 'ws/package.json'); return path.resolve('C:/trusted-launcher/node_modules/ws/package.json'); },
        createSharedServer: async value => {
            sharedOptions = value;
            return { url: 'http://127.0.0.1:39998', token: 'b'.repeat(64), close: async () => { resources.shared++; } };
        },
        createBridge: async value => {
            bridgeOptions = value;
            return { address: () => ({ port: 39483 }), close: async () => { resources.bridge++; } };
        },
        spawnProcess(file, args, config) {
            const child = Object.assign(new EventEmitter(), {
                pid: nextPid++, exitCode: null, signalCode: null, stdout: new PassThrough(), stderr: new PassThrough()
            });
            const entry = { file, args, config, child };
            spawned.push(entry); spawnReady(entry);
            if (options.onSpawn) options.onSpawn(entry);
            else queueMicrotask(() => child.stdout.write((gameId === 'lazer-kopru' ? 'TIKMNG_WIDGET_PORT lazer-kopru 44001\n' : '') + marker(gameId) + '\n'));
            return child;
        }
    };
    return { directory, appData, dataDirectory, files, writes, io, spawned, progress, closed, killed,
        resources, budgets, session, Session, dependencies, didSpawn,
        get bridgeOptions() { return bridgeOptions; }, get sharedOptions() { return sharedOptions; },
        launch: overrides => integration.launchTwoNewGame({ gameId, directory, appData, dataDirectory, session,
            getStatus: () => ({ status: 'connected', username: 'host', roomId: '700001' }),
            observe: () => assert.fail('Fake launch must not subscribe'), getGifts: () => gifts,
            ...dependencies, ...overrides }) };
}

test('both public definitions retain the existing catalog and validate every required package file', t => {
    // Preserve this historical two-game addition contract; the current split
    // release metadata and unchanged games are covered by their own test.
    const catalog = require(process.env.TIKMNG_TEST_TWO_GAMES_CATALOG || '../lib/published-games.json');
    const old = require(process.env.TIKMNG_TEST_PUBLISHED_BASELINE || baseFile('../launcher-7.0.40/lib/published-games.json'));
    const currentDuel = require(process.env.TIKMNG_TEST_TWO_GAMES_CATALOG || '../lib/catalog-defaults.json').games.find(game => game.id === 'profile-duel');
    assert.equal(currentDuel.version, '0.5.16');
    const retained = old.games.map(game => game.id === 'profile-duel' ? { ...game,
        version: currentDuel.version, url: currentDuel.url, sha256: currentDuel.sha256, bytes: currentDuel.bytes,
        definition: { ...game.definition, paketSurumu: currentDuel.version } } : game);
    assert.deepEqual(catalog.games.filter(game => !requiredFiles[game.id] && game.id !== 'carrot-planet'), retained);
    for (const [id, title] of [['yukari-bak', 'Yukarı Bak'], ['lazer-kopru', 'Lazer Köprü']]) {
        const entries = catalog.games.filter(game => game.id === id);
        assert.equal(entries.length, 1);
        assert.equal(entries[0].title, title);
        assert.equal(entries[0].definition.klasor, id);
        assert.equal(entries[0].definition.paketSurumu, '0.1.0');
        const f = fixture(t, id);
        assert.equal(integration.validatePackageDirectory(f.directory, id, f.io), true);
        for (const relative of requiredFiles[id]) {
            const file = path.join(f.directory, relative), saved = f.files.get(file);
            f.files.delete(file);
            assert.equal(integration.validatePackageDirectory(f.directory, id, f.io), false, relative);
            f.files.set(file, saved);
        }
        assert.equal(integration.validatePackageDirectory('', id, f.io), false);
        assert.equal(integration.validatePackageDirectory(f.directory, '__proto__', f.io), false);
        assert.equal(integration.validatePackageDirectory(f.directory, id, { statSync: () => ({ isFile: () => false }) }), false);
    }
});

test('saved window preferences are read only, with a compact default for missing or invalid data', () => {
    const cases = [
        [null, ['--windowed', '--resolution', '1280x800']],
        ['broken', ['--windowed', '--resolution', '1280x800']],
        ['{}', ['--windowed', '--resolution', '1280x800']],
        ...['window', 'borderless', 'fullscreen'].map(mode => [JSON.stringify({ preferences: { window_mode: mode } }),
            mode === 'window' ? ['--windowed', '--resolution', '1280x800'] : ['--fullscreen']]),
        [JSON.stringify({ preferences: { window_mode: 'window', window_maximized: true } }), ['--windowed', '--maximized']],
        [JSON.stringify({ preferences: { window_mode: 'invalid', window_maximized: true } }), ['--windowed', '--resolution', '1280x800']]
    ];
    for (const [data, expected] of cases) {
        const io = { readFileSync(file) {
            assert.equal(file, path.join('profile', 'TikMnG', 'BalonluEv-Onizleme', 'settings-v1.json'));
            if (data === null) throw missing(); return data;
        } };
        assert.deepEqual(integration.balloonWindowArguments('profile', io), expected);
    }
});

test('Yukarı Bak owns one asynchronous child and bridge; only the bridge receives shared credentials', async t => {
    const f = fixture(t);
    const inherited = { ...f.dependencies.env };
    assert.deepEqual(await f.launch(), { basarili: true });
    const { file, args, config, child } = f.spawned[0];
    assert.equal(file, path.join(f.directory, 'BalonluEv.exe'));
    assert.deepEqual(args.slice(0, 3), ['--windowed', '--resolution', '1280x800']);
    assert.equal(args[3], '--log-file');
    assert.match(path.basename(args[4]), /^startup-[a-f\d-]{36}\.log$/);
    assert.deepEqual(f.writes, [args[4]]);
    assert.equal(config.cwd, f.directory);
    assert.deepEqual(config.stdio, ['ignore', 'pipe', 'pipe']);
    assert.equal(config.env.BALLOON_BRIDGE_PORT, '39483');
    assert.equal(config.env.BALLOON_LAUNCH_USERNAME, 'host');
    assert.equal(config.env.KEEP, 'yes');
    assert.equal(f.bridgeOptions.port, 0);
    assert.equal(f.bridgeOptions.env.BALLOON_NODE_MODULES, path.resolve('C:/trusted-launcher/node_modules'));
    assert.equal(f.bridgeOptions.env.MNG_SHARED_LIVE_TOKEN, 'b'.repeat(64));
    assert.equal(f.bridgeOptions.env.MNG_SHARED_LIVE_URL, 'http://127.0.0.1:39998');
    assert.equal(f.sharedOptions.ensureLive, f.session.ensureLive);
    assert.deepEqual(f.sharedOptions.getGifts(), gifts);
    for (const env of [config.env, f.bridgeOptions.env]) {
        assert.equal(Object.keys(env).some(key => /^(NODE_OPTIONS|NODE_PATH|ELECTRON_RUN_AS_NODE)$/i.test(key)), false);
    }
    assert.equal(config.env.MNG_SHARED_LIVE_URL, undefined);
    assert.equal(config.env.MNG_SHARED_LIVE_TOKEN, undefined);
    assert.equal(config.env.BALLOON_NODE_MODULES, undefined);
    assert.deepEqual(f.dependencies.env, inherited);
    assert.ok(f.budgets.includes(120000));
    assert.equal(f.session.nativeChild, child);
    child.exitCode = 0; child.emit('exit', 0);
    await f.session.close();
    assert.deepEqual(f.resources, { bridge: 1, shared: 1 });
    assert.deepEqual(f.closed, [null]);
    assert.equal(child.stdout.listenerCount('data'), 0);
});

test('GUI readiness comes from this launch log, ignoring older logs and handling split markers', async t => {
    const f = fixture(t, 'yukari-bak', { onSpawn() {} });
    f.files.set(path.join(f.dataDirectory, 'startup-old.log'), Buffer.from(marker('yukari-bak')));
    const launching = f.launch();
    const { args } = await f.didSpawn;
    await delay(130);
    assert.equal(f.session.ready, false, 'An older ready marker must not release this launch');
    const log = args[args.indexOf('--log-file') + 1];
    f.files.set(log, Buffer.from('x'.repeat(65530) + 'STARTUP_STAGE rea'));
    await delay(130);
    assert.equal(f.session.ready, false);
    f.files.set(log, Buffer.concat([f.files.get(log), Buffer.from('dy 2.0\n' + 'x'.repeat(18000))]));
    assert.deepEqual(await launching, { basarili: true });
    assert.equal(f.session.ready, true);
});

test('readiness captured by ownChild before the waiter attaches is preserved for both games', async t => {
    for (const id of Object.keys(requiredFiles)) {
        const f = fixture(t, id, { onSpawn() {} });
        const own = f.session.ownChild.bind(f.session);
        f.session.ownChild = (child, options) => {
            own(child, options); child.stdout.write(marker(id) + '\n'); return child;
        };
        assert.deepEqual(await f.launch(), { basarili: true });
    }
});

test('Lazer Köprü opens offline with the Launcher shared owner and requires its own complete ready marker', async t => {
    const f = fixture(t, 'lazer-kopru', { onSpawn() {} });
    const launching = f.launch({ createBridge: () => assert.fail('Lazer must not create balloon bridge'),
        widgetPort: 31975, widgetAccessKey: 'launcher-key',
        env: { ...f.dependencies.env, LASER_LAUNCH_USERNAME: 'stale', mng_widget_port: '1', MNG_WIDGET_ACCESS_KEY: 'stale' } });
    const { child, args, config } = await f.didSpawn;
    child.stdout.write('STARTUP_STAGE ready 1\nTIKMNG_GAME_READY lazer-');
    await delay(10);
    assert.equal(f.session.ready, false);
    child.stdout.write('kopru\n');
    assert.deepEqual(await launching, { basarili: true });
    assert.deepEqual(args, []);
    assert.equal(config.env.MNG_SHARED_LIVE_URL, 'http://127.0.0.1:39998');
    assert.equal(config.env.MNG_SHARED_LIVE_TOKEN, 'b'.repeat(64));
    assert.equal(config.env.LASER_LAUNCH_USERNAME, 'host');
    assert.equal(config.env.MNG_WIDGET_PORT, '31975');
    assert.equal(config.env.MNG_WIDGET_ACCESS_KEY, 'launcher-key');
    assert.equal(config.env.mng_widget_port, undefined);
    assert.equal(Object.keys(config.env).some(key => /^BALLOON_/.test(key)), false);
    assert.equal(f.sharedOptions.ensureLive, f.session.ensureLive);
    assert.deepEqual(f.writes, []);
    child.exitCode = 0; child.emit('exit', 0);
    await f.session.close();
    assert.equal(f.session.error, null);
    assert.deepEqual(f.resources, { bridge: 0, shared: 1 });
});

test('Lazer validates complete port lines, preserves the first target, and revokes it on cleanup', async t => {
    const { targetForGame } = require('../lib/game-widget-target.cjs');
    const f = fixture(t, 'lazer-kopru', { onSpawn() {} });
    const launching = f.launch();
    const { child } = await f.didSpawn;
    const target = () => targetForGame(f.session, 'lazer-kopru');
    for (const line of ['0', '-1', '65536', '999999', '1.5', '4000 extra', 'NaN']) {
        child.stdout.write(`TIKMNG_WIDGET_PORT lazer-kopru ${line}\n`);
        assert.equal(target(), null, line);
    }
    child.stdout.write('prefix TIKMNG_WIDGET_PORT lazer-kopru 4000\nTIKMNG_WIDGET_PORT vs 4000\n');
    assert.equal(target(), null);
    child.stdout.write('TIKMNG_WIDGET_PORT lazer-kopru 4');
    assert.equal(target(), null, 'partial digits cannot register a port');
    child.stdout.write('4001\r\nTIKMNG_WIDGET_PORT lazer-kopru 40002\n');
    assert.deepEqual(target(), { port: 44001, channel: 'host', identity: child });
    assert.equal(targetForGame(f.session, 'vs'), null);
    child.stdout.write(marker('lazer-kopru') + '\n');
    await launching;
    assert.equal(target().port, 44001);
    await f.session.close();
    assert.equal(target(), null);
    assert.equal(child.mngWidgetGame, undefined);
    assert.equal(child.stdout.listenerCount('data'), 0);
    assert.deepEqual(f.resources, { bridge: 0, shared: 1 });
});

test('Lazer captures a port already buffered by ownChild and drops inherited widget credentials', async t => {
    const f = fixture(t, 'lazer-kopru', { onSpawn() {} });
    const own = f.session.ownChild.bind(f.session);
    f.session.ownChild = (child, options) => {
        own(child, options);
        child.stdout.write('TIKMNG_WIDGET_PORT lazer-kopru 65535\n' + marker('lazer-kopru') + '\n');
        return child;
    };
    await f.launch({ widgetPort: 65536, widgetAccessKey: 'invalid-port',
        env: { ...f.dependencies.env, MNG_WIDGET_PORT: '1234', MNG_WIDGET_ACCESS_KEY: 'inherited' } });
    const { child, config } = f.spawned[0];
    assert.deepEqual(child.mngWidgetGame, { game: 'lazer-kopru', port: 65535 });
    assert.equal(config.env.MNG_WIDGET_PORT, undefined);
    assert.equal(config.env.MNG_WIDGET_ACCESS_KEY, undefined);
});

test('Lazer shared LIVE only connects on an explicit request and closes with the game session', async t => {
    const { createGameLiveServer } = require('../lib/game-live-server.cjs');
    const f = fixture(t, 'lazer-kopru');
    const starts = [], observers = new Set();
    const status = { status: 'connected', username: 'host', roomId: '700001' };
    f.session.ensureLive = async name => { starts.push(name); return status; };
    await f.launch({ createSharedServer: createGameLiveServer, getStatus: () => status,
        observe(observer) { observers.add(observer); return () => observers.delete(observer); } });
    const env = f.spawned[0].config.env;
    assert.deepEqual(starts, []);
    assert.equal(observers.size, 0);
    const id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    const headers = { Authorization: 'Bearer ' + env.MNG_SHARED_LIVE_TOKEN };
    const stream = await fetch(`${env.MNG_SHARED_LIVE_URL}/events?id=${id}&username=host`, { headers });
    assert.equal(stream.status, 200);
    assert.deepEqual(starts, [], 'subscribing alone does not connect LIVE');
    const connected = await fetch(`${env.MNG_SHARED_LIVE_URL}/connect?id=${id}`, { method: 'POST', headers });
    assert.equal(connected.status, 200);
    assert.deepEqual((await connected.json()).gifts, gifts);
    assert.deepEqual(starts, ['host']);
    assert.equal(observers.size, 1);
    assert.equal(f.spawned.length, 1);
    await f.session.close();
    await stream.body.cancel();
    assert.equal(observers.size, 0);
    await assert.rejects(fetch(env.MNG_SHARED_LIVE_URL));
    assert.equal(f.killed.length, 1);
});

test('Lazer shared server completing after cancellation is disposed before spawn', async t => {
    const f = fixture(t, 'lazer-kopru');
    let finish, started;
    const creating = new Promise(resolve => { started = resolve; });
    const launching = f.launch({ createSharedServer: () => new Promise(resolve => { finish = resolve; started(); }) });
    await creating;
    await f.session.close();
    finish({ close: async () => { f.resources.shared++; } });
    await assert.rejects(launching, /iptal/);
    assert.equal(f.spawned.length, 0);
    assert.deepEqual(f.resources, { bridge: 0, shared: 1 });
});

test('missing package, spawn error, early exit, cancellation and timeout never report ready', async t => {
    for (const mode of ['missing', 'spawn', 'exit', 'cancel', 'timeout', 'log-error']) {
        await t.test(mode, async t => {
            const f = fixture(t, 'yukari-bak', { timeout: mode === 'timeout' ? 30 : 1000,
                onSpawn({ child }) { queueMicrotask(() => {
                    if (mode === 'spawn') child.emit('error', new Error('ENOENT executable'));
                    if (mode === 'exit') { child.exitCode = 1; child.stderr.write('engine failed'); child.emit('exit', 1); }
                    if (mode === 'cancel') void f.session.close();
                }); } });
            if (mode === 'missing') f.files.delete(path.join(f.directory, 'bridge/runtime/live-session.cjs'));
            if (mode === 'log-error') f.io.openSync = () => { throw Object.assign(new Error('read denied'), { code: 'EACCES' }); };
            await assert.rejects(f.launch(), mode === 'timeout' ? /120 saniye/ : mode === 'log-error' ? /kaydı okunamadı/ : /./);
            assert.equal(f.session.ready, false);
            assert.equal(f.session.closed, true);
            assert.equal(f.session.disposers.size, 0);
            assert.equal(f.spawned.length, mode === 'missing' ? 0 : 1);
            assert.deepEqual(f.resources, mode === 'missing' ? { bridge: 0, shared: 0 } : { bridge: 1, shared: 1 });
            if (f.spawned.length) assert.equal(f.spawned[0].child.stdout.listenerCount('data'), 0);
        });
    }
});

test('a bridge completing after cancellation is disposed and cannot spawn a game', async t => {
    const f = fixture(t);
    let finish, creating;
    const started = new Promise(resolve => { creating = resolve; });
    const launching = f.launch({ createBridge: () => new Promise(resolve => { finish = resolve; creating(); }) });
    await started;
    await f.session.close();
    finish({ close: async () => { f.resources.bridge++; } });
    await assert.rejects(launching, /iptal/);
    assert.deepEqual(f.resources, { bridge: 1, shared: 1 });
    assert.equal(f.spawned.length, 0);
});

test('bridge setup failure disposes its shared server before any executable starts', async t => {
    const f = fixture(t);
    await assert.rejects(f.launch({ createBridge: async () => { throw new Error('bridge setup failed'); } }), /bridge setup failed/);
    assert.deepEqual(f.resources, { bridge: 0, shared: 1 });
    assert.equal(f.spawned.length, 0);
});

test('normal launcher IPC validates packages, serializes duplicate clicks and closes owned games', async t => {
    const source = fs.readFileSync(path.join(launcher, 'main.js'), 'utf8');
    for (const id of Object.keys(requiredFiles)) {
        const f = fixture(t, id);
        const handlers = {}, messages = [], observers = new Set();
        const owner = Object.assign(new EventEmitter(), { isDestroyed: () => false,
            webContents: { send: (channel, value) => messages.push({ channel, value }) } });
        const context = vm.createContext({
            require(name) {
                if (name === './lib/game-launch-session.cjs') return { GameLaunchSession: f.Session };
                if (name === './lib/two-new-games.cjs') return {
                    validatePackageDirectory: (directory, game) => integration.validatePackageDirectory(directory, game, f.io),
                    launchTwoNewGame: options => integration.launchTwoNewGame({ ...options, ...f.dependencies })
                };
                if (name === './lib/native-window.cjs') return { showNativeWindow: async () => {} };
                return require(path.join(launcher, name));
            },
            app: Object.assign(new EventEmitter(), { getPath: () => f.appData }),
            mainWindow: owner, appWindow: null, zombieWarProcess: null, platform: null, process, path,
            __dirname: launcher, preview: { enabled: false },
            fs: { ...f.io, existsSync: () => false, readFileSync: () => JSON.stringify(gifts) },
            store: { get: (key, fallback) => ({ lisans_kod: 'test-license', is_unlimited: true, tiktok_active_account: 'host' })[key] ?? fallback },
            ipcMain: { handle: (name, handler) => { handlers[name] = handler; } },
            OYUN_TANIMLARI: { [id]: { ad: id } }, oyunKuruluMu: () => true, oyunKlasoruBul: () => f.directory,
            widgetLiveStatus: { status: 'connected', username: 'host', roomId: '700001' }, sharedLiveObservers: observers,
            widgetChannel: 'host', widgetKanaliniDegistir() {},
            WIDGET_PORT: 31975, WIDGET_ACCESS_KEY: 'launcher-widget-key',
            gameLiveOwner: { bind: () => async () => assert.fail('No launch-time live connection') }
        });
        const validationStart = source.indexOf('function oyunAnaDosyalariVar(');
        const validationEnd = source.indexOf('\nfunction ', validationStart + 1);
        vm.runInContext(source.slice(validationStart, validationEnd), context);
        assert.equal(vm.runInContext(`oyunAnaDosyalariVar(${JSON.stringify(f.directory)}, '${id}')`, context), true);
        const start = source.indexOf('let aktifOyun = null;');
        const end = source.indexOf('// HTTP / HTTPS YARDIMCILARI', start);
        assert.ok(start >= 0 && end > start);
        vm.runInContext(source.slice(start, end), context);
        t.after(() => vm.runInContext('oyunOturumu?.close()', context));
        const launch = () => handlers['uygulamayi-ac']({}, { uygulama: id });
        const results = await Promise.all([launch(), launch()]);
        assert.ok(results.every(result => result.basarili), JSON.stringify(results));
        assert.equal(f.spawned.length, 1, 'Repeated clicks must reuse the existing game');
        if (id === 'yukari-bak' || id === 'lazer-kopru') {
            assert.equal(JSON.stringify(f.sharedOptions.getGifts()), JSON.stringify(gifts));
            const observer = {};
            const detach = f.sharedOptions.observe(observer);
            assert.ok(observers.has(observer)); detach(); assert.equal(observers.size, 0);
        }
        if (id === 'lazer-kopru') {
            assert.equal(f.spawned[0].config.env.MNG_WIDGET_PORT, '31975');
            assert.equal(f.spawned[0].config.env.MNG_WIDGET_ACCESS_KEY, 'launcher-widget-key');
            const { targetForGame } = require('../lib/game-widget-target.cjs');
            assert.equal(targetForGame(vm.runInContext('oyunOturumu', context), id).port, 44001);
        }
        const active = vm.runInContext('oyunOturumu', context);
        t.after(() => active?.close());
        owner.emit('closed'); await active.close();
        assert.equal(vm.runInContext('oyunOturumu', context), null);
        assert.equal(f.killed.length, 1);
        assert.ok(messages.some(message => message.channel === 'oyun-kapandi'));
    }
});

test('actual balloon bridge consumes only the shared server; replay and reconnect award once and cleanup detaches SSE', { timeout: 8000 }, async t => {
    assert.ok(sourceRoot, 'The existing balloon game source is required');
    const bridgeDirectory = path.join(sourceRoot, 'apps/balloon-house/bridge');
    const { installed } = require(path.join(bridgeDirectory, 'lib/dependencies.cjs'));
    const wsPath = installed('ws');
    const WebSocket = require(wsPath);
    const { createBridge } = require(path.join(bridgeDirectory, 'server.cjs'));
    const { createGameLiveServer } = require(baseFile('lib/game-live-server.cjs'));
    const observers = new Set(), starts = [], actions = [], statuses = [];
    const f = fixture(t);
    f.session.ensureLive = async name => { starts.push(name); return status; };
    const status = { status: 'connected', username: 'host', roomId: '700001' };
    let bridge, shared;
    await f.launch({
        resolveDependency: () => path.join(path.dirname(wsPath), 'package.json'),
        getStatus: () => status,
        observe(observer) { observers.add(observer); return () => observers.delete(observer); },
        createSharedServer: async options => { shared = await createGameLiveServer(options); return shared; },
        createBridge: async options => {
            bridge = await createBridge({ ...options, liveOptions: {
                ownerGuard: () => assert.fail('No independent owner lookup'),
                createConnection: () => assert.fail('No independent TikTok connection')
            } });
            return bridge;
        }
    });
    assert.deepEqual(starts, [], 'Starting the executable alone does not connect TikTok');
    const client = new WebSocket(bridge.url);
    t.after(() => client.terminate());
    client.on('message', bytes => {
        const value = JSON.parse(bytes);
        if (value.type === 'action') actions.push(value);
        if (value.type === 'status') statuses.push(value);
    });
    await once(client, 'open');
    async function until(predicate) {
        for (let i = 0; i < 150; i++) { if (predicate()) return; await delay(10); }
        assert.fail('Expected bridge response did not arrive: ' + JSON.stringify(statuses));
    }
    const configure = () => client.send(JSON.stringify({ type: 'configure', rules: [{ giftId: '5655', action: 'add_balloons', amount: 2 }] }));
    const connect = async () => {
        const count = statuses.filter(value => value.status === 'connected').length;
        client.send(JSON.stringify({ type: 'connect', username: 'host' }));
        await until(() => statuses.filter(value => value.status === 'connected').length > count);
    };
    configure(); await connect();
    assert.deepEqual(starts, ['host']);
    assert.equal(observers.size, 1);
    const event = { msgId: 'one-gift', giftId: 5655, giftType: 0, repeatCount: 1,
        user: { userId: '12345', uniqueId: 'viewer', nickname: 'Viewer' } };
    const emit = value => { for (const observer of observers) observer.event('gift', value, status); };
    emit(event); emit(event);
    await until(() => actions.length === 1);
    assert.equal(actions[0].amount, 2);
    assert.equal(actions[0].sender.username, 'viewer');
    client.send(JSON.stringify({ type: 'disconnect' }));
    await until(() => observers.size === 0);
    await connect();
    emit(event); emit({ ...event, msgId: 'new-gift' });
    await until(() => actions.length >= 2);
    await delay(30);
    assert.equal(actions.length, 2, 'Reconnection must not turn the old receipt into a new award');
    assert.deepEqual(starts, ['host', 'host']);
    await f.session.close();
    assert.equal(observers.size, 0);
    await assert.rejects(fetch(shared.url));
    assert.equal(f.killed.length, 1);
});
