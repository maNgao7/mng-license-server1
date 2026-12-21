import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { setTimeout as delay } from 'node:timers/promises';
import { EventEmitter } from 'node:events';
import { createHash } from 'node:crypto';

const require = createRequire(import.meta.url);
const { createDesktopPortraits } = require('../tools/desktop-portraits.cjs');
const { createDesktopPortraits: createDesktopSources } = require('../tools/portrait-cache/desktop-sources.cjs');
const engine = require('../tools/runtime/lib/portrait-engine.cjs');
const sharp = require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
const username = 'fixture_player';
// CDN variants have one asset identity; neither a new photo nor a new generation.
const thumbnailUrl = name => `https://p16.tiktokcdn.com/tos-avt/${name}~thumb72.png`;
const originalUrl = `https://p16.tiktokcdn.com/tos-avt/${username}~original1080.png`;
const thumbnailEvent = (name, url = thumbnailUrl(name)) => ({
  username: name, user: { avatarThumb: url },
});

test('profile sources read ready profile data while unrelated page resources are still loading', {timeout:3000}, async () => {
  let inspections = 0, destroyed = false;
  class Window {
    constructor() {
      this.webContents = new EventEmitter();
      this.webContents.setWindowOpenHandler = () => {};
      this.webContents.isLoadingMainFrame = () => true;
      this.webContents.executeJavaScript = async () => {
        inspections++;
        return {sources:[{url:originalUrl,width:1080,height:1080}]};
      };
    }
    loadURL() {
      setTimeout(() => this.webContents.emit('dom-ready'), 5);
      return new Promise(() => {});
    }
    isDestroyed() { return destroyed; }
    destroy() { destroyed = true; }
  }
  const partition = {setPermissionRequestHandler(){},setPermissionCheckHandler(){},on(){},
    webRequest:{onBeforeRequest(){}}};
  const sources = createDesktopSources({BrowserWindow:Window, session:{fromPartition:()=>partition}, timeout:2000});
  try {
    assert.deepEqual(await sources.get(username), [{rank:4,urls:[originalUrl]}]);
    assert.equal(inspections, 1);
    assert.equal(destroyed, true);
  } finally {sources.close();}
});

test('recoverable load failure leaves an already loaded verified profile document readable', {timeout:3000}, async () => {
  let windows = 0;
  class Window {
    constructor() {
      windows++;
      this.webContents = new EventEmitter();
      this.webContents.setWindowOpenHandler = () => {};
      this.webContents.isLoadingMainFrame = () => true;
      this.webContents.getURL = () => this.url;
      let attempts = 0;
      this.webContents.executeJavaScript = () => ++attempts === 1
        ? new Promise(() => {})
        : Promise.resolve({sources:[{url:originalUrl,width:1080,height:1080}]});
    }
    loadURL(url) {
      this.url = url;
      this.webContents.emit('dom-ready');
      return Promise.reject(Object.assign(new Error('late load failure'), {code:'ERR_FAILED'}));
    }
    isDestroyed() { return false; }
    destroy() {}
  }
  const partition = {setPermissionRequestHandler(){},setPermissionCheckHandler(){},on(){}};
  const sources = createDesktopSources({BrowserWindow:Window, session:{fromPartition:()=>partition}, timeout:2000});
  try {
    assert.deepEqual(await sources.get(username), [{rank:4,urls:[originalUrl]}]);
    assert.equal(windows,1);
  } finally {sources.close();}
});

test('a verified public profile wakes the renderer lookup and the next account reuses its session', async t => {
  let windows = 0;
  const reads = [];
  const profileReader = { async read(name) {
    reads.push(name);
    return [{rank:4, urls:[originalUrl]}];
  }};
  class Window {
    constructor() {
      windows++;
      this.webContents = Object.assign(new EventEmitter(), {
        setWindowOpenHandler(){}, isLoadingMainFrame:()=>true,
        getURL:()=>this.url, executeJavaScript:()=>new Promise(()=>{}),
      });
    }
    loadURL(url) { this.url = url; setImmediate(()=>this.webContents.emit('dom-ready')); return new Promise(()=>{}); }
    isDestroyed(){return !!this.destroyed;}
    destroy(){this.destroyed=true;}
  }
  const partition={setPermissionRequestHandler(){},setPermissionCheckHandler(){},on(){}};
  const sources=createDesktopSources({BrowserWindow:Window,session:{fromPartition:()=>partition},profileReader,timeout:1000});
  t.after(()=>sources.close());
  for(const account of [username,'next_player']){
    assert.deepEqual(await sources.get(account),[{rank:4,urls:[originalUrl]}]);
  }
  assert.deepEqual(reads,[username,'next_player']);
  assert.equal(windows,1);
});

for (const failure of ['load-rejected', 'main-frame-failed', 'renderer-crashed', 'repeated-failure', 'navigation-denied']) {
  test(`profile document recovery: ${failure}`, {timeout:3000}, async () => {
    const windows = [], logs = [];
    const partition = {setPermissionRequestHandler(){},setPermissionCheckHandler(){},on(){},
      webRequest:{onBeforeRequest(){}}};
    let prevented = false;
    class Window {
      constructor(options) {
        assert.equal(options.webPreferences.session, partition, 'Recovery must keep the same isolated session.');
        assert.ok(windows.every(window => window.destroyed), 'Dispose the failed window before retrying.');
        this.webContents = new EventEmitter();
        this.webContents.setWindowOpenHandler = () => {};
        this.webContents.isLoadingMainFrame = () => true;
        this.webContents.executeJavaScript = () => windows.length === 1
          ? new Promise(() => {}) : Promise.resolve({sources:[{url:originalUrl,width:1080,height:1080}]});
        windows.push(this);
      }
      loadURL() {
        if (windows.length > 1 && failure !== 'repeated-failure') {
          setTimeout(() => {
            this.webContents.emit('did-fail-load', {}, -2, 'unrelated image', '', false);
            this.webContents.emit('dom-ready');
          }, 5);
          return new Promise(() => {});
        }
        if (failure === 'load-rejected' || failure === 'repeated-failure') {
          return Promise.reject(Object.assign(new Error('load failed'), {code:'ERR_FAILED'}));
        }
        if (failure === 'renderer-crashed') {
          this.webContents.emit('dom-ready');
          setTimeout(() => this.webContents.emit('render-process-gone', {}, {reason:'crashed',exitCode:1}), 10);
        } else if (failure === 'navigation-denied') {
          this.webContents.emit('will-redirect', {preventDefault(){prevented=true;}}, 'https://example.com/');
        } else {
          setTimeout(() => this.webContents.emit('did-fail-load', {}, -2, 'ERR_FAILED', '', true), 5);
        }
        return new Promise(() => {});
      }
      isDestroyed() { return !!this.destroyed; }
      destroy() { this.destroyed = true; }
    }
    const sources = createDesktopSources({BrowserWindow:Window, session:{fromPartition:()=>partition},
      timeout:18000, log:message=>logs.push(message)});
    try {
      const failed = ['repeated-failure', 'navigation-denied'].includes(failure);
      const result = await sources.get(username);
      assert.deepEqual(result, failed ? [] : [{rank:4,urls:[originalUrl]}]);
      assert.equal(windows.length, failure === 'navigation-denied' ? 1 : 2,
        'Retry a failed document once; never retry a denied navigation.');
      assert.ok(windows.every(window=>window.destroyed));
      assert.ok(logs.some(message=>message.includes('Portrait document failed:')));
      if (failure === 'navigation-denied') assert.equal(prevented, true);
    } finally {sources.close();}
  });
}

test('a failed document with a stalled script inspection does not add two seconds before recovery', {timeout:3000}, async () => {
  let created = 0;
  class Window {
    constructor() {
      this.number = ++created;
      this.webContents = new EventEmitter();
      this.webContents.setWindowOpenHandler = () => {};
      this.webContents.isLoadingMainFrame = () => true;
      this.webContents.getURL = () => this.url;
      this.webContents.executeJavaScript = () => this.number === 1
        ? new Promise(()=>{}) : Promise.resolve({sources:[{url:originalUrl,width:1080,height:1080}]});
    }
    loadURL(url) {
      this.url = url;
      this.webContents.emit('dom-ready');
      if(this.number === 1)return Promise.reject(Object.assign(new Error('late failure'),{code:'ERR_FAILED'}));
      return new Promise(()=>{});
    }
    isDestroyed(){return !!this.destroyed;}
    destroy(){this.destroyed=true;}
  }
  const partition={setPermissionRequestHandler(){},setPermissionCheckHandler(){},on(){}};
  const sources=createDesktopSources({BrowserWindow:Window,session:{fromPartition:()=>partition}});
  const started=Date.now();
  try {
    assert.deepEqual(await sources.get(username),[{rank:4,urls:[originalUrl]}]);
    assert.equal(created,2);
    assert(Date.now()-started<1500,'A failed document must not consume the normal two-second script timeout.');
  } finally {sources.close();}
});

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

async function until(check, message) {
  const end = Date.now() + 1500;
  do {
    if (check()) return;
    await delay(5);
  } while (Date.now() < end);
  assert.fail(message);
}

async function fixture(t, {
  originalUrls = [originalUrl],
  publicGroups = () => [{ rank: 4, urls: [originalUrl] }],
  beforePublic = () => {},
  beforeDownload = () => {},
  quickOriginal = false,
  quickGroups = () => [{rank: 3, urls: [originalUrl]}],
  beforeQuick = () => {},
  htmlOnly = false,
  desktopContext,
  mediumUrls = [],
  now,
} = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'post-vs-handoff-'));
  const thumbnail = await sharp({ create: {
    width: 72, height: 72, channels: 3, background: '#806060',
  } }).png().toBuffer();
  const original = await sharp({ create: {
    width: 1080, height: 1080, channels: 3, background: '#608060',
  } }).png().toBuffer();
  const medium = mediumUrls.length ? await sharp(original).resize(512, 512).png().toBuffer() : null;
  const ordinary = deferred(), publicSource = deferred(), selectedDownloads = deferred();
  const downloads = [], publicRequests = [];
  let blockThumbnails = false, blockOriginals = false, ordinaryReleased = false, publicReleased = false;
  let cachedOriginal = null, imageCache;
  async function readPublic(name) {
    publicRequests.push(name);
    await publicSource.promise;
    await beforePublic(name);
    return publicGroups(name);
  }

  // Keep the real URL deduplication, download lanes, image validation and files.
  // Replace every network-capable provider; these tests cannot contact LIVE,
  // public TikTok pages, CDN servers or the local VS HTTP service.
  const cache = createDesktopPortraits({ folder, now, ...desktopContext }, {
    ...engine,
    PortraitCache: class extends engine.PortraitCache {
      constructor(directory, options) {
        super(directory, { ...options, download: async url => {
          downloads.push(url);
          const isOriginal = originalUrls.includes(url);
          await beforeDownload(url);
          if (blockThumbnails && !isOriginal) await ordinary.promise;
          if (blockOriginals && isOriginal) await selectedDownloads.promise;
          return { bytes: isOriginal ? original : mediumUrls.includes(url) ? medium : thumbnail, extension: 'png' };
        } });
        imageCache = this;
      }
    },
    ProfileSources: htmlOnly || desktopContext ? class extends engine.ProfileSources {
      read(name) { return readPublic(name); }
    } : class {
      constructor() {
        if (quickOriginal) {
          this.render = () => publicSource.promise;
          this.read = async name => { await beforeQuick(name); return quickGroups(name); };
        }
      }
      get(name) { return readPublic(name); }
      close() { publicSource.resolve(); }
    },
    VsPortraits: class {
      cached(name) { return name === username ? cachedOriginal : null; }
      async get(name) { return this.cached(name); }
      close() {}
    },
  });

  t.after(async () => {
    ordinary.resolve();
    publicSource.resolve();
    selectedDownloads.resolve();
    try { await cache.idle(); }
    finally {
      cache.close();
      fs.rmSync(folder, { recursive: true, force: true });
    }
  });

  return {
    cache, original, downloads, publicRequests, folder,
    width: () => cache.lookup(username, { cacheOnly: true }).avatarWidth,
    queued: url => imageCache.jobs.some(job => job.url === url),
    blockThumbnails() { blockThumbnails = true; },
    blockOriginals() { blockOriginals = true; },
    releaseOriginals() { selectedDownloads.resolve(); },
    releaseOrdinary() { ordinaryReleased = true; ordinary.resolve(); },
    releasePublic() { publicReleased = true; publicSource.resolve(); },
    ordinaryReleased: () => ordinaryReleased,
    publicReleased: () => publicReleased,
    offerCachedOriginal() {
      cachedOriginal = { bytes: original, url: originalUrl,
        width: 1080, height: 1080, source: 'vs-cache' };
    },
  };
}

test('a missing entrant stops retrying after receiving a verified SHA-256 original', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  let ready = false;
  const alias = originalUrl + '?signature=changed';
  const f = await fixture(t, {
    originalUrls:[originalUrl,alias],
    publicGroups:() => ready ? [{rank:4,urls:[originalUrl]}] : [],
  });
  const options = {entrantPortrait:true,visiblePortrait:true};
  f.releasePublic();
  f.cache.lookup(username,options);
  await f.cache.idle();
  assert.equal(f.publicRequests.length,1);
  ready = true;
  t.mock.timers.tick(5500);
  await f.cache.idle();
  assert.equal(f.width(),1080);
  const first = f.cache.lookup(username,options);
  const digest = createHash('sha256').update(f.original).digest('hex');
  const readIndex = () => JSON.parse(fs.readFileSync(path.join(f.folder,'content-index.json'),'utf8'));
  const file = readIndex()[digest];
  assert.equal(path.basename(first.avatar), 'portrait-'+file);
  await f.cache.applyOriginals(username,[{rank:4,urls:[alias]}]);
  assert.equal(readIndex()[digest],file);
  t.mock.timers.tick(30_000);
  assert.equal(f.publicRequests.length,2);
});

test('a second bounded retry recovers an original that was unavailable during the first two attempts', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let ready = false;
  const f = await fixture(t, { publicGroups: () => ready ? [{ rank: 4, urls: [originalUrl] }] : [] });
  f.releasePublic();
  f.cache.lookup(username, { entrantPortrait: true });
  await f.cache.idle(username);
  t.mock.timers.tick(5500);
  await f.cache.idle(username);
  assert.deepEqual(f.publicRequests, [username, username]);
  ready = true;
  t.mock.timers.tick(22000);
  await f.cache.idle(username);
  assert.equal(f.width(), 1080);
  t.mock.timers.tick(60000);
  assert.equal(f.publicRequests.length, 3);
});

test('tournament downloads bypass a blocked audience thumbnail', async t => {
  const other = originalUrl.replace(username,'second_entrant');
  const f = await fixture(t, {originalUrls:[originalUrl,other],
    publicGroups:name=>[{rank:4,urls:[name===username?originalUrl:other]}]});
  f.blockThumbnails();
  f.cache.observe(thumbnailEvent('slow'));
  f.releasePublic();
  for(const name of [username,'second_entrant']) f.cache.lookup(name,{entrantPortrait:true});
  await until(()=>f.width()===1080 && f.cache.lookup('second_entrant',{cacheOnly:true}).avatarWidth===1080,
    'Both entrants need independent download capacity');
  assert.equal(f.ordinaryReleased(),false);
});

test('a late entrant promotes its existing audience download and publishes the HD replacement', async t => {
  const f = await fixture(t);
  const updates = [];
  const unsubscribe = f.cache.subscribePortraits(name => {
    if (name === username) updates.push(f.cache.lookup(name, {cacheOnly: true}));
  });
  t.after(unsubscribe);
  f.cache.observe(thumbnailEvent(username));
  await f.cache.idle();
  assert.equal(f.width(), 72);

  f.blockThumbnails();
  f.cache.observe(thumbnailEvent('slow_viewer'));
  f.cache.warm(username);
  f.releasePublic();
  await until(() => f.queued(originalUrl), 'The warm original is queued behind the audience download.');
  const thumbnail = f.cache.lookup(username, { entrantPortrait: true, visiblePortrait: true });
  assert.equal(thumbnail.avatarWidth, 72, 'The entrant can render the cached thumbnail immediately.');

  await until(() => f.width() === 1080, 'Joining must promote the already queued original.');
  assert.equal(f.ordinaryReleased(), false);
  assert.deepEqual(f.publicRequests, [username]);
  assert.deepEqual(updates.map(row => row.avatarWidth), [72, 1080]);
  assert.equal(updates[1].avatarIdentity, thumbnail.avatarIdentity);
  assert.deepEqual(fs.readFileSync(f.cache.file(path.basename(updates[1].avatar))), f.original);
});

test('the active tournament portrait looks past the first 512px URL for a sharper original of the same photo', async t => {
  const mediumUrl = originalUrl.replace('original1080', 'medium512');
  const f = await fixture(t, { originalUrls:[originalUrl], mediumUrls:[mediumUrl],
    publicGroups: () => [{ rank:4, urls:[mediumUrl, originalUrl] }],
  });
  f.releasePublic();
  f.cache.lookup(username,{ matchPortrait:true, selectedPortrait:true });
  await f.cache.idle(username);
  assert.equal(f.width(),1080);
  assert.deepEqual(f.downloads, [mediumUrl, originalUrl]);
});

test('two full tournament rosters retain their HD lookups and active players bypass the backlog', async t => {
  const f = await fixture(t, { publicGroups: () => [] });
  const names = Array.from({length:512}, (_,i) => 'entrant_' + i);
  for (const name of names) f.cache.lookup(name, {entrantPortrait:true, visiblePortrait:true});
  for (const name of names.slice(-2)) f.cache.lookup(name, {selectedPortrait:true, matchPortrait:true});
  await until(() => names.slice(-2).every(name => f.publicRequests.includes(name)), 'Selected players must enter immediately');
  f.releasePublic();
  await f.cache.idle();
  assert.equal(f.publicRequests.length, names.length);
  assert.equal(new Set(f.publicRequests).size, names.length);
});

test('selected same-photo original applies while eight ordinary jobs and its direct thumbnail remain blocked',
  { timeout: 5000 }, async t => {
    const f = await fixture(t);
    f.cache.observe(thumbnailEvent(username));
    await f.cache.idle();
    assert.equal(f.width(), 72);
    const identity = f.cache.lookup(username, { cacheOnly: true }).avatarIdentity;

    f.blockThumbnails();
    for (let i = 0; i < 8; i++) f.cache.observe(thumbnailEvent(`busy_${i}`));
    // A fresh signed delivery URL prevents a cache hit while retaining the
    // selected asset's identity and therefore its existing directPending key.
    const retryUrl = thumbnailUrl(username) + '?delivery=retry';
    f.cache.observe(thumbnailEvent(username, retryUrl));
    await until(() => f.downloads.includes(thumbnailUrl('busy_0')) && f.queued(retryUrl),
      'The ordinary background download must be active and the direct thumbnail queued.');

    f.cache.lookup(username, { forceRefresh: true, selectedPortrait: true });
    await until(() => f.publicRequests.includes(username), 'Selection must request its public original.');
    f.releasePublic();
    // Do not await global idle: the ordinary and direct jobs must stay pending.
    await until(() => f.width() === 1080,
      'The selected 1080 original was dropped or waited behind blocked LIVE thumbnail jobs.');
    assert.equal(f.ordinaryReleased(), false, 'HD must apply before ordinary work is released.');
    assert.ok(f.downloads.includes(originalUrl), 'The original must actually be downloaded.');
    assert.ok(f.queued(retryUrl), 'The direct thumbnail must remain queued when the selected original is ready.');
    assert.equal(f.downloads.includes(retryUrl), false, 'The queued thumbnail must not consume a selected slot.');
    assert.equal(f.cache.lookup(username, { cacheOnly: true }).avatarIdentity, identity);

    f.releaseOrdinary();
    await f.cache.idle();
    assert.equal(f.width(), 1080, 'Late same-photo thumbnails must not downgrade the original.');
  });

test('visible portrait requests leave capacity and a queued selection starts immediately', async t => {
  const f = await fixture(t);
  f.cache.lookup('first_viewer', {forceRefresh:true});
  f.cache.lookup('second_viewer', {forceRefresh:true});
  f.cache.lookup(username, {forceRefresh:true});
  assert.deepEqual(f.publicRequests, ['first_viewer']);
  f.cache.lookup(username, {forceRefresh:true, selectedPortrait:true});
  await until(() => f.publicRequests.length === 2, 'Selected viewer should start immediately.');
  assert.deepEqual(f.publicRequests, ['first_viewer', username]);
  f.releasePublic();
  await f.cache.idle();
});

test('chosen original download bypasses queued audience priority images while a slow one remains blocked', async t => {
  const f = await fixture(t);
  f.blockThumbnails();
  for(const name of ['priority_one','priority_two'])
    f.cache.observe({username:name,user:{avatarLarger:thumbnailUrl(name)}});
  await until(()=>f.downloads.includes(thumbnailUrl('priority_one')),'The slow audience image must have started.');
  assert.equal(f.downloads.includes(thumbnailUrl('priority_two')),false,
    'Audience downloads leave a chosen-photo lane available.');
  f.cache.lookup(username,{selectedPortrait:true,forceRefresh:true});
  f.releasePublic();
  await until(()=>f.width()===1080,'The chosen original must finish while the audience download is still blocked.');
  assert.equal(f.ordinaryReleased(),false);
  assert.equal(f.downloads.includes(thumbnailUrl('priority_two')),false,
    'The chosen original runs before the queued audience priority image.');
  f.releaseOrdinary();
  await f.cache.idle();
});

test('selecting a public original already queued for download promotes it ahead of waiting background work', async t => {
  const f = await fixture(t);
  f.blockThumbnails();
  const blocker = thumbnailUrl('generic_blocker'), waiting = thumbnailUrl('waiting_viewer');
  f.cache.observe({username:'generic_blocker',user:{avatarLarger:blocker}});
  await until(() => f.downloads.includes(blocker), 'The generic download slot must be occupied.');
  f.cache.observe({username:'waiting_viewer',user:{avatarLarger:waiting}});
  f.cache.lookup(username, {visiblePortrait:true,forceRefresh:true});
  f.releasePublic();
  await until(() => f.queued(originalUrl), 'The public lookup must have reached the blocked download queue.');
  assert.deepEqual(f.downloads, [blocker]);
  assert.ok(f.queued(waiting), 'An earlier audience download must still be waiting.');

  f.cache.lookup(username, {selectedPortrait:true});
  await until(() => f.width() === 1080, 'Selecting the running public job must start its queued HD download.');
  assert.deepEqual(f.downloads, [blocker, originalUrl], 'Only the promoted original may bypass the busy background slot.');
  assert.ok(f.queued(waiting), 'Promotion must leave unrelated background work queued.');
  assert.equal(f.ordinaryReleased(), false);
});

test('normal and priority background downloads share one slot while two distinct selected originals start together', async t => {
  const rightUsername = 'right_choice';
  const rightOriginal = `https://p16.tiktokcdn.com/tos-avt/${rightUsername}~original1080.png`;
  const f = await fixture(t, {
    originalUrls: [originalUrl, rightOriginal],
    publicGroups: name => [{rank:4,urls:[`https://p16.tiktokcdn.com/tos-avt/${name}~original1080.png`]}],
  });
  f.blockThumbnails();
  f.blockOriginals();
  const normal = thumbnailUrl('normal_active');
  const priority = thumbnailUrl('priority_waiting'), nextNormal = thumbnailUrl('normal_waiting');
  f.cache.observe(thumbnailEvent('normal_active'));
  await until(() => f.downloads.includes(normal), 'The normal background download must have started.');
  f.cache.observe({username:'priority_waiting',user:{avatarLarger:priority}});
  f.cache.observe(thumbnailEvent('normal_waiting'));
  assert.deepEqual(f.downloads, [normal], 'Normal and priority background work must have only one active download in total.');
  assert.ok(f.queued(priority));
  assert.ok(f.queued(nextNormal));

  f.cache.lookup(username, {selectedPortrait:true});
  f.cache.lookup(rightUsername, {selectedPortrait:true});
  f.releasePublic();
  await until(() => f.downloads.includes(originalUrl) && f.downloads.includes(rightOriginal),
    'Both distinct selected HD downloads must start before any blocked download is released.');
  assert.equal(f.downloads.length, 3, 'One background and two selected downloads must occupy the three slots.');
  assert.ok(f.queued(priority));
  assert.ok(f.queued(nextNormal));
  assert.equal(f.ordinaryReleased(), false);

  f.releaseOriginals();
  await until(() => f.width() === 1080 && f.cache.lookup(rightUsername, {cacheOnly:true}).avatarWidth === 1080,
    'Both selected owners must receive their downloaded HD originals.');
  assert.ok(f.queued(priority), 'Finishing a selected download must not open a second background slot.');
  assert.ok(f.queued(nextNormal));
});

test('a failed background download retries on first selection but failed selected downloads keep their cooldown', async t => {
  let clock = Date.now(), failuresLeft = 2;
  const groups = [{rank:4,urls:[originalUrl]}];
  const f = await fixture(t, {
    now: () => clock,
    beforeDownload(url) {
      if (url === originalUrl && failuresLeft-- > 0) throw new Error('Simulated CDN failure');
    },
  });
  f.releasePublic();
  f.cache.lookup(username, {visiblePortrait:true});
  await f.cache.idle(username);
  assert.deepEqual(f.downloads, [originalUrl], 'The background request must really attempt and fail its download.');

  f.cache.lookup(username, {selectedPortrait:true});
  await f.cache.idle(username);
  assert.deepEqual(f.downloads, [originalUrl, originalUrl], 'The first selection must retry the same URL before the background cooldown expires.');
  assert.notEqual(f.width(), 1080, 'The selected retry also fails; there is no cached HD fallback.');
  f.cache.lookup(username, {selectedPortrait:true});
  await f.cache.idle(username);
  assert.equal(f.downloads.length, 2, 'Immediate repeated selection must respect the selected failure cooldown.');

  // Bypass the outer profile retry timer so it cannot conceal a broken CDN cooldown.
  clock += 10000;
  assert.equal(await f.cache.applyOriginals(username, groups, {selectedPortrait:true}), false);
  assert.equal(f.downloads.length, 2, 'A repeated selected download must remain backed off during its twenty-second cooldown.');
  clock += 10001;
  assert.equal(await f.cache.applyOriginals(username, groups, {selectedPortrait:true}), true);
  assert.equal(f.downloads.length, 3, 'Polling during backoff must not extend the original cooldown.');
  assert.equal(f.width(), 1080, 'The original must become usable after the selected failure cooldown expires.');
});

test('early preparation leaves two slots for chosen posts ahead of queued audience lookups', async t => {
  const f = await fixture(t);
  f.cache.warm('first_viewer');
  f.cache.warm('second_viewer');
  f.cache.warm('queued_viewer');
  assert.deepEqual(f.publicRequests,['first_viewer']);
  f.cache.lookup(username,{selectedPortrait:true,forceRefresh:true});
  f.cache.lookup('right_choice',{selectedPortrait:true,forceRefresh:true});
  assert.deepEqual(f.publicRequests,['first_viewer',username,'right_choice']);
  f.releasePublic();
  await f.cache.idle();
});

test('both next-match and active originals have capacity while roster and audience work is blocked', async t => {
  const right = 'next_right';
  const activeNames = ['active_left', 'active_right'];
  const urls = new Map([username, right, ...activeNames].map(name =>
    [name, `https://p16.tiktokcdn.com/tos-avt/${name}~original1080.png`]));
  const audienceProfile = deferred();
  t.after(() => audienceProfile.resolve());
  const f = await fixture(t, {
    originalUrls: [...urls.values()],
    publicGroups: name => urls.has(name) ? [{ rank: 4, urls: [urls.get(name)] }] : [],
    beforePublic: name => urls.has(name) ? undefined : audienceProfile.promise,
  });
  f.blockThumbnails();
  const waitingThumb = thumbnailUrl('waiting_thumb');
  f.cache.observe(thumbnailEvent('slow_viewer'));
  f.cache.observe(thumbnailEvent('waiting_thumb'));
  assert.ok(f.queued(waitingThumb));
  f.cache.warm('slow_viewer');
  f.cache.lookup('queued_viewer', { visiblePortrait: true });
  f.cache.lookup('older_entrant_left', { entrantPortrait: true });
  f.cache.lookup('older_entrant_right', { entrantPortrait: true });

  const nextMatch = { nextMatchPortrait: true, visiblePortrait: true };
  f.cache.lookup(username, nextMatch);
  f.cache.lookup(right, nextMatch);
  assert.deepEqual(f.publicRequests, ['slow_viewer', 'older_entrant_left', 'older_entrant_right', username, right]);
  f.releasePublic();

  const activeMatch = { matchPortrait: true, selectedPortrait: true, visiblePortrait: true };
  const width = name => f.cache.lookup(name, { cacheOnly: true }).avatarWidth;
  for (const name of activeNames) f.cache.lookup(name, activeMatch);
  await until(() => [username, right, ...activeNames].every(name => width(name) === 1080),
    'All four originals must finish while the audience and roster work stays blocked.');
  assert.ok(f.queued(waitingThumb));
  assert.equal(f.ordinaryReleased(), false);
  assert.equal(f.publicRequests.includes('queued_viewer'), false);
  f.cache.lookup(username, activeMatch);
  f.cache.lookup(right, activeMatch);
  for (const name of [username, right]) {
    assert.equal(f.publicRequests.filter(request => request === name).length, 1, 'Promotion reuses ready HD.');
    assert.equal(f.downloads.filter(url => url === urls.get(name)).length, 1);
  }
  audienceProfile.resolve();
});

test('a failed background photo does not impose its cooldown on the first real selection', async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(),'post-vs-selected-retry-'));
  const requests = [];
  const cache = createDesktopPortraits({folder},{
    ...engine,
    ProfileSources: class {
      async get(name) { requests.push(name); return []; }
      close() {}
    },
    VsPortraits: class {cached(){return null;} async get(){return null;} close(){}},
  });
  t.after(()=>{cache.close();fs.rmSync(folder,{recursive:true,force:true});});
  cache.lookup(username,{visiblePortrait:true});
  await cache.idle(username);
  assert.equal(requests.length,1);
  cache.lookup(username,{visiblePortrait:true});
  assert.equal(requests.length,1,'Background polling must respect the failed request cooldown.');
  cache.lookup(username,{selectedPortrait:true});
  await cache.idle(username);
  assert.equal(requests.length,2,'The first selection retries without waiting ten seconds.');
  cache.lookup(username,{selectedPortrait:true});
  assert.equal(requests.length,2,'Repeated selected failures remain bounded.');
});

test('the first LIVE thumbnail does not discard an original of the same photo already loading', async t => {
  const f = await fixture(t);
  f.cache.lookup(username, {forceRefresh:true});
  await until(() => f.publicRequests.includes(username), 'The selected profile must be loading.');
  f.cache.observe(thumbnailEvent(username));
  f.releasePublic();
  await f.cache.idle(username);
  assert.equal(f.width(), 1080);
});

test('a retired LIVE thumbnail cannot discard the current original while it is loading', async t => {
  const f = await fixture(t);
  const oldUrl = 'https://p16.tiktokcdn.com/tos-avt/retired-photo~thumb72.png';
  f.cache.observe(thumbnailEvent(username, oldUrl));
  await f.cache.idle();
  f.cache.observe(thumbnailEvent(username));
  await f.cache.idle();
  f.cache.lookup(username, {forceRefresh:true,selectedPortrait:true});
  f.cache.observe(thumbnailEvent(username, oldUrl));
  f.releasePublic();
  await f.cache.idle(username);
  assert.equal(f.width(),1080);
});

test('a nested avatar alias invalidates a pending original when the real photo changes', async t => {
  const f = await fixture(t);
  f.cache.lookup(username, {forceRefresh:true,selectedPortrait:true});
  f.cache.observe({username,user:{avatar:'https://p16.tiktokcdn.com/tos-avt/replacement-photo~thumb72.png'}});
  f.releasePublic();
  await f.cache.idle(username);
  assert.equal(f.width(),72);
});

test('selecting a profile promotes its already running job to the HTML fallback', async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(),'post-vs-running-selection-'));
  const render = deferred();
  let fallbackCalls = 0;
  const cache = createDesktopPortraits({folder},{
    ...engine,
    ProfileSources: class {
      render = () => render.promise;
      get() { return render.promise; }
      async read() { fallbackCalls++; return []; }
      close() { render.resolve([]); }
    },
    VsPortraits: class {cached(){return null;} async get(){return null;} close(){}},
  });
  t.after(()=>{cache.close();fs.rmSync(folder,{recursive:true,force:true});});
  cache.lookup(username, {forceRefresh:true});
  cache.lookup(username, {forceRefresh:true,selectedPortrait:true});
  render.resolve([]);
  await cache.idle(username);
  assert.equal(fallbackCalls,1);
});

test('selected HD reaches the post while the profile page is still waiting', async t => {
  const f = await fixture(t, {quickOriginal:true});
  f.cache.lookup(username, {forceRefresh:true});
  f.cache.lookup(username, {forceRefresh:true, selectedPortrait:true});
  await until(() => f.width() === 1080, 'Selection should use the verified original immediately.');
  assert.equal(f.publicReleased(), false);
  assert.equal(f.downloads.filter(url => url === originalUrl).length, 1);
});

for (const options of [
  { selectedPortrait:true }, { matchPortrait:true }, { nextMatchPortrait:true }, { entrantPortrait:true },
]) {
  test(`a quick small portrait keeps the browser HD lookup alive (${Object.keys(options)[0]})`, async t => {
    const firstUrl = originalUrl.replace('original1080','medium512');
    const f = await fixture(t, { quickOriginal:true, mediumUrls:[firstUrl],
      quickGroups:() => [{rank:3,urls:[firstUrl]}],
    });
    f.cache.lookup(username, options);
    await until(() => f.width() === 512, 'Show the first available photo immediately.');
    assert.equal(f.publicReleased(), false);
    f.releasePublic();
    await f.cache.idle(username);
    assert.equal(f.width(),1080,'A successful smaller result must not discard the pending sharper source.');
  });
}

test('an accepted entrant with no event image shows a verified public thumbnail while waiting for more', async t => {
  const f = await fixture(t, {quickOriginal: true, quickGroups: () => [{ rank: 1, urls: [thumbnailUrl(username)] }] });
  f.cache.lookup(username, { entrantPortrait: true });
  await until(() => f.width() === 72, 'The public fallback is still a real photo.');
  assert.equal(f.publicReleased(), false);
  f.releasePublic();
  await f.cache.idle(username);
  assert.equal(f.width(), 1080);
});

test('a late browser HD result cannot replace a newly observed photo identity', async t => {
  const mediumUrl = originalUrl.replace('original1080','medium512');
  const f = await fixture(t, { quickOriginal:true, mediumUrls:[mediumUrl],
    quickGroups:() => [{rank:3,urls:[mediumUrl]}],
  });
  f.cache.lookup(username,{selectedPortrait:true,matchPortrait:true});
  await until(()=>f.width()===512,'The first verified photo should be visible.');
  f.cache.observe(thumbnailEvent(username,'https://p16.tiktokcdn.com/tos-avt/new-photo~thumb72.png'));
  f.releasePublic();
  await f.cache.idle(username);
  assert.equal(f.width(),72);
  assert.match(f.cache.lookup(username,{cacheOnly:true}).avatarIdentity,/new-photo/);
  assert.equal(f.downloads.includes(originalUrl),false,'Do not fetch the retired original after a real photo change.');
});

test('an empty browser result still accepts the delayed public HTML original', async t => {
  const quick = deferred();
  const f = await fixture(t,{quickOriginal:true,publicGroups:()=>[],beforeQuick:()=>quick.promise});
  t.after(()=>quick.resolve());
  f.cache.lookup(username,{selectedPortrait:true});
  f.releasePublic();
  await new Promise(setImmediate);
  quick.resolve();
  await f.cache.idle(username);
  assert.equal(f.width(),1080);
});

test('the other race branch cannot retire the photo already established by the first source', async t => {
  const staleUrl = 'https://p16.tiktokcdn.com/tos-avt/stale-photo~original1080.png';
  const f = await fixture(t, {quickOriginal:true,originalUrls:[originalUrl,staleUrl],
    quickGroups:()=>[{rank:3,urls:[thumbnailUrl(username)]}],
    publicGroups:()=>[{rank:4,urls:[staleUrl]}],
  });
  f.cache.lookup(username,{selectedPortrait:true});
  await until(()=>f.width()===72,'The first source should establish the visible photo identity.');
  const identity = f.cache.lookup(username,{cacheOnly:true}).avatarIdentity;
  f.releasePublic();
  await f.cache.idle(username);
  assert.equal(f.width(),72);
  assert.equal(f.cache.lookup(username,{cacheOnly:true}).avatarIdentity,identity);
  assert.equal(f.downloads.includes(staleUrl),false);
});

test('a selected profile without a renderer reuses its single public HTML read', async t => {
  const f = await fixture(t, { htmlOnly: true, publicGroups: () => [{ rank: 2, urls: [originalUrl] }] });
  f.cache.lookup(username, { matchPortrait: true, selectedPortrait: true });
  f.releasePublic();
  await f.cache.idle(username);
  assert.deepEqual(f.publicRequests, [username]);
  assert.deepEqual(f.downloads, [originalUrl]);
  assert.equal(f.width(), 1080, 'The existing HTML candidate still qualifies after its bytes are verified.');
});

test('an undersized first candidate does not hide another signed HD variant of the same portrait', async t => {
  const small = thumbnailUrl(username);
  const f = await fixture(t, {publicGroups:()=>[{rank:4,urls:[small,originalUrl]}]});
  f.cache.lookup(username,{matchPortrait:true,selectedPortrait:true});
  f.releasePublic();
  await f.cache.idle(username);
  assert.equal(f.width(),1080);
  assert.deepEqual(f.downloads,[small,originalUrl]);
});

test('a verified public response tries alternative CDN paths when its first portrait is undersized', async t => {
  const first = 'https://p16.tiktokcdn.com/tos-avt/public-small~thumbnail.png';
  const f = await fixture(t, { publicGroups: () => [
    { rank: 4, urls: [first] }, { rank: 3, urls: [originalUrl] },
  ] });
  f.cache.observe(thumbnailEvent(username));
  await f.cache.idle(username);
  f.releasePublic();
  f.cache.lookup(username, { entrantPortrait: true });
  await f.cache.idle(username);
  assert.equal(f.downloads.includes(first), false, 'A matching current asset is tried before a different-path thumbnail.');
  assert.ok(f.downloads.includes(originalUrl));
  assert.equal(f.width(), 1080);
});

test('an available VS cached original is adopted before a slow public source resolves',
  { timeout: 5000 }, async t => {
    const f = await fixture(t);
    f.cache.observe(thumbnailEvent(username));
    await f.cache.idle();
    assert.equal(f.width(), 72);
    const identity = f.cache.lookup(username, { cacheOnly: true }).avatarIdentity;
    const downloadCount = f.downloads.length;
    f.offerCachedOriginal();

    f.cache.lookup(username, { forceRefresh: true });
    await until(() => f.width() === 1080,
      'A verified cached original must be imported without waiting for a public page.');
    assert.equal(f.publicReleased(), false, 'The public source is still blocked.');
    assert.equal(f.downloads.length, downloadCount, 'Cached bytes must not require another download.');
    assert.equal(f.cache.lookup(username, { cacheOnly: true }).avatarIdentity, identity);
    const row = f.cache.lookup(username, { cacheOnly: true });
    assert.deepEqual(fs.readFileSync(f.cache.file(path.basename(row.avatar))), f.original,
      'The served cache entry must contain the real 1080 source bytes.');

    f.releasePublic();
    await f.cache.idle();
    assert.equal(f.width(), 1080);
  });

test('a changed participant LIVE original bypasses an old pending public lookup', async t => {
  const next = 'https://p16.tiktokcdn.com/tos-avt/changed-live-identity~original1080.png';
  const f = await fixture(t, {originalUrls:[originalUrl,next]});
  f.cache.observe(thumbnailEvent(username));
  await until(()=>f.width()===72,'initial small photo visible');
  f.cache.lookup(username,{matchPortrait:true,selectedPortrait:true});
  await until(()=>f.publicRequests.length>0,'old public lookup starts');
  f.cache.observe({username,user:{avatarThumb:thumbnailUrl('changed-live-identity'),avatarLarger:next}});
  await until(()=>f.width()===1080,'new LIVE HD must not wait for old page');
  assert.equal(f.publicReleased(),false);
  assert.match(f.cache.lookup(username,{cacheOnly:true}).avatarIdentity,/changed-live-identity/);
  f.releasePublic();
  await f.cache.idle(username);
  assert.match(f.cache.lookup(username,{cacheOnly:true}).avatarIdentity,/changed-live-identity/);
  assert.equal(f.downloads.includes(originalUrl),false,'late old source cannot replace new photo');
});

test('an accepted entrant retains HD priority when a new photo arrives after its old lookup completed', async t => {
  const next = 'https://p16.tiktokcdn.com/tos-avt/later-live-identity~original1080.png';
  const f = await fixture(t,{originalUrls:[originalUrl,next]});
  f.releasePublic();
  f.cache.lookup(username,{entrantPortrait:true,visiblePortrait:true});
  await f.cache.idle(username);
  assert.equal(f.width(),1080);
  f.cache.observe({username,user:{avatarThumb:thumbnailUrl('later-live-identity'),avatarLarger:next}});
  await until(()=>f.cache.lookup(username,{cacheOnly:true}).avatarIdentity.includes('later-live-identity')&&f.width()===1080,
    'changed entrant must reacquire real original without a new match or polling refresh');
  assert.ok(f.downloads.includes(next));
});

test('a KATIL lookup uses a delivered medium-field original without waiting for the public page', async t => {
  const f = await fixture(t);
  f.cache.observe({ username, user: { avatarMedium: [thumbnailUrl(username), originalUrl] } });
  await f.cache.idle(username);
  assert.equal(f.width(), 72, 'The first available rendition is a thumbnail.');
  f.cache.lookup(username, { entrantPortrait: true });
  await until(() => f.width() === 1080, 'Measure all supplied renditions before relying on a public page.');
  assert.equal(f.publicReleased(), false);
});

test('warming a viewer recovers a delivered original before selection in the bounded audience lane', async t => {
  const f = await fixture(t);
  f.cache.observe({ username, user: { avatarMedium: [thumbnailUrl(username), originalUrl] } });
  await f.cache.idle(username);
  assert.equal(f.width(), 72);
  f.cache.warm(username);
  await until(() => f.width() === 1080, 'The viewer has an original furnished by the event itself.');
  assert.equal(f.publicReleased(), false);
});

test('a later same-photo candidate can upgrade an entrant with no second KATIL or resolved public request', async t => {
  const f = await fixture(t);
  f.cache.observe(thumbnailEvent(username));
  await f.cache.idle(username);
  f.cache.lookup(username, { entrantPortrait: true });
  await until(() => f.publicRequests.includes(username), 'The public request is still in progress.');
  f.cache.observe({ username, user: { avatarMedium: originalUrl, avatarThumb: thumbnailUrl(username) } });
  await until(() => f.width() === 1080, 'A new URL for the same photo must use the entrant lane.');
  assert.equal(f.publicReleased(), false);
});

test('an entrant checks every delivered thumbnail-field rendition when public profile sources are unavailable', async t => {
  const f = await fixture(t, { publicGroups: () => [] });
  f.cache.observe({ username, user: { avatarThumb: { urlList: [thumbnailUrl(username), originalUrl] } } });
  await f.cache.idle(username);
  assert.equal(f.width(), 72, 'The first thumbnail remains immediately visible.');
  f.cache.lookup(username, { entrantPortrait: true });
  await until(() => f.downloads.includes(originalUrl), 'A field label must not hide a second, truly large rendition.');
  await until(() => f.width() === 1080, 'Only the decoded actual original qualifies as HD.');
  assert.equal(f.publicReleased(), false, 'LIVE-delivered originals do not depend on the profile page.');
});

test('a later thumbnail-field original upgrades the current match without another join or source response', async t => {
  const f = await fixture(t, { publicGroups: () => [] });
  f.cache.observe(thumbnailEvent(username));
  await f.cache.idle(username);
  f.cache.lookup(username, { matchPortrait: true });
  await until(() => f.publicRequests.includes(username), 'The profile lookup is pending.');
  f.cache.observe({ username, user: { avatarThumb: { urlList: [thumbnailUrl(username), originalUrl] } } });
  await until(() => f.width() === 1080, 'A second live candidate must work independently of the pending public read.');
  assert.equal(f.publicReleased(), false);
});

test('a public result under HD cannot retire a known visible photo before the alternate source succeeds', async t => {
  const limited = 'https://p16.tiktokcdn.com/tos-avt/limited~small.png';
  const f = await fixture(t, { quickOriginal: true, quickGroups: () => [{ rank: 4, urls: [limited] }] });
  f.cache.observe(thumbnailEvent(username));
  await f.cache.idle(username);
  f.cache.lookup(username, { matchPortrait: true });
  await until(() => f.downloads.includes(limited), 'The fast public source should be measured.');
  await new Promise(setImmediate);
  f.releasePublic();
  await f.cache.idle(username);
  assert.equal(f.width(), 1080, 'A wrong-size response must not invalidate the better rendition.');
});

test('a verified profile measures the current asset before a different 512 rendition can retire it', async t => {
  const alternate = 'https://p16.tiktokcdn.com/tos-avt/alternate-profile-path~medium512.png';
  const f = await fixture(t, { mediumUrls: [alternate],
    publicGroups: () => [{ rank: 4, urls: [alternate, originalUrl] }],
  });
  f.cache.observe(thumbnailEvent(username));
  await f.cache.idle(username);
  assert.equal(f.width(), 72);
  const identity = f.cache.lookup(username, {cacheOnly: true}).avatarIdentity;
  f.cache.lookup(username, { matchPortrait: true });
  f.releasePublic();
  await f.cache.idle(username);
  assert.equal(f.width(), 1080, 'The existing identity offered an actual original and must not be retired early.');
  assert.equal(f.cache.lookup(username, {cacheOnly: true}).avatarIdentity, identity);
  assert.equal(f.downloads.includes(alternate), false, 'Stop once the current asset reaches the requested true dimensions.');
});

test('a lookup started by a changed LIVE thumbnail cannot restore its known previous original', async t => {
  const nextThumb = thumbnailUrl('replacement-avatar');
  const nextOriginal = 'https://p16.tiktokcdn.com/tos-avt/replacement-avatar~original1080.png';
  const f = await fixture(t, { originalUrls: [originalUrl, nextOriginal] });
  f.releasePublic();
  f.cache.lookup(username, { selectedPortrait: true });
  await f.cache.idle(username);
  assert.equal(f.width(), 1080);

  f.cache.observe({ username, user: { avatarThumb: nextThumb } });
  await f.cache.idle(username);
  assert.deepEqual(f.publicRequests, [username, username]);
  assert.equal(f.width(), 72);
  assert.match(f.cache.lookup(username, { cacheOnly: true }).avatarIdentity, /replacement-avatar/);

  f.cache.observe({ username, user: { avatarThumb: nextThumb, avatarLarger: nextOriginal } });
  await f.cache.idle(username);
  assert.equal(f.width(), 1080);
  assert.match(f.cache.lookup(username, { cacheOnly: true }).avatarIdentity, /replacement-avatar/);
});

test('a completed empty public document releases its slot without the old eighteen-second wait', {timeout:4000}, async () => {
  let destroyed = false;
  class Window {
    constructor(){this.webContents=new EventEmitter();this.webContents.setWindowOpenHandler=()=>{};
      this.webContents.getURL=()=>`https://www.tiktok.com/@${username}`;
      this.webContents.isLoadingMainFrame=()=>false;
      this.webContents.executeJavaScript=async()=>({emptyProfile:true,blocked:false});}
    async loadURL(){queueMicrotask(()=>this.webContents.emit('dom-ready'));}
    isDestroyed(){return destroyed;}
    destroy(){destroyed=true;}
  }
  const partition={setPermissionRequestHandler(){},setPermissionCheckHandler(){},on(){}};
  const sources=createDesktopSources({BrowserWindow:Window,session:{fromPartition:()=>partition},timeout:18000,isSelected:()=>false});
  const start=Date.now();
  try{assert.deepEqual(await sources.get(username),[]);assert.ok(Date.now()-start<3000);assert.equal(destroyed,true);}
  finally{sources.close();}
});
