import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { EventEmitter, once } from 'node:events';
import { createRequire, registerHooks } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const { createOverlayBridge } = require('../tools/runtime/lib/overlay-bridge.cjs');
const relayURL = new URL('../../../work/tikmng-winter-20261217/overlay-relay.js', import.meta.url);
// Reuse installed test dependencies; the server working copy has no node_modules.
const serverDependencies = createRequire(new URL('../../../work/hapisten-kac-021/package.json', import.meta.url));
const express = serverDependencies('express');
const { WebSocket } = serverDependencies('ws');
const hooks = registerHooks({ resolve(specifier, context, next) {
  if (context.parentURL === relayURL.href && ['express', 'ws'].includes(specifier)) {
    const dependency = pathToFileURL(serverDependencies.resolve(specifier));
    return next(specifier === 'ws' ? new URL('./wrapper.mjs', dependency).href : dependency.href, context);
  }
  return next(specifier, context);
} });
let registerOverlayRelay;
try { ({ registerOverlayRelay } = await import(relayURL.href)); }
finally { hooks.deregister(); }
const turn = () => new Promise(resolve => setImmediate(resolve));
const settle = async () => { for (let i = 0; i < 12; i++) await Promise.resolve(); };

test('characterization: Turnuva HTTPS SSE is cut at 15/30 minutes; resubscription delivers fresh HD/gift state', { timeout: 5000 }, async t => {
  const app = express();
  const relay = registerOverlayRelay(app, { secret: Buffer.alloc(32, 1), authorize: () => 'fixture-owner' });
  const server = http.createServer(app);
  relay.attach(server);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const origin = 'http://127.0.0.1:' + server.address().port;
  const clients = new Set();
  let publisher;
  t.after(async () => {
    t.mock.timers.reset();
    for (const client of clients) client.destroy();
    publisher?.terminate();
    await relay.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  });
  const sessionResponse = await fetch(origin + '/api/overlay/session', { method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ licenseCode: 'fixture-license', deviceId: 'fixture-device', installationId: 'fixture-install', channel: 'fixture-host' }) });
  assert.equal(sessionResponse.status, 200);
  const session = await sessionResponse.json();
  publisher = new WebSocket(origin.replace('http:', 'ws:') + '/api/overlay/bridge', {
    headers: { Authorization: 'Bearer ' + session.ticket },
  });
  publisher.on('error', () => {});
  await once(publisher, 'open');
  const queued = [], waiters = [];
  publisher.on('message', raw => {
    const frame = JSON.parse(raw);
    if (frame.type !== 'request') return;
    const resolve = waiters.shift();
    if (resolve) resolve(frame); else queued.push(frame);
  });
  const nextRequest = () => queued.length ? Promise.resolve(queued.shift()) : new Promise(resolve => waiters.push(resolve));
  const send = frame => publisher.send(JSON.stringify(frame));
  const path = session.path + '/widget/state?type=post-vs&view=tournament-gifts&transport=events';
  let response, responseClosed, requestFrame, body = '', sequence = 0;
  async function subscribe() {
    const incoming = nextRequest();
    const client = http.get(origin + path);
    clients.add(client);
    client.on('error', () => {});
    client.once('close', () => clients.delete(client));
    const received = once(client, 'response');
    requestFrame = await incoming;
    assert.equal(new URL(requestFrame.path, origin).searchParams.get('transport'), 'events');
    send({ type: 'headers', id: requestFrame.id, status: 200, headers: { 'content-type': 'text/event-stream' } });
    [response] = await received;
    response.on('error', () => {});
    responseClosed = new Promise(resolve => response.once('close', resolve));
    response.on('data', chunk => { body += chunk; });
    assert.match(response.headers['cache-control'], /no-store/);
  }
  async function publish() {
    const state = { phase: 'fighting', giftBar: { left: ++sequence },
      portrait: '/widget/gift-assets/postvs-' + sequence.toString(16).padStart(64, '0') + '.png', avatarWidth: 512 };
    const bytes = Buffer.from('data: ' + JSON.stringify(state) + '\n\n');
    send({ type: 'chunk', id: requestFrame.id, data: bytes.toString('base64') });
    // Wait for native HTTP/WS delivery before advancing the deadline clock.
    for (let i = 0; !body.includes('"left":' + sequence + ',') && !body.includes('"left":' + sequence + '}'); i++) {
      assert.ok(i < 100, 'live snapshot reaches the browser response');
      await turn();
    }
    return state;
  }
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await subscribe();
  const cutoffs = [];
  for (let elapsed = 0; elapsed < 31 * 60_000; elapsed += 15_000) {
    const state = await publish();
    assert.ok(body.includes(state.portrait), 'new photo identity is not cached out of live state');
    t.mock.timers.tick(15_000);
    await turn(); await turn();
    if (response.destroyed) {
      await responseClosed;
      cutoffs.push(elapsed + 15_000);
      await subscribe();
    }
  }
  // This characterizes a demonstrated server issue, not a healthy long-run gate.
  // Replace this expectation with no cutoffs after the parent fixes SSE routing.
  assert.deepEqual(cutoffs, [15 * 60_000, 30 * 60_000]);
  assert.equal(sequence, 124);
});

test('publisher renews its one-hour session early and keeps the same HTTPS URL and one socket', { timeout: 5000 }, async t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 10_000 });
  const sockets = [], statuses = [];
  let sessions = 0;
  class Socket extends EventEmitter {
    readyState = 0;
    bufferedAmount = 0;
    constructor() {
      super(); sockets.push(this);
      assert.equal(sockets.filter(socket => socket.readyState !== 3).length, 1);
      queueMicrotask(() => { this.readyState = 1; this.emit('open'); });
    }
    ping() { this.emit('pong'); }
    close() { this.readyState = 3; this.emit('close'); }
    terminate() { this.close(); }
  }
  const bridge = createOverlayBridge({ store: new Map(), namespace: 'turnuva', port: 32123,
    accessKey: 'fixture-local-key', serverURL: 'https://relay.invalid', WebSocketImpl: Socket,
    getCredentials: () => ({ licenseCode: 'fixture-license', deviceId: 'fixture-device' }),
    fetchImpl: async () => {
      sessions++;
      return Response.json({ token: 't'.repeat(43), ticket: 'fixture-ticket',
        expiresAt: Date.now() + 3600_000, path: '/overlays/' + 't'.repeat(43), protocolVersion: 1 });
    }, onStatus: state => statuses.push(state.status),
  });
  t.after(() => { bridge.close(); t.mock.timers.reset(); });
  bridge.start('fixture-host');
  await settle();
  const local = 'http://127.0.0.1:32123/widget/view/post-vs?view=tournament';
  const originalURL = bridge.urlFor(local);
  assert.equal(bridge.status().status, 'connected');
  for (let minute = 0; minute < 61; minute++) {
    t.mock.timers.tick(60_000); await settle();
    assert.equal(bridge.status().status, 'connected');
    assert.equal(bridge.urlFor(local), originalURL);
  }
  assert.equal(sessions, 2);
  assert.equal(sockets.length, 2);
  assert.equal(sockets[0].readyState, 3);
  assert.equal(statuses.filter(status => status === 'connected').length, 2);
  bridge.close();
  assert.ok(sockets.every(socket => socket.readyState === 3));
});
