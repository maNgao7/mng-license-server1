'use strict';
const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const test = require('node:test');
const { createGameWidgetHost } = require('../lib/game-widget-host.cjs');
const specs = require('../lib/game-widget-specs.cjs');

const CHANNEL = 'routing_fixture';
const CDN = 'https://p16.tiktokcdn.com/portrait.png';
const PORTRAIT = /^\/widget\/gift-assets\/gameavatar-[a-f0-9]{64}\.png$/;
// A complete, decodable one-pixel PNG; no live accounts or network are used.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');

function response() {
    let complete;
    const done = new Promise(resolve => { complete = resolve; });
    return {
        headers: {}, done,
        setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
        writeHead(status, headers = {}) {
            this.status = status;
            for (const [name, value] of Object.entries(headers)) this.setHeader(name, value);
        },
        end(body) { this.body = body == null ? Buffer.alloc(0) : Buffer.from(body); complete(this); }
    };
}

function fixture(t, game = 'vs') {
    const sockets = [], requests = [];
    let channel = CHANNEL, target = { port: 44001, channel: CHANNEL, identity: {} };
    let download = () => new Response(PNG, { headers: { 'content-type': 'image/png' } });
    class Socket extends EventEmitter {
        constructor(url) { super(); this.url = url; sockets.push(this); }
        send() {}
        terminate() { this.terminated = true; }
    }
    const host = createGameWidgetHost({
        specs, port: 3077, accessKey: 'local-fixture-access-key',
        getTarget: id => id === game ? target : null,
        getChannel: () => channel,
        publicURL: local => {
            const url = new URL(local); url.searchParams.delete('key');
            return 'https://relay.example/overlays/' + 'a'.repeat(43) + url.pathname + url.search;
        },
        WebSocketImpl: Socket,
        fetchImpl: async (url, options) => { requests.push({ url, options }); return download(url, options); }
    });
    t.after(() => host.close());
    const mode = game === 'vs' ? 'vs' : 'profile';
    const snapshot = () => host.snapshot(game, mode, channel);
    function open() { snapshot(); sockets.at(-1).emit('open'); }
    function message(value) { sockets.at(-1).emit('message', Buffer.from(JSON.stringify(value))); }
    function emit(state) {
        message({
            type: game === 'vs' ? 'battleState' : 'puanlamaState', state
        });
    }
    async function request(path, method = 'GET', scope = channel) {
        const res = response();
        const handled = host.handleRequest({ method }, res, new URL(path, 'http://127.0.0.1:3077'), scope);
        assert.equal(handled, true, 'game host must consume this route instead of generic fallback');
        return res.done;
    }
    return { host, snapshot, open, emit, message, request, requests, sockets,
        setDownload(value) { download = value; },
        restart() { target = { ...target, identity: {} }; open(); },
        switchChannel(value) { channel = value; }
    };
}

function battle(photo = CDN) {
    return { leftUsername: 'alice', rightUsername: 'bob', leftPhotoUrl: photo, rightPhotoUrl: CDN,
        leftScore: 17, rightScore: 9, customTitle: 'Final', sonuc: 'left',
        leftTally: [{ id: 1, name: 'alice' }], rightTally: [] };
}

function nativeMessage(snapshot, type) {
    assert.ok(Array.isArray(snapshot.native?.messages), 'native.messages must contain replayable game messages');
    const matching = snapshot.native.messages.filter(message => message.type === type);
    assert.equal(matching.length, 1, `exactly one current ${type} message is required`);
    return matching[0];
}

test('canonical and legacy document routes select native VS and Puanlama views', async t => {
    for (const [game, mode] of [['vs', 'vs'], ['vs', 'winners'], ['puanlama', 'profile'], ['puanlama', 'leaderboard']]) {
        for (const route of ['/widget-overlay.html', '/widget/overlay', '/widget/overlay.html']) {
            await t.test(`${game}/${mode}: ${route}`, async t => {
                const f = fixture(t, game);
                const page = await f.request(`${route}?type=game&game=${game}&mode=${mode}`);
                assert.equal(page.status, 200);
                assert.match(page.headers['content-type'], /^text\/html/);
                const html = page.body.toString();
                assert.ok(new RegExp(`data-game-view=["']${game}["']`).test(html),
                    `expected native ${game} document at ${route}`);
                assert.ok(!new RegExp(`data-game-view=["']${game === 'vs' ? 'puanlama' : 'vs'}["']`).test(html),
                    'must not serve the other game view');
                assert.equal(page.headers['cache-control'], 'no-store');
            });
        }
    }
});

test('VS native state retains scores, result and round winners while projecting portrait URLs', t => {
    const f = fixture(t); f.open();
    f.emit({ ...battle('/api/image?user=alice&url=' + encodeURIComponent(CDN)), controlKey: 'must-not-leak' });
    const state = f.snapshot();
    assert.equal(state.online, true);
    const native = nativeMessage(state, 'battleState').state;
    for (const [key, value] of Object.entries({ leftUsername: 'alice', rightUsername: 'bob', leftScore: 17,
        rightScore: 9, customTitle: 'Final', sonuc: 'left' })) assert.equal(native[key], value, key);
    assert.equal(native.leftTally[0].name, 'alice');
    assert.match(native.leftPhotoUrl, PORTRAIT);
    assert.match(native.rightPhotoUrl, PORTRAIT);
    assert.equal(native.controlKey, undefined);
    f.message({ type: 'timerState', state: { duration: 60, kalanSaniye: 12, calisiyorMu: true } });
    f.message({ type: 'giftSlots', slots: { left: [null], right: [null] } });
    const combined = f.snapshot();
    assert.equal(nativeMessage(combined, 'battleState').state.leftScore, 17, 'timer/slots cannot replace battle state');
    assert.equal(nativeMessage(combined, 'timerState').state.kalanSaniye, 12);
    assert.equal(nativeMessage(combined, 'timerState').state.calisiyorMu, true);
    const slots = nativeMessage(combined, 'giftSlots').slots;
    assert.ok(Array.isArray(slots.left) && Array.isArray(slots.right));
    for (const side of ['left', 'right']) {
        assert.deepEqual(slots[side].map(slot => slot.coins), [1, 5, 20, 100, 500, 1000],
            'null slots retain the original renderer default gift tiers');
        for (const slot of slots[side]) assert.match(slot.image, PORTRAIT);
    }
    f.emit({ ...battle(), leftScore: 0, rightScore: 0, sonuc: null, leftTally: [], rightTally: [] });
    const next = nativeMessage(f.snapshot(), 'battleState').state;
    assert.equal(next.leftScore, 0); assert.equal(next.sonuc, null); assert.deepEqual(next.leftTally, []);
    assert.equal(nativeMessage(f.snapshot(), 'timerState').state.kalanSaniye, 12, 'battle update cannot erase timer');
});

test('Puanlama native state retains selected profile, countdown, votes and saved results', t => {
    const f = fixture(t, 'puanlama'); f.open();
    f.emit({ gosterilenKullanici: { uniqueId: 'alice', nickname: 'Alice', profilePictureUrl: CDN },
        sure: 30, kalanSaniye: 12, calisiyorMu: true,
        oylar: [{ uniqueId: 'bob', nickname: 'Bob', profilePictureUrl: CDN, puan: 8 }],
        liste: [{ id: 4, uniqueId: 'carol', nickname: 'Carol', profilePictureUrl: CDN, ortalama: 9, oySayisi: 2 }],
        controlKey: 'must-not-leak' });
    const state = f.snapshot();
    const native = nativeMessage(state, 'puanlamaState').state;
    assert.equal(native.gosterilenKullanici.uniqueId, 'alice');
    assert.equal(native.gosterilenKullanici.nickname, 'Alice');
    assert.match(native.gosterilenKullanici.profilePictureUrl, PORTRAIT);
    assert.equal(native.kalanSaniye, 12); assert.equal(native.calisiyorMu, true);
    assert.equal(native.oylar[0].puan, 8); assert.equal(native.liste[0].ortalama, 9);
    assert.match(native.oylar[0].profilePictureUrl, PORTRAIT);
    assert.match(native.liste[0].profilePictureUrl, PORTRAIT);
    assert.equal(native.controlKey, undefined);
    f.message({ type: 'giftState', entries: [{ username: 'bob', nickname: 'Bob', coins: 25, avatar: CDN }] });
    const combined = f.snapshot();
    assert.equal(nativeMessage(combined, 'puanlamaState').state.gosterilenKullanici.uniqueId, 'alice');
    const gifts = nativeMessage(combined, 'giftState').entries;
    assert.equal(gifts[0].coins, 25);
    assert.match(gifts[0].avatar, PORTRAIT);
    f.emit({ gosterilenKullanici: null, sure: 30, kalanSaniye: 30, calisiyorMu: false, oylar: [], liste: [] });
    assert.equal(nativeMessage(f.snapshot(), 'puanlamaState').state.gosterilenKullanici, null);
    assert.equal(nativeMessage(f.snapshot(), 'giftState').entries[0].coins, 25, 'profile reset cannot erase gift leaderboard');
});

test('portrait boundary accepts the game image endpoint and CDN, rejecting unrelated endpoints', async t => {
    const f = fixture(t); f.open();
    for (const source of ['/api/image?user=alice&url=' + encodeURIComponent(CDN), '/api/portrait?username=alice', CDN]) {
        f.emit(battle(source));
        const avatar = f.snapshot().entries[0].avatar;
        assert.match(avatar, PORTRAIT, source);
        const res = await f.request(avatar);
        assert.equal(res.status, 200); assert.deepEqual(res.body, PNG);
        assert.equal(f.requests.at(-1).url, new URL(source, 'http://127.0.0.1:44001').href);
        assert.equal(f.requests.at(-1).options.redirect, 'error');
    }
    for (const source of ['/api/private', '/api/image-admin', '/api/image/../private',
        'http://127.0.0.1:44002/api/image?user=alice', 'http://169.254.169.254/latest/meta-data/',
        'https://p16.tiktokcdn.com.evil.example/portrait.png', 'https://user:pass@p16.tiktokcdn.com/a.png',
        'data:image/png;base64,AAAA']) {
        f.emit(battle(source));
        assert.equal(f.snapshot().entries[0].avatar, '', source);
    }
});

test('a downloaded portrait remains available during a transient upstream failure', async t => {
    const f = fixture(t); f.open(); f.emit(battle());
    const avatar = f.snapshot().entries[0].avatar;
    assert.equal((await f.request(avatar)).status, 200);
    f.setDownload(() => { throw new Error('temporary upstream failure'); });
    const retry = await f.request(avatar);
    assert.equal(retry.status, 200, 'retain verified portrait bytes while upstream is unavailable');
    assert.deepEqual(retry.body, PNG);
});

test('simultaneous requests for one portrait share its download', async t => {
    const f = fixture(t); f.open(); f.emit(battle());
    const avatar = f.snapshot().entries[0].avatar;
    let finish;
    f.setDownload(() => new Promise(resolve => { finish = resolve; }));
    const first = f.request(avatar), second = f.request(avatar);
    assert.equal(typeof finish, 'function');
    const count = f.requests.length;
    finish(new Response(PNG, { headers: { 'content-type': 'image/png' } }));
    assert.equal(count, 1, 'concurrent browser sources must not duplicate upstream requests');
    for (const res of await Promise.all([first, second])) {
        assert.equal(res.status, 200); assert.deepEqual(res.body, PNG);
    }
});

test('restarted game revokes old portrait URLs until fresh state registers them', async t => {
    const f = fixture(t); f.open(); f.emit(battle());
    const avatar = f.snapshot().entries[0].avatar;
    f.restart();
    assert.equal((await f.request(avatar)).status, 404);
    assert.deepEqual(f.snapshot().entries, []);
    f.emit(battle());
    const fresh = f.snapshot().entries[0].avatar;
    assert.match(fresh, PORTRAIT);
    assert.equal((await f.request(fresh)).status, 200);
    assert.equal((await f.request(fresh, 'GET', 'other_channel')).status, 404);
});

test('portrait download completing after a game restart cannot publish stale bytes', async t => {
    const f = fixture(t); f.open(); f.emit(battle());
    const avatar = f.snapshot().entries[0].avatar;
    let finish;
    f.setDownload(() => new Promise(resolve => { finish = resolve; }));
    const pending = f.request(avatar);
    assert.equal(typeof finish, 'function');
    f.restart();
    finish(new Response(PNG, { headers: { 'content-type': 'image/png' } }));
    const stale = await pending;
    assert.ok(stale.status >= 400 && stale.status < 600,
        'a revoked feed must fail or cancel instead of publishing stale portrait bytes');
    assert.notDeepEqual(stale.body, PNG);
});
