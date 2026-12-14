const CHORD_INTERVAL_MS = 140;
const FADE_SECONDS = 0.18;
const MAX_VOICES = 4;
const TONES = [
  { source: 'gifts', side: 'left', type: 'sine', notes: [523.25, 659.25] },
  { source: 'gifts', side: 'right', type: 'sine', notes: [659.25, 830.61] },
  { source: 'votes', side: 'left', type: 'triangle', notes: [292.99, 220], spacing: .072, tail: .102 },
  { source: 'votes', side: 'right', type: 'triangle', notes: [369.99, 277.18], spacing: .072, tail: .102 },
];
const clock = () => globalThis.performance?.now() ?? Date.now();
const active = phase => phase === 'running' || phase === 'paused';
const counter = value => typeof value === 'number' && Number.isFinite(value) && value >= 0;
const round = value => Number.isSafeInteger(value) && value >= 0 ? value : null;

function points(value) {
  return value && !Array.isArray(value) && counter(value.left) && counter(value.right)
    ? { left: value.left, right: value.right } : null;
}

function frame(snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) return null;
  return {
    phase: snapshot.phase,
    gifts: points(snapshot.scores),
    votes: points(snapshot.voting?.points),
    roundId: round(snapshot.roundId),
    voteRoundId: round(snapshot.voting?.roundId),
    revision: round(snapshot.revision),
  };
}

function disconnect(node) {
  try { node?.disconnect(); } catch { /* Already disconnected or unavailable. */ }
}

function close(context) {
  try { Promise.resolve(context?.close()).catch(() => {}); } catch { /* Optional audio only. */ }
}

/**
 * Own one instance in launcher-control only; importing this module has no effects.
 * Preview/editor/read-only widgets must not instantiate it or forward snapshots.
 * Call unlock() directly from a user gesture (it resolves to success, never rejects).
 * now() uses milliseconds. update() returns whether a chord was scheduled; dropped
 * deltas are consumed immediately, with no timers, pending notes or replay queue.
 */
export function createScoreSounds({
  AudioContextClass = globalThis.AudioContext || globalThis.webkitAudioContext,
  now = clock,
  enabled = true,
  volume = 0.25,
} = {}) {
  let on = enabled === true;
  let level = typeof volume === 'number' && Number.isFinite(volume)
    ? Math.max(0, Math.min(1, volume)) : 0.25;
  let context = null;
  let master = null;
  let unlocked = false;
  let unlocking = null;
  let destroyed = false;
  let previous = null;
  let needsBaseline = true;
  let lastChord = null;
  let nextTone = 0;
  const voices = new Set();

  function release(voice, stop = false) {
    if (!voices.delete(voice)) return;
    voice.oscillator.onended = null;
    if (stop) {
      try { voice.oscillator.stop(); } catch { /* May already have ended. */ }
    }
    disconnect(voice.oscillator);
    disconnect(voice.gain);
  }

  function silence() {
    for (const voice of voices) release(voice, true);
  }

  function unlock() {
    if (destroyed || typeof AudioContextClass !== 'function') return Promise.resolve(false);
    if (unlocking) return unlocking;
    try {
      if (!context) {
        context = new AudioContextClass();
        master = context.createGain();
        master.gain.setValueAtTime(level, context.currentTime);
        master.connect(context.destination);
      }
      if (context.state === 'running') {
        unlocked = true;
        return Promise.resolve(true);
      }
      unlocked = false;
      const owned = context;
      // resume() must happen synchronously within the caller's gesture.
      unlocking = Promise.resolve(owned.resume()).then(() => {
        unlocked = !destroyed && context === owned && owned.state === 'running';
        return unlocked;
      }, () => false).finally(() => { unlocking = null; });
      return unlocking;
    } catch {
      unlocked = false;
      silence();
      disconnect(master);
      close(context);
      master = context = null;
      return Promise.resolve(false);
    }
  }

  function play(tone) {
    if (!on || level === 0 || !unlocked || context?.state !== 'running') return false;
    const created = [];
    try {
      const time = now();
      const start = context.currentTime;
      if (!Number.isFinite(time) || !counter(start)) return false;
      if (lastChord !== null && time - lastChord < CHORD_INTERVAL_MS) return false;
      // onended can arrive late in background windows; audio time also retires voices.
      for (const voice of voices) if (voice.end <= start) release(voice);
      if (voices.size + tone.notes.length > MAX_VOICES) return false;
      for (const [index, frequency] of tone.notes.entries()) {
        const oscillator = context.createOscillator();
        const onset = start + index * (tone.spacing || 0);
        const voice = { oscillator, gain: null, end: onset + (tone.tail || FADE_SECONDS) };
        voices.add(voice);
        created.push(voice);
        voice.gain = context.createGain();
        oscillator.type = tone.type;
        oscillator.frequency.setValueAtTime(frequency, onset);
        // Votes make two soft heartbeats. Gifts keep the simultaneous pluck.
        const peak = (index === 0 ? 0.14 : 0.10) * (tone.source === 'votes' ? 0.85 : 1);
        voice.gain.gain.setValueAtTime(0, onset);
        voice.gain.gain.linearRampToValueAtTime(peak, onset + 0.008);
        voice.gain.gain.exponentialRampToValueAtTime(0.0001, voice.end);
        voice.gain.gain.setValueAtTime(0, voice.end);
        oscillator.connect(voice.gain);
        voice.gain.connect(master);
        oscillator.onended = () => release(voice);
        oscillator.start(onset);
        oscillator.stop(voice.end);
      }
      lastChord = time;
      return true;
    } catch {
      for (const voice of created) release(voice, true);
      return false;
    }
  }

  function update(snapshot) {
    if (destroyed) return false;
    const current = frame(snapshot);
    const before = previous;
    if (!current) { needsBaseline = true; return false; }
    if (before) {
      // A delayed response must not roll the baseline back and then replay a gain.
      for (const id of ['roundId', 'voteRoundId']) {
        if (current[id] !== null && before[id] !== null && current[id] < before[id]) return false;
      }
      const sameRound = current.roundId === before.roundId && current.voteRoundId === before.voteRoundId;
      if (sameRound && current.revision !== null && before.revision !== null
        && current.revision < before.revision) return false;
    }
    previous = current; // Consume even while locked, muted, paused or rate limited.
    if (needsBaseline) { needsBaseline = false; return false; }
    if (!before || !active(current.phase) || !active(before.phase)
      || current.roundId !== before.roundId || current.voteRoundId !== before.voteRoundId) return false;
    // Treat a decrease as a reset, including a snapshot with mixed up/down changes.
    for (const source of ['gifts', 'votes']) {
      if (current[source] && before[source]
        && ['left', 'right'].some(side => current[source][side] < before[source][side])) return false;
    }
    // Coalesce simultaneous changes into one chord; rotate to avoid starving a bar.
    for (let offset = 0; offset < TONES.length; offset++) {
      const index = (nextTone + offset) % TONES.length;
      const tone = TONES[index];
      if (tone.source === 'votes' && current.phase !== 'running') continue;
      if (current[tone.source] && before[tone.source]
        && current[tone.source][tone.side] > before[tone.source][tone.side]) {
        const played = play(tone);
        if (played) nextTone = (index + 1) % TONES.length;
        return played;
      }
    }
    return false;
  }

  function configure(options = {}) {
    if (!destroyed && options && typeof options === 'object' && !Array.isArray(options)) {
      const wasAudible = on && level > 0;
      if (typeof options.enabled === 'boolean') on = options.enabled;
      if (typeof options.volume === 'number' && Number.isFinite(options.volume)) {
        level = Math.max(0, Math.min(1, options.volume));
      }
      // The first snapshot after either edge becomes a fresh baseline, even if
      // no updates arrived during mute. Never replay points accumulated while off.
      // Keep the ordering watermark so a late pre-mute response cannot become
      // that baseline and make the current snapshot sound like a new increase.
      if (wasAudible !== (on && level > 0)) needsBaseline = true;
      if (!on || level === 0) silence();
      try { master?.gain.setValueAtTime(level, context.currentTime); } catch { /* Optional audio only. */ }
    }
    return { enabled: on, volume: level };
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    unlocked = false;
    previous = null;
    silence();
    disconnect(master);
    close(context);
    master = context = null;
  }

  let queueBefore;
  function updateQueue(queue) {
    if (!queue || !Array.isArray(queue.entries)) return false;
    const current = new Set(queue.entries.map(row=>row.profile?.username+'|'+row.joinedAt));
    const before = queueBefore;
    queueBefore = current;
    if (destroyed || !before || !queue.enabled || ![...current].some(id=>!before.has(id))) return false;
    return play({source:'join',type:'sine',notes:[659.25,783.99],spacing:.038,tail:.14});
  }
  return { update, updateQueue, unlock, configure, destroy };
}
