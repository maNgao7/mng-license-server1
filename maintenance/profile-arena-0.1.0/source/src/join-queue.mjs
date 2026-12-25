import { joinProfileFor } from './tournament.mjs';
import { mergeProfile } from './launcher-adapter.mjs';

const MAX_RECEIPTS = 30_000;
const HD_SIZE = 512;

function usernameOf(value) {
  if (typeof value !== 'string') return '';
  const username = value.trim().replace(/^@/, '').toLowerCase();
  return /^[a-z0-9_.]{1,64}$/.test(username) ? username : '';
}

function receiptId(value) {
  if (typeof value !== 'string' && typeof value !== 'bigint' && !Number.isSafeInteger(value)) return '';
  const id = String(value).trim();
  return id && id !== '0' && id.length <= 256 ? id : '';
}

function receiptIds(event) {
  const ids = [event.eventId, event.eventID, event.msgId, event.msg_id, event.common?.eventId,
    event.common?.eventID, event.common?.msgId, event.common?.msg_id,
    ...(Array.isArray(event.eventAliases) ? event.eventAliases : [])]
    .map(receiptId).filter(Boolean);
  return [...new Set(ids.length ? ids : [receiptId(event.id)].filter(Boolean))];
}

function isJoin(event) {
  const pending = [event?.content, event?.text, event?.comment, event?.message, event?.data,
    event?.data?.content, event?.data?.text, event?.data?.comment, event?.data?.message];
  const visited = new Set();
  let text = '';
  while (pending.length) {
    const value = pending.shift();
    if (typeof value === 'string' && value.trim()) { text = value; break; }
    if (!value || typeof value !== 'object' || visited.has(value)) continue;
    visited.add(value);
    for (const key of ['text', 'content', 'comment', 'message', 'value', 'data']) {
      if (key in value) pending.push(value[key]);
    }
  }
  if (!text) return false;
  const words = text.normalize('NFKC').replace(/\p{Cf}/gu, '').toLocaleLowerCase('tr-TR').replace(/ı/g, 'i')
    .match(/[\p{L}\p{M}\p{N}_]+/gu) || [];
  return words.includes('katil');
}

function mergeCached(profile, cached) {
  if (!cached || typeof cached !== 'object' || typeof cached.then === 'function') return profile;
  if (cached.username && usernameOf(cached.username) !== profile.username) return profile;
  const next = { ...cached, username: profile.username };
  const pending = url => /(?:^|\/)api\/portrait\?(?:[^#]*&)?v=0(?:[&#]|$)/.test(url || '');
  const changed = next.avatarIdentity && next.avatarIdentity !== profile.avatarIdentity && !pending(next.avatarUrl);
  // A new placeholder/thumbnail must not displace a usable event portrait.
  if (profile.avatarUrl && !pending(profile.avatarUrl) && next.avatarUrl !== profile.avatarUrl
      && !changed && !(next.avatarWidth >= HD_SIZE)) {
    delete next.avatarUrl;
    delete next.avatarWidth;
  }
  const merged = mergeProfile(profile, next);
  const fallback = (changed ? [cached.avatarFallbackUrl] : [cached.avatarFallbackUrl, cached.avatarUrl, profile.avatarFallbackUrl, profile.avatarUrl])
    .find(url => typeof url === 'string' && url && url !== merged.avatarUrl && !pending(url));
  return {
    username: profile.username,
    nickname: merged.nickname || profile.username,
    avatarUrl: merged.avatarUrl || '',
    avatarWidth: Number.isFinite(merged.avatarWidth) ? merged.avatarWidth : 0,
    ...(merged.avatarIdentity ? {avatarIdentity:merged.avatarIdentity} : {}),
    ...(fallback ? { avatarFallbackUrl: fallback } : {}),
  };
}

function sameProfile(a, b) {
  return a.username === b.username && a.nickname === b.nickname && a.avatarUrl === b.avatarUrl
    && a.avatarWidth === b.avatarWidth && a.avatarFallbackUrl === b.avatarFallbackUrl && a.avatarIdentity === b.avatarIdentity;
}

/** Participation queue; its caller owns the LIVE feed and shared portrait cache. */
export function createJoinQueue({ enabled = true, capacity = 256, getProfile = () => null,
  onChange = () => {}, now = Date.now } = {}) {
  if (typeof enabled !== 'boolean' || !Number.isInteger(capacity) || capacity < 1 || capacity > 256
      || typeof getProfile !== 'function' || typeof onChange !== 'function' || typeof now !== 'function')
    throw new TypeError('Geçersiz katılım sırası ayarı.');

  const entries = new Map();
  const history = new Map();
  const dayOf = () => new Date(now()).toLocaleDateString('en-CA');
  let day = dayOf();
  function rollover() {
    const current = dayOf();
    if (current === day) return;
    day = current;
    entries.clear();
    history.clear();
    // Keep delivery receipts: yesterday's replay cannot become today's entrant.
  }
  const receipts = new Set();
  const snapshot = () => { rollover(); return { enabled, capacity,
    entries: [...entries.values()].map(({ profile, joinedAt, manual }) =>
      ({ profile: { ...profile }, joinedAt, ...(manual ? { manual: true } : {}) })) }; };
  const previousParticipants = () => {
    rollover();
    return [...history.values()].map(profile => ({ ...profile }));
  };
  const notify = () => onChange(snapshot());

  function cachedProfile(username, options) {
    try {
      const cached = getProfile(username, options);
      // Downloads run in the host cache. Neither joining nor rendering awaits them.
      if (cached && typeof cached.then === 'function') {
        Promise.resolve(cached).catch(() => {});
        return null;
      }
      return cached;
    } catch { return null; }
  }

  function admit(profile, manual) {
    rollover();
    if (entries.has(profile.username)) return { ok: false, duplicate: true, reason: 'already-joined' };
    if (entries.size >= capacity) return { ok: false, reason: 'capacity' };
    const entry = { profile, joinedAt: now(), manual };
    entries.set(profile.username, entry);
    entry.profile = mergeCached(entry.profile, cachedProfile(profile.username,
      { forceRefresh: true, visiblePortrait: true, entrantPortrait: true }));
    history.set(profile.username, { ...entry.profile });
    notify();
    return { ok: true };
  }

  function addManual(profile) {
    if (!enabled) return { ok: false, reason: 'disabled' };
    const username = usernameOf(profile?.username);
    if (!username) return { ok: false, reason: 'invalid-profile' };
    const { nickname = username, avatarUrl = '', avatarWidth = 0, avatarFallbackUrl, avatarIdentity } = profile;
    return admit({ username, nickname, avatarUrl, avatarWidth,
      ...(avatarIdentity ? { avatarIdentity } : {}),
      ...(avatarFallbackUrl ? { avatarFallbackUrl } : {}) }, true);
  }

  function receive(event) {
    rollover();
    if (!event || typeof event !== 'object' || Array.isArray(event)) return { ok: false, reason: 'invalid-event' };
    if (!isJoin(event)) return { ok: false, reason: 'not-join' };
    const ids = receiptIds(event);
    const duplicate = ids.some(id => receipts.has(id));
    const fresh = ids.filter(id => !receipts.has(id));
    if (!duplicate && (receipts.size >= MAX_RECEIPTS || receipts.size + fresh.length > MAX_RECEIPTS))
      return { ok: false, reason: 'receipt-capacity' };
    // Record receipts even while disabled, without applying any game/queue logic.
    for (const id of fresh) if (receipts.size < MAX_RECEIPTS) receipts.add(id);
    if (duplicate) return { ok: false, duplicate: true, reason: 'duplicate' };
    if (!enabled) return { ok: false, reason: 'disabled' };
    const profile = joinProfileFor(event);
    if (!profile) return { ok: false, reason: 'invalid-profile' };
    const existing = entries.get(profile.username);
    if (existing?.manual && event.test !== true) {
      existing.manual = false;
      existing.profile = mergeCached(existing.profile, profile);
      notify();
    }
    return admit(profile, false);
  }

  function configure(options = {}) {
    if (!options || typeof options !== 'object' || Array.isArray(options)
        || ('enabled' in options && typeof options.enabled !== 'boolean'))
      throw new TypeError('Katılım sırası enabled ayarı boolean olmalı.');
    if (!('enabled' in options) || options.enabled === enabled) return false;
    enabled = options.enabled;
    notify();
    return true;
  }

  function remove(username) {
    if (!entries.delete(usernameOf(username))) return false;
    notify();
    return true;
  }

  function pickPair(random = Math.random) {
    rollover();
    if (!enabled || entries.size < 2) return null;
    const pool = [...entries.values()];
    const first = Math.floor(random() * pool.length);
    const second = Math.floor(random() * (pool.length - 1));
    return [pool[first], pool[second >= first ? second + 1 : second]]
      .map(entry => ({ ...entry.profile }));
  }

  function pickOpponent(username, random = Math.random) {
    rollover();
    const pool = [...entries.values()].filter(entry => entry.profile.username !== usernameOf(username));
    if (!enabled || !pool.length) return null;
    return { ...pool[Math.floor(random() * pool.length)].profile };
  }

  function remember(profile) {
    rollover();
    const username = usernameOf(profile?.username);
    if (!username) return false;
    history.set(username, mergeCached(history.get(username) || { username, nickname: username, avatarUrl: '' }, profile));
    return true;
  }

  function removeMany(usernames) {
    let changed = false;
    for (const username of usernames) changed = entries.delete(usernameOf(username)) || changed;
    if (changed) notify();
    return changed;
  }

  function refreshProfiles(username) {
    rollover();
    const selected = username === undefined ? '' : usernameOf(username);
    if (username !== undefined && !selected) return false;
    let changed = false;
    for (const [key, entry] of entries) {
      if (selected && key !== selected) continue;
      const next = mergeCached(entry.profile, cachedProfile(key, { cacheOnly: true }));
      if (sameProfile(entry.profile, next)) continue;
      entry.profile = next;
      changed = true;
    }
    for (const [key, profile] of history) {
      if (selected && key !== selected) continue;
      const next = mergeCached(profile, cachedProfile(key, {cacheOnly:true}));
      if (!sameProfile(profile, next)) { history.set(key, next); changed = true; }
    }
    if (changed) notify();
    return changed;
  }

  return { snapshot, previousParticipants, remember, receive, addManual, configure, remove, removeMany, pickPair, pickOpponent, refreshProfiles };
}
