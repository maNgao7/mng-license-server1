import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
// Use the shipped bridge and its real dependencies, including cinematic-assets.cjs.
const { createOverlayBridge, allowedPath } = require('../tools/runtime/lib/overlay-bridge.cjs');
const relayOrigin = 'https://relay.invalid';
const localOrigin = 'http://127.0.0.1:32123';
const token = 't'.repeat(43);
const channel = 'fixture_host';
const accessKey = 'fixture-local-key';

test('installation scope still requires licensed credentials and keeps the same HTTPS link after restart', { timeout: 5000 }, async t => {
  const store = new Map([['overlay_installation_v1', 'a'.repeat(32)]]);
  const sessions = [];
  let credentials = {}, approved = false, sockets = 0, notify;
  class Socket extends EventEmitter {
    constructor(url, options) {
      super();
      sockets++;
      assert.equal(url, 'wss://relay.invalid/api/overlay/bridge');
      assert.equal(options.headers.Authorization, 'Bearer fixture-ticket');
      queueMicrotask(() => { this.readyState = 1; this.emit('open'); });
    }
    close() { this.readyState = 3; this.emit('close'); }
  }
  const options = {
    store, namespace: 'post-vs', serverURL: relayOrigin, port: 32123, accessKey,
    getCredentials: async () => credentials,
    WebSocketImpl: Socket,
    fetchImpl: async (url, request) => {
      assert.equal(url, relayOrigin + '/api/overlay/session');
      sessions.push(JSON.parse(request.body));
      if (!approved) return new Response('License denied', { status: 403 });
      return Response.json({ token, ticket: 'fixture-ticket', expiresAt: Date.now() + 3600000,
        path: '/overlays/' + token, protocolVersion: 1 });
    },
    onStatus: state => notify?.(state),
  };
  const bridge = createOverlayBridge(options);
  t.after(() => bridge.close());
  async function start(publisher, status) {
    const ready = new Promise(resolve => { notify = state => { if (state.status === status) resolve(); }; });
    publisher.start('post-vs');
    await ready;
    notify = null;
  }
  const local = localOrigin + '/widget/view/post-vs?key=private&channel=untrusted';
  await start(bridge, 'license-required');
  assert.equal(sessions.length, 0);
  assert.equal(sockets, 0);
  assert.equal(bridge.urlFor(local), '');
  credentials = { licenseCode: 'fixture-license', deviceId: 'fixture-device' };
  await start(bridge, 'license-required');
  assert.equal(sessions.length, 1);
  assert.equal(sockets, 0);
  assert.equal(bridge.urlFor(local), '');
  approved = true;
  await start(bridge, 'connected');
  const address = relayOrigin + '/overlays/' + token + '/widget/view/post-vs';
  assert.equal(bridge.urlFor(local), address);
  bridge.start('post-vs');
  assert.equal(sessions.length, 2);
  assert.equal(sockets, 1);
  bridge.close();
  const reopened = createOverlayBridge(options);
  t.after(() => reopened.close());
  await start(reopened, 'connected');
  assert.equal(reopened.urlFor(local), address);
  assert.ok(sessions.every(session => JSON.stringify(session) === JSON.stringify({
    ...credentials, installationId: 'a'.repeat(32) + '_post-vs', channel: 'post-vs',
  })));
  assert.equal(reopened.urlFor(localOrigin + '/api/live/player'), '');
});

async function connectedBridge(t, assets = new Map()) {
  const fetches = [];
  let opened;
  const connected = new Promise(resolve => { opened = resolve; });
  class FakeWebSocket extends EventEmitter {
    constructor(url, options) {
      super();
      assert.equal(url, 'wss://relay.invalid/api/overlay/bridge');
      assert.equal(options.headers.Authorization, 'Bearer fixture-ticket');
      this.readyState = 0;
      this.bufferedAmount = 0;
      this.frames = [];
      queueMicrotask(() => {
        this.readyState = 1;
        this.emit('open');
        opened(this);
      });
    }
    send(raw) {
      const frame = JSON.parse(raw);
      this.frames.push(frame);
      this.emit('sent', frame);
    }
    request(id, path) {
      const result = new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          this.off('sent', onFrame);
          reject(new Error(`Bridge did not finish request ${id}: ${path}`));
        }, 1000);
        const onFrame = frame => {
          if (frame.id !== id || !['end', 'error'].includes(frame.type)) return;
          clearTimeout(timer);
          this.off('sent', onFrame);
          resolve(this.frames.filter(item => item.id === id));
        };
        this.on('sent', onFrame);
      });
      this.emit('message', Buffer.from(JSON.stringify({ type: 'request', id, method: 'GET', path })));
      return result;
    }
    ping() { this.emit('pong'); }
    close() { this.readyState = 3; this.emit('close'); }
    terminate() { this.close(); }
  }
  // Both the session server and local asset server are in-memory fetch handlers.
  // No HTTP listener, browser, real credentials or global fetch is used.
  const fetchImpl = async (input, options) => {
    const url = new URL(input);
    if (url.origin === relayOrigin) {
      assert.equal(url.pathname, '/api/overlay/session');
      assert.equal(options.method, 'POST');
      assert.equal(JSON.parse(options.body).channel, channel);
      return Response.json({ token, ticket: 'fixture-ticket', expiresAt: Date.now() + 3600000,
        path: '/overlays/' + token, protocolVersion: 1 });
    }
    fetches.push({ url, options });
    assert.equal(url.origin, localOrigin);
    const asset = assets.get(url.pathname);
    assert.ok(asset, `Unexpected local fetch: ${url.pathname}`);
    return new Response(asset.bytes, { status: 200, headers: {
      'content-type': asset.type,
      'content-length': String(asset.bytes.length),
      'cache-control': 'private, max-age=300',
    } });
  };
  const bridge = createOverlayBridge({
    store: new Map([['overlay_installation_v1', 'a'.repeat(32)]]),
    serverURL: relayOrigin, port: 32123, accessKey,
    getCredentials: async () => ({ licenseCode: 'fixture-license', deviceId: 'fixture-device' }),
    fetchImpl, WebSocketImpl: FakeWebSocket,
  });
  t.after(() => bridge.close());
  bridge.start(channel);
  const socket = await connected;
  assert.equal(bridge.status().ready, true);
  return { socket, fetches };
}

test('packaged bridge fetches portraits and gifts and returns complete binary response frames offline', { timeout: 5000 }, async t => {
  const portraitPath = '/widget/gift-assets/postvs-' + 'a'.repeat(64) + '.png';
  const giftPath = '/widget/gift-assets/5655.png';
  // Opaque binary fixtures exercise the wire format, including a multi-chunk portrait.
  // Cached JPEG portraits can legitimately have a .png route name.
  const portrait = Buffer.alloc(64 * 1024 + 17, 0xa5);
  portrait.set([0xff, 0xd8, 0xff]);
  const gift = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aVxkAAAAASUVORK5CYII=', 'base64');
  const assets = new Map([
    [portraitPath, { bytes: portrait, type: 'image/jpeg' }],
    [giftPath, { bytes: gift, type: 'image/png' }],
  ]);
  const { socket, fetches } = await connectedBridge(t, assets);
  await Promise.all([...assets].map(async ([pathname, asset], index) => {
    const frames = await socket.request('asset-' + index, pathname + '?key=untrusted&channel=other_host');
    assert.equal(frames[0].type, 'headers');
    assert.equal(frames[0].status, 200);
    assert.equal(frames[0].headers['content-type'], asset.type);
    assert.equal(frames[0].headers['content-length'], String(asset.bytes.length));
    assert.equal(frames.at(-1).type, 'end');
    const chunks = frames.slice(1, -1);
    assert.ok(chunks.length >= (asset.bytes.length > 48 * 1024 ? 2 : 1));
    assert.ok(chunks.every(frame => frame.type === 'chunk'));
    assert.deepEqual(Buffer.concat(chunks.map(frame => Buffer.from(frame.data, 'base64'))), asset.bytes);
  }));
  assert.deepEqual(fetches.map(({ url }) => url.pathname).sort(), [...assets.keys()].sort());
  for (const { url, options } of fetches) {
    assert.equal(options.method, 'GET');
    assert.equal(options.redirect, 'manual');
    assert.equal(url.searchParams.get('key'), accessKey);
    assert.equal(url.searchParams.get('channel'), channel);
    assert.equal(options.headers['x-tikmng-overlay-base'], '/overlays/' + token);
  }
});

test('packaged allowlist rejects private APIs and traversal without fetching them', { timeout: 5000 }, async t => {
  const { socket, fetches } = await connectedBridge(t);
  const privatePaths = [
    '/api/live/player',
    '/api/portrait?username=fixture_host',
    '/api/overlay/session',
    '/widget/gift-assets/../private.png',
    '/widget/gift-assets/%2e%2e/private.png',
    '//other-host/widget/state',
  ];
  await Promise.all(privatePaths.map(async (pathname, index) => {
    assert.equal(allowedPath(pathname), false, pathname);
    const frames = await socket.request('private-' + index, pathname);
    assert.deepEqual(frames.map(frame => frame.type), ['headers', 'end']);
    assert.equal(frames[0].status, 400, pathname);
  }));
  assert.equal(fetches.length, 0);
});
