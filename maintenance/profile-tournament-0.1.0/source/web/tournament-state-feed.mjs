const WATCH_INTERVAL_MS = 800;
const ACTIVE_STALE_MS = 800;
const IDLE_STALE_MS = 7500;
const RETRY_MS = 350;
const RECONNECT_MS = 3500;
const RENDER_DEADLINE_MS = 100;

export function followTournamentState({ streamUrl, stateUrl, render, window = globalThis,
  valid = state => typeof state?.phase === 'string' }) {
  let stream;
  let request;
  let requestTimeout = null;
  let closed = false;
  let active = false;
  let transportError = false;
  let version = 0;
  let latestStream = -Infinity;
  let lastAttempt = -Infinity;
  let streamStarted = 0;
  let lastSignature = '';
  let pending;
  let frame = null;
  let renderTimeout = null;

  function flush() {
    if (frame !== null) window.cancelAnimationFrame?.(frame);
    if (renderTimeout !== null) window.clearTimeout(renderTimeout);
    frame = renderTimeout = null;
    const next = pending;
    pending = undefined;
    if (!closed && next) render(next);
  }

  function deliver(state, raw) {
    if (!state || typeof state !== 'object' || !valid(state)) return;
    // SSE already contains serialized JSON. A hand-picked field list missed
    // gift-view match/HP, pause, themes and catalogue changes and froze the bar.
    const signature = raw || JSON.stringify(state);
    active = !state.paused && ['countdown', 'fighting', 'shield', 'ko'].includes(state.phase);
    if (signature !== lastSignature) {
      lastSignature = signature;
      pending = state;
      if (!window.requestAnimationFrame) flush();
      else if (frame === null) {
        frame = window.requestAnimationFrame(flush);
        // Browser sources can suspend rAF while hidden/minimized. Keep the
        // same single latest snapshot, but do not let HP/clock wait on a frame.
        renderTimeout = window.setTimeout(flush, RENDER_DEADLINE_MS);
      }
    }
  }

  async function refresh() {
    const now = window.performance.now();
    if (closed || request || now - lastAttempt < RETRY_MS) return;
    lastAttempt = now;
    const controller = new AbortController();
    request = controller;
    const receivedBefore = version;
    const timeout = window.setTimeout(() => {
      // A stalled body may settle after abort (or never settle). Retire its
      // ownership now so it cannot block the next poll or overwrite its result.
      if (request === controller) { request = undefined; requestTimeout = null; }
      controller.abort();
    }, 1400);
    requestTimeout = timeout;
    try {
      const response = await window.fetch(stateUrl, { cache: 'no-store', signal: controller.signal });
      if (!response.ok) return;
      const state = await response.json();
      if (!closed && request === controller && !controller.signal.aborted
          && version === receivedBefore) deliver(state);
    } catch {}
    finally {
      window.clearTimeout(timeout);
      if (request === controller) { request = undefined; requestTimeout = null; }
    }
  }

  function connect() {
    stream?.close();
    streamStarted = window.performance.now();
    const source = new window.EventSource(streamUrl);
    stream = source;
    source.onmessage = event => {
      if (closed || source !== stream) return;
      try {
        const state = JSON.parse(event.data);
        if (!state || !valid(state)) return;
        deliver(state, event.data);
        version++;
        latestStream = window.performance.now();
        transportError = false;
      } catch {}
    };
    source.onerror = () => {
      if (closed || source !== stream) return;
      transportError = true;
      void refresh();
    };
  }

  function check() {
    if (closed) return;
    const now = window.performance.now();
    const lag = now - latestStream;
    if (transportError || lag >= (active ? ACTIVE_STALE_MS : IDLE_STALE_MS)) void refresh();
    if ((transportError || active) && lag >= RECONNECT_MS && now - streamStarted >= RECONNECT_MS) connect();
  }

  connect();
  void refresh();
  const watchdog = window.setInterval(check, WATCH_INTERVAL_MS);
  function resume() {
    if (closed || window.document?.visibilityState === 'hidden') return;
    flush();
    lastAttempt = -Infinity;
    void refresh();
    if (transportError) connect();
  }
  window.addEventListener?.('pageshow', resume);
  window.addEventListener?.('online', resume);
  window.document?.addEventListener('visibilitychange', resume);
  return () => {
    closed = true;
    window.clearInterval(watchdog);
    stream?.close();
    request?.abort();
    if (requestTimeout !== null) window.clearTimeout(requestTimeout);
    if (renderTimeout !== null) window.clearTimeout(renderTimeout);
    if (frame !== null) window.cancelAnimationFrame?.(frame);
    pending = undefined;
    window.removeEventListener?.('pageshow', resume);
    window.removeEventListener?.('online', resume);
    window.document?.removeEventListener('visibilitychange', resume);
  };
}
