const HD_WIDTH = 512;
const RETRY_MS = 30_000;
const MAX_RECENT = 256;

export function createPortraitWarmer(getProfile) {
  const requestedAt = new Map();
  const observedStarts = [];
  let cursor = 0;

  function request(profile, now, options) {
    if (!profile?.username || profile.avatarWidth >= HD_WIDTH) return false;
    if ((requestedAt.get(profile.username) ?? -Infinity) + RETRY_MS > now) return false;
    requestedAt.delete(profile.username);
    requestedAt.set(profile.username, now);
    if (requestedAt.size > MAX_RECENT) requestedAt.delete(requestedAt.keys().next().value);
    try {
      const result = getProfile?.(profile.username, { visiblePortrait: true, ...options });
      if (result && typeof result.then === 'function') Promise.resolve(result).catch(() => {});
    } catch {}
    return true;
  }

  return {
    observe(profile) {
      const now = Date.now();
      while (observedStarts[0] <= now - 60_000) observedStarts.shift();
      if (observedStarts.length < 18 && request(profile, now, { entrantPortrait: true }))
        observedStarts.push(now);
    },
    warmPicker(profiles) {
      const candidates = profiles.filter(profile => profile.observed && !(profile.avatarWidth >= HD_WIDTH));
      if (!candidates.length) return;
      const now = Date.now();
      let requests = 0;
      for (let checked = 0; checked < candidates.length && requests < 8; checked++) {
        const index = cursor++ % candidates.length;
        if (request(candidates[index], now)) requests++;
      }
    },
    reset() {
      requestedAt.clear();
      observedStarts.length = 0;
      cursor = 0;
    },
  };
}
