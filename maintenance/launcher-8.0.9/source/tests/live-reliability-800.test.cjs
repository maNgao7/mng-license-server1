'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const { pathToFileURL } = require('node:url');
const { createLiveReport } = require('../lib/live-report.cjs');
const { classifyLiveFailure, LIVE_FAILURE_CODES } = require('../lib/live-failure.cjs');

// The publication tree is assembled concurrently. Load only an unchanged
// profile helper from the explicit 7.0.40 baseline if not assembled yet.
const base = path.resolve(__dirname, '../.release-test-context/launcher-7.0.40');
const loaded = new Map();
function loadOwned(filename) {
    if (loaded.has(filename)) return loaded.get(filename).exports;
    const instance = new Module(filename, module);
    loaded.set(filename, instance);
    const normal = Module.createRequire(filename);
    instance.require = id => {
        if (id.startsWith('.')) {
            const target = path.resolve(path.dirname(filename), id);
            if (fs.existsSync(target)) return loadOwned(target);
            return require(path.join(base, 'lib', path.basename(target)));
        }
        return normal(id);
    };
    instance._compile(fs.readFileSync(filename, 'utf8'), filename);
    return instance.exports;
}
const { createLiveSession } = loadOwned(path.resolve(__dirname, '../lib/live-session.cjs'));
const flush = () => new Promise(resolve => setImmediate(resolve));
function fixture(connectImpl = () => new Promise(() => {}), onStatus) {
    let time = 10000, next = 0;
    const pending = new Map(), connections = [], rows = [];
    const timers = {
        setTimeout(callback, delay) { const id = ++next; pending.set(id, { callback, at: time + delay }); return id; },
        clearTimeout(id) { pending.delete(id); }
    };
    const session = createLiveSession({ clock: () => time, timers, random: () => 0.5,
        createConnection() {
            const connection = new EventEmitter();
            connection.liveStage = 'signing';
            connection.connect = () => connectImpl(connection);
            connection.disconnect = () => { connection.emit('disconnected'); };
            connections.push(connection);
            return connection;
        }, onStatus(value) { rows.push(value); onStatus?.(value); }
    });
    return { session, connections, rows, pending,
        async advance(ms) { time += ms; for (const [id, timer] of [...pending]) {
            if (timer.at <= time) { pending.delete(id); timer.callback(); }
        } await flush(); }
    };
}

test('800 report retains every classifier code, including previously dropped DNS/TLS codes', () => {
    for (const code of LIVE_FAILURE_CODES) {
        const report = createLiveReport({ now: () => 0 });
        const failure = classifyLiveFailure({ code });
        report.record({ status: 'error', ...failure });
        assert.deepEqual(JSON.parse(report.text({})).entries[0].codes, [code]);
    }
});

test('800 report bounds controls and sanitizes malformed, private and cancellation data', () => {
    const report = createLiveReport({ now: () => 0 });
    for (let i = 0; i < 45; i++) report.recordControl('account-selected');
    report.recordControl('PRIVATE');
    report.record({ status: 'disconnected', reason: 'stopped', diagnostic: {
        stage: 'PRIVATE', codes: 'PRIVATE', httpStatuses: {}, elapsedMs: 'PRIVATE', canceled: 'PRIVATE'
    }, lastFailure: { reason: 'PRIVATE', diagnostic: { codes: ['EAI_FAIL', 'PRIVATE'], httpStatuses: [403, 'PRIVATE'] } } });
    const text = report.text({ version: '8.0.0', username: 'PRIVATE' });
    const entries = JSON.parse(text).entries;
    assert.equal(entries.length, 40);
    assert.equal(text.includes('PRIVATE'), false);
    assert.equal(entries[0].control, 'account-selected');
    assert.deepEqual(entries.at(-1).lastFailure.codes, ['EAI_FAIL']);
    assert.equal('elapsedMs' in entries.at(-1), false);
    assert.equal('canceled' in entries.at(-1), false);
});

for (const action of ['stop', 'close', 'replace']) test(`800 canceled connecting is balanced and timed: ${action}`, async () => {
    const f = fixture();
    const first = f.session.start('private.host');
    await flush();
    await f.advance(3000);
    if (action === 'replace') void f.session.start('next.host'); else f.session[action]();
    const result = await first;
    assert.equal(result.reason, { stop: 'stopped', close: 'closed', replace: 'replaced' }[action]);
    assert.equal(result.diagnostic.elapsedMs, 3000);
    assert.equal(result.diagnostic.stage, 'signing');
    assert.equal(result.diagnostic.canceled, result.reason);
    assert.deepEqual(f.rows.slice(0, 2).map(row => row.status), ['connecting', 'disconnected']);
    f.connections[0].emit('error', { code: 'ENOTFOUND' });
    assert.equal(f.session.status().lastFailure, undefined);
    f.session.close();
    assert.equal(f.pending.size, 0);
});

test('800 last failure survives manual stop/restart and success with independent snapshots', async () => {
    let calls = 0;
    const f = fixture(() => {
        if (++calls === 1) throw { code: 'UNABLE_TO_GET_ISSUER_CERT', message: 'PRIVATE' };
        return { roomId: '123' };
    }, snapshot => { if (snapshot.lastFailure) snapshot.lastFailure.diagnostic.codes.push('PRIVATE'); });
    const failed = await f.session.start('private.host');
    assert.equal(failed.reason, 'tls');
    assert.deepEqual(failed.lastFailure.diagnostic.codes, ['UNABLE_TO_GET_ISSUER_CERT']);
    f.session.stop();
    const stopped = f.session.status();
    assert.equal(stopped.lastFailure.reason, 'tls');
    stopped.lastFailure.diagnostic.codes.push('PRIVATE');
    const connected = await f.session.start('private.host');
    assert.equal(connected.status, 'connected');
    assert.equal(connected.diagnostic, null);
    assert.deepEqual(connected.lastFailure.diagnostic.codes, ['UNABLE_TO_GET_ISSUER_CERT']);
    const report = createLiveReport();
    report.recordControl('user-disconnect');
    report.record(connected);
    assert.equal(report.text({}).includes('PRIVATE'), false);
    f.session.close();
});

test('800 automatic retry keeps failure evidence while connecting', async () => {
    let calls = 0;
    const f = fixture(() => { if (++calls === 1) throw { code: 'EAI_NODATA' }; return new Promise(() => {}); });
    await f.session.start('host');
    await f.advance(2000);
    assert.equal(f.session.status().status, 'connecting');
    assert.deepEqual(f.session.status().lastFailure.diagnostic.codes, ['EAI_NODATA']);
    f.session.close();
});

// Optional replay of existing contract suites against these four owned modules.
// SDK runtime is supplied by the caller; no install or network is performed.
if (process.env.TIKMNG_RELIABILITY_BASELINE === '1') {
    for (const name of ['live-session', 'live-failure', 'live-report', 'tiktok-connection']) {
        const filename = path.join(base, 'tests', `${name}.test.cjs`);
        const instance = new Module(filename, module);
        const normal = Module.createRequire(filename);
        instance.require = id => id.startsWith('../lib/') && ['live-session.cjs', 'live-failure.cjs', 'live-report.cjs', 'tiktok-connection.cjs'].includes(path.basename(id))
            ? loadOwned(path.resolve(__dirname, '../lib', path.basename(id))) : normal(id);
        let source = fs.readFileSync(filename, 'utf8');
        if (process.env.TIKMNG_SDK_RUNTIME) {
            for (const dependency of ['tiktok-live-connector', 'tiktok-live-api-sdk']) {
                const entry = require.resolve(dependency, { paths: [process.env.TIKMNG_SDK_RUNTIME] });
                source = source.replace(`import('${dependency}')`, `import(${JSON.stringify(pathToFileURL(entry).href)})`);
            }
        }
        instance._compile(source, filename);
    }
}
