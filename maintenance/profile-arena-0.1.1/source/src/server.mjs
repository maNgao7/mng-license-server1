import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createProfileDuelController, mergeProfile } from './launcher-adapter.mjs';
import { normalizePointsPerGift } from './core.mjs';
import { createBroadcast, portraitContentType, versionedPortrait } from './broadcast.mjs';
import { latestStateWriter } from './sse-latest.mjs';
import {describeTournamentGifts,selectTournamentGifts} from './tournament-gift-options.mjs';
import { createJoinQueue } from './join-queue.mjs';
import { createTournamentController, DEFAULT_MATCH_SECONDS, isTournamentCapacity, isTournamentMatchSeconds,
  tournamentRules, mergeTournamentProfile } from './tournament.mjs';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const webRoot = path.join(projectRoot, 'web');
const host = process.env.HOST || '127.0.0.1';
const requestedPort = Number(process.env.PORT || 44235);
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.png':'image/png', '.webp':'image/webp', '.ttf':'font/ttf' };
const csp = "default-src 'self'; img-src 'self' https: data:; font-src 'self' data:; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'";
const activityKey = crypto.randomBytes(32);
const isTournamentVolume = value => Number.isInteger(value) && value >= 0 && value <= 100;
const tournamentViews = ['tournament', 'tournament-gifts', 'tournament-winners', 'tournament-leaders', 'tournament-alltime'];
const CHAMPIONS_LIMIT = 10;
const emptyTournament = { schema: 1, phase: 'lobby', capacity: 16, autoStart: false, advanceWinners: true, matchSeconds: DEFAULT_MATCH_SECONDS, volume: 100, holidayMode: false, loveMode: false, askMode:false,
  paused: false, bracketCount: 0, matchesLeft: 0, entrants: [], nextEntrants: [], rounds: [], eliminated: [], advancing: [],
  winners: [], champions: [], championsEnabled: false, champion: null, rules: tournamentRules };

function rankWins(ledger) {
  return [...ledger.values()].sort((a, b) => b.wins - a.wins || a.profile.username.localeCompare(b.profile.username));
}

function getBaseGiftImage(id) {
  if (id !== '5655' && id !== '5269') return null;
  try { return fs.readFileSync(path.join(webRoot, 'gifts', `${id}.png`)); }
  catch { return null; }
}

function standingsTheme(state) {
  if(state?.tournament?.askMode===true)return {askMode:true};
  return state?.tournament?.holidayMode === true ? { holidayMode: true }
    : state?.tournament?.loveMode === true ? { loveMode: true } : {};
}

export function projectSnapshot(state, view, tournamentWins) {
  if (view === 'queue') return state?.joinQueue || { enabled: true, capacity: 256, entries: [] };
  if (view === 'tournament') {
    const { giftBar, giftConfig, giftsEnabled, rules, currentMatch, alltime, ...arena } = state?.tournament || emptyTournament;
    const { hp, points, ...match } = currentMatch || {};
    return { ...arena, currentMatch: currentMatch ? {
      ...match, lowHealth: Math.min(hp?.left ?? 100, hp?.right ?? 100) <= 25,
    } : null, rules: { shield: rules?.shield } };
  }
  if (view === 'tournament-gifts') {
    const { giftBar, giftConfig, giftsEnabled, currentMatch, phase, paused, matchSeconds, shield, holidayMode, loveMode, askMode } =
      state?.tournament || emptyTournament;
    const { left = 0, right = 0, activity } = giftBar || {};
    const { id, side, giftId, amount, rainUnits } = activity || {};
    const config = describeTournamentGifts(giftConfig);
    const match = currentMatch && {
      hp: { left: giftBar?.hp?.left??100, right: giftBar?.hp?.right??100 },
      points: { left, right },
      startsAt: currentMatch.startsAt,
      countdownRemainingMs: currentMatch.countdownRemainingMs,
      remainingMs: currentMatch.remainingMs,
      clockSeconds: currentMatch.clockSeconds,
    };
    return { phase, paused, matchSeconds, match, holidayMode: holidayMode === true, loveMode: loveMode === true, askMode:askMode===true, shieldSide: shield?.side ?? null,
      giftBar: { left, right, hp:giftBar?.hp||{left:100,right:100}, ...(/^\d{1,12}$/.test(giftId || '') && {
      activity: { id, side, giftId, amount, rainUnits, giftImage: '/api/gift-image?id=' + giftId },
    }) }, giftConfig: config, giftsEnabled: giftsEnabled !== false };
  }
  if (view === 'tournament-leaders') {
    const { champions = [], championsEnabled = false } = state?.tournament || emptyTournament;
    return { enabled: championsEnabled, winners: championsEnabled ? champions.slice(0, CHAMPIONS_LIMIT) : [],
      ...standingsTheme(state) };
  }
  if (view === 'tournament-alltime') return { enabled: true, winners: state?.tournament?.alltime || [], ...standingsTheme(state) };
  if (view === 'tournament-winners') {
    const { winners = [], advancing = [], phase = 'lobby', champion = null } = state?.tournament || emptyTournament;
    // A profile can advance without placing in the room's top ten.
    if (tournamentWins?.size > winners.length) {
      const ranked = new Set(winners.map(entry => entry.profile.username));
      const extra = (champion ? [champion] : advancing)
        .filter(profile => !ranked.has(profile.username))
        .map(profile => tournamentWins.get(profile.username))
        .filter(Boolean);
      return { winners: winners.concat(extra), advancing, phase, champion, ...standingsTheme(state) };
    }
    return { winners, advancing, phase, champion, ...standingsTheme(state) };
  }
  if (!state) return state;
  if (view === 'admin') return state;
  const timing={schema:state.schema,phase:state.phase,durationSeconds:state.durationSeconds,remainingMs:state.remainingMs,revision:state.revision,time:state.time};
  if (view === 'winners') return { ...timing, winners: state.arena?.winners || [],
    arena: { winners: state.arena?.winners || [] } };
  if (state.scoreMode === 'combined' && ['bar', 'votes'].includes(view)) {
    const activity = (state.activity || []).map(({ side, eventId, giftId, giftName, giftImage, points, at }) => ({
      side, giftId, giftName, giftImage, points, at,
      eventId: crypto.createHmac('sha256', activityKey).update(String(eventId)).digest('base64url'),
    }));
    return { ...timing, scoreMode: 'combined', scores: state.totalScores, totalScores: state.totalScores, voting: state.voting,
      giftConfig: state.giftConfig, activity,
      arena: { donors: state.arena?.donors || {left:[],right:[]} } };
  }
  if (view === 'bar') {
    const activity = (state.activity || []).map(({ side, eventId, giftId, giftName, giftImage, points, at }) => ({
      side, giftId, giftName, giftImage, points, at,
      eventId: crypto.createHmac('sha256', activityKey).update(String(eventId)).digest('base64url'),
    }));
    return { ...timing, scores: state.scores, giftConfig: state.giftConfig, activity };
  }
  if(view==='votes')return {...timing,voting:state.voting};
  const result = state.phase === 'finished' && state.lastResult?.winner ? state.lastResult : null;
  const arena = state.postArena;
  const cue = arena?.impact;
  // Only accepted chat impact.voter carries a transient avatar. Gifts stay on the bar.
  const postArena = arena && { roundId:arena.roundId, startedAt:arena.startedAt,
    impact:cue ? {sequence:cue.sequence,side:cue.side,at:cue.at,
      ...(cue.voter ? {voter:{username:cue.voter.username,
        avatarUrl:cue.voter.avatarUrl,avatarFallbackUrl:cue.voter.avatarFallbackUrl}} : {}),
    } : null };
  return { ...timing, owner: state.owner, opponent: state.opponent,
    arena: { streaks: { left: state.arena?.streaks?.left || 0, right: state.arena?.streaks?.right || 0 } },
    ...(postArena ? {postArena} : {}),
    participation:{enabled:state.joinQueue?.enabled === true,count:state.joinQueue?.entries?.length || 0,
      entries:(state.joinQueue?.entries || []).map(({profile,joinedAt}) => ({joinedAt,profile:{
        username:profile.username,avatarUrl:profile.avatarUrl,avatarFallbackUrl:profile.avatarFallbackUrl,
        avatarWidth:profile.avatarWidth,avatarIdentity:profile.avatarIdentity,
      }}))},
    ...(result ? {
    lastResult: { winner: result.winner, winnerSide: result.winnerSide, endedAt: result.endedAt },
  } : {}) };
}

function safeJson(res, status, value) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(JSON.stringify(value));
}

async function readJson(req, maxBytes = 64 * 1024) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > maxBytes) throw new Error('İstek gövdesi çok büyük.');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

function validProfile(value) {
  const username = String(value?.username ?? '').trim().replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9_.]{1,64}$/.test(username)) return null;
  const avatarUrl = String(value?.avatarUrl || value?.avatar || '').trim();
  const fallback = typeof value?.avatarFallbackUrl === 'string' ? value.avatarFallbackUrl.trim() : '';
  const safeFallback = /^\.?\/[^/]/.test(fallback) ? fallback : httpsUrl(fallback);
  return {
    username,
    nickname: String(value?.nickname ?? username).trim().slice(0, 80) || username,
    avatarUrl: avatarUrl.startsWith('/') || avatarUrl.startsWith('./') ? avatarUrl : httpsUrl(avatarUrl) || '',
    ...(safeFallback ? { avatarFallbackUrl: safeFallback } : {}),
    ...(Number.isFinite(value?.avatarWidth) ? {avatarWidth:value.avatarWidth} : {}),
    ...(typeof value?.avatarIdentity === 'string' && value.avatarIdentity
      ? {avatarIdentity:value.avatarIdentity.slice(0,128)} : {}),
  };
}

function httpsUrl(value) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

export async function createPreviewServer({ port = requestedPort } = {}) {
  const subscribers = new Map();
  const profiles = new Map();
  let controller = null;
  let controllerUnsubscribe = null;
  let snapshot = null;
  let closing = false;

  function publish(next) {
    snapshot = next;
    const message = `data: ${JSON.stringify(next)}\n\n`;
    for (const [res, view] of subscribers) {
      try { res.write(`data: ${JSON.stringify(projectSnapshot(next, view))}\n\n`); } catch { subscribers.delete(res); }
    }
  }

  function createPreviewBus() {
    const listeners = new Set();
    return {
      subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
      emit(event) { let result; for (const listener of listeners) result = listener(event); return result; },
    };
  }

  let bus = createPreviewBus();
  function replaceController(owner) {
    controllerUnsubscribe?.();
    controller?.close();
    bus = createPreviewBus();
    controller = createProfileDuelController({
      channel: owner.username,
      subscribe: bus.subscribe,
      getProfile: username => profiles.get(username) || null,
      onChange: publish,
    });
    controllerUnsubscribe = controller.subscribe(publish);
    controller.updateOwnerProfile(owner);
  }

  const server = http.createServer(async (req, res) => {
    try {
      if (closing) return safeJson(res, 503, { error: 'Sunucu kapatılıyor.' });
      const expectedHost = `${host}:${server.address()?.port}`;
      if (req.headers.host !== expectedHost && req.headers.host !== `localhost:${server.address()?.port}`) {
        return safeJson(res, 403, { error: 'Yerel bağlantı gerekli.' });
      }
      const origin = req.headers.origin;
      if (origin && origin !== `http://${expectedHost}` && origin !== `http://localhost:${server.address()?.port}`) {
        return safeJson(res, 403, { error: 'Kaynak reddedildi.' });
      }
      const url = new URL(req.url, `http://${expectedHost}`);

      if (req.method === 'GET' && url.pathname === '/api/health') {
        return safeJson(res, 200, { app: 'profile-duel-preview', mode: 'synthetic-preview', sessionOwner: 'launcher-only' });
      }
      if (req.method === 'GET' && url.pathname === '/api/state') {
        return safeJson(res, 200, snapshot || { phase: 'idle', owner: null, opponent: null, scores: { left: 0, right: 0 }, remainingMs: 0 });
      }
      if (req.method === 'GET' && url.pathname === '/api/events') {
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
        res.write(': connected\n\n');
        if (snapshot) res.write(`data: ${JSON.stringify(projectSnapshot(snapshot, url.searchParams.get('view')))}\n\n`);
        subscribers.set(res, url.searchParams.get('view'));
        const heartbeat = setInterval(() => res.write(': ping\n\n'), 15000);
        heartbeat.unref?.();
        req.on('close', () => { clearInterval(heartbeat); subscribers.delete(res); });
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/preview/start') {
        const body = await readJson(req);
        const owner = validProfile(body.owner);
        const opponent = validProfile(body.opponent);
        if (!owner || !opponent || owner.username === opponent.username) return safeJson(res, 400, { error: 'Yayıncı ve farklı rakip profili gerekli.' });
        profiles.set(owner.username, owner);
        profiles.set(opponent.username, opponent);
        replaceController(owner);
        controller.chooseOpponent(opponent);
        const result = controller.start(body.durationSeconds);
        if (!result.ok) return safeJson(res, 409, result);
        return safeJson(res, 200, { result, snapshot: controller.snapshot() });
      }
      if (req.method === 'POST' && url.pathname === '/api/preview/event') {
        const event = await readJson(req);
        if (!controller) return safeJson(res, 409, { error: 'Önce test turunu başlat.' });
        const profile = validProfile(event.profile ?? event.user ?? event);
        if (profile) profiles.set(profile.username, profile);
        const result = bus.emit({ ...event, type: 'gift' });
        return safeJson(res, 200, { accepted: true, result, snapshot: controller.snapshot() });
      }
      if (req.method === 'POST' && url.pathname === '/api/preview/pause') {
        return controller ? safeJson(res, 200, { result: controller.pause(), snapshot: controller.snapshot() }) : safeJson(res, 409, { error: 'Tur henüz başlamadı.' });
      }
      if (req.method === 'POST' && url.pathname === '/api/preview/reset-timer') {
        const body=await readJson(req);
        if(body.durationSeconds!=null&&(!Number.isInteger(body.durationSeconds)||body.durationSeconds<10||body.durationSeconds>3600))return safeJson(res,400,{error:'Süre 10–3600 saniye olmalı.'});
        return controller?safeJson(res,200,{result:controller.resetTimer(body.durationSeconds),snapshot:controller.snapshot()}):safeJson(res,409,{error:'Tur henüz başlamadı.'});
      }
      if (req.method === 'POST' && url.pathname === '/api/preview/reset') {
        controller?.reset();
        return safeJson(res, 200, { snapshot: controller?.snapshot() ?? null });
      }
      if (!['GET', 'HEAD'].includes(req.method)) {
        res.writeHead(405, { Allow: 'GET, HEAD, POST' });
        return res.end();
      }

      const requested = url.pathname === '/' ? 'index.html' : url.pathname === '/widget' ? 'widget.html' : decodeURIComponent(url.pathname.slice(1));
      const file = path.resolve(webRoot, requested);
      const relative = path.relative(webRoot, file);
      if (relative.startsWith('..') || path.isAbsolute(relative)) return safeJson(res, 403, { error: 'Dosya yolu reddedildi.' });
      const stat = await fs.promises.stat(file).catch(() => null);
      if (!stat?.isFile()) return safeJson(res, 404, { error: 'Dosya bulunamadı.' });
      res.writeHead(200, {
        'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
        'Content-Length': stat.size,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': csp,
        'Referrer-Policy': 'no-referrer',
      });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(file).pipe(res);
    } catch (error) {
      if (!res.headersSent) safeJson(res, 400, { error: error.message === 'Unexpected end of JSON input' ? 'Geçerli JSON gerekli.' : 'İstek işlenemedi.' });
      else res.end();
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => { server.removeListener('error', reject); resolve(); });
  });
  const address = server.address();
  const baseUrl = `http://${host}:${address.port}`;
  const tickTimer = setInterval(() => controller?.tick(), 100);
  tickTimer.unref?.();

  return {
    baseUrl,
    server,
    async close() {
      if (closing) return;
      closing = true;
      clearInterval(tickTimer);
      controllerUnsubscribe?.();
      controller?.close();
      for (const res of subscribers.keys()) res.end();
      subscribers.clear();
      server.closeAllConnections?.();
      await new Promise(resolve => server.close(resolve));
    },
  };
}

export async function createLauncherServer({ port = 0, host = '127.0.0.1', channel,
  ownerProfile, subscribeSharedEvents, getCachedProfile = () => null, subscribePortraits = null,
  getPortrait = () => null, getParticipants = () => [], getGiftCatalog = () => [], getGiftImage = getBaseGiftImage,
  getLiveStatus = () => ({ status: 'disconnected', message: 'Yayın bağlantısı bekleniyor.' }),
  standaloneDesktop = false, desktopMode = null, activateLicense = null, connectLive = null, disconnectLive = null, autoSelectOwner = true, getBroadcastURL = null,
  allowSyntheticTest = false, giftConfig = {}, onGiftConfig = () => {}, voteConfig = {enabled:true}, onVoteConfig = () => {},
  alltimeChampions = [], saveAlltimeChampions = () => {}, onAlltimeSaveError = () => {}, tournamentNow = Date.now,
  chatProfilesNow = Date.now, arenaNow = Date.now } = {}) {
  // This product has one points game. Legacy host options cannot enable Turnuva.
  desktopMode = 'duel';
  let owner = validProfile(ownerProfile || { username: channel });
  if (!owner && typeof connectLive !== 'function') throw new TypeError('Geçerli yayıncı profili gerekli.');
  if (typeof subscribeSharedEvents !== 'function') throw new TypeError('Launcher ortak olay akışı gerekli.');

  const token = crypto.randomBytes(24).toString('base64url');
  const subscribers = new Map();
  let snapshot = null;
  let closing = false;
  let controller = null;
  let controllerUnsubscribe = null;
  let tournamentController = null;
  let joinQueue = null;
  let joinQueueSnapshot = null;
  let joinQueueEnabled = giftConfig.joinQueueSettings?.enabled !== false;
  if (desktopMode && !['duel', 'tournament'].includes(desktopMode)) throw new TypeError('Masaüstü oyun türü geçersiz.');
  let playMode = desktopMode || 'duel';
  let tournamentPausedAt = playMode === 'tournament' ? null : tournamentNow();
  let tournamentPausedTotal = 0;
  // Piggyback on the existing atomic gift settings store; desktop needs no new writer.
  const savedTournament = giftConfig.tournamentSettings || {};
  const dustDefaults = { speed: 35, intensity: 18 };
  const dustValue = value => Number.isInteger(value) && value >= 0 && value <= 100;
  const savedDust = savedTournament.dust;
  let tournamentDust = dustValue(savedDust?.speed) && dustValue(savedDust?.intensity) ? savedDust : dustDefaults;
  let tournamentSettings = {
    capacity: isTournamentCapacity(savedTournament.capacity) ? savedTournament.capacity : 16,
    autoStart: false,
    advanceWinners: true,
    championsEnabled: savedTournament.championsEnabled === true,
    chatJoinOpen: savedTournament.chatJoinOpen !== false,
    holidayMode: savedTournament.askMode!==true&&savedTournament.holidayMode === true,
    loveMode: savedTournament.askMode!==true&&savedTournament.holidayMode !== true && savedTournament.loveMode === true,
    askMode:savedTournament.askMode===true,
    matchSeconds: isTournamentMatchSeconds(savedTournament.matchSeconds) ? savedTournament.matchSeconds : DEFAULT_MATCH_SECONDS,
    volume: isTournamentVolume(savedTournament.volume) ? savedTournament.volume : 100,
  };
  let tournamentGiftsEnabled = savedTournament.giftsEnabled !== false;
  let tournamentGiftConfig = describeTournamentGifts(savedTournament.giftConfig || giftConfig,getGiftCatalog());
  let tournamentGiftSelection = Boolean(savedTournament.giftConfig);
  let tournamentSnapshot = null;
  const tournamentWins = new Map();
  const tournamentChampions = new Map();
  const standingsPortraitVersions = new Map();
  let alltime = new Map();
  for (const item of Array.isArray(alltimeChampions) ? alltimeChampions : []) {
    const profile = validProfile({ username: item?.username, nickname: item?.nickname });
    if (!profile || !Number.isSafeInteger(item.wins) || item.wins < 0) continue;
    alltime.set(profile.username, {profile, wins: item.wins});
  }
  let rankedAlltime = rankWins(alltime);
  let alltimeDirty = false;
  let nextAlltimeWrite = 0;
  const countedMatches = new Set();
  let rankedWinners = [];
  let rankedChampions = [];
  let settingsWrites = Promise.resolve();
  const feeds = new Map();
  const processedGiftIdsByChannel = new Map();
  const giftStreaksByChannel = new Map();
  let activeGiftConfig = giftConfig;
  let activeVoteConfig = voteConfig;
  let connecting = false;
  let pendingOwner = null;
  let activeRoom = '';
  const observedParticipants = new Map();
  // Private Turnuva candidates come from chat receipt, not the capped audience
  // snapshot or the duel controller (which does not observe tournament chat).
  const tournamentChatProfiles = new Map();
  const broadcastListeners = new Set();
  const project = (state, view) => view === 'tournament-admin' ? adminTournament(state)
    : projectSnapshot(state, view, tournamentWins);
  const broadcast = createBroadcast({project, getPortrait, getGiftImage});

  function liveStatus() {
    try { return getLiveStatus() || {}; } catch { return {}; }
  }

  function subscribeChannel(channel, listener) {
    if (!channel) return () => {};
    let listeners = feeds.get(channel);
    if (!listeners) feeds.set(channel, listeners = new Set());
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      if (!listeners.size) feeds.delete(channel);
    };
  }

  function emitChannel(channel, type, event, metadata) {
    for (const listener of feeds.get(channel) || []) listener(type, event, metadata);
  }

  function observeParticipant(row) {
    if (!row || row.test === true || row.manual === true || row.observed === false) return;
    const profile = validProfile(row);
    if (!profile) return;
    const old = observedParticipants.get(profile.username);
    // Updating an existing entry preserves its first observed place in the list.
    observedParticipants.set(profile.username, {
      ...mergeProfile(old, profile), observed:true,
      commented:!!(old?.commented || row.commented),
      gifted:!!(old?.gifted || row.gifted || row.coins > 0),
      totalLikes:Math.max(old?.totalLikes || 0, Number(row.totalLikes) || 0),
    });
  }

  function observeEvent(type, event) {
    if (!event || event.test === true || !['chat','comment','gift','like','member','follow','share','subscribe'].includes(type)) return;
    const people = [event, event.profile, event.userDetails, event.userInfo, event.userInfo?.user, event.user]
      .filter(person => person && typeof person === 'object');
    const names = people.map(person => validProfile({username:person.username || person.uniqueId
      || person.unique_id || person.displayId || person.display_id})?.username).filter(Boolean);
    if (!names.length || names.some(name => name !== names[0])) return;
    const raw = Object.assign({}, ...people);
    observeParticipant({...raw, username:names[0], nickname:raw.nickname || raw.nickName,
      avatarUrl:raw.avatarUrl || raw.avatarLarger || raw.avatarLarge || raw.profilePictureUrl || raw.avatar,
      commented:type === 'chat' || type === 'comment', gifted:type === 'gift',
      totalLikes:type === 'like' ? Number(raw.totalLikes ?? raw.likeCount ?? raw.count) || 1 : 0,
    });
  }

  const tournamentWriters = new WeakMap();
  function publish(next, { giftOnly = false } = {}) {
    const tournamentChanged = snapshot?.tournament !== tournamentSnapshot;
    const queueChanged = snapshot?.joinQueue !== joinQueueSnapshot;
    joinQueueSnapshot = joinQueue?.snapshot() || null;
    snapshot = next ? { ...next, desktopMode:'duel', tournament: tournamentSnapshot, joinQueue: joinQueueSnapshot,
      arena: { ...next.arena, previousParticipants: joinQueue?.previousParticipants() || [] } } : next;
    for (const listener of broadcastListeners) listener(snapshot, { giftOnly });
    const messages = new Map();
    for (const [response, view] of subscribers) {
      if (giftOnly && !['tournament-admin', 'tournament-gifts', 'tournament'].includes(view)) continue;
      if ((tournamentViews.includes(view) || view === 'tournament-admin') && !tournamentChanged) continue;
      if (view === 'queue' && !queueChanged) continue;
      if (!messages.has(view)) messages.set(view, `data: ${JSON.stringify(project(snapshot, view))}\n\n`);
      try {
        const writer = tournamentWriters.get(response);
        if (writer) writer.send(messages.get(view));
        else response.write(messages.get(view));
      } catch { subscribers.delete(response); }
    }
  }

  function createController(nextOwner, selectOwner) {
    const channel = nextOwner?.username;
    if (channel && !processedGiftIdsByChannel.has(channel)) processedGiftIdsByChannel.set(channel, new Set());
    if (channel && !giftStreaksByChannel.has(channel)) giftStreaksByChannel.set(channel, new Map());
    const game = createProfileDuelController({
      channel: channel || 'tikmng_no_channel',
      subscribe: listener => subscribeChannel(channel, (type, event, metadata) => {
        if (playMode === 'tournament' && ['chat', 'gift'].includes(type) && !event?.test) return;
        listener(type, event, { ...metadata, roomId: metadata?.roomId || activeRoom });
      }),
      getProfile: channel ? getCachedProfile : undefined,
      giftConfig: activeGiftConfig,
      voteConfig: activeVoteConfig,
      combinedScoring: desktopMode === 'duel',
      now: arenaNow,
      processedEventIds: processedGiftIdsByChannel.get(channel),
      giftStreaks: giftStreaksByChannel.get(channel),
    });
    if (nextOwner) game.updateOwnerProfile(nextOwner);
    // Connecting a publisher never chooses a game profile; only /live/player does.
    game.choosePlayer('left', null);
    return game;
  }

  function activate(nextOwner, game, room = '') {
    controllerUnsubscribe?.();
    controller?.close();
    tournamentController?.close();
    owner = nextOwner;
    activeRoom = room;
    observedParticipants.clear();
    tournamentChatProfiles.clear();
    controller = game;
    joinQueue ||= createJoinQueue({ enabled: joinQueueEnabled,
      now: arenaNow,
      getProfile: getCachedProfile,
      onChange() { joinQueueSnapshot = joinQueue.snapshot(); if (controller) publish(controller.snapshot()); },
    });
    joinQueueSnapshot = joinQueue?.snapshot() || null;
    tournamentWins.clear();
    tournamentChampions.clear();
    countedMatches.clear();
    rankedWinners = [];
    rankedChampions = [];
    tournamentController = owner?.username && desktopMode !== 'duel' ? createTournamentController({
      channel: owner?.username,
      ...tournamentSettings,
      subscribe: listener => subscribeChannel(nextOwner.username, (type, event, metadata) => {
        if (playMode !== 'tournament' || event?.test || (type === 'gift' && !tournamentGiftsEnabled)) return;
        return listener(type, event, { ...metadata, roomId: metadata?.roomId || activeRoom });
      }),
      getProfile: getCachedProfile,
      getGiftConfig: () => tournamentGiftConfig,
      getGiftCoins: giftId => getGiftCatalog().find(gift => String(gift.id) === giftId)?.coins ?? 0,
      now: () => (tournamentPausedAt ?? tournamentNow()) - tournamentPausedTotal,
      onChange: updateTournament,
    }) : null;
    if (!tournamentGiftSelection && !tournamentGiftConfig?.roseGiftIds?.length) tournamentGiftConfig = game.snapshot().giftConfig;
    tournamentSnapshot = tournamentController ? tournamentView(tournamentController.snapshot()) : null;
    controllerUnsubscribe = game.subscribe(publish);
    if (tournamentController) warmAlltimePortraits();
  }

  function tournamentView(next) {
    return {
      ...next,
      askMode:tournamentSettings.askMode===true,
      volume: tournamentSettings.volume,
      paused: next.paused || playMode !== 'tournament',
      matchesLeft: next.matchesLeft ?? Math.max(0, next.bracketCount - 1 - next.eliminated.length),
      giftConfig: tournamentGiftConfig,
      giftsEnabled: tournamentGiftsEnabled,
      ...standingsView(),
    };
  }

  function standingsView() {
    const { championsEnabled } = tournamentSettings;
    const portrait = entry => {
      entry.profile = withCachedProfile(entry.profile);
      return { ...entry, profile: entry.profile };
    };
    return {
      winners: rankedWinners.slice(0, 10).map(portrait),
      championsEnabled,
      champions: championsEnabled ? rankedChampions.filter(row => row.wins > 0).slice(0, CHAMPIONS_LIMIT).map(portrait) : [],
      alltime: rankedAlltime.filter(row => row.wins > 0).slice(0, 10).map(portrait),
    };
  }

  function refreshStandings() {
    tournamentSnapshot = { ...tournamentSnapshot, ...standingsView() };
    publish(controller.snapshot());
  }

  function warmAlltimePortraits() {
    for (const {profile, wins} of rankedAlltime.slice(0, 10)) {
      if (wins > 0) withCachedProfile(profile, { visiblePortrait: true, cacheOnly: false });
    }
  }

  function adminTournament(state) {
    const rows = entries => entries.map(({ profile, wins }) => ({ username: profile.username, wins }));
    return {
      ...(state?.tournament || emptyTournament),
      standings: { winners: rows(rankedWinners), champions: rows(rankedChampions), alltime: rows(rankedAlltime) },
    };
  }

  function queueSettingsWrite(write) {
    const task = settingsWrites.then(write);
    settingsWrites = task.catch(() => {});
    return task;
  }

  async function saveTournament(settings = tournamentSettings, giftsEnabled = tournamentGiftsEnabled, config = tournamentGiftConfig, dust = tournamentDust) {
    await onGiftConfig({ ...activeGiftConfig, joinQueueSettings: { enabled: joinQueueEnabled },
      tournamentSettings: { ...settings, dust, giftsEnabled, giftConfig: config } });
  }

  function updateTournament(next, options) {
    if (options?.giftOnly) {
      tournamentSnapshot = { ...tournamentSnapshot, giftBar: next.giftBar };
      publish(snapshot, options);
      return;
    }
    const matchId = next.roundIndex + ':' + next.currentMatch?.id;
    if (next.phase === 'ko' && next.lastKO && !countedMatches.has(matchId)) {
      countedMatches.add(matchId);
      const winner = next.currentMatch?.winner;
      if (winner) {
        addWin(tournamentWins, winner);
        rankedWinners = rankWins(tournamentWins);
      }
    }
    const championPosted = !tournamentSnapshot?.champion && next.champion
      && ((next.phase === 'ko' && next.lastKO?.final) || next.phase === 'champion');
    if (championPosted) {
      if (tournamentSettings.championsEnabled) {
        addWin(tournamentChampions, next.champion);
        rankedChampions = rankWins(tournamentChampions);
      }
      addWin(alltime, next.champion);
      rankedAlltime = rankWins(alltime);
      alltimeDirty = true;
      flushAlltime();
    }
    tournamentSnapshot = tournamentView(next);
    publish(controller.snapshot());
  }

  function addWin(ledger, profile) {
    const wins = ledger.get(profile.username)?.wins ?? 0;
    ledger.set(profile.username, { profile, wins: Math.min(Number.MAX_SAFE_INTEGER, wins + 1) });
  }

  function storeAlltime(ledger) {
    saveAlltimeChampions([...ledger.values()].map(({ profile, wins }) => ({
      username: profile.username, nickname: profile.nickname, wins,
    })));
    alltimeDirty = false;
  }

  function flushAlltime() {
    if (!alltimeDirty) return;
    try { storeAlltime(alltime); }
    catch (error) {
      nextAlltimeWrite = Date.now() + 5000;
      onAlltimeSaveError(error);
    }
  }

  function resetTournament() {
    countedMatches.clear();
    tournamentController.reset();
  }

  function syncRoom(live) {
    if (live.status !== 'connected' || !live.roomId) return;
    const publisher = validProfile(live);
    if (!publisher) return;
    if (pendingOwner?.username === publisher.username) {
      activate(withCachedProfile(publisher), pendingOwner.game, String(live.roomId));
      pendingOwner = null;
    } else if ((!owner || owner.username === 'tikmng_preview') && !connecting)
      activate(publisher, createController(publisher, false), String(live.roomId));
    if (publisher.username !== owner?.username) return;
    const room = String(live.roomId);
    if (activeRoom && room !== activeRoom) activate(owner, createController(owner, false), room);
    activeRoom = room;
  }

  function pruneTournamentChat(now = chatProfilesNow()) {
    for (const [username, profile] of tournamentChatProfiles) {
      if (now - profile.lastCommentAt >= 120_000) tournamentChatProfiles.delete(username);
    }
  }

  function recordTournamentChat(event) {
    const people = [event?.profile, event?.userDetails, event?.userInfo, event?.userInfo?.user, event?.user]
      .filter(person => person && typeof person === 'object');
    const names = [event, ...people].map(person => validProfile({ username: person?.username || person?.uniqueId
      || person?.unique_id || person?.displayId || person?.display_id })?.username).filter(Boolean);
    const username = names[0];
    if (!username || names.some(name => name !== username)) return;
    const raw = Object.assign({}, event, ...people);
    const profile = validProfile({ ...raw, username, nickname: raw.nickname || raw.nickName,
      avatarUrl: raw.avatarUrl || raw.avatarLarger || raw.avatarLarge || raw.profilePictureUrl || raw.avatar });
    const now = chatProfilesNow();
    pruneTournamentChat(now);
    const previous = tournamentChatProfiles.get(username);
    const next = { ...mergeProfile(previous, profile), observed: true, commented: true, lastCommentAt: now };
    // Updating an existing Map entry keeps its original place; new chatters append.
    tournamentChatProfiles.set(username, next);
  }

  activate(owner, createController(owner, autoSelectOwner));
  syncRoom(liveStatus());
  const sharedUnsubscribe = subscribeSharedEvents((type, event, metadata = {}) => {
    if (metadata.source !== 'live') return;
    const channel = validProfile({ username: metadata.channel })?.username;
    if (!channel) return;
    const live = liveStatus();
    syncRoom(live);
    if (activeRoom && channel === owner?.username && metadata.roomId && activeRoom !== String(metadata.roomId)) return;
    if (channel === owner?.username) observeEvent(type, event);
    if (desktopMode === 'tournament' && channel === owner?.username && !event?.test
        && (type === 'chat' || type === 'comment') && live.status === 'connected'
        && validProfile(live)?.username === channel) recordTournamentChat(event);
    const incoming = type === 'gift' && metadata.isDelta === true && event?.isDelta !== true
      ? { ...event, isDelta:true } : event;
    emitChannel(channel, type, incoming, metadata);
  });
  const portraitUnsubscribe = subscribePortraits?.(username => {
    if (closing) return;
    joinQueue?.refreshProfiles(username);
    controller?.tick({refreshPortraits:true});
    if (tournamentController && !tournamentController.refreshProfiles(username) &&
        (username ? tournamentWins.has(username) || tournamentChampions.has(username) || alltime.has(username)
          : tournamentWins.size || tournamentChampions.size || alltime.size)) {
      refreshStandings();
    }
    for (const [response, view] of subscribers) {
      if (view !== 'profiles') continue;
      try { response.write('event: portraits\ndata: {}\n\n'); } catch { subscribers.delete(response); }
    }
  });

  function participantProfiles() {
    const live = liveStatus();
    syncRoom(live);
    if (!owner) return new Map();
    const channel = validProfile(live)?.username;
    if (channel && channel !== owner.username) return new Map();
    // The shared host supplies observed identities, never a viewer-count estimate.
    let audience = [];
    try { audience = getParticipants(owner.username) || []; } catch {}
    for (const row of [...(Array.isArray(audience) ? audience : []), ...controller.participants()]) observeParticipant(row);
    for (const [username, profile] of observedParticipants)
      observedParticipants.set(username, withCachedProfile(profile));
    return new Map(observedParticipants);
  }

  function withCachedProfile(profile, options = {cacheOnly:true}) {
    try {
      const raw = getCachedProfile(profile.username,options);
      const cached = validProfile({ ...raw, username: profile.username });
      if (playMode !== 'tournament') return mergeProfile(profile, cached);
      const avatarIdentity = typeof raw?.avatarIdentity === 'string' ? raw.avatarIdentity.trim() : '';
      const merged = mergeTournamentProfile(profile, { ...cached, avatarIdentity }, profile.username, standingsPortraitVersions);
      // The cached fallback is paired with its primary portrait, including legacy cache rows without an identity.
      const { avatarUrl, avatarFallbackUrl } = cached;
      if (!merged.avatarFallbackUrl && avatarFallbackUrl && avatarFallbackUrl !== avatarUrl
          && avatarUrl && merged.avatarUrl === avatarUrl && (!avatarIdentity || merged.avatarIdentity === avatarIdentity)
          && !/[?&]v=0(?:[&#]|$)/.test(avatarFallbackUrl)) {
        merged.avatarFallbackUrl = avatarFallbackUrl;
      }
      return merged;
    } catch { return profile; }
  }

  const server = http.createServer(async (req, res) => {
    try {
      if (closing) return safeJson(res, 503, { error: 'Oyun kapatılıyor.' });
      const expectedHost = `${host}:${server.address()?.port}`;
      const remote = String(req.socket.remoteAddress || '');
      if (!['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remote)
        || (req.headers.host !== expectedHost && req.headers.host !== `localhost:${server.address()?.port}`)) {
        return safeJson(res, 403, { error: 'Yalnızca bu bilgisayardaki oyun penceresi kullanılabilir.' });
      }
      const url = new URL(req.url, `http://${expectedHost}`);
      const origin = req.headers.origin;
      if (origin && origin !== `http://${expectedHost}` && origin !== `http://localhost:${server.address()?.port}`) {
        return safeJson(res, 403, { error: 'Kaynak reddedildi.' });
      }
      const authorized = url.searchParams.get('key') === token;
      const requestedView = url.searchParams.get('view');
      const tournamentViewRequested = tournamentViews.includes(requestedView) || requestedView === 'tournament-admin';
      const widgetRequest = ['/widget', '/widget/view/post-vs', '/widget/overlay', '/widget/state', '/api/state', '/api/events'].includes(url.pathname);
      const otherGamePage = desktopMode === 'duel' ? ['/tournament', '/tournament-control.html'].includes(url.pathname)
        : desktopMode === 'tournament' && ['/control', '/launcher.html'].includes(url.pathname);
      if (otherGamePage || (widgetRequest && requestedView && desktopMode &&
          tournamentViewRequested !== (desktopMode === 'tournament'))) {
        return safeJson(res, 404, { error: 'Bu görünüm diğer oyuna ait.' });
      }
      if (desktopMode === 'duel' && /^\/api\/tournament(?:\/|$)/.test(url.pathname)) {
        return safeJson(res, 404, { error: 'Bu işlem Turnuva oyununa ait.' });
      }
      if (desktopMode === 'tournament' && url.pathname.startsWith('/api/live/') &&
          !['/api/live/activate', '/api/live/connect', '/api/live/disconnect'].includes(url.pathname)) {
        return safeJson(res, 404, { error: 'Bu işlem Gönderi VS oyununa ait.' });
      }
      if (desktopMode === 'tournament' && ['/widget', '/widget/view/post-vs', '/widget/overlay'].includes(url.pathname) && !requestedView) {
        url.searchParams.set('view', 'tournament');
        res.writeHead(302, { Location: url.pathname + url.search });
        return res.end();
      }
      if (requestedView === 'tournament-admin' && !authorized)
        return safeJson(res, 403, { error: 'Oyun oturumu doğrulanamadı.' });

      if (await broadcast.handle(req,res,url,{authorized,snapshot,
        subscribe(listener){broadcastListeners.add(listener);return()=>broadcastListeners.delete(listener);}})) return;

      if (req.method === 'GET' && url.pathname === '/api/health') {
        return safeJson(res, 200, standaloneDesktop
          ? { app: desktopMode === 'tournament' ? 'turnuva' : 'post-vs', mode: 'standalone-desktop' }
          : { app: 'profile-duel', mode: 'launcher-shared-session', sessionOwner: 'launcher' });
      }
      if (url.pathname === '/api/tournament/dust') {
        if (req.method === 'GET') return safeJson(res, 200, tournamentDust);
        if (req.method !== 'POST') return safeJson(res, 405, { error: 'Bu işlem desteklenmiyor.' });
        if (!authorized) return safeJson(res, 403, { error: 'Oyun oturumu doğrulanamadı.' });
        const { speed, intensity } = (await readJson(req)) || {};
        if (!dustValue(speed) || !dustValue(intensity)) return safeJson(res, 400, { error: 'Hız ve yoğunluk 0–100 arasında olmalı.' });
        return queueSettingsWrite(async () => {
          const next = { speed, intensity };
          try { await saveTournament(tournamentSettings, tournamentGiftsEnabled, tournamentGiftConfig, next); }
          catch { return safeJson(res, 500, { error: 'Toz ayarı kaydedilemedi.' }); }
          tournamentDust = next;
          return safeJson(res, 200, tournamentDust);
        });
      }
      if (url.pathname === '/api/queue' || url.pathname === '/api/queue/settings' || url.pathname === '/api/queue/remove'
          || url.pathname === '/api/queue/entrant') {
        if (!authorized) return safeJson(res, 403, { error: 'Oyun oturumu doğrulanamadı.' });
        if (!joinQueue) return safeJson(res, 404, { error: 'Katılım sırası Gönderi VS oyununa ait.' });
        if (req.method === 'GET' && url.pathname === '/api/queue') return safeJson(res, 200, joinQueueSnapshot);
        if (req.method === 'POST' && url.pathname === '/api/queue/entrant') {
          const body = await readJson(req);
          if (playMode !== 'duel') return safeJson(res, 409, { error: 'Gönderi VS modunu açın.' });
          const identity = typeof body?.username === 'string' && validProfile({ username: body.username });
          if (!identity) return safeJson(res, 400, { error: 'Geçerli bir TikTok kullanıcı adı girin.' });
          const known = participantProfiles().get(identity.username);
          const result = joinQueue.addManual(known ? validProfile(known) : identity);
          if (result.ok) return safeJson(res, 200, { queue: joinQueueSnapshot });
          const error = {
            'already-joined': 'Bu profil zaten sırada.',
            capacity: 'Katılım sırası dolu.',
            disabled: 'Katılım sırası kapalı.',
          }[result.reason];
          return safeJson(res, 409, { error, reason: result.reason });
        }
        if (req.method === 'POST' && url.pathname === '/api/queue/settings') {
          const body = await readJson(req);
          if (typeof body.enabled !== 'boolean') return safeJson(res, 400, { error: 'Katılım ayarı açık veya kapalı olmalı.' });
          return queueSettingsWrite(async () => {
            try { await onGiftConfig({ ...activeGiftConfig, joinQueueSettings: { enabled: body.enabled },
              tournamentSettings: { ...tournamentSettings, dust: tournamentDust, giftsEnabled: tournamentGiftsEnabled, giftConfig: tournamentGiftConfig } }); }
            catch { return safeJson(res, 500, { error: 'Katılım ayarı kaydedilemedi.' }); }
            joinQueueEnabled = body.enabled;
            joinQueue.configure({ enabled: body.enabled });
            return safeJson(res, 200, { queue: joinQueueSnapshot });
          });
        }
        if (req.method === 'POST' && url.pathname === '/api/queue/remove') {
          const body = await readJson(req);
          joinQueue.remove(String(body.username || ''));
          return safeJson(res, 200, { queue: joinQueueSnapshot });
        }
        return safeJson(res, 405, { error: 'Bu işlem desteklenmiyor.' });
      }
      if (req.method === 'GET' && url.pathname === '/api/meta') {
        if (!authorized) return safeJson(res, 403, { error: 'Oyun oturumu doğrulanamadı.' });
        let live = liveStatus();
        syncRoom(live);
        if (live.status === 'connected' && owner?.username !== validProfile(live)?.username)
          live = { status: 'disconnected', message: 'Seçili yayın için bağlantı bekleniyor.' };
        const broadcastUrlSupported = typeof getBroadcastURL === 'function';
        // Post VS links belong to this licensed installation, not a TikTok room.
        // Both the Launcher and standalone desktop pass this scope to the relay.
        const installationBroadcast = desktopMode === 'duel';
        let broadcastUrl = null;
        let broadcastStatus;
        if (broadcastUrlSupported) {
          const requestedOwner = owner;
          try {
            const widget = await getBroadcastURL(installationBroadcast ? 'profile-arena' : owner?.username || '');
            if (installationBroadcast || requestedOwner?.username === owner?.username) {
              broadcastUrl = httpsUrl(typeof widget === 'string' ? widget : widget?.url);
              if (!broadcastUrl && ['license-required', 'retrying', 'connecting'].includes(widget?.status)) {
                broadcastStatus = { status: widget.status };
              }
            }
          } catch { broadcastStatus = { status: 'retrying' }; }
        }
        return safeJson(res, 200, { owner, giftConfig: controller.snapshot().giftConfig, voting:controller.snapshot().voting, diagnostics:{ ...controller.diagnostics(), participants: [...participantProfiles().values()].filter(row => row.observed).length },live: { status: String(live.status || 'disconnected'), username:live.username,reason:live.reason, nextRetryAt: live.nextRetryAt, message: String(live.message || '').slice(0, 160) }, allowSyntheticTest,
          desktopMode, tournamentGiftsEnabled, tournamentSettings, tournamentGiftConfig, broadcastUrlSupported,
          broadcastScope: installationBroadcast ? 'installation' : 'channel', broadcastStatus, ...(broadcastUrl ? { broadcastUrl } : {}) });
      }
      if (req.method === 'GET' && url.pathname === '/api/tournament') {
        if (!authorized) return safeJson(res, 403, { error: 'Oyun oturumu doğrulanamadı.' });
        return safeJson(res, 200, tournamentSnapshot || emptyTournament);
      }
      if (req.method === 'POST' && url.pathname === '/api/play-mode') {
        if (!authorized) return safeJson(res, 403, { error: 'Oyun oturumu doğrulanamadı.' });
        const { mode } = await readJson(req);
        if (!['duel', 'tournament'].includes(mode)) return safeJson(res, 400, { error: 'Oyun modu geçersiz.' });
        if (desktopMode && mode !== desktopMode) return safeJson(res, 409, { error: 'Diğer oyunu masaüstündeki kısayolundan açın.' });
        if (mode !== playMode) {
          const now = tournamentNow();
          if (mode === 'duel') tournamentPausedAt = now;
          else {
            tournamentPausedTotal += now - tournamentPausedAt;
            tournamentPausedAt = null;
          }
          playMode = mode;
          if (tournamentController) updateTournament(tournamentController.snapshot());
        }
        return safeJson(res, 200, { mode });
      }
      if (req.method === 'POST' && url.pathname === '/api/tournament/settings') {
        if (!authorized) return safeJson(res, 403, { error: 'Oyun oturumu doğrulanamadı.' });
        if (!tournamentController) return safeJson(res, 409, { error: 'Önce yayın hesabı seçin.' });
        const body = await readJson(req);
        return await queueSettingsWrite(async () => {
          const next = {
            capacity: body.capacity ?? tournamentSettings.capacity,
            autoStart: false,
            advanceWinners: body.advanceWinners ?? tournamentSettings.advanceWinners,
            championsEnabled: body.championsEnabled === undefined ? tournamentSettings.championsEnabled : body.championsEnabled,
            chatJoinOpen: body.chatJoinOpen === undefined ? tournamentSettings.chatJoinOpen : body.chatJoinOpen,
            holidayMode: body.holidayMode === undefined ? (body.loveMode === true || body.askMode===true ? false : tournamentSettings.holidayMode) : body.holidayMode,
            loveMode: body.loveMode === undefined ? (body.holidayMode === true || body.askMode===true ? false : tournamentSettings.loveMode) : body.loveMode,
            askMode:body.askMode===undefined?(body.holidayMode===true||body.loveMode===true?false:tournamentSettings.askMode):body.askMode,
            matchSeconds: body.matchSeconds ?? tournamentSettings.matchSeconds,
            volume: body.volume ?? tournamentSettings.volume,
          };
          if (typeof next.championsEnabled !== 'boolean')
            return safeJson(res, 400, { error: 'Şampiyonlar ayarı açık veya kapalı olmalı.' });
          if (typeof next.chatJoinOpen !== 'boolean')
            return safeJson(res, 400, { error: 'Katılım ayarı açık veya kapalı olmalı.' });
          if (typeof next.holidayMode !== 'boolean')
            return safeJson(res, 400, { error: 'Yılbaşı modu açık veya kapalı olmalı.' });
          if (typeof next.askMode!=='boolean'||typeof next.loveMode !== 'boolean' || [next.holidayMode,next.loveMode,next.askMode].filter(Boolean).length>1)
            return safeJson(res, 400, { error: 'Yalnızca bir tema aynı anda açık olabilir.' });
          if (!isTournamentCapacity(next.capacity) || typeof next.advanceWinners !== 'boolean')
            return safeJson(res, 400, { error: 'Katılımcı sayısı 4–256 arasında olmalı. Üst tur ayarı açık veya kapalı olmalı.' });
          if (!isTournamentMatchSeconds(next.matchSeconds))
            return safeJson(res, 400, { error: 'Maç süresi 5–180 saniye arasında tam sayı olmalı.' });
          if (!isTournamentVolume(next.volume))
            return safeJson(res, 400, { error: 'Ses seviyesi 0–100 arasında tam sayı olmalı.' });
          const current = tournamentController.snapshot();
          if (next.advanceWinners !== current.advanceWinners && current.phase !== 'lobby')
            return safeJson(res, 409, { error: 'Üst tur ayarını katılım ekranında değiştirin.' });
          if (next.capacity !== current.capacity && (current.phase !== 'lobby' || current.entrants.length > next.capacity))
            return safeJson(res, 409, { error: 'Katılımcı sayısını boş yer varken, turnuva başlamadan değiştirin.' });
          try { await saveTournament(next); } catch { return safeJson(res, 500, { error: 'Turnuva ayarları diske kaydedilemedi.' }); }
          tournamentSettings = next;
          tournamentController.configure(next);
          return safeJson(res, 200, { tournament: tournamentSnapshot });
        });
      }
      if (req.method === 'POST' && url.pathname === '/api/tournament/standings') {
        if (!authorized) return safeJson(res, 403, { error: 'Oyun oturumu doğrulanamadı.' });
        if (!tournamentSnapshot) return safeJson(res, 409, { error: 'Önce yayın hesabı seçin.' });
        const { list, username, action } = await readJson(req);
        const identity = validProfile({ username });
        if (!identity || !['winners', 'champions', 'alltime'].includes(list) || !['increase', 'decrease', 'remove'].includes(action))
          return safeJson(res, 400, { error: 'Geçerli bir sıralama işlemi seçin.' });
        const isWinner = list === 'winners';
        const ledger = list === 'alltime' ? new Map(alltime) : isWinner ? tournamentWins : tournamentChampions;
        const row = ledger.get(identity.username);
        if (!row) return safeJson(res, 404, { error: 'Bu profil listede yok.' });
        if (action === 'remove') {
          ledger.delete(identity.username);
        } else if (action === 'increase') {
          addWin(ledger, row.profile);
        } else {
          ledger.set(identity.username, { ...row, wins: Math.max(0, row.wins - 1) });
        }
        if (list === 'alltime') {
          try { storeAlltime(ledger); }
          catch { return safeJson(res, 500, { error: 'Kalıcı şampiyonlar kaydedilemedi.' }); }
          alltime = ledger;
          rankedAlltime = rankWins(alltime);
          warmAlltimePortraits();
        } else if (isWinner) rankedWinners = rankWins(ledger);
        else rankedChampions = rankWins(ledger);
        refreshStandings();
        return safeJson(res, 200, { tournament: adminTournament(snapshot) });
      }
      if (req.method === 'POST' && ['/api/tournament/start', '/api/tournament/pause', '/api/tournament/resume'].includes(url.pathname)) {
        if (!authorized) return safeJson(res, 403, { error: 'Oyun oturumu doğrulanamadı.' });
        if (!tournamentController || playMode !== 'tournament') return safeJson(res, 409, { error: 'Önce turnuva modunu açın.' });
        const action = url.pathname.split('/').pop();
        const result = tournamentController[action]();
        return safeJson(res, result.ok ? 200 : 409, { ...result, tournament: tournamentSnapshot });
      }
      if (req.method === 'POST' && url.pathname === '/api/tournament/gift-settings') {
        if (!authorized) return safeJson(res, 403, { error: 'Oyun oturumu doğrulanamadı.' });
        const body = await readJson(req), catalog = getGiftCatalog();
        let config;
        try{config=selectTournamentGifts(body,catalog);}catch(error){return safeJson(res,400,{error:error.message});}
        return await queueSettingsWrite(async () => {
          if (!tournamentController || tournamentController.snapshot().phase !== 'lobby')
            return safeJson(res, 409, { error: 'Hediyeleri turnuva başlamadan seçin.' });
          try { await saveTournament(tournamentSettings, tournamentGiftsEnabled, config); } catch { return safeJson(res, 500, { error: 'Hediye ayarları diske kaydedilemedi.' }); }
          tournamentGiftConfig = config;
          tournamentGiftSelection = true;
          updateTournament(tournamentController.snapshot());
          return safeJson(res, 200, { tournament: tournamentSnapshot });
        });
      }
      if (req.method === 'POST' && url.pathname === '/api/tournament/gifts') {
        if (!authorized) return safeJson(res, 403, { error: 'Oyun oturumu doğrulanamadı.' });
        const { enabled } = await readJson(req);
        if (typeof enabled !== 'boolean') return safeJson(res, 400, { error: 'Hediye ayarı geçersiz.' });
        return await queueSettingsWrite(async () => {
          try { await saveTournament(tournamentSettings, enabled); } catch { return safeJson(res, 500, { error: 'Hediye ayarı diske kaydedilemedi.' }); }
          tournamentGiftsEnabled = enabled;
          if (tournamentController) updateTournament(tournamentController.snapshot());
          return safeJson(res, 200, { enabled });
        });
      }
      if (req.method === 'POST' && url.pathname === '/api/tournament/entrant') {
        if (!authorized) return safeJson(res, 403, { error: 'Oyun oturumu doğrulanamadı.' });
        if (!tournamentController) return safeJson(res, 409, { error: 'Önce yayın hesabı seçin.' });
        const body = await readJson(req);
        const identity = validProfile({ username: body.username });
        if (!identity) return safeJson(res, 400, { error: 'Geçerli bir kullanıcı adı girin.' });
        const known = participantProfiles().get(identity.username);
        const profile = known ? withCachedProfile(known) : identity;
        const result = tournamentController.addManual(profile);
        if (result.ok && !result.duplicate) {
          try { getCachedProfile(identity.username, { forceRefresh: true, selectedPortrait: true, visiblePortrait: true }); } catch {}
        }
        return safeJson(res, result.ok ? 200 : 409, { ...result, tournament: tournamentSnapshot });
      }
      if (req.method === 'POST' && url.pathname === '/api/tournament/remove') {
        if (!authorized) return safeJson(res, 403, { error: 'Oyun oturumu doğrulanamadı.' });
        if (!tournamentController) return safeJson(res, 409, { error: 'Önce yayın hesabı seçin.' });
        const body = await readJson(req);
        const result = tournamentController.remove(body.username, body.queue);
        return safeJson(res, result.ok ? 200 : 409, { ...result, reason: result.ok ? undefined : result.reason || 'Bu profil sırada yok.', tournament: tournamentSnapshot });
      }
      if (req.method === 'POST' && url.pathname === '/api/tournament/reset') {
        if (!authorized) return safeJson(res, 403, { error: 'Oyun oturumu doğrulanamadı.' });
        if (!tournamentController) return safeJson(res, 409, { error: 'Önce yayın hesabı seçin.' });
        resetTournament();
        return safeJson(res, 200, { tournament: tournamentSnapshot });
      }
      if (req.method === 'POST' && url.pathname === '/api/portraits') {
        if (!authorized) return safeJson(res,403,{error:'Oyun oturumu doğrulanamadı.'});
        const body=await readJson(req),known=participantProfiles();
        // Manual selections are valid photo owners even before a LIVE event.
        // They remain separate from the observed audience and the scoring bars.
        const selected=new Set([snapshot?.owner?.username,snapshot?.opponent?.username].filter(Boolean));
        const manual=typeof body.manualUsername==='string'?body.manualUsername.trim().replace(/^@/,'').toLowerCase():'';
        const manualName=/^[a-z0-9_.]{1,64}$/.test(manual)?manual:'';
        const names=[...new Set([...selected,...(manualName?[manualName]:[]),...(Array.isArray(body.usernames)?body.usernames:[])])]
          .filter(name=>typeof name==='string'&&(known.has(name)||selected.has(name)||(!!manualName&&name===manualName))).slice(0,14);
        for (const name of names) {
          try { getCachedProfile(name, {
            forceRefresh:true, selectedPortrait:selected.has(name) || name === manualName, visiblePortrait:true,
          }); } catch {}
        }
        return safeJson(res,200,{ok:true,count:names.length});
      }
      if (req.method === 'GET' && url.pathname === '/api/participants') {
        if (!authorized) return safeJson(res, 403, { error: 'Oyun oturumu doğrulanamadı.' });
        const participants = [...participantProfiles().values()];
        const live=liveStatus();
        const liveConnected=Boolean(owner?.username && live.status==='connected' && validProfile(live)?.username===owner.username);
        return safeJson(res, 200, { participants, liveConnected, arena: {
          previousParticipants: joinQueue.previousParticipants().map(profile => withCachedProfile(profile)),
          giftSenders: controller.snapshot().arena.giftSenders,
        } });
      }
      if (req.method === 'GET' && url.pathname === '/api/tournament/chat-profiles') {
        if (desktopMode !== 'tournament') return safeJson(res, 404, { error: 'Bu işlem Turnuva oyununa ait.' });
        if (!authorized) return safeJson(res, 403, { error: 'Oyun oturumu doğrulanamadı.' });
        const live = liveStatus();
        syncRoom(live);
        const channel = validProfile(live)?.username;
        const liveConnected = Boolean(owner?.username && live.status === 'connected' && channel === owner.username);
        pruneTournamentChat();
        const participants = channel && channel !== owner?.username ? []
          : [...tournamentChatProfiles.values()].map(profile => ({
            ...withCachedProfile(profile),
            observed: true, commented: true, lastCommentAt: profile.lastCommentAt,
            // A stale portrait-cache nickname must not undo a newer chat identity.
            ...(profile.nickname !== profile.username ? { nickname: profile.nickname } : {}),
          }));
        return safeJson(res, 200, { participants, liveConnected });
      }
      if (requestedView === 'admin' && !authorized) return safeJson(res,403,{error:'Oyun oturumu doğrulanamadı.'});
      if (req.method === 'GET' && url.pathname === '/api/state') return safeJson(res, 200, project(snapshot, requestedView));
      if (req.method === 'GET' && url.pathname === '/api/gifts') {
        if (!authorized) return safeJson(res, 403, { error: 'Oyun oturumu doğrulanamadı.' });
        return safeJson(res, 200, { gifts: getGiftCatalog() });
      }
      if (req.method === 'GET' && url.pathname === '/api/gift-image') {
        const id = url.searchParams.get('id');
        const bytes = /^[0-9]{1,12}$/.test(id || '') ? getGiftImage(id) : null;
        if (!Buffer.isBuffer(bytes)) return safeJson(res,404,{error:'Hediye görseli bulunamadı.'});
        res.writeHead(200,{'Content-Type':'image/png','Cache-Control':'public, max-age=86400'});return res.end(bytes);
      }
      if (req.method === 'GET' && url.pathname === '/api/portrait') {
        const username = String(url.searchParams.get('username') || '').replace(/^@/, '').toLowerCase();
        if (!/^[a-z0-9_.]{1,64}$/.test(username)) return safeJson(res, 400, { error: 'Kullanıcı adı geçersiz.' });
        const version = url.searchParams.get('v') || '';
        const portrait = await getPortrait(username, version, { cacheOnly: url.searchParams.get('peek') === '1' });
        if (!Buffer.isBuffer(portrait) || portrait.length > 5 * 1024 * 1024) return safeJson(res, 404, { error: 'Profil fotoğrafı önbellekte bulunamadı.' });
        const mimeType = portraitContentType(portrait);
        if (!mimeType) return safeJson(res, 415, { error: 'Profil görseli biçimi desteklenmiyor.' });
        const cacheControl = versionedPortrait.test(version) ? 'private, max-age=300, immutable' : 'no-store';
        res.writeHead(200, { 'Content-Type': mimeType, 'Content-Length': portrait.length, 'Cache-Control': cacheControl, 'X-Content-Type-Options': 'nosniff' });
        return res.end(portrait);
      }
      if (req.method === 'GET' && url.pathname === '/api/events') {
        const view = authorized && requestedView === 'tournament' ? 'tournament-admin' : requestedView;
        res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
        const writer = (tournamentViews.includes(view) || view === 'tournament-admin') ? latestStateWriter(res) : null;
        if (writer) tournamentWriters.set(res, writer);
        const send = writer ? writer.send : message => res.write(message);
        send(': connected\n\n');
        if (snapshot) send(`data: ${JSON.stringify(project(snapshot, view))}\n\n`);
        subscribers.set(res, view);
        const heartbeat = setInterval(writer ? writer.heartbeat : () => res.write(': ping\n\n'), 15000);
        heartbeat.unref?.();
        req.on('close', () => { clearInterval(heartbeat); writer?.close(); subscribers.delete(res); });
        return;
      }
      if (req.method === 'POST' && url.pathname.startsWith('/api/live/') && url.pathname !== '/api/live/test-event') {
        if (!authorized) return safeJson(res, 403, { error: 'Oyun oturumu doğrulanamadı.' });
        const body = await readJson(req);
        if (url.pathname === '/api/live/activate' && activateLicense) {
          await activateLicense(body.code);
          return safeJson(res, 200, {ok:true});
        }
        if (connecting && ['/api/live/connect', '/api/live/start', '/api/live/pause', '/api/live/reset-timer'].includes(url.pathname)) {
          return safeJson(res, 409, { error: 'Yayın hesabı değiştiriliyor. Bağlantının tamamlanmasını bekleyin.' });
        }
        if (url.pathname === '/api/live/disconnect') {
          if(typeof disconnectLive !== 'function')return safeJson(res,409,{error:'Yayın bağlantısı üst uygulamadan yönetiliyor.'});
          await disconnectLive();
          return safeJson(res,200,{live:liveStatus(),snapshot:controller.snapshot()});
        }
        if (url.pathname === '/api/live/connect') {
          if (typeof connectLive !== 'function') return safeJson(res, 409, { error: 'Yayın hesabı bu ekrandan değiştirilemiyor.' });
          const requested = validProfile({ username: body.username });
          if (!requested) return safeJson(res, 400, { error: 'Geçerli bir TikTok kullanıcı adı girin.' });
          if (controller.snapshot().phase === 'running') return safeJson(res, 409, { error: 'Yayın hesabını tur bittikten sonra değiştirin.' });
          connecting = true;
          // Subscribe before ensureLive resolves so the first viewers of a new channel are retained.
          try {
            if (requested.username !== owner?.username)
              pendingOwner = { username: requested.username, game: createController(requested, false) };
            const live = await connectLive(requested.username);
            if (closing) return safeJson(res, 503, { error: 'Oyun kapatılıyor.' });
            if (live?.username && validProfile(live)?.username !== requested.username)
              return safeJson(res, 409, { error: 'Launcher farklı bir yayına bağlı. Yayın hesabını kontrol edin.' });
            if (pendingOwner) {
              activate(withCachedProfile(requested), pendingOwner.game);
              pendingOwner = null;
            }
            syncRoom(live || {});
            return safeJson(res, 200, { live, owner, snapshot: controller.snapshot() });
          } finally {
            pendingOwner?.game.close();
            pendingOwner = null;
            connecting = false;
          }
        }
        if (url.pathname === '/api/live/player') {
          if (!['left','right'].includes(body.side)) return safeJson(res, 400, { error: 'Geçerli bir taraf seçin.' });
          const identity = validProfile({ username: body.username });
          const profile = identity && (participantProfiles().get(identity.username)
            || joinQueue.previousParticipants().find(profile => profile.username === identity.username) || identity);
          if (body.username != null && !profile) return safeJson(res, 400, { error: 'Geçerli bir profil seçin.' });
          const selected = profile && withCachedProfile(profile, { forceRefresh:true, selectedPortrait:true });
          const result = controller.choosePlayer(body.side, selected);
          if (result && selected) {
            joinQueue.remember(selected);
            if (!joinQueue.remove(selected.username)) publish(controller.snapshot());
          }
          return safeJson(res, result ? 200 : 409, { error: result ? undefined : 'İki farklı profil seçin.', snapshot });
        }
        if (url.pathname === '/api/live/start') {
          if (!owner) return safeJson(res, 409, { error: 'Önce bir yayın hesabı seçin.' });
          if ((body.selection != null && body.selection !== 'manual') || (body.matchMode != null && body.matchMode !== 'manual'))
            return safeJson(res, 400, {error:'İki profili elle seçin. Rastgele eşleştirme kapalı.'});
          const result = controller.start(body.durationSeconds);
          return safeJson(res, result.ok ? 200 : 409, { result, snapshot });
        }
        if (url.pathname === '/api/live/pause') return safeJson(res, 200, { result: controller.pause(), snapshot: controller.snapshot() });
        if (url.pathname === '/api/live/reset-timer') {
          if(body.durationSeconds!=null&&(!Number.isInteger(body.durationSeconds)||body.durationSeconds<10||body.durationSeconds>3600))return safeJson(res,400,{error:'Süre 10–3600 saniye olmalı.'});
          return safeJson(res,200,{result:controller.resetTimer(body.durationSeconds),snapshot:controller.snapshot()});
        }
        if (url.pathname === '/api/live/voting') {
          const phase=controller.snapshot().phase;
          if(['running','paused'].includes(phase) && Object.keys(body).some(key=>key!=='enabled'))return safeJson(res,409,{error:'Oy kelimeleri ve puanı tur başlamadan değiştirin.'});
          const result=controller.configureVoting(body);
          if(!result.ok)return safeJson(res,400,{error:result.reason});
          activeVoteConfig=controller.snapshot().voting.config;
          try {await onVoteConfig(activeVoteConfig);}catch{return safeJson(res,500,{error:'Oy ayarları diske kaydedilemedi.'});}
          return safeJson(res,200,{snapshot:controller.snapshot(),voting:controller.snapshot().voting});
        }
        if (url.pathname === '/api/live/gifts-enabled') {
          if (typeof body.enabled !== 'boolean') return safeJson(res, 400, { error: 'Hediye barı ayarı açık veya kapalı olmalı.' });
          return queueSettingsWrite(async () => {
            const next = { ...controller.snapshot().giftConfig, enabled: body.enabled };
            try {
              await onGiftConfig({ ...next, joinQueueSettings: { enabled: joinQueueEnabled }, tournamentSettings: { ...tournamentSettings, dust: tournamentDust,
                giftsEnabled: tournamentGiftsEnabled, giftConfig: tournamentGiftConfig } });
            } catch { return safeJson(res, 500, { error: 'Hediye barı ayarı kaydedilemedi.' }); }
            controller.configureGifts({ enabled: body.enabled });
            activeGiftConfig = controller.snapshot().giftConfig;
            return safeJson(res, 200, { giftConfig: activeGiftConfig, snapshot: controller.snapshot() });
          });
        }
        if (url.pathname === '/api/live/settings') {
          if (controller.snapshot().phase === 'running') return safeJson(res, 409, { error: 'Hediye ayarları tur sırasında değiştirilemez.' });
          const pointValues = [body.rosePointsPerGift, body.tiktokPointsPerGift];
          if (pointValues.some(value => value != null && normalizePointsPerGift(value) === null)) {
            return safeJson(res, 400, { error: 'Hediye başına puan pozitif bir tam sayı olmalıdır. Coin puanlaması için alanı boş bırakın.' });
          }
          const catalog = getGiftCatalog();
          const leftGift = catalog.find(g => String(g.id) === String(body.roseGiftIds?.[0]));
          const rightGift = catalog.find(g => String(g.id) === String(body.tiktokGiftIds?.[0]));
          if (leftGift && rightGift && leftGift.id === rightGift.id) return safeJson(res,409,{error:'İki taraf için farklı hediyeler seçin.'});
          const result = controller.configureGifts({...body,
            ...(leftGift ? {roseUnitCoins:leftGift.coins} : {}), ...(rightGift ? {tiktokUnitCoins:rightGift.coins} : {})});
          if (!result) return safeJson(res, 409, { error: 'Hediye ayarları kaydedilemedi.' });
          const updated = controller.snapshot();
          activeGiftConfig = updated.giftConfig;
          if (!tournamentGiftSelection) tournamentGiftConfig = activeGiftConfig;
          if (tournamentController) updateTournament(tournamentController.snapshot());
          try { await queueSettingsWrite(() => saveTournament()); } catch {}
          return safeJson(res, 200, { giftConfig: activeGiftConfig, snapshot: updated });
        }
        if (url.pathname === '/api/live/next') {
          const result = joinQueueEnabled && controller.snapshot().phase === 'finished'
            ? (controller.reset(), true) : controller.nextRound();
          return safeJson(res, result ? 200 : 409, {snapshot});
        }
        if (url.pathname === '/api/live/reset') {
          controller.reset();
          return safeJson(res, 200, { snapshot });
        }
      }
      if (req.method === 'POST' && (url.pathname === '/api/preview/event' || url.pathname === '/api/live/test-event')) {
        if (!authorized || !allowSyntheticTest) return safeJson(res, 404, { error: 'Sentetik test yalnızca yönetici ön izlemesinde kullanılabilir.' });
        const event = await readJson(req);
        emitChannel(owner?.username, event.type === 'chat' ? 'chat' : 'gift', { ...event, test: true });
        return safeJson(res, 200, { snapshot: controller.snapshot() });
      }
      if (!['GET', 'HEAD'].includes(req.method)) {
        res.writeHead(405, { Allow: 'GET, HEAD, POST' });
        return res.end();
      }

      const name = url.pathname === '/' ? (desktopMode === 'tournament' ? 'tournament-control.html' : 'launcher.html')
        : url.pathname === '/control' ? 'launcher.html'
        : url.pathname === '/tournament' ? 'tournament-control.html'
        : url.pathname === '/widget' ? 'widget.html' : decodeURIComponent(url.pathname.slice(1));
      const file = path.resolve(webRoot, name);
      const relative = path.relative(webRoot, file);
      if (relative.startsWith('..') || path.isAbsolute(relative)) return safeJson(res, 403, { error: 'Dosya yolu reddedildi.' });
      const stat = await fs.promises.stat(file).catch(() => null);
      if (!stat?.isFile()) return safeJson(res, 404, { error: 'Dosya bulunamadı.' });
      res.writeHead(200, {
        'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
        'Content-Length': stat.size,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': csp,
        'Referrer-Policy': 'no-referrer',
      });
      if (req.method === 'HEAD') return res.end();
      fs.createReadStream(file).pipe(res);
    } catch (error) {
      if (!res.headersSent) safeJson(res, 400, { error: error.message === 'Unexpected end of JSON input' ? 'Geçerli JSON gerekli.' : 'İstek işlenemedi.' });
      else res.end();
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, () => { server.removeListener('error', reject); resolve(); });
  });
  const address = server.address();
  const baseUrl = `http://${host}:${address.port}`;
  const tickTimer = setInterval(() => {
    controller?.tick();
    if (alltimeDirty && Date.now() >= nextAlltimeWrite) flushAlltime();
    if (playMode !== 'tournament' || !tournamentController) return;
    tournamentController.tick();
    if (tournamentSnapshot?.phase === 'champion') resetTournament();
  }, 100);
  tickTimer.unref?.();

  return {
    baseUrl,
    controlUrl: `${baseUrl}/${desktopMode === 'tournament' ? 'tournament' : 'control'}?key=${encodeURIComponent(token)}`,
    widgetUrl: `${baseUrl}/widget`,
    getBroadcastState: () => snapshot,
    getChannel: () => owner?.username || '',
    server,
    async close() {
      if (closing) return;
      closing = true;
      flushAlltime();
      clearInterval(tickTimer);
      broadcast.close();
      broadcastListeners.clear();
      controllerUnsubscribe?.();
      controller?.close();
      tournamentController?.close();
      sharedUnsubscribe?.();
      portraitUnsubscribe?.();
      for (const response of subscribers.keys()) response.end();
      subscribers.clear();
      server.closeAllConnections?.();
      await new Promise(resolve => server.close(resolve));
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  createPreviewServer().then(({ baseUrl, close }) => {
    process.stdout.write(`Profile Duel preview: ${baseUrl}\n`);
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => close().finally(() => process.exit(0)));
  }).catch(() => {
    process.stderr.write('Profile Duel preview could not start.\n');
    process.exitCode = 1;
  });
}
