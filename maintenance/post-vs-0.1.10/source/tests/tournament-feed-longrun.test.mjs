import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { followTournamentState } from '../web/tournament-state-feed.mjs';
import { latestStateWriter } from '../src/sse-latest.mjs';
import { createTournamentController } from '../src/tournament.mjs';
import { projectSnapshot } from '../src/server.mjs';

const settle = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };

class Clock {
  now = 0;
  sequence = 0;
  timers = new Map();
  frames = new Map();
  setTimeout = (fn, ms) => this.add(fn, ms, 0);
  clearTimeout = id => this.timers.delete(id);
  setInterval = (fn, ms) => this.add(fn, ms, ms);
  clearInterval = this.clearTimeout;
  requestAnimationFrame = fn => {
    const id = ++this.sequence;
    this.frames.set(id, fn);
    assert.ok(this.frames.size <= 1, 'only one render frame may be pending');
    return id;
  };
  cancelAnimationFrame = id => this.frames.delete(id);
  add(fn, ms, interval) {
    const id = ++this.sequence;
    this.timers.set(id, { fn, at: this.now + ms, interval });
    return id;
  }
  async advance(ms) {
    const end = this.now + ms;
    await settle();
    for (;;) {
      const next = [...this.timers].filter(([, timer]) => timer.at <= end)
        .sort((a, b) => a[1].at - b[1].at || a[0] - b[0])[0];
      if (!next) break;
      const [id, timer] = next;
      this.now = timer.at;
      if (timer.interval) timer.at += timer.interval;
      else this.timers.delete(id);
      timer.fn();
      await settle();
    }
    this.now = end;
    await settle();
  }
  paint() {
    const frames = [...this.frames.values()];
    this.frames.clear();
    for (const fn of frames) fn(this.now);
  }
}

class Events {
  listeners = new Map();
  addEventListener = (name, fn) => {
    if (!this.listeners.has(name)) this.listeners.set(name, new Set());
    this.listeners.get(name).add(fn);
  };
  removeEventListener = (name, fn) => this.listeners.get(name)?.delete(fn);
  emit(name) { for (const fn of this.listeners.get(name) || []) fn(); }
  get count() { return [...this.listeners.values()].reduce((n, set) => n + set.size, 0); }
}

function environment(t, fetch = async () => ({ ok: false })) {
  const clock = new Clock(), window = new Events(), document = new Events();
  const streams = [], shown = [];
  class Stream {
    constructor() {
      streams.push(this);
      assert.equal(streams.filter(source => !source.closed).length, 1, 'one EventSource');
    }
    close() { this.closed = true; }
    push(state) { this.onmessage({ data: JSON.stringify(state) }); }
  }
  Object.assign(window, {
    document, EventSource: Stream, performance: { now: () => clock.now }, fetch,
    setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout,
    setInterval: clock.setInterval, clearInterval: clock.clearInterval,
    requestAnimationFrame: clock.requestAnimationFrame, cancelAnimationFrame: clock.cancelAnimationFrame,
  });
  document.visibilityState = 'visible';
  const stop = followTournamentState({ streamUrl: '/events', stateUrl: '/state', window,
    render: state => shown.push(state) });
  t.after(stop);
  return { clock, window, document, streams, shown, stop };
}

test('a suspended rAF cannot freeze HP, clock or portrait snapshots, even while hidden', async t => {
  const f = environment(t);
  f.streams[0].push({ phase: 'fighting', match: { clockSeconds: 30 }, giftBar: { hp: { left: 100, right: 100 } } });
  await f.clock.advance(150);
  assert.equal(f.shown.at(-1)?.match.clockSeconds, 30, 'render without a single animation frame');
  f.document.visibilityState = 'hidden';
  f.document.emit('visibilitychange');
  for (let hp = 99; hp >= 1; hp--) f.streams[0].push({ phase: 'shield', shieldSide: 'right',
    match: { clockSeconds: 7 }, giftBar: { hp: { left: 100, right: hp } },
    entrants: [{ avatarUrl: '/api/portrait?v=hd', avatarWidth: 512 }] });
  await f.clock.advance(150);
  assert.equal(f.shown.at(-1).giftBar.hp.right, 1);
  assert.equal(f.shown.at(-1).entrants[0].avatarWidth, 512);
  assert.equal(f.clock.frames.size, 0, 'fallback cancels the suspended frame');
  f.document.visibilityState = 'visible';
  f.document.emit('visibilitychange');
  f.clock.paint();
  assert.equal(f.shown.length, 2, 'resuming does not replay the old render');
});

test('an expired GET body cannot replace a later GET and never blocks the next poll', async t => {
  const bodies = [];
  const f = environment(t, async (_url, { signal }) => ({ ok: true,
    json: () => new Promise(resolve => bodies.push({ resolve, signal })) }));
  await settle();
  assert.equal(bodies.length, 1);
  await f.clock.advance(1700);
  assert.equal(bodies[0].signal.aborted, true);
  assert.equal(bodies.length, 2, 'a body that ignores abort must release the poll slot at the deadline');
  bodies[1].resolve({ phase: 'fighting', giftBar: { left: 99 } });
  await settle(); f.clock.paint();
  bodies[0].resolve({ phase: 'fighting', giftBar: { left: 1 } });
  await settle(); f.clock.paint();
  assert.deepEqual(f.shown.map(state => state.giftBar.left), [99]);
});

test('SSE arriving during a GET body wins; replaced sources and stopped callbacks stay inert', async t => {
  let finishBody;
  const f = environment(t, async () => ({ ok: true, json: () => new Promise(resolve => { finishBody = resolve; }) }));
  await settle();
  const first = f.streams[0];
  first.push({ phase: 'fighting', giftBar: { left: 99 } });
  finishBody({ phase: 'fighting', giftBar: { left: 1 } });
  await settle(); f.clock.paint();
  assert.deepEqual(f.shown.map(state => state.giftBar.left), [99]);
  await f.clock.advance(4000);
  assert.ok(first.closed);
  const source = f.streams.at(-1);
  source.push({ phase: 'shield', giftBar: { left: 100 } });
  first.push({ phase: 'lobby', giftBar: { left: 0 } });
  f.clock.paint();
  assert.equal(f.shown.at(-1).giftBar.left, 100);
  const frame = f.clock.frames.values().next().value;
  f.stop();
  source.push({ phase: 'fighting', giftBar: { left: 200 } });
  finishBody({ phase: 'fighting', giftBar: { left: 1 } });
  frame?.();
  await f.clock.advance(2000);
  assert.equal(f.shown.at(-1).giftBar.left, 100);
  assert.equal(f.clock.timers.size, 0);
  assert.equal(f.clock.frames.size, 0);
  assert.equal(f.window.count + f.document.count, 0);
});

test('32 minutes of real tournament gifts, matches and HP survive stalls, hidden frames and SSE reconnection', async t => {
  let f, latest, receive, writer, response, writerSource, accepted;
  let eventsOnline = true, backpressure = false, fetchStalled = false;
  let polls = 0, inFlight = 0, aborts = 0, subscriptions = 0, gifts = 0, shields = 0, champions = 0;
  let previousOffline = false, previousBlocked = false, previousHidden = false, beforeFallback = 0;
  let fallbackRecoveries = 0, checkedSnapshots = 0, matchStart, giftIndex = 0;
  const states = new Set();
  f = environment(t, (_url, { signal }) => {
    if (!f) return Promise.resolve({ ok: false });
    polls++;
    assert.equal(++inFlight, 1, 'one GET may be in flight');
    const captured = structuredClone(latest);
    return new Promise((resolve, reject) => {
      const finish = () => { inFlight--; signal.removeEventListener('abort', abort); };
      const abort = () => {
        f.clock.clearTimeout(timer); finish(); aborts++; reject(new Error('aborted'));
      };
      const timer = f.clock.setTimeout(() => {
        finish(); resolve({ ok: true, json: async () => captured });
      }, fetchStalled ? 3000 : 30);
      signal.addEventListener('abort', abort, { once: true });
    });
  });
  function publish() {
    const source = f.streams.at(-1);
    if (source !== writerSource) {
      response?.emit('close');
      if (response) assert.equal(response.listenerCount('drain'), 0);
      writerSource = source;
      accepted = undefined;
      response = new EventEmitter();
      response.write = message => {
        if (message.startsWith(':')) return true;
        if (backpressure) { accepted = message; return false; }
        if (eventsOnline && !source.closed) source.onmessage({ data: message.slice(6).trim() });
        return true;
      };
      writer = latestStateWriter(response);
    }
    writer.send('data: ' + JSON.stringify(latest) + '\n\n');
    writer.heartbeat();
  }
  const game = createTournamentController({ channel: 'host', capacity: 4, autoStart: false, matchSeconds: 30,
    now: () => f.clock.now + 10_000,
    subscribe(fn) { subscriptions++; receive = fn; return () => { subscriptions--; }; },
    getGiftConfig: () => ({ roseGiftIds: ['5655', '9901'], tiktokGiftIds: ['5269', '9902'] }),
    getGiftCoins: id => ['9901', '9902'].includes(id) ? 99 : 1,
    // No portrait is ready. Match/gift rendering must continue independently.
    getProfile: () => null,
    onChange(snapshot) { latest = projectSnapshot({ tournament: snapshot }, 'tournament-gifts'); publish(); },
  });
  t.after(() => { response?.emit('close'); game.close(); });
  function start() {
    for (const username of ['player_a', 'player_b']) assert.equal(game.addManual({ username }).ok, true);
    assert.equal(game.start().ok, true);
  }
  start();
  for (let elapsed = 0; elapsed < 32 * 60_000; elapsed += 200) {
    const offset = elapsed % 300_000;
    eventsOnline = !(offset >= 60_000 && offset < 72_000);
    fetchStalled = offset >= 60_000 && offset < 64_000;
    backpressure = offset >= 180_000 && offset < 184_000;
    const hidden = offset >= 120_000 && offset < 150_000;
    if (!eventsOnline && !previousOffline) {
      beforeFallback = f.shown.length;
      f.streams.at(-1).onerror();
    }
    if (eventsOnline && previousOffline) {
      assert.ok(f.shown.length > beforeFallback, 'GET keeps rendering during the broken SSE connection');
      fallbackRecoveries++;
    }
    if (hidden !== previousHidden) {
      f.document.visibilityState = hidden ? 'hidden' : 'visible';
      f.document.emit('visibilitychange');
    }
    if (!backpressure && previousBlocked) {
      if (accepted && eventsOnline && !writerSource.closed) writerSource.onmessage({ data: accepted.slice(6).trim() });
      accepted = undefined;
      response.emit('drain');
    }
    game.tick();
    let snapshot = game.snapshot();
    states.add(snapshot.phase);
    if (snapshot.phase === 'champion') { champions++; game.reset(); start(); snapshot = game.snapshot(); }
    if (snapshot.currentMatch?.startsAt !== matchStart) {
      matchStart = snapshot.currentMatch?.startsAt;
      giftIndex = 0;
    }
    if (elapsed % 1000 === 0 && ['fighting', 'shield'].includes(snapshot.phase)) {
      const id = ++giftIndex === 5 ? '9901' : giftIndex === 6 ? '9902' : giftIndex % 2 ? '5655' : '5269';
      const event = { eventId: 'longrun-' + ++gifts, giftId: id, repeatCount: 1 };
      receive('gift', event);
      const after = game.snapshot();
      assert.equal(receive('gift', event).duplicate, true, 'same gift is applied exactly once');
      assert.deepEqual(game.snapshot().giftBar, after.giftBar);
      assert.deepEqual(after.currentMatch.hp, after.giftBar.hp, 'bar uses authoritative match HP');
      if (id === '9901') {
        assert.equal(after.giftBar.hp.right, 1);
        assert.equal(after.shield.remainingMs, 7000);
        shields++;
      }
    }
    publish();
    if (!hidden) f.clock.paint();
    await f.clock.advance(200);
    if (eventsOnline && !backpressure) {
      assert.deepEqual(f.shown.at(-1), latest, 'rendered HP, match, clock and gifts catch up without portraits');
      checkedSnapshots++;
    }
    assert.equal([...f.clock.timers.values()].filter(timer => timer.interval).length, 1, 'one watchdog interval');
    assert.ok(f.clock.timers.size <= 4, 'watchdog, request deadline, network response and render deadline stay bounded');
    previousOffline = !eventsOnline; previousBlocked = backpressure; previousHidden = hidden;
  }
  assert.equal(f.clock.now, 32 * 60_000);
  assert.ok(gifts > 1000 && shields > 30 && champions > 30);
  assert.ok(checkedSnapshots > 8000 && fallbackRecoveries >= 6 && polls > 100 && aborts > 5);
  for (const phase of ['countdown', 'fighting', 'shield', 'ko', 'champion']) assert.ok(states.has(phase), phase);
  assert.equal(subscriptions, 1, 'transport recovery never creates another LIVE owner');
  assert.ok(f.streams.length > 6, 'SSE is replaced and delivery resumes across outages');
  f.stop();
  response.emit('close'); game.close();
  await settle();
  assert.equal(subscriptions, 0);
  assert.equal(inFlight, 0);
  assert.equal(f.clock.timers.size, 0);
  assert.equal(f.clock.frames.size, 0);
  assert.equal(f.streams.filter(source => !source.closed).length, 0);
  assert.equal(f.window.count + f.document.count, 0);
});

test('repeated SSE backpressure retains only the newest snapshot and removes all listeners on close', () => {
  const response = new EventEmitter(), writes = [];
  let writable = false;
  response.write = message => { writes.push(message); return writable; };
  const writer = latestStateWriter(response);
  writer.send('first');
  for (let minute = 0; minute < 32; minute++) {
    const start = writes.length;
    for (let i = 0; i < 1000; i++) { writer.send(`${minute}:${i}`); writer.heartbeat(); }
    assert.equal(writes.length, start, 'no buffer growth or queued heartbeats while blocked');
    response.emit('drain');
    assert.equal(writes.at(-1), `${minute}:999`);
    assert.equal(writes.length, start + 1, 'exactly one latest state on drain');
    assert.equal(response.listenerCount('drain'), 1);
  }
  writable = true;
  response.emit('drain');
  writer.send('resumed');
  assert.equal(writes.at(-1), 'resumed');
  response.emit('close');
  writer.send('after close'); writer.heartbeat(); response.emit('drain');
  assert.equal(writes.at(-1), 'resumed');
  assert.equal(response.listenerCount('drain') + response.listenerCount('close'), 0);
});
