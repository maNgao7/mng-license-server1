'use strict';
// Actual Launcher host and transports, with a local synthetic game server.
// The prefix/key mount mirrors the relay-shaped path; it is not a real relay.
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { once } = require('node:events');
const { WebSocketServer, WebSocket } = require('ws');
const { createGameWidgetHost } = require('../lib/game-widget-host.cjs');
const { createWidgetChanges } = require('../lib/widget-changes.cjs');
const specs = require('../lib/game-widget-specs.cjs');
const KEY = 'vs-split-local-test-access-key';
const CHANNEL = 'vs_split_fixture';
const PREFIX = '/overlays/' + 's'.repeat(43);
const fixtures = path.join(__dirname, 'fixtures/native-game-widget');
const PNG = fs.readFileSync(path.join(fixtures, 'gift.png'));
const PORTRAIT = fs.readFileSync(path.join(fixtures, 'portrait-high.png'));
const PORTRAIT_HD = fs.readFileSync(path.resolve(__dirname, '../.release-test-context/tiktok-vs-split-preview-7.0.5/tests/fixtures/split-portrait-hd.png'));
const PORTRAIT_LOW = fs.readFileSync(path.join(fixtures, 'portrait-low.png'));
const VIDEO = fs.readFileSync(path.join(fixtures, 'background.mp4'));
const bar = (patch = {}) => ({ scores: { left: 3, right: 1 },
    gifts: { left: { id: '5655', name: 'Gül', image: '/assets/gift-images/5655.png' },
        right: { id: '5269', name: 'TikTok', image: '/assets/gift-images/5269.png' } },
    phase: 'paused', remainingMs: 12000, duration: 60, result: null, ...patch });
async function listen(server) {
    server.listen(0, '127.0.0.1'); await once(server, 'listening'); return server.address().port;
}
async function closeServer(server) {
    server.closeAllConnections(); await new Promise(resolve => server.close(resolve));
}
async function fixture(t, { initialBar = bar(), initialBattle = {} } = {}) {
    let owner = CHANNEL, connections = 0, host, origin;
    const requests = [], downloads = [], received = [], values = new Map();
    values.set('battleState', { type: 'battleState', state: initialBattle });
    values.set('timerState', { type: 'timerState', state: { duration: 60, kalanSaniye: 12, calisiyorMu: false } });
    if (initialBar) values.set('barState', { type: 'barState', state: initialBar });
    const upstream = http.createServer((req, res) => {
        const url = new URL(req.url, 'http://fixture'); downloads.push(url.pathname + url.search);
        if (url.pathname === '/api/image' || /^\/(?:assets\/(?:gift-images\/\d+|gifts\/[a-z0-9-]+)|catalog-assets\/gift-images\/\d+)\.(?:png|webp|jpe?g)$/.test(url.pathname)) {
            const data = url.pathname === '/api/image' ? (url.searchParams.get('quality')==='hd'?PORTRAIT_HD:url.searchParams.get('quality')==='low'?PORTRAIT_LOW:PORTRAIT) : PNG;
            res.writeHead(200, { 'Content-Type': 'image/png', 'Content-Length': data.length }); res.end(data); return;
        }
        if (url.pathname === '/assets/backgrounds/fixture.mp4') {
            const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
            const start = range ? Number(range[1] || 0) : 0;
            const end = range && range[2] ? Math.min(Number(range[2]), VIDEO.length - 1) : VIDEO.length - 1;
            if (start >= VIDEO.length || end < start) { res.writeHead(416); res.end(); return; }
            const headers = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 };
            if (range) headers['Content-Range'] = `bytes ${start}-${end}/${VIDEO.length}`;
            res.writeHead(range ? 206 : 200, headers); res.end(req.method === 'HEAD' ? undefined : VIDEO.subarray(start, end + 1)); return;
        }
        res.writeHead(404); res.end();
    });
    const ws = new WebSocketServer({ server: upstream });
    ws.on('connection', socket => {
        connections++;
        socket.on('message', raw => received.push(raw.toString()));
        for (const message of values.values()) socket.send(JSON.stringify(message));
    });
    const upstreamPort = await listen(upstream);
    const target = { channel: CHANNEL, port: upstreamPort, identity: {} };
    const changes = createWidgetChanges({ interval: 20, waitMs: 160 });
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, origin), relay = url.pathname.startsWith(PREFIX + '/');
        requests.push({ path: url.pathname, query: Object.fromEntries(url.searchParams) });
        if (relay) url.pathname = url.pathname.slice(PREFIX.length);
        if ((!relay && url.searchParams.get('key') !== KEY) || url.pathname.startsWith('/overlays/')) {
            res.writeHead(403); res.end(); return;
        }
        const channel = url.searchParams.get('channel') || CHANNEL;
        if (['/api/widget/state', '/widget/state'].includes(url.pathname) && url.searchParams.get('type') === 'game') {
            const read = () => host.snapshot(url.searchParams.get('game'), url.searchParams.get('mode'), channel);
            if (changes.handle(req, res, url, read)) return;
        }
        if (host.handleRequest(req, res, url, channel)) return;
        res.writeHead(404); res.end();
    });
    const port = await listen(server); origin = 'http://127.0.0.1:' + port;
    host = createGameWidgetHost({ specs, port, accessKey: KEY, getTarget: game => game === 'vs' ? target : null,
        getChannel: () => owner, retryMs: 50,
        publicURL: local => { const url = new URL(local); url.searchParams.delete('key');
            return 'https://relay.example' + PREFIX + url.pathname + url.search; } });
    t.after(async () => {
        changes.close(); host.close();
        for (const socket of ws.clients) socket.terminate();
        await new Promise(resolve => ws.close(resolve));
        await closeServer(upstream); await closeServer(server);
    });
    function url(view, { relay = true, route = '/widget-overlay.html', mode = 'vs', game = 'vs', channel = CHANNEL } = {}) {
        const url = new URL((relay ? PREFIX : '') + route, origin);
        url.search = new URLSearchParams({ type: 'game', game, mode, channel, ...(relay ? {} : { key: KEY }),
            ...(view ? { view } : {}) }).toString();
        return url.href;
    }
    return { host, origin, requests, downloads, received, changes, url, get connections() { return connections; },
        snapshot: () => host.snapshot('vs', 'vs', owner), setOwner: value => { owner = value; },
        emit(type, state) {
            const message = { type, state }; values.set(type, message);
            for (const socket of ws.clients) if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
        } };
}
module.exports = { fixture, bar, KEY, CHANNEL, PREFIX };
