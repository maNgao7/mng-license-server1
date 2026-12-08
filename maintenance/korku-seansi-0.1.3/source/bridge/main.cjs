#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { createLive, username } = require('./shared/lib/live.cjs');
const { createActions } = require('./shared/lib/actions.cjs');
const { createOutgoing, MAX_PENDING } = require('./shared/lib/outgoing.cjs');
const { normalizeCatalog } = require('./shared/lib/catalog.cjs');
const { defaults, validateSettings, internalSettings, validateSoundRange } = require('./settings.cjs');
const { atomicJSON, readJSON, entries, acquireLock } = require('./storage.cjs');
const { createPortraitImages } = require('./portrait-images.cjs');

const MAX_HISTORY = 50000, REQUEST_BUDGET = 16;
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function createBridge({ game, data, liveFactory = createLive, liveOptions = {}, portraitOptions = {} }) {
  if (!game || !data) throw new Error('--game and --data are required.');
  game = fs.realpathSync(path.resolve(game)); data = path.resolve(data);
  const control = path.join(game, 'control'), inbox = path.join(control, 'inbox'), outbox = path.join(control, 'outbox');
  const receipts = path.join(data, 'receipts'), dispatch = path.join(data, 'bridge-dispatch'), requests = path.join(data, 'bridge-requests');
  for (const directory of [control, inbox, outbox, receipts, dispatch, requests]) fs.mkdirSync(directory, { recursive: true });
  const releases = [];
  try { for (const file of [path.join(control, 'bridge-owner.lock'), path.join(data, 'bridge-owner.lock')]) releases.push(acquireLock(file)); }
  catch (error) { for (const release of releases.reverse()) release(); throw error; }

  let live, queue, timer, closed = false, settings = defaults(), settingsText;
  let fault = '', loaded = false, catalog = new Map();
  let liveState = { status: 'disconnected', username: '', message: 'Waiting for an explicit connect request.', roomId: '' };
  // Bounded process-local observations, never action receipts or unique people.
  // Only the LIVE adapter callbacks update these, not the offline ingest API.
  const eventsSummary = { source: 'live-callback', scope: 'bridge-process',
    counts: { gift: 0, comment: 0, like: 0, follow: 0 },
    avatarSeenCount: 0, largeAvatarSeenCount: 0, lastType: '', lastAt: '' };
  const increment = value => Math.min(Number.MAX_SAFE_INTEGER, value + 1);
  const summary = () => ({ ...eventsSummary, counts: { ...eventsSummary.counts } });
  function observe(type, payload) {
    if (closed) return;
    eventsSummary.counts[type] = increment(eventsSummary.counts[type]);
    eventsSummary.lastType = type; eventsSummary.lastAt = new Date().toISOString();
    const user = payload?.user ?? payload?.userInfo ?? payload;
    if (!user || typeof user !== 'object' || Array.isArray(user)) return;
    // Inspect fixed SDK fields with bounded URL lists. Retain no identity, URL
    // or content. A source field is not proof the image loaded or was displayed.
    const hasHttps = field => {
      const urls = field?.urlList ?? field?.url_list ?? field;
      const valid = url => typeof url === 'string' && /^https:\/\//i.test(url);
      return Array.isArray(urls) ? urls.slice(0, 8).some(valid) : valid(urls);
    };
    const large = [user.avatarLarge, user.avatar_large, user.userDetails?.profilePictureUrls].some(hasHttps);
    const avatar = large || [user.avatarJpg, user.avatar_jpg, user.avatarMedium, user.avatar_medium,
      user.profilePictureUrl, user.profilePictureUrls, user.profile_picture_url, user.bestPortraitUrl,
      user.avatarThumb, user.avatar_thumb, user.avatarUrl, user.avatar_url, user.avatar].some(hasHttps);
    if (avatar) eventsSummary.avatarSeenCount = increment(eventsSummary.avatarSeenCount);
    if (large) eventsSummary.largeAvatarSeenCount = increment(eventsSummary.largeAvatarSeenCount);
  }
  const actions = createActions();
  const portraitImages = createPortraitImages(path.join(data, 'portraits'), portraitOptions);
  const settingsFile = path.join(data, 'tikmng-actions-v1.json');
  const stateFile = path.join(data, 'bridge-pending-v1.json');
  let dispatchCount, requestCount;
  function status() {
    const result = { status: fault ? 'error' : liveState.status, username: liveState.username || '',
      message: fault || liveState.message || '', roomId: String(liveState.roomId || ''), at:new Date().toISOString(),
      eventsSummary: summary(), portraitImages: portraitImages.diagnostics };
    atomicJSON(path.join(control, 'live-status.json'), result);
    return result;
  }
  function fail(error) {
    const message = error.message || String(error);
    if (fault === message) return;
    fault = message;
    live?.stop(false);
    liveState = { ...liveState, status: 'disconnected' };
    status();
  }
  function refresh() {
    const text = fs.existsSync(settingsFile) ? (fs.statSync(settingsFile).size <= 65536
      ? fs.readFileSync(settingsFile, 'utf8').replace(/^\uFEFF/, '') : (() => { throw new Error('Settings file too large.'); })()) : '';
    if (text !== settingsText) {
      const next = validateSettings(text ? JSON.parse(text) : defaults());
      const internal = internalSettings(next);
      actions.configure(internal.rules, internal.interactions);
      settings = next; settingsText = text;
    }
    if (!loaded) {
      const catalogFile = path.join(game, 'TikMnGAssets', 'gifts.json');
      if (fs.existsSync(catalogFile)) {
        const rows = readJSON(catalogFile, 8 * 1024 * 1024);
        if (!Array.isArray(rows) || rows.length > 20000) throw new Error('Invalid local gift catalog.');
        catalog = new Map(normalizeCatalog(rows).map(row => [row.id, row.name]));
      }
      dispatchCount = entries(dispatch, name => name.endsWith('.json'), MAX_HISTORY).length;
      requestCount = entries(requests, name => name.endsWith('.json'), MAX_HISTORY).length;
      // Restoring receipts is mandatory; a corrupt journal is never reset to empty.
      queue.load(); loaded = true;
    }
  }
  function send(action) {
    const command = action.command;
    if (!command || command.id !== action.id || !['noise', 'jumpscare', 'reverse_mouse', 'health_add', 'health_remove', 'stage_up', 'stage_down'].includes(command.action)
        || command.amount !== action.amount)
      throw new Error('Invalid durable native command; journal preserved.');
    // Missing legacy fields mean the full clip. Keep the saved command bytes
    // intact: a dispatched command's digest and ownership must never change.
    validateSoundRange(command.startSeconds, command.endSeconds);
    portraitImages.prefetch(command.avatar);
    const receiptFile = path.join(receipts, action.id + '.json');
    const target = path.join(inbox, 'command-' + action.id + '.json');
    const marker = path.join(dispatch, action.id + '.json');
    if (fs.existsSync(receiptFile)) {
      const receipt = readJSON(receiptFile, 8192);
      if (receipt.id !== action.id || !['accepted', 'cancelled', 'error', 'applying', 'queued'].includes(receipt.status))
        throw new Error('Invalid native receipt for ' + action.id + '; no replay.');
      if (receipt.status === 'applying' || receipt.status === 'queued') return true; // Durable native ownership; later effects need not wait for playback.
      if (receipt.status === 'error') fail(new Error('Native command error ' + action.id + ': ' + String(receipt.message || 'no playback confirmed').slice(0, 512)));
      return true;
    }
    if (fs.existsSync(marker)) {
      const saved = readJSON(marker, 8192);
      // Only an undispatched legacy backlog may acquire the stale sentinel.
      // Bind both snapshots; never reinterpret an existing native-owned file.
      const migrated = Object.hasOwn(saved, 'pendingDigest');
      if (migrated && (Object.hasOwn(command, 'actionEpoch') || saved.pendingDigest !== hash(command)))
        throw new Error('Dispatch journal mismatch; no replay.');
      const dispatched = migrated ? { ...command, actionEpoch: 0, blockedAtEnqueue: true } : command;
      if (saved.id !== action.id || saved.digest !== hash(dispatched)) throw new Error('Dispatch journal mismatch; no replay.');
      if (!fs.existsSync(target)) throw new Error('Native command disappeared without a receipt: ' + action.id + '; no replay.');
      if (hash(readJSON(target, 8192)) !== saved.digest) throw new Error('Native inbox changed; no replay.');
      return false; // Native owns this existing file. Never rewrite it.
    }
    if (fs.existsSync(target)) throw new Error('Unjournaled native command exists; inspect before resuming.');
    entries(inbox, name => /^command-.*\.json$/.test(name), MAX_PENDING - 1);
    if (dispatchCount >= MAX_HISTORY) throw new Error('Dispatch receipt capacity reached; history preserved.');
    // A crash between this flushed intent and the inbox write is deliberately
    // ambiguous. The next run reports it instead of risking double playback.
    // Epoch zero plus the blocked flag marks an unknown legacy enqueue stale
    // even if native upgrades a missing/zero epoch for old QA fixtures.
    const dispatched = Object.hasOwn(command, 'actionEpoch') ? command : { ...command, actionEpoch: 0, blockedAtEnqueue: true };
    atomicJSON(marker, { schema: 1, id: action.id, digest: hash(dispatched),
      ...(dispatched === command ? {} : { pendingDigest: hash(command) }) }); dispatchCount++;
    atomicJSON(target, dispatched);
    return false; // Keep the durable head until a terminal native receipt exists.
  }
  queue = createOutgoing(stateFile, { write: atomicJSON, send,
    snapshotState: () => actions.snapshot(), restoreState: saved => actions.restore(saved), stateVersion: () => actions.revision });

  function enqueueState() {
    const file = path.join(control, 'state.json');
    const unknown = { actionEpoch: 0, blockedAtEnqueue: true };
    if (!fs.existsSync(file)) return unknown;
    const state = readJSON(file);
    if (!state || typeof state !== 'object' || Array.isArray(state)) throw new Error('Invalid native action state.');
    if (!Object.hasOwn(state, 'actionEpoch')) return unknown; // Pre-epoch native version.
    if (!Number.isInteger(state.actionEpoch) || state.actionEpoch < 1 || state.actionEpoch > 2147483647)
      throw new Error('Native actionEpoch must be a positive int32.');
    if (typeof state.actionsBlocked !== 'boolean') throw new Error('Native actionsBlocked must be a boolean.');
    return { actionEpoch: state.actionEpoch, blockedAtEnqueue: state.actionsBlocked };
  }

  function ingest(type, payload, context) {
    if (closed || fault) return false;
    try {
      refresh();
      return queue.accept(() => {
        // Capture before normalization consumes the event, and before the
        // durable commit. A blocked gift still goes to native for cancellation.
        const actionState = enqueueState();
        const action = type === 'gift' ? actions.ingest(payload, context) : actions.ingestInteraction(type, payload, context);
        if (!action) return null;
        const rule = type === 'gift' ? settings.rules.find(row => row.giftId === action.presentation.giftId) : settings[type];
        if (!rule) throw new Error('Missing action binding.');
        const command = { id: action.id, action: rule.action, amount: action.amount, soundId: rule.soundId,
          durationSeconds: rule.durationSeconds, volumePercent: rule.volumePercent,
          startSeconds: rule.startSeconds, endSeconds: rule.endSeconds,
          sender: action.sender.username, avatar: action.sender.avatarUrl || '', source: type,
          giftId: type === 'gift' ? action.presentation.giftId : '',
          giftName: type === 'gift' ? action.presentation.giftName || catalog.get(action.presentation.giftId) || '' : '', ...actionState };
        return { ...action, command };
      });
    } catch (error) { fail(error); return false; }
  }
  try {
    live = liveFactory({ ...liveOptions,
      onStatus(value) { liveState = { ...value, username: value.username || liveState.username }; status(); },
      onGift: (payload, context) => { observe('gift', payload); return ingest('gift', payload, context); },
      onLike: (payload, context) => { observe('like', payload); return ingest('like', payload, context); },
      onFollow: (payload, context) => { observe('follow', payload); return ingest('follow', payload, context); },
      onChat: (payload, context) => { observe('comment', payload); return liveOptions.onChat?.(payload, context); } });
    status();
    try { refresh(); } catch (error) { fail(error); }
  } catch (error) { portraitImages.close(); for (const release of releases.reverse()) release(); throw error; }

  function controls() {
    for (const name of entries(outbox, name => /^request-.*\.json$/.test(name), 128).slice(0, REQUEST_BUDGET)) {
      const file = path.join(outbox, name);
      const request = readJSON(file, 4096);
      if (!request || typeof request.id !== 'string' || !request.id.trim() || request.id.length > 256
          || !['connect', 'disconnect'].includes(request.action)) throw new Error('Invalid connect/disconnect request: ' + name);
      const marker = path.join(requests, hash(request.id) + '.json');
      const digest = hash(request);
      if (fs.existsSync(marker)) {
        if (readJSON(marker, 1024).digest !== digest) throw new Error('Control ID reused with different content.');
        fs.unlinkSync(file); continue;
      }
      if (requestCount >= MAX_HISTORY) throw new Error('Control receipt capacity reached; history preserved.');
      // Persist before connect. A stale request after a crash never reconnects by itself.
      atomicJSON(marker, { digest }); requestCount++;
      fs.unlinkSync(file);
      if (request.action === 'disconnect') {
        live.stop(); fault = ''; liveState = { status: 'disconnected', username: liveState.username, roomId: '', message: 'Disconnected by request.' }; status();
      } else {
        refresh(); queue.save();
        const account = username(request.account || settings.account);
        fault = ''; liveState = { ...liveState, username: account }; status();
        void Promise.resolve(live.start(account)).catch(fail);
      }
    }
  }
  return {
    // The exact production ingestion path is exposed for offline synthetic tests.
    ingest,
    tick() {
      if (closed) return;
      try { refresh(); controls(); queue.flush(); status(); } catch (error) { fail(error); }
    },
    start() { if (!timer && !closed) { this.tick(); timer = setInterval(() => this.tick(), 250); } return this; },
    get pending() { return queue.count; },
    // Separate durable storage/dispatch faults from recoverable LIVE status.
    get fatalError() { return fault; },
    get status() { return { ...liveState, ...(fault ? { status: 'error', message: fault } : {}), eventsSummary: summary(), portraitImages: portraitImages.diagnostics }; },
    close() {
      if (closed) return;
      closed = true; clearInterval(timer); live.close(); portraitImages.close();
      try { liveState = { status: 'disconnected', username: liveState.username, roomId: '', message: 'Bridge stopped.' }; status(); }
      finally { for (const release of releases.reverse()) release(); }
    }
  };
}

function cli(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 2) {
    const key = argv[index];
    if (!['--game', '--data', '--parent-pid'].includes(key) || !argv[index + 1] || args[key.slice(2)])
      throw new Error('Usage: node main.cjs --game <privategame> --data <datadir>');
    args[key.slice(2)] = argv[index + 1];
  }
  const parent=Number(args['parent-pid']);
  if(args['parent-pid'] && (!Number.isSafeInteger(parent)||parent<1))throw new Error('Invalid parent process.');
  const bridge = createBridge(args).start();
  let parentWatch;
  const stop = () => { clearInterval(parentWatch);bridge.close(); process.exitCode = 0; };
  if(parent)parentWatch=setInterval(()=>{try{process.kill(parent,0);}catch(error){if(error.code==='ESRCH')stop();}},500);
  process.once('SIGINT', stop); process.once('SIGTERM', stop);
  return bridge;
}
if (require.main === module) {
  try { cli(process.argv.slice(2)); }
  catch (error) { process.stderr.write(error.message + '\n'); process.exitCode = 1; }
}
module.exports = { createBridge, cli };
