'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), fsp = fs.promises, path = require('node:path'), os = require('node:os');
const crypto = require('node:crypto'), { EventEmitter } = require('node:events');
const ant = require('../lib/ant-package.cjs');
const { GameLaunchSession } = require('../lib/game-launch-session.cjs');
const sha = data => crypto.createHash('sha256').update(data).digest('hex');
async function temporary(t) {
    const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'tikmng-ant-launcher-'));
    t.after(async () => {
        assert.equal(path.dirname(root), path.resolve(os.tmpdir()));
        assert.match(path.basename(root), /^tikmng-ant-launcher-/);
        await fsp.rm(root, { recursive: true, force: true });
    });
    return root;
}
async function fixture(t) {
    const root = await temporary(t), directory = path.join(root, 'package');
    const manifest = { schemaVersion: 1, type: ant.TYPE, id: 'ant-garden', version: '0.1.36',
        platform: 'win32-x64', entry: ant.ENTRY, nativeExecutable: ant.EXECUTABLE, files: [] };
    const jsonFiles={
        'TikMnGLauncher/assets/settings/gifts.json':[{id:'5655',name:'Rose'}],
        'TikMnGLauncher/assets/settings/default-actions-v1.json':{schema:1,rules:[{giftId:'5655',action:'plant',amount:1000}]},
        'TikMnGLauncher/bridge/runtime/DEPENDENCIES.json':{packages:['tiktok-live-connector','ws'].map(name=>({name,path:'node_modules/'+name}))}
    };
    for (const name of [...ant.REQUIRED, 'Summer For Ant_Data/Plugins/x86_64/steam_api64.dll', 'tikmng-game.json',
        'TikMnGLauncher/assets/settings/gifts/5655.png','TikMnGAssets/gifts/5655.png',
        ...['tiktok-live-connector','ws'].map(name=>'TikMnGLauncher/bridge/runtime/node_modules/'+name+'/package.json')]) {
        const file = path.join(directory, name), data = Buffer.from(Object.hasOwn(jsonFiles,name)?JSON.stringify(jsonFiles[name]):'fixture: ' + name);
        await fsp.mkdir(path.dirname(file), { recursive: true }); await fsp.writeFile(file, data);
        manifest.files.push({ path: name, bytes: data.length, sha256: sha(data) });
    }
    const save = () => fsp.writeFile(path.join(directory, 'ant-package.json'), JSON.stringify(manifest));
    await save();
    return { root, directory, manifest, save };
}
function session(t) {
    const value = new GameLaunchSession({ game: 'ant-garden', title: 'Karınca Bahçesi' });
    value.ensureLive = () => {};
    t.after(async () => { await value.close(); assert.equal(value.cleanupError, null); });
    return value;
}
test('full package includes base + entry + bundled Electron; verifies every indexed byte without Steam', async t => {
    const f = await fixture(t);
    assert.equal(ant.validatePackageDirectory(f.directory), true);
    assert.equal((await ant.verifyPackageDirectory(f.directory)).version, '0.1.36');
    assert.equal(require('../lib/install-paths.cjs').validate(f.directory, 'ant-garden', { 'ant-garden': { nativeExecutable: 'CAAAHR.exe' } }), true);
    const file = path.join(f.directory, 'GameAssembly.dll');
    const data = await fsp.readFile(file); data[0] ^= 1; await fsp.writeFile(file, data);
    await assert.rejects(ant.verifyPackageDirectory(f.directory), /GameAssembly/);
});
test('index rejects missing runtime, duplicate/traversal paths, unknown files, and distributed private state', async t => {
    const f = await fixture(t), original = structuredClone(f.manifest.files);
    for (const files of [original.filter(row => row.path !== 'TikMnGLauncher/electron.exe'),
        original.filter(row=>row.path!=='TikMnGLauncher/bridge/runtime/live-session.cjs'),
        original.filter(row=>!row.path.endsWith('.png')),
        original.filter(row=>!row.path.includes('/node_modules/')),
        [...original, original[0]], [...original, { path: '../outside', bytes: 1, sha256: 'a'.repeat(64) }],
        [...original, { path: 'Control/state.json', bytes: 1, sha256: 'a'.repeat(64) }]]) {
        f.manifest.files = files; await f.save(); assert.equal(ant.validatePackageDirectory(f.directory), false);
    }
    f.manifest.files = original; await f.save();
    await fsp.writeFile(path.join(f.directory, 'unknown.dll'), 'x');
    await assert.rejects(ant.verifyPackageDirectory(f.directory), /listelenmemiş/);
    await fsp.unlink(path.join(f.directory, 'unknown.dll'));
    await fsp.mkdir(path.join(f.directory, 'control')); await fsp.writeFile(path.join(f.directory, 'control/settings.json'), 'user settings');
    await assert.rejects(ant.verifyPackageDirectory(f.directory), /listelenmemiş/);
    await ant.verifyPackageDirectory(f.directory, { allowMutable: true });
    assert.equal(await fsp.readFile(path.join(f.directory, 'control/settings.json'), 'utf8'), 'user settings');
});
test('launcher uses entry EXE, stable saves and shared LIVE; wrapper exit 0 does not close native session', async t => {
    const f = await fixture(t), s = session(t), calls = [], terminated = [];
    let running = [], closed = 0;
    const result = await ant.launchAnt({ directory: f.directory, session: s, username: '@Viewer', appData: f.root,
        env: { ELECTRON_RUN_AS_NODE: '1', NODE_OPTIONS: '--inspect', ANT_USER_DATA: 'bad', CARROT_GAME_ROOT: 'bad', SteamAppId: 'unchanged' },
        readProcesses: async () => running,
        createSharedServer: async () => ({ url: 'http://127.0.0.1:1', token: 'private', close: () => { closed++; } }),
        spawnProcess(exe, args, options) { calls.push({ exe, args, options }); const c = new EventEmitter();
            c.pid = 456; c.exitCode = 0; c.signalCode = null; queueMicrotask(() => c.emit('exit', 0)); return c; },
        ready: async () => { running = [{ ProcessId: 123, ExecutablePath: path.join(f.directory, ant.EXECUTABLE) }]; return 123; },
        terminate: async child => { if (child.exitCode == null) { terminated.push(child.pid); running = []; } }
    });
    assert.equal(result.basarili, true); assert.equal(s.ready, true); assert.equal(s.closed, false);
    assert.equal(calls.length, 1); assert.equal(calls[0].exe, path.join(f.directory, ant.ENTRY));
    const env = calls[0].options.env;
    assert.equal(env.ANT_USER_DATA, path.join(f.root, 'TikMnG/AntGarden/v1'));
    assert.equal(env.ANT_CONTROL_ROOT, path.join(f.directory, 'control'));
    assert.equal(env.ANT_LAUNCH_USERNAME, 'viewer'); assert.equal(env.MNG_SHARED_LIVE_TOKEN, 'private');
    assert.equal(env.ELECTRON_RUN_AS_NODE, undefined); assert.equal(env.NODE_OPTIONS, undefined); assert.equal(env.CARROT_GAME_ROOT, undefined);
    assert.equal(env.SteamAppId, 'unchanged', 'platform environment is not spoofed');
    await s.close(); assert.deepEqual(terminated, [123]); assert.equal(closed, 1);
    assert.equal(fs.existsSync(path.join(env.ANT_USER_DATA, 'launcher-launch.lock')), false);
});
test('existing same-path game attaches once, other version or unreadable process blocks another launch', async t => {
    for (const mode of ['same', 'other', 'unreadable']) {
        const f = await fixture(t), s = session(t);
        const rows = [{ ProcessId: 12, ExecutablePath: mode === 'unreadable' ? '' : path.join(mode === 'same' ? f.directory : f.root, ant.EXECUTABLE) }];
        let spawns = 0, servers = 0, handoffs=0;
        const task = ant.launchAnt({ directory: f.directory, session: s, appData: f.root,
            readProcesses: async () => rows, spawnProcess: () => { spawns++; },
            createSharedServer: async () => { servers++; return {url:'http://127.0.0.1:1234/',token:'a'.repeat(64),close(){}}; },handoff:async()=>{handoffs++;}, ready: async () => 12 });
        if (mode === 'same') assert.equal((await task).attached, true);
        else await assert.rejects(task, /Başka klasörde|süreç yolu/);
        assert.equal(spawns, 0); assert.equal(servers, mode==='same'?1:0);assert.equal(handoffs,mode==='same'?1:0); await s.close();
    }
});
test('spawn and native platform errors surface and clean shared resources', async t => {
    const f = await fixture(t), s = session(t); let closed = 0;
    await assert.rejects(ant.launchAnt({ directory: f.directory, session: s, appData: f.root,
        readProcesses: async () => [], createSharedServer: async () => ({ close: () => { closed++; } }),
        spawnProcess: () => { const c = new EventEmitter(); queueMicrotask(() => c.emit('error', Error('native denied'))); return c; },
        ready: async options => { await new Promise(resolve => setImmediate(resolve)); throw options.launchFailure(); },
        terminate: async () => {}
    }), /native denied/);
    assert.equal(closed, 1); assert.equal(s.closed, true);
    await fsp.mkdir(path.join(f.directory, 'control'), { recursive: true });
    await fsp.writeFile(path.join(f.directory, 'control/state.json'), JSON.stringify({ error: 'Platform initialization failed' }));
    await fsp.writeFile(path.join(f.directory, 'control/bridge-ready.json'), '{}');
    await assert.rejects(ant.waitForReady({ directory: f.directory, executable: path.join(f.directory, ant.EXECUTABLE),
        session: { closed: false }, startedAt: Date.now(), readProcesses: async () => [], timeoutMs: 100 }), /Platform initialization failed/);
});
test('readiness requires fresh native state, bridge heartbeat and exactly one real process', async t => {
    const root = await temporary(t); await fsp.mkdir(path.join(root, 'control'));
    const state = path.join(root, 'control/state.json'), beat = path.join(root, 'control/bridge-ready.json');
    await fsp.writeFile(state, '{"ready":true}'); await fsp.writeFile(beat, JSON.stringify({ at: Date.now() }));
    const executable = path.join(root, ant.EXECUTABLE), options = { directory: root, executable,
        session: { closed: false }, startedAt: Date.now() - 1000,
        readProcesses: async () => [{ ProcessId: 7, ExecutablePath: executable }], timeoutMs: 150 };
    assert.equal(await ant.waitForReady(options), 7);
    await fsp.writeFile(beat, JSON.stringify({ at: Date.now() - 100000 }));
    await assert.rejects(ant.waitForReady(options), /hazır sinyali/);
});
test('launch lock is shared across versions and preserves user settings', async t => {
    const root = await temporary(t), data = path.join(root, 'TikMnG/AntGarden/v1');
    const release = await ant.acquireLock(data);
    await fsp.writeFile(path.join(data, 'tikmng-actions-v1.json'), '{"rules":[]}');
    await assert.rejects(ant.acquireLock(data), /zaten açık/);
    await release(); const next = await ant.acquireLock(data); await next();
    assert.equal(await fsp.readFile(path.join(data, 'tikmng-actions-v1.json'), 'utf8'), '{"rules":[]}');
});
