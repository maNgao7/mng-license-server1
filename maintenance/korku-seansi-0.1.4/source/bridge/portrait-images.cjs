'use strict';
// Private bridge adapter: keep the frozen shared portrait/normalizer sources.
const fs = require('node:fs/promises');
const path = require('node:path');
const https = require('node:https');
const { createRequire } = require('node:module');
const { createHash, randomUUID } = require('node:crypto');
const HOSTS = ['tiktokcdn.com', 'tiktokcdn-us.com', 'tiktokcdn-eu.com', 'ibytedtos.com', 'byteoversea.com', 'muscdn.com', 'tiktok.com'];
const MAX_BYTES = 2 * 1024 * 1024, MAX_SIDE = 4096, PNG_SIDE = 512;
const CAPACITY = 64, MAX_ACTIVE = 2, MAX_QUEUED = 16, TIMEOUT = 4000, RETRY = 4000;
function normalizeUrl(value) {
  if (typeof value !== 'string' || value.length > 2048 || /[\s\x00-\x1f\x7f\\]/.test(value)) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && !url.hash
      && HOSTS.some(host => url.hostname === host || url.hostname.endsWith('.' + host)) ? url.href : '';
  } catch { return ''; }
}
const keyFor = url => createHash('sha256').update(url).digest('hex');
function portraitKey(value) { const url = normalizeUrl(value); return url ? keyFor(url) : ''; }
function readImage(value, signal, redirects = 0) {
  return new Promise((resolve, reject) => {
    const url = normalizeUrl(value);
    if (!url || signal.aborted) return reject(new Error('portrait-source'));
    const request = https.get(url, { signal, headers: { Accept: 'image/*' } }, response => {
      if ([301, 302, 303, 307, 308].includes(response.statusCode)) {
        response.resume();
        if (redirects >= 2) return reject(new Error('portrait-redirects'));
        let next; try { next = new URL(response.headers.location, url).href; } catch { return reject(new Error('portrait-redirects')); }
        return readImage(next, signal, redirects + 1).then(resolve, reject);
      }
      if (response.statusCode !== 200) { response.resume(); return reject(new Error('portrait-http')); }
      const chunks = []; let size = 0;
      response.on('data', chunk => {
        size += chunk.length;
        if (size > MAX_BYTES) { request.destroy(new Error('portrait-size')); return; }
        chunks.push(chunk);
      });
      response.on('end', () => resolve(Buffer.concat(chunks)));
      response.on('error', reject); response.on('aborted', () => reject(new Error('portrait-aborted')));
    });
    request.on('error', reject);
  });
}
function createSharpConverter(env = process.env) {
  let sharp;
  return async (bytes, signal) => {
    if (!sharp) {
      const modules = env.MARKET_IMAGE_MODULES || path.join(__dirname, 'image-runtime', 'node_modules');
      sharp = createRequire(path.join(path.resolve(modules), '__market_portrait.cjs'))('sharp');
    }
    const image = sharp(bytes, { limitInputPixels: MAX_SIDE * MAX_SIDE, failOn: 'error' }).timeout({ seconds: 4 });
    const metadata = await image.metadata();
    if (!metadata.width || !metadata.height || metadata.width > MAX_SIDE || metadata.height > MAX_SIDE || signal.aborted)
      throw new Error('portrait-dimensions');
    return image.rotate().resize({ width: PNG_SIDE, height: PNG_SIDE, fit: 'inside', withoutEnlargement: true }).png().toBuffer();
  };
}
function validPng(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 33 || bytes.length > MAX_BYTES
      || !bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      || bytes.readUInt32BE(8) !== 13 || bytes.toString('ascii', 12, 16) !== 'IHDR') return false;
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  return width > 0 && height > 0 && width <= PNG_SIDE && height <= PNG_SIDE;
}
async function cached(file) {
  let handle;
  try {
    handle = await fs.open(file, 'r');
    const size = (await handle.stat()).size;
    if (size < 33 || size > MAX_BYTES) return false;
    const bytes = Buffer.alloc(size); let offset = 0;
    while (offset < size) {
      const { bytesRead } = await handle.read(bytes, offset, size - offset, offset);
      if (!bytesRead) return false;
      offset += bytesRead;
    }
    return validPng(bytes);
  } catch { return false; }
  finally { if (handle) await handle.close(); }
}
async function writePng(file, bytes) {
  // Same directory/volume, with a short unique name even in the long QA root.
  const temporary = path.join(path.dirname(file), 'p-' + randomUUID() + '.tmp'); let handle;
  try {
    handle = await fs.open(temporary, 'wx'); await handle.writeFile(bytes); await handle.sync(); await handle.close(); handle = undefined;
    for (let attempt = 0; ; attempt++) {
      try { await fs.rename(temporary, file); break; }
      catch (error) {
        if (!['EPERM', 'EACCES', 'EBUSY'].includes(error.code) || attempt >= 7) throw error;
        await new Promise(resolve => setTimeout(resolve, Math.min(40, 4 * 2 ** attempt)));
      }
    }
  } finally {
    if (handle) await handle.close().catch(() => {});
    await fs.unlink(temporary).catch(() => {});
  }
}
async function prune(root, keep) {
  // Stream directory entries; the list is never larger than capacity + 1.
  const recent = [], directory = await fs.opendir(root);
  for await (const entry of directory) {
    if (!entry.isFile() || !/^[a-f0-9]{64}\.img$/.test(entry.name)) continue;
    const file = path.join(root, entry.name); let stat;
    try { stat = await fs.stat(file); } catch { continue; }
    recent.push({ file, used: file === keep ? Infinity : stat.mtimeMs });
    if (recent.length > CAPACITY) {
      recent.sort((a, b) => a.used - b.used);
      const oldest = recent.shift(); await fs.unlink(oldest.file).catch(() => {});
    }
  }
}
function createPortraitImages(root, { env = process.env, load = readImage, convert = createSharpConverter(env), now = Date.now, timeoutMs = TIMEOUT } = {}) {
  root = path.resolve(root);
  const entries = new Map(), queue = [], controllers = new Set(), waiters = [];
  const counts = { converted: 0, diskHits: 0, failures: 0, rejected: 0, full: 0 };
  let active = 0, scheduled = false, closed = false, lastError = '', disk = Promise.resolve();
  function settle() { if (!active && !queue.length && !scheduled) for (const resolve of waiters.splice(0)) resolve(); }
  async function run(entry) {
    const controller = new AbortController(); controllers.add(controller);
    const timer = setTimeout(() => controller.abort(), Math.min(TIMEOUT, Math.max(1, timeoutMs)));
    let stage = 'cache';
    try {
      const file = path.join(root, entry.key + '.img');
      if (await cached(file)) { counts.diskHits++; await fs.utimes(file, new Date(), new Date()).catch(() => {}); return; }
      stage = 'download'; const bytes = await load(entry.url, controller.signal);
      if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > MAX_BYTES || controller.signal.aborted) throw new Error('portrait-input');
      stage = 'convert'; const png = await convert(bytes, controller.signal);
      if (!validPng(png) || controller.signal.aborted) throw new Error('portrait-output');
      if (closed) return;
      stage = 'write';
      const writing = disk.then(async () => {
        if (closed || controller.signal.aborted) return;
        await fs.mkdir(root, { recursive: true }); await writePng(file, png); await prune(root, file);
      });
      disk = writing.catch(() => {}); await writing;
      if (!closed && !controller.signal.aborted) { counts.converted++; lastError = ''; }
    } catch {
      if (!closed) { counts.failures++; entry.retryAt = now() + RETRY; lastError = controller.signal.aborted ? 'portrait-timeout' : 'portrait-' + stage; }
    } finally { clearTimeout(timer); controllers.delete(controller); }
  }
  function pump() {
    scheduled = false;
    while (!closed && active < MAX_ACTIVE && queue.length) {
      const entry = queue.shift(); entry.loading = true; entry.queued = false; active++;
      void run(entry).finally(() => { entry.loading = false; active--; pump(); });
    }
    settle();
  }
  return {
    prefetch(value) {
      if (closed || !value) return false;
      const url = normalizeUrl(value); if (!url) { counts.rejected++; return false; }
      const key = keyFor(url); let entry = entries.get(key);
      if (entry) { entries.delete(key); entries.set(key, entry); if (entry.loading || entry.queued || entry.retryAt > now()) return false; }
      if (queue.length >= MAX_QUEUED) { counts.full++; return false; }
      if (!entry) {
        if (entries.size >= CAPACITY) {
          const oldest = [...entries].find(([, item]) => !item.loading && !item.queued);
          if (!oldest) { counts.full++; return false; }
          entries.delete(oldest[0]);
        }
        entry = { key, url, retryAt: 0, loading: false, queued: false }; entries.set(key, entry);
      }
      entry.queued = true; queue.push(entry);
      // Downloading, decoding and disk I/O start after native dispatch returns.
      if (!scheduled) { scheduled = true; queueMicrotask(pump); }
      return true;
    },
    get diagnostics() { return { ...counts, active, queued: queue.length, entries: entries.size, capacity: CAPACITY, lastError }; },
    whenIdle() { return !active && !queue.length && !scheduled ? Promise.resolve() : new Promise(resolve => waiters.push(resolve)); },
    close() { closed = true; for (const entry of queue.splice(0)) entry.queued = false; for (const controller of controllers) controller.abort(); settle(); }
  };
}
module.exports = { createPortraitImages, createSharpConverter, portraitKey, normalizeUrl };
