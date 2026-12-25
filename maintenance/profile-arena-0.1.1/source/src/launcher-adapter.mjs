import { createChatVotes } from './chat-votes.mjs';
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
  const values = event?.eventId?.startsWith?.('combo:') ? [event.eventId] : [
    event?.eventId, event?.eventID, event?.id, event?.msgId, event?.msg_id,
    event?.common?.msgId, event?.common?.msg_id,
    ...(Array.isArray(event?.eventAliases) ? event.eventAliases : []),
  ];
  const ids = [...new Set(values.filter(value => typeof value === 'string' || typeof value === 'bigint'
    || Number.isSafeInteger(value)).map(value => String(value).trim()).filter(value => value && value.length <= 200))];
  if (!ids.length && Number(event?.giftType) === 1 && [true,1,'1','true'].includes(event?.repeatEnd) && event?.groupId) {
    const group = 'combo:'+JSON.stringify([event.username||event.user?.uniqueId,event.giftId,String(event.groupId)]);
    if(group.length<=200)ids.push(group);
  }
  return ids;
}

// Native streaks carry a cumulative count. Transform each new increment into
// one anonymous score event; the closing packet often repeats the same count.
function acceptGiftIncrement(event, streaks, roomId, processedEventIds) {
  if (event?.isDelta === true) return event;
  const type = Number(event?.giftType ?? event?.gift?.type ?? event?.gift?.giftType ?? event?.giftDetails?.giftType);
  const group = String(event?.groupId ?? event?.group_id ?? event?.comboId ?? event?.streakId ?? '');
  const sender = event?.user?.userId ?? event?.user?.uniqueId ?? event?.userId ?? event?.uniqueId ?? event?.username;
  const id = event?.giftId ?? event?.gift_id ?? event?.gift?.id;
  const count = Number(event?.repeatCount ?? event?.count);
  if (type !== 1 || !group || group === '0' || !sender || !id || !Number.isSafeInteger(count) || count < 1) return event;
  // Keep native aliases even for a repeated closing packet. Delta replays use
  // these receipts; cumulative growth still uses its count-specific combo ID.
  for (const eventId of giftIds(event)) processedEventIds.add(eventId);
  const key = createHash('sha256').update(JSON.stringify([roomId || '', String(sender), String(id), group])).digest('hex');
  const previous = streaks.get(key) || 0;
  if (count <= previous) return null;
  streaks.delete(key);
  streaks.set(key, count);
  if (streaks.size > 10000) streaks.delete(streaks.keys().next().value);
  const total = Number(event.coins ?? event.totalCoins ?? event.valueCoins);
  return { ...event, isDelta: true, repeatCount: count - previous, eventId: `combo:${key}:${count}`,
    coins: total > 0 ? Math.round(total * (count - previous) / count) : undefined,
    totalCoins: undefined, valueCoins: undefined };
}

function giftProfile(event) {
  const raw = event?.profile ?? event?.user ?? event;
  const username = normalizeUsername(raw?.username ?? raw?.uniqueId ?? raw?.displayId ?? event?.username);
  if (!username) return null;
  return {
    username,
    nickname: raw?.nickname ?? raw?.nickName ?? event?.nickname ?? username,
    avatarUrl: raw?.avatarUrl || raw?.avatarLarger || raw?.avatarLarge || raw?.profilePictureUrl
      || raw?.profilePicture || raw?.avatar || event?.avatarUrl || event?.avatar || '',
  };
}

// Only the accepted chat actor may supply this transient avatar, never a donor.
function chatVoterProfile(event, username) {
  let avatarUrl = '', avatarFallbackUrl = '';
  for (const raw of [event?.profile, event?.user, event]) {
    if (!raw || typeof raw !== 'object') continue;
    const name = normalizeUsername(raw.username ?? raw.uniqueId ?? raw.displayId);
    if (name && name !== username) continue;
    const avatar = raw.avatarUrl || raw.avatarThumb || raw.profilePictureUrl
      || raw.profilePicture || raw.avatar || raw.avatarLarger || raw.avatarLarge;
    if (!avatarUrl && typeof avatar === 'string') avatarUrl = avatar;
    if (!avatarFallbackUrl && typeof raw.avatarFallbackUrl === 'string') avatarFallbackUrl = raw.avatarFallbackUrl;
  }
  return {username, avatarUrl, avatarFallbackUrl};
}

export function mergeProfile(previous, next) {
  const username = next.username;
  const avatar = next.avatarUrl;
  // The launcher emits v=0 before the shared cache has any image bytes.
  const pending = /^(?:\.?\/)api\/portrait\?(?:[^#]*&)?v=0(?:[&#]|$)/.test(avatar || '');
  const identity = avatar && !pending && typeof next.avatarIdentity === 'string' ? next.avatarIdentity : '';
  const changed = previous?.username === username && identity && previous.avatarIdentity && previous.avatarIdentity !== identity;
  const keepOriginal = previous?.username === username && previous.avatarWidth >= 512
    && avatar && !changed && (!(next.avatarWidth >= 512)
      || (identity && identity === previous.avatarIdentity && next.avatarWidth < previous.avatarWidth));
  const useNext = avatar && !keepOriginal && (!pending || !previous?.avatarUrl);
  const width = useNext ? next.avatarWidth : previous?.avatarWidth;
  const merged = {
    ...previous, ...next,
    nickname: next.nickname && next.nickname !== username ? next.nickname : previous?.nickname || username,
    avatarUrl: useNext ? avatar : previous?.avatarUrl || '',
    ...(Number.isFinite(width) ? {avatarWidth:width} : {}),
  };
  if (useNext && identity) merged.avatarIdentity = identity;
  else if (previous?.avatarIdentity) merged.avatarIdentity = previous.avatarIdentity;
  else delete merged.avatarIdentity;
  if (changed && !next.avatarFallbackUrl) delete merged.avatarFallbackUrl;
  return merged;
}

function readSharedProfile(getProfile, username, fallback, options) {
  try {
    const cached = getProfile?.(username, options);
    if (cached && typeof cached === 'object') return mergeProfile(fallback, { ...cached, username });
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
  voteConfig,
  combinedScoring = true,
  processedEventIds,
  giftStreaks = new Map(),
  onChange = () => {},
  now = Date.now,
} = {}) {
  const ownerUsername = normalizeUsername(channel);
  if (!ownerUsername) throw new TypeError('A normalized TikTok channel owner is required.');
  if (typeof subscribe !== 'function') throw new TypeError('A shared-session event subscription is required.');

  let state = createDuelState({ owner: { username: ownerUsername }, giftConfig, processedEventIds });
  const voting = true;
  const arenaVotes = config => ({ ...config, leftKeyword:'1', rightKeyword:'2', pointsPerVote:1 });
  const votes = createChatVotes(arenaVotes(voteConfig || {}));
  let roundId = 0;
  let postArena = { roundId, startedAt: null, impact: null };
  let impactSequence = 0;
  const impact = (side, voter) => {
    if (voting && state.phase === 'running' && ['left','right'].includes(side))
      postArena = { ...postArena, impact: { sequence: ++impactSequence, side, at: now(), voter } };
  };
  state.independentBars = false;
  state.combinedScoring = true;
  const snapshotOf = () => ({...publicSnapshot(state, now()), ...(voting ? {
    voting:votes.snapshot(), postArena:{...postArena, impact:postArena.impact && {
      ...postArena.impact, voter:{...postArena.impact.voter},
    }},
  } : {})});
  let closed = false;
  let lastProfileRefresh = 0;
  let lastSelectedSourceRefresh = now();
  let lastMissingPhotoRefresh = now();
  const portraitVersions = new Map();
  const listeners = new Set();
  const receipts = { gifts:0, accepted:0, lastReason:'', chats:0, acceptedVotes:0, lastVoteReason:'' };
  const participants = new Map();
  const notify = () => {
    if (closed) return;
    const snapshot = snapshotOf();
    for (const listener of listeners) listener(snapshot);
    onChange(snapshot);
  };

  const playerProfile = (name, fallback, options) => {
    const result = readSharedProfile(getProfile, name, fallback, options);
    if (!result?.avatarIdentity) return result;
    const version = portraitVersions.get(name);
    if (version?.retired.has(result.avatarIdentity)) return mergeProfile(result, version.current);
    if (version && version.current.avatarIdentity !== result.avatarIdentity) {
      version.retired.add(version.current.avatarIdentity);
      if (version.retired.size > 8) version.retired.delete(version.retired.values().next().value);
    }
    portraitVersions.delete(name);
    portraitVersions.set(name, { current: result, retired: version?.retired || new Set() });
    if (portraitVersions.size > 512) portraitVersions.delete(portraitVersions.keys().next().value);
    return result;
  };
  const owner = playerProfile(ownerUsername, { username: ownerUsername });
  setOwner(state, owner);

  function resolvePlayerProfile(profile) {
    if (profile == null) return null;
    const username = normalizeUsername(profile.username ?? profile.uniqueId ?? profile.id);
    const selected = [state.owner, state.opponent].find(player => player?.username === username);
    const known = state.arena.giftSenders.get(username)?.profile || state.arena.previousParticipants.get(username);
    const observed = mergeProfile(selected, { ...known, ...participants.get(username), username });
    // Start requests carry identity only. Keep the selected/event portrait until
    // the launcher's shared cache has real bytes, including after row eviction.
    return playerProfile(username, mergeProfile(observed, { ...profile, username }),
      { selectedPortrait:true, matchPortrait:true });
  }

  function updateObservedProfile(profile) {
    if (!profile) return false;
    const selected = [state.owner, state.opponent].find(player => player?.username === profile.username);
    if (!selected) return false;
    const cached = playerProfile(profile.username, mergeProfile(selected, profile), {cacheOnly:true});
    if (selected.nickname === cached.nickname && selected.avatarUrl === cached.avatarUrl
        && selected.avatarWidth === cached.avatarWidth && selected.avatarFallbackUrl === cached.avatarFallbackUrl
        && selected.avatarIdentity === cached.avatarIdentity) return false;
    return selected === state.owner ? setOwner(state, cached) : setOpponent(state, cached);
  }

  function receive(typeOrEvent, maybeEvent, metadata) {
    if (closed) return { ok: false, reason: 'Denetleyici kapalı.' };
    const rawType = typeof typeOrEvent === 'string' ? typeOrEvent : typeOrEvent?.type;
    const type = rawType === 'comment' ? 'chat' : rawType;
    const event = typeof typeOrEvent === 'string' ? maybeEvent : typeOrEvent;
    const profileOnly = type !== 'gift' && !(type === 'chat' && votes.sideFor(event));
    const profile = profileOnly ? giftProfile(event) : null;
    const profileChanged = updateObservedProfile(profile);
    if (voting && type === 'chat') {
      const ended = tick(state, now());
      receipts.chats++;
      const result = votes.receive(event, {phase:state.phase,roundId});
      receipts.lastVoteReason=result.ok?'':result.reason;
      if(result.ok)receipts.acceptedVotes++;
      if (result.ok) {
        state.postScores = {...votes.snapshot().points}; state.revision++;
        impact(result.side, chatVoterProfile(event, result.username));
      }
      if (result.ok || ended || profileChanged) notify();
      if (result.ok && getProfile) {
        const cue = postArena.impact;
        // Publish the point first. A cache read/portrait completion only replaces
        // this cue's avatar; it cannot award another point or emit another cue.
        queueMicrotask(async () => {
          try {
            if (closed || postArena.impact !== cue || now() - cue.at >= 1200) return;
            const cached = await getProfile(result.username, {cacheOnly:true});
            if (!cached || closed || postArena.impact !== cue || state.phase !== 'running'
                || now() - cue.at >= 1200) return;
            const voter = chatVoterProfile({profile:mergeProfile(cue.voter,
              chatVoterProfile({profile:cached}, result.username))}, result.username);
            if (JSON.stringify(voter) === JSON.stringify(cue.voter)) return;
            postArena = {...postArena, impact:{...cue, voter}};
            notify();
          } catch { /* The point and fallback bubble already exist. */ }
        });
      }
      return result;
    }
    if (type !== 'gift') {
      if (profileChanged) notify();
      return { ok: false, reason: 'Hediye dışı olay.' };
    }

    const scoringGift = voting ? acceptGiftIncrement(event, giftStreaks, metadata?.roomId, state.processedEventIds) : event;
    receipts.gifts++;
    if (!scoringGift) return { ok: false, duplicate: true, reason: 'Hediye serisi artmadı.' };
    const eventIds = giftIds(scoringGift);
    if (!eventIds.length) { receipts.lastReason='Hediye olay kimliği alınamadı.'; return { ok: false, reason: receipts.lastReason }; }
    const phaseBeforeGift = state.phase;
    const revisionBeforeGift = state.revision;
    const sender = giftProfile(scoringGift);
    const senderProfile = sender && playerProfile(sender.username,
      mergeProfile(state.arena.giftSenders.get(sender.username)?.profile, sender), {cacheOnly:true});
    const result = applyGift(state, { ...scoringGift, eventIds, senderProfile }, now());
    // Gifts belong to the score bar; only accepted chat votes animate profiles.
    if(result.ok)receipts.accepted++;receipts.lastReason=result.ok?'Puan eklendi.':result.reason;
    if (result.ok || state.phase !== phaseBeforeGift || state.revision !== revisionBeforeGift || profileChanged) notify();
    return result;
  }

  const unsubscribe = subscribe(receive);
  return {
    snapshot: snapshotOf,
    diagnostics: () => ({...receipts}),
    participants: () => [...participants.values()],
    choosePlayer(side, profile) {
      const wasFinished = state.phase === 'finished';
      const cached = resolvePlayerProfile(profile);
      const result = selectPlayer(state, side, cached);
      if (result && wasFinished && state.phase === 'idle' && voting) {
        votes.resetRound(++roundId);
        postArena = { roundId, startedAt:null, impact:null };
      }
      if (result) notify();
      return result;
    },
    choosePlayers(left, right) {
      if (!['idle','finished'].includes(state.phase)) return false;
      const l = normalizeUsername(left?.username), r = normalizeUsername(right?.username);
      if (!l || !r || l === r) return false;
      const leftProfile = resolvePlayerProfile(left), rightProfile = resolvePlayerProfile(right);
      if (state.phase === 'finished') {
        resetRound(state);
        if (voting) votes.resetRound(++roundId);
        postArena = { roundId, startedAt:null, impact:null };
      }
      setOwner(state, leftProfile);
      const result = setOpponent(state, rightProfile);
      if (result) notify();
      return result;
    },
    subscribe(listener) {
      if (typeof listener !== 'function') throw new TypeError('A snapshot listener is required.');
      listeners.add(listener);
      listener(snapshotOf());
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
    configureVoting(config) {
      if (!voting) return {ok:false,reason:'Sohbet oylaması kapalı.'};
      try { votes.configure(arenaVotes(config)); notify(); return {ok:true,config:votes.snapshot().config}; }
      catch(error){return {ok:false,reason:error.message};}
    },
    configureGifts(config) {
      const result = setGiftConfig(state, config);
      if (result) notify();
      return result;
    },
    start(durationSeconds) {
      if (state.combinedScoring && (!state.owner || !state.opponent))
        return { ok:false, reason:'Başlamak için iki farklı profil seçin.' };
      const result = startRound(state, { durationSeconds, now: now() });
      if (result.ok) {
        if(voting) {
          votes.resetRound(++roundId);
          postArena = { roundId, startedAt:now(), impact:null };
        }
        notify();
      }
      return result;
    },
    pause() {
      const result = pauseRound(state, now());
      if (result) notify();
      return result;
    },
    reset() {
      resetRound(state);
      if(voting)votes.resetRound(++roundId);
      postArena = { roundId, startedAt:null, impact:null };
      notify();
    },
    resetTimer(durationSeconds) {
      const result=resetTimer(state,{durationSeconds,now:now()});
      notify();
      return result;
    },
    nextRound() {
      const result = advanceWinner(state);
      if (result) {
        if(voting)votes.resetRound(++roundId);
        postArena = { roundId, startedAt:null, impact:null };
        notify();
      }
      return result;
    },
    tick({refreshPortraits = false} = {}) {
      const ended = tick(state, now());
      let refreshed = false;
      if(refreshPortraits || now()-lastProfileRefresh>=1000){
        lastProfileRefresh=now();
        const refreshSource = now()-lastSelectedSourceRefresh>=60000;
        if(refreshSource)lastSelectedSourceRefresh=now();
        const retryMissing = now()-lastMissingPhotoRefresh>=10000;
        if(retryMissing)lastMissingPhotoRefresh=now();
        for(const profile of [state.owner,state.opponent].filter(Boolean)){
          const options = refreshSource || retryMissing && profile.avatarWidth < 512
            ? { forceRefresh: true, selectedPortrait: true, matchPortrait: true }
            : { cacheOnly: true };
          const cached = playerProfile(profile.username, profile, options);
          if(cached.avatarUrl!==profile.avatarUrl||cached.nickname!==profile.nickname||cached.avatarWidth!==profile.avatarWidth||
             cached.avatarFallbackUrl!==profile.avatarFallbackUrl||cached.avatarIdentity!==profile.avatarIdentity){
            if(profile===state.owner)setOwner(state,cached);else setOpponent(state,cached);refreshed=true;
          }
        }
        // All views use the same shared cache; a donor/winner thumbnail may upgrade
        // to real HD without another gift, selection or LIVE connection.
        for (const ledger of [state.arena.winners, state.arena.donors.left, state.arena.donors.right, state.arena.giftSenders]) {
          for (const row of ledger.values()) {
            const cached = playerProfile(row.profile.username, row.profile, {cacheOnly:true});
            if (JSON.stringify(cached) !== JSON.stringify(row.profile)) {
              row.profile = cached;
              refreshed = true;
            }
          }
        }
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
