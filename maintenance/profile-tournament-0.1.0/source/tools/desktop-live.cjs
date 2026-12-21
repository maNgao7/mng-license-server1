'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { pathToFileURL } = require('node:url');
const shared = require('./runtime/shared/lib/live.cjs');
const { formatLiveRetryStatus } = require('./runtime/shared/runtime/live-session.cjs');
const { detectOwner, requestJSON } = require('./runtime/shared/runtime/owner.cjs');
const { installed } = require('./runtime/shared/lib/dependencies.cjs');
const { createLauncherPortraitReader, createPortraitIndexReader, MAX_PORTRAIT_BYTES } = require('./launcher-portraits.cjs');
const { createDesktopPortraits } = require('./desktop-portraits.cjs');
const { requestDesktopSigningToken } = require('./broadcast-relay.cjs');

const DEFAULT_MODULES = path.resolve(__dirname, '../node_modules');
const PORTRAITS_MODULE = path.join(__dirname, 'runtime/lib/portrait-engine.cjs');
const CONNECTION_MODULE = path.join(__dirname, 'tiktok-connection.cjs');
const CATALOG_PATH = path.join(__dirname, 'runtime/gifts/katalog_tam.json');
const previousRoot = 'D:/TikMnG-Post-VS-20261208/user-data';
const DATA_ROOT = process.env.POST_VS_DATA_ROOT || (fs.existsSync(previousRoot) ? previousRoot : path.join(require('node:os').homedir(), 'AppData/Local/TikMnG/PostVS'));
const OWNER_CONFLICT_MESSAGES = new Set([
  'Launcher LIVE owner detected. Start this game with its shared owner environment.',
  'Launcher owner appeared. Independent LIVE stopped; shared owner environment required.',
]);
const OWNER_CONFLICT_MESSAGE_TR = 'Launcher açık; ikinci bağlantı açılmadı. Masaüstü denemesi için Launcherı kapatıp yeniden bağlanın.';
const PORTRAIT_WAIT_MS = 1500;
const MAX_PORTRAIT_VERSION_USERS = 5000;
const MAX_PORTRAIT_VERSIONS_PER_USER = 8;
const standaloneSdks = new WeakMap();
const safePortrait = value => /^portrait-[a-f0-9-]{36}\.png$/.test(value || '');
const handle = value => typeof value === 'string'
  ? value.trim().replace(/^@/, '').toLowerCase() : '';
const accountOf = user => handle(user?.username || user?.uniqueId || user?.unique_id
  || user?.displayId || user?.display_id);

function portraitObservation(event) {
  const people = [event?.profile, event?.userDetails, event?.userInfo, event?.userInfo?.user, event?.user]
    .filter(person => person && typeof person === 'object');
  const names = [event, ...people].map(accountOf).filter(Boolean);
  const username = names[0];
  if (!username || !/^[a-z0-9_.]{1,64}$/.test(username) || names.some(name => name !== username)) return null;
  const profile = Object.assign({}, ...people);
  return { ...event, username, user: { ...profile, username,
    avatar: profile.avatar || profile.avatarUrl,
    avatarMedium: profile.avatarMedium || profile.avatar_medium || event.avatarMedium || event.avatar_medium,
    profilePictureUrls: profile.profilePictureUrls || profile.profile_picture_urls,
  } };
}

function brokerEndpoint(url, token) {
  if (typeof url !== 'string' || !/^http:\/\/127\.0\.0\.1:[1-9]\d{0,4}\/?$/.test(url)
    || typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) throw new Error('Invalid LIVE broker endpoint.');
  return { url: new URL(url).origin, token };
}

function readBrokerLocator(file) {
  if (!file) return null;
  try {
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.size > 4096) throw new Error('Invalid LIVE broker locator.');
    const locator = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (locator?.schema !== 1 || !Number.isSafeInteger(locator.pid) || locator.pid < 1 || locator.pid > 0x7fffffff)
      throw new Error('Invalid LIVE broker locator.');
    try { process.kill(locator.pid, 0); }
    catch (error) { if (error.code === 'ESRCH') return null; throw error; }
    return brokerEndpoint(locator.url, locator.token);
  } catch (error) {
    if (error.code === 'ENOENT') return null;
    throw new Error('Invalid LIVE broker locator.');
  }
}

async function readBrokerSelection(endpoint) {
  const data = await requestJSON(endpoint.url, '/selection', { token: endpoint.token, timeout: 1000 });
  const username = handle(data?.username);
  if (!data || Object.keys(data).length !== 2 || typeof data.username !== 'string'
    || !['connected', 'disconnected'].includes(data.status)
    || (data.status === 'disconnected' ? data.username !== '' : !/^[a-zA-Z0-9_.]{2,32}$/.test(data.username))) {
    throw new Error('Invalid LIVE broker selection.');
  }
  return username;
}

async function createStandaloneConnection(username, env, appData, signingToken) {
  const { createTikTokConnection } = require(CONNECTION_MODULE);
  const load = name => import(pathToFileURL(installed(name, env)).href);
  const [sdk, { default: ApiClient }] = await Promise.all([load('tiktok-live-connector'), load('tiktok-live-api-sdk')]);
  // Recovery uses the SDK object as the key for a provider-wide cooldown.
  if (!standaloneSdks.has(sdk)) standaloneSdks.set(sdk, { ...sdk, SignConfig: { ...sdk.SignConfig, apiKey: undefined } });
  const connection = createTikTokConnection({ username, ApiClient, sdk: standaloneSdks.get(sdk),
    getSigningToken: signingToken || ((channel, signal) => requestDesktopSigningToken(appData, channel, signal)) });
  // The desktop consumes subsequent events only. Launcher also uses initial PK data.
  connection.options.processInitialData = false;
  return connection;
}

// createLive still owns room verification, event delivery and retries.
function createDesktopLive({ env = process.env, folder = path.join(DATA_ROOT, 'portraits'), siblingPortraitFolder,
  appData, portraitContext, desktopIndependent = false, signingToken, shouldObserveProfile = () => true,
  claimStandalone,
  createLive = shared.createLive,
  createPortraits = options => createDesktopPortraits({ ...options, ...portraitContext, log }),
  catalogPath = CATALOG_PATH, catalogCachePath = path.join(folder, 'gift-catalog-v1.json'),
  liveOptions = {}, log = () => {} } = {}) {
  if (desktopIndependent) {
    env = { ...env };
    for (const key of ['MNG_SHARED_LIVE_URL','MNG_SHARED_LIVE_TOKEN','MNG_TIKTOK_USER','MNG_LIVE_OWNER_URL','MNG_LIVE_OWNER_TOKEN','MNG_FORZA_PUBLISHER_URL','MNG_FORZA_PUBLISHER_TOKEN']) delete env[key];
  }
  const runtimeEnv = { ...env, BALLOON_NODE_MODULES: env.BALLOON_NODE_MODULES || DEFAULT_MODULES };
  const locatorPath = appData && path.join(appData, 'TikMnG-Live-Broker', 'endpoint-v1.json');
  const inheritedName = handle(env.MNG_TIKTOK_USER);
  const inheritedUsername = /^[a-z0-9_.]{2,32}$/.test(inheritedName) ? inheritedName : '';
  const hasShared = Boolean(env.MNG_SHARED_LIVE_URL || env.MNG_SHARED_LIVE_TOKEN);
  const hasInherited = hasShared || Boolean(env.MNG_LIVE_OWNER_URL || env.MNG_LIVE_OWNER_TOKEN
    || env.MNG_FORZA_PUBLISHER_URL || env.MNG_FORZA_PUBLISHER_TOKEN);
  const legacyGuard = liveOptions.ownerGuard || detectOwner;
  // Electron's portrait helper uses a separate in-memory browser session.
  const portraits = createPortraits({ folder });
  const launcherPortraits = createLauncherPortraitReader(appData);
  const portraitReaders = [launcherPortraits];
  if (siblingPortraitFolder) portraitReaders.push(createPortraitIndexReader(siblingPortraitFolder));
  const listeners = new Set(), participants = new Map(), gifts = new Map();
  const portraitRequests = new Map();
  const portraitVersions = new Map();
  let requested = '', closed = false, generation = 0, bridge, pendingConnect, releaseStandalone;
  let status = { status: 'disconnected', reason: 'idle', message: 'Bağlan düğmesiyle yayın hesabını seçin.' };

  function loadCatalog(file) {
    try {
      if (fs.statSync(file).size > 8 * 1024 * 1024) return;
      const data = JSON.parse(fs.readFileSync(file, 'utf8'));
      const rows = Array.isArray(data) ? data : data.gifts;
      mergeGifts(rows);
    } catch { log('Gift catalog unavailable: ' + file); }
  }
  function mergeGifts(rows) {
    if (!Array.isArray(rows)) return;
    for (const row of rows.slice(0, 5000)) {
      const id = String(row?.id ?? row?.giftId ?? '');
      const coins = Number(row?.coins ?? row?.diamondCount ?? row?.diamond_count);
      if (!/^\d{1,12}$/.test(id) || !Number.isSafeInteger(coins) || coins < 0) continue;
      if (!gifts.has(id) && gifts.size >= 5000) continue;
      gifts.set(id, { id, name: String(row.trName || row.name || row.giftName || id).slice(0, 100),
        coins, image: '/api/gift-image?id=' + encodeURIComponent(id) });
    }
  }
  loadCatalog(catalogCachePath);
  loadCatalog(catalogPath); // Published complete catalog takes precedence.

  function pinPortraitVersion(username, filename, reader) {
    // The shared cache assigns a new filename when the image bytes change.
    // Keep recently advertised filenames scoped to the profile that used them.
    const versions = portraitVersions.get(username) || new Map();
    versions.delete(filename);
    versions.set(filename, reader);
    if (versions.size > MAX_PORTRAIT_VERSIONS_PER_USER) versions.delete(versions.keys().next().value);
    portraitVersions.delete(username);
    portraitVersions.set(username, versions);
    if (portraitVersions.size > MAX_PORTRAIT_VERSION_USERS) portraitVersions.delete(portraitVersions.keys().next().value);
  }

  function getCachedProfile(input, options = {}) {
    const username = handle(input);
    if (!/^[a-z0-9_.]{1,64}$/.test(username)) return null;
    // This is the offline controller's reserved placeholder, not a public account.
    if (username === 'tikmng_preview') {
      return { username, nickname: '', avatarUrl: '', avatar: '', avatarWidth: 0 };
    }
    const row = portraits.lookup(username, options) || {};
    if (options.forceRefresh && !options.cacheOnly && (row.avatarWidth || 0) < 512 && !closed && !portraitRequests.has(username)) {
      // A selected or visible profile can use a LIVE portrait while the shared
      // cache looks up the public original. Concurrent requests share the work.
      const task = portraits.racePortrait(username, {}, { priority: true })
        .catch(() => {}).finally(() => portraitRequests.delete(username));
      portraitRequests.set(username, task);
    }
    const selected = bestPortrait(username, row);
    if (selected && !closed) pinPortraitVersion(username, selected.filename, selected.reader);
    const version = selected?.filename || (options.cacheOnly ? '' : '0');
    const avatarUrl = version ? `/api/portrait?username=${encodeURIComponent(username)}&v=${version}` : '';
    return { username, nickname: row.nickname || participants.get(username)?.nickname || selected?.nickname || username,
      avatarUrl, avatar: avatarUrl, avatarWidth: selected?.width || 0,
      ...(selected?.identity && { avatarIdentity: createHash('sha256').update(selected.identity).digest('hex') }) };
  }

  function bestPortrait(username, row) {
    const filename = path.basename(row.avatar || row.avatarUrl || '');
    const observedIdentity = portraits.observationIdentity?.(username);
    let best;
    if (safePortrait(filename)) {
      try {
        const mtimeMs = fs.statSync(portraits.file(filename)).mtimeMs;
        best = { filename, width: row.avatarWidth, identity: row.avatarIdentity, mtimeMs };
      } catch {}
    }
    for (const reader of portraitReaders) {
      const photo = reader.lookup(username);
      if (!photo) continue;
      if (observedIdentity && best && (best.identity === observedIdentity) !== (photo.identity === observedIdentity)) {
        if (photo.identity === observedIdentity) best = { ...photo, reader };
        continue;
      }
      const sameImage = best?.identity && best.identity === photo.identity;
      // An unversioned or older sibling thumbnail cannot downgrade a
      // verified current original just because its file was touched later.
      const unknownIdentity = !best?.identity || !photo.identity;
      if (!best || ((sameImage || unknownIdentity) ? photo.width > best.width
        : photo.mtimeMs > best.mtimeMs))
        best = { ...photo, reader };
    }
    return best;
  }

  function readPortraitFile(filename) {
    if (!safePortrait(filename)) return null;
    const file = portraits.file(filename);
    try {
      if (!file || fs.statSync(file).size > MAX_PORTRAIT_BYTES) return null;
      return fs.readFileSync(file);
    } catch { return null; }
  }

  function readLatestPortrait(username) {
    const row = portraits.lookup(username, { cacheOnly: true }) || {};
    const selected = bestPortrait(username, row);
    if (!selected) return null;
    return selected.reader ? selected.reader.read(selected.filename) : readPortraitFile(selected.filename);
  }

  function onStatus(value) {
    if (closed) return;
    status = { ...value };
    if (status.status === 'error' && OWNER_CONFLICT_MESSAGES.has(status.message)) {
      status.message = OWNER_CONFLICT_MESSAGE_TR;
    }
    // Connected is supplied by the shared verified session, never by start().
    if (status.status === 'connected'
      && (!requested || handle(status.username) !== requested || !status.roomId)) {
      status = { ...status, status: 'error', reason: 'unverified-live',
        message: 'Doğrulanmış yayın odası bekleniyor.', roomId: '' };
    }
    log(`LIVE ${status.status}: ${status.message || status.reason || ''}`);
  }

  function fanout(type, event, context = {}) {
    if (closed || status.status !== 'connected' || !requested
      || handle(status.username) !== requested || handle(context.username) !== requested
      || String(context.profileRoomId ?? context.roomId ?? '') !== String(status.roomId)) return;
    // Observe before the first event reaches the controller; downloads never
    // delay actions. The established cache supplies fresher/HD portraits later.
    const observation = type !== 'gift' && shouldObserveProfile(type, event) ? portraitObservation(event) : null;
    if (observation) {
      try { portraits.observe(observation); } catch { log('Portrait observation failed.'); }
      const { username, user: raw } = observation;
      if (!participants.has(username)) portraits.warm?.(username);
      participants.set(username, { username, nickname: raw.nickname || raw.nickName || username });
      while (participants.size > 5000) participants.delete(participants.keys().next().value);
    }
    const metadata = { source: 'live', channel: status.username, roomId: String(status.roomId),
      ...(context.isDelta === true && { isDelta: true }) };
    for (const listener of [...listeners]) {
      try { listener(type, observation || event, metadata); } catch { log('LIVE subscriber failed.'); }
    }
  }

  async function findBroker() {
    const endpoint = readBrokerLocator(locatorPath);
    return endpoint && { ...endpoint, username: await readBrokerSelection(endpoint) };
  }

  async function getInheritedUsername() {
    if (desktopIndependent) return '';
    if (hasInherited && inheritedUsername) return inheritedUsername;
    try {
      const broker = await findBroker();
      if (broker) return inheritedUsername || broker.username;
      if (hasShared) return await readBrokerSelection(brokerEndpoint(env.MNG_SHARED_LIVE_URL, env.MNG_SHARED_LIVE_TOKEN));
    } catch { log('Inherited LIVE selection unavailable.'); }
    return '';
  }

  async function standaloneGuard() {
    if (desktopIndependent) return [];
    if (readBrokerLocator(locatorPath)) return ['broker'];
    const owners = await legacyGuard();
    // A Launcher can publish the broker while the legacy probes are in flight.
    return readBrokerLocator(locatorPath) ? ['broker'] : owners;
  }

  function buildBridge(run, endpoint) {
    const valid = () => !closed && run === generation;
    const forward = type => (event, context) => { if (valid()) fanout(type, event, context); };
    return createLive({ createConnection: username => createStandaloneConnection(username, runtimeEnv, appData, signingToken), ...liveOptions,
      env: endpoint ? { ...runtimeEnv, MNG_SHARED_LIVE_URL: endpoint.url, MNG_SHARED_LIVE_TOKEN: endpoint.token } : runtimeEnv,
      ownerGuard: standaloneGuard,
      onStatus(value) { if (valid()) onStatus(value); },
      onChat: forward('chat'), onGift: forward('gift'), onLike: forward('like'), onFollow: forward('follow'),
      onGifts(rows) {
        if (!valid() || !Array.isArray(rows) || !rows.length) return;
        mergeGifts(rows);
        try {
          fs.mkdirSync(path.dirname(catalogCachePath), { recursive: true });
          fs.writeFileSync(catalogCachePath + '.tmp', JSON.stringify({ schemaVersion: 1, gifts: [...gifts.values()] }));
          fs.renameSync(catalogCachePath + '.tmp', catalogCachePath);
        } catch { log('Gift catalog cache could not be saved.'); }
      },
    });
  }

  async function connectLive(input) {
    if (closed) throw new Error('Desktop LIVE host is closed.');
    const username = shared.username(input);
    if (pendingConnect?.username === username) return pendingConnect.promise;
    if (username === requested && (status.status === 'connected'
      || (status.reason === 'rate-limit' && status.nextRetryAt > Date.now()))) return { ...status };
    const attempt = { username, promise: connectRequested(username) };
    pendingConnect = attempt;
    try {
      return await attempt.promise;
    } finally {
      if (pendingConnect === attempt) pendingConnect = undefined;
    }
  }

  async function connectRequested(username) {
    const run = ++generation;
    bridge?.close(); bridge = undefined;
    if (username !== requested) { releaseStandalone?.(); releaseStandalone = undefined; }
    if (username !== requested) participants.clear();
    requested = username;
    onStatus({ status: 'connecting', reason: 'selecting-owner', username, message: 'Yayın sahibi aranıyor.' });
    let broker;
    try {
      if (desktopIndependent) {
        // Reuse an already connected room only when it matches the explicit choice.
        const active = await findBroker().catch(() => null);
        broker = active?.username === username ? active : null;
      } else broker = await findBroker();
      if (!broker && hasShared && !inheritedUsername && env.MNG_SHARED_LIVE_URL && env.MNG_SHARED_LIVE_TOKEN) {
        const endpoint = brokerEndpoint(env.MNG_SHARED_LIVE_URL, env.MNG_SHARED_LIVE_TOKEN);
        await readBrokerSelection(endpoint);
        broker = endpoint;
      }
    } catch {
      if (!closed && run === generation) {
        onStatus({ status: 'error', reason: 'broker-unavailable', username,
          message: 'Launcher yayın hizmeti doğrulanamadı. Yeniden bağlanmayı deneyin.' });
      }
      return { ...status };
    }
    if (closed || run !== generation) return { ...status };
    // A legacy inherited endpoint can change the Launcher's account on /connect.
    // Its caller may attach only to the account explicitly supplied by Launcher.
    if (!broker && hasInherited && inheritedUsername && username !== inheritedUsername) {
      onStatus({ status: 'error', reason: 'inherited-account-mismatch', username,
        message: 'Bu Launcher yalnız başlatırken seçilen yayın hesabını paylaşabiliyor.' });
      return { ...status };
    }
    if (!broker && hasInherited && !inheritedUsername && !hasShared) {
      onStatus({ status: 'error', reason: 'inherited-account-unverified', username,
        message: 'Launcher’ın seçtiği yayın hesabı doğrulanamadı.' });
      return { ...status };
    }
    try {
      if (!broker && claimStandalone && !releaseStandalone) {
        const release = await claimStandalone(username);
        if (closed || run !== generation) { release?.(); return { ...status }; }
        if (!release) {
          onStatus({ status: 'error', reason: 'account-in-use', username,
            message: 'Bu yayın hesabı diğer masaüstü oyununda açık. Farklı bir hesap seçin veya diğer oyundaki bağlantıyı kesin.' });
          return { ...status };
        }
        releaseStandalone = release;
      } else if (broker) {
        releaseStandalone?.();
        releaseStandalone = undefined;
      }
      const current = bridge = buildBridge(run, broker);
      await current.start(username);
      if (!closed && run === generation) onStatus(current.status());
    } catch {
      if (!closed && run === generation) {
        bridge?.stop();
        onStatus({ status: 'error', reason: 'connect-failed',
          message: 'Yayın bağlantısı kurulamadı. Bağımsız ikinci bağlantı açılmadı.' });
      }
    }
    return { ...status };
  }
  function disconnectLive() {
    generation++; requested = ''; pendingConnect = undefined;
    bridge?.close(); bridge = undefined;
    releaseStandalone?.(); releaseStandalone = undefined;
    status = { status: 'disconnected', reason: 'stopped', message: 'Yayın bağlantısı kesildi.' };
    return { ...status };
  }
  function close() {
    if (closed) return;
    closed = true; generation++; requested = ''; pendingConnect = undefined;
    portraitVersions.clear();
    try { bridge?.close(); } finally { releaseStandalone?.(); portraits.close(); listeners.clear(); participants.clear(); }
    status = { status: 'disconnected', reason: 'closed', message: 'Masaüstü oyun kapatıldı.' };
  }
  return {
    connectLive, getInheritedUsername, disconnectLive, close, getLiveStatus: () => formatLiveRetryStatus({ ...status }),
    subscribeSharedEvents(listener) {
      if (closed) throw new Error('Desktop LIVE host is closed.');
      listeners.add(listener); return () => listeners.delete(listener);
    },
    getCachedProfile,
    subscribePortraits(listener) { return portraits.subscribePortraits?.(listener) || (() => {}); },
    getParticipants: () => [...participants.keys()].map(name => getCachedProfile(name, { cacheOnly: true })),
    async getPortrait(input, version, { cacheOnly = false } = {}) {
      const username = handle(input);
      if (closed || username === 'tikmng_preview' || !/^[a-z0-9_.]{1,64}$/.test(username)) return null;
      if (version != null && version !== '' && version !== '0' && version !== 0) {
        const versions = portraitVersions.get(username);
        if (!versions?.has(version)) return null;
        const reader = versions.get(version);
        return reader ? reader.read(version) : readPortraitFile(version);
      }
      const ready = readLatestPortrait(username);
      if (ready || cacheOnly) return ready;
      // The image route can wait for an already requested portrait without
      // starting public lookups for arbitrary usernames.
      const pending = portraitRequests.get(username);
      const settled = pending
        ? pending.then(() => readLatestPortrait(username) || portraits.idle(username))
        : portraits.idle(username);
      let timer;
      try {
        await Promise.race([settled,
          new Promise(resolve => { timer = setTimeout(resolve, PORTRAIT_WAIT_MS); })]);
      } finally { clearTimeout(timer); }
      return closed ? null : readLatestPortrait(username);
    },
    getGiftCatalog: () => [...gifts.values()].map(row => ({ ...row })),
    getGiftImage(id) {
      if (!/^\d{1,12}$/.test(String(id))) return null;
      try { return fs.readFileSync(path.join(path.dirname(catalogPath), String(id) + '.png')); }
      catch { return null; }
    },
  };
}

module.exports = { createDesktopLive, DATA_ROOT, DEFAULT_MODULES, CATALOG_PATH, CONNECTION_MODULE, PORTRAITS_MODULE };
