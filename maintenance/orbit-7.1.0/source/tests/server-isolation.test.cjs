'use strict';

// Actual server, isolated user-data directory, synthetic QA packets only.
// Never call connect, avatar/image proxies, or any launcher/account endpoint.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');
const net = require('node:net');
const { spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const { setTimeout: delay } = require('node:timers/promises');
const WebSocket = require('ws');

const appRoot = path.resolve(__dirname, '..');
const defaultIds = ['5655'];
const fixtureUser = { id: '123456789', uniqueId: 'isolation.fixture',
  nickname: 'SYNTHETIC_PRIVATE_NAME', profilePictureUrl: 'https://example.invalid/SYNTHETIC_PRIVATE_AVATAR' };
const gift = (id, fields = {}) => ({ common: { msgId: id }, user: { ...fixtureUser },
  giftId: 5655, giftType: 0, repeatCount: 1, ...fields });
const slotCounts = snapshot => snapshot.slots.map(row => row.count);

test('standalone preview serves the full bundled background library and static posters', {timeout:15000},async()=>{
  await sandbox(async server=>{
    await server.start();
    const response=await server.request('/api/backgrounds');assert.equal(response.status,200);
    const files=fs.readdirSync(path.join(appRoot,'public/background-library')).filter(f=>/\.mp4$/i.test(f));
    assert.equal(response.body.length,files.length);assert.ok(response.body.length>=67);
    for(const item of response.body){
      assert.ok(item.src.startsWith('/shared-backgrounds/'));
      const poster=await server.request(item.poster);assert.equal(poster.status,200,item.name);
      assert.match(poster.headers['content-type'],/image\/jpeg/);assert.ok(Number(poster.headers['content-length'])>500);
    }
    for(let i=1;i<=4;i++)assert.equal((await server.request('/background-previews/orbit-'+i+'.jpg')).status,200);
    const video=await server.request(response.body.at(-1).src,{headers:{Range:'bytes=0-31'}});
    assert.equal(video.status,206);assert.equal(video.headers['content-length'],'32');
  });
});

async function until(probe, description, timeout = 4000) {
  const deadline = Date.now() + timeout;
  do {
    const result = probe();
    if (result) return result;
    await delay(10);
  } while (Date.now() < deadline);
  throw new Error('Timed out: ' + description);
}

async function freePort() {
  const reservation = net.createServer();
  await new Promise((resolve, reject) => {
    reservation.once('error', reject);
    reservation.listen(0, '127.0.0.1', resolve);
  });
  const port = reservation.address().port;
  await new Promise((resolve, reject) => reservation.close(error => error ? reject(error) : resolve()));
  return port;
}

function publicDisplay(snapshot) {
  assert.deepEqual(Object.keys(snapshot).sort(), ['recent', 'revision', 'schemaVersion', 'slots']);
  assert.equal(snapshot.schemaVersion, 1);
  assert.ok(snapshot.slots.length >= 1 && snapshot.slots.length <= 4);
  for (const [slot, row] of snapshot.slots.entries()) {
    assert.deepEqual(Object.keys(row).sort(), ['coins', 'count', 'id', 'image', 'name', 'slot']);
    assert.equal(row.slot, slot);
  }
  for (const row of snapshot.recent) {
    assert.deepEqual(Object.keys(row).sort(), ['at', 'count', 'giftId', 'id']);
    assert.match(row.id, /^[a-f0-9-]{36}$/);
  }
  const text = JSON.stringify(snapshot);
  for (const value of [fixtureUser.uniqueId, fixtureUser.nickname, fixtureUser.profilePictureUrl, fixtureUser.id])
    assert.ok(!text.includes(value), 'gift display leaked synthetic sender identity');
}

async function sandbox(work) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'orbit-server-isolation-'));
  const token = randomBytes(32).toString('hex');
  const resources = new Set();
  let running, base;
  const harness = {
    root,
    file: path.join(root, 'gift-display-v1.json'),
    get origin() { return base; },
    get headers() { return { Origin: base, 'X-Orbit-QA': token }; },
    async start() {
      assert.equal(running, undefined, 'stop the previous child before restarting');
      base = 'http://127.0.0.1:' + await freePort();
      // Allowlist system variables rather than inheriting launcher credentials,
      // account environment, NODE_OPTIONS, or an existing shared LIVE session.
      const env = {};
      for (const name of ['SystemRoot', 'WINDIR', 'PATH', 'PATHEXT', 'TEMP', 'TMP'])
        if (process.env[name] !== undefined) env[name] = process.env[name];
      Object.assign(env, { PORT: new URL(base).port, ORBIT_USER_DATA: root,
        ORBIT_QA: '1', ORBIT_QA_TOKEN: token, NODE_ENV: 'test' });
      const child = spawn(process.execPath, [path.join(appRoot, 'server.js')], {
        cwd: appRoot, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
      });
      const run = { child, output: '', ended: false, error: null };
      running = run;
      for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => {
        run.output = (run.output + chunk.toString()).slice(-16000);
      });
      child.on('error', error => { run.error = error; run.ended = true; });
      child.on('exit', () => { run.ended = true; });
      await until(() => {
        if (run.ended) throw new Error('Server failed to start: ' + (run.error?.message || run.output));
        return run.output.includes('MNG Orbit: ');
      }, 'server listening on random loopback port', 10000);
      const health = await harness.request('/api/health');
      assert.equal(health.status, 200);
      assert.equal(health.body.ok, true);
      assert.equal(health.body.connected, false);
      assert.equal(health.body.activeUsername, '');
    },
    async stop() {
      for (const cleanup of resources) cleanup();
      resources.clear();
      const run = running;
      if (!run) return;
      try {
        if (!run.ended) {
          run.child.kill('SIGTERM');
          try { await until(() => run.ended, 'server exit', 3000); }
          catch {
            run.child.kill('SIGKILL');
            await until(() => run.ended, 'forced server exit', 3000);
          }
        }
      } finally {
        run.child.stdout.destroy();
        run.child.stderr.destroy();
        running = undefined;
      }
    },
    request(route, { method = 'GET', body, headers = {} } = {}) {
      return new Promise((resolve, reject) => {
        const text = body === undefined ? undefined : JSON.stringify(body);
        const req = http.request(new URL(route, base), { method, agent: false,
          headers: { ...(text === undefined ? {} : { 'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(text) }), ...headers } }, res => {
          let data = '';
          res.setEncoding('utf8');
          res.on('data', chunk => { data += chunk; });
          res.on('error', reject);
          res.on('end', () => {
            let parsed = data;
            try { parsed = JSON.parse(data); } catch {}
            resolve({ status: res.statusCode, headers: res.headers, body: parsed });
          });
        });
        req.setTimeout(3000, () => req.destroy(new Error('Loopback HTTP timeout')));
        req.on('error', reject);
        req.end(text);
      });
    },
    async qa(kind, payload, extra = {}) {
      const response = await harness.request('/api/qa/event', {
        method: 'POST', headers: harness.headers, body: { kind, payload, ...extra },
      });
      assert.equal(response.status, 200, JSON.stringify(response.body));
      assert.equal(response.body.ok, true);
      return response;
    },
    async snapshot() {
      const response = await harness.request('/api/orbit-gifts');
      assert.equal(response.status, 200);
      assert.match(response.headers['cache-control'], /no-store/);
      publicDisplay(response.body);
      return response.body;
    },
    async socket(role = 'game') {
      const ws = new WebSocket(base.replace('http:', 'ws:') + (role ? '/?role=' + role : '/'), { origin: base });
      resources.add(() => ws.terminate());
      const messages = [];
      let error;
      ws.on('message', data => {
        try { messages.push(JSON.parse(data.toString())); }
        catch (cause) { error = cause; }
      });
      ws.on('error', cause => { error = cause; });
      await until(() => {
        if (error) throw error;
        return ws.readyState === WebSocket.OPEN && messages.some(row => row.type === 'winner');
      }, 'WebSocket initial state');
      return {
        ws, messages,
        send: message => ws.send(JSON.stringify(message)),
        wait: predicate => until(() => {
          if (error) throw error;
          return messages.find(predicate);
        }, 'WebSocket message'),
        // Ping/pong is an ordered transport barrier: earlier sends/broadcasts
        // have been processed before absence assertions, with no fixed sleeps.
        barrier: () => new Promise((resolve, reject) => {
          const nonce = randomBytes(8);
          const timer = setTimeout(() => { ws.off('pong', pong); reject(new Error('WebSocket barrier timeout')); }, 3000);
          function pong(data) {
            if (!data.equals(nonce)) return;
            clearTimeout(timer);
            ws.off('pong', pong);
            resolve();
          }
          ws.on('pong', pong);
          ws.ping(nonce);
        }),
      };
    },
    async sse() {
      const frames = [];
      let error, buffer = '';
      const req = http.get(new URL('/api/orbit-gifts/events', base), { agent: false });
      resources.add(() => req.destroy());
      req.on('error', cause => { error = cause; });
      await new Promise((resolve, reject) => {
        req.once('error', reject);
        const timer = setTimeout(() => { req.destroy(); reject(new Error('SSE connection timeout')); }, 3000);
        req.once('response', res => {
          clearTimeout(timer);
          try {
            assert.equal(res.statusCode, 200);
            assert.match(res.headers['content-type'], /^text\/event-stream/);
          } catch (cause) { res.destroy(); reject(cause); return; }
          resources.add(() => res.destroy());
          res.setEncoding('utf8');
          res.on('error', cause => { error = cause; });
          res.on('data', chunk => {
            buffer += chunk;
            let end;
            while ((end = buffer.indexOf('\n\n')) >= 0) {
              const frame = buffer.slice(0, end);
              buffer = buffer.slice(end + 2);
              if (frame.startsWith('data: ')) {
                try { frames.push(JSON.parse(frame.slice(6))); } catch (cause) { error = cause; }
              }
            }
          });
          resolve();
        });
      });
      const wait = predicate => until(() => {
        if (error) throw error;
        return frames.find(predicate);
      }, 'SSE gift snapshot');
      await wait(() => true);
      return { frames, wait };
    },
  };
  try { await work(harness); }
  finally {
    try { await harness.stop(); }
    finally {
      // This is the exact mkdtemp directory owned by this test, never a
      // workspace, production data directory, or a computed external target.
      assert.equal(path.dirname(path.resolve(root)), path.resolve(os.tmpdir()));
      assert.ok(path.basename(root).startsWith('orbit-server-isolation-'));
      fs.rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 25 });
    }
  }
}

test('QA mutation requires both same-origin loopback Origin and the random QA token', { timeout: 20000 }, async () => {
  await sandbox(async server => {
    await server.start();
    const before = await server.snapshot();
    const body = { kind: 'gift', payload: gift('auth-only') };
    const allowed = server.headers;
    for (const headers of [ {}, { Origin: server.origin }, { 'X-Orbit-QA': allowed['X-Orbit-QA'] },
      { ...allowed, Origin: 'http://example.invalid' }, { ...allowed, Origin: 'null' },
      { ...allowed, 'X-Orbit-QA': randomBytes(32).toString('hex') } ]) {
      const response = await server.request('/api/qa/event', { method: 'POST', headers, body });
      assert.equal(response.status, 403);
    }
    assert.deepEqual(await server.snapshot(), before);
    assert.equal((await server.request('/api/qa/event', { method: 'POST', headers: allowed,
      body: { kind: 'unsupported', payload: {} } })).status, 400);
    await server.qa('gift', body.payload);
    assert.deepEqual(slotCounts(await server.snapshot()), [1]);
  });
});

test('only the first game socket owns simulation writes; second game and display sockets are readers', { timeout: 20000 }, async () => {
  await sandbox(async server => {
    await server.start();
    const owner = await server.socket();
    const second = await server.socket();
    const display = await server.socket('');
    assert.deepEqual(owner.messages.find(row => row.type === 'simulation-owner'), { type: 'simulation-owner', active: true });
    assert.deepEqual(second.messages.find(row => row.type === 'simulation-owner'), { type: 'simulation-owner', active: false });
    assert.ok(!display.messages.some(row => row.type === 'simulation-owner'));
    for (const reader of [second, display]) {
      reader.send({ type: 'leaderboard', entries: [{ id: 'READER_INJECTION', mass: 999 }] });
      reader.send({ type: 'winner', winner: { id: 'READER_INJECTION', count: 999 } });
      await reader.barrier();
    }
    owner.send({ type: 'leaderboard', entries: [{ id: 'owner-fixture', nickname: 'Owner fixture', mass: 7 }] });
    for (const socket of [owner, second, display]) {
      await socket.wait(row => row.type === 'leaderboard' && row.entries[0]?.id === 'owner-fixture');
      await socket.barrier();
      assert.ok(!JSON.stringify(socket.messages).includes('READER_INJECTION'));
    }
    const newcomer = await server.socket('');
    assert.equal(newcomer.messages.find(row => row.type === 'leaderboard').entries[0].id, 'owner-fixture');
    assert.equal(newcomer.messages.find(row => row.type === 'winner').winner, null);
    assert.equal((await server.request('/api/health')).body.connected, false);
  });
});

test('gift GET/SSE stays display-only; combos, deltas, four-slot configuration and replay protection survive restart/reset', { timeout: 30000 }, async () => {
  await sandbox(async server => {
    await server.start();
    const owner = await server.socket();
    const reader = await server.socket();
    const stream = await server.sse();
    assert.deepEqual(stream.frames[0], await server.snapshot());
    assert.deepEqual(stream.frames[0].slots.map(row => row.id), defaultIds);
    assert.equal(stream.frames[0].slots[0].name, 'Gül');
    assert.equal(stream.frames[0].slots[0].coins, 1);
    // Four slots are an explicit manual configuration, never the startup default.
    const expanded = await server.request('/api/orbit-gifts/config', {
      method: 'POST', headers: server.headers,
      body: { slots: ['5655', '5319', '5658', '5303'] },
    });
    assert.equal(expanded.status, 200);
    assert.deepEqual(slotCounts(expanded.body), [0, 0, 0, 0]);
    await server.qa('gift', gift('one'));
    const once = await server.snapshot();
    await server.qa('gift', gift('one'));
    assert.deepEqual(await server.snapshot(), once);
    const combo = (id, count, end = false) => gift(id, {
      giftType: 1, groupId: 'SYNTHETIC_PRIVATE_COMBO', repeatCount: count, repeatEnd: end,
    });
    await server.qa('gift', combo('combo', 1));
    await server.qa('gift', combo('combo', 4));
    await server.qa('gift', combo('combo-final', 4, true));
    await server.qa('gift', gift('second-real-id'));
    for (const [eventId, repeatCount] of [['owner-delta-a', 2], ['owner-delta-b', 3], ['owner-delta-a', 2]])
      await server.qa('gift', gift('same-source', { eventId, repeatCount, giftType: 1,
        groupId: 'owner-combo' }), { isDelta: true });
    await server.qa('gift', gift('beads', { giftId: 5319, repeatCount: 3 }));
    await server.qa('gift', gift('tea', { giftId: 5303, repeatCount: 2 }));
    await server.qa('gift', gift('client-preview', { isTest: true, repeatCount: 100 }));
    const counted = await server.snapshot();
    assert.deepEqual(slotCounts(counted), [11, 3, 0, 2]);
    const pushed = await stream.wait(row => row.revision === counted.revision);
    assert.deepEqual(pushed, counted);
    for (const frame of stream.frames) publicDisplay(frame);
    for (const socket of [owner, reader]) {
      await socket.barrier();
      assert.ok(!socket.messages.some(row => row.type === 'orbit-event' || row.player || row.gift));
      assert.ok(!socket.messages.some(row => /gift/i.test(row.type) || row.giftId || row.giftName));
      assert.ok(!JSON.stringify(socket.messages).includes(fixtureUser.uniqueId));
    }
    for (const slots of [[], ['5655', '5269', '5319', '5658', '5303'], ['5269', '5269', '5658', '5303'],
      ['0', ...defaultIds.slice(1)]])
      assert.equal((await server.request('/api/orbit-gifts/config', { method: 'POST',
        headers: server.headers, body: { slots } })).status, 400);
    assert.deepEqual(await server.snapshot(), counted);
    const selection = ['5655', '5269', '5658', '5303'];
    const configured = await server.request('/api/orbit-gifts/config', {
      method: 'POST', headers: server.headers, body: { slots: selection },
    });
    assert.equal(configured.status, 200);
    assert.deepEqual(configured.body.slots.map(row => row.id), selection);
    assert.deepEqual(slotCounts(configured.body), [11, 0, 0, 2]);
    await server.stop();
    await server.start();
    assert.deepEqual(await server.snapshot(), configured.body);
    await server.qa('gift', gift('one'));
    await server.qa('gift', combo('different-final-id', 4, true));
    await server.qa('gift', gift('same-source', { eventId: 'owner-delta-b', repeatCount: 3 }), { isDelta: true });
    assert.deepEqual(slotCounts(await server.snapshot()), [11, 0, 0, 2]);
    const reset = await server.request('/api/orbit-gifts/reset', { method: 'POST', headers: server.headers, body: {} });
    assert.equal(reset.status, 200);
    assert.deepEqual(slotCounts(reset.body), [0, 0, 0, 0]);
    assert.deepEqual(reset.body.slots.map(row => row.id), selection);
    await server.qa('gift', gift('one'));
    await server.qa('gift', combo('late-final-after-reset', 4, true));
    await server.qa('gift', combo('fresh-increment', 6));
    assert.deepEqual(slotCounts(await server.snapshot()), [2, 0, 0, 0]);
  });
});

test('QA like/follow/chat reaches the normal live adapter with normalized counts and duplicate suppression', { timeout: 20000 }, async () => {
  await sandbox(async server => {
    await server.start();
    const game = await server.socket();
    const before = await server.snapshot();
    const like = { user: { ...fixtureUser }, like_count: 3, totalLikeCount: 900,
      common: { msg_id: 'like-one' } };
    await server.qa('like', like);
    await server.qa('like', like);
    await server.qa('like', { ...like, like_count: 2, common: { msg_id: 'like-two' } });
    await server.qa('like', { ...like, like_count: 0, common: { msg_id: 'invalid-like' } });
    await server.qa('follow', { user: { ...fixtureUser }, common: { msgId: 'follow-one' } });
    await server.qa('follow', { user: { ...fixtureUser }, common: { msgId: 'follow-second-delivery' } });
    const chat = { user: { ...fixtureUser }, comment: 'synthetic hello', common: { msgId: 'chat-one' } };
    await server.qa('chat', chat);
    await server.qa('chat', chat);
    await game.barrier();
    const events = game.messages.filter(row => row.type === 'orbit-event');
    assert.deepEqual(events.map(row => row.event), ['like', 'like', 'follow', 'chat']);
    assert.deepEqual(events.filter(row => row.event === 'like').map(row => row.count), [3, 2]);
    assert.equal(events.at(-1).text, 'synthetic hello');
    for (const event of events) {
      assert.equal(event.player.id, fixtureUser.uniqueId);
      assert.match(event.eventId, /^[a-f0-9]{64}$/);
      assert.ok(Number.isSafeInteger(event.issuedAtMs));
    }
    assert.deepEqual(await server.snapshot(), before);
    assert.equal((await server.request('/api/health')).body.connected, false);
  });
});

test('gift write errors and corrupt-store restart leave the game alive and produce no gift game effect', { timeout: 25000 }, async () => {
  await sandbox(async server => {
    await server.start();
    const game = await server.socket();
    await server.qa('gift', gift('before-damage'));
    const backup = fs.readFileSync(server.file + '.bak', 'utf8');
    fs.writeFileSync(server.file, '{synthetic-corrupt-store');
    await server.qa('gift', gift('write-must-fail'));
    const error = await game.wait(row => row.type === 'gift-display-error');
    assert.deepEqual(Object.keys(error).sort(), ['message', 'type']);
    assert.equal(typeof error.message, 'string');
    assert.ok(!JSON.stringify(error).includes(fixtureUser.uniqueId));
    await game.barrier();
    assert.ok(!game.messages.some(row => row.type === 'orbit-event' || row.player));
    assert.equal(fs.readFileSync(server.file, 'utf8'), '{synthetic-corrupt-store');
    assert.equal(fs.readFileSync(server.file + '.bak', 'utf8'), backup);
    assert.equal((await server.request('/api/health')).status, 200);
    await server.stop();
    await server.start();
    assert.equal((await server.request('/')).status, 200);
    for (const route of ['/api/orbit-gifts', '/api/orbit-gifts/events']) {
      const response = await server.request(route);
      assert.equal(response.status, 503);
      assert.equal(typeof response.body.error, 'string');
    }
    for (const route of ['/api/orbit-gifts/config', '/api/orbit-gifts/reset'])
      assert.equal((await server.request(route, { method: 'POST', headers: server.headers,
        body: { slots: defaultIds } })).status, 503);
    const restartedGame = await server.socket();
    assert.equal(restartedGame.messages.find(row => row.type === 'simulation-owner').active, true);
    await server.qa('gift', gift('disabled-counter'));
    await server.qa('chat', { user: { ...fixtureUser }, comment: 'game still running', common: { msgId: 'alive' } });
    await restartedGame.wait(row => row.type === 'orbit-event' && row.event === 'chat');
    await restartedGame.barrier();
    assert.deepEqual(restartedGame.messages.filter(row => row.type === 'orbit-event').map(row => row.event), ['chat']);
    assert.equal(fs.readFileSync(server.file, 'utf8'), '{synthetic-corrupt-store');
    assert.equal(fs.readFileSync(server.file + '.bak', 'utf8'), backup);
  });
});
