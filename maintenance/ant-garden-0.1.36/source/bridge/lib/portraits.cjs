'use strict';
// Balloon's CDN policy with Post VS's small-first, measured HD and SHA-256
// content reuse. Native watches the same key's PNG timestamp for upgrades.
const fs = require('node:fs');
const path = require('node:path');
const https = require('node:https');
const { createHash, randomUUID } = require('node:crypto');
const domains = ['tiktokcdn.com','tiktokcdn-us.com','tiktokcdn-eu.com','ibytedtos.com','byteoversea.com','muscdn.com','tiktok.com'];
const MAX_BYTES = 4 * 1024 * 1024, MAX_PNG = 5000000;
function allowed(value) {
  if (typeof value !== 'string' || value.length > 2048) return false;
  try { const u = new URL(value); return u.protocol === 'https:' && !u.username && !u.password && !u.port && domains.some(d => u.hostname === d || u.hostname.endsWith('.'+d)); }
  catch { return false; }
}
function mergeSources(sources) {
  const seen = new Set();
  const sorted = sources.filter(source => allowed(source?.url) && Number.isInteger(source.rank) && source.rank >= 1 && source.rank <= 4)
    .sort((a, b) => b.rank - a.rank)
    .filter(({ url }) => !seen.has(url) && seen.add(url));
  // Several large mirrors must not crowd out the immediately usable thumbnail.
  const small = sorted.find(source => source.rank === 1);
  return small ? [...sorted.filter(source => source !== small).slice(0, 7), small] : sorted.slice(0, 8);
}
function portraitIdentity(value) {
  if (!allowed(value)) return '';
  const url = new URL(value);
  // Same verified CDN asset across resize suffixes, hosts and signed URLs.
  return /-avt-/.test(url.pathname) ? 'cdn:' + url.pathname.split('~')[0].replace(/\.(?:jpe?g|png|webp)$/i, '') : '';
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
      response.on('aborted',()=>reject(new Error('portrait-aborted')));
    });
    request.on('error',reject);
  });
}
function createPortraitCache(root, nativeImage, load = read, { timers = globalThis } = {}) {
  const entries = new Map(), queue = [];
  let previewActive = 0, upgradeActive = 0, backgroundActive = 0;
  const fileFor = key => path.join(root, key + '.png');
  const digest = bytes => createHash('sha256').update(bytes).digest('hex');
  const indexFile = path.join(root, 'content-index.json');
  let index = { schema: 1, contents: {}, profiles: {} };
  try {
    const saved = JSON.parse(fs.readFileSync(indexFile, 'utf8'));
    if (saved.schema === 1 && saved.contents && typeof saved.contents === 'object' && !Array.isArray(saved.contents)
        && saved.profiles && typeof saved.profiles === 'object' && !Array.isArray(saved.profiles)) index = saved;
  } catch {} // A missing/corrupt cache never prevents joining.
  function atomic(file, bytes) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const staged = file + '.' + randomUUID() + '.tmp';
    try { fs.writeFileSync(staged, bytes, { flag: 'wx' }); fs.renameSync(staged, file); }
    finally { if (fs.existsSync(staged)) fs.unlinkSync(staged); }
  }
  async function store(source, key, entry, version) {
    const url = source.url;
    const bytes = await load(url);
    if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > MAX_BYTES) throw new Error('portrait-size');
    const image = nativeImage.createFromBuffer(bytes), size = image.getSize();
    if (image.isEmpty() || !Number.isInteger(size.width) || !Number.isInteger(size.height)
        || size.width < 1 || size.height < 1 || size.width > 4096 || size.height > 4096)
      throw new Error('portrait-dimensions');
    const edge = Math.min(size.width, size.height);
    if (entry.version !== version || edge < entry.edge || edge === entry.edge && source.rank < entry.rank) return;
    const hash = digest(bytes), content = path.join(root, 'content', hash + '.png');
    let png, reused = false;
    const cached = index.contents[hash];
    try {
      if (cached?.width === size.width && cached.height === size.height) {
        const candidate = fs.readFileSync(content);
        if (digest(candidate) === cached.pngHash) { png = candidate; reused = true; }
      }
    } catch {}
    png ||= image.toPNG(); // Keep actual resolution; never upscale a thumbnail.
    if (!png.length || png.length > MAX_PNG) throw new Error('portrait-output-size');
    if (!reused) atomic(content, png);
    atomic(fileFor(key), png);
    entry.edge = edge; entry.rank = source.rank;
    index.contents[hash] = { width: size.width, height: size.height, pngHash: digest(png) };
    index.profiles[key] = { identity: entry.identity, hash, edge, rank: source.rank, sources: entry.sources };
    atomic(indexFile, JSON.stringify(index));
  }
  function eligible(entry) {
    return entry.sources.filter(source => {
      const count = entry.attempts.get(source.url) || 0;
      return !count && (entry.edge < 512 || source.rank > entry.rank)
        || count === 1 && entry.edge < 512 && source.rank >= 3;
    });
  }
  function enqueue(key, entry) {
    if (entry.loading || entry.retry || !eligible(entry).length) return;
    const job = { key, entry, version: entry.version };
    entry.loading = job; queue.push(job); pump();
  }
  function pump() {
    for (;;) {
      // An HD request never takes the slot reserved for a new participant's
      // preview. Ordinary chat observations cannot fill either queue.
      let i = queue.findIndex(({ entry }) => entry.selected && (entry.edge === 0 ? previewActive < 2 : upgradeActive < 2));
      if (i < 0 && !backgroundActive) i = queue.findIndex(({ entry }) => !entry.selected);
      if (i < 0) return;
      const job = queue.splice(i, 1)[0], { key, entry, version } = job;
      if (entry.loading !== job) continue;
      job.started = true;
      const preview = entry.edge === 0, selected = entry.selected;
      if (!selected) backgroundActive++; else if (preview) previewActive++; else upgradeActive++;
      const fetchPortrait = async () => {
        const candidates = preview ? eligible(entry).reverse() : eligible(entry);
        for (const source of candidates) {
          if (entry.version !== version) return;
          const count = entry.attempts.get(source.url) || 0;
          if (count && entry.edge >= 512) continue;
          entry.attempts.set(source.url, count + 1);
          try {
            await store(source, key, entry, version);
            if (preview && entry.edge > 0) return;
          } catch { /* Other verified URLs may work for this sender. */ }
        }
      };
      void fetchPortrait().finally(() => {
        if (!selected) backgroundActive--; else if (preview) previewActive--; else upgradeActive--;
        if (entry.loading === job) {
          entry.loading = false;
          if (entry.version === version && !preview && eligible(entry).length) {
            entry.retry = timers.setTimeout(() => { entry.retry = undefined; enqueue(key, entry); }, 4000);
            entry.retry?.unref?.();
          } else {
            enqueue(key, entry);
          }
        }
        pump();
      });
    }
  }
  function request(key, sources, track, fallback = false) {
    if (!/^[a-f0-9]{64}$/.test(key)) return '';
    const old = entries.get(key), saved = index.profiles[key];
    // A persisted accepted owner may receive their first/HD photo after the
    // command left the outbox, including after a bridge restart. Audience-only
    // profiles still cannot register themselves or occupy the selected lanes.
    if (!old && !track && !saved) return '';
    const entry = old || { loading: false, rank: 0, edge: 0, version: 0, identity: saved?.identity || '',
      selected: false, sources: mergeSources(Array.isArray(saved?.sources) ? saved.sources : []), attempts: new Map() };
    if (track) entry.selected = true;
    if (!old) {
      try {
        const image = nativeImage.createFromBuffer(fs.readFileSync(fileFor(key))), size = image.getSize();
        if (!image.isEmpty()) {
          entry.edge = Math.min(size.width, size.height);
          entry.identity = saved?.identity || '';
          entry.rank = saved?.rank || 1;
        }
      } catch {}
    }
    entries.delete(key);
    entries.set(key, entry);
    // Preserve in-flight entries so an active robot's file appears atomically at
    // the same key even while other accepted actions request portraits.
    if (entries.size > 512) {
      const victim = [...entries].find(([, value]) => !value.selected && !value.loading?.started)
        || [...entries].find(([candidate, value]) => candidate !== key && !value.loading);
      if (victim) {
        const queued = queue.indexOf(victim[1].loading);
        if (queued >= 0) queue.splice(queued, 1);
        timers.clearTimeout(victim[1].retry); victim[1].loading = false; entries.delete(victim[0]);
        if (victim[0] === key) return '';
      }
    }
    // The verified profile's candidates precede an outbox's older fallback.
    // Never let that old, higher-ranked URL select an obsolete photo again.
    const identity = (fallback && entry.identity) || sources.map(source => portraitIdentity(source?.url)).find(Boolean) || '';
    const incoming = mergeSources(sources.filter(source => !identity || !portraitIdentity(source?.url)
      || portraitIdentity(source.url) === identity));
    const changedPhoto = identity && entry.identity && identity !== entry.identity;
    const newThumbnail = entry.edge === 0 && incoming.some(source => source.rank === 1
      && !entry.sources.some(oldSource => oldSource.url === source.url));
    if (changedPhoto || newThumbnail) {
      // Supersede an old in-flight job without allowing its completion to clear
      // the new job. A late thumbnail/new photo need not wait for slow old HD.
      entry.version++; entry.loading = false;
      if (changedPhoto) { entry.edge = entry.rank = 0; entry.sources = []; entry.attempts.clear(); }
      timers.clearTimeout(entry.retry); entry.retry = undefined;
    }
    if (identity) entry.identity = identity;
    entry.sources = mergeSources([...incoming, ...entry.sources]);
    if (track && !saved) {
      // Register even an owner with no available URL. Native already has the
      // stable key and can discover a later atomic file without another action.
      index.profiles[key] = { identity: entry.identity, edge: entry.edge, rank: entry.rank, sources: entry.sources };
      atomic(indexFile, JSON.stringify(index));
    }
    enqueue(key, entry);
    return key;
  }
  return {
    get(url) {
      return allowed(url) ? request(createHash('sha256').update(url).digest('hex'), [{ url, rank: 1 }], true) : '';
    },
    getFor(key, sources, { fallback = false } = {}) { return request(key, sources, true, fallback); },
    has(key) { return entries.has(key); },
    observe(key, sources) { request(key, sources, false); }
  };
}
module.exports = { allowed, createPortraitCache, mergeSources, portraitIdentity };
