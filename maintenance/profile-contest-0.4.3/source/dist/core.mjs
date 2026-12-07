import {defaultFrame,frameStyle} from './frame-styles.mjs';
export const SLOT_COLORS = ['#389bff', '#f05e79', '#b9ccdf', '#e7b44f'];
export const normalizeUser = value => String(value ?? '').trim().replace(/^@/, '').toLowerCase().slice(0, 64);
const bounded = (value, min, max, fallback) => Number.isFinite(Number(value)) ? Math.max(min, Math.min(max, Math.trunc(Number(value)))) : fallback;

export function createState(profiles, catalog) {
  return {
    schema: 1, scoringMode:'normal',slotGifts:[...defaultGifts], mode: 4, duration: 120, phase: 'idle', remainingMs: 120000, endsAt: null,
    slots: [null, null, null, null], votes: Object.create(null), giftPoints: [0, 0, 0, 0], likePoints: [0, 0, 0, 0], likeRemainders: Object.create(null),
    processed: [], activity: [], round: 1, runId: '', winners: [], revision: 0,frameStyle:defaultFrame,resultEndsAt:null,
  };
}

export const activeSlots = state => state.slots.slice(0,state.mode).flatMap((id,index)=>id?[index]:[]);
export const giftCountMode = state => state.scoringMode === 'gift-count';
export const defaultGifts = ['5655','5269','5303','7168'];
export const configuredSlots = state => Array.from({length:state.mode},(_,i)=>i).filter(i=>state.slotGifts?.[i]);

// Reset only the clock. Counts, gift choices and replay protection belong to the round.
export function resetTimer(state, now=Date.now()) {
  state.remainingMs=state.duration*1000;
  state.endsAt=state.phase==='running'?now+state.remainingMs:null;
  if(state.phase==='finished'){state.phase='idle';state.winners=[];state.resultEndsAt=null;state.lastResult=null;}
  state.revision++;return true;
}

export function configureGifts(state, ids, catalog) {
  if(['running','paused'].includes(state.phase))return {ok:false,reason:'Hediyeleri değiştirmeden önce turu bitir.'};
  if(!Array.isArray(ids)||ids.length!==4||ids.some(id=>id!==null&&(typeof id!=='string'||!catalog.some(g=>g.id===id))))return {ok:false,reason:'Her konum için katalogdan bir hediye seç.'};
  const selected=ids.filter(Boolean);
  if(new Set(selected).size!==selected.length)return {ok:false,reason:'Aynı hediye birden fazla konuma atanamaz.'};
  // A different gift starts that position at zero; unrelated positions retain their counts.
  ids.forEach((id,i)=>{if(giftCountMode(state)&&id!==state.slotGifts?.[i])state.giftPoints[i]=0;});
  state.slotGifts=[...ids];state.revision++;return {ok:true};
}

export function scores(state) {
  const votes = [0, 0, 0, 0];
  for (const slot of Object.values(state.votes)) if (Number.isInteger(slot) && slot >= 0 && slot < state.mode) votes[slot]++;
  return votes.map((count, slot) => ({votes: count, gifts: state.giftPoints[slot], likes: giftCountMode(state)?0:state.likePoints?.[slot] || 0, total: state.giftPoints[slot] + (giftCountMode(state)?0:state.likePoints?.[slot] || 0)}));
}

export function finish(state,now=Date.now()) {
  if (!['running', 'paused'].includes(state.phase)) return false;
  const indices=giftCountMode(state)?configuredSlots(state):activeSlots(state),totals=scores(state),high=Math.max(0,...indices.map(i=>totals[i].total));
  state.phase = 'finished'; state.remainingMs = 0; state.endsAt = null;state.resultEndsAt=now+8000;
  state.winners = high > 0 ? indices.filter(i=>totals[i].total===high) : [];
  state.lastResult={totals:totals.map(row=>({...row})),winners:[...state.winners],endedAt:now};
  state.revision++; return true;
}

export function tick(state, now = Date.now()) {
  if(!giftCountMode(state)&&state.phase==='finished'&&Number.isFinite(state.resultEndsAt)&&now>=state.resultEndsAt){nextRound(state);return true;}
  if (state.phase !== 'running') return false;
  state.remainingMs = Math.max(0, state.endsAt - now);
  return state.remainingMs === 0 ? finish(state,now) : false;
}

function remember(state, kind, id) {
  if (!id) return true;
  const key = kind + ':' + String(id).slice(0, 160);
  if (state.processed.includes(key)) return false;
  state.processed.push(key);
  if (state.processed.length > 2048) state.processed.shift();
  return true;
}

function record(state, entry) {
  state.activity.unshift({...entry, id: state.revision + '-' + state.activity.length});
  state.activity = state.activity.slice(0, 30); state.revision++;
  return {ok: true, ...entry};
}

export function start(state, now = Date.now()) {
  if (state.phase!=='idle') return {ok: false, reason: 'Önce yeni turu hazırla.'};
  const selected=activeSlots(state).map(i=>state.slots[i]);
  if (giftCountMode(state)?configuredSlots(state).length<2:selected.length<2) return {ok: false, reason: giftCountMode(state)?'En az iki konuma hediye seç.':'En az iki izleyici seç.'};
  if (new Set(selected).size !== selected.length) return {ok: false, reason: 'Aynı profil iki kez yarışamaz.'};
  if(giftCountMode(state))resetTimer(state,now);else reset(state);
  state.phase = 'running'; state.endsAt = now + state.duration * 1000; state.runId = state.round + ':' + now + ':' + state.revision;
  return {ok: true};
}

export function pause(state, now = Date.now()) {
  tick(state, now);
  if (state.phase === 'running') {
    state.remainingMs = Math.max(0, state.endsAt - now); state.endsAt = null; state.phase = 'paused';
  } else if (state.phase === 'paused') {
    state.endsAt = now + state.remainingMs; state.phase = 'running';
  } else return false;
  state.revision++; return true;
}

export function reset(state) {
  state.phase = 'idle'; state.remainingMs = state.duration * 1000; state.endsAt = null;
  state.votes = Object.create(null); state.giftPoints = [0, 0, 0, 0]; state.likePoints = [0, 0, 0, 0]; state.likeRemainders = Object.create(null); state.testRound = false; state.processed = []; state.activity = []; state.winners = [];
  state.runId = '';state.resultEndsAt=null;state.lastResult=null;
  state.revision++;
}

export function nextRound(state) {
  const winners=new Set(state.phase==='finished'?state.winners:[]);
  if(!giftCountMode(state))state.slots=state.slots.map((id,index)=>winners.has(index)&&index<state.mode?id:null);
  reset(state);state.round++;
}

export function setMode(state, mode) {
  if (['running', 'paused'].includes(state.phase)) return false;
  state.mode = [2,3,4].includes(Number(mode)) ? Number(mode) : 4;
  state.slots = state.slots.map((id,index)=>index<state.mode?id:null);
  reset(state); return true;
}

export function assign(state, slot, profileId) {
  if (['running', 'paused'].includes(state.phase) || !Number.isInteger(slot) || slot < 0 || slot >= state.mode || typeof profileId !== 'string' || !profileId) return false;
  const previous = state.slots[slot], other = state.slots.indexOf(profileId);
  if (other !== -1 && other !== slot) state.slots[other] = previous;
  state.slots[slot] = profileId; if(!giftCountMode(state))reset(state);else state.revision++; return true;
}

export function unassign(state, slot) {
  if (['running', 'paused'].includes(state.phase) || !Number.isInteger(slot) || slot < 0 || slot >= state.mode) return false;
  state.slots[slot] = null; if(!giftCountMode(state))reset(state);else state.revision++; return true;
}

export function vote(state, event, now = Date.now()) {
  tick(state, now);
  if(giftCountMode(state))return {ok:false,reason:'Hediye adedi yorum tercihinden bağımsızdır.'};
  if (state.phase !== 'running') return {ok: false, reason: 'Oylama açık değil.'};
  const user = normalizeUser(event.user), text = String(event.text ?? '').trim();
  if (!user || !/^[1-4]$/.test(text)) return {ok: false, reason: 'Geçerli oy yok.'};
  const slot = Number(text) - 1;
  if (slot >= state.mode || !state.slots[slot]) return {ok: false, reason: 'Bu çerçeve yarışmada yok.'};
  if (!remember(state, 'vote', event.id)) return {ok: false, reason: 'Tekrarlanan olay.'};
  const previous = Object.hasOwn(state.votes, user) ? state.votes[user] : undefined;
  if (previous === slot) return {ok: false, unchanged: true, reason: 'Tercih zaten ' + text + '.'};
  Object.defineProperty(state.votes, user, {value:slot, writable:true, enumerable:true, configurable:true});
  return record(state, {kind: 'vote', user, slot, previous, points: 0, moved: previous !== undefined});
}

export function gift(state, event, now = Date.now()) {
  tick(state, now);
  if(giftCountMode(state)) {
    if(!['running','paused'].includes(state.phase))return {ok:false,reason:'Tur etkin değil.'};
    const matching=configuredSlots(state).filter(i=>state.slotGifts[i]===String(event.giftId));
    if(matching.length!==1)return {ok:false,reason:matching.length?'Aynı hediye birden fazla konuma atanmış.':'Bu hediye bir konuma atanmamış.'};
    const repeat=Number(event.repeat??1);
    if(!Number.isSafeInteger(repeat)||repeat<1||repeat>2147483647)return {ok:false,reason:'Geçerli hediye adedi yok.'};
    if(!event.id)return {ok:false,reason:'Tekil hediye olay kimliği yok.'};
    if(!remember(state,'gift',event.id))return {ok:false,reason:'Tekrarlanan olay.'};
    const slot=matching[0];state.giftPoints[slot]=Math.min(Number.MAX_SAFE_INTEGER-100000,state.giftPoints[slot]+repeat);
    return record(state,{kind:'gift',user:normalizeUser(event.user),slot,giftId:String(event.giftId),giftName:String(event.giftName||'').slice(0,128),repeat,points:repeat});
  }
  if (state.phase !== 'running') return {ok: false, reason: 'Oylama açık değil.'};
  const user = normalizeUser(event.user), slot = Object.hasOwn(state.votes, user) ? state.votes[user] : undefined;
  if (slot === undefined || slot >= state.mode || !state.slots[slot]) return {ok: false, reason: 'Bu izleyicinin aktif tercihi yok.'};
  if (!Number.isSafeInteger(event.coinValue) || event.coinValue <= 0) return {ok: false, reason: 'Hediyenin coin bilgisi alınamadı.'};
  if (!remember(state, 'gift', event.id)) return {ok: false, reason: 'Tekrarlanan olay.'};
  const repeat = bounded(event.repeat ?? 1, 1, 10000, 1), points = Math.min(1000000,event.coinValue) * repeat;
  state.giftPoints[slot] = Math.min(Number.MAX_SAFE_INTEGER - 100000, state.giftPoints[slot] + points);
  return record(state, {kind: 'gift', user, slot, giftId: String(event.giftId), giftName:String(event.giftName || '').slice(0,128), repeat, points});
}

// Like events carry a per-viewer delta. Broadcast totals must never enter this path.
export function like(state, event, settings = {}, now = Date.now()) {
  tick(state, now);
  if(giftCountMode(state))return {ok:false,reason:'Hediye adedine beğeni eklenmez.'};
  if (state.phase !== 'running') return {ok:false, reason:'Yarışma açık değil.'};
  const user = normalizeUser(event.user), slot = Object.hasOwn(state.votes,user) ? state.votes[user] : undefined;
  if (slot === undefined || slot >= state.mode || !state.slots[slot]) return {ok:false, reason:'Bu izleyicinin aktif tercihi yok.'};
  const count = Number(event.count);
  if (!Number.isSafeInteger(count) || count <= 0 || count > 1000000) return {ok:false, reason:'Geçerli beğeni sayısı yok.'};
  if (!remember(state,'like',event.id)) return {ok:false, reason:'Tekrarlanan olay.'};
  const threshold = bounded(settings.likesPerFps,1,1000000,100), reward = bounded(settings.fpsPerReward,1,1000000,1);
  const accumulated = (Object.hasOwn(state.likeRemainders,user) ? state.likeRemainders[user] : 0) + count;
  const points = Math.floor(accumulated/threshold)*reward;
  Object.defineProperty(state.likeRemainders,user,{value:accumulated%threshold,writable:true,enumerable:true,configurable:true});
  state.likePoints[slot] = Math.min(Number.MAX_SAFE_INTEGER-100000,state.likePoints[slot]+points);
  return record(state,{kind:'like',user,slot,count,points});
}

export function remaining(state, now = Date.now()) {
  return state.phase === 'running' ? Math.max(0, state.endsAt - now) : state.remainingMs;
}

export function restore(saved, profiles, catalog) {
  const fresh = createState(profiles, catalog);
  if (!saved || saved.schema !== 1) return fresh;
  fresh.mode = [2,3,4].includes(saved.mode) ? saved.mode : 4;
  fresh.duration = bounded(saved.duration, 10, 3600, 120); fresh.remainingMs = fresh.duration * 1000;
  fresh.frameStyle=frameStyle(saved.frameStyle).id;
  fresh.scoringMode=saved.scoringMode==='gift-count'?'gift-count':'normal';
  fresh.slotGifts=[...defaultGifts];
  if(Array.isArray(saved.slotGifts)) {
    // Preserve valid choices, but disable ambiguous legacy duplicates instead of scoring twice.
    const seen=new Set();fresh.slotGifts=Array.from({length:4},(_,i)=>{const id=saved.slotGifts[i];if(typeof id!=='string'||!catalog.some(g=>g.id===id)||seen.has(id))return null;seen.add(id);return id;});
  }
  if (Array.isArray(saved.slots) && saved.slots.length === 4 && saved.slots.every(id => id === null || profiles.some(p => p.id === id)) && new Set(saved.slots.filter(Boolean)).size === saved.slots.filter(Boolean).length)
    fresh.slots = saved.slots.map((id,index)=>index<fresh.mode?id:null);
  return fresh;
}
