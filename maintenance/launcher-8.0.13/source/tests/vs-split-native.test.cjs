'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const { fixture, bar, KEY, CHANNEL } = require('./vs-split-fixture.cjs');
const { nativeDocument } = require('../lib/native-game-widget.cjs');
const specs = require('../lib/game-widget-specs.cjs');
const message = (snapshot, type) => snapshot.native?.messages.find(message => message.type === type)?.state;
async function until(fn) {
    for (let i = 0; i < 150; i++) { const value = fn(); if (value) return value; await delay(20); }
    assert.fail('host did not receive expected game state');
}

test('VS split routes keep existing mode, API links, legacy documents and CSP', async t => {
    const f = await fixture(t);
    const listing = new URL('/api/widget/game-links', f.origin);
    listing.search = new URLSearchParams({ game: 'vs', key: KEY });
    const links = await (await fetch(listing)).json();
    assert.deepEqual(Object.keys(links.links), ['vs', 'winners']);
    const base = new URL(links.links.vs);
    assert.equal(base.searchParams.get('game'), 'vs'); assert.equal(base.searchParams.get('mode'), 'vs');
    assert.equal(base.searchParams.has('key'), false);
    for (const relay of [false, true]) for (const view of ['profiles', 'bar']) {
        const response = await fetch(f.url(view, { relay }));
        assert.equal(response.status, 200);
        assert.equal(await response.text(), nativeDocument('vs', 'vs', view));
        assert.equal(response.headers.get('content-security-policy'),
            "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; media-src 'self' data:; base-uri 'none'; object-src 'none'");
        const appended = new URL(base); appended.searchParams.set('view', view);
        assert.equal(appended.searchParams.get('mode'), 'vs');
    }
    const unauthorized = new URL(f.url('bar', { relay: false })); unauthorized.searchParams.delete('key');
    assert.equal((await fetch(unauthorized)).status, 403);
    assert.equal((await fetch(f.url('bar', { mode: 'profiles' }))).status, 400, 'no new mode required or accepted');
    for (const [game, mode] of [['vs', 'vs'], ['vs', 'winners'], ['puanlama', 'profile'], ['puanlama', 'leaderboard']]) {
        for (const view of ['invalid', ...(game === 'vs' && mode === 'vs' ? [] : ['profiles', 'bar'])]) {
            assert.equal(nativeDocument(game, mode, view), nativeDocument(game, mode), 'unrelated views remain byte identical');
        }
    }
    // Compare all existing native output with the supplied 8.0.4 candidate.
    const original = path.join(process.env.TIKMNG_LAUNCHER_BASELINE || 'D:/TikMnG-Korku-Release-20261207/repository/maintenance/launcher-8.0.7/source', 'lib/native-game-widget.cjs');
    if (fs.existsSync(original)) {
        const legacy = require(original).nativeDocument;
        for (const [game, mode] of [['vs', 'vs'], ['vs', 'winners'], ['puanlama', 'profile'], ['puanlama', 'leaderboard']]) {
            assert.equal(nativeDocument(game, mode), legacy(game, mode));
        }
    }
});

test('real game socket projects allowlisted barState with no profiles and no credentials', async t => {
    const raw = bar({ accessKey: 'credential-secret', result: { winnerSide: 'left', scores: { left: 8, right: 2 },
        endedAt: 1234, token: 'credential-secret' } });
    raw.scores.controlKey = 'credential-secret'; raw.gifts.left.token = 'credential-secret';
    const f = await fixture(t, { initialBar: raw });
    await until(() => message(f.snapshot(), 'barState'));
    const state = message(f.snapshot(), 'barState');
    assert.deepEqual(state.scores, { left: 3, right: 1 });
    assert.equal(state.phase, 'paused'); assert.equal(state.remainingMs, 12000); assert.equal(state.duration, 60);
    assert.deepEqual(state.result, { winnerSide: 'left', scores: { left: 8, right: 2 }, endedAt: 1234 });
    for (const side of ['left', 'right']) {
        assert.deepEqual(Object.keys(state.gifts[side]), ['id', 'name', 'image']);
        assert.match(state.gifts[side].image, /^\/widget\/gift-assets\/gameavatar-[a-f0-9]{64}\.png$/);
        const image = new URL(state.gifts[side].image, f.origin); image.searchParams.set('key', KEY);
        assert.equal((await fetch(image)).status, 200);
    }
    assert.equal(JSON.stringify(f.snapshot()).includes('credential-secret'), false);
    assert.equal(message(f.snapshot(), 'battleState').leftUsername, '');
    f.emit('battleState', { leftUsername: 'alice' });
    await until(() => message(f.snapshot(), 'battleState')?.leftUsername === 'alice');
    assert.deepEqual(message(f.snapshot(), 'barState'), state, 'battle changes cannot erase bar state');
    f.emit('barState', raw); await delay(30);
    assert.deepEqual(message(f.snapshot(), 'barState'), state, 'replayed snapshots never increment counts');
    f.emit('barState', bar({ scores: { left: 4, right: 2 }, phase: 'paused' }));
    await until(() => message(f.snapshot(), 'barState')?.scores.left === 4);
    assert.equal(message(f.snapshot(), 'barState').remainingMs, 12000, 'paused gifts change counts without advancing time');
    assert.equal(f.connections, 1); assert.deepEqual(f.received, [], 'host never opens or commands a LIVE session');
    assert.equal(f.host.snapshot('vs', 'vs', 'other_owner').online, false);
    assert.equal(f.host.snapshot('vs', 'vs', CHANNEL).online, true);
});

test('bar numbers, phases, images and result fields are sanitized without expanding proxies', async t => {
    const f = await fixture(t, { initialBar: bar({ scores: { left: -5, right: 9.9 }, phase: 'injected',
        remainingMs: -1, duration: '60', gifts: { left: { id: 'x', name: 'x'.repeat(200), image: '/api/private' },
            right: { id: 'y', name: 'y', image: 'https://attacker.example/secret.png' } },
        result: { winnerSide: 'attacker', scores: { left: 1e30, right: -3 }, endedAt: -7, credentials: { key: 'secret' } } }) });
    await until(() => message(f.snapshot(), 'barState'));
    const state = message(f.snapshot(), 'barState');
    assert.deepEqual(state.scores, { left: 0, right: 9 });
    assert.equal(state.phase, 'idle'); assert.equal(state.remainingMs, 0); assert.equal(state.duration, 60);
    assert.equal(state.gifts.left.name.length, 128); assert.equal(state.gifts.left.image, ''); assert.equal(state.gifts.right.image, '');
    assert.deepEqual(state.result, { winnerSide: null, scores: { left: Number.MAX_SAFE_INTEGER, right: 0 }, endedAt: 0 });
    const prior = { __timer: { duration: 30 } };
    assert.equal(specs.vs.accept({ type: 'barState', state: [] }, prior), null);
    assert.equal(specs.puanlama.accept({ type: 'barState', state }, {}), null, 'bar state is VS only');
    assert.deepEqual(f.downloads, [], 'snapshot never downloads unsafe images');
});

test('VS catalog gift images accept only numeric local files and remain scoped to owner', async t => {
    const f = await fixture(t); await until(() => message(f.snapshot(), 'barState'));
    for (const extension of ['png', 'webp', 'jpg', 'jpeg']) {
        const source = '/catalog-assets/gift-images/5655.' + extension;
        f.emit('barState', bar({ gifts: { left: { id: '5655', image: source } } }));
        await until(() => message(f.snapshot(), 'barState')?.gifts.right === null);
        // Let each distinct game message arrive before reading its registered proxy.
        await delay(25);
        const image = message(f.snapshot(), 'barState').gifts.left.image;
        assert.match(image, /^\/widget\/gift-assets\/gameavatar-[a-f0-9]{64}\.png$/);
        const url = new URL(image, f.origin); url.searchParams.set('key', KEY);
        assert.equal((await fetch(url)).status, 200);
        assert.equal(f.downloads.at(-1), source);
        url.searchParams.set('channel', 'wrong_owner');
        assert.equal((await fetch(url)).status, 404);
    }
    for (const source of ['/catalog-assets/gift-images/not-numeric.png', '/catalog-assets/private/5655.png',
        '/catalog-assets/gift-images/1234567890123.png', '/catalog-assets/gift-images/5655.svg',
        'http://127.0.0.1:1/catalog-assets/gift-images/5655.png']) {
        f.emit('barState', bar({ gifts: { left: { image: source } } }));
        await until(() => message(f.snapshot(), 'barState')?.gifts.left?.image === '');
        assert.equal(message(f.snapshot(), 'barState').gifts.left.image, '');
    }
});
