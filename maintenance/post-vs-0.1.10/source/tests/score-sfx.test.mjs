import test from 'node:test';
import assert from 'node:assert/strict';
import { createScoreSounds } from '../web/score-sfx.mjs';

class FakeParam {
  events = [];
  record(method, value, time) {
    assert.ok(Number.isFinite(value));
    assert.ok(Number.isFinite(time) && time >= 0);
    this.events.push({ method, value, time });
  }
  setValueAtTime(value, time) { this.record('set', value, time); }
  linearRampToValueAtTime(value, time) { this.record('linear', value, time); }
  exponentialRampToValueAtTime(value, time) {
    assert.ok(value > 0);
    this.record('exponential', value, time);
  }
}

class FakeNode {
  connections = [];
  disconnects = 0;
  connect(target) { assert.ok(target); this.connections.push(target); }
  disconnect() { this.disconnects++; this.connections = []; }
}

function harness(options = {}) {
  let milliseconds = 0;
  const contexts = [];
  const settings = { state: 'suspended', rejectResume: false, rejectClose: false };
  class FakeAudioContext {
    state = settings.state;
    currentTime = 0;
    destination = {};
    gains = [];
    oscillators = [];
    resumeCalls = 0;
    closeCalls = 0;
    maxLive = 0;
    constructor() { contexts.push(this); }
    createGain() {
      const node = new FakeNode();
      node.gain = new FakeParam();
      this.gains.push(node);
      return node;
    }
    createOscillator() {
      if (this.failOscillator) throw new Error('Audio device unavailable');
      const node = new FakeNode();
      node.frequency = new FakeParam();
      node.starts = [];
      node.stops = [];
      node.ended = false;
      node.start = time => {
        assert.equal(this.state, 'running');
        assert.ok(Number.isFinite(time) && time >= this.currentTime);
        node.starts.push(time);
        this.maxLive = Math.max(this.maxLive, this.oscillators.filter(n => n.starts.length && !n.ended).length);
      };
      node.stop = time => {
        node.stops.push(time ?? this.currentTime);
        if (time === undefined || time <= this.currentTime) {
          node.ended = true;
          node.onended?.();
        }
      };
      this.oscillators.push(node);
      return node;
    }
    resume() {
      this.resumeCalls++;
      if (settings.rejectResume) return Promise.reject(new Error('NotAllowedError'));
      if (this.deferResume) return this.deferResume;
      this.state = 'running';
      return Promise.resolve();
    }
    close() {
      this.closeCalls++;
      this.state = 'closed';
      return settings.rejectClose ? Promise.reject(new Error('Already closed')) : Promise.resolve();
    }
    advance(time, notify = true) {
      this.currentTime = time;
      for (const node of this.oscillators) {
        if (!node.ended && node.stops.at(-1) <= time) {
          node.ended = true;
          if (notify) node.onended?.();
        }
      }
    }
  }
  const sounds = createScoreSounds({ AudioContextClass: FakeAudioContext, now: () => milliseconds, ...options });
  return {
    sounds, settings, contexts,
    get context() { return contexts[0]; },
    advance(ms, { audio = true, notify = true } = {}) {
      milliseconds = ms;
      if (audio) for (const context of contexts) context.advance(ms / 1000, notify);
    },
  };
}

const snapshot = ({ gifts = [0, 0], votes = [0, 0], phase = 'running', roundId = 1, revision } = {}) => ({
  phase, scores: { left: gifts[0], right: gifts[1] },
  voting: { roundId, points: { left: votes[0], right: votes[1] } },
  ...(revision === undefined ? {} : { revision }),
});
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

test('initial snapshots, pre-gesture gains and unlocking never emit or queue sound', async t => {
  const h = harness(); t.after(() => h.sounds.destroy());
  assert.equal(h.contexts.length, 0);
  assert.equal(h.sounds.update(snapshot({ gifts: [40, 7], votes: [12, 3] })), false);
  assert.equal(h.sounds.update(snapshot({ gifts: [41, 7], votes: [13, 3] })), false);
  assert.equal(h.contexts.length, 0);
  assert.equal(await h.sounds.unlock(), true);
  assert.equal(h.context.resumeCalls, 1);
  assert.equal(h.context.oscillators.length, 0);
  assert.equal(h.sounds.update(snapshot({ gifts: [41, 7], votes: [13, 3] })), false);
  h.advance(500);
  assert.equal(h.sounds.update(snapshot({ gifts: [42, 7], votes: [13, 3] })), true);
  assert.equal(h.context.oscillators.length, 2);
});

test('gifts use quiet plucks and vote hearts use two staggered taps', async t => {
  const h = harness(); t.after(() => h.sounds.destroy());
  await h.sounds.unlock();
  h.sounds.update(snapshot());
  const states = [
    snapshot({ gifts: [1, 0] }), snapshot({ gifts: [1, 1] }),
    snapshot({ gifts: [1, 1], votes: [1, 0] }), snapshot({ gifts: [1, 1], votes: [1, 1] }),
  ];
  for (const [index, state] of states.entries()) {
    h.advance(1000 + index * 250);
    assert.equal(h.sounds.update(state), true);
    const notes = h.context.oscillators.slice(index * 2, index * 2 + 2);
    assert.equal(notes.length, 2);
    for (const [noteIndex, note] of notes.entries()) {
      const start = 1 + index * 0.25 + (index < 2 ? 0 : noteIndex * .036);
      const end = start + (index < 2 ? .075 : .042);
      assert.deepEqual(note.starts, [start]);
      near(note.stops[0], end);
      assert.equal(note.type, index < 2 ? 'sine' : 'triangle');
      const gain = note.connections[0];
      assert.equal(gain.connections[0], h.context.gains[0]);
      const events = gain.gain.events;
      assert.equal(events.length, 4);
      assert.deepEqual(events[0], { method: 'set', value: 0, time: start });
      assert.equal(events[1].method, 'linear');
      near(events[1].value, (noteIndex === 0 ? 0.14 : 0.10) * (index < 2 ? 1 : 0.85));
      near(events[1].time, start + 0.004);
      assert.equal(events[2].method, 'exponential');
      assert.equal(events[2].value, 0.0001);
      near(events[2].time, end);
      assert.equal(events[3].value, 0);
      near(events[3].time, end);
      assert.equal(note.frequency.events[0].time, start);
    }
  }
  assert.deepEqual(h.context.gains[0].gain.events, [{ method: 'set', value: 0.25, time: 0 }]);
  assert.equal(h.context.gains[0].connections[0], h.context.destination);
  const roots = [0, 2, 4, 6].map(index => h.context.oscillators[index].frequency.events[0].value);
  assert.equal(new Set(roots).size, 4);
  assert.ok(roots.slice(0,2).every(root => root >= 490 && root < 800));
  assert.ok(roots.slice(2).every(root => root >= 250 && root < 400));
});

test('gift scores and vote points are independent of postScores and vote counts', async t => {
  const h = harness(); t.after(() => h.sounds.destroy());
  await h.sounds.unlock();
  // Irrelevant totals/counts must never manufacture a point sound.
  const base = snapshot(); base.postScores = { left: 900, right: 900 };
  base.voting.counts = { left: 50, right: 50 };
  h.sounds.update(base);
  assert.equal(h.sounds.update({ ...base, postScores: { left: 901, right: 901 } }), false);
  assert.equal(h.sounds.update(snapshot({ votes: [1, 0] })), true);
  assert.equal(h.context.oscillators[0].type, 'triangle');
  h.advance(200);
  assert.equal(h.sounds.update(snapshot({ gifts: [1, 0], votes: [1, 0] })), true);
  assert.equal(h.context.oscillators[2].type, 'sine');
});

test('resets, decreases, phase boundaries, new rounds and stale responses remain silent', async t => {
  const h = harness(); t.after(() => h.sounds.destroy());
  await h.sounds.unlock();
  h.sounds.update(snapshot({ gifts: [10, 2], votes: [3, 5], revision: 10 }));
  const silent = [
    snapshot({ gifts: [1, 20], votes: [3, 5], revision: 11 }), // Mixed decrease/increase is a reset.
    snapshot({ gifts: [0, 0], votes: [0, 0], phase: 'idle', revision: 12 }),
    snapshot({ gifts: [30, 30], votes: [30, 30], roundId: 2, revision: 13 }),
    snapshot({ gifts: [40, 40], votes: [40, 40], phase: 'finished', roundId: 2, revision: 14 }),
    snapshot({ gifts: [50, 50], votes: [50, 50], roundId: 3, revision: 15 }),
    snapshot({ gifts: [0, 0], votes: [0, 0], roundId: 2, revision: 16 }), // Old round.
    snapshot({ gifts: [1, 1], votes: [1, 1], roundId: 3, revision: 14 }), // Old response.
    snapshot({ gifts: [50, 50], votes: [50, 50], roundId: 3, revision: 15 }),
  ];
  for (const state of silent) {
    h.advance(300 + h.context.currentTime * 1000);
    assert.equal(h.sounds.update(state), false);
  }
  assert.equal(h.context.oscillators.length, 0);
  assert.equal(h.sounds.update(snapshot({ gifts: [51, 50], votes: [50, 50], roundId: 3, revision: 16 })), true);
});

test('legacy gift-only snapshots use phase/reset baselines and do not require voting', async t => {
  const h = harness(); t.after(() => h.sounds.destroy());
  await h.sounds.unlock();
  const legacy = (phase, left) => ({ phase, scores: { left, right: 0 } });
  assert.equal(h.sounds.update(legacy('idle', 0)), false);
  assert.equal(h.sounds.update(legacy('running', 5)), false);
  assert.equal(h.sounds.update(legacy('running', 6)), true);
  h.advance(200);
  assert.equal(h.sounds.update(legacy('running', 0)), false);
  assert.equal(h.sounds.update(legacy('running', 1)), true);
});

test('paused gifts sound on a real delta; paused votes are consumed without replay on resume', async t => {
  const h = harness(); t.after(() => h.sounds.destroy());
  await h.sounds.unlock(); h.sounds.update(snapshot());
  assert.equal(h.sounds.update(snapshot({ phase: 'paused', gifts: [1, 0] })), true);
  h.advance(200);
  assert.equal(h.sounds.update(snapshot({ phase: 'paused', gifts: [1, 0], votes: [1, 0] })), false);
  assert.equal(h.sounds.update(snapshot({ gifts: [1, 0], votes: [1, 0] })), false);
  assert.equal(h.sounds.update(snapshot({ gifts: [1, 0], votes: [2, 0] })), true);
  assert.equal(h.context.oscillators[2].type, 'triangle');
});

test('disable and zero volume stop voices and re-enable with a fresh silent baseline', async t => {
  for (const mute of [{ enabled: false }, { volume: 0 }]) {
    const h = harness(); t.after(() => h.sounds.destroy());
    await h.sounds.unlock(); h.sounds.update(snapshot());
    assert.equal(h.sounds.update(snapshot({ gifts: [1, 0] })), true);
    h.sounds.configure(mute);
    for (const node of h.context.oscillators) {
      assert.equal(node.ended, true); assert.equal(node.disconnects, 1);
    }
    assert.equal(h.sounds.update(snapshot({ gifts: [100, 0] })), false);
    h.sounds.configure({ enabled: true, volume: 0.25 });
    h.advance(200);
    assert.equal(h.sounds.update(snapshot({ gifts: [200, 0] })), false);
    assert.equal(h.sounds.update(snapshot({ gifts: [200, 0] })), false);
    assert.equal(h.sounds.update(snapshot({ gifts: [201, 0] })), true);
    assert.equal(h.context.oscillators.length, 4);
  }
  const h = harness({ enabled: false }); t.after(() => h.sounds.destroy());
  await h.sounds.unlock(); h.sounds.update(snapshot());
  assert.equal(h.sounds.update(snapshot({ gifts: [100, 100] })), false);
  h.sounds.configure({ enabled: true });
  assert.equal(h.sounds.update(snapshot({ gifts: [200, 200] })), false);
  assert.equal(h.context.oscillators.length, 0);
});

test('volume clamps safely; audible volume changes retain the baseline', async t => {
  const h = harness(); t.after(() => h.sounds.destroy());
  await h.sounds.unlock(); h.sounds.update(snapshot());
  assert.deepEqual(h.sounds.configure({ volume: 0.5 }), { enabled: true, volume: 0.5 });
  assert.equal(h.context.gains[0].gain.events.at(-1).value, 0.5);
  assert.equal(h.sounds.update(snapshot({ gifts: [1, 0] })), true);
  assert.deepEqual(h.sounds.configure({ volume: 99 }), { enabled: true, volume: 1 });
  for (const options of [null, [], false, { enabled: 'false', volume: NaN }, { volume: Infinity }]) {
    assert.deepEqual(h.sounds.configure(options), { enabled: true, volume: 1 });
  }
  assert.deepEqual(h.sounds.configure({ volume: -1 }), { enabled: true, volume: 0 });
});

test('re-enabling rejects old snapshots before establishing the fresh baseline', async t => {
  const h = harness(); t.after(() => h.sounds.destroy());
  await h.sounds.unlock(); h.sounds.update(snapshot({ revision: 1 }));
  assert.equal(h.sounds.update(snapshot({ gifts: [10, 0], revision: 10 })), true);
  h.sounds.configure({ enabled: false });
  h.sounds.configure({ enabled: true }); // No snapshots arrived during mute.
  h.advance(200);
  assert.equal(h.sounds.update(snapshot({ gifts: [1, 0], revision: 2 })), false);
  assert.equal(h.sounds.update(snapshot({ gifts: [20, 0], revision: 20 })), false);
  assert.equal(h.sounds.update(snapshot({ gifts: [20, 0], revision: 20 })), false);
  assert.equal(h.sounds.update(snapshot({ gifts: [21, 0], revision: 21 })), true);
  assert.equal(h.context.oscillators.length, 4);
});

test('baselines copy points even if the caller mutates and reuses a snapshot', async t => {
  const h = harness(); t.after(() => h.sounds.destroy());
  await h.sounds.unlock();
  const state = snapshot();
  h.sounds.update(state);
  state.scores.left++;
  assert.equal(h.sounds.update(state), true);
  assert.equal(h.sounds.update(state), false);
  h.advance(200);
  state.voting.points.right++;
  assert.equal(h.sounds.update(state), true);
  assert.equal(h.context.oscillators[2].type, 'triangle');
});

test('malformed/partial early state is safe and each recovered bar starts silently', async t => {
  const h = harness(); t.after(() => h.sounds.destroy());
  await h.sounds.unlock();
  for (const state of [undefined, null, false, 1, 'state', [], {}, { phase: 'running' },
    { phase: 'running', scores: {} }, snapshot({ gifts: [NaN, 0], votes: [Infinity, -1] }),
    snapshot({ gifts: ['2', 0], votes: [null, 0] })]) {
    assert.equal(h.sounds.update(state), false);
  }
  assert.equal(h.sounds.update(snapshot({ gifts: [50, 50], votes: [50, 50] })), false);
  assert.equal(h.sounds.update(snapshot({ gifts: [51, 50], votes: [50, 50] })), true);
  h.advance(200);
  assert.equal(h.sounds.update({ phase: 'running', voting: { roundId: 1, points: { left: 51, right: 50 } } }), true);
  h.advance(400);
  assert.equal(h.sounds.update(snapshot({ gifts: [999, 50], votes: [51, 50] })), false);
  assert.equal(h.sounds.update(snapshot({ gifts: [1000, 50], votes: [51, 50] })), true);
});

test('rapid simultaneous gains coalesce to one cue per 100 ms, at most two live voices and no tail queue', async t => {
  const h = harness(); t.after(() => h.sounds.destroy());
  await h.sounds.unlock(); h.sounds.update(snapshot());
  let played = 0;
  for (let ms = 0; ms < 1000; ms++) {
    h.advance(ms);
    const state = snapshot({ gifts: [ms + 1, ms + 1], votes: [ms + 1, ms + 1] });
    if (h.sounds.update(state)) played++;
  }
  assert.equal(played, 10);
  assert.equal(h.context.oscillators.length, 20);
  assert.equal(h.context.maxLive, 2);
  const chords = h.context.oscillators.filter((_, index) => index % 2 === 0);
  for (let i = 1; i < chords.length; i++) assert.ok(chords[i].starts[0] - chords[i - 1].starts[0] >= 0.10 - 1e-9);
  assert.deepEqual(chords.slice(0, 4).map(n => n.type), ['sine', 'sine', 'triangle', 'triangle']);
  h.advance(10000);
  assert.equal(h.sounds.update(snapshot({ gifts: [1000, 1000], votes: [1000, 1000] })), false);
  assert.equal(h.context.oscillators.length, 20);
  for (const node of h.context.oscillators) assert.equal(node.disconnects, 1);
});

test('voice budget stays bounded when audio time stalls and ended callbacks arrive late', async t => {
  const h = harness(); t.after(() => h.sounds.destroy());
  await h.sounds.unlock(); h.sounds.update(snapshot());
  assert.equal(h.sounds.update(snapshot({ gifts: [1, 0] })), true);
  h.advance(140, { audio: false });
  assert.equal(h.sounds.update(snapshot({ gifts: [2, 0] })), false);
  h.advance(280, { audio: false });
  assert.equal(h.sounds.update(snapshot({ gifts: [3, 0] })), false);
  assert.equal(h.context.oscillators.length, 2);
  h.advance(500, { notify: false });
  assert.equal(h.sounds.update(snapshot({ gifts: [4, 0] })), true);
  for (const node of h.context.oscillators.slice(0, 2)) assert.equal(node.disconnects, 1);
  assert.equal(h.context.maxLive, 2);
});

test('missing WebAudio, autoplay rejection and audio device failure remain silent without errors', async t => {
  const absent = createScoreSounds({ AudioContextClass: null }); t.after(() => absent.destroy());
  assert.equal(await absent.unlock(), false);
  absent.update(snapshot()); assert.equal(absent.update(snapshot({ gifts: [1, 0] })), false);
  const broken = createScoreSounds({ AudioContextClass: class { constructor() { throw new Error('No audio'); } } });
  t.after(() => broken.destroy()); assert.equal(await broken.unlock(), false);
  const h = harness(); t.after(() => h.sounds.destroy());
  h.settings.rejectResume = true;
  h.sounds.update(snapshot()); assert.equal(await h.sounds.unlock(), false);
  assert.equal(h.sounds.update(snapshot({ gifts: [5, 0] })), false);
  h.settings.rejectResume = false;
  assert.equal(await h.sounds.unlock(), true);
  assert.equal(h.sounds.update(snapshot({ gifts: [5, 0] })), false);
  h.context.failOscillator = true;
  assert.equal(h.sounds.update(snapshot({ gifts: [6, 0] })), false);
  h.context.failOscillator = false;
  assert.equal(h.sounds.update(snapshot({ gifts: [6, 0] })), false);
  assert.equal(h.sounds.update(snapshot({ gifts: [7, 0] })), true);
  h.context.state = 'suspended'; h.advance(200);
  assert.equal(h.sounds.update(snapshot({ gifts: [8, 0] })), false);
  assert.equal(h.context.resumeCalls, 2); // update() must never attempt autoplay.
});

test('destroy stops/disconnects all nodes, closes once and makes every method inert', async () => {
  const h = harness(); await h.sounds.unlock(); h.sounds.update(snapshot());
  h.sounds.update(snapshot({ gifts: [1, 0] }));
  const gains = h.context.gains.slice();
  h.settings.rejectClose = true;
  h.sounds.destroy(); h.sounds.destroy();
  assert.equal(h.context.closeCalls, 1);
  for (const node of [...h.context.oscillators, ...gains]) assert.equal(node.disconnects, 1);
  for (const node of h.context.oscillators) {
    assert.equal(node.ended, true); assert.equal(node.onended, null);
  }
  assert.equal(await h.sounds.unlock(), false);
  h.sounds.configure({ enabled: true, volume: 1 }); h.advance(500);
  assert.equal(h.sounds.update(snapshot({ gifts: [100, 0] })), false);
  assert.equal(h.context.oscillators.length, 2);
});

test('pending unlocks share a resume, discard intervening gains and cannot resurrect after destroy', async () => {
  const h = harness(); h.settings.rejectResume = true;
  await h.sounds.unlock();
  h.settings.rejectResume = false;
  let finish;
  h.context.deferResume = new Promise(resolve => { finish = resolve; });
  const first = h.sounds.unlock(), second = h.sounds.unlock();
  assert.equal(first, second);
  h.sounds.update(snapshot()); h.sounds.update(snapshot({ gifts: [10, 0] }));
  assert.equal(h.context.oscillators.length, 0);
  h.sounds.destroy();
  finish();
  assert.equal(await first, false);
  assert.equal(await second, false);
  assert.equal(h.context.closeCalls, 1);
});

test('queue arrivals make one soft cue, but initial lists, photo refreshes, removals and muted arrivals do not replay', async t => {
 const h=harness();t.after(()=>h.sounds.destroy());
 const row=(name,at=1)=>({profile:{username:name,avatarUrl:'/small'},joinedAt:at});
 const q=entries=>({enabled:true,entries});
 assert.equal(h.sounds.updateQueue(q([row('old')])),false);
 await h.sounds.unlock();
 assert.equal(h.sounds.updateQueue(q([row('old'),row('new')])),true);
 h.advance(300);
 assert.equal(h.sounds.updateQueue(q([row('old'),{...row('new'),profile:{username:'new',avatarUrl:'/hd'}}])),false);
 assert.equal(h.sounds.updateQueue(q([row('new')])),false);
 h.sounds.configure({enabled:false});
 assert.equal(h.sounds.updateQueue(q([row('new'),row('muted')])),false);
 h.sounds.configure({enabled:true});h.advance(600);
 assert.equal(h.sounds.updateQueue(q([row('new'),row('muted')])),false);
 assert.equal(h.sounds.updateQueue(q([row('new'),row('muted'),row('next')])),true);
});

test('join cue rises, ends within 85 ms and shares the score overlap limit', async t => {
  const h = harness(); t.after(() => h.sounds.destroy());
  await h.sounds.unlock();
  h.sounds.update(snapshot());
  const row = { profile: { username: 'joined' }, joinedAt: 1000 };
  h.sounds.updateQueue({ enabled: true, entries: [] });
  assert.equal(h.sounds.updateQueue({ enabled: true, entries: [row] }), true);
  const [first, second] = h.context.oscillators;
  assert.equal(first.starts[0], 0);
  assert.ok(second.frequency.events[0].value > first.frequency.events[0].value);
  assert.ok(second.stops[0] <= .085);
  h.advance(99);
  assert.equal(h.sounds.update(snapshot({ gifts: [1, 0] })), false);
  h.advance(100);
  assert.equal(h.sounds.update(snapshot({ gifts: [1, 0] })), false);
  assert.equal(h.sounds.update(snapshot({ gifts: [2, 0] })), true);
  assert.equal(h.context.maxLive, 2);
});
