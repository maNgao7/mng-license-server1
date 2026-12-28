'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { spawn } = require('node:child_process');
const { GameLaunchSession } = require('../lib/game-launch-session.cjs');
const { validatePackageDirectory, verifyPackageDirectory, launchBolge } = require('../lib/bolge-package.cjs');

function fixture(t) {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'bolge-test-'));
    t.after(() => fs.rmSync(directory, { recursive: true, force: true, maxRetries: 3 }));
    const file = name => path.join(directory, name);
    const entry = 'game/Bolge-Savasi.exe';
    const files = [entry, 'game/Bolge-Savasi.pck', 'bridge/node.exe', 'bridge/bridge.cjs', 'bridge/lib/test.cjs']
        .map(name => {
            fs.mkdirSync(path.dirname(file(name)), { recursive: true });
            fs.writeFileSync(file(name), name);
            return { path: name, bytes: Buffer.byteLength(name), sha256: createHash('sha256').update(name).digest('hex') };
        });
    const manifest = { schemaVersion: 1, id: 'bolge-savasi', version: '0.0.48', entry, files };
    const save = value => fs.writeFileSync(file('bolge-package.json'), JSON.stringify(value));
    save(manifest);
    return { directory, file, manifest, save };
}

test('incoming and installed inventories, marker, cancellation and unlisted files', async t => {
    const { directory, file, manifest } = fixture(t);
    assert.equal(validatePackageDirectory(directory), true);
    assert.deepEqual(await verifyPackageDirectory(directory), manifest);
    fs.writeFileSync(file('.tikmng-package.json'), '{}');
    assert.equal((await verifyPackageDirectory(directory, { allowMutable: true })).version, '0.0.48');
    await assert.rejects(verifyPackageDirectory(directory, { signal: AbortSignal.abort() }), { name: 'AbortError' });
    fs.writeFileSync(file('game/extra.dll'), 'extra');
    await assert.rejects(verifyPackageDirectory(directory, { allowMutable: true }), /extra\.dll/);
});

test('invalid identity, Windows paths, collisions, index metadata and missing payload', async t => {
    const { directory, manifest, save, file } = fixture(t);
    const files = manifest.files;
    for (const change of [{ id: 'other' }, { entry: 'bridge/node.exe' }, { schemaVersion: 2 },
        { version: 'invalid' }, { files: files.slice(1) },
        ...['../x', 'C:/x', 'bridge/CON', 'bridge/a:stream', 'Bridge/Node.exe', 'bridge/node.exe/x',
            '.tikmng-package.json', 'bolge-package.json'].map(name => ({ files: [...files, { ...files[0], path: name }] })),
        ...[{ bytes: -1 }, { sha256: 'bad' }].map(value => ({ files: [...files.slice(0, -1), { ...files.at(-1), ...value }] }))]) {
        save({ ...manifest, ...change });
        assert.equal(validatePackageDirectory(directory), false, JSON.stringify(change));
    }
    save(manifest);
    fs.unlinkSync(file('game/Bolge-Savasi.pck'));
    assert.equal(validatePackageDirectory(directory), false);
    await assert.rejects(verifyPackageDirectory(directory), /Bolge-Savasi\.pck/);
});

test('hard-linked files and directory junctions are refused', async t => {
    const { directory, file } = fixture(t);
    fs.linkSync(file('bridge/node.exe'), file('link'));
    assert.equal(validatePackageDirectory(directory), false);
    fs.unlinkSync(file('link'));
    fs.symlinkSync(file('bridge'), file('junction'), 'junction');
    await assert.rejects(verifyPackageDirectory(directory), /junction/);
});

function harness(t) {
    const { directory, file, manifest } = fixture(t);
    const session = new GameLaunchSession({ game: manifest.id, title: 'Bölge Savaşı' });
    t.after(() => session.close());
    session.tiktokUser = 'test_account';
    const callbacks = { session, getStatus() {}, getChannel() {}, observe() {}, subscribeSharedEvents() {} };
    const state = { created: 0, closed: 0 };
    const options = { ...callbacks, directory, readyTimeoutMs: 5000,
        async createOwner(args) {
            assert.deepEqual(args, callbacks);
            state.created++;
            return { url: 'http://127.0.0.1:1', token: 'synthetic', close() { state.closed++; } };
        },
        async showWindow(pid) {
            assert.equal(session.ready, false);
            assert.equal(pid, session.nativeChild.pid);
            state.shown = pid;
            return { pid, visible:true };
        },
        spawnProcess(exe, args, opts) {
            assert.equal(opts.windowsHide, false);
            assert.equal(exe, file(manifest.entry));
            assert.deepEqual(args, []);
            assert.equal(opts.cwd, file('game'));
            const env = opts.env;
            assert.equal(env.BOLGE_ACCOUNT, session.tiktokUser);
            assert.equal(env.MNG_LIVE_OWNER_URL, 'http://127.0.0.1:1');
            assert.equal(env.MNG_LIVE_OWNER_TOKEN, 'synthetic');
            assert.equal(env.NODE_PATH, undefined);
            state.readyFile = env.BOLGE_READY_FILE;
            assert.equal(fs.existsSync(state.readyFile), false);
            assert.equal(path.dirname(path.dirname(state.readyFile)), path.resolve(os.tmpdir()));
            return spawn(process.execPath, ['-e', state.script], { ...opts, stdio: 'pipe' });
        }
    };
    return { file, session, options, state };
}

test('same-size bridge tampering blocks launch before creating the owner', async t => {
    const { file, options, state, session } = harness(t);
    const name = 'bridge/lib/test.cjs';
    fs.writeFileSync(file(name), 'x'.repeat(name.length));
    await assert.rejects(launchBolge(options), /test\.cjs/);
    assert.equal(state.created, 0);
    assert.equal(session.closed, true);
});

test('only the child PID marks ready, then normal exit closes the owner once', async t => {
    const { options, state, session } = harness(t);
    state.script = "require('fs').writeFileSync(process.env.BOLGE_READY_FILE, String(process.pid)); process.stdin.resume()";
    const closed = new Promise(resolve => { session.onClosed = resolve; });
    assert.deepEqual(await launchBolge(options), { basarili: true });
    assert.equal(session.ready, true);
    assert.equal(state.shown, session.nativeChild.pid);
    assert.equal(state.closed, 0);
    assert.equal(fs.existsSync(path.dirname(state.readyFile)), false);
    session.nativeChild.stdin.end();
    assert.equal(await closed, null);
    assert.equal(state.closed, 1);
});

test('early exit and wrong PID never mark ready and release the owner and temp directory', async t => {
    for (const earlyExit of [true, false]) {
        const { options, state, session } = harness(t);
        state.script = earlyExit ? 'process.exit(0)' :
            "require('fs').writeFileSync(process.env.BOLGE_READY_FILE, '1'); console.log('MNG_GAME_READY'); setTimeout(()=>{}, 5000)";
        if (!earlyExit) options.readyTimeoutMs = 600;
        await assert.rejects(launchBolge(options), earlyExit ? /hazir olmadan/ : /zaman aşımına/);
        assert.equal(session.ready, false);
        assert.equal(state.closed, 1);
        assert.equal(fs.existsSync(path.dirname(state.readyFile)), false);
    }
});

test('cancellation during owner startup disposes a late owner without spawning', async t => {
    const { options, state, session } = harness(t);
    const create = options.createOwner;
    options.createOwner = async args => {
        await session.close();
        return create(args);
    };
    await assert.rejects(launchBolge(options), /iptal/);
    assert.equal(state.closed, 1);
    assert.equal(state.readyFile, undefined);
});

test('hidden or unrelated game window cannot report ready', async t => {
    for (const visible of [true, false]) {
        const { options, state, session } = harness(t);
        state.script = "require('fs').writeFileSync(process.env.BOLGE_READY_FILE, String(process.pid)); process.stdin.resume()";
        options.showWindow = async pid => ({ visible, pid: visible ? pid+1 : pid });
        await assert.rejects(launchBolge(options), /ekranda/);
        assert.equal(session.ready,false);
        assert.equal(state.closed,1);
        assert.equal(fs.existsSync(path.dirname(state.readyFile)),false);
    }
});
