import { createPortraitWarmer } from './portrait-warmup.mjs';
import { createHash } from 'node:crypto';
import {
  applyGift,
  advanceWinner,
  createDuelState,
  normalizeUsername,
  pauseRound,
  publicSnapshot,
  resetRound,
  resetTimer,
  setOpponent,
  setGiftConfig,
  setOwner,
  selectPlayer,
  startRound,
  tick,
} from './core.mjs';

function giftIds(event) {
  const values = event?.isDelta === true ? [event.eventId ?? event.msgId ?? event.id]
    : [event?.eventId, event?.msgId, event?.msg_id, event?.common?.msgId,
      event?.common?.msg_id, ...(Array.isArray(event?.eventAliases) ? event.eventAliases : [])];
  if (!values.some(value => value != null && value !== '')) values.push(event?.id);
  return [...new Set(values.map(value => String(value ?? '').trim())
    .filter(value => value && value !== '0' && value.length <= 200))];
}

// Shared-session deltas already carry units. Native streak packets carry a
// cumulative count, which may be repeated on completion or reconnect.
function acceptGiftIncrement(event, streaks, metadata) {
  if (!event || event.isDelta === true) return event;
  if (metadata?.isDelta === true) return { ...event, isDelta: true };
  const gift = event.gift || {};
  const type = event.giftType ?? event.gift_type ?? gift.type ?? gift.giftType
    ?? event.giftDetails?.giftType ?? event.extendedGiftInfo?.giftType;
  const group = [event.groupId, event.group_id, event.comboId, event.combo_id, event.streakId]
    .map(value => String(value ?? '').trim()).find(value => value && value !== '0');
  const sender = event.userIdStr || event.userId || event.user?.userId || event.user?.id
    || event.user?.uniqueId || event.uniqueId || event.username;
  const giftId = event.giftId ?? event.gift_id ?? gift.id ?? gift.giftId;
  const count = Number(event.repeatCount ?? event.repeat_count ?? gift.repeat_count ?? event.count ?? 1);
  if ((type != null && Number(type) !== 1) || !group || !sender || !giftId
      || !Number.isSafeInteger(count) || count < 1) return event;

  const room = metadata?.roomId ?? event.roomId ?? event.room_id ?? event.common?.roomId ?? '';
  const key = createHash('sha256').update(JSON.stringify([String(room), String(sender), String(giftId), group])).digest('hex');
  const previous = streaks.get(key) || 0;
  if (count <= previous || (!previous && streaks.size >= 50_000)) return null;
  streaks.set(key, count);

  const repeatCount = count - previous;
  const total = Number(event.coins ?? event.totalCoins ?? event.valueCoins);
  return {
    ...event,
    isDelta: true,
    repeatCount,
    eventId: `combo:${key}:${count}`,
    coins: total > 0 ? Math.round(total * repeatCount / count) : undefined,
    totalCoins: undefined,
    valueCoins: undefined,
  };
}

function giftProfile(event) {
  const raw = event?.profile ?? event?.user ?? event;
  const username = normalizeUsername(raw?.username ?? raw?.uniqueId ?? raw?.displayId ?? event?.username);
  if (!username) return null;
  const photoUrl = value => {
    const urls = value?.urlList ?? value?.url_list ?? value;
    return (Array.isArray(urls) ? urls : [urls]).find(url => typeof url === 'string' && url);
  };
  const thumb = photoUrl(raw?.avatarThumb ?? raw?.avatar_thumb ?? event?.avatarThumb);
  const avatarUrl = raw?.avatarUrl || photoUrl(raw?.avatarLarger ?? raw?.avatarLarge)
    || photoUrl(raw?.profilePictureUrl ?? raw?.profilePicture ?? raw?.avatar)
    || event?.avatarUrl || event?.avatar || thumb || '';
  return {
    username,
    nickname: raw?.nickname ?? raw?.nickName ?? event?.nickname ?? username,
    avatarUrl,
    ...(avatarUrl === raw?.avatarUrl && Number.isFinite(raw?.avatarWidth) ? { avatarWidth: raw.avatarWidth } : {}),
    ...(thumb && thumb !== avatarUrl ? { avatarFallbackUrl: thumb } : {}),
  };
}

export function mergeProfile(previous, next) {
  const username = next.username;
  const old = previous?.username === username ? previous : null;
  const usable = url => typeof url === 'string' && url && !/[?&]v=0(?:[&#]|$)/.test(url);
  const identity = usable(next.avatarUrl) && typeof next.avatarIdentity === 'string' ? next.avatarIdentity : '';
  const changed = Boolean(identity && old?.avatarIdentity && old.avatarIdentity !== identity);
  const oldWidth = old?.avatarWidth || 0;
  const nextWidth = next.avatarWidth || 0;
  const useNext = usable(next.avatarUrl) && (changed || !usable(old?.avatarUrl) || oldWidth < 512 || nextWidth >= oldWidth);
  const avatarUrl = (useNext ? next.avatarUrl : old?.avatarUrl) || '';
  const avatarWidth = next.avatarUrl === old?.avatarUrl && avatarUrl ? Math.max(oldWidth, nextWidth)
    : useNext ? nextWidth : oldWidth;
  const avatarFallbackUrl = (changed ? [next.avatarFallbackUrl] : [next.avatarFallbackUrl, old?.avatarFallbackUrl, useNext ? old?.avatarUrl : next.avatarUrl])
    .find(url => usable(url) && url !== avatarUrl);
  return {
    ...old, ...next, username,
    nickname: next.nickname && next.nickname !== username ? next.nickname : old?.nickname || username,
    avatarUrl, avatarWidth, avatarFallbackUrl,
    avatarIdentity: (useNext && identity) || old?.avatarIdentity || undefined,
  };
}

const matchPortrait = { selectedPortrait: true, matchPortrait: true };

function readSharedProfile(getProfile, username, fallback, options = matchPortrait) {
  try {
    const cached = getProfile?.(username, options);
    if (cached && typeof cached.then === 'function') {
      Promise.resolve(cached).catch(() => {});
    } else if (cached && typeof cached === 'object'
        && (!cached.username || normalizeUsername(cached.username) === username)) {
      return mergeProfile(fallback, { ...cached, username });
    }
  } catch {}
  return fallback;
}

/**
 * Adapts the launcher's already-owned live session and portrait cache to this game.
 * `subscribe` must attach to the shared event feed; this module never opens a connection.
 */
export function createProfileDuelController({
  channel,
  subscribe,
  getProfile,
  giftConfig,
  processedEventIds,
  giftStreaks = new Map(),
  onChange = () => {},
  now = Date.now,
} = {}) {
  const ownerUsername = normalizeUsername(channel);
  if (!ownerUsername) throw new TypeError('A normalized TikTok channel owner is required.');
  if (typeof subscribe !== 'function') throw new TypeError('A shared-session event subscription is required.');

  let state = createDuelState({ owner: { username: ownerUsername }, giftConfig, processedEventIds });
  let closed = false;
  let lastProfileRefresh = 0;
  const listeners = new Set();
  const receipts = { gifts:0, accepted:0, lastReason:'' };
  const participants = new Map();
  const portraitWarmer = createPortraitWarmer(getProfile);
  const notify = () => {
    if (closed) return;
    const snapshot = publicSnapshot(state, now());
    for (const listener of listeners) listener(snapshot);
    onChange(snapshot);
  };

  const portraitVersions = new Map();
  function playerProfile(username, fallback, options) {
    const current = readSharedProfile(getProfile, username, fallback, options);
    if (!current?.avatarIdentity) return current;
    const history = portraitVersions.get(username);
    if (history?.retired.has(current.avatarIdentity)) return mergeProfile(current, history.current);
    const retired = history?.retired || new Set();
    if (history && history.current.avatarIdentity !== current.avatarIdentity) {
      retired.add(history.current.avatarIdentity);
      if (retired.size > 8) retired.delete(retired.values().next().value);
    }
    portraitVersions.delete(username);
    portraitVersions.set(username, { current, retired });
    if (portraitVersions.size > 256) portraitVersions.delete(portraitVersions.keys().next().value);
    return current;
  }

  const owner = playerProfile(ownerUsername, { username: ownerUsername });
  setOwner(state, owner);

  function resolvePlayerProfile(profile) {
    if (profile == null) return null;
    const username = normalizeUsername(profile.username ?? profile.uniqueId ?? profile.id);
    const selected = [state.owner, state.opponent].find(player => player?.username === username);
    const observed = mergeProfile(selected, { ...participants.get(username), username });
    // Start requests carry identity only. Keep the selected/event portrait until
    // the launcher's shared cache has real bytes, including after row eviction.
    return playerProfile(username, mergeProfile(observed, { ...profile, username }));
  }

  function updateObservedProfile(profile) {
    if (!profile) return;
    const selected = [state.owner, state.opponent].find(player => player?.username === profile.username);
    if (!selected) return;
    const cached = playerProfile(profile.username, mergeProfile(selected, profile), { cacheOnly: true });
    if (selected === state.owner) setOwner(state, cached);
    else setOpponent(state, cached);
  }

  function refreshSelectedProfiles(username) {
    if (closed) return false;
    const requested = username == null ? null : normalizeUsername(username);
    let refreshed = false;
    for (const profile of [state.owner, state.opponent].filter(Boolean)) {
      if (requested !== null && profile.username !== requested) continue;
      const cached = playerProfile(profile.username, profile, {
        ...matchPortrait, ...(requested !== null ? {cacheOnly: true} : {}),
      });
      if (cached.avatarUrl !== profile.avatarUrl || cached.nickname !== profile.nickname
          || (cached.avatarWidth || 0) !== (profile.avatarWidth || 0)
          || cached.avatarIdentity !== profile.avatarIdentity
          || (cached.avatarFallbackUrl || '') !== (profile.avatarFallbackUrl || '')) {
        if (profile === state.owner) setOwner(state, cached);
        else setOpponent(state, cached);
        refreshed = true;
      }
    }
    return refreshed;
  }

  function receive(typeOrEvent, maybeEvent, metadata) {
    if (closed) return { ok: false, reason: 'Denetleyici kapalı.' };
    const sourceType = typeof typeOrEvent === 'string' ? typeOrEvent : typeOrEvent?.type;
    const progress = sourceType === 'forza-gift-progress';
    const type = progress ? 'gift' : sourceType;
    const payload = typeof typeOrEvent === 'string' ? maybeEvent : typeOrEvent;
    // The Launcher already exposes unfinished streaks on its shared progress feed.
    const event = progress ? { ...payload, giftType: 1 } : payload;
    const profile = progress ? null : giftProfile(event);
    if (profile && ['chat', 'like', 'gift', 'member', 'follow', 'share', 'subscribe'].includes(type)) {
      const old = participants.get(profile.username) || {};
      participants.set(profile.username, { ...mergeProfile(old, profile),
        observed: true, gifted: old.gifted || type === 'gift',
        commented: old.commented || type === 'chat',
        totalLikes: (old.totalLikes || 0) + (type === 'like' ? Math.max(1, Number(event.likeCount || event.count) || 1) : 0),
        coins: (old.coins || 0) + (type === 'gift' ? Math.max(0, Number(event.coins) || 0) : 0) });
      if ((type === 'chat' && !old.commented) || type === 'gift' && !old.gifted)
        portraitWarmer.observe(participants.get(profile.username));
      while (participants.size > 5000) participants.delete(participants.keys().next().value);
    }
    if (type !== 'gift') {
      updateObservedProfile(profile);
      notify();
      return { ok: false, reason: 'Hediye dışı olay.' };
    }

    const scoringGift = acceptGiftIncrement(event, giftStreaks, metadata);
    receipts.gifts++;
    if (!scoringGift) return { ok: false, duplicate: true, reason: 'Hediye serisi artmadı.' };
    const eventIds = giftIds(scoringGift);
    if (!eventIds.length) { receipts.lastReason='Hediye olay kimliği alınamadı.'; return { ok: false, reason: receipts.lastReason }; }
    const result = applyGift(state, { ...scoringGift, eventIds }, now());
    updateObservedProfile(profile);
    if(result.ok)receipts.accepted++;receipts.lastReason=result.ok?'Puan eklendi.':result.reason;
    if (result.ok || result.reason === 'Tur etkin değil.') notify();
    return result;
  }

  const unsubscribe = subscribe(receive);
  return {
    snapshot: () => publicSnapshot(state, now()),
    diagnostics: () => ({...receipts}),
    participants: () => [...participants.values()],
    refreshProfiles(username) {
      const refreshed = refreshSelectedProfiles(username);
      if (refreshed) notify();
      return refreshed;
    },
    choosePlayer(side, profile) {
      const cached = resolvePlayerProfile(profile);
      const result = selectPlayer(state, side, cached);
      if (result) notify();
      return result;
    },
    choosePlayers(left, right) {
      if (state.phase !== 'idle') return false;
      const l = normalizeUsername(left?.username), r = normalizeUsername(right?.username);
      if (!l || !r || l === r) return false;
      const leftProfile = resolvePlayerProfile(left), rightProfile = resolvePlayerProfile(right);
      setOwner(state, leftProfile);
      const result = setOpponent(state, rightProfile);
      if (result) notify();
      return result;
    },
    subscribe(listener) {
      if (typeof listener !== 'function') throw new TypeError('A snapshot listener is required.');
      listeners.add(listener);
      listener(publicSnapshot(state, now()));
      return () => listeners.delete(listener);
    },
    updateOwnerProfile(profile) {
      if (normalizeUsername(profile?.username ?? profile?.uniqueId ?? profile?.id) !== state.owner?.username) return false;
      const cached = resolvePlayerProfile(profile);
      const result = setOwner(state, cached);
      if (result) notify();
      return result;
    },
    chooseOpponent(profile) {
      const cached = resolvePlayerProfile(profile);
      const result = setOpponent(state, cached);
      if (result) notify();
      return result;
    },
    configureGifts(config) {
      const result = setGiftConfig(state, config);
      if (result) notify();
      return result;
    },
    start(durationSeconds) {
      const result = startRound(state, { durationSeconds, now: now() });
      if (result.ok) notify();
      return result;
    },
    pause() {
      const result = pauseRound(state, now());
      if (result) notify();
      return result;
    },
    reset() {
      resetRound(state);
      notify();
    },
    resetTimer(durationSeconds) {
      const result=resetTimer(state,{durationSeconds,now:now()});
      notify();
      return result;
    },
    nextRound() {
      const result = advanceWinner(state);
      if (result) notify();
      return result;
    },
    tick() {
      const ended = tick(state, now());
      let refreshed = false;
      if(now()-lastProfileRefresh>=1000){
        lastProfileRefresh=now();
        refreshed = refreshSelectedProfiles();
      }
      if (ended || refreshed) notify();
      return ended;
    },
    close() {
      if (closed) return;
      closed = true;
      if (typeof unsubscribe === 'function') unsubscribe();
      listeners.clear();
    },
  };
}
