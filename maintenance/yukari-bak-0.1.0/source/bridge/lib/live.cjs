'use strict';
const { pathToFileURL } = require('node:url');
const { createLiveSession } = require('../runtime/live-session.cjs');
const { createGameLiveClient } = require('../runtime/game-live-client.cjs');
const { ownerFromEnvironment, requestJSON, detectOwner } = require('../runtime/owner.cjs');
const { installed } = require('./dependencies.cjs');
const clean = value => typeof value === 'string' ? value.trim().replace(/^@/, '').toLowerCase() : '';
function username(value) {
  const name = clean(value);
  if (!/^[a-z0-9_.]{2,32}$/.test(name)) throw new Error('username must contain 2–32 letters, digits, underscores or dots.');
  return name;
}
function createLive({ onStatus, onGift, onLike = () => {}, onFollow = () => {}, onGifts = () => {}, env = process.env,
  createConnection, ownerGuard = detectOwner, request = requestJSON, pollMs = 200, guardMs = 1000,
  sessionTimers = globalThis } = {}) {
  let generation = 0, closed = false, session, timer, guardTimer, guardBusy = false, active = '';
  let removeRaw = () => {}, currentState = { status: 'disconnected', message: 'Waiting for an explicit connect request.' };
  const valid = run => !closed && run === generation;
  function publish(value) {
    const next = { ...value, status: value.status === 'waiting' ? 'connecting' : value.status };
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
    async function poll() {
      if (!valid(run)) return;
      try {
        const route = owner.kind === 'forza'
          ? `/poll?username=${encodeURIComponent(name)}&after=${cursor}`
          : `/state?after=${cursor}${journal ? '&sessionId=' + encodeURIComponent(journal) : ''}`;
        const data = await request(owner.url, route, { token: owner.token });
        if (!valid(run)) return;
        if (data.schemaVersion !== 1 || !data.status || !Array.isArray(data.events) || data.events.length > 250)
          throw new Error('Invalid shared owner response.');
        if (clean(data.status.username) !== name) throw new Error('Launcher is using a different LIVE account.');
        if (!['disconnected', 'connecting', 'connected', 'error', 'waiting'].includes(data.status.status))
          throw new Error('Invalid shared owner status.');
        const remoteSession = data.sessionId || (owner.kind === 'forza' ? 'forza-publisher' : '');
        if (typeof remoteSession !== 'string' || !remoteSession || remoteSession.length > 128)
          throw new Error('Shared owner has no valid event session ID.');
        if (remoteSession !== journal) { cursor = 0; drained = false; journal = remoteSession; }
        publish(data.status);
        for (const row of data.events) {
          if (!valid(run)) return;
          if (!Number.isSafeInteger(row?.seq) || row.seq < 1) throw new Error('Invalid owner event sequence.');
          if (row.seq <= cursor) continue;
          if (drained && data.status.status === 'connected' && row.value?.type === 'gift')
            // Owner event IDs are already globally normalized. Keep this scope
            // stable when its journal restarts so a replay cannot become new.
            onGift(row.value, { username: name, roomId: 'shared-owner:' + name, isDelta: true, meta: row });
          if (drained && data.status.status === 'connected' && ['like', 'follow'].includes(row.value?.type)) {
            // Old helpers omit room IDs altogether. They can still supply gifts,
            // but cannot safely scope per-room engagement rewards. Never use a
            // journal ID as a room: reconnect/journal restart must not earn more.
            const roomId = data.status.roomId ?? data.status.room_id ?? data.roomId ?? data.room_id
              ?? row.value.roomId ?? row.value.room_id ?? row.value.common?.roomId ?? row.value.common?.room_id;
            if (/^[1-9]\d{0,31}$/.test(String(roomId || ''))) {
              const callback = row.value.type === 'like' ? onLike : onFollow;
              callback(row.value, { username: name, roomId: String(roomId), isDelta: true, meta: row });
            }
          }
          cursor = row.seq;
        }
        // Joining a journal never imports gifts from before this game's attach.
        if (data.status.status === 'connected' && data.events.length < (owner.kind === 'forza' ? 100 : 250)) drained = true;
      } catch (error) {
        if (!valid(run)) return;
        if (error.message === 'owner-http-409' || owner.kind === 'forza' && error.message === 'owner-http-400') {
          journal = ''; cursor = 0; drained = false;
        }
        publish({ status: 'error', message: 'Shared LIVE owner unavailable or invalid; no independent connection opened.' });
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
          const listen = (event, callback) => {
            const listener = (payload, meta) => {
              const state = currentSession.status();
              if (valid(run) && state.status === 'connected' && state.attempt === attempt)
                callback(payload, { username: name, roomId: state.roomId, meta });
            };
            connection.on(event, listener); listeners.push([event, listener]);
          };
          listen(events.GIFT || 'gift', onGift);
          listen(events.LIKE || 'like', onLike);
          listen(events.FOLLOW || 'follow', onFollow);
          // Same SDK social mapping as verified live-session. Some owners emit
          // follow directly; duplicate social/direct IDs are consumed only once.
          listen(events.SOCIAL || 'social', (payload, context) => {
            const label = String(payload?.common?.displayText?.key || payload?.label || payload?.displayType || payload?.event || '');
            if (!/share|payla/i.test(label) && /follow|takip/i.test(label)) onFollow(payload, context);
          });
          removeRaw = () => { for (const [event, listener] of listeners) connection.removeListener(event, listener); };
          return connection;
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
