'use strict';

// Observe the same physics state in a local match and in a real room. Keep
// aggregate movement measurements only, without viewer identities or chat.
function fightingMotion() {
  const angles = [], leaningSince = [null, null];
  const highStepSince = [null,null];
  const wideArmSince = [null,null];
  let previous, longestLean = 0, fastest = 0, exchangeSamples = 0, maxShoeOverHip = null;
  let maxShoeLift = null, longestHighStep = 0;
  let longestWideArm = 0, maxArmSpan = 0, minHandDepth = null;
  return {
    sample(state) {
      const time = state.motion?.sampleTime ?? state.simulationSeconds;
      if (state.phase !== 'fighting' || !state.health.every(h => h > 0) ||
          !state.torsoLeans || !Number.isFinite(time) || !state.motion?.roots) {
        previous = null;
        leaningSince.fill(null);
        highStepSince.fill(null);
        wideArmSince.fill(null);
        return;
      }
      if (previous && previous.time === time) return;
      const roots = state.motion.roots;
      const dt = previous ? time - previous.time : 0;
      if (dt <= 0 || dt > 1) {
        leaningSince.fill(null);
        highStepSince.fill(null);
        wideArmSince.fill(null);
      }
      for (const [side, angle] of state.torsoLeans.entries()) {
        if (state.hands?.[side] && state.handsDepth?.[side]) {
          const [a,b] = state.hands[side];
          const span = Math.hypot(...a.map((v,i)=>v-b[i]));
          const depth = Math.min(...state.handsDepth[side]);
          maxArmSpan = Math.max(maxArmSpan,span);
          minHandDepth = Math.min(minHandDepth ?? Infinity,depth);
          if (span > 2.1 || depth < -.45) {
            wideArmSince[side] ??= time;
            longestWideArm = Math.max(longestWideArm,time-wideArmSince[side]);
          } else wideArmSince[side] = null;
        } else wideArmSince[side] = null;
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
        longestWideArm, maxArmSpan, minHandDepth,
        lean95: sorted[Math.ceil(sorted.length * .95)-1] ?? null, maxLean: sorted.at(-1) ?? null };
    }
  };
}
module.exports = {fightingMotion};
