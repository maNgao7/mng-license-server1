'use strict';
// Adapted from balloon-house/mod/portrait_cache.gd: same HTTPS CDN policy,
// bounded queue, four-second timeout, 128px output, identity never waits.
const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const { createHash, randomUUID } = require('node:crypto');
const domains = ['tiktokcdn.com','tiktokcdn-us.com','tiktokcdn-eu.com','ibytedtos.com','byteoversea.com','muscdn.com','tiktok.com'];
const MAX_BYTES = 512 * 1024;
function allowed(value) {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password && !u.port && domains.some(d => u.hostname === d || u.hostname.endsWith('.'+d)); }
  catch { return false; }
}
function mergeSources(sources) {
  const seen = new Set();
  return sources.filter(source => allowed(source?.url) && Number.isInteger(source.rank))
    .sort((a, b) => b.rank - a.rank)
    .filter(({ url }) => !seen.has(url) && seen.add(url)).slice(0, 4);
}
function read(url, redirects = 0, signal = AbortSignal.timeout(4000)) {
  return new Promise((resolve, reject) => {
    if (!allowed(url)) return reject(new Error('portrait-host'));
    const request = https.get(url, { signal, headers: { Accept: 'image/*' } }, response => {
      if ([301,302,303,307,308].includes(response.statusCode)) {
        response.resume();
        if (redirects >= 2) return reject(new Error('portrait-redirects'));
        let next; try { next = new URL(response.headers.location,url).href; } catch { return reject(new Error('portrait-location')); }
        return read(next, redirects + 1, signal).then(resolve, reject);
      }
      if (response.statusCode !== 200) { response.resume(); return reject(new Error('portrait-http')); }
      let size=0;const chunks=[];
      response.on('data',chunk=>{size+=chunk.length;if(size>MAX_BYTES)request.destroy(new Error('portrait-size'));else chunks.push(chunk);});
      response.on('end',()=>resolve(Buffer.concat(chunks)));response.on('error',reject);
    });
    request.on('error',reject);
  });
}
function createPortraitCache(root, nativeImage, load = read) {
  const entries = new Map(), queue = [];
  let active = 0;
  const fileFor = key => path.join(root, key + '.png');
  async function store(url, key) {
    const bytes = await load(url);
    if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > MAX_BYTES) throw new Error('portrait-size');
    const image = nativeImage.createFromBuffer(bytes), size = image.getSize();
    if (image.isEmpty() || size.width < 1 || size.height < 1 || size.width > 4096 || size.height > 4096)
      throw new Error('portrait-dimensions');
    const png = image.resize({ width: 128, height: 128, quality: 'best' }).toPNG();
    if (!png.length || png.length > MAX_BYTES) throw new Error('portrait-output-size');
    fs.mkdirSync(root, { recursive: true });
    const file = fileFor(key), staged = file + '.' + randomUUID() + '.tmp';
    try {
      fs.writeFileSync(staged, png, { flag: 'wx' });
      fs.renameSync(staged, file);
    } finally {
      if (fs.existsSync(staged)) fs.unlinkSync(staged);
    }
  }
  function pump() {
    while (active < 2 && queue.length) {
      const [key, entry] = queue.shift();
      active++;
      const fetchPortrait = async () => {
        for (const source of entry.sources) {
          if (source.rank <= entry.rank) break;
          try {
            await store(source.url, key);
            entry.rank = source.rank;
            return;
          } catch { /* Other verified URLs may work for this sender. */ }
        }
        entry.retryAt = Date.now() + 4000;
      };
      void fetchPortrait().finally(() => {
        entry.loading = false;
        active--;
        pump();
      });
    }
  }
  function request(key, sources, track) {
    if (!/^[a-f0-9]{64}$/.test(key)) return '';
    const old = entries.get(key);
    if (!old && !track) return '';
    const entry = old || { loading: false, retryAt: 0, rank: 0, sources: [] };
    entries.delete(key);
    entries.set(key, entry);
    // Preserve in-flight entries so an active robot's file appears atomically at
    // the same key even while other accepted actions request portraits.
    if (entries.size > 64) {
      const [oldest] = [...entries].find(([, value]) => !value.loading);
      entries.delete(oldest);
      try { fs.unlinkSync(fileFor(oldest)); } catch {}
    }
    entry.sources = mergeSources([...sources, ...entry.sources]);
    if (entry.loading || entry.retryAt > Date.now() || queue.length >= 16) return key;
    if (!fs.existsSync(fileFor(key))) entry.rank = 0;
    else if (!old && entry.sources[0]?.rank === 1) entry.rank = 1;
    if (!(entry.sources[0]?.rank > entry.rank)) return key;
    entry.loading = true;
    queue.push([key, entry]);
    pump();
    return key;
  }
  return {
    get(url) {
      return allowed(url) ? request(createHash('sha256').update(url).digest('hex'), [{ url, rank: 1 }], true) : '';
    },
    getFor(key, sources) { return request(key, sources, true); },
    observe(key, sources) { request(key, sources, false); }
  };
}
module.exports = { allowed, createPortraitCache, mergeSources };
