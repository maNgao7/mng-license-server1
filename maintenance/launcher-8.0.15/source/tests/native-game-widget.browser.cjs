'use strict';

// Run separately from *.test.cjs: this is a real browser/HTTP/WS regression,
// not an installed Electron app or a live TikTok session. No downloads needed:
// PLAYWRIGHT_MODULE=<existing playwright> BROWSER_EXECUTABLE=<existing Chrome>
// node --test --test-concurrency=1 tests/native-game-widget.browser.cjs
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { once } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { before, after, test } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const { WebSocketServer, WebSocket } = require('ws');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const { createGameWidgetHost } = require('../lib/game-widget-host.cjs');
const { createWidgetChanges } = require('../lib/widget-changes.cjs');
const specs = require('../lib/game-widget-specs.cjs');

const CHANNEL = 'native_browser_fixture';
const KEY = 'native-browser-local-key';
const PREFIX = '/overlays/' + 'n'.repeat(43);
const FIXTURES = path.join(__dirname, 'fixtures/native-game-widget');
const ARTIFACTS = process.env.MNG_NATIVE_WIDGET_ARTIFACTS || path.join(__dirname, 'artifacts/native-game-widget');
const PNG_LOW = fs.readFileSync(path.join(FIXTURES, 'portrait-low.png'));
const PNG_HIGH = fs.readFileSync(path.join(FIXTURES, 'portrait-high.png'));
const GIFT = fs.readFileSync(path.join(FIXTURES, 'gift.png'));
const VIDEO = fs.readFileSync(path.join(FIXTURES, 'background.mp4'));
const productionFiles = ['lib/game-widget-host.cjs', 'lib/game-widget-specs.cjs', 'lib/native-game-widget.cjs',
    'lib/widget-changes.cjs', 'lib/widget-delta.cjs', 'renderer/widgets/native-game-transport.js',
    'renderer/widgets/change-transport.js', 'renderer/widgets/state-patch.js',
    ...['vs', 'vs-winners', 'puanlama', 'puanlama-leaderboard'].map(name => 'renderer/widgets/native/' + name + '.html')];
function hashes() {
    return Object.fromEntries(productionFiles.map(file => [file,
        crypto.createHash('sha256').update(fs.readFileSync(path.join(__dirname, '..', file))).digest('hex')]));
}
const evidence = { startedAt: new Date().toISOString(), sourceHashes: hashes(), cases: [],
    scope: 'Local synthetic HTTP/WS upstream + actual createGameWidgetHost + actual change/patch transport + Chrome; no live account or installed app.' };
let browser;
before(async () => {
    fs.mkdirSync(ARTIFACTS, { recursive: true });
    const executablePath = process.env.BROWSER_EXECUTABLE || process.env.MNG_QA_CHROME;
    browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : { channel: 'chrome' }),
        args: ['--disable-background-networking', '--disable-component-update'] });
    evidence.browser = browser.version();
});
after(async () => {
    await browser?.close();
    evidence.finishedAt = new Date().toISOString();
    evidence.sourceHashesAfter = hashes();
    evidence.sourcesStable = JSON.stringify(evidence.sourceHashes) === JSON.stringify(evidence.sourceHashesAfter);
    fs.writeFileSync(path.join(ARTIFACTS, 'results.json'), JSON.stringify(evidence, null, 2) + '\n');
    assert.equal(evidence.sourcesStable, true, 'production changed during the run; rerun affected checks against the final files');
});

function portrait(user, quality = 'low', extra = '') {
    return '/api/image?user=' + user + '&quality=' + quality + extra;
}
function battle(patch = {}) {
    return { leftUsername: 'alice', rightUsername: 'bob', leftPhotoUrl: portrait('alice'), rightPhotoUrl: portrait('bob'),
        leftScore: 17, rightScore: 9, leftTally: [{ id: 'round-1', name: 'alice' }], rightTally: [],
        sonuc: null, giftAnimasyonTuru: 'nabiz', giftAnimasyonHizi: 3, ...patch };
}
function profile(patch = {}) {
    return { gosterilenKullanici: { uniqueId: 'alice', nickname: 'Alice', profilePictureUrl: portrait('alice') },
        sure: 30, kalanSaniye: 12, calisiyorMu: true,
        oylar: [{ uniqueId: 'bob', puan: 8 }, { uniqueId: 'carol', puan: 10 }], liste: [], ...patch };
}
function gifts(quality = 'low') {
    return [{ username: 'bob', nickname: 'Bob', avatar: portrait('bob', quality), coins: 25 },
        { username: 'carol', nickname: 'Carol', avatar: portrait('carol', quality), coins: 80 }];
}
async function until(predicate, message, timeout = 5000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) { if (await predicate()) return; await delay(25); }
    assert.fail(message);
}
async function listen(server) {
    server.listen(0, '127.0.0.1'); await once(server, 'listening'); return server.address().port;
}
async function closeServer(server) {
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
}
async function fixture(t, name) {
    const result = { name, checks: [], upstreamRequests: [], requests: [], pageErrors: [], externalRequests: [] };
    evidence.cases.push(result);
    const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' });
    let origin, owner = CHANNEL, stateFailure = 0, closed = false;
    const upstream = {}, targets = {}, sockets = { vs: new Set(), puanlama: new Set() }, connections = { vs: 0, puanlama: 0 };
    const values = { vs: new Map([['battleState', { type: 'battleState', state: battle() }],
        ['timerState', { type: 'timerState', state: { duration: 60, kalanSaniye: 12, calisiyorMu: true } }],
        ['giftSlots', { type: 'giftSlots', slots: { left: [null], right: [null] } }]]),
    puanlama: new Map([['puanlamaState', { type: 'puanlamaState', state: profile() }], ['giftState', { type: 'giftState', entries: gifts() }]]) };
    const imageFailures = new Set(), blockedConnections = new Set();
    const changes = createWidgetChanges({ interval: 25, waitMs: 180 });
    let host, server;
    t.after(async () => {
        let cleanupError;
        try {
            result.finalPages = [];
            for (const [index, page] of context.pages().entries()) {
                if (page.isClosed()) continue;
                result.finalPages.push(await page.evaluate(() => ({ url: location.href,
                    visibility: getComputedStyle(document.body).visibility,
                    text: document.body.innerText.slice(0, 1500), diagnostics: window.__nativeQA,
                    images: [...document.images].map(img => ({ id: img.id, src: img.currentSrc,
                        width: img.naturalWidth, height: img.naturalHeight, complete: img.complete })) })));
                await page.screenshot({ path: path.join(ARTIFACTS, name + '-final-' + index + '.png') });
            }
        } catch (error) { result.diagnosticError = error.message; }
        try {
            await context.close();
            if (host) {
                await until(() => changes.pending() === 0, 'page closure must cancel all pending long polls');
                const count = result.requests.length;
                await delay(250);
                assert.equal(result.requests.length, count, 'no polling after context/page close');
            }
        } catch (error) { cleanupError = error; }
        finally {
            changes.close(); host?.close();
            for (const game of Object.keys(upstream)) {
                for (const socket of upstream[game].ws.clients) socket.terminate();
                await new Promise(resolve => upstream[game].ws.close(resolve));
                await closeServer(upstream[game].server);
            }
            if (server) await closeServer(server);
        }
        closed = true;
        result.cleanup = { closed, pending: changes.pending(), pages: context.pages().length,
            upstreamClients: Object.values(upstream).reduce((sum, value) => sum + value.ws.clients.size, 0) };
        assert.deepEqual(result.cleanup, { closed: true, pending: 0, pages: 0, upstreamClients: 0 });
        if (cleanupError) throw cleanupError;
        assert.deepEqual(result.pageErrors, [], 'native pages must execute without uncaught JavaScript errors');
        assert.deepEqual(result.externalRequests, [], 'no external network requests are permitted');
    });
    await context.route('**/*', route => {
        const url = new URL(route.request().url());
        if (url.origin === origin || ['data:', 'blob:'].includes(url.protocol)) return route.continue();
        result.externalRequests.push(url.href); return route.abort('blockedbyclient');
    });
    // Instrument callbacks only; all rendered messages still originate in the actual host.
    await context.addInitScript(() => {
        window.__nativeQA = { messages: {}, snapshots: 0, websockets: 0 };
        const WS = window.WebSocket;
        window.WebSocket = class extends WS { constructor(...args) { super(...args); window.__nativeQA.websockets++; } };
        let native;
        Object.defineProperty(window, 'TikMnGNative', { configurable: true, get: () => native, set(api) {
            native = api;
            const subscribe = api.subscribe, subscribeState = api.subscribeState;
            api.subscribe = fn => subscribe(message => {
                const stats = window.__nativeQA.messages;
                stats[message.type] = (stats[message.type] || 0) + 1;
                fn(message);
            });
            api.subscribeState = fn => subscribeState(state => { window.__nativeQA.snapshots++; fn(state); });
        } });
    });
    for (const game of ['vs', 'puanlama']) {
        const fixtureServer = http.createServer((req, res) => {
            const url = new URL(req.url, 'http://fixture');
            result.upstreamRequests.push({ game, path: url.pathname + url.search, method: req.method, range: req.headers.range });
            if (url.pathname === '/api/image') {
                if (imageFailures.has(game + url.search)) { res.writeHead(503); res.end(); return; }
                const png = url.searchParams.get('quality') === 'high' ? PNG_HIGH : PNG_LOW;
                res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': png.length }); res.end(png); return;
            }
            if (/^\/assets\/gifts\/[a-z0-9-]+\.png$/.test(url.pathname)) {
                res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': GIFT.length }); res.end(GIFT); return;
            }
            if (url.pathname === '/assets/backgrounds/fixture.mp4') {
                const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
                const start = range ? (range[1] ? Number(range[1]) : Math.max(0, VIDEO.length - Number(range[2]))) : 0;
                const end = range ? (range[1] && range[2] ? Math.min(Number(range[2]), VIDEO.length - 1) : VIDEO.length - 1) : VIDEO.length - 1;
                if (start >= VIDEO.length || end < start) {
                    res.writeHead(416, { 'Content-Range': 'bytes */' + VIDEO.length }); res.end(); return;
                }
                const headers = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 };
                if (range) headers['Content-Range'] = `bytes ${start}-${end}/${VIDEO.length}`;
                res.writeHead(range ? 206 : 200, headers); res.end(req.method === 'HEAD' ? undefined : VIDEO.subarray(start, end + 1)); return;
            }
            res.writeHead(404); res.end();
        });
        const ws = new WebSocketServer({ server: fixtureServer });
        ws.on('connection', socket => {
            connections[game]++; sockets[game].add(socket);
            socket.on('close', () => sockets[game].delete(socket));
            if (blockedConnections.has(game)) { socket.terminate(); return; }
            for (const message of values[game].values()) socket.send(JSON.stringify(message));
        });
        targets[game] = { port: await listen(fixtureServer), channel: CHANNEL, identity: {} };
        upstream[game] = { server: fixtureServer, ws };
    }
    server = http.createServer((req, res) => {
        const original = new URL(req.url, origin), url = new URL(original), prefixed = url.pathname.startsWith(PREFIX + '/');
        if (prefixed) url.pathname = url.pathname.slice(PREFIX.length);
        const record = { path: original.pathname, query: Object.fromEntries(original.searchParams), method: req.method };
        result.requests.push(record);
        const end = res.end;
        res.end = function (body, ...args) {
            record.status = res.statusCode;
            if (url.pathname.endsWith('/widget/state') && typeof body === 'string') {
                try { const data = JSON.parse(body); record.patch = Boolean(data.__statePatch); } catch {}
            }
            return end.call(this, body, ...args);
        };
        if (!prefixed && url.searchParams.get('key') !== KEY) { res.writeHead(403); res.end(); return; }
        const channel = url.searchParams.get('channel') || CHANNEL;
        // Minimal local mount adapter, matching main.js's changes-before-host order.
        // This does not claim to exercise the production relay/auth implementation.
        if (['/api/widget/state', '/widget/state'].includes(url.pathname) && url.searchParams.get('type') === 'game') {
            if (stateFailure) { res.writeHead(stateFailure); res.end('{}'); return; }
            const read = () => host.snapshot(url.searchParams.get('game'), url.searchParams.get('mode'), channel);
            if (changes.handle(req, res, url, read)) return;
        }
        if (host.handleRequest(req, res, url, channel)) return;
        res.writeHead(404); res.end();
    });
    const port = await listen(server); origin = 'http://127.0.0.1:' + port;
    host = createGameWidgetHost({ specs, port, accessKey: KEY, getChannel: () => owner,
        getTarget: game => targets[game], retryMs: 100,
        publicURL: local => { const u = new URL(local); u.searchParams.delete('key'); return origin + PREFIX + u.pathname + u.search; },
        fetchImpl: (url, options) => {
            assert.ok(Object.values(targets).some(target => target && new URL(url).origin === 'http://127.0.0.1:' + target.port),
                'upstream downloads stay on fixture loopback ports');
            return fetch(url, options);
        } });
    function emit(game, message) {
        values[game].set(message.type, message);
        for (const socket of sockets[game]) if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
    }
    function url(game, mode, prefix = true, route = '/widget-overlay.html', channel = CHANNEL) {
        const u = new URL((prefix ? PREFIX : '') + route, origin);
        u.search = new URLSearchParams({ type: 'game', game, mode, channel, ...(prefix ? {} : { key: KEY }) }).toString(); return u.href;
    }
    return { result, context, host, targets, connections, values, changes, origin, emit, url,
        check(value) { result.checks.push(value); },
        setFailure(status) { stateFailure = status; },
        setOwner(value) { owner = value; },
        disconnect(game) {
            blockedConnections.add(game);
            for (const socket of sockets[game]) socket.terminate();
        },
        reconnect(game) { blockedConnections.delete(game); },
        imageFailure(game, source, fail) { const key = game + new URL(source, origin).search; fail ? imageFailures.add(key) : imageFailures.delete(key); },
        async page(game, mode, prefix = true, route) {
            const page = await context.newPage();
            page.on('pageerror', error => result.pageErrors.push(error.message));
            const response = await page.goto(url(game, mode, prefix, route)); assert.equal(response.status(), 200);
            return page;
        },
        async screenshot(page, suffix) { await page.screenshot({ path: path.join(ARTIFACTS, name + '-' + suffix + '.png') }); },
        async media(source, options = {}, channel = CHANNEL) {
            const u = new URL(PREFIX + source, origin); u.searchParams.set('channel', channel);
            return context.request.fetch(u.href, options);
        },
        async restart(game) {
            targets[game] = { ...targets[game], identity: {} };
            host.snapshot(game, Object.keys(specs[game].modes)[0], CHANNEL);
            await until(() => sockets[game].size === 1, 'one fresh upstream socket after restart');
        }
    };
}
async function visible(page) { await page.waitForFunction(() => getComputedStyle(document.body).visibility === 'visible'); }
async function image(page, selector, width, source) {
    await page.waitForFunction(({ selector, width, source }) => {
        const img = document.querySelector(selector);
        return img?.complete && img.naturalWidth === width && (!source || img.currentSrc.includes(source));
    }, { selector, width, source }, { timeout: 4500 });
    return page.locator(selector).evaluate(async img => { await img.decode(); return img.currentSrc; });
}
async function text(page, selector, expected) {
    await page.waitForFunction(({ selector, expected }) => document.querySelector(selector)?.textContent === expected, { selector, expected }, { timeout: 4500 });
}

test('all four original documents execute at canonical/legacy routes, locally and below a relay prefix', { timeout: 45000 }, async t => {
    const f = await fixture(t, 'aliases');
    for (const prefix of [false, true]) for (const route of ['/widget-overlay.html', '/widget/overlay', '/widget/overlay.html']) {
        for (const [game, mode, title, selector] of [
            ['vs', 'vs', 'OBS TikTok VS Widget', '#leftName'], ['vs', 'winners', 'OBS VS Kazananlar', '#list .name'],
            ['puanlama', 'profile', null, '#profileName'], ['puanlama', 'leaderboard', null, '#rankingList .user-name']]) {
            const page = await f.page(game, mode, prefix, route);
            await visible(page);
            assert.equal(await page.locator('body').getAttribute('data-game-view'), game);
            if (title) assert.equal(await page.title(), title);
            if (mode === 'leaderboard') await text(page, '.rank-1 .coins-val', '80');
            else await text(page, selector, mode === 'winners' ? 'alice' : '@alice');
            assert.equal(await page.evaluate(() => window.__nativeQA.websockets), 0, 'native documents must use HTTP changes instead of browser WebSockets');
            if (route === '/widget-overlay.html') await f.screenshot(page, `${prefix ? 'relay' : 'local'}-${game}-${mode}`);
            await page.close();
        }
    }
    assert.deepEqual(f.connections, { vs: 1, puanlama: 1 }, 'all views share exactly one host connection per game');
    const polls = f.result.requests.filter(r => r.path.endsWith('/api/widget/state'));
    assert.ok(polls.some(r => r.query.transport === 'changes' && r.query.patch === '1' && r.query.base && r.query.after));
    assert.ok(polls.every(r => r.query.channel === CHANNEL && r.query.type === 'game'));
    assert.ok(polls.filter(r => !r.path.startsWith(PREFIX)).every(r => r.query.key === KEY));
    f.check('24 document/alias/prefix combinations; shared host connection; channel/key and patch negotiation');
});

test('VS preserves FPS, independent timer, default/custom gift icons, background, winner dedup and clean reset', { timeout: 25000 }, async t => {
    const f = await fixture(t, 'vs-lifecycle');
    f.emit('vs', { type: 'battleState', state: battle({ backgroundVideo: 'assets/backgrounds/fixture.mp4' }) });
    const page = await f.page('vs', 'vs'); await visible(page);
    await text(page, '#leftScore', '17 FPS'); await text(page, '#rightScore', '9 FPS'); await text(page, '#timer', '0:12');
    const low = await image(page, '#leftAvatar', 32, PREFIX + '/widget/gift-assets/');
    assert.ok(!low.includes('/api/image'), 'the real game image endpoint must be proxied');
    for (const side of ['left', 'right']) {
        assert.deepEqual(await page.locator('#' + side + 'Slots span').allTextContents(), ['1 FPS', '5 FPS', '20 FPS', '100 FPS', '500 FPS', '1.000 FPS']);
        for (let i = 0; i < 6; i++) await image(page, `#${side}Slots .slot:nth-child(${i + 1}) img`, 24, PREFIX + '/widget/gift-assets/');
    }
    await page.waitForFunction(() => { const v = document.querySelector('#bg'); return v.classList.contains('active') && v.readyState >= 2 && v.videoWidth === 64; });
    const videoURL = await page.locator('#bg').getAttribute('src');
    assert.match(videoURL, new RegExp('^' + PREFIX + '/widget/game-assets/[a-f0-9]{64}\\.mp4$'));
    f.emit('vs', { type: 'giftSlots', slots: { left: [{ id: 'rose', coins: 42, name: 'Gül', image: '/assets/gifts/custom.png' }], right: [null] } });
    await text(page, '#leftSlots .slot span', '42 FPS'); await image(page, '#leftSlots .slot:first-child img', 24, PREFIX);
    f.emit('vs', { type: 'timerState', state: { duration: 60, kalanSaniye: 5, calisiyorMu: true } });
    await text(page, '#timer', '0:05'); assert.ok(await page.locator('#timer').evaluate(el => el.classList.contains('warning')));
    const finished = battle({ leftScore: 1234, sonuc: 'left', backgroundVideo: 'assets/backgrounds/fixture.mp4' });
    f.emit('vs', { type: 'battleState', state: finished });
    await text(page, '#leftScore', '1.234 FPS'); await text(page, '#timer', '0:05');
    await page.waitForFunction(() => document.querySelector('#winner').classList.contains('show'));
    await image(page, '#winnerAvatar', 32, PREFIX); await text(page, '#winnerName', '🏆 alice');
    const before = await page.evaluate(() => ({ ...window.__nativeQA.messages }));
    for (let i = 0; i < 3; i++) f.emit('vs', { type: 'battleState', state: finished });
    await until(() => f.result.requests.some(r => r.status === 204), 'real unchanged long-poll heartbeat');
    await page.waitForFunction(() => !document.querySelector('#winner').classList.contains('show'), null, { timeout: 4200 });
    assert.deepEqual(await page.evaluate(() => window.__nativeQA.messages), before, 'identical snapshots/heartbeats must not replay native messages');
    await f.screenshot(page, 'running');
    f.emit('vs', { type: 'battleState', state: battle({ leftScore: 0, rightScore: 0, leftTally: [], rightTally: [] }) });
    f.emit('vs', { type: 'timerState', state: { duration: 60, kalanSaniye: 60, calisiyorMu: false } });
    await text(page, '#leftScore', '0 FPS'); await text(page, '#timer', '1:00');
    assert.equal(await page.locator('#bg').getAttribute('src'), null);
    const winners = await f.page('vs', 'winners'); await visible(winners); assert.equal(await winners.locator('#list .row').count(), 0);
    assert.ok(f.result.requests.some(r => r.patch), 'exercise actual state delta application');
    f.check('decoded portraits/12 default icons/custom icon/video; FPS/timer; 204 dedup; winner expiry; reset');
});

test('same identity accepts a higher quality portrait without resetting scores, votes or countdown', { timeout: 16000 }, async t => {
    const f = await fixture(t, 'portrait-upgrade');
    const vs = await f.page('vs', 'vs'), pp = await f.page('puanlama', 'profile');
    const oldVS = await image(vs, '#leftAvatar', 32), oldPP = await image(pp, '#profileAvatar', 32);
    f.emit('vs', { type: 'battleState', state: battle({ leftPhotoUrl: portrait('alice', 'high') }) });
    f.emit('puanlama', { type: 'puanlamaState', state: profile({
        gosterilenKullanici: { uniqueId: 'alice', nickname: 'Alice', profilePictureUrl: portrait('alice', 'high') } }) });
    const nextVS = await image(vs, '#leftAvatar', 128), nextPP = await image(pp, '#profileAvatar', 128);
    assert.notEqual(nextVS, oldVS); assert.notEqual(nextPP, oldPP);
    await text(vs, '#leftScore', '17 FPS'); await text(pp, '#scoreAvg', '9.0'); await text(pp, '#timerValue', '12s');
    await text(pp, '#voteCountBadge', '👥 2 Oy');
    await f.screenshot(pp, 'high-resolution');
    f.check('same uniqueId, changed portrait URL, successful 128px decode with state intact in both games');
});

test('a failed first portrait download retries for the same identity on a fresh native state', { timeout: 18000 }, async t => {
    const f = await fixture(t, 'portrait-transient');
    const source = portrait('alice', 'high', '&revision=transient');
    f.imageFailure('puanlama', source, true);
    const state = profile({ gosterilenKullanici: { uniqueId: 'alice', nickname: 'Alice', profilePictureUrl: source } });
    f.emit('puanlama', { type: 'puanlamaState', state });
    const page = await f.page('puanlama', 'profile');
    await image(page, '#profileAvatar', 128, 'data:image/svg+xml');
    assert.ok(f.result.requests.some(r => r.path.includes('/gift-assets/') && r.status === 502));
    f.imageFailure('puanlama', source, false);
    f.emit('puanlama', { type: 'puanlamaState', state: { ...state, kalanSaniye: 11 } });
    await text(page, '#timerValue', '11s'); await image(page, '#profileAvatar', 128, PREFIX + '/widget/gift-assets/');
    await text(page, '#profileName', '@alice');
    f.check('visible fallback on upstream 503; successful same-identity portrait retry on the next state');
});

test('Puanlama gift leaderboard retains native rows, order, totals, images and clears on an empty feed', { timeout: 15000 }, async t => {
    const f = await fixture(t, 'gift-leaderboard');
    const page = await f.page('puanlama', 'leaderboard'); await visible(page);
    await text(page, '.rank-1 .user-name', '@carol'); await text(page, '.rank-1 .user-sub', 'Carol');
    await text(page, '.rank-1 .coins-val', '80');
    await text(page, '.rank-2 .coins-val', '25'); await image(page, '.rank-1 img', 32, PREFIX);
    const entries = gifts('high');
    f.emit('puanlama', { type: 'giftState', entries });
    await image(page, '.rank-1 img', 128, PREFIX);
    for (let i = 0; i < 3; i++) f.emit('puanlama', { type: 'giftState', entries });
    await until(() => f.result.requests.filter(r => r.status === 204).length >= 2, 'unchanged gift snapshots');
    assert.equal(await page.locator('.rank-card').count(), 2); await text(page, '.rank-1 .coins-val', '80');
    const native = f.host.snapshot('puanlama', 'leaderboard', CHANNEL).native.messages.find(m => m.type === 'giftState');
    assert.equal(native.entries[0].coins, 25); assert.match(native.entries[0].avatar, /^\/widget\/gift-assets\//);
    await f.screenshot(page, 'ranking');
    f.emit('puanlama', { type: 'giftState', entries: [] });
    await page.locator('.empty-state').waitFor(); assert.equal(await page.locator('.rank-card').count(), 0);
    f.check('native ranking DOM, sorted coin totals, decoded upgraded images, no duplicate rows, empty reset');
});

test('transient transport failures, offline/reconnect and wrong channel hide stale widgets; closure stops polling', { timeout: 22000 }, async t => {
    const f = await fixture(t, 'offline-cleanup');
    const page = await f.page('vs', 'vs'); await text(page, '#leftScore', '17 FPS'); await visible(page);
    f.setFailure(503);
    await page.waitForResponse(r => r.status() === 503 && r.url().includes('/api/widget/state'));
    assert.equal(await page.evaluate(() => getComputedStyle(document.body).visibility), 'visible', 'one transient HTTP failure retains the rendered state');
    await page.waitForFunction(() => getComputedStyle(document.body).visibility === 'hidden', null, { timeout: 4500 });
    f.setFailure(0); await visible(page); await text(page, '#leftScore', '17 FPS');
    f.disconnect('vs');
    await page.waitForFunction(() => getComputedStyle(document.body).visibility === 'hidden');
    f.values.vs.set('battleState', { type: 'battleState', state: battle({ leftScore: 22 }) });
    f.reconnect('vs'); await visible(page); await text(page, '#leftScore', '22 FPS');
    assert.ok(f.connections.vs >= 2, 'host reconnects its local upstream WebSocket');
    const old = f.host.snapshot('vs', 'vs', CHANNEL).native.messages.find(m => m.type === 'battleState').state.leftPhotoUrl;
    f.targets.vs = null;
    await page.waitForFunction(() => getComputedStyle(document.body).visibility === 'hidden');
    assert.equal((await f.media(old)).status(), 404);
    const other = await f.context.newPage(); await other.goto(f.url('vs', 'vs', true, '/widget/overlay', 'other_channel'));
    await until(() => f.result.requests.some(r => r.query.channel === 'other_channel' && r.status === 200), 'wrong-channel snapshot completed');
    assert.equal(await other.evaluate(() => getComputedStyle(document.body).visibility), 'hidden');
    await other.close();
    f.check('first HTTP 503 retained, repeated failure hidden, HTTP and upstream WS recovery, offline hidden, old portrait revoked, wrong scope hidden');
});

test('background proxy preserves HEAD/ranges and rejects invalid paths, wrong scope and revoked sessions', { timeout: 18000 }, async t => {
    const f = await fixture(t, 'video-scope');
    f.emit('vs', { type: 'battleState', state: battle({ backgroundVideo: '/assets/backgrounds/fixture.mp4' }) });
    const page = await f.page('vs', 'vs'); await visible(page);
    await page.waitForFunction(() => document.querySelector('#bg').readyState >= 2);
    const nativeVideo = () => f.host.snapshot('vs', 'vs', CHANNEL).native.messages.find(m => m.type === 'battleState').state.backgroundVideo;
    const source = nativeVideo(); assert.match(source, /^\/widget\/game-assets\/[a-f0-9]{64}\.mp4$/);
    const head = await f.media(source, { method: 'HEAD' });
    assert.equal(head.status(), 200); assert.equal(head.headers()['content-length'], String(VIDEO.length)); assert.equal((await head.body()).length, 0);
    const partial = await f.media(source, { headers: { Range: 'bytes=0-31' } });
    assert.equal(partial.status(), 206); assert.equal(partial.headers()['content-range'], 'bytes 0-31/' + VIDEO.length);
    assert.deepEqual(await partial.body(), VIDEO.subarray(0, 32));
    assert.equal((await f.media(source, { headers: { Range: 'bytes=0-1,5-6' } })).status(), 416);
    assert.equal((await f.media(source, { headers: { Range: 'bytes=9999999-' } })).status(), 416);
    assert.equal((await f.media(source, {}, 'wrong_channel')).status(), 404);
    assert.ok(f.result.upstreamRequests.some(r => r.method === 'HEAD' && r.path.endsWith('fixture.mp4')));
    assert.ok(f.result.upstreamRequests.some(r => r.range === 'bytes=0-31'));
    for (const backgroundVideo of ['https://example.invalid/video.mp4', '/assets/backgrounds/../private.mp4',
        '/assets/backgrounds/fixture.mp4?key=bad', '/api/private.mp4']) {
        f.emit('vs', { type: 'battleState', state: battle({ backgroundVideo }) });
        await until(() => nativeVideo() === null, 'invalid background cannot be projected');
    }
    f.setOwner('other_channel'); assert.equal((await f.media(source)).status(), 404);
    f.setOwner(CHANNEL);
    f.values.vs.set('battleState', { type: 'battleState', state: battle() });
    await f.restart('vs');
    assert.equal((await f.media(source)).status(), 404, 'revoked video stays unavailable until fresh game state registers it');
    f.check('64px decoded native background, HEAD, partial bytes, range errors, path whitelist, wrong scope/channel switch/restart revocation');
});
