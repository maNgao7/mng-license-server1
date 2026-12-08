'use strict';
const { pathToFileURL } = require('node:url');
const { createLiveSession } = require('../runtime/live-session.cjs');
const { createGameLiveClient } = require('../runtime/game-live-client.cjs');
const { ownerFromEnvironment, requestJSON, detectOwner } = require('../runtime/owner.cjs');
const { installed } = require('./dependencies.cjs');
const MAX_BASELINE_EVENTS = 50000;
const ROOM_CHECK_MS = 10000, ROOM_CHECK_TIMEOUT_MS = 5000;
const clean = value => typeof value === 'string' ? value.trim().replace(/^@/, '').toLowerCase() : '';
function connectionStatus(value) {
  const offline = ['offline', 'stream-ended'].includes(value.reason);
  if (value.status === 'connected' && value.isLive === false && !offline)
    return { ...value, status: 'error', roomId: '', message: 'Canlı yayın oda durumu doğrulanamadı; ortak yayın sahibinin güncel yanıtı bekleniyor.' };
  if (value.status === 'waiting' || value.status === 'connected' && offline)
    return { ...value, status: 'disconnected', roomId: '', message: value.reason === 'stream-ended'
      ? 'Canlı yayın sona erdi. Yeni yayın bekleniyor.' : 'Hesap şu anda canlı yayında değil. Yeni yayın bekleniyor.' };
  return value;
}
// Keep the shared runtime intact. Only the actual SDK owner has a room query;
// shared transports consume their publisher's verified state and end events.
function verifiedConnection(connection, events, timers) {
  let active = true, health, deadline;
  const clear = () => { timers.clearTimeout(health); timers.clearTimeout(deadline); };
  async function verify(roomId, cached) {
    const info = cached || connection.roomInfo;
    const cachedStatus = info?.data?.status ?? info?.status;
    if (typeof connection.fetchRoomInfo !== 'function') {
      if (cachedStatus === 4 || cachedStatus === '4') return 'offline';
      return cachedStatus === undefined || cachedStatus === 2 || cachedStatus === '2' ? '' : 'unverified';
    }
    // SDK roomInfo is mutable cached data. An old ended room must not skip a
    // fresh verification of the connected room or override its current status.
    const fresh = await connection.fetchRoomInfo(roomId);
    const id = fresh?.data?.id_str ?? fresh?.data?.id ?? fresh?.id_str ?? fresh?.id;
    if (id !== undefined && String(id) !== String(roomId)) return 'unverified';
    const value = fresh?.data?.status ?? fresh?.status;
    if (value === 4 || value === '4') return 'offline';
    if (value !== 2 && value !== '2') return 'unverified';
    return '';
  }
  const failure = reason => Object.assign(new Error(reason === 'offline'
    ? 'TikTok LIVE is not online' : 'TikTok LIVE room status could not be verified.'),
    { name: reason === 'offline' ? 'UserOfflineError' : 'Error' });
  function check(roomId) {
    if (!active || typeof connection.fetchRoomInfo !== 'function') return;
    health = timers.setTimeout(async () => {
      health = undefined;
      if (!active) return;
      deadline = timers.setTimeout(() => {
        if (active) connection.emit(events.ERROR || 'error', Object.assign(new Error('Room verification timed out'), { code: 'ETIMEDOUT' }));
      }, ROOM_CHECK_TIMEOUT_MS);
      try {
        const reason = await verify(roomId);
        if (!active) return;
        timers.clearTimeout(deadline); deadline = undefined;
        if (reason) connection.emit(reason === 'offline' ? events.STREAM_END || 'streamEnd' : events.ERROR || 'error', failure(reason));
        else check(roomId);
      } catch (error) { if (active) connection.emit(events.ERROR || 'error', error); }
    }, ROOM_CHECK_MS);
  }
  return {
    on: connection.on.bind(connection), removeListener: connection.removeListener.bind(connection), listeners: connection.listeners.bind(connection),
    get isConnected() { return connection.isConnected; }, get roomInfo() { return connection.roomInfo; },
    get wsClient() { return connection.wsClient; }, get liveStage() { return connection.liveStage; },
    async connect() {
      const result = await connection.connect();
      if (!active) { await connection.disconnect(); return result; }
      const reason = await verify(result?.roomId, result?.roomInfo);
      if (!active) { await connection.disconnect(); return result; }
      if (reason) throw failure(reason);
      check(result?.roomId);
      return result;
    },
    disconnect() { active = false; clear(); return connection.disconnect(); }
  };
}
function username(value) {
  const name = clean(value);
  if (!/^[a-z0-9_.]{2,32}$/.test(name)) throw new Error('username must contain 2–32 letters, digits, underscores or dots.');
  return name;
}
function createLive({ onStatus, onGift, onLike = () => {}, onFollow = () => {}, onChat = () => {}, onGifts = () => {}, env = process.env,
  createConnection, ownerGuard = detectOwner, request = requestJSON, pollMs = 200, guardMs = 1000,
  sessionTimers = globalThis } = {}) {
  let generation = 0, closed = false, session, timer, guardTimer, guardBusy = false, active = '';
  const skippedOwnerEvents = new Set();
  let ownerBaselineError = '';
  let removeRaw = () => {}, currentState = { status: 'disconnected', message: 'Waiting for an explicit connect request.' };
  const valid = run => !closed && run === generation;
  function publish(value) {
    const next = { ...connectionStatus(value) };
    const changed = ['status', 'message', 'username', 'roomId'].some(key => next[key] !== currentState[key]);
    currentState = next;
    if (changed) onStatus(currentState);
  }
  function stop(notify = true) {
    generation++; active = '';
    clearTimeout(timer); clearInterval(guardTimer); guardTimer = undefined;
    removeRaw(); removeRaw = () => {};
    session?.close(); session = undefined;
    const idle = { status: 'disconnected', message: 'Bridge subscription disconnected.' };
    if (notify) publish(idle); else currentState = idle;
  }
  async function pollOwner(owner, name, run) {
    let cursor = 0, journal = '', drained = false;
    let activeRoom = '';
    let chatRoom = '', chatSince = 0, chatReady = false;
    async function poll() {
      if (!valid(run)) return;
      try {
        if (ownerBaselineError) throw new Error(ownerBaselineError);
        const route = owner.kind === 'forza'
          ? `/poll?username=${encodeURIComponent(name)}&after=${cursor}`
          : `/state?after=${cursor}${journal ? '&sessionId=' + encodeURIComponent(journal) : ''}`;
        let data = await request(owner.url, route, { token: owner.token });
        if (!valid(run)) return;
        if (data.schemaVersion !== 1 || !data.status || !Array.isArray(data.events) || data.events.length > 250)
          throw new Error('Invalid shared owner response.');
        if (clean(data.status.username) !== name) throw new Error('Launcher is using a different LIVE account.');
        if (!['disconnected', 'connecting', 'connected', 'error', 'waiting'].includes(data.status.status))
          throw new Error('Invalid shared owner status.');
        data = { ...data, status: connectionStatus(data.status) };
        if (data.status.status === 'connected') {
          const roomId = data.status.roomId ?? data.status.room_id ?? data.roomId ?? data.room_id;
          if (!(typeof roomId === 'string' || Number.isSafeInteger(roomId))
            || !/^[1-9]\d{0,31}$/.test(String(roomId || '')) || data.status.isConnected === false) {
            activeRoom = ''; drained = false;
            data = { ...data, status: { ...data.status, status: 'error', roomId: '',
              message: 'Shared LIVE owner did not verify an active room; connection is not confirmed.' } };
          } else data = { ...data, status: { ...data.status, roomId: String(roomId) } };
        }
        const remoteSession = data.sessionId || (owner.kind === 'forza' ? 'forza-publisher' : '');
        if (typeof remoteSession !== 'string' || !remoteSession || remoteSession.length > 128)
          throw new Error('Shared owner has no valid event session ID.');
        if (remoteSession !== journal) { cursor = 0; drained = false; journal = remoteSession; chatRoom = ''; }
        const room = data.status.roomId ?? data.status.room_id ?? data.roomId ?? data.room_id;
        const nextChatRoom = data.status.status === 'connected' && (typeof room === 'string' || Number.isSafeInteger(room))
          && /^[1-9]\d{0,31}$/.test(String(room)) ? String(room) : '';
        // A previously baselined real room can vouch for a replacement journal,
        // including after HTTP errors. A different or unverified connected room
        // must drain its own backlog before any engagement can earn actions.
        if (data.status.status !== 'connected') drained = false;
        else if (nextChatRoom && nextChatRoom === activeRoom) drained = true;
        else if (nextChatRoom !== activeRoom) { drained = false; activeRoom = ''; }
        if (chatRoom !== nextChatRoom) { chatRoom = nextChatRoom; chatSince = Date.now(); chatReady = false; }
        publish(data.status);
        for (const row of data.events) {
          if (!valid(run)) return;
          if (!Number.isSafeInteger(row?.seq) || row.seq < 1) throw new Error('Invalid owner event sequence.');
          if (row.seq <= cursor) continue;
          if (['gift', 'like', 'follow'].includes(row.value?.type)) {
            const id = typeof row.value.eventId === 'string' || Number.isSafeInteger(row.value.eventId)
              ? String(row.value.eventId).trim() : '';
            if (!id || id === '0' || id.length > 256)
              ownerBaselineError = 'Shared owner event has no stable ID; LIVE actions stopped.';
            const key = JSON.stringify([name, row.value.type, id]);
            // Baseline rows never reach actions, so retain their stable IDs here,
            // across journal/room changes and reconnects. Never evict old IDs.
            if (!drained && !skippedOwnerEvents.has(key)) {
              if (skippedOwnerEvents.size >= MAX_BASELINE_EVENTS)
                ownerBaselineError = 'Shared owner baseline receipt capacity reached; LIVE actions stopped.';
              if (!ownerBaselineError) skippedOwnerEvents.add(key);
            }
            if (ownerBaselineError) throw new Error(ownerBaselineError);
            if (skippedOwnerEvents.has(key)) { cursor = row.seq; continue; }
          }
          if (drained && chatReady && row.value?.type === 'chat') {
            // A journal row cannot vouch for its own room or a normalized username.
            onChat(row.value, { username: name, roomId: chatRoom, since: chatSince, meta: row });
          }
          if (drained && data.status.status === 'connected' && row.value?.type === 'gift')
            // Owner event IDs are already globally normalized. Keep this scope
            // stable when its journal restarts so a replay cannot become new.
            onGift(row.value, { username: name, roomId: 'shared-owner:' + name, profileRoomId: chatRoom, isDelta: true, meta: row });
          if (drained && data.status.status === 'connected' && ['like', 'follow'].includes(row.value?.type)) {
            // Old helpers omit room IDs altogether. They can still supply gifts,
            // but cannot safely scope per-room engagement rewards. Never use a
            // journal ID as a room: reconnect/journal restart must not earn more.
            const roomId = data.status.roomId ?? data.status.room_id ?? data.roomId ?? data.room_id
              ?? row.value.roomId ?? row.value.room_id ?? row.value.common?.roomId ?? row.value.common?.room_id;
            if (/^[1-9]\d{0,31}$/.test(String(roomId || ''))) {
              const callback = row.value.type === 'like' ? onLike : onFollow;
              callback(row.value, { username: name, roomId: String(roomId), profileRoomId: chatRoom, isDelta: true, meta: row });
            }
          }
          cursor = row.seq;
        }
        // Initial attach and room changes baseline their backlog. Chat also
        // keeps its existing fresh-attach guard on each replacement journal.
        if (data.status.status === 'connected' && data.events.length < (owner.kind === 'forza' ? 100 : 250)) {
          drained = true; activeRoom = nextChatRoom;
          if (chatRoom) chatReady = true;
        }
      } catch (error) {
        if (!valid(run)) return;
        chatReady = false; chatRoom = ''; drained = false;
        if (error.message === 'owner-http-409' || owner.kind === 'forza' && error.message === 'owner-http-400') {
          journal = ''; cursor = 0; drained = false;
        }
        publish({ status: 'error', message: ownerBaselineError || 'Shared LIVE owner unavailable or invalid; no independent connection opened.' });
      }
      if (valid(run)) timer = setTimeout(poll, pollMs);
    }
    if (owner.kind !== 'forza') {
      try { await request(owner.url, '/connect', { token: owner.token, method: 'POST', body: { username: name } }); }
      catch {
        if (valid(run)) publish({ status: 'error', message: 'Shared LIVE owner connect failed; no independent connection opened.' });
        return;
      }
    }
    if (valid(run)) void poll();
  }
  async function start(input) {
    const name = username(input);
    if (closed) throw new Error('Bridge closed.');
    if (name === active && ['connecting', 'connected'].includes(currentState.status)) return;
    stop(false); active = name;
    const run = generation;
    publish({ status: 'connecting', message: 'Connecting to the selected LIVE owner.' });
    try {
      const hasShared = Boolean(env.MNG_SHARED_LIVE_URL || env.MNG_SHARED_LIVE_TOKEN);
      const owner = hasShared ? null : ownerFromEnvironment(env);
      if (owner) return await pollOwner(owner, name, run);
      if (hasShared && (!env.MNG_SHARED_LIVE_URL || !env.MNG_SHARED_LIVE_TOKEN)) throw new Error('Incomplete shared LIVE environment.');
      const events = {};
      const assertNoOwner = async () => {
        const owners = await ownerGuard();
        if (!valid(run)) throw new Error('Cancelled connection.');
        if (owners.length) throw new Error('Launcher LIVE owner detected. Start this game with its shared owner environment.');
      };
      if (!hasShared) await assertNoOwner();
      if (!valid(run)) return;
      const currentSession = createLiveSession({ events, timers: sessionTimers,
        createConnection: async channel => {
          if (!valid(run)) throw new Error('Cancelled connection.');
          const attempt = currentSession.status().attempt;
          const activeAttempt = () => valid(run) && currentSession.status().status === 'connecting'
            && currentSession.status().attempt === attempt;
          let connection;
          if (hasShared) connection = createGameLiveClient(channel, { url: env.MNG_SHARED_LIVE_URL, token: env.MNG_SHARED_LIVE_TOKEN });
          else {
            await assertNoOwner();
            if (!activeAttempt()) throw new Error('Replaced connection attempt.');
            if (createConnection) connection = await createConnection(channel);
            else {
              const sdk = await import(pathToFileURL(installed('tiktok-live-connector', env)).href);
              if (!activeAttempt()) throw new Error('Replaced connection attempt.');
              Object.assign(events, sdk.WebcastEvent, sdk.ControlEvent);
              connection = new sdk.TikTokLiveConnection(channel, { processInitialData: false, enableExtendedGiftInfo: false });
            }
          }
          if (!activeAttempt()) return connection; // Verified session retires late factories.
          removeRaw();
          const listeners = [];
          const history = new WeakSet();
          if (!hasShared) {
            const sdkWebSocketEvent = events.WEBSOCKET_CONNECTED || 'websocketConnected';
            const recordHistory = transport => transport.prependListener('protoMessageFetchResult', batch => {
              // The connector emits decodedData.data to event listeners. History must not earn gifts, likes or follows either.
              for (const message of batch.messages || []) {
                if (message.isHistory && message.decodedData?.data)
                  history.add(message.decodedData.data);
              }
            });
            connection.on(sdkWebSocketEvent, recordHistory); listeners.push([sdkWebSocketEvent, recordHistory]);
          }
          const listen = (event, callback) => {
            const listener = (payload, meta) => {
              const state = currentSession.status();
              if (valid(run) && state.status === 'connected' && state.attempt === attempt && !history.has(payload))
                callback(payload, { username: name, roomId: state.roomId, since: state.lastConnectedAt, meta });
            };
            connection.on(event, listener); listeners.push([event, listener]);
          };
          listen(events.GIFT || 'gift', onGift);
          listen(events.LIKE || 'like', onLike);
          listen(events.FOLLOW || 'follow', onFollow);
          listen(events.CHAT || 'chat', (payload, context) => { if (!history.has(payload)) onChat(payload, context); });
          // Same SDK social mapping as verified live-session. Some owners emit
          // follow directly; duplicate social/direct IDs are consumed only once.
          listen(events.SOCIAL || 'social', (payload, context) => {
            const label = String(payload?.common?.displayText?.key || payload?.label || payload?.displayType || payload?.event || '');
            if (!/share|payla/i.test(label) && /follow|takip/i.test(label)) onFollow(payload, context);
          });
          removeRaw = () => { for (const [event, listener] of listeners) connection.removeListener(event, listener); };
          return hasShared ? connection : verifiedConnection(connection, events, sessionTimers);
        },
        onStatus(value) { if (valid(run)) publish(value); },
        // Only the listener above receives gifts, before the verified final-combo filter.
        onEvent() {}
      });
      session = currentSession;
      if (!hasShared) {
        guardTimer = setInterval(async () => {
          if (guardBusy || !valid(run)) return;
          guardBusy = true;
          try { await assertNoOwner(); }
          catch {
            if (valid(run)) { stop(false); publish({ status: 'error', message: 'Launcher owner appeared. Independent LIVE stopped; shared owner environment required.' }); }
          } finally { guardBusy = false; }
        }, guardMs);
        guardTimer.unref();
      }
      await currentSession.start(name);
      if (valid(run) && hasShared && currentSession.status().status === 'connected') {
        // Catalog is optional; never fetch an additional account/session for it.
        onGifts([]);
      }
    } catch (error) {
      if (valid(run)) { stop(false); publish({ status: 'error', message: error.message }); }
    }
  }
  return { start, stop, status: () => ({ ...currentState }), close() { stop(false); closed = true; } };
}
module.exports = { createLive, username };
