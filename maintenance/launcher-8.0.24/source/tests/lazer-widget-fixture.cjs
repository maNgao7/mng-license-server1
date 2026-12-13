'use strict';
const assert = require('node:assert/strict');
const { once } = require('node:events');
const http = require('node:http');
const { setTimeout: delay } = require('node:timers/promises');
const { createGameWidgetHost } = require('../lib/game-widget-host.cjs');
const specs = require('../lib/game-widget-specs.cjs');
const KEY = 'lazer-widget-local-fixture-key', CHANNEL = 'lazer_fixture';
const PREFIX = '/overlays/' + 'l'.repeat(43);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
const privateFields = { profile: 'PRIVATE-PROFILE', avatar: 'PRIVATE-AVATAR', username: 'PRIVATE-USER',
    name: 'PRIVATE-ASSIGNED-NAME', user: { id: 'PRIVATE-USER-ID' },
    sender: { name: 'PRIVATE-SENDER' }, queue: ['PRIVATE-QUEUE'], assignments: ['PRIVATE-ASSIGNMENT'],
    eventId: 'PRIVATE-EVENT', users: ['PRIVATE-USERS'], token: 'PRIVATE-TOKEN' };
const bar = (patch = {}) => ({ schemaVersion: 1, type: 'laserGiftBar', revision: 7, target: 100, total: 25, percent: 25,
    gifts: [{ ...privateFields, giftId: '5655', name: 'Gül', count: 25, image: '/widget/gift-assets/5655.png' }],
    ...privateFields, ...patch });
async function until(fn) {
    for (let n = 0; n < 180; n++) { const value = await fn(); if (value) return value; await delay(20); }
    assert.fail('Expected Lazer widget state did not arrive');
}
async function listen(server) { server.listen(0, '127.0.0.1'); await once(server, 'listening'); return server.address().port; }
async function close(server) { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
async function fixture(t) {
    let value = bar(), channel = CHANNEL, target, sharedCalls = 0, origin, publicURL;
    const upstreamRequests = [], requests = [];
    const upstream = http.createServer((req, res) => {
        upstreamRequests.push({ method: req.method, url: req.url });
        if (req.url !== '/api/widget-state' || req.method !== 'GET') { res.writeHead(404); return res.end(); }
        res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(value));
    });
    const upstreamPort = await listen(upstream);
    target = { port: upstreamPort, channel, identity: {} };
    let host;
    const server = http.createServer((req, res) => {
        const url = new URL(req.url, origin); requests.push({ url: req.url, method: req.method });
        if (url.pathname.startsWith(PREFIX + '/')) {
            url.pathname = url.pathname.slice(PREFIX.length);
            url.searchParams.set('key', KEY); url.searchParams.set('channel', channel);
        }
        if (url.searchParams.get('key') !== KEY) { res.writeHead(403); return res.end(); }
        const scope = url.searchParams.get('channel') || channel;
        if (host.handleRequest(req, res, url, scope)) return;
        // Existing Launcher gift catalog route; gift icons do not touch portraits.
        if (url.pathname === '/widget/gift-assets/5655.png' && ['GET','HEAD'].includes(req.method)) {
            res.writeHead(200, { 'Content-Type': 'image/png' }); return res.end(req.method === 'HEAD' ? undefined : PNG);
        }
        res.writeHead(404); res.end();
    });
    const port = await listen(server); origin = 'http://127.0.0.1:' + port;
    publicURL = local => { const url = new URL(local); url.searchParams.delete('key'); return 'https://relay.fixture' + PREFIX + url.pathname + url.search; };
    host = createGameWidgetHost({ specs, port, accessKey: KEY, getTarget: game => game === 'lazer-kopru' ? target : null,
        getChannel: () => channel, publicURL: local => publicURL(local),
        getSharedState() { sharedCalls++; return { topGifters: [{ username: 'PRIVATE-SHARED-USER', avatar: 'PRIVATE-SHARED-PHOTO' }], ...privateFields }; },
        getPortraitPath: () => assert.fail('Lazer must never look up portraits'),
        WebSocketImpl: class { constructor() { assert.fail('Lazer must use HTTP, never open a game or LIVE socket'); } } });
    t.after(async () => { host.close(); await close(server); await close(upstream); });
    return { host, origin, port, upstreamRequests, requests, get sharedCalls() { return sharedCalls; },
        snapshot: () => host.snapshot('lazer-kopru', 'gifts', channel),
        url(path = '/widget-overlay.html', relay = false) {
            const url = new URL((relay ? PREFIX : '') + path, origin);
            url.search = new URLSearchParams({ type: 'game', game: 'lazer-kopru', mode: 'gifts', ...(!relay ? { key: KEY } : {}) });
            return url.href;
        },
        setState(next) { value = next; }, setPublicURL(fn) { publicURL = fn; },
        restart() { target = { ...target, identity: {} }; }, stop() { target = null; }, switchChannel(next) { channel = next; }
    };
}
module.exports = { fixture, bar, until, privateFields, KEY, CHANNEL, PREFIX, PNG };
