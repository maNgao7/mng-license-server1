'use strict';

const path = require('node:path');
const { createHash } = require('node:crypto');
const SHARED_PORTRAITS = path.join(__dirname, 'runtime/lib/portrait-engine.cjs');
const { candidateIdentity } = require('./portrait-cache/portrait-identity.cjs');
const handle = value => String(value || '').trim().replace(/^@/, '').toLowerCase();
const MAX_ROSTER_WORK = 40 + 2 * 256;
const MATCH_PORTRAIT_WIDTH = 768;
const originalKeys = urls => new Set(urls.map(url => {
  try { return createHash('sha256').update(new URL(url).href).digest('hex'); } catch { return ''; }
}));

function createDesktopPortraits(options = {}, sharedEngine) {
  const engine = sharedEngine || options.engine || require(path.join(path.dirname(SHARED_PORTRAITS), 'portrait-engine.cjs'));
  const pending = new Map(), nextRefresh = new Map(), queue = [];
  const jobs = new Map();
  const activeEntrants = new Set();
  const retryTimers = new Map();
  const observations = new Map();
  const warmStarts = [];
  let sources, backgroundJob, active = 0, closed = false;
  // The shared engine validates, deduplicates and persists the actual bytes.
  // Its normal priority is also used by audience thumbnails, so add a local
  // chosen-photo lane without changing the installed Launcher's cache.
  class SelectionPortraitCache extends engine.PortraitCache {
    promoteOriginals(urls) {
      const keys = originalKeys(urls);
      for (const job of this.jobs) if (keys.has(job.key)) job.priority = 'selected';
      this.pump();
    }
    getOne(url, priority, forceRefresh) {
      const key = createHash('sha256').update(url.href).digest('hex');
      const queued = this.jobs.find(job => job.key === key);
      if (priority === 'selected' && this.pending.has(key)) {
        if (queued) { queued.priority = 'selected'; this.pump(); }
        return this.pending.get(key);
      }
      if (queued?.priority === 'selected') return this.pending.get(key);
      if (priority === 'selected' && !this.selectedAttempts?.has(key)) this.failures.delete(key);
      return super.getOne(url, priority, forceRefresh);
    }
    run(job) {
      this.selectedAttempts ||= new Set();
      if (job.priority === 'selected') this.selectedAttempts.add(job.key);
      else this.selectedAttempts.delete(job.key);
      while (this.selectedAttempts.size > 128) this.selectedAttempts.delete(this.selectedAttempts.values().next().value);
      return super.run(job);
    }
    pump() {
      while (!this.closed && this.active < 5 && this.jobs.length) {
        let index = (this.activeSelected || 0) < 2
          ? this.jobs.findIndex(job => job.priority === 'selected') : -1;
        if (index < 0 && (this.activeRoster || 0) < 2) {
          index = this.jobs.findIndex(job => job.priority !== 'selected' &&
            [...activeEntrants].some(entry => entry.originalKeys?.has(job.key)));
        }
        const rosterDownload = index >= 0 && this.jobs[index].priority !== 'selected';
        if (index < 0 && this.active - (this.activeSelected || 0) - (this.activeRoster || 0) < 1) {
          const nextOriginals = backgroundJob?.nextMatch && backgroundJob.originalKeys;
          if (nextOriginals) index = this.jobs.findIndex(job => job.priority !== 'selected' && nextOriginals.has(job.key));
          if (index < 0) index = this.jobs.findIndex(job => job.priority !== 'selected');
        }
        if (index < 0) return;
        const [job] = this.jobs.splice(index, 1), selected = job.priority === 'selected';
        this.active++;
        if (job.priority) this.activePriority++; else this.activeNormal++;
        if (selected) this.activeSelected = (this.activeSelected || 0) + 1;
        if (rosterDownload) this.activeRoster = (this.activeRoster || 0) + 1;
        this.run(job).finally(() => {
          this.pending.delete(job.key); this.active--;
          if (job.priority) this.activePriority--; else this.activeNormal--;
          if (selected) this.activeSelected--;
          if (rosterDownload) this.activeRoster--;
          this.pump();
        });
      }
    }
  }
  // LIVE thumbnails remain immediate. Public profile-page work is reserved
  // for the profiles the broadcaster is selecting or actually displaying.
  class VisibleProfileSources extends engine.ProfileSources {
    constructor(config) { super(config); sources = this; }
    get() { return Promise.resolve([]); }
  }
  const partition = options.session?.fromPartition?.('tikmng-profile-portraits');
  const profileReader = typeof partition?.fetch === 'function' ? new engine.ProfileSources({
    fetch: (url, init) => partition.fetch(url.href, { ...init, headers: { Accept: 'text/html' } }),
  }) : null;
  const cache = require('./portrait-cache/widget-portraits.cjs').createWidgetPortraits({
    ...options, engine: { ...engine, PortraitCache: SelectionPortraitCache, ProfileSources: VisibleProfileSources,
      createDesktopPortraits: context => require('./portrait-cache/desktop-sources.cjs').createDesktopPortraits({
        ...context, profileReader, log:options.log, isSelected: name => Boolean(jobs.get(name)?.selected),
      }) },
  });
  const selectedSources = new engine.ProfileSources({now:options.now, render:sources?.render});
  const entrantSources = new engine.ProfileSources({now:options.now, render:sources?.render});
  const knownOriginals = new engine.VsPortraits(options);

  function pump() {
    while (!closed && active < 5) {
      const index = queue.findIndex(job => {
        if (job.selected) return active - activeEntrants.size - Number(Boolean(backgroundJob)) < 3;
        if (job.entrant && !job.nextMatch) return activeEntrants.size < 2;
        return !backgroundJob;
      });
      if (index < 0) return;
      const [job] = queue.splice(index, 1);
      active++;
      if (!job.selected && job.entrant && !job.nextMatch) activeEntrants.add(job);
      else if (!job.selected) backgroundJob = job;
      void load(job);
    }
  }

  async function load(job) {
    let upgraded = false;
    const started = Date.now();
    try {
      const observedBefore = observations.get(job.username);
      const known = knownOriginals.cached?.(job.username, engine.portraitCandidates(observedBefore?.data || {}).flatMap(g => g.urls));
      if (known) upgraded = cache.applyCachedOriginal(job.username, known.bytes, known.url);
      const identityBefore = cache.observationIdentity(job.username);
      const source = job.selected ? selectedSources : activeEntrants.has(job) ? entrantSources : sources;
      const rendered = engine.ProfileSources.prototype.get.call(source, job.username, {
        preferRender: true, forceRefresh: true,
      });
      // A click may promote a lookup that is already waiting on the browser.
      // Race a bounded public profile read against that same in-flight lookup.
      let startQuick, quickStarted = false;
      const quick = new Promise(resolve => { startQuick = resolve; });
      const htmlOriginals = groups => groups.filter(group => group.rank >= 2)
        .map(group => ({ ...group, rank: Math.max(3, group.rank) }));
      job.promote = () => {
        if (profileReader || quickStarted || !source.render || typeof source.read !== 'function') return;
        quickStarted = true;
        startQuick(Promise.resolve().then(() => source.read(job.username)).then(htmlOriginals).catch(() => []));
      };
      if (job.selected || job.nextMatch || job.visible || job.entrant) job.promote();
      const browser = rendered.catch(() => []);
      const first = await Promise.race([
        browser.then(groups => ({ groups, fromBrowser: true })),
        quick.then(groups => ({ groups, fromBrowser: false })),
      ]);
      async function apply(groups) {
        if (closed || !groups.length) return false;
        const latest = observations.get(job.username);
        if (latest !== observedBefore && latest?.identity !== candidateIdentity(groups)) return false;
        // Like the released Teke Tek cache, reject a stale source after a
        // newer LIVE photo or the other race branch established an identity.
        const identity = cache.observationIdentity(job.username);
        if (identity !== identityBefore && identity !== candidateIdentity(groups)) return false;
        job.groups = groups;
        if (backgroundJob === job || activeEntrants.has(job)) job.originalKeys = originalKeys(groups.flatMap(group => group.urls));
        return cache.applyOriginals(job.username, groups, {
          forceRefresh: true, selectedPortrait: () => job.selected,
          preferredWidth: job.selected || job.match || job.nextMatch ? MATCH_PORTRAIT_WIDTH : 512,
        });
      }
      await apply(first.groups);
      const preferredWidth = job.selected || job.match || job.nextMatch ? MATCH_PORTRAIT_WIDTH : 512;
      // applyOriginals() reports a usable >=512px photo. That does not mean
      // the selected 768px target was reached: keep the other source alive.
      if (!closed && (cache.lookup(job.username, {cacheOnly:true})?.avatarWidth || 0) < preferredWidth
          && !profileReader && (job.selected || job.nextMatch || job.visible || job.entrant) && typeof source.read === 'function') {
        // Without a renderer, get() already read the public HTML.
        const second = quickStarted ? await (first.fromBrowser ? quick : browser)
          : htmlOriginals(first.groups.filter(group => group.rank === 2));
        await apply(second);
      }
    } catch (error) { options.log?.('Portrait refresh failed: ' + (error?.name || 'Error')); }
    finally {
      const width = cache.lookup(job.username, {cacheOnly:true})?.avatarWidth || 0;
      upgraded = width >= 512;
      options.log?.('Portrait original ' + job.username + ': ' + width + 'px in ' + (Date.now()-started) + 'ms');
      if (!closed && (job.entrant || job.match || job.nextMatch) && !job.retry && width < 512 && retryTimers.size < MAX_ROSTER_WORK) {
        // Retry once after the shared source's five-second refresh cooldown.
        // A selected player or a late LIVE original cancels the extra read.
        const timer = setTimeout(() => {
          retryTimers.delete(job.username);
          if (closed || pending.has(job.username) || cache.hasFreshOriginal(job.username)) return;
          request(job.username, {
            entrantPortrait: job.entrant, matchPortrait: job.match, nextMatchPortrait: job.nextMatch,
            selectedPortrait: job.selected, visiblePortrait: true, retry: true,
          });
        }, 5500);
        timer.unref?.();
        retryTimers.set(job.username, timer);
      }
      nextRefresh.set(job.username, {until:Date.now() + (upgraded ? 60000 : 10000),
        selected:job.selected, match:job.match, entrant:job.entrant, upgraded});
      while (nextRefresh.size > 5000) nextRefresh.delete(nextRefresh.keys().next().value);
      pending.delete(job.username);
      jobs.delete(job.username);
      job.done();
      active--;
      activeEntrants.delete(job);
      if (backgroundJob === job) backgroundJob = undefined;
      pump();
    }
  }

  function prioritize() {
    queue.sort((a,b) => Number(b.match)-Number(a.match) || Number(b.selected)-Number(a.selected) ||
      Number(b.nextMatch)-Number(a.nextMatch) || Number(b.entrant)-Number(a.entrant) || Number(b.visible)-Number(a.visible));
  }

  function request(username, { selectedPortrait = false, visiblePortrait = false, matchPortrait = false, nextMatchPortrait = false, entrantPortrait = false, retry = false } = {}) {
    if (closed || !/^[a-z0-9_.]{1,64}$/.test(username)) return;
    selectedPortrait ||= matchPortrait;
    const existing = pending.get(username);
    if (existing) {
      if (selectedPortrait || visiblePortrait || matchPortrait || nextMatchPortrait || entrantPortrait) {
        const job = jobs.get(username);
        if (job) {
          job.match ||= matchPortrait;
          job.selected ||= selectedPortrait;
          job.nextMatch ||= nextMatchPortrait;
          job.entrant ||= entrantPortrait;
          if (selectedPortrait || nextMatchPortrait || visiblePortrait || entrantPortrait) job.promote?.();
          job.visible ||= visiblePortrait;
          if (job.selected && job.groups) cache.prioritizeOriginals(job.groups);
          if (job.selected && backgroundJob === job) backgroundJob = undefined;
        }
        prioritize();
        pump();
      }
      return existing;
    }
    const previous = nextRefresh.get(username);
    // A failed speculative lookup must not make the user's first selection
    // wait for its retry timer. Repeated selected failures still back off.
    const selectedRetry = previous && !previous.upgraded
      && ((selectedPortrait && !previous.selected) || (matchPortrait && !previous.match)
        || (entrantPortrait && !previous.entrant));
    // Keep both tournament rosters even when speculative audience work is full.
    let admissionLimit = 40;
    if (selectedPortrait) admissionLimit = MAX_ROSTER_WORK + 4;
    else if (nextMatchPortrait) admissionLimit = MAX_ROSTER_WORK + 2;
    else if (entrantPortrait) admissionLimit = MAX_ROSTER_WORK;
    if ((previous?.until > Date.now() && !selectedRetry && !retry) || pending.size >= admissionLimit) return;
    clearTimeout(retryTimers.get(username));
    retryTimers.delete(username);
    let done;
    const promise = new Promise(resolve => { done = resolve; });
    pending.set(username, promise);
    const job = { username, done, selected: selectedPortrait, visible: visiblePortrait,
      match: matchPortrait, nextMatch: nextMatchPortrait, entrant: entrantPortrait, retry };
    jobs.set(username, job);
    queue.push(job);
    prioritize();
    pump();
    return promise;
  }

  return {
    ...cache,
    warm(username) {
      username = handle(username);
      const now = Date.now();
      while (warmStarts.length && warmStarts[0] <= now - 60000) warmStarts.shift();
      // Prepare likely choices when they first appear, before the picker opens.
      if (warmStarts.length >= 18 || (cache.lookup(username, {cacheOnly:true})?.avatarWidth || 0) >= 512) return;
      if (request(username)) warmStarts.push(now);
    },
    observe(data, options) {
      if (!data || typeof data !== 'object') return cache.observe(data, options);
      const normalized = cache.normalizeObservation(data);
      if (!normalized) return;
      const {username} = normalized;
      const identity = candidateIdentity(engine.portraitCandidates(normalized));
      const result = cache.observe(normalized, options);
      if (identity && cache.observationIdentity(username) === identity && observations.get(username)?.identity !== identity) {
        observations.set(username, { identity, data:normalized });
        while (observations.size > 5000) observations.delete(observations.keys().next().value);
      }
      return result;
    },
    lookup(username, options = {}) {
      username = handle(username);
      const saved = cache.lookup(username, { cacheOnly: true });
      if (!options.cacheOnly && !(options.entrantPortrait && cache.hasFreshOriginal(username))) request(username, options);
      return saved;
    },
    idle(username) {
      if (username) username = handle(username);
      return Promise.all([cache.idle(username), ...(username ? [pending.get(username)] : pending.values())]);
    },
    close() {
      closed = true;
      for (const timer of retryTimers.values()) clearTimeout(timer);
      retryTimers.clear();
      for (const job of queue.splice(0)) { pending.delete(job.username); jobs.delete(job.username); job.done(); }
      cache.close();
      profileReader?.close();
      selectedSources.close();
      entrantSources.close();
      knownOriginals.close();
    },
  };
}

module.exports = { createDesktopPortraits };
