import { tournamentKoStyle } from './tournament-ko-style.mjs';

const PREFERENCE_KEY = 'tikmng.post-vs.tournament.sound';
const VOLUME_KEY = 'tikmng.post-vs.tournament.volume';
const MAX_VOICES = 3;
const VOICE_PEAK = 0.23;
const IMPACT_INTERVAL = 0.115;
const JOIN_INTERVAL_MS = 64;
const MAX_JOIN_CUES = 256;
const CROWN_DELAY_MS = 1490;
const IMPACTS = new Set(['strike', 'vote-hit', 'vote-combo', 'sword', 'bomb', 'combo', 'heal', 'gift-heal', 'blocked']);
const ACTIVATION_EVENTS = ['pointerdown', 'click', 'keydown'];

// ZzFX parameters start with volume, randomness, frequency, attack, sustain,
// release, waveform and curve. Multiple notes are baked into a single buffer.
const PATCHES = {
  'countdown-3': [[.19, 0, 392, .006, .065, .07, 1]],
  'countdown-2': [[.19, 0, 494, .006, .065, .07, 1]],
  'countdown-1': [[.20, 0, 659, .006, .075, .08, 1]],
  fight: [[.22, 0, 185, .004, .045, .055, 3, 1, 1.4], [.20, 0, 784, .005, .10, .12, 2, 1, .2]],
  sword: [[.19, 0, 940, .003, .026, .14, 2, 1, -6, 0, 180, .018]],
  bomb: [[.23, 0, 82, .004, .075, .24, 4, 1, -.18, 0, 0, 0, 0, .24]],
  combo: [[.18, 0, 494, .003, .04, .035, 2], [.21, 0, 988, .004, .075, .13, 2, 1, .4]],
  heal: [[.15, 0, 587, .008, .025, .04], [.17, 0, 880, .009, .05, .12]],
  crown: [[.17, 0, 523.25, .006, .045, .05, 1], [.18, 0, 659.25, .006, .045, .05, 1], [.20, 0, 783.99, .008, .14, .19, 1]],
  champion: [[.19, 0, 392, .005, .075, .035, 2], [.19, 0, 523.25, .005, .075, .035, 2],
    [.20, 0, 659.25, .005, .075, .035, 2], [.22, 0, 1046.5, .008, .25, .26, 1]],
};

// Damped resonances give contacts body. Swept noise supplies air and surface detail.
function ring(gain, fromHz, toHz, release, attack = .002) {
  return { gain, fromHz, toHz, release, attack };
}

function texture(gain, attack, release, fromHz, toHz, q = .85, flutterHz = 0) {
  return { gain, fromHz, toHz, release, attack, q, flutterHz };
}

function clawRake(at, pitch) {
  return [
    [at, texture(.52, .001, .024, pitch * 2.25, pitch, .75)],
    [at + .002, texture(.87, .003, .030, pitch, 690, 1.2, 84)],
  ];
}

function heavyContact(at, pitch, gain) {
  return [
    [at, texture(.80 * gain, .001, .026, 2200, 780, .8)],
    [at, ring(.36 * gain, pitch, pitch * .49, .101)],
    [at + .002, ring(.27 * gain, pitch * 2.45, pitch * 1.30, .063)],
    [at + .005, texture(.55 * gain, .003, .073, 860, 430, 1.2)],
  ];
}

function voteContact(strong) {
  const at = .052;
  return [
    [.004, texture(.10, .017, .023, 490, 980)],
    [at, ring(strong ? .68 : .47, strong ? 152 : 210, strong ? 59 : 106, strong ? .101 : .065)],
    [at + .001, texture(strong ? .63 : .49, .001, .023, strong ? 1870 : 2190, 820, .88)],
    [at + .003, ring(.21, 462, 204, .044)],
    [at + .014, texture(.25, .002, .044, 890, 405, 1.4)],
  ];
}

function eggToss(at, pitch) {
  return [
    [at, texture(.62, .013, .035, pitch * .64, pitch * 2.2, 1.15)],
    [at + .010, ring(.070, pitch, pitch * 1.7, .027, .008)],
  ];
}

const EGG_PITCHES = [
  [950, 404], [1140, 343], [1020, 423], [1230, 370], [900, 386], [1080, 319],
  [1180, 359], [960, 395], [1110, 328], [990, 413], [1040, 353],
];

function eggSplat(at, pitch) {
  return [
    [at, texture(.66, .001, .021, 3100, 1350, .8)],
    [at, ring(.25, pitch, pitch * .48, .054)],
    [at + .004, texture(.82, .003, .071, pitch * 3.6, pitch, 1.65, 53)],
    [at + .036, ring(.065, pitch * 1.45, pitch * .69, .038)],
  ];
}

// Each offset follows a visible beat in the arena animation.
const LAYERED_PATCHES = {
  // Sleigh bells, snowy skid and a friendly holiday victory chord.
  'ko-santa': [
    ...[.04,.18,.31,.44].flatMap((at,i) => [
      [at,ring(.24,1220+i*48,1210+i*48,.21,.002)],
      [at,ring(.13,2670+i*61,2650+i*61,.13,.001)],
      [at,texture(.14,.002,.035,4300,2400,1.4)],
    ]),
    [.48,texture(.42,.04,.15,1040,2800,.9)],
    ...heavyContact(.62,165,.64),
    [.67,texture(.42,.008,.15,3800,950,.9)],
    ...[523.25,659.25,783.99,1046.5].flatMap((hz,i)=>[
      [1.64+i*.135,ring(.28,hz,hz,.31,.008)],
      [1.64+i*.135,ring(.075,hz*2.01,hz*2,.13,.003)],
    ]),
  ],
  'ko-duel': [
    [.16, ring(.12, 124, 106, .18, .04)],
    [.54, texture(.27, .021, .043, 820, 1700, .9)],
    [.7, texture(.88, .001, .034, 3600, 1180, .74)],
    [.7, ring(.64, 159, 47, .15, .001)],
    [.749, texture(.32, .002, .068, 1280, 530, 1.12)],
    [1.18, ring(.27, 118, 46, .10, .002)],
  ],
  'low-health': [
    [0, ring(.23, 114, 58, .13, .012)],
    [.18, ring(.17, 124, 64, .15, .010)],
    [.21, texture(.13, .045, .21, 510, 210, .7)],
  ],
  'lobby-join': [
    [0, ring(.43, 620, 875, .042, .003)],
    [.010, ring(.14, 1260, 1480, .033, .006)],
    [.001, texture(.29, .002, .022, 1890, 1020)],
  ],
  entry: [
    [.018, [.088, 0, 380, .034, .045, .20, 4, 1.1, .8, 0, 0, 0, 0, .77, 0, 0, 0, .85, 0, 0, -770]],
    [.285, [.16, 0, 118, .003, .026, .092, 3, 1.35, -1.7]],
    [.304, [.109, 0, 778, .003, .015, .088, 1, 1.25, -.4]],
  ],
  strike: [
    [0, [.085, 0, 940, .007, .013, .074, 4, 1.2, -5, 0, 0, 0, 0, .72, 0, 0, 0, .72, 0, 0, -870]],
    [.087, [.185, 0, 146, .002, .027, .088, 3, 1.22, -1.4]],
    [.094, [.09, 0, 1180, .002, .006, .059, 4, 1.25, -7, 0, 0, 0, 0, .44]],
  ],
  'vote-hit': voteContact(false),
  'vote-combo': voteContact(true),
  'gift-heal': [
    // A soft tap into a warm open chord, with short bell partials at each attack.
    [.085, ring(.28, 370, 235, .070)],
    [.085, texture(.43, .001, .028, 2080, 1050)],
    [.110, ring(.26, 523.25, 523.25, .267, .009)],
    [.110, ring(.068, 1575, 1575, .090, .004)],
    [.173, ring(.23, 659.25, 659.25, .251, .008)],
    [.173, ring(.072, 1325, 1325, .107, .004)],
    [.232, ring(.30, 783.99, 783.99, .289, .008)],
    [.232, ring(.075, 1571, 1571, .116, .005)],
  ],
  blocked: [
    // A shield stop is immediate, with a short metallic deflection.
    [0, texture(.69, .001, .021, 3400, 1480)],
    [0, ring(.31, 448, 255, .088)],
    [.004, ring(.17, 1167, 1030, .103)],
    [.006, ring(.10, 2055, 1820, .076)],
    [.026, texture(.32, .002, .042, 1950, 780, 1.15)],
  ],
  shield: [
    // The plate slides in, locks with a clank, and rings briefly.
    [0, texture(.85, .072, .050, 430, 1510, 1.05, 28)],
    [.124, texture(.76, .001, .032, 2600, 950)],
    [.124, ring(.38, 466, 275, .118)],
    [.126, ring(.24, 714, 683, .165)],
    [.129, ring(.18, 1213, 1190, .228)],
    [.132, ring(.087, 1887, 1850, .134)],
    [.180, texture(.42, .001, .038, 1830, 1010)],
  ],
  'ko-claw': [
    // Air lifts into three short, coarse rakes before the surface tears loose.
    [.035, texture(.85, .063, .043, 610, 2750, .95)],
    ...clawRake(.145, 1780),
    ...clawRake(.181, 2080),
    ...clawRake(.217, 2420),
    [.236, texture(.52, .012, .081, 1540, 690, 1.05, 65)],
    [.380, texture(.88, .001, .025, 4300, 1610)],
    [.380, ring(.24, 352, 186, .084)],
    [.389, texture(.67, .008, .108, 1580, 520, 1.1, 47)],
  ],
  'ko-mouth': [
    // Inward suction, a wet jaw snap, then falling throat and bubble sounds.
    [.246, texture(.74, .137, .094, 490, 1720, 1.3, 21)],
    [.419, texture(.58, .064, .108, 1460, 525, 2.35, 29)],
    [.600, texture(.92, .001, .031, 2770, 980, .85)],
    [.600, ring(.31, 514, 248, .086)],
    [.625, texture(.82, .013, .156, 1280, 360, 2.9, 42)],
    [.637, ring(.27, 506, 164, .153, .014)],
    [.649, ring(.12, 1220, 480, .111, .011)],
    [.696, ring(.15, 810, 311, .077, .008)],
    [.748, ring(.14, 387, 207, .080, .009)],
    [.826, texture(.57, .012, .112, 835, 390, 1.85, 37)],
  ],
  'ko-shatter': [
    ...heavyContact(.160, 402, .94),
    ...heavyContact(.340, 359, .96),
    ...heavyContact(.540, 328, 1.13),
    [.548, texture(.71, .003, .142, 5100, 1700, 1.1, 38)],
    [.591, texture(.49, .001, .041, 4200, 2320)],
    [.634, texture(.39, .001, .052, 2950, 1800)],
    [.674, texture(.30, .002, .058, 2250, 1040)],
  ],
  // Match the widget's 90 ms launch stagger and 250 ms time in flight.
  'ko-eggs': EGG_PITCHES.flatMap(([tossPitch, splatPitch], index) => {
    const launch = .150 + .090 * index;
    return [...eggToss(launch, tossPitch), ...eggSplat(launch + .250, splatPitch)];
  }),
  'ko-giftbox': [
    [.08, texture(.64, .018, .052, 510, 1380, 1.1)],
    [.28, ring(.42, 360, 220, .16)],
    [.31, texture(.84, .002, .078, 2450, 760, .9)],
    [.38, ring(.25, 880, 440, .12)],
    [.58, texture(.52, .006, .15, 3200, 920, 1.2, 32)],
  ],
  'ko-giftbox-holiday': [
    [.08, texture(.64, .018, .052, 510, 1380, 1.1)],
    [.28, ring(.42, 360, 220, .16)],
    [.31, texture(.84, .002, .078, 2450, 760, .9)],
    [.38, ring(.25, 880, 440, .12)],
    [.58, texture(.52, .006, .15, 3200, 920, 1.2, 32)],
  ],
  'ko-snowdrop': [
    [.06, ring(.24, 1480, 1120, .18)],
    [.18, texture(.38, .026, .088, 420, 2100, 1.3)],
    [.42, ring(.55, 690, 348, .24)],
    [.54, texture(.52, .004, .12, 2800, 640, 1.1, 18)],
  ],
  'ko-candy': [
    [.04, texture(.58, .012, .047, 460, 1900, .9)],
    [.22, ring(.42, 260, 98, .12)],
    [.34, texture(.76, .002, .054, 3600, 880, .85)],
    [.52, ring(.26, 790, 382, .13)],
  ],
  'ko-heart': [
    [.06, ring(.24, 480, 760, .18)],
    [.22, texture(.42, .014, .08, 620, 1540, 1.1)],
    [.48, ring(.62, 210, 94, .24)],
    [.52, texture(.66, .002, .11, 2250, 640, .9, 28)],
    ...[523.25, 659.25, 783.99].map((hz, index) => [1.12 + index * .12, ring(.22, hz, hz, .22)]),
  ],
};

let synth;
let synthLoading;
let buffers;

function preloadSynth() {
  return synthLoading ??= import('./vendor/zzfx-1.4.0.mjs')
    .then(module => { synth = module.ZZFX; })
    .catch(() => { synthLoading = undefined; });
}

function dampedEnvelope(i, attack, length) {
  if (i < attack) return i / attack;
  const progress = (i - attack) / (length - attack - 1);
  return (1 - progress) * Math.exp(-2.5 * progress);
}

function buildLayer(zzfx, patch) {
  if (Array.isArray(patch)) return zzfx.buildSamples(...patch);
  const { sampleRate } = zzfx;
  const { gain, fromHz, toHz, q, flutterHz } = patch;
  const attack = Math.round(patch.attack * sampleRate);
  const samples = new Float32Array(attack + Math.round(patch.release * sampleRate));
  const sweep = (toHz / fromHz) ** (1 / samples.length);
  let angle = 2 * Math.PI * fromHz / sampleRate;
  if (!q) {
    let phase = 0;
    for (let i = 0; i < samples.length; i++) {
      phase += angle;
      angle *= sweep;
      samples[i] = gain * dampedEnvelope(i, attack, samples.length) * Math.sin(phase);
    }
    return samples;
  }

  // Deterministic white noise into a swept band-pass. Flutter gives scrapes
  // and liquid sounds a rough edge while the smooth sweeps sound like air.
  let seed = Math.round(8191 * fromHz);
  let input1 = 0, input2 = 0, output1 = 0, output2 = 0;
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    const input = seed / 2147483648 - 1;
    const alpha = Math.sin(angle) / (2 * q);
    const output = (alpha * (input - input2) + 2 * Math.cos(angle) * output1 - (1 - alpha) * output2) / (1 + alpha);
    input2 = input1;
    input1 = input;
    output2 = output1;
    output1 = output;
    const grain = .73 + .27 * Math.cos(2 * Math.PI * flutterHz * i / sampleRate);
    samples[i] = gain * output * grain * dampedEnvelope(i, attack, samples.length);
    angle *= sweep;
  }
  return samples;
}

function buildBuffers(zzfx) {
  const { audioContext, sampleRate } = zzfx;
  const bank = new Map();
  for (const cue of [...Object.keys(PATCHES), ...Object.keys(LAYERED_PATCHES)]) {
    const patches = LAYERED_PATCHES[cue] ?? PATCHES[cue].map(params => [null, params]);
    let count = 0;
    const layers = patches.map(([at, patch]) => {
      const offset = at === null ? count : Math.round(at * sampleRate);
      const samples = buildLayer(zzfx, patch);
      count = Math.max(count, offset + samples.length);
      return { offset, samples };
    });
    const buffer = audioContext.createBuffer(1, count, sampleRate);
    const output = buffer.getChannelData(0);
    for (const { offset, samples } of layers) {
      for (let i = 0; i < samples.length; i++) output[offset + i] += samples[i];
    }
    if (cue === 'ko-santa' || cue === 'ko-giftbox-holiday') {
      // Original synthesized, low-register "ho ho ho": three voiced rounded
      // syllables, breath at the onset, vocal-tract resonances and pitch fall.
      // It is a character sound, not a recording of a real or cloned voice.
      for (let k=0;k<3;k++) {
        const start=Math.round((.91+k*.235)*sampleRate);
        const len=Math.round(.218*sampleRate);
        let phase=0,seed=4131+k*569;
        for(let i=0;i<len&&start+i<output.length;i++){
          const t=i/sampleRate,u=i/len;
          const pitch=(108-k*5)*(1+.22*Math.sin(Math.PI*u)-.13*u)+2.6*Math.sin(t*47);
          phase+=2*Math.PI*pitch/sampleRate;
          const amp=Math.min(1,u*12)*Math.pow(Math.max(0,1-u),.58);
          const voiced=Math.max(0,Math.min(1,(u-.082)*8));
          let vowel=0;
          for(let h=1;h<=20;h++){
            const hz=h*pitch;
            const f1=Math.exp(-(((hz-425)/190)**2)),f2=Math.exp(-(((hz-890)/275)**2)),
              f3=Math.exp(-(((hz-2450)/440)**2));
            vowel+=(.24+1.1*f1+.7*f2+.12*f3)*Math.sin(phase*h)/h;
          }
          seed=(Math.imul(seed,1664525)+1013904223)>>>0;
          const breath=(seed/2147483648-1)*Math.exp(-u*12)*.16;
          output[start+i]+=.55*amp*(voiced*vowel+breath);
        }
      }
    }
    let peak = 0;
    for (const sample of output) peak = Math.max(peak, Math.abs(sample));
    if (peak > 0 && patches.some(([, patch]) => !Array.isArray(patch))) {
      // Soft saturation holds up the texture and midrange on small speakers.
      // Keep the same peak budget for overlapping voices.
      const drive = cue === 'gift-heal' ? 1.2 : 1.8;
      const inputGain = drive / peak;
      const outputGain = VOICE_PEAK / Math.tanh(drive);
      for (let i = 0; i < output.length; i++) output[i] = outputGain * Math.tanh(inputGain * output[i]);
    } else if (peak > VOICE_PEAK) {
      const gain = VOICE_PEAK / peak;
      for (let i = 0; i < output.length; i++) output[i] *= gain;
    }
    bank.set(cue, buffer);
  }
  return bank;
}

/** Use unlock() from a click handler. The demo can call play('countdown-3'),
 * play('fight'), or any other synthesized cue after unlock succeeds. */
export function createTournamentSoundPlayer() {
  // Begin fetching at mount so a normal first click can resume in its own event.
  void preloadSynth();
  const active = new Set();
  let unlocked = false;
  let destroyed = false;
  let lastImpactAt = -Infinity;
  let output;
  let level = 1;

  const ready = () => !destroyed && unlocked && synth.audioContext.state === 'running';

  async function unlock() {
    if (destroyed) return false;
    try {
      if (!synth) await preloadSynth();
      if (destroyed || !synth) return false;
      const context = synth.audioContext;
      if (context.state !== 'running') await context.resume();
      if (destroyed || context.state !== 'running') return false;
      buffers ??= buildBuffers(synth);
      if (!output) {
        const gain = context.createGain();
        gain.gain.value = level;
        gain.connect(context.destination);
        output = gain;
      }
      unlocked = true;
      return true;
    } catch {
      return false;
    }
  }

  function release(source, stop = false) {
    if (!active.delete(source)) return;
    source.onended = null;
    if (stop) {
      try { source.stop(); } catch { /* Already ended. */ }
    }
    source.disconnect();
  }

  function stop() {
    for (const source of active) release(source, true);
    lastImpactAt = -Infinity;
  }

  function setVolume(percent) {
    level = percent / 100;
    if (output) output.gain.value = level;
  }

  function play(cue) {
    if (!ready()) return false;
    if (cue === 'combo-start') cue = 'combo';
    const buffer = buffers.get(cue);
    if (!buffer) return false;
    const { audioContext } = synth;
    const time = audioContext.currentTime;
    // Keep one slot available for a phase change during a burst of vote/gift effects.
    const impact = IMPACTS.has(cue);
    if (impact && (time - lastImpactAt < IMPACT_INTERVAL || active.size >= MAX_VOICES - 1)) return false;
    let source;
    try {
      if (active.size >= MAX_VOICES) release(active.values().next().value, true);
      source = audioContext.createBufferSource();
      active.add(source);
      source.buffer = buffer;
      source.connect(output);
      source.onended = () => release(source);
      source.start();
      if (impact) lastImpactAt = time;
      return true;
    } catch {
      if (source) release(source, true);
      return false;
    }
  }

  return {
    get ready() { return ready(); },
    unlock, play, stop, setVolume,
    destroy() {
      destroyed = true;
      stop();
      output?.disconnect();
      output = undefined;
    },
  };
}

function snapshot(state) {
  const match = state.currentMatch;
  const seconds = state.phase === 'countdown' ? Math.ceil(match?.countdownRemainingMs / 1000) : 0;
  return {
    owner: state.owner, revision: state.revision, time: state.time, phase: state.phase, paused: state.paused,
    entrants: state.phase === 'lobby' ? new Set((state.entrants || []).map(row => row.profile?.username).filter(Boolean)) : null,
    match: match ? `${state.roundIndex}:${match.id}:${match.startsAt}` : null,
    lowHealth: match?.lowHealth ?? (Math.min(match?.hp?.left ?? 100, match?.hp?.right ?? 100) <= 25),
    seconds, impact: match?.impact && { ...match.impact }, champion: state.champion,
  };
}

function nextCue(before, current) {
  const sameMatch = current.match !== null && current.match === before.match;
  const enteredPhase = current.phase !== before.phase || !sameMatch;
  if (current.phase === 'champion') return before.phase !== 'champion' && current.champion ? 'champion' : null;
  if (!current.match) return null;
  if (current.phase === 'countdown' && current.seconds >= 1 && current.seconds <= 3
    && (enteredPhase || current.seconds < before.seconds)) return `countdown-${current.seconds}`;
  if (current.phase === 'shield' && enteredPhase && current.impact?.source !== 'vote') return 'shield';
  if (current.phase === 'fighting' && (before.phase === 'countdown' || !sameMatch)) return 'fight';
  const impact = current.impact;
  if (!sameMatch || !impact || impact.id == null || impact.id === before.impact?.id) return null;
  if (current.phase !== 'fighting' && current.phase !== 'shield') return null;
  if (impact.source === 'vote' || impact.source === 'bar') {
    if (impact.amount > 0) return impact.kind === 'combo' ? 'vote-combo' : 'vote-hit';
    return impact.kind === 'blocked' ? 'blocked' : null;
  }
  if (impact.heal?.amount > 0) return impact.source === 'gift' ? 'gift-heal' : 'heal';
  if (current.phase === 'shield') return ['heal', 'blocked'].includes(impact.kind) ? impact.kind : null;
  // Batched gifts use the same heavy-impact cue even if they activate a combo.
  if (impact.kind === 'combo' && impact.amount - impact.bonusDamage >= 3) return 'bomb';
  return impact.kind;
}

function volumeLevel(value) {
  if (value == null || String(value).trim() === '') return 100;
  const level = Number(value);
  return Number.isFinite(level) ? Math.max(0, Math.min(100, Math.round(level))) : 100;
}

export function mountTournamentSound({ button, volume, autoplay = false } = {}) {
  const player = createTournamentSoundPlayer();
  let wanted = autoplay;
  let previous;
  let destroyed = false;
  let crownDueAt;
  let crownTimer;
  let joinTimer;
  let waitingJoins = 0;
  try {
    if (button) {
      const preference = globalThis.sessionStorage.getItem(PREFERENCE_KEY);
      if (preference !== null) wanted = preference === 'on';
    }
  } catch { /* In-memory fallback. */ }

  function setVolume(value) {
    if (destroyed) return;
    const level = volumeLevel(value);
    if (volume) volume.value = String(level);
    player.setVolume(level);
  }

  function changeVolume() {
    setVolume(volume.value);
    try { globalThis.localStorage.setItem(VOLUME_KEY, volume.value); } catch { /* In-memory fallback. */ }
  }

  if (volume) {
    let storedLevel;
    try { storedLevel = globalThis.localStorage.getItem(VOLUME_KEY); } catch { /* In-memory fallback. */ }
    setVolume(storedLevel);
    volume.addEventListener('input', changeVolume);
  }

  function clearCrownTimer() {
    clearTimeout(crownTimer);
    crownTimer = undefined;
  }

  function clearJoinQueue() {
    clearTimeout(joinTimer);
    joinTimer = undefined;
    waitingJoins = 0;
  }

  function playNextJoin() {
    if (!waitingJoins) { joinTimer = undefined; return; }
    waitingJoins--;
    player.play('lobby-join');
    joinTimer = setTimeout(playNextJoin, JOIN_INTERVAL_MS);
  }

  function stopMatchSound() {
    clearCrownTimer();
    clearJoinQueue();
    crownDueAt = undefined;
    player.stop();
  }

  function syncButton() {
    if (!button || destroyed) return;
    const on = wanted && player.ready;
    button.setAttribute('aria-pressed', String(on));
    button.textContent = on ? 'Ses açık' : wanted ? 'Sesi etkinleştir' : 'Ses kapalı';
  }

  function toggle() {
    wanted = !(wanted && player.ready);
    try { globalThis.sessionStorage.setItem(PREFERENCE_KEY, wanted ? 'on' : 'off'); } catch { /* In-memory fallback. */ }
    if (wanted) void player.unlock().then(syncButton);
    else stopMatchSound();
    syncButton();
  }

  button?.addEventListener('click', toggle);
  function activateAudio() {
    if (wanted && !player.ready) void player.unlock().then(syncButton);
  }
  if (autoplay) {
    for (const event of ACTIVATION_EVENTS) globalThis.addEventListener(event, activateAudio);
    activateAudio();
  }
  syncButton();

  function render(state) {
    if (destroyed || !state) return;
    const before = previous;
    const current = snapshot(state);
    const restarted = before && current.phase === 'lobby' && current.revision < before.revision && current.time > before.time;
    if (!before || before.owner !== current.owner || restarted) {
      previous = current;
      stopMatchSound();
      return;
    }
    if (current.revision < before.revision || (current.revision === before.revision && current.time < before.time)) return;
    previous = current;
    syncButton();
    const newMatch = current.match !== before.match;
    const phaseChanged = current.phase !== before.phase;
    if (newMatch || (phaseChanged && (before.phase === 'ko' || current.phase === 'lobby'))) stopMatchSound();
    if (current.phase === 'ko' && state.lastKO?.reason !== 'inactive-draw'
      && current.match && (newMatch || phaseChanged) && wanted && player.ready) {
      // The widget starts its KO animation on this transition.
      const style = tournamentKoStyle(state);
      crownDueAt = current.time + (style === 'santa' ? 2400 : style === 'eggs' ? 1850 : style === 'giftbox' ? 1040 : style === 'snowdrop' ? 960 : style === 'candy' ? 920 : style === 'heart' ? 1920 : style === 'duel' ? 1440 : CROWN_DELAY_MS);
      const cue = style === 'giftbox' && state.holidayMode ? 'ko-giftbox-holiday' : `ko-${style}`;
      if (!current.paused) player.play(cue);
    }
    if (current.paused) {
      clearCrownTimer();
      clearJoinQueue();
      player.stop();
      return;
    }
    if (!wanted || !player.ready) return;
    if (current.phase === 'lobby') {
      if (before.phase !== 'lobby' || before.paused || !current.entrants) return;
      let added = 0;
      for (const name of current.entrants) if (!before.entrants?.has(name)) added++;
      waitingJoins = Math.min(MAX_JOIN_CUES, waitingJoins + added);
      if (waitingJoins && joinTimer === undefined) playNextJoin();
      return;
    }
    if (current.phase === 'ko') {
      if (crownDueAt !== undefined && crownTimer === undefined) {
        // The tournament clock excludes paused time. Resume only the remaining delay.
        crownTimer = setTimeout(() => {
          crownTimer = undefined;
          crownDueAt = undefined;
          player.play('crown');
        }, Math.max(0, crownDueAt - current.time));
      }
      return;
    }
    if (newMatch && current.phase === 'countdown') player.play('entry');
    player.play(nextCue(before, current));
    if (!newMatch && !before.paused && current.phase === 'fighting' && current.lowHealth && !before.lowHealth)
      player.play('low-health');
  }

  function destroy() {
    destroyed = true;
    button?.removeEventListener('click', toggle);
    volume?.removeEventListener('input', changeVolume);
    if (autoplay) for (const event of ACTIVATION_EVENTS) globalThis.removeEventListener(event, activateAudio);
    clearCrownTimer();
    clearJoinQueue();
    player.destroy();
  }

  return { render, destroy, setVolume, unlock: player.unlock, activate: activateAudio, get ready() { return player.ready; } };
}
