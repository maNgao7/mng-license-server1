'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { createHash } = require('node:crypto');
const { createRequire } = require('node:module');
const { createPortraitImages, createSharpConverter, portraitKey, normalizeUrl } = require('../bridge/portrait-images.cjs');
const { createBridge } = require('../bridge/main.cjs');
const { defaults } = require('../bridge/settings.cjs');
const { atomicJSON, readJSON } = require('../bridge/storage.cjs');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3S0AAAAASUVORK5CYII=', 'base64');
const url = 'https://p16-sign.tiktokcdn.com/portrait.webp?token=private-test-token';
const hash = value => createHash('sha256').update(value).digest('hex');
const deferred = () => { let resolve; const promise = new Promise(done => { resolve = done; }); return { promise, resolve }; };
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'market-png-'));
  t.after(() => { const resolved = fs.realpathSync(root); assert.equal(path.dirname(resolved), fs.realpathSync(os.tmpdir())); fs.rmSync(resolved, { recursive: true }); });
  return root;
}
async function until(check) {
  const end = Date.now() + 4000;
  do { if (check()) return; await new Promise(resolve => setTimeout(resolve, 5)); } while (Date.now() < end);
  throw new Error('Local portrait test did not settle.');
}

test('only approved HTTPS CDN sources produce URL SHA256 keys, without rewriting signed query data', () => {
  assert.equal(portraitKey(url), hash(url)); assert.equal(normalizeUrl(url), url);
  for (const invalid of ['http://p16-sign.tiktokcdn.com/a', 'https://tiktokcdn.com.evil.invalid/a', 'https://127.0.0.1/a',
    'https://user:password@p16-sign.tiktokcdn.com/a', 'https://p16-sign.tiktokcdn.com:444/a', 'https://p16-sign.tiktokcdn.com/a#fragment',
    'https://p16-sign.tiktokcdn.com/has space', 'https://p16-sign.tiktokcdn.com/a\\b', 'https://example.com/a', 'x'.repeat(2049)])
    assert.equal(portraitKey(invalid), '');
});

test('prefetch is asynchronous and deduplicated; the PNG appears at the unchanged native URL hash', async t => {
  const root = fixture(t), started = deferred(), input = deferred(); let loads = 0, conversions = 0;
  const cache = createPortraitImages(root, { load: async () => { loads++; started.resolve(); return input.promise; }, convert: async () => { conversions++; return png; } });
  t.after(() => cache.close());
  assert.equal(cache.prefetch(url), true); assert.equal(loads, 0); assert.equal(cache.prefetch(url), false);
  await started.promise; assert.equal(cache.prefetch(url), false); assert.equal(loads, 1);
  assert.equal(fs.existsSync(path.join(root, hash(url) + '.img')), false);
  input.resolve(Buffer.from('mock-webp')); await cache.whenIdle();
  assert.equal(conversions, 1); assert.deepEqual(fs.readFileSync(path.join(root, hash(url) + '.img')), png);
  assert.deepEqual(fs.readdirSync(root), [hash(url) + '.img']);
  cache.prefetch(url); await cache.whenIdle(); assert.equal(loads, 1); assert.equal(cache.diagnostics.diskHits, 1);
  assert.doesNotMatch(JSON.stringify(cache.diagnostics), /private-test-token|https:|portrait\.webp/);
});

test('two active conversions and sixteen queued entries bound a burst without dropping already accepted work', async t => {
  const root = fixture(t), gate = deferred(); let running = 0, peak = 0, started = 0;
  const cache = createPortraitImages(root, { load: async () => { running++; started++; peak = Math.max(peak, running); await gate.promise; running--; return Buffer.from('image'); }, convert: async () => png });
  t.after(() => cache.close());
  cache.prefetch(url + '&n=0'); cache.prefetch(url + '&n=1'); await until(() => started === 2);
  for (let n = 2; n < 18; n++) assert.equal(cache.prefetch(url + '&n=' + n), true);
  for (let n = 18; n < 22; n++) assert.equal(cache.prefetch(url + '&n=' + n), false);
  assert.equal(cache.diagnostics.active, 2); assert.equal(cache.diagnostics.queued, 16);
  gate.resolve(); await cache.whenIdle();
  assert.equal(peak, 2); assert.equal(started, 18); assert.equal(cache.diagnostics.converted, 18);
});

test('failure retries are deduplicated and bounded in time; exception text never becomes diagnostics', async t => {
  const root = fixture(t); let clock = 0, loads = 0, fail = true;
  const cache = createPortraitImages(root, { now: () => clock, load: async () => { loads++; if (fail) throw new Error(url); return png; }, convert: async () => png });
  t.after(() => cache.close()); cache.prefetch(url); await cache.whenIdle();
  assert.equal(cache.diagnostics.failures, 1); assert.equal(cache.diagnostics.lastError, 'portrait-download');
  assert.equal(cache.prefetch(url), false); clock = 3999; assert.equal(cache.prefetch(url), false); assert.equal(loads, 1);
  clock = 4000; fail = false; assert.equal(cache.prefetch(url), true); await cache.whenIdle();
  assert.equal(loads, 2); assert.equal(cache.diagnostics.converted, 1); assert.equal(cache.diagnostics.lastError, '');
});

test('oversize input and malformed, oversize or wider-than-512 PNG output never enter the native cache', async t => {
  const root = fixture(t); let convertCalls = 0;
  const wide = Buffer.from(png); wide.writeUInt32BE(513, 16);
  for (const [n, input, output] of [[0, Buffer.alloc(2 * 1024 * 1024 + 1), png], [1, png, Buffer.from('webp')],
    [2, png, Buffer.alloc(2 * 1024 * 1024 + 1)], [3, png, wide]]) {
    const cache = createPortraitImages(root, { load: async () => input, convert: async () => { convertCalls++; return output; } });
    cache.prefetch(url + '&bad=' + n); await cache.whenIdle(); cache.close();
    assert.equal(cache.diagnostics.converted, 0); assert.equal(cache.diagnostics.failures, 1);
  }
  assert.equal(convertCalls, 3); assert.deepEqual(fs.readdirSync(root), []);
});

test('timeout and close abort pending input without publishing late images', async t => {
  const root = fixture(t);
  const blocked = (_url, signal) => new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(new Error(url)), { once: true }));
  const timed = createPortraitImages(root, { load: blocked, convert: async () => png, timeoutMs: 20 });
  timed.prefetch(url); await timed.whenIdle(); assert.equal(timed.diagnostics.lastError, 'portrait-timeout'); timed.close();
  const started = deferred(), late = deferred();
  const closed = createPortraitImages(root, { load: async () => { started.resolve(); return late.promise; }, convert: async () => png });
  closed.prefetch(url); await started.promise; closed.close(); late.resolve(png); await closed.whenIdle();
  assert.equal(closed.diagnostics.converted, 0); assert.deepEqual(fs.readdirSync(root), []);
});

test('cache restarts reuse PNGs and LRU pruning touches only bounded hash-named image files', async t => {
  const root = fixture(t); fs.writeFileSync(path.join(root, 'user-note.txt'), 'keep'); let loads = 0;
  const options = { load: async () => { loads++; return png; }, convert: async () => png };
  const cache = createPortraitImages(root, options);
  for (let n = 0; n < 65; n++) { cache.prefetch(url + '&lru=' + n); await cache.whenIdle(); }
  assert.equal(cache.diagnostics.entries, 64); assert.equal(fs.readdirSync(root).filter(name => name.endsWith('.img')).length, 64);
  assert.equal(fs.existsSync(path.join(root, hash(url + '&lru=64') + '.img')), true); cache.close();
  const restarted = createPortraitImages(root, options); restarted.prefetch(url + '&lru=64'); await restarted.whenIdle(); restarted.close();
  assert.equal(loads, 65); assert.equal(restarted.diagnostics.diskHits, 1); assert.equal(fs.readFileSync(path.join(root, 'user-note.txt'), 'utf8'), 'keep');
});

test('native command dispatch and receipt ownership never wait for conversion or change their digest', async t => {
  const root = fixture(t), game = path.join(root, 'game'), data = path.join(root, 'data'); fs.mkdirSync(game); fs.mkdirSync(data);
  atomicJSON(path.join(data, 'tikmng-actions-v1.json'), { ...defaults(), rules: [{ giftId: '5269', action: 'jumpscare', amount: 1 }] });
  const started = deferred(), input = deferred(); let loads = 0;
  const bridge = createBridge({ game, data, liveFactory: () => ({ start() { throw new Error('No LIVE connection permitted.'); }, stop() {}, close() {} }),
    portraitOptions: { load: async () => { loads++; started.resolve(); return input.promise; }, convert: async () => png } });
  // Close the bridge before the fixture's earlier directory-cleanup hook.
  // Otherwise its final live-status write sees an already removed directory.
  try {
  const payload = { giftId: '5269', repeatCount: 1, common: { msgId: 'portrait-gift' }, user: { id: '123456789', uniqueId: 'viewer', avatarLarge: { urlList: [url] } } };
  const context = { username: 'owner', roomId: '7560000000000000001' };
  assert.equal(bridge.ingest('gift', payload, context), true); bridge.tick();
  const inbox = path.join(game, 'control/inbox'), [name] = fs.readdirSync(inbox), command = readJSON(path.join(inbox, name));
  assert.equal(command.avatar, url); assert.equal(command.amount, 1); assert.equal(command.action, 'jumpscare');
  const bytes = fs.readFileSync(path.join(inbox, name), 'utf8'), markerFile = path.join(data, 'bridge-dispatch', command.id + '.json');
  const marker = readJSON(markerFile); assert.equal(marker.digest, hash(JSON.stringify(command)));
  await started.promise; input.resolve(png); await until(() => bridge.status.portraitImages.converted === 1);
  assert.equal(fs.readFileSync(path.join(inbox, name), 'utf8'), bytes); assert.deepEqual(readJSON(markerFile), marker);
  atomicJSON(path.join(data, 'receipts', command.id + '.json'), { id: command.id, status: 'queued', command }); fs.unlinkSync(path.join(inbox, name)); bridge.tick();
  assert.equal(bridge.pending, 0); assert.equal(bridge.ingest('gift', payload, context), false); assert.deepEqual(fs.readdirSync(inbox), []); assert.equal(loads, 1);
  } finally { bridge.close(); }
});

test('installed Sharp converts an actual WebP fixture to a native-compatible PNG at most 512 pixels', async t => {
  const root = fixture(t), modules = process.env.MARKET_IMAGE_MODULES || 'D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules';
  const sharp = createRequire(path.join(path.resolve(modules), '__portrait_test.cjs'))('sharp');
  const webp = await sharp({ create: { width: 1024, height: 256, channels: 4, background: { r: 50, g: 170, b: 90, alpha: 1 } } }).webp().toBuffer();
  assert.equal(webp.toString('ascii', 8, 12), 'WEBP');
  const cache = createPortraitImages(root, { env: { MARKET_IMAGE_MODULES: modules }, load: async () => webp });
  cache.prefetch(url); await cache.whenIdle(); cache.close();
  assert.equal(cache.diagnostics.converted, 1); const output = fs.readFileSync(path.join(root, hash(url) + '.img'));
  const metadata = await sharp(output).metadata(); assert.equal(metadata.format, 'png'); assert.equal(metadata.width, 512); assert.equal(metadata.height, 128);
  assert.ok(output.length <= 2 * 1024 * 1024);
  const converter = createSharpConverter({ MARKET_IMAGE_MODULES: modules });
  const tooWide = await sharp({ create: { width: 4097, height: 1, channels: 3, background: 'red' } }).webp().toBuffer();
  await assert.rejects(() => converter(tooWide, new AbortController().signal));
});
