import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { defaultBarConfig, validateBarConfig, createSplitBar, applyBarGift, finishBar, barSnapshot, createTerminalGiftReceipts } from '../split-bar-runtime.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const catalog = [
    { id: '5655', name: 'Gül', image: '/rose.png', coins: 9000, tiktokIds: ['fixture-rose'] },
    { id: '5269', name: 'TikTok', image: '/tiktok.png', coins: 1 },
    { id: '5593', name: 'Kalp', image: '/heart.png', coins: 10 }
];
const defaults = { left: { giftId: '5655' }, right: { giftId: '5269' } };
const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
async function until(fn, label = 'condition', timeout = 10000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) { if (await fn()) return; await delay(20); }
    throw new Error('Timed out: ' + label);
}

test('bar settings select exactly one catalog gift per side, canonicalize aliases and reject duplicate gifts', () => {
    assert.deepEqual(defaultBarConfig(catalog), defaults);
    assert.deepEqual(validateBarConfig({ left: { giftId: 'fixture-rose' }, right: { giftId: 5269 } }, catalog), defaults);
    for (const invalid of [null, {}, { left: { giftId: '5655' } },
        { left: { giftId: 'missing' }, right: { giftId: '5269' } },
        { left: { giftId: '5655' }, right: { giftId: 'fixture-rose' } }]) {
        assert.throws(() => validateBarConfig(invalid, catalog));
    }
});

test('bar counts raw completed gifts while running/paused, snapshots one winner and immediately clears visible counts', () => {
    const bar = createSplitBar(defaults);
    assert.equal(applyBarGift(bar, { id: '5655', adet: 5 }, catalog), false);
    bar.phase = 'running';
    assert.equal(applyBarGift(bar, { id: 'fixture-rose', adet: 4, toplamCoin: 900000 }, catalog), true);
    bar.phase = 'paused';
    assert.equal(applyBarGift(bar, { id: '5269', adet: 3 }, catalog), true);
    for (const adet of [-1, 0, 1.5, Infinity, NaN]) assert.equal(applyBarGift(bar, { id: '5655', adet }, catalog), false);
    assert.equal(finishBar(bar, 100), null);
    bar.phase = 'running';
    assert.deepEqual(finishBar(bar, 101), { winnerSide: 'left', scores: { left: 4, right: 3 }, endedAt: 101 });
    assert.deepEqual(bar.scores, { left: 0, right: 0 });
    assert.equal(finishBar(bar, 102), null);
    assert.equal(applyBarGift(bar, { id: '5269', adet: 10 }, catalog), false);
    const snapshot = barSnapshot(bar, catalog, { kalanSaniye: 0, duration: 5 });
    assert.deepEqual(snapshot.gifts.left, { id: '5655', name: 'Gül', image: '/rose.png' });
    snapshot.result.scores.left = 999;
    assert.equal(bar.result.scores.left, 4);
    const draw = createSplitBar(defaults);
    draw.phase = 'running';
    assert.deepEqual(finishBar(draw, 103), { winnerSide: null, scores: { left: 0, right: 0 }, endedAt: 103 });
});

test('terminal receipts preserve event/group replay protection, connector variants and source-time fallback', () => {
    const accept = createTerminalGiftReceipts();
    const gift = { id: '5655', adet: 3 };
    const event = { user: { uniqueId: 'sender' }, gift: { group_id: 'combo' } };
    assert.equal(accept(event, '@Host', gift), true);
    assert.equal(accept({ ...event, eventId: 'terminal' }, 'host', gift), false);
    assert.equal(accept({ eventId: 'terminal' }, 'host', gift), false);
    assert.equal(accept(event, 'other-host', gift), true);
    const fallback = { user: { uniqueId: 'sender' }, common: { createTime: '1700000000001' } };
    assert.equal(accept(fallback, 'host', gift), true);
    assert.equal(accept(structuredClone(fallback), 'host', gift), false);
    assert.equal(accept({ ...fallback, common: { createTime: '1700000000002' } }, 'host', gift), true);
    assert.equal(accept({}, 'host', gift), false);
});

async function fixture(t, seed = {}) {
    const streams = new Set(), requests = [], messages = [];
    const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'tikmng-split-backend-'));
    const legacy = JSON.stringify({ left: [catalog[2], null, null, null, null, null], right: [catalog[0], null, null, null, null, null] });
    fs.writeFileSync(path.join(dataRoot, '.gift-slots.json'), legacy);
    fs.writeFileSync(path.join(dataRoot, '.gift-catalog.json'), JSON.stringify(catalog));
    for (const [name, contents] of Object.entries(seed)) fs.writeFileSync(path.join(dataRoot, name), contents);
    const bridge = http.createServer((req, res) => {
        const url = new URL(req.url, 'http://localhost');
        requests.push({ path: url.pathname, username: url.searchParams.get('username') });
        assert.equal(req.headers.authorization, 'Bearer ' + 'a'.repeat(64));
        if (url.pathname === '/events') {
            res.writeHead(200, { 'Content-Type': 'text/event-stream' });
            res.write('data: {"ready":true}\n\n');
            streams.add(res); req.on('close', () => streams.delete(res)); return;
        }
        if (url.pathname === '/connect') {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ ok: true, roomId: 'local-fixture-room', gifts: [] })); return;
        }
        res.writeHead(404); res.end();
    });
    await new Promise(resolve => bridge.listen(0, '127.0.0.1', resolve));
    const portServer = net.createServer();
    await new Promise(resolve => portServer.listen(0, '127.0.0.1', resolve));
    const port = portServer.address().port;
    await new Promise(resolve => portServer.close(resolve));
    const base = `http://127.0.0.1:${port}`;
    let child, socket, logs = '';
    const stop = async () => {
        socket?.terminate();
        if (child && child.exitCode === null) { const exited = once(child, 'exit'); child.kill(); await exited; }
        for (const stream of streams) stream.end();
        await until(() => streams.size === 0, 'shared streams closed');
    };
    t.after(async () => {
        await stop(); bridge.closeAllConnections(); await new Promise(resolve => bridge.close(resolve));
        assert.ok(path.resolve(dataRoot).startsWith(path.resolve(os.tmpdir()) + path.sep + 'tikmng-split-backend-'));
        fs.rmSync(dataRoot, { recursive: true, force: true });
    });
    const latest = type => messages.findLast(message => message.type === type);
    const start = async () => {
        messages.length = 0;
        child = spawn(process.execPath, ['server.js'], {
            cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
            env: { ...process.env, PORT: String(port), MNG_GAME_DATA_DIR: dataRoot,
                MNG_SHARED_LIVE_URL: `http://127.0.0.1:${bridge.address().port}`, MNG_SHARED_LIVE_TOKEN: 'a'.repeat(64),
                MNG_PROFILE_LOOKUP: '0', MNG_WIDGET_PORT: '', MNG_WIDGET_ACCESS_KEY: '' }
        });
        child.stdout.on('data', chunk => logs += chunk); child.stderr.on('data', chunk => logs += chunk);
        await until(async () => {
            if (child.exitCode !== null) throw new Error('Server exited: ' + logs);
            try { return (await fetch(base + '/api/bar-state')).ok; } catch { return false; }
        }, 'HTTP startup');
        socket = new WebSocket(base.replace('http:', 'ws:'));
        socket.on('message', raw => messages.push(JSON.parse(raw)));
        await once(socket, 'open');
        await until(() => latest('barState'), 'initial bar snapshot');
    };
    await start();
    return {
        dataRoot, legacy, messages, requests, streams, latest, start, stop, base,
        send: data => socket.send(JSON.stringify(data)),
        emit: (event, data) => { for (const stream of streams) stream.write(`data: ${JSON.stringify({ event, data })}\n\n`); },
        get: route => fetch(base + route).then(response => response.json()),
        post: config => fetch(base + '/api/bar-config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(config) })
    };
}

test('side picker selects and removes decorative profiles only before a round, without touching gift configuration', {timeout:15000},async t=>{
 const f=await fixture(t),state=()=>f.latest('battleState').state,barState=()=>f.latest('barState').state;
 const originalGifts=structuredClone(barState().gifts);
 f.send({type:'battle-profile-select',side:'left',username:'First',photoUser:'first',photoUrl:'data:image/png;base64,preview'});
 await until(()=>state().leftPhotoUser==='first');
 assert.deepEqual(barState().gifts,originalGifts);assert.deepEqual(barState().scores,{left:0,right:0});
 f.send({type:'battle-profile-remove',side:'left'});await until(()=>state().leftPhotoUser==='');
 assert.equal(state().leftPhotoUrl,'');assert.equal(state().leftUsername,'OYUNCU 1');
 f.send({type:'battle-profile-select',side:'right',username:'Second',photoUser:'second'});await until(()=>state().rightPhotoUser==='second');
 f.send({type:'battle-start',duration:5});await until(()=>barState().phase==='running');
 f.send({type:'battle-profile-remove',side:'right'});await until(()=>f.messages.some(m=>m.type==='profileSelectionLocked'));
 assert.equal(state().rightPhotoUser,'second');
 f.send({type:'battle-toggle-pause'});await until(()=>barState().phase==='paused');
 f.send({type:'battle-profile-select',side:'right',username:'Late',photoUser:'late'});
 await until(()=>f.messages.filter(m=>m.type==='profileSelectionLocked').length===2);
 assert.equal(state().rightPhotoUser,'second');assert.deepEqual(barState().gifts,originalGifts);
 f.send({type:'battle-toggle-pause'});await until(()=>barState().phase==='finished','round completion',8000);
 f.send({type:'battle-profile-remove',side:'right'});await until(()=>state().rightPhotoUser==='');
 assert.deepEqual(barState().gifts,originalGifts);
});

test('actual bar config routes validate, persist atomically, recover corrupt data and preserve legacy settings', { timeout: 20000 }, async t => {
    const f = await fixture(t, { '.bar-config.json': '{broken' });
    const bundled = JSON.parse(fs.readFileSync(path.join(root, 'public/assets/gift-images/katalog_tam.json')));
    const served = new Set((await f.get('/api/gift-catalog')).map(gift => String(gift.id)));
    for (const gift of [...bundled, ...catalog]) assert.ok(served.has(String(gift.id)), 'served gift ' + gift.id);
    assert.deepEqual(await f.get('/api/bar-config'), defaults);
    const config = { left: { giftId: '5593' }, right: { giftId: '5269' } };
    const saved = await f.post(config);
    assert.equal(saved.status, 200); assert.deepEqual(await saved.json(), config);
    await until(() => f.latest('barState').state.gifts.left.id === '5593', 'config broadcast');
    const file = path.join(f.dataRoot, '.bar-config.json');
    const bytes = fs.readFileSync(file, 'utf8');
    assert.deepEqual(JSON.parse(bytes), { schema: 1, config });
    for (const invalid of [null, {}, { left: { giftId: '5655' }, right: { giftId: 'fixture-rose' } },
        { left: { giftId: 'unknown' }, right: { giftId: '5269' } }]) {
        assert.equal((await f.post(invalid)).status, 400);
        assert.equal(fs.readFileSync(file, 'utf8'), bytes);
    }
    assert.equal(fs.readFileSync(path.join(f.dataRoot, '.gift-slots.json'), 'utf8'), f.legacy);
    assert.equal(fs.readdirSync(f.dataRoot).some(name => name.endsWith('.tmp')), false);
    await f.stop(); await f.start();
    assert.deepEqual(await f.get('/api/bar-config'), config);
    // A failed rename cannot commit an in-memory setting or leave a temp file.
    fs.unlinkSync(file); fs.mkdirSync(file);
    assert.equal((await f.post(defaults)).status, 500);
    assert.deepEqual(await f.get('/api/bar-config'), config);
    assert.equal(fs.readdirSync(f.dataRoot).some(name => name.endsWith('.tmp')), false);
});

test('normal WS/shared-event entry: profile-independent counts, streak/replay guard, pause, timer/reset and authoritative finish', { timeout: 35000 }, async t => {
    const f = await fixture(t);
    const state = () => f.latest('barState').state;
    const gift = (id, eventId, count, extra = {}) => ({
        user: { displayId: 'audience', nickname: 'Audience' }, giftId: id, eventId,
        giftName: id === '5269' ? 'TikTok' : id === '5593' ? 'Kalp' : 'Gül',
        giftType: 0, repeatCount: count, diamondCount: 9000, ...extra
    });
    const score = async (side, expected) => until(() => state().scores[side] === expected, `${side} count ${expected}`);
    const emit = data => f.emit('gift', data);
    const sync = async () => {
        const n = f.messages.length;
        f.send({ type: 'requestState' });
        await until(() => f.messages.slice(n).some(message => message.type === 'barState'), 'requestState');
    };
    assert.equal(state().phase, 'idle');
    assert.deepEqual(state().scores, { left: 0, right: 0 });
    f.send({ type: 'connect-live', username: 'fixture_host' });
    await until(() => f.requests.some(request => request.path === '/connect'), 'shared fixture connect');
    await until(() => f.latest('status')?.state === 'connected' || /bağlanıldı/i.test(f.latest('status')?.message || ''), 'connected status');
    assert.equal(f.streams.size, 1);
    emit(gift('5655', 'before-start', 8)); await delay(70);
    f.send({ type: 'battle-start', duration: 60 });
    await until(() => state().phase === 'running', 'start without profiles');
    assert.equal(f.latest('battleState').state.leftPhotoUser, '');
    emit(gift('5655', 'before-start', 8)); await delay(70); assert.equal(state().scores.left, 0);
    emit(gift('fixture-rose', 'one', 3)); await score('left', 3);
    assert.equal((await f.get('/api/gift-catalog')).find(g => g.id === '5655').id, '5655');
    emit(gift('5655', 'one', 3)); await delay(70); assert.equal(state().scores.left, 3);
    emit(gift('5655', 'two', 3)); await score('left', 6);
    f.send({ type: 'battle-assign', side: 'left', username: 'NEW PROFILE', photoUser: 'new-profile' });
    await until(() => f.latest('battleState').state.leftPhotoUser === 'new-profile');
    assert.equal(state().scores.left, 6);
    f.send({ type: 'battle-score', side: 'left', value: 999999 });
    f.send({ type: 'quick-score-add', side: 'right', amount: 1000 });
    f.send({ type: 'puanlama-goster', uniqueId: 'rated-profile' });
    f.send({ type: 'puanlama-basla', saniye: 60 });
    f.emit('chat', { user: { displayId: 'voter', nickname: 'Voter' }, comment: '10' });
    emit(gift('unmapped-gift', 'unmapped-selected-sender', 12, { giftName: 'Unmapped gift', user: { displayId: 'new-profile' } }));
    await sync(); assert.deepEqual(state().scores, { left: 6, right: 0 });
    await until(() => f.latest('giftState')?.entries.some(entry => entry.uniqueId === 'new-profile') || f.messages.some(message => message.type === 'gift' && message.uniqueId === 'new-profile'));
    assert.equal(f.latest('battleState').state.leftScore, 999999, 'selected sender cannot auto-credit an unmapped gift');
    f.send({ type: 'battle-toggle-pause' }); await until(() => state().phase === 'paused');
    const remaining = state().remainingMs;
    emit(gift('5655', 'combo-progress', 2, { giftType: 1, repeatEnd: false, groupId: 'series' }));
    await delay(60); assert.equal(state().scores.left, 6);
    emit(gift('5655', 'combo-final', 4, { giftType: 1, repeatEnd: true, groupId: 'series' })); await score('left', 10);
    emit(gift('fixture-rose', 'combo-new-terminal-id', 4, { giftType: 1, repeatEnd: true, groupId: 'series' }));
    emit(gift('5655', 'combo-new-terminal-id', 4));
    await delay(60); assert.equal(state().scores.left, 10);
    emit(gift('5269', undefined, 2, { group_id: 'group-only', user: { uniqueId: 'only-id' } })); await score('right', 2);
    emit(gift('5269', undefined, 2, { group_id: 'group-only', user: { uniqueId: 'only-id' } }));
    emit(gift('5269', undefined, 1, { timestamp: '1700000000001' })); await score('right', 3);
    emit(gift('5269', undefined, 1, { timestamp: '1700000000001' }));
    emit(gift('5269', undefined, 1, { timestamp: '1700000000002' })); await score('right', 4);
    emit(gift('5655', 'invalid-count', -3)); await delay(40); assert.equal(state().scores.left, 10);
    emit(gift('5655', 'invalid-count', 1)); await score('left', 11);
    emit(gift('5655', 'anonymous-event', 1, { user: {} })); await score('left', 12);
    await delay(1100); assert.equal(state().remainingMs, remaining);
    f.send({ type: 'battle-reset-timer', duration: 5 });
    await until(() => state().remainingMs === 5000 && state().duration === 5);
    assert.equal(state().phase, 'paused'); assert.deepEqual(state().scores, { left: 12, right: 4 });
    emit(gift('5655', 'one', 3)); await delay(40); assert.equal(state().scores.left, 12);
    const originalGifts = structuredClone(state().gifts);
    f.send({ type: 'bar-reset-scores' }); await score('left', 0); await score('right', 0);
    assert.deepEqual(state().gifts, originalGifts); assert.equal(state().phase, 'paused');
    emit(gift('5655', 'one', 3)); await delay(40); assert.equal(state().scores.left, 0);
    emit(gift('5655', 'after-score-reset', 2)); await score('left', 2);
    emit(gift('5269', 'right-wins', 5)); await score('right', 5);
    // Reconnect the actual shared client; channel receipts survive it.
    const connections = f.requests.filter(request => request.path === '/connect').length;
    f.send({ type: 'connect-live', username: 'fixture_host' });
    await until(() => f.requests.filter(request => request.path === '/connect').length > connections);
    await until(() => f.streams.size === 1);
    emit(gift('5269', 'right-wins', 5)); await delay(70); assert.equal(state().scores.right, 5);
    f.send({ type: 'battle-start', duration: 5 });
    await until(() => state().phase === 'running');
    assert.deepEqual(state().scores, { left: 2, right: 5 });
    f.send({ type: 'battle-reset-timer', duration: 5 });
    await until(() => state().remainingMs === 5000);
    assert.equal(state().phase, 'running');
    assert.deepEqual(state().scores, { left: 2, right: 5 });
    f.send({ type: 'battle-score', side: 'left', value: 999999 });
    await until(() => f.latest('battleState').state.leftScore === 999999);
    await until(() => state().remainingMs === 4000, 'tick broadcasts bar time');
    await until(() => state().phase === 'finished', 'timer finish');
    const finished = f.latest('battleFinished');
    assert.equal(finished.sonuc, 'right');
    assert.deepEqual([finished.leftScore, finished.rightScore], [2, 5]);
    assert.equal(f.messages.filter(message => message.type === 'battleFinished').length, 1);
    assert.deepEqual(state().scores, { left: 0, right: 0 });
    assert.deepEqual(state().result.scores, { left: 2, right: 5 });
    const finishedIndex = f.messages.indexOf(finished);
    assert.ok(f.messages.slice(finishedIndex + 1).some(message => message.type === 'barState' && message.state.phase === 'finished' && message.state.scores.right === 0));
    assert.equal(f.latest('battleState').state.rightTally.length, 1);
    f.send({ type: 'battle-reset-timer' }); await until(() => state().phase === 'idle');
    assert.deepEqual(state().gifts, originalGifts);
    f.send({ type: 'battle-assign', side: 'left', username: 'Next', photoUser: 'next' });
    f.send({ type: 'battle-start', duration: 60 }); await until(() => state().phase === 'running');
    emit(gift('5269', 'right-wins', 5)); await delay(50); assert.equal(state().scores.right, 0);
    emit(gift('5655', 'genuinely-new-round', 2)); await score('left', 2);
    await delay(3100); // The old result cleanup must not overwrite the new round.
    assert.equal(state().phase, 'running'); assert.equal(state().scores.left, 2);
    assert.equal(f.latest('battleState').state.leftPhotoUser, 'next');
    assert.ok(f.requests.every(request => ['/connect', '/events'].includes(request.path)));
    assert.equal(f.streams.size, 1);
});
