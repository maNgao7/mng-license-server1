import { createScoreSounds } from './score-sfx.mjs';

const SETTINGS_KEY = 'post-vs-score-sounds-v1';

export function mountPostSceneAudio({local = false} = {}) {
  const readSettings = () => {
    try { return local ? JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {} : {}; }
    catch { return {}; }
  };
  const audio = createScoreSounds({volume:.48, ...readSettings()});
  const unlock = () => { void audio.unlock(); };
  const sync = event => { if (event.key === SETTINGS_KEY) audio.configure(readSettings()); };
  const activation = new AbortController();
  for (const event of ['pointerdown', 'keydown']) window.addEventListener(event, unlock, {signal:activation.signal});
  if (local) window.addEventListener('storage', sync, {signal:activation.signal});
  unlock();
  let previousPhase, previousRound;
  return {
    impact: audio.impact,
    render(state) {
      const round = state.postArena?.roundId;
      if (state.phase === 'finished' && state.lastResult?.winner && round === previousRound
          && (previousPhase === 'running' || previousPhase === 'paused')) audio.win();
      previousPhase = state.phase;
      previousRound = round;
    },
    destroy() { activation.abort(); audio.destroy(); },
  };
}
