'use strict';
const { createHash } = require('node:crypto');
const { readProfile } = require('../runtime/pk-profiles.cjs');
const { mergeSources, portraitIdentity } = require('./portraits.cjs');

const handle = value => {
  const name = typeof value === 'string' ? value.trim().replace(/^@/, '') : '';
  return /^[A-Za-z0-9_.]{1,64}$/.test(name) ? name.toLowerCase() : '';
};
const MAX_PROFILES = 512;
const present = value => value != null && value !== '' && value !== '0' && value !== 0;

function candidates(user) {
  const urls = field => {
    const list = field?.urlList ?? field?.url_list ?? field;
    return typeof list === 'string' ? [list] : Array.isArray(list) ? list.slice(0, 8) : [];
  };
  const tiers = [
    [4, [user.avatarLarge, user.avatar_large, user.userDetails?.profilePictureUrls]],
    [3, [user.avatarJpg, user.avatar_jpg, user.avatarMedium, user.avatar_medium]],
    [2, [user.profilePictureUrl, user.profilePictureUrls, user.profile_picture_url, user.bestPortraitUrl]],
    [1, [user.avatarThumb, user.avatar_thumb, user.avatarUrl, user.avatar_url, user.avatar]]
  ];
  return mergeSources(tiers.flatMap(([rank, fields]) => fields.flatMap(urls).map(url => ({ url, rank }))));
}

function readSender(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
  const user = payload.user ?? payload.userInfo ?? payload;
  if (!user || typeof user !== 'object' || Array.isArray(user)) return null;
  const sdkHandles = [user.uniqueId, user.unique_id, user.displayId, user.display_id].filter(present);
  const handles = (sdkHandles.length ? sdkHandles : [user.username]).filter(present).map(handle);
  const username = handles[0] || '';
  if (handles.some(name => !name || name !== username)) return null;

  // A flat packet's generic id can identify the event. Only explicit user ID
  // fields are sender claims outside the SDK's nested User object.
  const idFields = [user.userId, user.userIdStr, user.user_id, user.user_id_str];
  const outerIds = [payload.userId, payload.userIdStr, payload.user_id, payload.user_id_str, payload.viewerId].filter(present);
  const actor = user === payload ? { ...user, id: undefined, id_str: undefined } : user;
  const profile = readProfile(actor, outerIds[0]);
  if (!profile && [...idFields, actor.id, actor.id_str, ...outerIds].some(present)) return null;
  if (profile && outerIds.some(id => !readProfile(actor, id))) return null;
  const nickname = user.nickname || user.nickName;
  return { username, userId: profile?.id || '', nickname: typeof nickname === 'string' ? nickname.slice(0, 128) : '', sources: candidates(user) };
}

function createSenderProfiles(onPortrait, { isTracked = () => false } = {}) {
  const people = new Map(), aliases = new Map();
  function clear() { people.clear(); aliases.clear(); }
  function remember(key, row) {
    people.delete(key); people.set(key, row);
    if (people.size > MAX_PROFILES) {
      // Audience chatter cannot evict an accepted helper/waiting owner's
      // verified identity and thumbnail candidates.
      const victim = [...people.keys()].find(candidate => !isTracked(candidate));
      if (victim) {
        const removed = people.get(victim); people.delete(victim);
        if (removed.username && aliases.get(removed.username) === removed.userId) aliases.delete(removed.username);
      }
    }
  }
  function resolve(payload, room) {
    const sender = readSender(payload);
    if (!sender) return null;
    const { username, userId, nickname, sources } = sender;
    const alias = aliases.get(username);
    if (!userId && alias === null) return null; // Same handle appeared with two verified IDs.
    const id = userId || alias;
    if (!id && !username) return null;
    const key = createHash('sha256').update(JSON.stringify(['carrot-live-portrait-v1', room, id || ['name', username]])).digest('hex');
    const old = people.get(key);
    const incomingIdentity = sources.map(source => portraitIdentity(source.url)).find(Boolean);
    const oldIdentity = old?.sources.map(source => portraitIdentity(source.url)).find(Boolean);
    const previous = incomingIdentity && oldIdentity && incomingIdentity !== oldIdentity ? [] : old?.sources || [];
    const row = { username: username || old?.username || '', userId: id || '', nickname: nickname || old?.nickname || '',
      sources: mergeSources([...sources, ...previous]) };
    if (userId) {
      if (old?.username && username && old.username !== username && aliases.has(old.username)) aliases.set(old.username, null);
      remember(key, row);
      if (username && people.has(key) && (alias !== undefined || aliases.size < MAX_PROFILES))
        aliases.set(username, alias === undefined || alias === id ? id : null);
      if (row.sources.length) onPortrait(key, row.sources);
    } else if (!id) {
      // Some shared owners emit a real SDK handle without a numeric ID. Keep
      // its small and large candidates together instead of downloading only
      // the large URL. Sparse aliases of verified IDs still cannot overwrite.
      remember(key, row);
      if (row.sources.length) onPortrait(key, row.sources);
    }
    if (!row.username) return null;
    // Handle-only packets may reuse an established profile, but cannot replace
    // a verified profile's name or image with unverified packet attributes.
    const portrait = userId || !id ? row : old;
    return { username: row.username, nickname: portrait?.nickname || nickname || row.username,
      userId: id || '', portraitKey: key, avatarUrl: portrait?.sources[0]?.url || '', avatarRank: portrait?.sources[0]?.rank || 0 };
  }
  return { clear, resolve, sources: key => people.get(key)?.sources || [] };
}

module.exports = { createSenderProfiles, handle };
