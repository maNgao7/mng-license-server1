'use strict';
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const test = require('node:test');
const specs = require('../lib/game-widget-specs.cjs');
const { nativeDocument } = require('../lib/native-game-widget.cjs');
const { createOverlayBridge, allowedPath } = require('../lib/overlay-bridge.cjs');
const { fixture, bar, until, KEY, CHANNEL, PREFIX, PNG } = require('./lazer-widget-fixture.cjs');
const state = snapshot => snapshot.native?.messages?.find(message => message.type === 'laserGiftBar')?.state;

test('Lazer spec prunes hostile private fields at input with bounded gift rows, text and safe counts', () => {
    const spec = specs['lazer-kopru'];
    assert.equal(spec.http, '/api/widget-state'); assert.equal(spec.document, 'lazer-gifts');
    assert.deepEqual(spec.modes, { gifts: 'Hediye Çubuğu' });
    const raw = bar({ target: 4, total: 9, percent: -100 });
    const accepted = spec.accept(raw, { users: ['PRIVATE-PREVIOUS'] });
    assert.deepEqual(accepted, { schemaVersion: 1, type: 'laserGiftBar', revision: 7, target: 4, total: 9, percent: 100,
        gifts: [{ giftId: '5655', name: 'Gül', count: 25, image: '/widget/gift-assets/5655.png' }] });
    assert.equal(JSON.stringify(accepted).includes('PRIVATE'), false);
    assert.deepEqual(spec.rows(accepted), []);
    raw.gifts[0].name = 'mutated'; assert.equal(accepted.gifts[0].name, 'Gül');
    const bounded = spec.accept(bar({ revision: -1, total: 1e99, target: 0,
        gifts: Array.from({ length: 64 }, (_, i) => ({ giftId: i, name: 'x'.repeat(100), count: 1e99,
            image: 'https://evil.example/PRIVATE-PHOTO.png' })) }));
    assert.equal(bounded.gifts.length, 32); assert.equal(bounded.gifts[0].name.length, 64);
    assert.equal(bounded.total, Number.MAX_SAFE_INTEGER); assert.equal(bounded.target, 1);
    assert.equal(bounded.revision, 0); assert.equal(bounded.percent, 100);
    assert.ok(bounded.gifts.every(gift => gift.count === Number.MAX_SAFE_INTEGER && /^\/widget\/gift-assets\/\d{1,12}\.png$/.test(gift.image)));
    const invalid = spec.accept(bar({ total: Infinity, revision: {}, target: -1,
        gifts: [{ giftId: '5655', name: { username: 'PRIVATE-NAME' }, count: { sender: 'PRIVATE-COUNT' } },
            ...['../x', '1?user=PRIVATE', '1234567890123', 'https://evil.example', -1, 1.5, {}].map(giftId => ({ giftId }))] }));
    assert.equal(invalid.total, 0); assert.equal(invalid.percent, 0);
    assert.deepEqual(invalid.gifts, [{ giftId: '5655', name: '', count: 0, image: '/widget/gift-assets/5655.png' }]);
    for (const raw of [null, {}, bar({ schemaVersion: 2 }), bar({ type: 'battleState' }), bar({ gifts: {} })]) assert.equal(spec.accept(raw), null);
});

test('Lazer HTTP state is anonymous even with shared users, replays replace counts and targets revoke state', async t => {
    const f = await fixture(t); await until(() => state(f.snapshot()));
    const first = f.snapshot();
    assert.deepEqual(first.entries, []);
    assert.equal(first.native.messages.length, 1); assert.equal(first.native.messages[0].type, 'laserGiftBar');
    assert.equal(state(first).total, 25); assert.equal(JSON.stringify(first).includes('PRIVATE'), false);
    assert.equal(f.sharedCalls, 0);
    f.setState(bar()); f.restart();
    assert.equal(f.snapshot().online, false);
    await until(() => state(f.snapshot()));
    assert.deepEqual(state(f.snapshot()), state(first), 'replayed state must not award or increment anything');
    f.setState(bar({ revision: 8, total: 26, percent: 26 })); f.restart();
    await until(() => state(f.snapshot())?.total === 26);
    assert.equal(state(f.snapshot()).gifts[0].count, 25, 'gift counts stay authoritative');
    const wrong = f.host.snapshot('lazer-kopru', 'gifts', 'other_owner');
    assert.equal(wrong.online, false); assert.deepEqual(wrong.entries, []); assert.equal(wrong.native, undefined);
    assert.equal(f.host.snapshot('lazer-kopru', 'profiles', CHANNEL), null);
    f.stop(); assert.equal(f.snapshot().online, false); assert.equal(f.snapshot().native, undefined);
    assert.equal(f.sharedCalls, 0);
    assert.ok(f.upstreamRequests.every(req => req.method === 'GET' && req.url === '/api/widget-state'));
});

test('Lazer document and state routes reuse native transport, assets and public URL without profile views', async t => {
    const f = await fixture(t); await until(() => f.snapshot().online);
    const listing = await (await fetch(f.url('/api/widget/game-links'))).json();
    assert.deepEqual(Object.keys(listing.links), ['gifts']); assert.equal(listing.ready, true);
    const link = new URL(listing.links.gifts);
    assert.equal(link.protocol, 'https:'); assert.equal(link.searchParams.has('key'), false);
    assert.equal(link.pathname, PREFIX + '/widget-overlay.html');
    for (const route of ['/widget-overlay.html', '/widget/overlay', '/widget/overlay.html']) {
        const res = await fetch(f.url(route, true)); const html = await res.text();
        assert.equal(res.status, 200); assert.equal(res.headers.get('cache-control'), 'no-store');
        assert.match(res.headers.get('content-security-policy'), /connect-src 'self'/);
        assert.match(html, /data-game-view="lazer-kopru"/); assert.match(html, /TikMnGNative.subscribeState/);
        assert.match(html, /textContent=gift.name/); assert.match(html, /TikMnGNative.image\(path\)/);
        assert.ok(!html.includes('data-game-view="puanlama"') && !html.includes('data-game-view="vs"'));
    }
    assert.equal(nativeDocument('lazer-kopru', 'gifts', 'profiles'), nativeDocument('lazer-kopru', 'gifts'));
    for (const route of ['/api/widget/state', '/widget/state']) {
        const res = await fetch(f.url(route, true)); const serialized = await res.text();
        assert.equal(res.status, 200); assert.equal(serialized.includes('PRIVATE'), false);
        assert.deepEqual(JSON.parse(serialized).entries, []);
    }
    assert.equal((await fetch(f.url('/api/widget/state'), { method: 'POST' })).status, 405);
    const unauthorized = new URL(f.url()); unauthorized.searchParams.delete('key');
    assert.equal((await fetch(unauthorized)).status, 403);
    const icon = new URL(PREFIX + '/widget/gift-assets/5655.png', f.origin);
    assert.deepEqual(Buffer.from(await (await fetch(icon)).arrayBuffer()), PNG);
    assert.equal(f.sharedCalls, 0);
});

test('existing HTTPS overlay bridge forwards Lazer document, anonymous state and gift catalog images', async t => {
    const f = await fixture(t); await until(() => f.snapshot().online);
    const sockets = [], frames = [], forwarded = [];
    class Socket extends EventEmitter {
        constructor() { super(); this.readyState = 1; this.bufferedAmount = 0; sockets.push(this); queueMicrotask(() => this.emit('open')); }
        send(raw) { frames.push(JSON.parse(raw)); } close() { this.readyState = 3; } ping() {}
    }
    const saved = new Map();
    const bridge = createOverlayBridge({ port: f.port, accessKey: KEY, serverURL: 'https://relay.fixture',
        store: { get: (key, fallback) => saved.get(key) || fallback, set: (key, value) => saved.set(key, value) },
        getCredentials: () => ({ licenseCode: 'synthetic-license', deviceId: 'synthetic-device' }),
        getChannel: () => CHANNEL, WebSocketImpl: Socket,
        fetchImpl(url, options) {
            if (url === 'https://relay.fixture/api/overlay/session') return Promise.resolve(Response.json({
                token: 'l'.repeat(43), ticket: 'fixture-ticket', expiresAt: Date.now() + 120000, path: PREFIX, protocolVersion: 1 }));
            forwarded.push(new URL(url)); return fetch(url, options);
        } });
    t.after(() => bridge.close());
    bridge.start(); await until(() => bridge.status().ready); f.setPublicURL(url => bridge.urlFor(url));
    assert.equal(f.host.links('lazer-kopru').links.gifts, 'https://relay.fixture' + PREFIX + '/widget-overlay.html?type=game&game=lazer-kopru&mode=gifts');
    async function request(path, id) {
        assert.equal(allowedPath(path), true);
        sockets[0].emit('message', Buffer.from(JSON.stringify({ type: 'request', id, method: 'GET', path })));
        await until(() => frames.some(frame => frame.id === id && frame.type === 'end'));
        assert.equal(frames.find(frame => frame.id === id && frame.type === 'headers').status, 200);
        return Buffer.concat(frames.filter(frame => frame.id === id && frame.type === 'chunk').map(frame => Buffer.from(frame.data, 'base64')));
    }
    const query = '?type=game&game=lazer-kopru&mode=gifts';
    assert.match((await request('/widget-overlay.html' + query, 'doc')).toString(), /data-game-view="lazer-kopru"/);
    const raw = (await request('/api/widget/state' + query, 'state')).toString();
    assert.equal(raw.includes('PRIVATE'), false); assert.equal(state(JSON.parse(raw)).type, 'laserGiftBar');
    assert.deepEqual(await request('/widget/gift-assets/5655.png', 'gift'), PNG);
    assert.equal(sockets.length, 1, 'reuse the existing overlay bridge');
    assert.ok(forwarded.every(url => url.origin === f.origin && url.searchParams.get('key') === KEY && url.searchParams.get('channel') === CHANNEL));
    assert.equal(f.sharedCalls, 0);
});
