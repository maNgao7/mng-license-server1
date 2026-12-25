import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { createHash, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';

const require = createRequire(import.meta.url);
const { createDesktopPortraits } = require('../tools/desktop-portraits.cjs');
const { createPortraitIndexReader } = require('../tools/launcher-portraits.cjs');
const engine = require('../tools/runtime/lib/portrait-engine.cjs');
const sharp = require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
const username = 'arena_choice';
const url = (name, rendition) => `https://p16.tiktokcdn.com/tos-avt/${name}~${rendition}.png`;
const thumb = name => url(name, 'thumb72');
const original = name => url(name, 'original1080');
const event = (name, urls = [thumb(name)]) => ({ username: name, user: { avatarThumb: { urlList: urls } } });
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

async function until(check, message) {
  const deadline = performance.now() + 1500;
  do {
    if (check()) return;
    await delay(5);
  } while (performance.now() < deadline);
  assert.fail(message);
}

async function fixture(t, { publicGroups = () => [], quickGroups, beforeDownload = () => {} } = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'arena-hd-'));
  const small = await sharp({ create: { width: 72, height: 72, channels: 3, background: '#806060' } }).png().toBuffer();
  const hd = await sharp({ create: { width: 1080, height: 1080, channels: 3, background: '#608060' } }).png().toBuffer();
  const images = new Map(), downloads = [], publicRequests = [], gates = [];
  const publicGate = deferred();
  let imageCache, publicReleased = false;

  // Keep the production identity, byte validation, SHA cache and both queues.
  // Replace every network provider: no LIVE, public/CDN or local VS requests.
  const cache = createDesktopPortraits({ folder }, {
    ...engine,
    PortraitCache: class extends engine.PortraitCache {
      constructor(directory, options) {
        super(directory, { ...options, download: async address => {
          downloads.push(address);
          await beforeDownload(address);
          return { bytes: images.get(address) || small, extension: 'png' };
        } });
        imageCache = this;
      }
    },
    ProfileSources: class {
      constructor() {
        if (quickGroups) {
          this.render = () => publicGate.promise;
          this.read = async name => quickGroups(name);
        }
      }
      async get(name) {
        publicRequests.push(name);
        await publicGate.promise;
        return publicGroups(name);
      }
      close() { publicGate.resolve(); }
    },
    VsPortraits: class { cached() { return null; } async get() { return null; } close() {} },
  });
  t.after(async () => {
    for (const gate of gates) gate.resolve();
    publicGate.resolve();
    cache.close();
    await cache.idle();
    fs.rmSync(folder, { recursive: true, force: true });
  });
  return {
    cache, folder, small, hd, images, downloads, publicRequests,
    row: (name = username) => cache.lookup(name, { cacheOnly: true }),
    queued: address => imageCache.jobs.some(job => job.url === address),
    gate() { const gate = deferred(); gates.push(gate); return gate; },
    releasePublic() { publicReleased = true; publicGate.resolve(); },
    publicReleased: () => publicReleased,
    bytes(row) { return fs.readFileSync(cache.file(path.basename(row.avatar))); },
  };
}

test('selected two-URL thumbnail returns 72px immediately and replaces it with actual second-candidate 1080 before the public source', async t => {
  const f = await fixture(t);
  f.images.set(original(username), f.hd);
  const updates = [];
  f.cache.subscribePortraits(name => { if (name === username) updates.push(f.row()); });
  f.cache.observe(event(username, [thumb(username), original(username)]));
  await f.cache.idle(username);
  assert.equal(f.row().avatarWidth, 72);
  const started = performance.now();
  const immediate = f.cache.lookup(username, { selectedPortrait: true });
  assert.equal(immediate.avatarWidth, 72, 'Selection synchronously returns the already available small photo.');
  assert.deepEqual(f.bytes(immediate), f.small);
  await until(() => f.row().avatarWidth === 1080, 'The delivered second candidate must not wait for a public read.');
  t.diagnostic(`fixture selected-to-HD latency: ${(performance.now() - started).toFixed(1)}ms; public source still blocked`);
  assert.equal(f.publicReleased(), false);
  assert.deepEqual(f.downloads, [thumb(username), original(username)], 'Only delivered URLs may be downloaded, unchanged.');
  assert.deepEqual(updates.map(row => row.avatarWidth), [72, 1080]);
  assert.equal(f.row().avatarIdentity, immediate.avatarIdentity);
  assert.equal(digest(f.bytes(f.row())), digest(f.hd));
  assert.equal((await sharp(f.bytes(f.row())).metadata()).width, 1080);
});

for (const shortSource of ['72x72', '1080x72']) {
  test(`source supplies no HD (${shortSource}): selected small fallback is immediate and measured width stays 72`, async t => {
    const f = await fixture(t, { publicGroups: () => [{ rank: 4, urls: [original(username)] }] });
    if (shortSource === '1080x72') {
      f.images.set(original(username), await sharp({ create: {
        width: 1080, height: 72, channels: 3, background: '#806060',
      } }).png().toBuffer());
    }
    f.cache.observe(event(username));
    await f.cache.idle(username);
    const immediate = f.cache.lookup(username, { selectedPortrait: true });
    assert.equal(immediate.avatarWidth, 72);
    assert.ok(immediate.avatar);
    f.releasePublic();
    await f.cache.idle(username);
    assert.equal(f.row().avatarWidth, 72, 'A large URL label or long edge does not establish a 512px short edge.');
    assert.equal(f.row().avatarIdentity, immediate.avatarIdentity);
    assert.equal(f.cache.hasFreshOriginal(username), false);
    const measured = await sharp(f.bytes(f.row())).metadata();
    assert.equal(Math.min(measured.width, measured.height), 72);
    assert.ok(f.downloads.includes(original(username)), 'Measure the supplied candidate even when its name suggests HD.');
  });
}

test('selection during a warm multi-candidate download promotes subsequent HD ahead of blocked background work', async t => {
  let firstCandidate, blocker;
  const alternate = url(username, 'another72');
  const blocked = thumb('background_blocker');
  const f = await fixture(t, { beforeDownload: address => address === alternate ? firstCandidate.promise
    : address === blocked ? blocker.promise : undefined });
  firstCandidate = f.gate(); blocker = f.gate();
  f.images.set(original(username), f.hd);
  f.cache.observe(event(username, [thumb(username), alternate, original(username)]));
  await f.cache.idle(username);
  f.cache.warm(username);
  await until(() => f.downloads.includes(alternate), 'The warm candidate must already occupy the background lane.');
  f.cache.observe(event('background_blocker'));
  assert.ok(f.queued(blocked));
  const immediate = f.cache.lookup(username, { selectedPortrait: true });
  assert.equal(immediate.avatarWidth, 72);
  const started = performance.now();
  firstCandidate.resolve();
  await until(() => f.downloads.includes(blocked), 'Earlier ordinary work should hold the background lane.');
  await until(() => f.row().avatarWidth === 1080, 'The next candidate must use the current selected priority, not the captured warm priority.');
  t.diagnostic(`fixture promoted continuation-to-HD latency: ${(performance.now() - started).toFixed(1)}ms; background and public still blocked`);
  assert.equal(f.publicReleased(), false);
  assert.equal(f.row('background_blocker').avatarWidth, undefined);
  assert.equal(f.downloads.filter(address => address === original(username)).length, 1);
  assert.equal(f.row().avatarIdentity, immediate.avatarIdentity);
});

test('an already queued public HD download is promoted on selection while audience work remains blocked', async t => {
  let blocker;
  const f = await fixture(t, {
    publicGroups: () => [{ rank: 4, urls: [original(username)] }],
    beforeDownload: address => address === thumb('slow_audience') ? blocker.promise : undefined,
  });
  blocker = f.gate();
  f.images.set(original(username), f.hd);
  f.cache.observe(event(username));
  await f.cache.idle(username);
  f.cache.observe(event('slow_audience'));
  await until(() => f.downloads.includes(thumb('slow_audience')), 'Audience slot must be busy.');
  f.cache.warm(username);
  f.releasePublic();
  await until(() => f.queued(original(username)), 'Warm public result must reach the busy download queue.');
  const started = performance.now();
  assert.equal(f.cache.lookup(username, { selectedPortrait: true }).avatarWidth, 72);
  await until(() => f.row().avatarWidth === 1080, 'Selection must promote the same pending URL without duplicating its download.');
  t.diagnostic(`fixture queued selection-to-HD latency: ${(performance.now() - started).toFixed(1)}ms; audience still blocked`);
  assert.equal(f.row('slow_audience').avatarWidth, undefined);
  assert.equal(f.downloads.filter(address => address === original(username)).length, 1);
});

test('active pair and next-pair prefetch obtain separate HD capacity while roster and background sources are busy', async t => {
  const f = await fixture(t);
  const names = ['active_left', 'active_right', 'next_left', 'next_right'];
  for (const name of names) {
    f.images.set(original(name), f.hd);
    f.cache.observe(event(name, [thumb(name), original(name)]));
    await f.cache.idle(name);
  }
  let blocker;
  // Public sources remain unresolved in every lane, including the roster.
  for (let i = 0; i < 6; i++) f.cache.lookup(`roster_${i}`, { entrantPortrait: true });
  f.cache.warm('audience_profile');
  const started = performance.now();
  for (const [index, name] of names.entries()) {
    assert.equal(f.cache.lookup(name, index < 2 ? { matchPortrait: true } : { nextMatchPortrait: true }).avatarWidth, 72);
  }
  await until(() => names.every(name => f.row(name).avatarWidth === 1080), 'Active and next-pair originals must bypass unresolved roster/public work.');
  t.diagnostic(`fixture active/next pair HD latency: ${(performance.now() - started).toFixed(1)}ms; roster/public sources still blocked`);
  assert.equal(f.publicReleased(), false);
  assert.ok(names.every(name => f.downloads.includes(original(name))));
  const portraits = names.map(name => f.row(name).avatar);
  assert.equal(new Set(portraits).size, 1, 'Identical bytes share one SHA content file across distinct profile identities.');
  assert.equal(new Set(names.map(name => f.row(name).avatarIdentity)).size, names.length);
  const index = JSON.parse(fs.readFileSync(path.join(f.folder, 'content-index.json'), 'utf8'));
  assert.equal(path.basename(portraits[0]), 'portrait-' + index[digest(f.hd)]);
});

test('selected photo changes while old HD is downloading: new 1080 arrives first and retired bytes cannot replace it', async t => {
  let oldDownload;
  const replacement = 'replacement_photo';
  const f = await fixture(t, { beforeDownload: address => address === original(username) ? oldDownload.promise : undefined });
  oldDownload = f.gate();
  f.images.set(original(username), f.hd);
  f.images.set(original(replacement), await sharp({ create: {
    width: 1080, height: 1080, channels: 3, background: '#604080',
  } }).png().toBuffer());
  f.cache.observe(event(username, [thumb(username), original(username)]));
  await f.cache.idle(username);
  f.cache.lookup(username, { selectedPortrait: true });
  await until(() => f.downloads.includes(original(username)), 'Old selected HD must be in flight.');
  f.cache.observe(event(username, [thumb(replacement), original(replacement)]));
  await until(() => f.row().avatarWidth === 1080 && f.row().avatarIdentity.includes(replacement), 'Changed selected identity must acquire HD before the old download or public read finishes.');
  const latest = f.row();
  assert.equal(f.publicReleased(), false);
  oldDownload.resolve();
  f.releasePublic();
  await f.cache.idle(username);
  assert.equal(f.row().avatarIdentity, latest.avatarIdentity);
  assert.equal(f.row().avatar, latest.avatar);
  assert.equal(digest(f.bytes(f.row())), digest(f.images.get(original(replacement))));
});

test('a stale public original cannot restore a retired identity after the selected LIVE photo changes', async t => {
  const replacement = 'new_live_photo';
  const f = await fixture(t, {
    quickGroups: () => [{ rank: 3, urls: [thumb(username)] }],
    publicGroups: () => [{ rank: 4, urls: [original(username)] }],
  });
  f.images.set(original(username), f.hd);
  f.images.set(original(replacement), f.hd);
  f.cache.observe(event(username));
  await f.cache.idle(username);
  f.cache.lookup(username, { selectedPortrait: true });
  await until(() => f.publicRequests.includes(username), 'The old public lookup must already be pending.');
  f.cache.observe(event(username, [thumb(replacement), original(replacement)]));
  await until(() => f.row().avatarWidth === 1080 && f.row().avatarIdentity.includes(replacement), 'The new delivered source must take priority.');
  f.releasePublic();
  await f.cache.idle(username);
  assert.ok(f.row().avatarIdentity.includes(replacement));
  assert.equal(f.downloads.includes(original(username)), false, 'Reject stale public identity before downloading it.');
});

test('launcher reader hands off the ready small file and refreshes the selected identity/HD snapshot without changing bytes', async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'arena-launcher-hd-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  let clock = 10000;
  const reader = createPortraitIndexReader(folder, () => clock);
  const write = async (width, identity) => {
    const id = randomUUID();
    const bytes = await sharp({ create: { width, height: width, channels: 3, background: '#608060' } }).png().toBuffer();
    fs.writeFileSync(path.join(folder, id + '.png'), bytes);
    const row = { username, width, identity, image: `/widget/gift-assets/portrait-${id}.png` };
    fs.writeFileSync(path.join(folder, 'people-v1.json'), JSON.stringify({ schemaVersion: 1, people: [row] }));
    return { row, bytes };
  };
  const small = await write(72, 'cdn:/tos-avt/first');
  assert.equal(reader.lookup(username).width, 72);
  assert.deepEqual(reader.read(path.basename(small.row.image)), small.bytes);
  const hd = await write(1080, 'cdn:/tos-avt/changed');
  assert.equal(reader.lookup(username).identity, small.row.identity, 'The existing bounded one-second snapshot interval is retained.');
  clock += 1001;
  const selected = reader.lookup(username);
  assert.equal(selected.width, 1080);
  assert.equal(selected.identity, hd.row.identity);
  assert.equal(digest(reader.read(path.basename(selected.image))), digest(hd.bytes));
  fs.unlinkSync(path.join(folder, path.basename(selected.image).replace(/^portrait-/, '')));
  assert.equal(reader.lookup(username), null, 'A missing portrait file must not be advertised as ready HD.');
});
