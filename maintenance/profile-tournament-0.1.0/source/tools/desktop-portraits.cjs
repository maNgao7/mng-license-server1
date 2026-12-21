'use strict';

const path = require('node:path');
const { createHash } = require('node:crypto');
const SHARED_PORTRAITS = path.join(__dirname, 'runtime/lib/portrait-engine.cjs');
const { candidateIdentity, samePortrait } = require('./portrait-cache/portrait-identity.cjs');
const handle = value => String(value || '').trim().replace(/^@/, '').toLowerCase();
const MAX_ROSTER_WORK = 40 + 2 * 256;
const MATCH_PORTRAIT_WIDTH = 768;
const ROSTER_RETRY_MS = [5500, 22000];
const portraitLanes = ['selected', 'next-match', 'entrant', 'background'];
const laneLimit = lane => lane === 'background' ? 1 : lane === 'entrant' ? 4 : 3;
const jobLane = job => job.selected ? 'selected' : job.nextMatch ? 'next-match' : job.entrant ? 'entrant' : 'background';
const laneOf = priority => portraitLanes.includes(priority) ? priority : 'background';
const higherPriority = (first, second) => portraitLanes.indexOf(laneOf(first)) < portraitLanes.indexOf(laneOf(second));
const originalKeys = urls => new Set(urls.map(url => {
  try { return createHash('sha256').update(new URL(url).href).digest('hex'); } catch { return ''; }
}));

function createDesktopPortraits(options = {}, sharedEngine) {
  const engine = sharedEngine || options.engine || require(path.join(path.dirname(SHARED_PORTRAITS), 'portrait-engine.cjs'));
  const pending = new Map(), nextRefresh = new Map(), queue = [];
  const jobs = new Map();
  const activeProfiles = new Map();
  const retryTimers = new Map();
  const observations = new Map();
  const portraitRoles = new Map(), liveOriginalTasks = new Map(), liveOriginalAttempts = new Map();
  const warmStarts = [];
  let sources, closed = false;
  // The shared engine validates, deduplicates and persists the actual bytes.
  // Its normal priority is also used by audience thumbnails, so add a local
  // chosen-photo lane without changing the installed Launcher's cache.
  class SelectionPortraitCache extends engine.PortraitCache {
    activeDownloads = new Map();
    attemptLanes = new Map();

    promoteOriginals(urls, priority) {
      const keys = originalKeys(urls);
      for (const job of this.jobs) {
        if (keys.has(job.key) && higherPriority(priority, job.priority)) job.priority = priority;
      }
      this.pump();
    }
    getOne(url, priority, forceRefresh) {
      const key = createHash('sha256').update(url.href).digest('hex');
      if (this.pending.has(key)) {
        const queued = this.jobs.find(job => job.key === key);
        if (queued && (higherPriority(priority, queued.priority) || (priority && !queued.priority))) {
          queued.priority = priority;
          this.pump();
        }
        return this.pending.get(key);
      }
      if (higherPriority(priority, this.attemptLanes.get(key))) this.failures.delete(key);
      return super.getOne(url, priority, forceRefresh);
    }
    run(job) {
      this.attemptLanes.delete(job.key);
      this.attemptLanes.set(job.key, job.priority);
      while (this.attemptLanes.size > 256) this.attemptLanes.delete(this.attemptLanes.keys().next().value);
      return super.run(job);
    }
    pump() {
      while (!this.closed && this.jobs.length) {
        let index = -1, lane;
        for (lane of portraitLanes) {
          if ((this.activeDownloads.get(lane) || 0) >= laneLimit(lane)) continue;
          index = this.jobs.findIndex(job => laneOf(job.priority) === lane);
          if (index >= 0) break;
        }
        if (index < 0) return;
        const [job] = this.jobs.splice(index, 1);
        this.active++;
        if (job.priority) this.activePriority++; else this.activeNormal++;
        this.activeDownloads.set(lane, (this.activeDownloads.get(lane) || 0) + 1);
        this.run(job).finally(() => {
          this.pending.delete(job.key); this.active--;
          if (job.priority) this.activePriority--; else this.activeNormal--;
          this.activeDownloads.set(lane, this.activeDownloads.get(lane) - 1);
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
        ...context, profileReader, log:options.log, maxConcurrent: 5,
        isSelected: name => Boolean(jobs.get(name)?.selected || jobs.get(name)?.nextMatch),
      }) },
  });
  const profileSources = new Map(portraitLanes.map(lane => [lane, lane === 'background' ? sources
    : new engine.ProfileSources({now:options.now, render:sources?.render})]));
  const knownOriginals = new engine.VsPortraits(options);

  function currentWidth(username) {
    const row = cache.lookup(username, {cacheOnly: true});
    const identity = cache.observationIdentity(username);
    return !identity || row.avatarIdentity === identity ? row.avatarWidth || 0 : 0;
  }

  const portraitTarget = job => job.selected || job.match || job.nextMatch || job.entrant ? MATCH_PORTRAIT_WIDTH : 512;

  function prepareObservedOriginal(username, role) {
    const observed = observations.get(username);
    const priority = !role ? 'background' : role.matchPortrait || role.selectedPortrait ? 'selected'
      : role.nextMatchPortrait ? 'next-match' : 'entrant';
    const preferredWidth = role ? MATCH_PORTRAIT_WIDTH : 512;
    if (!observed || currentWidth(username) >= preferredWidth || liveOriginalTasks.size >= (role ? 8 : 1)
        || cache.observationIdentity(username) !== observed.identity) return;
    // LIVE field names are hints, not pixel measurements. Even avatarThumb
    // may carry several renditions; selected entrants must measure alternate
    // delivered URLs of this same asset before relying on the public page.
    // The first thumbnail keeps its existing ordinary download lane.
    const groups = samePortrait(observed.groups, observed.identity)
      .map(group => group.rank < 2 ? { ...group, urls: group.urls.slice(1) } : group)
      .filter(group => group.urls.length)
      .map(group => ({ ...group, rank: Math.max(3, group.rank) }));
    if (!groups.length) return;
    const key = username + '|' + observed.identity;
    if (liveOriginalTasks.has(key)) {
      cache.prioritizeOriginals(groups, priority);
      return;
    }
    // The provider may put multiple actual sizes in one field. Try every
    // delivered candidate of the current photo through the measured cache.
    const signature = JSON.stringify(groups);
    const previous = liveOriginalAttempts.get(username);
    if (previous?.signature === signature && !higherPriority(priority, previous.priority)) return;
    liveOriginalAttempts.delete(username);
    liveOriginalAttempts.set(username, { signature, priority });
    while (liveOriginalAttempts.size > MAX_ROSTER_WORK) liveOriginalAttempts.delete(liveOriginalAttempts.keys().next().value);
    const task = cache.applyOriginals(username, groups, {
      forceRefresh: false,
      downloadPriority: () => priority,
      preferredWidth,
    }).catch(() => false).finally(() => {
      liveOriginalTasks.delete(key);
      if (!closed && observations.get(username) !== observed) prepareObservedOriginal(username, portraitRoles.get(username) || role);
    });
    liveOriginalTasks.set(key, task);
  }

  function pump() {
    while (!closed && queue.length) {
      const index = queue.findIndex(job => (activeProfiles.get(jobLane(job)) || 0) < laneLimit(jobLane(job)));
      if (index < 0) return;
      const [job] = queue.splice(index, 1);
      const lane = jobLane(job);
      activeProfiles.set(lane, (activeProfiles.get(lane) || 0) + 1);
      void load(job, lane);
    }
  }

  async function load(job, lane) {
    const started = Date.now();
    try {
      const observedBefore = observations.get(job.username);
      const known = knownOriginals.cached?.(job.username, observedBefore?.groups.flatMap(g => g.urls));
      if (known) cache.applyCachedOriginal(job.username, known.bytes, known.url);
      const role = portraitRoles.get(job.username);
      if (role) prepareObservedOriginal(job.username, role);
      const identityBefore = cache.observationIdentity(job.username);
      const source = profileSources.get(lane);
      const rendered = engine.ProfileSources.prototype.get.call(source, job.username, {
        preferRender: true, forceRefresh: true,
      });
      // A click may promote a lookup that is already waiting on the browser.
      // Race a bounded public profile read against that same in-flight lookup.
      let startQuick, quickStarted = false;
      const quick = new Promise(resolve => { startQuick = resolve; });
      const htmlCandidates = groups => groups.map(group =>
        group.rank >= 2 ? { ...group, rank: Math.max(3, group.rank) } : group);
      const reader = profileReader || source;
      job.promote = () => {
        if (quickStarted || !source.render || typeof reader.read !== 'function') return;
        quickStarted = true;
        startQuick(Promise.resolve().then(() => reader.read(job.username)).then(htmlCandidates).catch(() => []));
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
        const candidate = candidateIdentity(groups);
        if (latest?.identity !== observedBefore?.identity && latest?.identity !== candidate) return false;
        // A just-observed changed LIVE photo outranks an old profile-page
        // response. A public original may use a different CDN path than its
        // LIVE thumbnail, so only block identities we know have been replaced.
        if (latest?.retired.includes(candidate) && Date.now() - latest.at < 60000) return false;
        // Like the released Teke Tek cache, reject a stale source after a
        // newer LIVE photo or the other race branch established an identity.
        const identity = cache.observationIdentity(job.username);
        if (identity !== identityBefore && identity !== candidate) return false;
        // A verified public profile may offer only its thumbnail. Retain it
        // for an entrant with no visible photo and keep searching for HD.
        const candidates = job.entrant && !currentWidth(job.username) && !observedBefore?.identity
          ? groups.map(group => ({ ...group, rank: Math.max(3, group.rank) })) : groups;
        job.groups = candidates;
        return cache.applyOriginals(job.username, candidates, {
          forceRefresh: true, downloadPriority: () => jobLane(job),
          preferredWidth: portraitTarget(job), verifiedAccount: true,
        });
      }
      await apply(first.groups);
      const preferredWidth = portraitTarget(job);
      // Candidate rank only describes the source. Check the measured short
      // edge before ending the lookup for a participant or visible portrait.
      if (!closed && currentWidth(job.username) < preferredWidth && (job.selected || job.nextMatch || job.visible || job.entrant)) {
        const secondGroups = quickStarted ? await (first.fromBrowser ? quick : browser) : [];
        await apply(secondGroups);
        if (!closed && currentWidth(job.username) < preferredWidth && profileReader && (first.groups.length || secondGroups.length)) {
          const excludedUrls = [...new Set([...first.groups, ...secondGroups].flatMap(group => group.urls))];
          await apply(await cache.readPortraitDocument(job.username, excludedUrls) || []);
        } else if (!quickStarted && !profileReader && typeof source.read === 'function') {
          // Without a renderer, get() already read the public HTML.
          const second = htmlCandidates(first.groups.filter(group => group.rank === 2));
          await apply(second);
        }
      }
    } catch (error) { options.log?.('Portrait refresh failed: ' + (error?.name || 'Error')); }
    finally {
      const identity = cache.observationIdentity(job.username);
      const width = currentWidth(job.username);
      options.log?.('Portrait original ' + job.username + ': ' + width + 'px in ' + (Date.now()-started) + 'ms');
      const retryDelay = ROSTER_RETRY_MS[job.retry];
      if (!closed && (job.entrant || job.match || job.nextMatch) && retryDelay && width < 512 && retryTimers.size < MAX_ROSTER_WORK) {
        // Retry outside the source and CDN cooldowns, without holding a lane.
        const timer = setTimeout(() => {
          retryTimers.delete(job.username);
          if (closed || pending.has(job.username) || cache.hasFreshOriginal(job.username)) return;
          request(job.username, {
            entrantPortrait: job.entrant, matchPortrait: job.match, nextMatchPortrait: job.nextMatch,
            selectedPortrait: job.selected, visiblePortrait: true, retry: job.retry + 1,
          });
        }, retryDelay);
        timer.unref?.();
        retryTimers.set(job.username, timer);
      }
      nextRefresh.set(job.username, {until:Date.now() + (width >= 512 ? 60000 : 10000),
        selected:job.selected, match:job.match, nextMatch:job.nextMatch, entrant:job.entrant, width, identity});
      while (nextRefresh.size > 5000) nextRefresh.delete(nextRefresh.keys().next().value);
      pending.delete(job.username);
      jobs.delete(job.username);
      job.done();
      activeProfiles.set(lane, activeProfiles.get(lane) - 1);
      pump();
      if (!closed && job.restartForIdentity && currentWidth(job.username) < 512) {
        queueMicrotask(() => request(job.username, { ...portraitRoles.get(job.username), forceRefresh: true }));
      }
    }
  }

  function prioritize() {
    queue.sort((a,b) => Number(b.match)-Number(a.match) || Number(b.selected)-Number(a.selected) ||
      Number(b.nextMatch)-Number(a.nextMatch) || Number(b.entrant)-Number(a.entrant) ||
      Number(a.retry)-Number(b.retry) || Number(b.visible)-Number(a.visible));
  }

  function request(username, { selectedPortrait = false, visiblePortrait = false, matchPortrait = false, nextMatchPortrait = false, entrantPortrait = false, retry = 0, forceRefresh = false } = {}) {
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
          if (job.groups) cache.prioritizeOriginals(job.groups, jobLane(job));
        }
        prioritize();
        pump();
      }
      return existing;
    }
    const previous = nextRefresh.get(username);
    // A failed speculative lookup must not make the user's first selection
    // wait for its retry timer. Repeated selected failures still back off.
    const higherTarget = (selectedPortrait && !previous?.selected) || (matchPortrait && !previous?.match)
      || (nextMatchPortrait && !previous?.nextMatch);
    const promoted = (forceRefresh && !selectedPortrait && !matchPortrait && !nextMatchPortrait && !visiblePortrait)
      || previous && ((higherTarget && previous.width < MATCH_PORTRAIT_WIDTH)
      || (entrantPortrait && !previous.entrant && previous.width < 512));
    const newIdentity = previous?.identity !== cache.observationIdentity(username);
    // Keep both tournament rosters even when speculative audience work is full.
    let admissionLimit = 40;
    if (selectedPortrait) admissionLimit = MAX_ROSTER_WORK + 4;
    else if (nextMatchPortrait) admissionLimit = MAX_ROSTER_WORK + 2;
    else if (entrantPortrait) admissionLimit = MAX_ROSTER_WORK;
    if ((previous?.until > Date.now() && !promoted && !newIdentity && !retry) || pending.size >= admissionLimit) return;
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
      prepareObservedOriginal(username, portraitRoles.get(username));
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
      const groups = engine.portraitCandidates(normalized);
      const identity = candidateIdentity(groups);
      const previous = observations.get(username);
      const changed = previous?.identity !== identity;
      const before = identity && changed ? cache.observationIdentity(username) : '';
      const result = cache.observe(normalized, options);
      if (identity && cache.observationIdentity(username) === identity) {
        const signature = JSON.stringify(groups);
        if (!changed && previous.signature === signature) return result;
        const retired = changed ? [...new Set([...(previous?.retired || []), previous?.identity, before])]
          .filter(old => old && old !== identity).slice(-8) : previous.retired;
        observations.delete(username);
        observations.set(username, { identity, retired, groups, signature, at: changed ? Date.now() : previous.at });
        while (observations.size > 5000) observations.delete(observations.keys().next().value);
        const role = portraitRoles.get(username);
        if (role) {
          prepareObservedOriginal(username, role);
          if (changed) {
            const old = jobs.get(username);
            if (old) old.restartForIdentity = identity;
            request(username, { ...role, forceRefresh: true });
          }
        }
      }
      return result;
    },
    lookup(username, options = {}) {
      username = handle(username);
      if (!options.cacheOnly && (options.selectedPortrait || options.matchPortrait || options.nextMatchPortrait || options.entrantPortrait)) {
        const previousRole = portraitRoles.get(username) || {};
        portraitRoles.delete(username);
        const role = {
          selectedPortrait: previousRole.selectedPortrait || options.selectedPortrait === true || options.matchPortrait === true,
          matchPortrait: previousRole.matchPortrait || options.matchPortrait === true,
          nextMatchPortrait: previousRole.nextMatchPortrait || options.nextMatchPortrait === true,
          entrantPortrait: previousRole.entrantPortrait || options.entrantPortrait === true, visiblePortrait: true };
        portraitRoles.set(username, role);
        prepareObservedOriginal(username, role);
        while (portraitRoles.size > MAX_ROSTER_WORK) portraitRoles.delete(portraitRoles.keys().next().value);
      }
      const saved = cache.lookup(username, { cacheOnly: true });
      const target = options.matchPortrait || options.selectedPortrait || options.nextMatchPortrait || options.entrantPortrait
        ? MATCH_PORTRAIT_WIDTH : 512;
      const previous = nextRefresh.get(username);
      const recentlyRefreshed = previous?.until > Date.now() && (previous.selected || previous.match || previous.nextMatch || previous.entrant);
      if (!options.cacheOnly && (!(saved.avatarWidth >= target && cache.hasFreshOriginal(username))
        || options.forceRefresh && !recentlyRefreshed)) request(username, options);
      return saved;
    },
    idle(username) {
      if (username) username = handle(username);
      const direct = [...liveOriginalTasks].filter(([key]) => !username || key.startsWith(username+'|')).map(([,task]) => task);
      return Promise.all([cache.idle(username), ...(username ? [pending.get(username)] : pending.values()), ...direct]);
    },
    close() {
      closed = true;
      for (const timer of retryTimers.values()) clearTimeout(timer);
      retryTimers.clear();
      for (const job of queue.splice(0)) { pending.delete(job.username); jobs.delete(job.username); job.done(); }
      cache.close();
      profileReader?.close();
      for (const lane of portraitLanes.slice(0, -1)) profileSources.get(lane).close();
      knownOriginals.close();
    },
  };
}

module.exports = { createDesktopPortraits };
