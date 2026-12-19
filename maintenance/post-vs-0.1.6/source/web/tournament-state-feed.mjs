const WATCH_INTERVAL_MS = 800;
const ACTIVE_STALE_MS = 2200;
const IDLE_STALE_MS = 7500;
const RETRY_MS = 1300;
const RECONNECT_MS = 9500;

export function followTournamentState({ streamUrl, stateUrl, render, window = globalThis,
  valid = state => typeof state?.phase === 'string' }) {
  let stream;
  let request;
  let closed = false;
  let active = false;
  let transportError = false;
  let version = 0;
  let latestStream = -Infinity;
  let lastAttempt = -Infinity;
  let streamStarted = 0;
  let lastSignature = '';

  function deliver(state) {
    if (!state || typeof state !== 'object' || !valid(state)) return;
    const signature = JSON.stringify(state);
    active = !state.paused && ['countdown', 'fighting', 'shield', 'ko'].includes(state.phase);
    if (signature !== lastSignature) {
      render(state);
      lastSignature = signature;
    }
  }

  async function refresh() {
    const now = window.performance.now();
    if (closed || request || now - lastAttempt < RETRY_MS) return;
    lastAttempt = now;
    const controller = new AbortController();
    request = controller;
    const receivedBefore = version;
    const timeout = window.setTimeout(() => controller.abort(), 2800);
    try {
      const response = await window.fetch(stateUrl, { cache: 'no-store', signal: controller.signal });
      if (!response.ok) return;
      const state = await response.json();
      if (!closed && version === receivedBefore) deliver(state);
    } catch {}
    finally {
      window.clearTimeout(timeout);
      if (request === controller) request = undefined;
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
        deliver(state);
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
  return () => {
    closed = true;
    window.clearInterval(watchdog);
    stream?.close();
    request?.abort();
  };
}
