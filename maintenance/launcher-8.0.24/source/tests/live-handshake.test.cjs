'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { once, EventEmitter } = require('node:events');
const { createTikTokConnection } = require('../lib/tiktok-connection.cjs');
const { classifyLiveFailure } = require('../lib/live-failure.cjs');

test('pinned SDK reports a real HTTP 200 rejection immediately and anonymizes only the WebSocket header', async t => {
    const originalSdk = await import('tiktok-live-connector');
    const { default: ApiClient } = await import('tiktok-live-api-sdk');
    let received;
    const server = http.createServer((req, res) => {
        received = req.headers.cookie;
        res.writeHead(200, { 'handshake-status': '417', 'handshake-msg': 'illegal app_id PRIVATE' }).end();
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    t.after(() => { server.closeAllConnections(); server.close(); });
    // The test endpoint is HTTP on loopback; production HTTPS options are intact.
    class LocalConnection extends originalSdk.TikTokLiveConnection {
        constructor(name, options) { super(name, { ...options, wsClientOptions: { ...options.wsClientOptions, agent: undefined } }); }
    }
    const sdk = { ...originalSdk, TikTokLiveConnection: LocalConnection };
    const connection = createTikTokConnection({ sdk, ApiClient, username: 'test.host' });
    connection.on('error', () => {});
    t.after(() => connection.disconnect());
    const cookies = 'sessionid=PRIVATE; sessionid_ss=PRIVATE; tt-target-idc=PRIVATE; msToken=PUBLIC; ttwid=PUBLIC';
    connection.webClient.cookieJar.getCookieString = async () => cookies;
    const started = Date.now();
    await assert.rejects(connection.setupWebsocket(`ws://127.0.0.1:${server.address().port}`, {}, '123456'), error => {
        const result = classifyLiveFailure(error);
        assert.equal(result.reason, 'connection');
        assert.equal(result.diagnostic.stage, 'websocket');
        assert.equal(result.diagnostic.handshakeStatus, 417);
        assert.equal(result.diagnostic.handshakeReason, 'illegal-app-id');
        assert.deepEqual(result.diagnostic.httpStatuses, [200]);
        assert.equal(JSON.stringify(result).includes('PRIVATE'), false);
        return true;
    });
    assert.ok(Date.now() - started < 3000);
    assert.equal(received, 'msToken=PUBLIC; ttwid=PUBLIC');
    assert.equal(await connection.webClient.cookieJar.getCookieString(), cookies);
});

test('anonymous account cooldown does not block an explicitly different provider credential', async () => {
    let calls = 0;
    class ApiClient { constructor(config) { this.rooms = { fetchWebcastURL: async () => {
        calls++;
        return config.apiKey ? { status: 200 } : { status: 429, headers: { 'retry-after': '72000' } };
    } }; } }
    class Connection extends EventEmitter {
        constructor(_name, options) { super(); this.options = options; }
        connect() { return this.options.eulerApiInstance.rooms.fetchWebcastURL(); }
        disconnect() {}
    }
    const sdk = { SignConfig: {}, TikTokLiveConnection: Connection };
    const first = createTikTokConnection({ sdk, ApiClient, username: 'first' });
    try { await assert.rejects(first.connect(), error => error.retryAfterMs > 71999000 && error.retrySource === 'retry-after'); }
    finally { first.disconnect(); }
    assert.throws(() => createTikTokConnection({ sdk, ApiClient, username: 'second' }), error => error.statusCode === 429);
    const keyed = createTikTokConnection({ sdk, ApiClient, username: 'second', signApiKey: 'TEST_ONLY' });
    try { assert.equal((await keyed.connect()).status, 200); } finally { keyed.disconnect(); }
    assert.equal(calls, 2);
});

test('a late simultaneous 429 cannot replace a long provider cooldown with the default minute', async () => {
    const releases = [];
    class ApiClient { rooms = { fetchWebcastURL: () => new Promise(resolve => releases.push(resolve)) }; }
    class Connection extends EventEmitter {
        constructor(_name, options) { super(); this.options = options; }
        connect() { return this.options.eulerApiInstance.rooms.fetchWebcastURL(); }
        disconnect() {}
    }
    const sdk = { SignConfig: {}, TikTokLiveConnection: Connection };
    const a = createTikTokConnection({ sdk, ApiClient, username: 'first' });
    const b = createTikTokConnection({ sdk, ApiClient, username: 'second' });
    try {
        const first = assert.rejects(a.connect(), error => error.retryAfterMs > 71999000);
        const second = assert.rejects(b.connect(), error => error.retryAfterMs > 71999000 && error.retrySource === 'retry-after');
        releases[0]({ status: 429, headers: { 'retry-after': '72000' } });
        await first;
        releases[1]({ status: 429, headers: {} });
        await second;
        assert.throws(() => createTikTokConnection({ sdk, ApiClient, username: 'third' }), error => error.retryAfterMs > 71999000);
    } finally { a.disconnect(); b.disconnect(); }
});
