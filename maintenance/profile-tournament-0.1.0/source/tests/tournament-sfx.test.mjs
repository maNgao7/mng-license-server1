import assert from 'node:assert/strict';
import test from 'node:test';
import { mountTournamentSound, createTournamentSoundPlayer } from '../web/tournament-sfx.mjs';

let context;
const started = [];
const active = new Set();
globalThis.AudioContext = class {
  state = 'suspended';
  currentTime = 0;
  destination = {};
  constructor() { context = this; }
  async resume() { this.state = 'running'; }
  createBuffer(channels, length, sampleRate) {
    const samples = new Float32Array(length);
    return { sampleRate, getChannelData: () => samples };
  }
  createGain() {
    return {
      gain: { value: 1 }, connections: [],
      connect(target) { this.connections.push(target); },
      disconnect() { this.connections.length = 0; },
    };
  }
  createBufferSource() {
    return {
      connect(output) { this.output = output; }, disconnect() { this.output = undefined; }, stop() { active.delete(this); },
      start() { active.add(this); started.push(this.buffer); },
    };
  }
};

class Button extends EventTarget {
  setAttribute(name, value) {
    this[name] = value;
    if (name === 'aria-pressed' && value === 'true') this.onEnabled?.();
  }
  click() { this.dispatchEvent(new Event('click')); }
}

async function enable(button) {
  const enabled = new Promise(resolve => { button.onEnabled = resolve; });
  button.click();
  await enabled;
  button.onEnabled = undefined;
  assert.equal(button.textContent, 'Ses açık');
}

function createHarness(t, options) {
  const settings = new Map();
  globalThis.sessionStorage = { getItem: key => settings.get(key), setItem: (key, value) => settings.set(key, value) };
  const button = new Button();
  const sound = mountTournamentSound(options ?? { button });
  const demo = createTournamentSoundPlayer();
  t.after(() => { sound.destroy(); demo.destroy(); });
  const buffers = new Map();
  let revision = 0;
  let time = 1000;

  function render(phase, extra = {}, fields = {}) {
    const matchIndex = extra.matchIndex ?? 0;
    sound.render({ phase, owner: 'owner', revision: ++revision, time, roundIndex: 0, matchIndex, ...extra,
      currentMatch: ['lobby', 'champion'].includes(phase) ? null : {
        id: `match-${matchIndex}`, startsAt: 3000 + matchIndex * 60_000, ...fields,
      } });
  }

  function expectCues(cues, action) {
    const before = started.length;
    action();
    assert.deepEqual(started.slice(before), cues.map(cue => buffers.get(cue)));
  }

  async function captureCues(cues) {
    assert.equal(await demo.unlock(), true);
    for (const cue of cues) {
      assert.equal(demo.play(cue), true, cue);
      buffers.set(cue, started.pop());
      demo.stop();
    }
  }

  function advance(ms, tournamentMs = ms) {
    time += tournamentMs;
    context.currentTime += ms / 1000;
    t.mock.timers.tick(ms);
  }

  return { button, sound, demo, buffers, render, expectCues, captureCues, advance };
}

const KO_STYLES = ['eggs', 'shatter', 'claw', 'mouth'];
const KO_CUES = KO_STYLES.map(style => `ko-${style}`);
test('Santa finale has a bounded bell, voice and victory cue', async t => {
  const player = createTournamentSoundPlayer();
  t.after(()=>player.destroy());
  assert.equal(await player.unlock(),true);
  assert.equal(player.play('ko-santa'),true);
  const buffer=started.at(-1);
  const samples=buffer.getChannelData(0);
  assert.ok(samples.length>buffer.sampleRate*2 && samples.length<buffer.sampleRate*2.85);
  assert.ok(samples.slice(Math.floor(buffer.sampleRate*.91),Math.floor(buffer.sampleRate*1.12)).some(s=>Math.abs(s)>.025));
  assert.ok(samples.slice(Math.floor(buffer.sampleRate*1.4),Math.floor(buffer.sampleRate*1.55)).some(s=>Math.abs(s)>.025));
  assert.ok(samples.every(s=>Number.isFinite(s)&&Math.abs(s)<=.231));
  player.stop();
});
function knockout(matchIndex, style, reason = 'knockout') {
  return { matchIndex, lastKO: { style, reason } };
}

test('low health pulses once on crossing 25 HP and never repeats on portrait refresh', async t => {
  const { button, render, expectCues, captureCues } = createHarness(t);
  render('fighting', {}, {hp:{left:26,right:100}});
  await enable(button);
  await captureCues(['low-health']);
  expectCues(['low-health'], () => render('fighting', {}, {hp:{left:25,right:100}}));
  expectCues([], () => render('fighting', {}, {hp:{left:25,right:100}}));
});

test('the crowned finalist triggers one cowboy shot cue and a delayed crown', async t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const {button, render, expectCues, captureCues, advance} = createHarness(t);
  const winner = {username:'left'};
  const loser = {username:'right'};
  render('fighting');
  await enable(button);
  await captureCues(['ko-duel','crown']);
  const result = {lastKO:{final:true, champion:winner, reason:'knockout'}};
  expectCues(['ko-duel'],()=>render('ko',result,{winner,loser}));
  expectCues([],()=>render('ko',result,{winner,loser}));
  expectCues([],()=>advance(1439));
  expectCues(['crown'],()=>advance(1));
});

test('lobby seats announce each new username at short intervals and discard queued sounds on start', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { button, render, expectCues, captureCues, advance } = createHarness(t);
  const roster = (...names) => ({ entrants: names.map(username => ({ profile: { username } })) });
  render('lobby', roster('existing'));
  await enable(button);
  await captureCues(['lobby-join', 'entry', 'countdown-3']);
  expectCues([], () => render('lobby', roster('existing')));
  expectCues(['lobby-join'], () => render('lobby', roster('existing', 'new1', 'new2', 'new3')));
  expectCues([], () => render('lobby', roster('existing', 'new1', 'new2', 'new3', 'new3')));
  expectCues([], () => advance(63));
  expectCues(['lobby-join'], () => advance(1));
  expectCues(['lobby-join'], () => advance(64));
  expectCues([], () => render('lobby', roster('existing', 'new2', 'new3')));
  expectCues([], () => render('lobby', roster('existing', 'new2', 'new3', 'new4', 'new5')));
  expectCues(['entry', 'countdown-3'], () => render('countdown', {}, { countdownRemainingMs: 3000 }));
  expectCues([], () => advance(512));
  expectCues([], () => render('lobby', roster('nextRoundPlayer')));
});

test('turnuva sesleri tıklamayla açılır ve yalnızca yeni, sınırlandırılmış efektleri çalar', async t => {
  const startsBeforeMount = started.length;
  const { button, sound, demo, buffers, render, expectCues, captureCues } = createHarness(t);
  render('lobby');
  assert.equal(sound.ready, false);
  assert.equal(started.length, startsBeforeMount);
  assert.equal(button.textContent, 'Ses kapalı');
  assert.equal(demo.play('fight'), false);
  await enable(button);

  const cues = ['entry', 'countdown-3', 'countdown-2', 'countdown-1', 'fight', 'strike', 'vote-hit', 'vote-combo', 'sword', 'bomb', 'combo',
    'shield', 'heal', 'gift-heal', 'blocked', ...KO_CUES, 'crown', 'champion'];
  await captureCues(cues);
  assert.equal(new Set(buffers.values()).size, cues.length);
  for (const buffer of buffers.values()) {
    const samples = buffer.getChannelData(0);
    const peak = samples.reduce((value, sample) => Math.max(value, Math.abs(sample)), 0);
    assert.ok(peak > 0 && peak <= .230001);
  }

  function expectCue(cue, action) {
    for (const source of active) { source.onended(); active.delete(source); }
    context.currentTime++;
    expectCues(cue ? [cue] : [], action);
  }
  expectCues(['entry', 'countdown-3'], () => render('countdown', {}, { countdownRemainingMs: 3000 }));
  expectCue(null, () => render('countdown', {}, { countdownRemainingMs: 2990 }));
  expectCue('countdown-2', () => render('countdown', {}, { countdownRemainingMs: 2000 }));
  expectCue(null, () => render('countdown', { paused: true }, { countdownRemainingMs: 1000 }));
  expectCue(null, () => render('countdown', {}, { countdownRemainingMs: 1000 }));
  expectCues(['entry', 'countdown-1'], () => {
    render('lobby');
    render('countdown', {}, { countdownRemainingMs: 1000 });
  });
  expectCue('fight', () => render('fighting'));
  const strike = { kind: 'strike', id: 1 };
  expectCue('strike', () => render('fighting', {}, { impact: strike }));
  expectCue(null, () => render('fighting', {}, { impact: { ...strike } }));
  expectCue('bomb', () => render('fighting', {}, { impact: { kind: 'combo', id: 2, amount: 9, bonusDamage: 4 } }));
  expectCue('shield', () => render('shield', {}, { impact: { kind: 'combo', id: 3 } }));
  expectCue('blocked', () => render('shield', {}, { impact: { kind: 'blocked', id: 4 } }));
  expectCue(null, () => render('shield', {}, { impact: { kind: 'blocked', id: 4 } }));
  expectCue('heal', () => render('shield', {}, { impact: { kind: 'heal', id: 5 } }));
  const vote = { id: 6, kind: 'strike', amount: 1, source: 'vote' };
  expectCue('vote-hit', () => render('fighting', {}, { impact: vote }));
  expectCue(null, () => render('fighting', {}, { impact: { ...vote } }));
  expectCue('vote-combo', () => render('fighting', {}, { impact: { ...vote, id: 7, amount: 5, kind: 'combo' } }));
  expectCue('champion', () => render('champion', { champion: { username: 'winner' } }));
  expectCues([], () => render('champion', { champion: { username: 'winner' } }));
  assert.equal(active.size, 1);
  expectCues([], () => render('lobby'));
  assert.equal(active.size, 0);

  assert.equal(demo.play('bomb'), true);
  assert.equal(demo.play('strike'), false);
  context.currentTime += .2;
  assert.equal(demo.play('sword'), true);
  context.currentTime += .2;
  assert.equal(demo.play('combo'), false);
  assert.equal(demo.play('ko-shatter'), true);
  assert.equal(active.size, 3);
  assert.equal(demo.play('champion'), true);
  assert.equal(active.size, 3);
  demo.destroy();
  assert.equal(active.size, 0);

  sound.destroy();
  const restored = mountTournamentSound({ button });
  t.after(() => restored.destroy());
  assert.equal(button.textContent, 'Sesi etkinleştir');
  await enable(button);
  button.click();
  assert.equal(button.textContent, 'Ses kapalı');
});

test('gift source bar uses normal vote-hit in fighting and shield, once per impact', async t => {
  const { button, render, expectCues, captureCues } = createHarness(t);
  render('lobby');
  await enable(button);
  await captureCues(['fight', 'vote-hit']);
  expectCues([], () => render('lobby', { giftImpact: { id: 1, damage: 99, blocked: false } }));
  expectCues(['fight'], () => render('fighting'));
  const impact = { id: 2, source: 'bar', kind: 'strike', side: 'left', attacker: 'right', amount: 99 };
  expectCues(['vote-hit'], () => render('fighting', {}, { impact }));
  expectCues([], () => render('fighting', {}, { impact: { ...impact } }));
  context.currentTime += 1;
  for (const source of active) { source.onended(); active.delete(source); }
  expectCues(['vote-hit'], () => render('shield', {}, { impact: { ...impact, id: 3, amount: 1, heal: { side: 'right', amount: 3 } } }));
  expectCues([], () => render('shield', { paused: true }, { impact: { ...impact, id: 4 } }));
});

test('autoplay recovers on a gesture and can resume after the context is suspended again', async t => {
  const demo = createTournamentSoundPlayer();
  t.after(() => demo.destroy());
  assert.equal(await demo.unlock(), true);
  context.state = 'suspended';

  const events = new EventTarget();
  const { addEventListener, removeEventListener } = globalThis;
  globalThis.addEventListener = events.addEventListener.bind(events);
  globalThis.removeEventListener = events.removeEventListener.bind(events);

  let insideGesture = false;
  let releasePending;
  const resume = t.mock.method(context, 'resume', async () => {
    // Chromium can hold an autoplay resume pending until a permitted gesture.
    if (!insideGesture) return new Promise(resolve => { releasePending = resolve; });
    context.state = 'running';
    releasePending?.();
  });
  const { sound, render, expectCues, captureCues } = createHarness(t, { autoplay: true });
  t.after(() => {
    globalThis.addEventListener = addEventListener;
    globalThis.removeEventListener = removeEventListener;
    context.state = 'running';
  });
  render('lobby');
  assert.equal(sound.ready, false);
  assert.equal(resume.mock.callCount(), 1);

  async function activate(type) {
    insideGesture = true;
    events.dispatchEvent(new Event(type));
    insideGesture = false;
    await Promise.resolve();
    assert.equal(sound.ready, true);
  }

  await activate('click');
  await captureCues(['entry', 'countdown-3', 'fight']);
  expectCues(['entry', 'countdown-3'], () => render('countdown', {}, { countdownRemainingMs: 3000 }));

  context.state = 'suspended';
  await activate('keydown');
  expectCues(['fight'], () => render('fighting'));
  assert.equal(resume.mock.callCount(), 3);

  sound.destroy();
  context.state = 'suspended';
  events.dispatchEvent(new Event('click'));
  assert.equal(resume.mock.callCount(), 3);
});

class VolumeInput extends EventTarget {
  value = '50';
  input(value) {
    this.value = String(value);
    this.dispatchEvent(new Event('input'));
  }
}

function mockLocalStorage(t, storage) {
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  t.after(() => {
    if (before) Object.defineProperty(globalThis, 'localStorage', before);
    else delete globalThis.localStorage;
  });
}

test('master volume restores zero, updates playing and future sources, and isolates players', async t => {
  const key = 'tikmng.post-vs.tournament.volume';
  const settings = new Map([[key, '0']]);
  mockLocalStorage(t, { getItem: key => settings.get(key), setItem: (key, value) => settings.set(key, value) });
  const button = new Button();
  const volume = new VolumeInput();
  const main = createHarness(t, { button, volume });
  const preview = createHarness(t);
  assert.equal(volume.value, '0');
  main.render('lobby');
  preview.render('lobby');
  await enable(button);
  await enable(preview.button);
  main.render('fighting');
  preview.render('fighting');
  const [mainSource, previewSource] = active;
  const gain = mainSource.output;
  assert.equal(gain.gain.value, 0);
  assert.equal(previewSource.output.gain.value, 1);
  assert.notEqual(previewSource.output, gain);
  assert.deepEqual(gain.connections, [context.destination]);

  volume.input(35);
  assert.equal(mainSource.output.gain.value, .35);
  assert.equal(settings.get(key), '35');
  assert.equal(previewSource.output.gain.value, 1);
  main.sound.setVolume(72);
  assert.equal(volume.value, '72');
  assert.equal(gain.gain.value, .72);
  assert.equal(settings.get(key), '35');

  context.state = 'suspended';
  assert.equal(await main.sound.unlock(), true);
  assert.deepEqual(gain.connections, [context.destination]);
  volume.input(0);
  main.render('fighting', {}, { impact: { kind: 'strike', id: 1 } });
  const nextSource = [...active].at(-1);
  assert.notEqual(nextSource, previewSource);
  assert.equal(nextSource.output, gain);
  assert.equal(nextSource.output.gain.value, 0);
  main.sound.destroy();
  assert.deepEqual(gain.connections, []);
  volume.input(82);
  assert.equal(settings.get(key), '0');
  const restored = createHarness(t, { volume });
  assert.equal(volume.value, '0');
  restored.sound.destroy();
});

test('master volume defaults to full with unavailable storage and accepts server updates without a range', async t => {
  mockLocalStorage(t, {
    getItem() { throw new Error('storage unavailable'); },
    setItem() { throw new Error('storage unavailable'); },
  });
  const volume = new VolumeInput();
  const withRange = createHarness(t, { volume });
  assert.equal(volume.value, '100');
  volume.input(17);
  assert.equal(volume.value, '17');

  const remote = createHarness(t);
  remote.sound.setVolume(63);
  remote.render('lobby');
  await enable(remote.button);
  remote.render('fighting');
  const [source] = active;
  assert.equal(source.output.gain.value, .63);
  remote.sound.setVolume(0);
  assert.equal(source.output.gain.value, 0);
  remote.sound.setVolume(100);
  assert.equal(source.output.gain.value, 1);
});

function windowPeak(buffer, firstMs, lastMs) {
  const from = Math.round(firstMs * buffer.sampleRate / 1000);
  const to = Math.round(lastMs * buffer.sampleRate / 1000);
  return buffer.getChannelData(0).subarray(from, to)
    .reduce((peak, sample) => Math.max(peak, Math.abs(sample)), 0);
}

test('the KO buffers align claws, jaw, three heavy blows and the egg volley with the widget', async t => {
  const { buffers, captureCues } = createHarness(t);
  await captureCues(KO_CUES);
  const onsets = {
    'ko-claw': [145, 181, 217, 380],
    'ko-mouth': [600],
    'ko-shatter': [160, 340, 540],
    'ko-eggs': [150],
  };
  for (const [cue, timings] of Object.entries(onsets)) {
    const buffer = buffers.get(cue);
    const samples = buffer.getChannelData(0);
    for (const ms of timings) {
      const onset = Math.round(ms * buffer.sampleRate / 1000);
      assert.ok(samples.subarray(onset - 16, onset).every(sample => sample === 0), `${cue} before ${ms} ms`);
      assert.ok(samples.subarray(onset, onset + 16).some(sample => sample !== 0), `${cue} onset at ${ms} ms`);
    }
  }
  const claw = buffers.get('ko-claw');
  assert.ok(windowPeak(claw, 60, 141) > .08, 'air before the rakes');
  for (const time of onsets['ko-claw']) {
    assert.ok(windowPeak(claw, time, time + 25) > .12, `claw contact at ${time} ms`);
  }
  const mouth = buffers.get('ko-mouth');
  assert.ok(windowPeak(mouth, 320, 540) > .03, 'inward rush ahead of the jaw');
  assert.ok(windowPeak(mouth, 600, 625) > .08, 'jaw closure');
  assert.ok(windowPeak(mouth, 650, 720) > .08, 'swallow after the jaw closes');
  assert.ok(windowPeak(mouth, 850, 925) > .01, 'wet ending near the visual end');
  assert.equal(windowPeak(mouth, 951, 980), 0);

  const shatter = buffers.get('ko-shatter');
  for (const time of onsets['ko-shatter']) {
    assert.ok(windowPeak(shatter, time, time + 20) > .15, `shatter contact at ${time} ms`);
  }
  assert.equal(windowPeak(shatter, 265, 340), 0);
  assert.equal(windowPeak(shatter, 445, 540), 0);
  assert.ok(windowPeak(shatter, 635, 700) > .01, 'shards after the third hit');

  const eggs = buffers.get('ko-eggs');
  for (const time of [150, 240, 330, 420, 510, 600, 690, 780, 870, 960, 1050]) {
    assert.ok(windowPeak(eggs, time + 12, time + 31) > .05, `egg toss at ${time} ms`);
    assert.ok(windowPeak(eggs, time + 250, time + 266) > .16, `egg splat at ${time + 250} ms`);
  }
  assert.ok(windowPeak(eggs, 882, 902) > .015, 'last splat settles');
});

test('gift damage with healing plays one rounded contact and chime in both fight phases', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { button, render, expectCues, captureCues, buffers, advance } = createHarness(t);
  render('fighting');
  await enable(button);
  await captureCues(['gift-heal', 'bomb', 'heal', 'shield']);
  const gift = { id: 1, kind: 'bomb', source: 'gift', amount: 5, heal: { side: 'left', amount: 3 } };
  expectCues(['gift-heal'], () => render('fighting', {}, { impact: gift }));
  expectCues([], () => {
    advance(130);
    render('fighting', {}, { impact: { ...gift } });
  });
  expectCues(['bomb'], () => render('fighting', {}, { impact: { ...gift, id: 2, heal: { amount: 0 } } }));
  expectCues(['shield'], () => render('shield', {}, { impact: gift }));
  expectCues(['gift-heal'], () => {
    advance(130);
    for (const source of active) { source.onended(); active.delete(source); }
    render('shield', {}, { impact: { ...gift, id: 3 } });
  });

  const buffer = buffers.get('gift-heal');
  assert.equal(windowPeak(buffer, 0, 85), 0);
  assert.ok(windowPeak(buffer, 85, 109) > .15, 'gift contact');
  assert.ok(windowPeak(buffer, 113, 166) > .12, 'first bell note');
  assert.ok(windowPeak(buffer, 232, 292) > .15, 'chord resolves');
  assert.ok(windowPeak(buffer, 340, 400) > .025, 'chord tail');
  assert.equal(windowPeak(buffers.get('heal'), 340, 400), 0);
});

test('the shield opens with a swell and latch and blocks with immediate contact', async t => {
  const { buffers, captureCues } = createHarness(t);
  await captureCues(['shield', 'blocked']);
  const opening = buffers.get('shield');
  const blocked = buffers.get('blocked');
  assert.ok(windowPeak(opening, 55, 120) > .07, 'opening swell');
  assert.ok(windowPeak(opening, 124, 150) > .12, 'latch');
  assert.ok(windowPeak(opening, 216, 280) > .01, 'plate resonance');
  assert.ok(windowPeak(blocked, 0, 16) > .12, 'contact');
  assert.ok(windowPeak(blocked, 45, 90) > .02, 'ricochet');
  assert.equal(windowPeak(blocked, 120, 140), 0);
});

test('each end-of-match style plays once and the crown cue follows the animation', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { button, render, expectCues, captureCues, advance } = createHarness(t);
  render('lobby');
  await enable(button);
  await captureCues([...KO_CUES, 'fight', 'crown']);
  const reasons = ['knockout', 'timeout', 'draw-tiebreak', 'knockout'];
  for (const [matchIndex, style] of KO_STYLES.entries()) {
    const result = knockout(matchIndex, style, reasons[matchIndex]);
    expectCues(['fight'], () => render('fighting', { matchIndex }));
    expectCues([`ko-${style}`], () => render('ko', result));
    expectCues([], () => {
      advance(900);
      render('ko', result);
      const crownDelay = style === 'eggs' ? 1850 : 1490;
      advance(crownDelay - 900 - 1);
    });
    expectCues(['crown'], () => advance(1));
    expectCues([], () => { render('ko', result); advance(1700); });
    assert.ok(active.size <= 3);
  }
});

test('Love temalı büyük final kalp efektini ve kendi sesini tek kez kullanır', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { button, render, expectCues, captureCues, advance } = createHarness(t);
  const winner = { username: 'left' };
  const loser = { username: 'right' };
  render('fighting');
  await enable(button);
  await captureCues(['ko-heart', 'crown']);
  const result = { lastKO: { final: true, style: 'heart', champion: winner, reason: 'knockout' } };
  expectCues(['ko-heart'], () => render('ko', result, { winner, loser }));
  expectCues([], () => advance(1919));
  expectCues(['crown'], () => advance(1));
});

test('Santa and cowboy final cues recover the result from lastKO without replaying it', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { button, render, expectCues, captureCues, advance } = createHarness(t);
  const winner = { username: 'left' };
  const loser = { username: 'right' };
  render('fighting');
  await enable(button);
  await captureCues(['ko-santa', 'ko-duel', 'crown', 'fight', 'champion']);
  for (const [matchIndex, style] of ['santa', 'duel'].entries()) {
    if (matchIndex) render('fighting', { matchIndex });
    const result = { matchIndex, champion: winner, lastKO: { at: matchIndex, final: true, style,
      champion: winner, winner, loser, reason: 'knockout' } };
    expectCues(['ko-' + style], () => render('ko', result));
    expectCues([], () => render('ko', result));
    expectCues(['crown'], () => advance(style === 'santa' ? 2400 : 1440));
    expectCues(['champion'], () => render('champion', { champion: winner }));
    expectCues([], () => render('champion', { champion: winner }));
  }
});

test('a pause stops the current KO and preserves only the remaining crown delay', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { button, render, expectCues, captureCues, advance } = createHarness(t);
  render('fighting');
  await enable(button);
  await captureCues([...KO_CUES, 'crown']);
  const result = knockout(0, 'mouth');
  expectCues(['ko-mouth'], () => render('ko', result));
  expectCues([], () => { advance(450); render('ko', { ...result, paused: true }); });
  assert.equal(active.size, 0);
  expectCues([], () => {
    advance(2500, 0);
    render('ko', result);
    advance(1039);
  });
  expectCues(['crown'], () => advance(1));
  expectCues([], () => {
    render('ko', { ...result, paused: true });
    advance(2000, 0);
    render('ko', result);
    advance(2000);
  });
  assert.equal(active.size, 0);
});

test('a pending crown cannot leak to another match, mute, or teardown', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { button, sound, render, expectCues, captureCues, advance } = createHarness(t);
  render('fighting');
  await enable(button);
  await captureCues([...KO_CUES, 'crown', 'fight']);
  const result = knockout(0, 'eggs');
  render('ko', result);
  advance(500);
  expectCues(['fight'], () => render('fighting', { matchIndex: 1 }));
  assert.equal(active.size, 1);
  expectCues([], () => advance(2000));

  const next = knockout(1, 'shatter');
  render('ko', next);
  button.click();
  await enable(button);
  expectCues([], () => { render('ko', next); advance(2000); });
  assert.equal(active.size, 0);

  render('ko', knockout(2, 'claw'));
  expectCues([], () => { sound.destroy(); advance(2000); });
  assert.equal(active.size, 0);
});
