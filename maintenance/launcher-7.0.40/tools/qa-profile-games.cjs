'use strict';
// Run with node. Uses installed Playwright and Electron; does not install anything.
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { _electron } = require(process.env.PLAYWRIGHT_MODULE || 'C:/Users/User/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const root = path.resolve(__dirname, '..');
const evidence = path.join(root, 'verification/profile-games');
const run = path.join(evidence, 'runs', new Date().toISOString().replace(/[:.]/g, '-') + '-' + process.pid);
fs.mkdirSync(run, { recursive: true });
const executablePath = process.env.MNG_QA_ELECTRON || 'D:/TikMnG-Genel-Guncelleme-20261112/launcher-release/node_modules/electron/dist/electron.exe';
const selectedGame = process.argv.find(arg => arg.startsWith('--game='))?.slice(7) || 'both';
assert(['duel', 'contest', 'both'].includes(selectedGame), 'Use --game=duel, --game=contest or --game=both');
const report = { result: 'running', scope: 'Isolated native Electron fixture integration; not real LIVE or public HTTPS evidence', startedAt: new Date().toISOString(), command: 'node maintenance/launcher-7.0.40/tools/qa-profile-games.cjs --game=' + selectedGame, executablePath, run, games: {}, checks: [], screenshots: [], errors: [], openValidation: ['Real TikTok LIVE photo/event delivery', 'Public HTTPS/OBS relay delivery', 'Full source-app UI dispatcher and installed package routing', 'Audible playback quality', 'Final combined launcher release gate is owned by the main task; game gates reported passed earlier were not repeated'] };
const hash = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const tracked = [path.join(root, 'main.js'), ...['profile-duel-launch.cjs', 'profile-contest-launch.cjs', 'profile-duel-overlay.cjs', 'widget-portraits.cjs', 'portrait-engine.cjs', 'game-launch-session.cjs'].map(f => path.join(root, 'lib', f)), ...['profile-duel-0.5.10/src/server.mjs', 'profile-duel-0.5.10/src/launcher-adapter.mjs', 'profile-duel-0.5.10/web/widget-view.mjs', 'profile-duel-0.5.10/web/styles.css', 'profile-contest-0.4.1/source/host.cjs', 'profile-contest-0.4.1/source/dist/widget-bundle.js', 'profile-contest-0.4.1/source/dist/widget.html', 'profile-contest-0.4.1/source/dist/widget.css', 'profile-contest-0.4.1/source/dist/view.mjs', 'profile-contest-0.4.1/source/dist/core.mjs'].filter(f => selectedGame === 'both' || f.startsWith('profile-' + selectedGame)).map(f => path.join(path.dirname(root), f))];
report.inputs = tracked.map(file => ({ file, sha256: hash(file) }));
let desktop;
const qa = async (method, ...args) => desktop.evaluate(async (_electron, { method, args }) => globalThis.qaProfileGames[method](...args), { method, args });
const check = (name, details = {}) => { report.checks.push({ name, result: 'passed', ...details }); console.log('PASS ' + name); };
const writeReport = () => { fs.writeFileSync(path.join(run, 'report.json'), JSON.stringify(report, null, 2)); fs.writeFileSync(path.join(evidence, 'report.json'), JSON.stringify(report, null, 2)); };
async function shot(page, name) {
    const file = path.join(run, name + '.png');
    // Electron capture avoids CDP screenshot stalls in hidden, animated Top views.
    const png = await desktop.evaluate(async ({ BrowserWindow }, url) => {
        const win = BrowserWindow.getAllWindows().find(w => w.webContents.getURL() === url);
        if (!win) throw Error('Screenshot window unavailable: ' + url);
        const visible = win.isVisible();
        if (!visible) win.showInactive();
        let timer;
        try {
            await new Promise(resolve => setTimeout(resolve, 200));
            const image = await Promise.race([win.webContents.capturePage(), new Promise((_resolve, reject) => { timer = setTimeout(() => reject(Error('Native capture timeout')), 8000); })]);
            if (image.isEmpty()) throw Error('Native screenshot is empty');
            return image.toPNG().toString('base64');
        } finally { clearTimeout(timer);if (!visible && !win.isDestroyed()) win.hide(); }
    }, page.url());
    fs.writeFileSync(file, Buffer.from(png, 'base64'));
    report.screenshots.push(file);
}
async function windowFor(url) {
    for (let attempt = 0; attempt < 100; attempt++) {
        const page = desktop.windows().find(p => p.url() === url);
        if (page) { await page.waitForLoadState('domcontentloaded'); return page; }
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw Error('Native window not found: ' + url);
}
async function waitSnapshot(method, predicate, label, timeout = 15000) {
    const start = Date.now();
    let snapshot;
    while (Date.now() - start < timeout) {
        snapshot = await qa(method);
        if (predicate(snapshot)) return snapshot;
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    throw Error(label + ': ' + JSON.stringify(snapshot));
}
async function decoded(page, selector, count) {
    await page.waitForFunction(({ selector, count }) => {
        const images = [...document.querySelectorAll(selector)];
        return images.length === count && images.every(i => !i.hidden && i.complete && i.naturalWidth >= 512 && i.naturalHeight >= 512);
    }, { selector, count }, { timeout: 18000 });
    return page.locator(selector).evaluateAll(images => images.map(i => ({ src: i.getAttribute('src'), width: i.naturalWidth, height: i.naturalHeight, visible: i.getBoundingClientRect().width > 0 && i.getBoundingClientRect().height > 0 })));
}
async function postDuel(page, action, body) {
    const url = new URL(page.url());
    const response = await page.request.post(url.origin + '/api/live/' + action + '?key=' + url.searchParams.get('key'), { data: body });
    assert.equal(response.status(), 200, await response.text());
    return response.json();
}
async function checkWindow(game) {
    const diagnostic = await qa('diagnostics');
    const visible = diagnostic.windows.filter(w => w.visible);
    assert.equal(visible.length, 1, game + ': only its real control window is visible');
    assert(visible.every(w => w.resizable && w.minimizable && w.maximizable && w.sandbox && w.contextIsolation && !w.nodeIntegration));
    await desktop.evaluate(({ BrowserWindow }) => { const win = BrowserWindow.getAllWindows().find(w => w.isVisible()); win.unmaximize();win.setSize(1100, 780); });
    check(game + ': one visible sandboxed resizable native control window');
}
async function duel() {
    const launch = await qa('openDuel');
    assert(launch.ready);
    const control = await windowFor(launch.url), host = await windowFor(launch.hostURL);
    await checkWindow('Duel');
    const frame = control.frameLocator('.preview-frame iframe');
    await frame.locator('#left-handle').waitFor();
    let snapshot = await qa('duelSnapshot');
    assert.equal(snapshot.phase, 'idle');assert.equal(snapshot.owner, null);assert.equal(snapshot.opponent, null);
    await shot(control, 'duel-open-empty');
    for (const [side, username] of [['Sol', 'fixture_alice'], ['Sağ', 'fixture_bob']]) {
        await frame.locator('[aria-label="' + side + ' oyuncu seç"]').click();
        await control.locator('[data-group="chat"]').click();
        await control.locator('[data-person="' + username + '"]').click();
    }
    await waitSnapshot('diagnostics', s => s.reads.some(r => r.name.startsWith('fixture_') && !r.readyAfter), 'Duel must exercise transient missing shared bytes', 12000);
    snapshot = await qa('duelSnapshot');
    assert.equal(snapshot.phase, 'idle');assert.equal(snapshot.scores.left, 0);
    assert.equal(snapshot.owner.username, 'fixture_alice');assert.equal(snapshot.opponent.username, 'fixture_bob');
    check('Duel: empty normal open, manual selection waits idle through delayed shared-cache miss');
    await shot(host, 'duel-host-delayed-fixture');
    await qa('release', ['fixture_alice', 'fixture_bob']);
    await waitSnapshot('duelSnapshot', s => s.owner?.avatarUrl && s.opponent?.avatarUrl, 'Host cache paths ready');
    const gameURL = new URL('/widget', control.url()).href;
    const gameFrame = control.frames().find(f => f.url().startsWith(gameURL));
    assert(gameFrame, 'Actual game iframe exists');
    const gameImages = await decoded(gameFrame, '.duelist .portrait', 2);
    const hostImages = await decoded(host, '.duelist .portrait', 2);
    assert(gameImages.concat(hostImages).every(i => i.visible));
    check('Duel: delayed JPEG decodes in actual game iframe and real launcher host overlay', { gameImages, hostImages });
    await control.locator('#duration').fill('10');
    await control.locator('#start-round').click();
    await frame.locator('.duel-stage[data-phase="running"]').waitFor();
    const gift = { username: 'fixture_alice', eventId: 'qa-native-duel-gift', giftId: '5655', coins: 7 };
    await qa('emitDuel', 'gift', gift);await qa('emitDuel', 'gift', gift);
    await qa('emitDuel', 'gift', { ...gift, eventId: 'qa-native-foreign-gift' }, 'foreign_fixture');
    snapshot = await waitSnapshot('duelSnapshot', s => s.scores.left === 7, 'Duel score');
    assert.deepEqual(snapshot.scores, { left: 7, right: 0 });
    await host.waitForFunction(() => document.querySelector('#left-score')?.textContent === '7');
    await shot(control, 'duel-control-running');await shot(host, 'duel-host-running');
    await waitSnapshot('duelSnapshot', s => s.phase === 'finished', 'Duel real 10 second finish');
    await host.waitForFunction(() => document.querySelector('.duel-stage')?.dataset.phase === 'finished');
    await shot(host, 'duel-host-finished');
    await control.locator('#reset-round').click();
    snapshot = await waitSnapshot('duelSnapshot', s => s.phase === 'idle' && s.scores.left === 0, 'Duel reset');
    assert.equal(snapshot.lastResult, null);assert.deepEqual(snapshot.activity, []);
    // Product reset intentionally retains the winner. Explicitly clear selection
    // through the real control API to leave no fixture participants on the stage.
    for (const side of ['left', 'right']) await postDuel(control, 'player', { side, username: null });
    snapshot = await qa('duelSnapshot');
    assert.equal(snapshot.owner, null);assert.equal(snapshot.opponent, null);
    await host.waitForFunction(() => document.querySelector('#left-handle')?.textContent === 'Bir oyuncu seç' && document.querySelector('#right-handle')?.textContent === 'Bir oyuncu seç');
    await shot(host, 'duel-host-clean-reset');
    check('Duel: UI manual start, replay/channel filtering, timed finish, reset and explicit empty selection');
}
async function contest() {
    const candidate = path.join(path.dirname(root), 'profile-contest-0.4.1');
    const manifest = JSON.parse(fs.readFileSync(path.join(candidate, 'package-contents.json'), 'utf8'));
    const archive = path.join(candidate, manifest.archive);
    for (const file of ['host.cjs', 'dist/widget-bundle.js', 'dist/widget.html', 'dist/widget.css', 'dist/view.mjs', 'dist/core.mjs']) {
        const entry = manifest.files.find(entry => entry.path === file);
        assert(entry && entry.sha256 === hash(path.join(candidate, 'source', file)), 'Final Contest package manifest must match source: ' + file);
    }
    assert.equal(hash(archive), manifest.sha256, 'Final Contest archive hash');
    report.contestPackage = { archive, sha256: manifest.sha256, bytes: manifest.bytes, manifestSha256: hash(path.join(candidate, 'package-contents.json')), gate: JSON.parse(fs.readFileSync(path.join(candidate, 'artifacts/gate-result.json'), 'utf8')) };
    assert.equal(report.contestPackage.gate.result, 'passed');assert.equal(report.contestPackage.gate.exitCode, 0);
    let launch = await qa('openContest');
    assert(launch.ready);
    let control = await windowFor(launch.url);
    const widget = await windowFor(launch.base + '/widget-overlay.html?room=' + launch.room);
    let top = await windowFor(launch.base + '/widget-overlay.html?room=' + launch.room + '&view=top');
    await control.locator('#top-list').waitFor();
    await checkWindow('Contest');
    let snapshot = await qa('contestSnapshot');
    assert.equal(snapshot.state.phase, 'idle');assert(snapshot.state.slots.every(slot => slot === null));
    await shot(control, 'contest-open-empty');
    for (const mode of [2, 3, 4, 2]) {
        await control.locator('.frame-capacity [data-mode="' + mode + '"]').click();
        await widget.waitForFunction(mode => document.querySelectorAll('[data-contestant]').length === mode, mode, { timeout: 8000 });
        assert.equal(await widget.locator('[data-contestant]').count(), mode);
    }
    check('Contest: native widget follows user-selected 2/3/4 participant capacity');
    for (const name of ['contest_alice', 'contest_bob']) await qa('contestReceive', 'chat', { user: { uniqueId: name, nickname: 'Local Fixture ' + name }, comment: 'fixture participant', common: { msgId: 'qa-participant-' + name } });
    for (const [slot, name] of [[0, 'contest_alice'], [1, 'contest_bob']]) {
        await control.locator('[data-slot="' + slot + '"]').click();
        await control.locator('#profile-picker-list [data-person="' + name + '"]').click();
        await control.locator('#profile-dialog').waitFor({ state: 'hidden' });
    }
    snapshot = await waitSnapshot('contestSnapshot', s => s.profiles.filter(p => p.id.startsWith('contest_')).every(p => p.imageSource === 'launcher-cache'), 'Contest imports delayed shared cache');
    assert.equal(snapshot.state.phase, 'idle');
    const gameImages = await decoded(widget, '.portrait-aperture>img', 2);
    const controlImages = await decoded(control, '.portrait-aperture>img', 2);
    const diagnostics = await qa('diagnostics');
    assert(diagnostics.reads.some(r => r.name.startsWith('contest_') && !r.readyBefore && r.readyAfter && r.elapsedMs >= 400));
    check('Contest: empty native open, idle selection, delayed ready-bytes hook and shared-cache JPEG decode', { gameImages, controlImages });
    await control.locator('#quick-minutes').fill('0');await control.locator('#quick-seconds').fill('10');await control.locator('#quick-duration-form button').click();
    await control.locator('#start-button').click();
    await waitSnapshot('contestSnapshot', s => s.state.phase === 'running', 'Contest manual UI start');
    const user = { uniqueId: 'contest_supporter', nickname: 'Local Fixture Supporter' };
    await qa('contestReceive', 'chat', { user, comment: '1', common: { msgId: 'qa-native-contest-vote' } });
    const like = { user, likeCount: 100, common: { msgId: 'qa-native-contest-like' } };
    await qa('contestReceive', 'like', like);await qa('contestReceive', 'like', like);
    await widget.waitForFunction(() => document.querySelector('[data-score="0"]')?.textContent === '1');
    await shot(control, 'contest-control-running');await shot(widget, 'contest-game-running');
    await waitSnapshot('contestSnapshot', s => s.state.phase === 'finished', 'Contest real 10 second finish');
    await top.waitForFunction(() => document.querySelector('.top-wins')?.textContent === '1x');
    const topImages = await decoded(top, '.top-row img', 1);
    assert(topImages.every(i => i.visible));
    snapshot = await qa('contestSnapshot');
    assert.equal(snapshot.top.rows[0].id, 'contest_alice');assert.equal(snapshot.top.rows[0].wins, 1);
    await shot(top, 'contest-top-winner');await shot(control, 'contest-control-finished');
    check('Contest: UI manual start, duplicate like idempotency, timed finish and decoded winner in Top', { topImages });
    await control.locator('#start-button').click();
    await waitSnapshot('contestSnapshot', s => s.state.phase === 'idle', 'Contest next round waits idle');
    assert((await qa('contestCommand', 'reset', {})).ok);
    const selectedMode=(await qa('contestSnapshot')).state.mode;
    for (let slot = 0; slot < selectedMode; slot++) assert((await qa('contestCommand', 'unassign', { slot })).ok);
    snapshot = await qa('contestSnapshot');
    assert.equal(snapshot.state.phase, 'idle');assert(snapshot.state.slots.every(slot => slot === null));
    assert(snapshot.state.giftPoints.every(p => p === 0));assert(snapshot.state.likePoints.every(p => p === 0));
    await widget.waitForFunction(() => document.querySelectorAll('.portrait-aperture>img').length === 0);
    await shot(widget, 'contest-clean-reset');
    check('Contest: next round waits, reset clears scores, explicit unassign leaves empty slots');
    assert.deepEqual(await qa('closeGame'), { windows: 0, listeners: 0, cleanupError: null });
    await qa('restartPortraits');
    launch = await qa('openContest');control = await windowFor(launch.url);
    top = await windowFor(launch.base + '/widget-overlay.html?room=' + launch.room + '&view=top');
    await top.waitForFunction(() => document.querySelector('.top-wins')?.textContent === '1x');
    await decoded(top, '.top-row img', 1);
    snapshot = await qa('contestSnapshot');assert(snapshot.state.slots.every(slot => slot === null));assert.equal(snapshot.state.phase, 'idle');
    await shot(top, 'contest-top-reopened');
    const reopened = await qa('diagnostics');
    assert(!reopened.sources.some(name => name.startsWith('UNEXPECTED-REOPEN:')));
    await waitSnapshot('diagnostics', s => s.reads.some(r => r.name === 'contest_alice' && r.readyBefore && r.readyAfter), 'Persisted shared people/cache mapping read');
    check('Contest: native reopen preserves Top JPEG and win, empty idle stage, persisted shared owner cache');
}
async function portClosed(port) {
    return new Promise(resolve => { const socket = net.connect({ host: '127.0.0.1', port });socket.setTimeout(1000);socket.once('connect', () => { socket.destroy();resolve(false); });socket.once('error', () => resolve(true));socket.once('timeout', () => { socket.destroy();resolve(false); }); });
}
async function main() {
    const env = { ...process.env, MNG_TEST_PROFILE: path.join(run, 'profile') };
    delete env.ELECTRON_RUN_AS_NODE;
    desktop = await _electron.launch({ executablePath, args: [path.join(evidence, 'native-driver.cjs')], cwd: root, env, timeout: 30000 });
    desktop.on('window', page => page.on('pageerror', error => report.errors.push(error.message)));
    await desktop.evaluate(async () => { for (let n = 0; n < 100 && !globalThis.qaProfileGames; n++) await new Promise(resolve => setTimeout(resolve, 100));if (!globalThis.qaProfileGames) throw Error('Native QA driver did not become ready'); });
    report.runtime = (await qa('diagnostics')).versions;
    assert.equal(report.runtime.electron, '31.7.7');
    for (const [name, test] of [['Duel', duel], ['Contest', contest]].filter(([name]) => selectedGame === 'both' || selectedGame === name.toLowerCase())) {
        try { await test();report.games[name.toLowerCase()] = 'passed'; }
        catch (error) { report.games[name.toLowerCase()] = 'failed';report.errors.push(name + ': ' + error.stack);console.error(name + ': ' + error.message);for (const [index, page] of desktop.windows().entries()) { try { await shot(page, name.toLowerCase() + '-failure-' + index); } catch {} } }
        finally { const cleaned = await qa('closeGame');assert.deepEqual(cleaned, { windows: 0, listeners: 0, cleanupError: null }); }
        writeReport();
    }
    report.native = await qa('diagnostics');
    assert.equal(report.native.connections, 0);assert.deepEqual(report.native.errors, []);assert.deepEqual(report.native.blocked, []);
    assert(report.native.reads.filter(r => r.readyAfter).every(r => r.sha256 === report.native.fixture.sha256));
    check('Isolation: zero LIVE connections/non-loopback requests; ready hook bytes match validated fixture JPEG');
    report.cleanup = await qa('cleanup');
    await desktop.close();desktop = null;
    report.cleanup.ports = await Promise.all(report.native.ports.map(async p => ({ ...p, closed: await portClosed(p.actual) })));
    assert(report.cleanup.ports.every(p => p.closed));
    check('Cleanup: owned native windows, sessions, event listeners and ephemeral game ports closed');
    report.inputs.forEach(input => { input.sha256After = hash(input.file);input.changedDuringRun = input.sha256After !== input.sha256; });
    if (report.inputs.some(input => input.changedDuringRun)) report.errors.push('Production inputs changed concurrently during run; inspect hashes before relying on evidence.');
    report.result = report.errors.length ? 'failed' : 'passed';
    if (report.errors.length) process.exitCode = 1;
}
main().catch(error => { report.result = 'failed';report.errors.push(error.stack);console.error(error);process.exitCode = 1; }).finally(async () => {
    if (desktop) { try { await qa('cleanup'); } catch {} try { await desktop.close(); } catch {} }
    report.isolatedProfile = { path: path.join(run, 'profile'), retained: true, reason: 'Isolated QA records only. Automatic approval review rejected recursive cleanup with blocked by policy.' };
    report.finishedAt = new Date().toISOString();writeReport();
    for (const [game, result] of Object.entries(report.games)) fs.writeFileSync(path.join(evidence, game + '-report.json'), JSON.stringify({ ...report, result, checks: report.checks.filter(check => check.name.startsWith(game === 'duel' ? 'Duel:' : 'Contest:') || /Isolation:|Cleanup:/.test(check.name)), screenshots: report.screenshots.filter(file => path.basename(file).startsWith(game + '-')) }, null, 2));
    console.log(report.result.toUpperCase() + ': ' + report.checks.length + ' integration checks; report ' + path.join(evidence, 'report.json'));
});
