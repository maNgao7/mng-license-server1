'use strict';

// Observe the same physics state in a local match and in a real room. Keep
// aggregate movement measurements only, without viewer identities or chat.
function fightingMotion() {
  const angles = [], leaningSince = [null, null];
  const highStepSince = [null,null];
  let previous, longestLean = 0, fastest = 0, exchangeSamples = 0, maxShoeOverHip = null;
  let maxShoeLift = null, longestHighStep = 0;
  return {
    sample(state) {
      const time = state.motion?.sampleTime ?? state.simulationSeconds;
      if (state.phase !== 'fighting' || !state.health.every(h => h > 0) ||
          !state.torsoLeans || !Number.isFinite(time) || !state.motion?.roots) {
        previous = null;
        leaningSince.fill(null);
        highStepSince.fill(null);
        return;
      }
      if (previous && previous.time === time) return;
      const roots = state.motion.roots;
      const dt = previous ? time - previous.time : 0;
      if (dt <= 0 || dt > 1) {
        leaningSince.fill(null);
        highStepSince.fill(null);
      }
      for (const [side, angle] of state.torsoLeans.entries()) {
        angles.push(angle);
        if (angle > 35) {
          leaningSince[side] ??= time;
          longestLean = Math.max(longestLean, time - leaningSince[side]);
        } else leaningSince[side] = null;
        if (dt > 0 && dt <= 1) fastest = Math.max(fastest,
          Math.hypot(roots[side][0] - previous.roots[side][0], roots[side][1] - previous.roots[side][1]) / dt);
        if (state.rootDistance < 3.35 && state.feet?.[side] && Number.isFinite(state.neutralFeet?.[side])) {
          const lift = Math.max(...state.feet[side]) - state.neutralFeet[side];
          maxShoeLift = Math.max(maxShoeLift ?? -Infinity,lift);
          if(lift>.6){
            highStepSince[side] ??= time;
            longestHighStep = Math.max(longestHighStep,time-highStepSince[side]);
          } else highStepSince[side]=null;
        } else highStepSince[side]=null;
      }
      if (state.strikeActive) {
        exchangeSamples++;
        if (state.feet) for (const [side,feet] of state.feet.entries()) {
          maxShoeOverHip = Math.max(maxShoeOverHip ?? -Infinity, ...feet.map(z=>z-roots[side][2]));
        }
      }
      previous = {time, roots};
    },
    report() {
      const sorted = [...angles].sort((a,b) => a-b);
      return { samples: sorted.length / 2, exchangeSamples, fastest, longestLean, maxShoeOverHip,maxShoeLift,longestHighStep,
        lean95: sorted[Math.ceil(sorted.length * .95)-1] ?? null, maxLean: sorted.at(-1) ?? null };
    }
  };
}
module.exports = {fightingMotion};
