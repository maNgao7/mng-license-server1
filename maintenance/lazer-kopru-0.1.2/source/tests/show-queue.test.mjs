import test from 'node:test';
import assert from 'node:assert/strict';
import { ShowQueue } from '../src/show-queue.mjs';

const event = (id, overrides = {}) => ({ id, type: 'name', text: 'İstanbul', ...overrides });
const accepted = (queue, value, now = 0) => {
  assert.deepEqual(queue.enqueue(value, now), { ok: true, id: value.id });
};
const rejected = (queue, value, reason, now = 0) => {
  assert.deepEqual(queue.enqueue(value, now), { ok: false, reason });
};

test('normal entry: idle, host starts a show, renderer observes progress, finish stays empty', () => {
  const queue = new ShowQueue();
  assert.deepEqual(queue.update(100), { current: null, upcoming: [], length: 0 });
  assert.deepEqual(queue.update(1000), queue.snapshot(1000));
  accepted(queue, event('host-1'), 1200);
  assert.deepEqual(queue.snapshot(1200), {
    current: {
      id: 'host-1', type: 'name', text: 'İstanbul', source: 'manual',
      duration: 8, durationMs: 8000, startedAt: 1200, elapsedMs: 0, progress: 0,
    },
    upcoming: [], length: 1,
  });
  assert.equal(queue.update(5200).current.elapsedMs, 4000);
  assert.equal(queue.snapshot(5200).current.progress, 0.5);
  assert.equal(queue.update(9200).current, null);
  assert.deepEqual(queue.update(100_000), { current: null, upcoming: [], length: 0 });
});

test('name, heart, rabbit and optional gift sender use only the allowed show fields', () => {
  const queue = new ShowQueue();
  accepted(queue, event('name', { source: 'gift', sender: '  Çağrı\u0000  ', coins: 999, assetPath: '/secret' }));
  accepted(queue, { id: 'heart', type: 'heart' });
  accepted(queue, { id: 'rabbit', type: 'rabbit', text: '  Öykü  ', source: 'gift' });
  const state = queue.snapshot(0);
  assert.equal(state.current.source, 'gift');
  assert.equal(state.current.sender, 'Çağrı');
  assert.equal('coins' in state.current, false);
  assert.equal('assetPath' in state.current, false);
  assert.deepEqual(state.upcoming.map(show => [show.type, show.text]), [['heart', ''], ['rabbit', 'Öykü']]);
});

test('Turkish Unicode is normalized; controls removed; text and sender capped at 40 code points', () => {
  const queue = new ShowQueue();
  accepted(queue, event('tr', { text: ' \u0000İıŞşĞğÇçÖöÜü\r\n\t\u007f\u0085\u202e\u200b ', sender: 'o\u0308'.repeat(41) }));
  assert.equal(queue.snapshot(0).current.text, 'İıŞşĞğÇçÖöÜü');
  assert.equal(queue.snapshot(0).current.sender, 'ö'.repeat(40));
  accepted(queue, event('emoji', { text: '😀'.repeat(39) + 'Ş😀' }));
  accepted(queue, event('combined', { text: 'o\u0308ykü' }));
  const [emoji, combined] = queue.snapshot(0).upcoming;
  assert.equal(emoji.text, '😀'.repeat(39) + 'Ş');
  assert.equal(Array.from(emoji.text).length, 40);
  assert.equal(combined.text, 'öykü');
});

test('invalid payloads and IDs fail without reserving an event ID', () => {
  const queue = new ShowQueue();
  for (const value of [undefined, null, 'name', 4, []]) rejected(queue, value, 'invalid-event');
  for (const id of [undefined, null, '', ' \t\n', 0, {}, []]) rejected(queue, event(id), 'invalid-id');
  for (const type of [undefined, null, '', 'NAME', 'coin', '__proto__', {}]) {
    rejected(queue, event('retry', { type }), 'invalid-type');
  }
  for (const text of [null, 1, {}, []]) rejected(queue, event('retry', { text }), 'invalid-text');
  for (const text of ['', '  ', '\u0000\n\t\u202e']) rejected(queue, event('retry', { text }), 'empty-name');
  rejected(queue, { id: 'retry', type: 'name' }, 'empty-name');
  rejected(queue, event('retry', { source: '' }), 'invalid-source');
  rejected(queue, event('retry', { source: null }), 'invalid-source');
  rejected(queue, event('retry', { sender: {} }), 'invalid-sender');
  accepted(queue, event('retry'));
  assert.equal(queue.snapshot(0).length, 1);
});

test('durations default to 8 seconds, accept boundaries/fractions, reject nonfinite or out of range', () => {
  const queue = new ShowQueue();
  for (const duration of [null, '8', '', false, NaN, Infinity, -Infinity, -2, 0, 1.999, 30.001]) {
    rejected(queue, event('retry', { duration }), 'invalid-duration');
  }
  for (const [index, duration] of [2, 2.125, 30, undefined].entries()) {
    accepted(queue, event(`duration-${index}`, { duration }));
  }
  const state = queue.snapshot(0);
  assert.deepEqual([state.current, ...state.upcoming].map(show => show.durationMs), [2000, 2125, 30000, 8000]);
});

test('duplicate IDs stay rejected while active, waiting, completed and after simulated reconnect', () => {
  const queue = new ShowQueue();
  const gift = event('room-42:gift-7', { source: 'gift', duration: 2 });
  accepted(queue, gift);
  accepted(queue, event('manual-1', { duration: 2 }));
  rejected(queue, gift, 'duplicate-id');
  rejected(queue, event('manual-1'), 'duplicate-id');
  assert.equal(queue.update(2000).current.id, 'manual-1');
  rejected(queue, gift, 'duplicate-id', 2000);
  queue.update(4000);
  // Reconnect replays the normalized ID into the same engine instance.
  rejected(queue, { ...gift, text: 'changed payload', type: 'rabbit' }, 'duplicate-id', 5000);
  assert.equal(queue.snapshot(5000).length, 0);
  accepted(queue, { ...gift, id: 'room-43:gift-7' }, 5000);
});

test('FIFO catch-up preserves exact deadlines across delayed frames and fractional durations', () => {
  const queue = new ShowQueue();
  accepted(queue, event('a', { duration: 2.5 }), 100);
  accepted(queue, event('b', { duration: 3 }), 200);
  accepted(queue, event('c', { duration: 4 }), 300);
  assert.deepEqual(queue.snapshot(300).upcoming.map(show => show.id), ['b', 'c']);
  assert.equal(queue.update(2599).current.id, 'a');
  assert.equal(queue.update(2600).current.startedAt, 2600);
  const state = queue.update(7600);
  assert.equal(state.current.id, 'c');
  assert.equal(state.current.startedAt, 5600);
  assert.equal(state.current.elapsedMs, 2000);
  assert.equal(state.current.progress, 0.5);
  assert.equal(state.length, 1);
  assert.equal(queue.update(9600).current, null);
  accepted(queue, event('after-idle'), 20_000);
  assert.equal(queue.snapshot(20_000).current.startedAt, 20_000);
});

test('a late enqueue catches up before capacity/start decisions and cannot preempt FIFO', () => {
  const queue = new ShowQueue();
  accepted(queue, event('a', { duration: 2 }));
  accepted(queue, event('b', { duration: 2 }));
  accepted(queue, event('c'), 2500);
  assert.equal(queue.snapshot(2500).current.id, 'b');
  assert.equal(queue.snapshot(2500).current.startedAt, 2000);
  assert.deepEqual(queue.snapshot(2500).upcoming.map(show => show.id), ['c']);
  assert.equal(queue.update(4000).current.id, 'c');
});

test('skip starts the next show now and retains skipped IDs; late skip first catches up', () => {
  const queue = new ShowQueue();
  assert.equal(queue.skip(0).current, null);
  accepted(queue, event('a', { duration: 2 }));
  accepted(queue, event('b', { duration: 2 }));
  accepted(queue, event('c', { duration: 2 }));
  const state = queue.skip(500);
  assert.equal(state.current.id, 'b');
  assert.equal(state.current.startedAt, 500);
  assert.equal(state.current.progress, 0);
  rejected(queue, event('a'), 'duplicate-id', 500);
  // b finishes at 2500; c is active and is the show skipped at 3000.
  assert.deepEqual(queue.skip(3000), { current: null, upcoming: [], length: 0 });
  rejected(queue, event('c'), 'duplicate-id', 3000);
  assert.equal(queue.skip(4000).length, 0);
});

test('clear cancels active and waiting shows but never resets replay protection', () => {
  const queue = new ShowQueue();
  assert.deepEqual(queue.clear(), { current: null, upcoming: [], length: 0 });
  accepted(queue, event('a'));
  accepted(queue, event('b'));
  assert.deepEqual(queue.clear(), { current: null, upcoming: [], length: 0 });
  queue.clear();
  rejected(queue, event('a'), 'duplicate-id');
  rejected(queue, event('b'), 'duplicate-id');
  assert.equal(queue.update(100_000).length, 0);
  accepted(queue, event('fresh'), 100_000);
  assert.equal(queue.snapshot(100_000).current.startedAt, 100_000);
});

test('100-show bound includes current; full rejection is retryable after capacity frees', () => {
  const queue = new ShowQueue();
  for (let i = 0; i < 100; i += 1) accepted(queue, event(`full-${i}`, { duration: 2 }));
  assert.equal(queue.snapshot(0).length, 100);
  assert.equal(queue.snapshot(0).upcoming.length, 99);
  rejected(queue, event('overflow'), 'queue-full');
  rejected(queue, event('full-50'), 'duplicate-id');
  accepted(queue, event('overflow', { duration: 2 }), 2000);
  const state = queue.snapshot(2000);
  assert.equal(state.current.id, 'full-1');
  assert.equal(state.current.startedAt, 2000);
  assert.equal(state.length, 100);
  assert.equal(state.upcoming.at(-1).id, 'overflow');
  assert.equal(queue.update(200_000).current.id, 'overflow');
  assert.equal(queue.update(202_000).length, 0);
});

test('bounded catch-up consumes a full queue on one late update', () => {
  const queue = new ShowQueue();
  for (let i = 0; i < 100; i += 1) accepted(queue, event(`late-${i}`, { duration: 30 }));
  assert.deepEqual(queue.update(3_000_000), { current: null, upcoming: [], length: 0 });
  rejected(queue, event('late-99'), 'duplicate-id', 3_000_000);
});

test('event memory retains the latest 4096 accepted IDs, duplicates do not evict or refresh', () => {
  const queue = new ShowQueue();
  for (let i = 0; i < 4096; i += 1) {
    accepted(queue, event(`id-${i}`, { duration: 2 }), i * 2000);
  }
  queue.update(4096 * 2000);
  rejected(queue, event('id-0'), 'duplicate-id', 4096 * 2000);
  rejected(queue, event('id-4095'), 'duplicate-id', 4096 * 2000);
  accepted(queue, event('id-4096', { duration: 2 }), 4096 * 2000);
  queue.clear();
  rejected(queue, event('id-1'), 'duplicate-id', 4096 * 2000);
  rejected(queue, event('id-4096'), 'duplicate-id', 4096 * 2000);
  accepted(queue, event('id-0'), 4096 * 2000);
});

test('snapshots are detached/read-only observations with progress clamped to 0..1', () => {
  const queue = new ShowQueue();
  const original = event('a', { duration: 2 });
  accepted(queue, original, 100);
  accepted(queue, event('b', { duration: 2 }), 100);
  original.text = 'mutated input';
  const state = queue.snapshot(1100);
  state.current.id = 'mutation';
  state.current.durationMs = 0;
  state.upcoming[0].text = 'mutation';
  state.upcoming.push(event('injected'));
  const untouched = queue.snapshot(1100);
  assert.equal(untouched.current.id, 'a');
  assert.equal(untouched.current.text, 'İstanbul');
  assert.equal(untouched.current.progress, 0.5);
  assert.equal(untouched.upcoming[0].text, 'İstanbul');
  assert.equal(untouched.length, 2);
  assert.equal(queue.snapshot(-1000).current.progress, 0);
  assert.equal(queue.snapshot(100_000).current.progress, 1);
  assert.equal(queue.snapshot(100).current.id, 'a');
  assert.equal(queue.update(2100).current.id, 'b');
});

test('invalid clocks throw before mutations and backward mutation times cannot rewind shows', () => {
  const queue = new ShowQueue();
  accepted(queue, event('a', { duration: 2 }), 1000);
  accepted(queue, event('b', { duration: 2 }), 1000);
  for (const now of [undefined, null, '1000', NaN, Infinity, -Infinity]) {
    const before = queue.snapshot(1000);
    for (const method of [() => queue.enqueue(event('retry'), now), () => queue.update(now), () => queue.skip(now), () => queue.snapshot(now)]) {
      assert.throws(method, /now must be finite milliseconds/);
      assert.deepEqual(queue.snapshot(1000), before);
    }
  }
  assert.equal(queue.update(2000).current.progress, 0.5);
  assert.equal(queue.update(1500).current.progress, 0.5);
  assert.equal(queue.skip(1200).current.startedAt, 2000);
  accepted(queue, event('retry'), 1200);
  assert.equal(queue.snapshot(2000).length, 2);
});

test('identical explicit command streams produce identical snapshots', () => {
  const run = () => {
    const queue = new ShowQueue();
    const states = [queue.snapshot(0)];
    for (let i = 0; i < 50; i += 1) {
      accepted(queue, event(`deterministic-${i}`, { duration: 2 + (i % 5), type: ['name', 'heart', 'rabbit'][i % 3] }), i * 137);
      states.push(queue.update(i * 137 + 30));
      if (i % 7 === 0) states.push(queue.skip(i * 137 + 50));
    }
    states.push(queue.update(1_000_000), queue.clear());
    return states;
  };
  assert.deepEqual(run(), run());
});
