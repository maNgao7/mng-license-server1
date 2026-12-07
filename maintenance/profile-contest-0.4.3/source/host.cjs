"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __esm = (fn, res, err) => function __init() {
  if (err) throw err[0];
  try {
    return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
  } catch (e) {
    throw err = [e], e;
  }
};
var __commonJS = (cb, mod) => function __require() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// lib/runtime.cjs
var require_runtime = __commonJS({
  "lib/runtime.cjs"(exports2, module2) {
    "use strict";
    var path5 = require("node:path");
    var os = require("node:os");
    var unavailable = () => {
      throw new Error("Profil Yar\u0131\u015Fmas\u0131 TikMnG Launcher \xFCzerinden a\xE7\u0131lmal\u0131d\u0131r.");
    };
    module2.exports = { defaultData: path5.join(os.homedir(), "AppData/Local/TikMnG/profile-contest"), vsPortraitFolders: () => [], createConnection: unavailable, createOverlay: unavailable };
  }
});

// lib/top.mjs
var validId, imagePath, safeWins, TopList;
var init_top = __esm({
  "lib/top.mjs"() {
    validId = (id) => typeof id === "string" && /^[a-z0-9_.]{1,64}$/.test(id);
    imagePath = (value) => typeof value === "string" && (/^\.\/tikmng\/media\/file\/[a-f0-9-]{36}$/.test(value) || /^assets\/photos\/\d+\.(png|jpg|webp)$/.test(value)) ? value : "";
    safeWins = (n) => Number.isSafeInteger(n) && n > 0 && n < Number.MAX_SAFE_INTEGER;
    TopList = class {
      constructor(saved) {
        this.rows = /* @__PURE__ */ new Map();
        this.awarded = /* @__PURE__ */ new Set();
        this.limit = 10;
        if (saved?.schema !== 1) return;
        for (const row of Array.isArray(saved.rows) ? saved.rows : []) {
          if (!validId(row?.id) || !safeWins(row.wins)) continue;
          this.rows.set(row.id, { id: row.id, username: row.id, name: String(row.name || row.id).slice(0, 100), image: imagePath(row.image), wins: row.wins, updatedAt: Number.isSafeInteger(row.updatedAt) ? row.updatedAt : 0 });
        }
        for (const id of Array.isArray(saved.awarded) ? saved.awarded.slice(-4096) : []) if (typeof id === "string" && id.length <= 100) this.awarded.add(id);
        if (Number.isInteger(saved.limit) && saved.limit >= 1 && saved.limit <= 100) this.limit = saved.limit;
      }
      refresh(profile) {
        const row = this.rows.get(profile?.id);
        if (!row) return;
        row.name = String(profile.name || row.name).slice(0, 100);
        const image = imagePath(profile.image);
        if (image) row.image = image;
      }
      add(profile) {
        if (!validId(profile?.id) || profile.source === "demo") return false;
        const row = this.rows.get(profile.id) || { id: profile.id, username: profile.id, name: profile.id, image: "", wins: 0, updatedAt: 0 };
        if (row.wins >= Number.MAX_SAFE_INTEGER - 1) return false;
        row.wins++;
        row.updatedAt = Date.now();
        this.rows.set(row.id, row);
        this.refresh(profile);
        return true;
      }
      award(state, profiles2) {
        if (state.phase !== "finished" || !state.runId || this.awarded.has(state.runId)) return false;
        this.awarded.add(state.runId);
        if (this.awarded.size > 4096) this.awarded.delete(this.awarded.values().next().value);
        if (!state.testRound) for (const index of state.winners) this.add(profiles2.get(state.slots[index]));
        return true;
      }
      snapshot() {
        return { rows: [...this.rows.values()].sort((a, b) => b.wins - a.wins || a.updatedAt - b.updatedAt || a.id.localeCompare(b.id)), limit: this.limit };
      }
      saved() {
        return { schema: 1, rows: [...this.rows.values()], awarded: [...this.awarded], limit: this.limit };
      }
    };
  }
});

// dist/frame-styles.mjs
var frame_styles_exports = {};
__export(frame_styles_exports, {
  animatedFrameStyles: () => animatedFrameStyles,
  applyFrame: () => applyFrame,
  artURL: () => artURL,
  awardAssetId: () => awardAssetId,
  classicFrameStyles: () => classicFrameStyles,
  defaultFrame: () => defaultFrame,
  frameAssetId: () => frameAssetId,
  frameStyle: () => frameStyle,
  frameStyles: () => frameStyles,
  frameURL: () => frameURL,
  frameVariables: () => frameVariables,
  motionMarkup: () => motionMarkup,
  motionVisibility: () => motionVisibility
});
function frameVariables(id) {
  const frame = frameStyle(id), [x, y, width, height] = frame.aperture || [8.79, 8.79, 82.42, 82.42];
  return `--frame-image:url('${cssFrameURL(id)}');--aperture-x:${x}%;--aperture-y:${y}%;--aperture-width:${width}%;--aperture-height:${height}%`;
}
function applyFrame(root2, id) {
  const frame = frameStyle(id);
  root2.dataset.frameStyle = frame.id;
  root2.style.setProperty("--frame-accent", frame.color);
  root2.dataset.frameMaterial = frame.sculpture ? "sculpture" : "flat";
  const [x, y, width, height] = frame.aperture || [8.79, 8.79, 82.42, 82.42];
  for (const [name, value] of Object.entries({ "--frame-image": `url('${cssFrameURL(id)}')`, "--aperture-x": x + "%", "--aperture-y": y + "%", "--aperture-width": width + "%", "--aperture-height": height + "%" })) root2.style.setProperty(name, value);
  for (const layer of root2.querySelectorAll(".frame-motion")) {
    layer.dataset.motion = frame.motion || "none";
    layer.dataset.sculpture = frame.sculpture || "";
    layer.style.setProperty("--motion-color", frame.color);
    layer.style.setProperty("--frame-image", `url('${cssFrameURL(id)}')`);
  }
  for (const image of root2.querySelectorAll(".frame-art")) if (image.getAttribute("src") !== frameURL(frame.id)) image.src = frameURL(frame.id);
}
function motionMarkup(id) {
  const frame = frameStyle(id);
  return `<span class="frame-motion" data-motion="${frame.motion || "none"}" data-sculpture="${frame.sculpture || ""}" style="--motion-color:${frame.color};--frame-image:url('${cssFrameURL(id)}')" aria-hidden="true"><span class="motion-trail"></span><span class="sculpture-sheen"></span><span class="sculpture-jewels"></span>${positions.map(([x, y], index) => `<span class="motion-piece" style="--piece:${index};--x:${x}%;--y:${y}%;--direction:${index % 2 ? 1 : -1}"></span>`).join("")}</span>`;
}
function motionVisibility() {
  const sync = () => document.documentElement.classList.toggle("motion-suspended", document.hidden);
  sync();
  document.addEventListener("visibilitychange", sync);
  return () => document.removeEventListener("visibilitychange", sync);
}
var classicFrameStyles, animatedFrameStyles, frameStyles, defaultFrame, frameStyle, frameAssetId, awardAssetId, artURL, frameURL, cssFrameURL, positions;
var init_frame_styles = __esm({
  "dist/frame-styles.mjs"() {
    classicFrameStyles = [
      { id: "royal", name: "Alt\u0131n Saray", group: "men", color: "#edc36f", pattern: "palace" },
      { id: "pearl", name: "\u0130nci Zarafeti", group: "women", color: "#f6cfdc", pattern: "pearls" },
      { id: "rose", name: "G\xFCl Bah\xE7esi", group: "women", color: "#ee8ca8", pattern: "roses" },
      { id: "diamond", name: "Kristal I\u015F\u0131lt\u0131", group: "women", color: "#b7e2ff", pattern: "crystals" },
      { id: "butterfly", name: "Kelebek", group: "women", color: "#c4a1f7", pattern: "wings" },
      { id: "sakura", name: "Kiraz \xC7i\xE7e\u011Fi", group: "women", color: "#f3a7bd", pattern: "blossom" },
      { id: "carbon", name: "Karbon Z\u0131rh", group: "men", color: "#a6b7c9", pattern: "carbon" },
      { id: "cyber", name: "Siber Mavi", group: "men", color: "#54c8ff", pattern: "circuit" },
      { id: "emerald", name: "Z\xFCmr\xFCt", group: "men", color: "#62d6ad", pattern: "jade" },
      { id: "titan", name: "K\u0131z\u0131l Titan", group: "men", color: "#ff6879", pattern: "titan" },
      { id: "deco", name: "Alt\u0131n Art Deco", group: "all", color: "#f0d58c", pattern: "deco" },
      { id: "aurora", name: "Kutup I\u015F\u0131klar\u0131", group: "all", color: "#7fe2d9", pattern: "waves" },
      { id: "galaxy", name: "Y\u0131ld\u0131z Tozu", group: "all", color: "#c2bbff", pattern: "stars" },
      { id: "mosaic", name: "Renkli Mozaik", group: "all", color: "#f3b861", pattern: "mosaic" },
      { id: "tikmng", name: "TikMnG \u0130mza", group: "all", color: "#419eff", pattern: "signature" }
    ];
    animatedFrameStyles = [
      { id: "cloud-drift", name: "Sultan Saray\u0131", group: "women", color: "#edc36f", pattern: "ottoman", motion: "clouds", sculpture: "sultan", source: "sultan-sarayi.png", aperture: [19.2, 22.6, 61.6, 58.9] },
      { id: "heart-beat", name: "Yakut K\xF6\u015Fk\xFC", group: "women", color: "#efb56d", pattern: "ruby-palace", motion: "hearts", sculpture: "ruby", source: "yakut-kosku.png", aperture: [16.7, 16.9, 66.6, 64.1] },
      { id: "flower-waltz", name: "Lale Devri", group: "women", color: "#eac77a", pattern: "iznik", motion: "flowers", sculpture: "tulip", source: "lale-devri.png", aperture: [20.8, 20.3, 58.4, 57.7] },
      { id: "fairy-wings", name: "Z\xFCmr\xFCt Divan", group: "women", color: "#a3d6aa", pattern: "emerald-divan", motion: "wings", sculpture: "emerald", source: "zumrut-divan.png", aperture: [22.6, 26.3, 54.8, 51.8] },
      { id: "pearl-ripple", name: "\u0130mparatorluk M\xFChr\xFC", group: "women", color: "#f1d293", pattern: "imperial", motion: "pearls", sculpture: "imperial", source: "imparatorluk-muhru.png", aperture: [22.3, 22, 55.4, 54] },
      { id: "meteor-trail", name: "Olimpos", group: "men", color: "#f4d18a", pattern: "olympus", motion: "meteor", sculpture: "olympus", source: "olimpos.png", aperture: [22.5, 18.6, 55, 53.7] },
      { id: "cosmic-orbit", name: "Kozmik Y\xF6r\xFCnge", group: "men", color: "#a0d7ee", pattern: "orbitals", motion: "orbit" },
      { id: "electric-pulse", name: "Elektrik Nabz\u0131", group: "men", color: "#a5d8ff", pattern: "bolts", motion: "electric" },
      { id: "neon-circuit", name: "Neon Ak\u0131\u015F", group: "men", color: "#7ce6c3", pattern: "neon", motion: "runner" },
      { id: "golden-laurel", name: "Alt\u0131n Zafer", group: "men", color: "#edce83", pattern: "laurels", motion: "laurel" },
      { id: "silk-ribbon", name: "\u0130pek Kurdele", group: "all", color: "#96e2d6", pattern: "ribbons", motion: "silk" },
      { id: "firefly-garden", name: "I\u015F\u0131k Bah\xE7esi", group: "all", color: "#e0eaa6", pattern: "garden", motion: "fireflies" },
      { id: "ocean-foam", name: "Deniz K\xF6p\xFC\u011F\xFC", group: "all", color: "#8bdedc", pattern: "ocean", motion: "bubbles" },
      { id: "candy-twist", name: "\u015Eeker R\xFCyas\u0131", group: "all", color: "#f2bad1", pattern: "candy", motion: "candy" },
      { id: "confetti-party", name: "Konfeti \u015E\xF6leni", group: "all", color: "#f2c86e", pattern: "confetti", motion: "confetti" }
    ];
    frameStyles = [...classicFrameStyles, ...animatedFrameStyles];
    defaultFrame = "royal";
    frameStyle = (id) => frameStyles.find((frame) => frame.id === id) || frameStyles[0];
    frameAssetId = (id) => "a48f" + String(frameStyles.indexOf(frameStyle(id)) + 1).padStart(4, "0") + "-bf12-4bb5-8a15-10de9c76fd42";
    awardAssetId = "e75d8f6b-1f11-4a2e-b155-6c5ef3939314";
    artURL = (id) => "./tikmng/media/file/" + id;
    frameURL = (id) => artURL(frameAssetId(id)) + (frameStyle(id).sculpture ? "?v=sculpture-1" : "");
    cssFrameURL = (id) => typeof document === "undefined" ? frameURL(id) : new URL(frameURL(id), document.baseURI).href;
    positions = [[4, 17], [35, 4], [70, 4], [96, 33], [96, 69], [65, 96], [30, 96], [4, 65]];
  }
});

// dist/core.mjs
function createState(profiles2, catalog2) {
  return {
    schema: 1,
    scoringMode: "normal",
    slotGifts: [...defaultGifts],
    mode: 4,
    duration: 120,
    phase: "idle",
    remainingMs: 12e4,
    endsAt: null,
    slots: [null, null, null, null],
    votes: /* @__PURE__ */ Object.create(null),
    giftPoints: [0, 0, 0, 0],
    likePoints: [0, 0, 0, 0],
    likeRemainders: /* @__PURE__ */ Object.create(null),
    processed: [],
    activity: [],
    round: 1,
    runId: "",
    winners: [],
    revision: 0,
    frameStyle: defaultFrame,
    resultEndsAt: null
  };
}
function resetTimer(state, now = Date.now()) {
  state.remainingMs = state.duration * 1e3;
  state.endsAt = state.phase === "running" ? now + state.remainingMs : null;
  if (state.phase === "finished") {
    state.phase = "idle";
    state.winners = [];
    state.resultEndsAt = null;
    state.lastResult = null;
  }
  state.revision++;
  return true;
}
function configureGifts(state, ids, catalog2) {
  if (["running", "paused"].includes(state.phase)) return { ok: false, reason: "Hediyeleri de\u011Fi\u015Ftirmeden \xF6nce turu bitir." };
  if (!Array.isArray(ids) || ids.length !== 4 || ids.some((id) => id !== null && (typeof id !== "string" || !catalog2.some((g) => g.id === id)))) return { ok: false, reason: "Her konum i\xE7in katalogdan bir hediye se\xE7." };
  const selected = ids.filter(Boolean);
  if (new Set(selected).size !== selected.length) return { ok: false, reason: "Ayn\u0131 hediye birden fazla konuma atanamaz." };
  ids.forEach((id, i) => {
    if (giftCountMode(state) && id !== state.slotGifts?.[i]) state.giftPoints[i] = 0;
  });
  state.slotGifts = [...ids];
  state.revision++;
  return { ok: true };
}
function scores(state) {
  const votes = [0, 0, 0, 0];
  for (const slot of Object.values(state.votes)) if (Number.isInteger(slot) && slot >= 0 && slot < state.mode) votes[slot]++;
  return votes.map((count2, slot) => ({ votes: count2, gifts: state.giftPoints[slot], likes: giftCountMode(state) ? 0 : state.likePoints?.[slot] || 0, total: state.giftPoints[slot] + (giftCountMode(state) ? 0 : state.likePoints?.[slot] || 0) }));
}
function finish(state, now = Date.now()) {
  if (!["running", "paused"].includes(state.phase)) return false;
  const indices = giftCountMode(state) ? configuredSlots(state) : activeSlots(state), totals = scores(state), high = Math.max(0, ...indices.map((i) => totals[i].total));
  state.phase = "finished";
  state.remainingMs = 0;
  state.endsAt = null;
  state.resultEndsAt = now + 8e3;
  state.winners = high > 0 ? indices.filter((i) => totals[i].total === high) : [];
  state.lastResult = { totals: totals.map((row) => ({ ...row })), winners: [...state.winners], endedAt: now };
  state.revision++;
  return true;
}
function tick(state, now = Date.now()) {
  if (!giftCountMode(state) && state.phase === "finished" && Number.isFinite(state.resultEndsAt) && now >= state.resultEndsAt) {
    nextRound(state);
    return true;
  }
  if (state.phase !== "running") return false;
  state.remainingMs = Math.max(0, state.endsAt - now);
  return state.remainingMs === 0 ? finish(state, now) : false;
}
function remember(state, kind, id) {
  if (!id) return true;
  const key = kind + ":" + String(id).slice(0, 160);
  if (state.processed.includes(key)) return false;
  state.processed.push(key);
  if (state.processed.length > 2048) state.processed.shift();
  return true;
}
function record(state, entry) {
  state.activity.unshift({ ...entry, id: state.revision + "-" + state.activity.length });
  state.activity = state.activity.slice(0, 30);
  state.revision++;
  return { ok: true, ...entry };
}
function start(state, now = Date.now()) {
  if (state.phase !== "idle") return { ok: false, reason: "\xD6nce yeni turu haz\u0131rla." };
  const selected = activeSlots(state).map((i) => state.slots[i]);
  if (giftCountMode(state) ? configuredSlots(state).length < 2 : selected.length < 2) return { ok: false, reason: giftCountMode(state) ? "En az iki konuma hediye se\xE7." : "En az iki izleyici se\xE7." };
  if (new Set(selected).size !== selected.length) return { ok: false, reason: "Ayn\u0131 profil iki kez yar\u0131\u015Famaz." };
  if (giftCountMode(state)) resetTimer(state, now);
  else reset(state);
  state.phase = "running";
  state.endsAt = now + state.duration * 1e3;
  state.runId = state.round + ":" + now + ":" + state.revision;
  return { ok: true };
}
function pause(state, now = Date.now()) {
  tick(state, now);
  if (state.phase === "running") {
    state.remainingMs = Math.max(0, state.endsAt - now);
    state.endsAt = null;
    state.phase = "paused";
  } else if (state.phase === "paused") {
    state.endsAt = now + state.remainingMs;
    state.phase = "running";
  } else return false;
  state.revision++;
  return true;
}
function reset(state) {
  state.phase = "idle";
  state.remainingMs = state.duration * 1e3;
  state.endsAt = null;
  state.votes = /* @__PURE__ */ Object.create(null);
  state.giftPoints = [0, 0, 0, 0];
  state.likePoints = [0, 0, 0, 0];
  state.likeRemainders = /* @__PURE__ */ Object.create(null);
  state.testRound = false;
  state.processed = [];
  state.activity = [];
  state.winners = [];
  state.runId = "";
  state.resultEndsAt = null;
  state.lastResult = null;
  state.revision++;
}
function nextRound(state) {
  const winners = new Set(state.phase === "finished" ? state.winners : []);
  if (!giftCountMode(state)) state.slots = state.slots.map((id, index) => winners.has(index) && index < state.mode ? id : null);
  reset(state);
  state.round++;
}
function setMode(state, mode) {
  if (["running", "paused"].includes(state.phase)) return false;
  state.mode = [2, 3, 4].includes(Number(mode)) ? Number(mode) : 4;
  state.slots = state.slots.map((id, index) => index < state.mode ? id : null);
  reset(state);
  return true;
}
function assign(state, slot, profileId) {
  if (["running", "paused"].includes(state.phase) || !Number.isInteger(slot) || slot < 0 || slot >= state.mode || typeof profileId !== "string" || !profileId) return false;
  const previous = state.slots[slot], other = state.slots.indexOf(profileId);
  if (other !== -1 && other !== slot) state.slots[other] = previous;
  state.slots[slot] = profileId;
  if (!giftCountMode(state)) reset(state);
  else state.revision++;
  return true;
}
function unassign(state, slot) {
  if (["running", "paused"].includes(state.phase) || !Number.isInteger(slot) || slot < 0 || slot >= state.mode) return false;
  state.slots[slot] = null;
  if (!giftCountMode(state)) reset(state);
  else state.revision++;
  return true;
}
function vote(state, event, now = Date.now()) {
  tick(state, now);
  if (giftCountMode(state)) return { ok: false, reason: "Hediye adedi yorum tercihinden ba\u011F\u0131ms\u0131zd\u0131r." };
  if (state.phase !== "running") return { ok: false, reason: "Oylama a\xE7\u0131k de\u011Fil." };
  const user = normalizeUser(event.user), text = String(event.text ?? "").trim();
  if (!user || !/^[1-4]$/.test(text)) return { ok: false, reason: "Ge\xE7erli oy yok." };
  const slot = Number(text) - 1;
  if (slot >= state.mode || !state.slots[slot]) return { ok: false, reason: "Bu \xE7er\xE7eve yar\u0131\u015Fmada yok." };
  if (!remember(state, "vote", event.id)) return { ok: false, reason: "Tekrarlanan olay." };
  const previous = Object.hasOwn(state.votes, user) ? state.votes[user] : void 0;
  if (previous === slot) return { ok: false, unchanged: true, reason: "Tercih zaten " + text + "." };
  Object.defineProperty(state.votes, user, { value: slot, writable: true, enumerable: true, configurable: true });
  return record(state, { kind: "vote", user, slot, previous, points: 0, moved: previous !== void 0 });
}
function gift(state, event, now = Date.now()) {
  tick(state, now);
  if (giftCountMode(state)) {
    if (!["running", "paused"].includes(state.phase)) return { ok: false, reason: "Tur etkin de\u011Fil." };
    const matching = configuredSlots(state).filter((i) => state.slotGifts[i] === String(event.giftId));
    if (matching.length !== 1) return { ok: false, reason: matching.length ? "Ayn\u0131 hediye birden fazla konuma atanm\u0131\u015F." : "Bu hediye bir konuma atanmam\u0131\u015F." };
    const repeat2 = Number(event.repeat ?? 1);
    if (!Number.isSafeInteger(repeat2) || repeat2 < 1 || repeat2 > 2147483647) return { ok: false, reason: "Ge\xE7erli hediye adedi yok." };
    if (!event.id) return { ok: false, reason: "Tekil hediye olay kimli\u011Fi yok." };
    if (!remember(state, "gift", event.id)) return { ok: false, reason: "Tekrarlanan olay." };
    const slot2 = matching[0];
    state.giftPoints[slot2] = Math.min(Number.MAX_SAFE_INTEGER - 1e5, state.giftPoints[slot2] + repeat2);
    return record(state, { kind: "gift", user: normalizeUser(event.user), slot: slot2, giftId: String(event.giftId), giftName: String(event.giftName || "").slice(0, 128), repeat: repeat2, points: repeat2 });
  }
  if (state.phase !== "running") return { ok: false, reason: "Oylama a\xE7\u0131k de\u011Fil." };
  const user = normalizeUser(event.user), slot = Object.hasOwn(state.votes, user) ? state.votes[user] : void 0;
  if (slot === void 0 || slot >= state.mode || !state.slots[slot]) return { ok: false, reason: "Bu izleyicinin aktif tercihi yok." };
  if (!Number.isSafeInteger(event.coinValue) || event.coinValue <= 0) return { ok: false, reason: "Hediyenin coin bilgisi al\u0131namad\u0131." };
  if (!remember(state, "gift", event.id)) return { ok: false, reason: "Tekrarlanan olay." };
  const repeat = bounded(event.repeat ?? 1, 1, 1e4, 1), points = Math.min(1e6, event.coinValue) * repeat;
  state.giftPoints[slot] = Math.min(Number.MAX_SAFE_INTEGER - 1e5, state.giftPoints[slot] + points);
  return record(state, { kind: "gift", user, slot, giftId: String(event.giftId), giftName: String(event.giftName || "").slice(0, 128), repeat, points });
}
function like(state, event, settings = {}, now = Date.now()) {
  tick(state, now);
  if (giftCountMode(state)) return { ok: false, reason: "Hediye adedine be\u011Feni eklenmez." };
  if (state.phase !== "running") return { ok: false, reason: "Yar\u0131\u015Fma a\xE7\u0131k de\u011Fil." };
  const user = normalizeUser(event.user), slot = Object.hasOwn(state.votes, user) ? state.votes[user] : void 0;
  if (slot === void 0 || slot >= state.mode || !state.slots[slot]) return { ok: false, reason: "Bu izleyicinin aktif tercihi yok." };
  const count2 = Number(event.count);
  if (!Number.isSafeInteger(count2) || count2 <= 0 || count2 > 1e6) return { ok: false, reason: "Ge\xE7erli be\u011Feni say\u0131s\u0131 yok." };
  if (!remember(state, "like", event.id)) return { ok: false, reason: "Tekrarlanan olay." };
  const threshold = bounded(settings.likesPerFps, 1, 1e6, 100), reward = bounded(settings.fpsPerReward, 1, 1e6, 1);
  const accumulated = (Object.hasOwn(state.likeRemainders, user) ? state.likeRemainders[user] : 0) + count2;
  const points = Math.floor(accumulated / threshold) * reward;
  Object.defineProperty(state.likeRemainders, user, { value: accumulated % threshold, writable: true, enumerable: true, configurable: true });
  state.likePoints[slot] = Math.min(Number.MAX_SAFE_INTEGER - 1e5, state.likePoints[slot] + points);
  return record(state, { kind: "like", user, slot, count: count2, points });
}
function remaining(state, now = Date.now()) {
  return state.phase === "running" ? Math.max(0, state.endsAt - now) : state.remainingMs;
}
function restore(saved, profiles2, catalog2) {
  const fresh = createState(profiles2, catalog2);
  if (!saved || saved.schema !== 1) return fresh;
  fresh.mode = [2, 3, 4].includes(saved.mode) ? saved.mode : 4;
  fresh.duration = bounded(saved.duration, 10, 3600, 120);
  fresh.remainingMs = fresh.duration * 1e3;
  fresh.frameStyle = frameStyle(saved.frameStyle).id;
  fresh.scoringMode = saved.scoringMode === "gift-count" ? "gift-count" : "normal";
  fresh.slotGifts = [...defaultGifts];
  if (Array.isArray(saved.slotGifts)) {
    const seen = /* @__PURE__ */ new Set();
    fresh.slotGifts = Array.from({ length: 4 }, (_, i) => {
      const id = saved.slotGifts[i];
      if (typeof id !== "string" || !catalog2.some((g) => g.id === id) || seen.has(id)) return null;
      seen.add(id);
      return id;
    });
  }
  if (Array.isArray(saved.slots) && saved.slots.length === 4 && saved.slots.every((id) => id === null || profiles2.some((p) => p.id === id)) && new Set(saved.slots.filter(Boolean)).size === saved.slots.filter(Boolean).length)
    fresh.slots = saved.slots.map((id, index) => index < fresh.mode ? id : null);
  return fresh;
}
var normalizeUser, bounded, activeSlots, giftCountMode, defaultGifts, configuredSlots;
var init_core = __esm({
  "dist/core.mjs"() {
    init_frame_styles();
    normalizeUser = (value) => String(value ?? "").trim().replace(/^@/, "").toLowerCase().slice(0, 64);
    bounded = (value, min, max, fallback) => Number.isFinite(Number(value)) ? Math.max(min, Math.min(max, Math.trunc(Number(value)))) : fallback;
    activeSlots = (state) => state.slots.slice(0, state.mode).flatMap((id, index) => id ? [index] : []);
    giftCountMode = (state) => state.scoringMode === "gift-count";
    defaultGifts = ["5655", "5269", "5303", "7168"];
    configuredSlots = (state) => Array.from({ length: state.mode }, (_, i) => i).filter((i) => state.slotGifts?.[i]);
  }
});

// dist/data.mjs
var profiles, catalog;
var init_data = __esm({
  "dist/data.mjs"() {
    profiles = [{ "id": "_simgergtrk", "name": "Simge", "image": "assets/logo.png" }, { "id": "_emircanonat", "name": "Emir", "image": "assets/logo.png" }, { "id": "_d_o_g_u_s", "name": "Do\u011Fu\u015F", "image": "assets/logo.png" }, { "id": "__yusuf_o6lll", "name": "Yusuf", "image": "assets/logo.png" }, { "id": "_wanted48", "name": "Wanted", "image": "assets/logo.png" }, { "id": "._._.civciv", "name": "Civciv", "image": "assets/logo.png" }, { "id": ".haciyefs", "name": "Hac\u0131", "image": "assets/logo.png" }, { "id": "07mehme.t", "name": "Mehmet", "image": "assets/logo.png" }];
    catalog = [{ "id": "231955", "name": "Aferin", "coins": 1, "image": "assets/gifts/231955.png" }, { "id": "231956", "name": "Alk\u0131\u015F", "coins": 1, "image": "assets/gifts/231956.png" }, { "id": "6926", "name": "Basket Topu", "coins": 1, "image": "assets/gifts/6926.png" }, { "id": "7934", "name": "Beni Sev", "coins": 1, "image": "assets/gifts/7934.png" }, { "id": "10602", "name": "Beyaz G\xFCl", "coins": 1, "image": "assets/gifts/10602.png" }, { "id": "1296800", "name": "Cad\u0131lar Bayram\u0131 havas\u0131", "coins": 1, "image": "assets/gifts/1296800.png" }, { "id": "58213", "name": "coldy", "coins": 1, "image": "assets/gifts/58213.png" }, { "id": "1347195", "name": "Deniz Kabu\u011Fu", "coins": 1, "image": "assets/gifts/1347195.png" }, { "id": "973040", "name": "Denizy\u0131ld\u0131z\u0131", "coins": 1, "image": "assets/gifts/973040.png" }, { "id": "9097", "name": "Do\u011Fum g\xFCn\xFC pastas\u0131", "coins": 1, "image": "assets/gifts/9097.png" }, { "id": "16381", "name": "Dolce Vita", "coins": 1, "image": "assets/gifts/16381.png" }, { "id": "16379", "name": "Domates Tom", "coins": 1, "image": "assets/gifts/16379.png" }, { "id": "5827", "name": "Dondurma K\xFClah\u0131", "coins": 1, "image": "assets/gifts/5827.png" }, { "id": "19439", "name": "Eskiler", "coins": 1, "image": "assets/gifts/19439.png" }, { "id": "6064", "name": "GG", "coins": 1, "image": "assets/gifts/6064.png" }, { "id": "8723", "name": "G\xF6kku\u015Fa\u011F\u0131", "coins": 1, "image": "assets/gifts/8723.png" }, { "id": "19446", "name": "G\xF6z k\u0131rpma", "coins": 1, "image": "assets/gifts/19446.png" }, { "id": "13298", "name": "G\xF6z K\u0131rpma B\xFCy\xFCs\xFC", "coins": 1, "image": "assets/gifts/13298.png" }, { "id": "1374221", "name": "G\xF6ze G\xF6z", "coins": 1, "image": "assets/gifts/1374221.png" }, { "id": "5655", "name": "G\xFCl", "coins": 1, "image": "assets/gifts/5655.png" }, { "id": "1429010", "name": "Hamsa Korumas\u0131", "coins": 1, "image": "assets/gifts/1429010.png" }, { "id": "16212", "name": "Haval\u0131", "coins": 1, "image": "assets/gifts/16212.png" }, { "id": "637990", "name": "Hazine Yoncas\u0131", "coins": 1, "image": "assets/gifts/637990.png" }, { "id": "56560", "name": "\u0130lk G\xFCl\xFCm", "coins": 1, "image": "assets/gifts/56560.png" }, { "id": "17480", "name": "Kahve", "coins": 1, "image": "assets/gifts/17480.png" }, { "id": "6247", "name": "Kalp", "coins": 1, "image": "assets/gifts/6247.png" }, { "id": "10448", "name": "Kalp Bulutu", "coins": 1, "image": "assets/gifts/10448.png" }, { "id": "919346", "name": "Kar\u015F\u0131lama Kahvesi", "coins": 1, "image": "assets/gifts/919346.png" }, { "id": "9383", "name": "K\u0131rm\u0131z\u0131 Biber", "coins": 1, "image": "assets/gifts/9383.png" }, { "id": "59313", "name": "K\u0131rm\u0131z\u0131 \u015Eim\u015Fek", "coins": 1, "image": "assets/gifts/59313.png" }, { "id": "6277", "name": "Klaket", "coins": 1, "image": "assets/gifts/6277.png" }, { "id": "15578", "name": "Koruyucu Kanatlar", "coins": 1, "image": "assets/gifts/15578.png" }, { "id": "12355", "name": "Kul\xFCp Tezah\xFCrat\u0131", "coins": 1, "image": "assets/gifts/12355.png" }, { "id": "153750", "name": "Kul\xFCp Tezah\xFCrat\u0131", "coins": 1, "image": "assets/gifts/153750.png" }, { "id": "15948", "name": "Lale", "coins": 1, "image": "assets/gifts/15948.png" }, { "id": "6788", "name": "Lazer \xC7ubu\u011Fu", "coins": 1, "image": "assets/gifts/6788.png" }, { "id": "1190496", "name": "LUVE Deste\u011Fi", "coins": 1, "image": "assets/gifts/1190496.png" }, { "id": "946640", "name": "LUVX Deste\u011Fi", "coins": 1, "image": "assets/gifts/946640.png" }, { "id": "16111", "name": "Mamma Mia", "coins": 1, "image": "assets/gifts/16111.png" }, { "id": "1167779", "name": "Mantap", "coins": 1, "image": "assets/gifts/1167779.png" }, { "id": "1167769", "name": "Mate Melodisi", "coins": 1, "image": "assets/gifts/1167769.png" }, { "id": "59511", "name": "Mavi \u015Eim\u015Fek", "coins": 1, "image": "assets/gifts/59511.png" }, { "id": "1347121", "name": "Mirwas Ritmi", "coins": 1, "image": "assets/gifts/1347121.png" }, { "id": "133119", "name": "Music on Stage", "coins": 1, "image": "assets/gifts/133119.png" }, { "id": "17085", "name": "M\xFCzik Alb\xFCm\xFC", "coins": 1, "image": "assets/gifts/17085.png" }, { "id": "7832", "name": "\xD6p\xFCc\xFCk atmak", "coins": 1, "image": "assets/gifts/7832.png" }, { "id": "10716", "name": "\xD6p\xFCc\xFCk atmak", "coins": 1, "image": "assets/gifts/10716.png" }, { "id": "17338", "name": "Parl\u0131yorsun!", "coins": 1, "image": "assets/gifts/17338.png" }, { "id": "6784", "name": "Pasta Dilimi", "coins": 1, "image": "assets/gifts/6784.png" }, { "id": "19438", "name": "Pop", "coins": 1, "image": "assets/gifts/19438.png" }, { "id": "13651", "name": "Pop\xFCler Ol", "coins": 1, "image": "assets/gifts/13651.png" }, { "id": "165819", "name": "Portakal suyu", "coins": 1, "image": "assets/gifts/165819.png" }, { "id": "5868", "name": "R\xFCzg\xE2r g\xFCl\xFC", "coins": 1, "image": "assets/gifts/5868.png" }, { "id": "14785", "name": "Sabah \xC7i\xE7e\u011Fi", "coins": 1, "image": "assets/gifts/14785.png" }, { "id": "59512", "name": "Sar\u0131 \u015Eim\u015Fek", "coins": 1, "image": "assets/gifts/59512.png" }, { "id": "6890", "name": "Seni seviyorum", "coins": 1, "image": "assets/gifts/6890.png" }, { "id": "15231", "name": "Seni seviyorum", "coins": 1, "image": "assets/gifts/15231.png" }, { "id": "19441", "name": "Serbest stil", "coins": 1, "image": "assets/gifts/19441.png" }, { "id": "1381708", "name": "S\u0131cak Hava Balonu", "coins": 1, "image": "assets/gifts/1381708.png" }, { "id": "13282", "name": "Slay", "coins": 1, "image": "assets/gifts/13282.png" }, { "id": "16102", "name": "Steven Wingman", "coins": 1, "image": "assets/gifts/16102.png" }, { "id": "13059", "name": "Suudi Arabistan Sevgisi", "coins": 1, "image": "assets/gifts/13059.png" }, { "id": "6246", "name": "S\xFCper", "coins": 1, "image": "assets/gifts/6246.png" }, { "id": "15232", "name": "S\xFCpersin", "coins": 1, "image": "assets/gifts/15232.png" }, { "id": "6652", "name": "\u015Eim\u015Fek", "coins": 1, "image": "assets/gifts/6652.png" }, { "id": "5269", "name": "TikTok", "coins": 1, "image": "assets/gifts/5269.png" }, { "id": "18461", "name": "Topluluk Hediyesi", "coins": 1, "image": "assets/gifts/18461.png" }, { "id": "17712", "name": "Topluluk Kalbi", "coins": 1, "image": "assets/gifts/17712.png" }, { "id": "6649", "name": "T\xFCm G\xFCc\xFCn\xFC G\xF6ster", "coins": 1, "image": "assets/gifts/6649.png" }, { "id": "59881", "name": "Umut K\u0131r\u0131nt\u0131s\u0131", "coins": 1, "image": "assets/gifts/59881.png" }, { "id": "15579", "name": "Uzayl\u0131 Evcil Hayvan", "coins": 1, "image": "assets/gifts/15579.png" }, { "id": "15724", "name": "White Dove", "coins": 1, "image": "assets/gifts/15724.png" }, { "id": "9087", "name": "Yanan kalp", "coins": 1, "image": "assets/gifts/9087.png" }, { "id": "5593", "name": "Zencefilli Kalp", "coins": 1, "image": "assets/gifts/5593.png" }, { "id": "9139", "name": "Ekip Bilekli\u011Fi", "coins": 2, "image": "assets/gifts/9139.png" }, { "id": "16709", "name": "S\xFCper", "coins": 2, "image": "assets/gifts/16709.png" }, { "id": "1137702", "name": '"Bir Daha" Bileti', "coins": 5, "image": "assets/gifts/1137702.png" }, { "id": "7136", "name": "Alt\u0131n Oyuncu", "coins": 5, "image": "assets/gifts/7136.png" }, { "id": "19447", "name": "A\u015F\u0131r\u0131 tepki", "coins": 5, "image": "assets/gifts/19447.png" }, { "id": "919386", "name": "A\u015Fk Kokusu", "coins": 5, "image": "assets/gifts/919386.png" }, { "id": "5319", "name": "Blue Bead", "coins": 5, "image": "assets/gifts/5319.png" }, { "id": "167001", "name": "Dalga Bi\xE7imli Havai Fi\u015Fek", "coins": 5, "image": "assets/gifts/167001.png" }, { "id": "6416", "name": "Damla \xC7ikolatal\u0131 Kurabiye", "coins": 5, "image": "assets/gifts/6416.png" }, { "id": "105781", "name": "D\xF6nen Top", "coins": 5, "image": "assets/gifts/105781.png" }, { "id": "5487", "name": "Finger Heart", "coins": 5, "image": "assets/gifts/5487.png" }, { "id": "19445", "name": "\u0130simle selamlama", "coins": 5, "image": "assets/gifts/19445.png" }, { "id": "440713", "name": "Kahverengi Pati", "coins": 5, "image": "assets/gifts/440713.png" }, { "id": "7707", "name": "maviyim", "coins": 5, "image": "assets/gifts/7707.png" }, { "id": "7501", "name": "Merhaba Gezgin", "coins": 5, "image": "assets/gifts/7501.png" }, { "id": "1035742", "name": "Roket", "coins": 5, "image": "assets/gifts/1035742.png" }, { "id": "14786", "name": "\u015Eeftali", "coins": 5, "image": "assets/gifts/14786.png" }, { "id": "10604", "name": "Tofu", "coins": 5, "image": "assets/gifts/10604.png" }, { "id": "5994", "name": "T\xFCrk kahvesi", "coins": 5, "image": "assets/gifts/5994.png" }, { "id": "118812", "name": "\u0130lahi Parmaklar", "coins": 6, "image": "assets/gifts/118812.png" }, { "id": "9622", "name": "Alk\u0131\u015F", "coins": 9, "image": "assets/gifts/9622.png" }, { "id": "12356", "name": "Kul\xFCp G\xFCc\xFC", "coins": 9, "image": "assets/gifts/12356.png" }, { "id": "153751", "name": "Kul\xFCp G\xFCc\xFC", "coins": 9, "image": "assets/gifts/153751.png" }, { "id": "8243", "name": "Ne\u015Felen", "coins": 9, "image": "assets/gifts/8243.png" }, { "id": "16690", "name": "S\xFCper Pop\xFCler", "coins": 9, "image": "assets/gifts/16690.png" }, { "id": "19448", "name": "A\u011F\u0131r \xE7ekim", "coins": 10, "image": "assets/gifts/19448.png" }, { "id": "5853", "name": "Alt\u0131n Boks Eldivenleri", "coins": 10, "image": "assets/gifts/5853.png" }, { "id": "9458", "name": "ASMR Zaman\u0131", "coins": 10, "image": "assets/gifts/9458.png" }, { "id": "6544", "name": "Buzlu Meyve", "coins": 10, "image": "assets/gifts/6544.png" }, { "id": "231882", "name": "CANLI Yay\u0131n \u015Eark\u0131lar\u0131", "coins": 10, "image": "assets/gifts/231882.png" }, { "id": "1143818", "name": "Cesaret iksiri", "coins": 10, "image": "assets/gifts/1143818.png" }, { "id": "51281", "name": "DJ Pla\u011F\u0131", "coins": 10, "image": "assets/gifts/51281.png" }, { "id": "10990", "name": "Dondurmal\u0131 patates", "coins": 10, "image": "assets/gifts/10990.png" }, { "id": "9947", "name": "Dostluk Kolyesi", "coins": 10, "image": "assets/gifts/9947.png" }, { "id": "6777", "name": "D\xFCd\xFCk", "coins": 10, "image": "assets/gifts/6777.png" }, { "id": "11108", "name": "EWC", "coins": 10, "image": "assets/gifts/11108.png" }, { "id": "544253", "name": "G\xF6rd\xFC\u011F\xFCm\xFC Be\u011Fendim", "coins": 10, "image": "assets/gifts/544253.png" }, { "id": "638002", "name": "Hazine Anahtar\u0131", "coins": 10, "image": "assets/gifts/638002.png" }, { "id": "5282", "name": "Kalp", "coins": 10, "image": "assets/gifts/5282.png" }, { "id": "10521", "name": "Kiraz \xC7i\xE7ekli Tav\u015Fan", "coins": 10, "image": "assets/gifts/10521.png" }, { "id": "6560", "name": "K\xFC\xE7\xFCk Dino", "coins": 10, "image": "assets/gifts/6560.png" }, { "id": "1321068", "name": "LIVE Ranking Ticket", "coins": 10, "image": "assets/gifts/1321068.png" }, { "id": "231957", "name": "Mahrem Yak\u0131nl\u0131k", "coins": 10, "image": "assets/gifts/231957.png" }, { "id": "59314", "name": "Muz Kabu\u011Fu", "coins": 10, "image": "assets/gifts/59314.png" }, { "id": "8913", "name": "Rosa", "coins": 10, "image": "assets/gifts/8913.png" }, { "id": "166996", "name": "Seni seviyorum", "coins": 10, "image": "assets/gifts/166996.png" }, { "id": "13300", "name": "Sevgi Dolu Bak\u0131\u015F", "coins": 10, "image": "assets/gifts/13300.png" }, { "id": "1354579", "name": "Sihirli T\xFCy", "coins": 10, "image": "assets/gifts/1354579.png" }, { "id": "1213439", "name": "Sincap", "coins": 10, "image": "assets/gifts/1213439.png" }, { "id": "440717", "name": "Siyah Pati", "coins": 10, "image": "assets/gifts/440717.png" }, { "id": "18107", "name": "Stil Dokunu\u015Fu", "coins": 10, "image": "assets/gifts/18107.png" }, { "id": "231958", "name": "Yok Art\u0131k", "coins": 10, "image": "assets/gifts/231958.png" }, { "id": "15063", "name": "Yolculuk Bileti", "coins": 10, "image": "assets/gifts/15063.png" }, { "id": "19443", "name": "Bravo!", "coins": 15, "image": "assets/gifts/19443.png" }, { "id": "1462721", "name": "Live Up Earth", "coins": 15, "image": "assets/gifts/1462721.png" }, { "id": "1329117", "name": "\u015Eark\u0131 S\xF6z\xFC Postas\u0131", "coins": 15, "image": "assets/gifts/1329117.png" }, { "id": "626056", "name": "Y\u0131ld\u0131z\u0131ma Tebrikler", "coins": 15, "image": "assets/gifts/626056.png" }, { "id": "17473", "name": "Buket", "coins": 20, "image": "assets/gifts/17473.png" }, { "id": "1473093", "name": "Huh?", "coins": 20, "image": "assets/gifts/1473093.png" }, { "id": "626064", "name": "Ke\xE7i Sokak M\xFCzisyeni", "coins": 20, "image": "assets/gifts/626064.png" }, { "id": "1473098", "name": "LOL", "coins": 20, "image": "assets/gifts/1473098.png" }, { "id": "1354581", "name": "Mantar", "coins": 20, "image": "assets/gifts/1354581.png" }, { "id": "1473091", "name": "No Comment", "coins": 20, "image": "assets/gifts/1473091.png" }, { "id": "5658", "name": "Parf\xFCm", "coins": 20, "image": "assets/gifts/5658.png" }, { "id": "1473095", "name": "Rage Mode", "coins": 20, "image": "assets/gifts/1473095.png" }, { "id": "14115", "name": "S \xC7i\xE7ekler", "coins": 20, "image": "assets/gifts/14115.png" }, { "id": "1473096", "name": "Tiny Blush", "coins": 20, "image": "assets/gifts/1473096.png" }, { "id": "59315", "name": "Trafik Konisi", "coins": 20, "image": "assets/gifts/59315.png" }, { "id": "15509", "name": "Yaz G\xFCne\u015Fi", "coins": 20, "image": "assets/gifts/15509.png" }, { "id": "5780", "name": "\xC7i\xE7ek demeti", "coins": 30, "image": "assets/gifts/5780.png" }, { "id": "5879", "name": "Donat", "coins": 30, "image": "assets/gifts/5879.png" }, { "id": "1354583", "name": "Enerji Damlas\u0131", "coins": 30, "image": "assets/gifts/1354583.png" }, { "id": "59316", "name": "Enerji Kaps\xFCl\xFC", "coins": 30, "image": "assets/gifts/59316.png" }, { "id": "17490", "name": "Kapibara", "coins": 30, "image": "assets/gifts/17490.png" }, { "id": "1213441", "name": "S\u0131cak Kakao", "coins": 30, "image": "assets/gifts/1213441.png" }, { "id": "1429000", "name": "Tehlike Savar", "coins": 30, "image": "assets/gifts/1429000.png" }, { "id": "16791", "name": "U make Miso happy!", "coins": 30, "image": "assets/gifts/16791.png" }, { "id": "16737", "name": "You are my Jam", "coins": 30, "image": "assets/gifts/16737.png" }, { "id": "16736", "name": "You are on a Roll", "coins": 30, "image": "assets/gifts/16736.png" }, { "id": "17826", "name": "Bagel", "coins": 35, "image": "assets/gifts/17826.png" }, { "id": "8259", "name": "\u0130\u015Faret dili a\u015Fk\u0131", "coins": 49, "image": "assets/gifts/8259.png" }, { "id": "5303", "name": "\xC7ay", "coins": 50, "image": "assets/gifts/5303.png" }, { "id": "127088", "name": "Tek Vuru\u015F", "coins": 70, "image": "assets/gifts/127088.png" }, { "id": "15949", "name": "Harika", "coins": 88, "image": "assets/gifts/15949.png" }, { "id": "10300", "name": "Kelebek", "coins": 88, "image": "assets/gifts/10300.png" }, { "id": "12495", "name": "Kelebek", "coins": 88, "image": "assets/gifts/12495.png" }, { "id": "9575", "name": "Aile", "coins": 90, "image": "assets/gifts/9575.png" }, { "id": "11495", "name": "Aile", "coins": 90, "image": "assets/gifts/11495.png" }, { "id": "11180", "name": "A\u015Fk Boyas\u0131", "coins": 99, "image": "assets/gifts/11180.png" }, { "id": "14053", "name": "A\u015Fk Yay\u0131", "coins": 99, "image": "assets/gifts/14053.png" }, { "id": "14109", "name": "A\u015Fk\u0131n \u0130\u015Fareti", "coins": 99, "image": "assets/gifts/14109.png" }, { "id": "17922", "name": "Cazibe Yay\u0131", "coins": 99, "image": "assets/gifts/17922.png" }, { "id": "127098", "name": "Dengeleyici", "coins": 99, "image": "assets/gifts/127098.png" }, { "id": "56382", "name": "Do\u011Fum G\xFCn\xFC \u015Eapkas\u0131", "coins": 99, "image": "assets/gifts/56382.png" }, { "id": "17105", "name": "Dondurma K\xE2sesi", "coins": 99, "image": "assets/gifts/17105.png" }, { "id": "282739", "name": "Fiesta Akordeonu", "coins": 99, "image": "assets/gifts/282739.png" }, { "id": "7883", "name": "Gitar", "coins": 99, "image": "assets/gifts/7883.png" }, { "id": "232593", "name": "Groove Gitar", "coins": 99, "image": "assets/gifts/232593.png" }, { "id": "437561", "name": "\u0130nci Melodileri", "coins": 99, "image": "assets/gifts/437561.png" }, { "id": "842718", "name": "\u0130nek Ka\xE7\u0131rma", "coins": 99, "image": "assets/gifts/842718.png" }, { "id": "1167772", "name": "\u0130yile\u015Ftirici Sape", "coins": 99, "image": "assets/gifts/1167772.png" }, { "id": "5659", "name": "K\xE2\u011F\u0131ttan Turna", "coins": 99, "image": "assets/gifts/5659.png" }, { "id": "6661", "name": "Kalbinden \xD6perim", "coins": 99, "image": "assets/gifts/6661.png" }, { "id": "13058", "name": "Kalp Suudi Arabistan", "coins": 99, "image": "assets/gifts/13058.png" }, { "id": "8130", "name": "K\xF6p\xFCk Tabancas\u0131", "coins": 99, "image": "assets/gifts/8130.png" }, { "id": "12357", "name": "Kul\xFCp Zaferi", "coins": 99, "image": "assets/gifts/12357.png" }, { "id": "153753", "name": "Kul\xFCp Zaferi", "coins": 99, "image": "assets/gifts/153753.png" }, { "id": "6097", "name": "K\xFC\xE7\xFCk Ta\xE7", "coins": 99, "image": "assets/gifts/6097.png" }, { "id": "127090", "name": "Lanetli \u015Eut", "coins": 99, "image": "assets/gifts/127090.png" }, { "id": "170507", "name": "Melodi \xC7i\xE7e\u011Fi", "coins": 99, "image": "assets/gifts/170507.png" }, { "id": "16319", "name": "Minik Kanat", "coins": 99, "image": "assets/gifts/16319.png" }, { "id": "1328548", "name": "Pad Master", "coins": 99, "image": "assets/gifts/1328548.png" }, { "id": "1167765", "name": "Quena Esintisi", "coins": 99, "image": "assets/gifts/1167765.png" }, { "id": "13087", "name": "Sak\u0131z", "coins": 99, "image": "assets/gifts/13087.png" }, { "id": "1329196", "name": "Saray Kanunu", "coins": 99, "image": "assets/gifts/1329196.png" }, { "id": "127094", "name": "Sars\u0131nt\u0131", "coins": 99, "image": "assets/gifts/127094.png" }, { "id": "14656", "name": "Selamla\u015Fan Kalp", "coins": 99, "image": "assets/gifts/14656.png" }, { "id": "12678", "name": "Seviye Atlama K\u0131v\u0131lc\u0131mlar\u0131", "coins": 99, "image": "assets/gifts/12678.png" }, { "id": "6104", "name": "\u015Eapka", "coins": 99, "image": "assets/gifts/6104.png" }, { "id": "6427", "name": "\u015Eapka ve B\u0131y\u0131k", "coins": 99, "image": "assets/gifts/6427.png" }, { "id": "170506", "name": "\u015Eark\u0131 S\xF6yleyen Mantar", "coins": 99, "image": "assets/gifts/170506.png" }, { "id": "985644", "name": "\u015Eeker Patlamas\u0131", "coins": 99, "image": "assets/gifts/985644.png" }, { "id": "14453", "name": "Y\xFCkselen Y\u0131ld\u0131z", "coins": 99, "image": "assets/gifts/14453.png" }, { "id": "15888", "name": "Y\xFCkselen Y\u0131ld\u0131z", "coins": 99, "image": "assets/gifts/15888.png" }, { "id": "1354584", "name": "Ah\u015Fap Kutu", "coins": 100, "image": "assets/gifts/1354584.png" }, { "id": "973050", "name": "Ah\u015Fap Olta", "coins": 100, "image": "assets/gifts/973050.png" }, { "id": "12316", "name": "Balon Hediye Kutusu", "coins": 100, "image": "assets/gifts/12316.png" }, { "id": "13449", "name": "Balon Hediye Kutusu", "coins": 100, "image": "assets/gifts/13449.png" }, { "id": "10994", "name": "Buket", "coins": 100, "image": "assets/gifts/10994.png" }, { "id": "13913", "name": "Buket", "coins": 100, "image": "assets/gifts/13913.png" }, { "id": "1429013", "name": "Deh\u015Fet Kap\u0131s\u0131", "coins": 100, "image": "assets/gifts/1429013.png" }, { "id": "544015", "name": "D\xFCnyal\u0131m\u0131 Sev", "coins": 100, "image": "assets/gifts/544015.png" }, { "id": "5660", "name": "Elle Kalp", "coins": 100, "image": "assets/gifts/5660.png" }, { "id": "5924", "name": "Elle Kalp", "coins": 100, "image": "assets/gifts/5924.png" }, { "id": "6968", "name": "Elle Kalp", "coins": 100, "image": "assets/gifts/6968.png" }, { "id": "59317", "name": "G\xFC\xE7 \xC7ipi", "coins": 100, "image": "assets/gifts/59317.png" }, { "id": "7121", "name": "Harika Konfeti", "coins": 100, "image": "assets/gifts/7121.png" }, { "id": "637996", "name": "Hazine Kap\u0131s\u0131", "coins": 100, "image": "assets/gifts/637996.png" }, { "id": "6502", "name": "Kabuk Enerjisi", "coins": 100, "image": "assets/gifts/6502.png" }, { "id": "15138", "name": "Kabuk Enerjisi", "coins": 100, "image": "assets/gifts/15138.png" }, { "id": "1347194", "name": "Kabuk Enerjisi", "coins": 100, "image": "assets/gifts/1347194.png" }, { "id": "5585", "name": "Konfeti", "coins": 100, "image": "assets/gifts/5585.png" }, { "id": "5486", "name": "Mishka Bear", "coins": 100, "image": "assets/gifts/5486.png" }, { "id": "5566", "name": "Mishka Bear", "coins": 100, "image": "assets/gifts/5566.png" }, { "id": "7264", "name": "Mishka Bear", "coins": 100, "image": "assets/gifts/7264.png" }, { "id": "6581", "name": "Oyun Kumandas\u0131", "coins": 100, "image": "assets/gifts/6581.png" }, { "id": "17912", "name": "Pudra", "coins": 100, "image": "assets/gifts/17912.png" }, { "id": "1322334", "name": "Scooter", "coins": 100, "image": "assets/gifts/1322334.png" }, { "id": "13301", "name": "\u015Eark\u0131 Sihri", "coins": 100, "image": "assets/gifts/13301.png" }, { "id": "46974", "name": "Crosette Havai Fi\u015Fek", "coins": 129, "image": "assets/gifts/46974.png" }, { "id": "19168", "name": "A\u015Fk G\xF6zl\xFC\u011F\xFC", "coins": 149, "image": "assets/gifts/19168.png" }, { "id": "1283006", "name": "A\u015Fk Makaronu", "coins": 149, "image": "assets/gifts/1283006.png" }, { "id": "15187", "name": "B\xFCy\xFCk Sesleni\u015F", "coins": 149, "image": "assets/gifts/15187.png" }, { "id": "17844", "name": "Catrina", "coins": 149, "image": "assets/gifts/17844.png" }, { "id": "17986", "name": "\xC7\u0131lg\u0131n Salyangoz", "coins": 149, "image": "assets/gifts/17986.png" }, { "id": "14000", "name": "Fiyonk", "coins": 149, "image": "assets/gifts/14000.png" }, { "id": "16479", "name": "Gizemli Maske", "coins": 149, "image": "assets/gifts/16479.png" }, { "id": "16552", "name": "Kalp \u015Eeklinde Balonlar", "coins": 149, "image": "assets/gifts/16552.png" }, { "id": "101198", "name": "Kurba\u011Fa \u015Eefi", "coins": 149, "image": "assets/gifts/101198.png" }, { "id": "919332", "name": "Mistik Ney", "coins": 149, "image": "assets/gifts/919332.png" }, { "id": "18227", "name": "Noel Baba Fincan\u0131", "coins": 149, "image": "assets/gifts/18227.png" }, { "id": "48224", "name": "Peri Saklan\u0131yor", "coins": 149, "image": "assets/gifts/48224.png" }, { "id": "282718", "name": "Ritmik Klarnet", "coins": 149, "image": "assets/gifts/282718.png" }, { "id": "15189", "name": "Sohbet ve Patlam\u0131\u015F M\u0131s\u0131r", "coins": 149, "image": "assets/gifts/15189.png" }, { "id": "232592", "name": "Tempo Fl\xFCt", "coins": 149, "image": "assets/gifts/232592.png" }, { "id": "17359", "name": "T\u0131rt\u0131ll\u0131 Kaos", "coins": 149, "image": "assets/gifts/17359.png" }, { "id": "17100", "name": "T\xFCyl\xFC Ta\xE7", "coins": 149, "image": "assets/gifts/17100.png" }, { "id": "1347193", "name": "Balon Bal\u0131\u011F\u0131", "coins": 150, "image": "assets/gifts/1347193.png" }, { "id": "1322340", "name": "Gezi Bisikleti", "coins": 150, "image": "assets/gifts/1322340.png" }, { "id": "18179", "name": "Hasat \u015Eark\u0131s\u0131", "coins": 150, "image": "assets/gifts/18179.png" }, { "id": "5284", "name": "\xD6p\xFCc\xFCk", "coins": 150, "image": "assets/gifts/5284.png" }, { "id": "10282", "name": "\xD6p\xFCc\xFCk", "coins": 150, "image": "assets/gifts/10282.png" }, { "id": "15428", "name": "Patatesin D\xF6n\xFC\u015F\xFCm\xFC", "coins": 150, "image": "assets/gifts/15428.png" }, { "id": "5300", "name": "Sceptre", "coins": 150, "image": "assets/gifts/5300.png" }, { "id": "7364", "name": "Sceptre", "coins": 150, "image": "assets/gifts/7364.png" }, { "id": "7015", "name": "\u015Eemsiye", "coins": 150, "image": "assets/gifts/7015.png" }, { "id": "127096", "name": "Darbe", "coins": 153, "image": "assets/gifts/127096.png" }, { "id": "14055", "name": "Baloncuklar\u0131 \xDCfle", "coins": 199, "image": "assets/gifts/14055.png" }, { "id": "16103", "name": "Buz Gibi Limonata", "coins": 199, "image": "assets/gifts/16103.png" }, { "id": "16589", "name": "Buz Gibi Limonata", "coins": 199, "image": "assets/gifts/16589.png" }, { "id": "14555", "name": "\xC7i\xE7ek Tac\u0131", "coins": 199, "image": "assets/gifts/14555.png" }, { "id": "170498", "name": "\xC7i\xE7ekli Trompet", "coins": 199, "image": "assets/gifts/170498.png" }, { "id": "6437", "name": "\xC7i\xE7ekten Ta\xE7", "coins": 199, "image": "assets/gifts/6437.png" }, { "id": "12325", "name": "Dans Eden Eller", "coins": 199, "image": "assets/gifts/12325.png" }, { "id": "1354585", "name": "Di\u015Fli", "coins": 199, "image": "assets/gifts/1354585.png" }, { "id": "9589", "name": "Do\u011Fum G\xFCn\xFC G\xF6zl\xFC\u011F\xFC", "coins": 199, "image": "assets/gifts/9589.png" }, { "id": "13448", "name": "Gece Y\u0131ld\u0131z\u0131", "coins": 199, "image": "assets/gifts/13448.png" }, { "id": "19310", "name": "G\xFCl\xFCmseyen Latte", "coins": 199, "image": "assets/gifts/19310.png" }, { "id": "5509", "name": "G\xFCne\u015F g\xF6zl\xFCkleri", "coins": 199, "image": "assets/gifts/5509.png" }, { "id": "101384", "name": "hayran kedi", "coins": 199, "image": "assets/gifts/101384.png" }, { "id": "17101", "name": "Hindistan Cevizi Suyu", "coins": 199, "image": "assets/gifts/17101.png" }, { "id": "11177", "name": "Kahve Sihri", "coins": 199, "image": "assets/gifts/11177.png" }, { "id": "16317", "name": "Kaleci Kurtar\u0131\u015F\u0131", "coins": 199, "image": "assets/gifts/16317.png" }, { "id": "5586", "name": "Kalpler", "coins": 199, "image": "assets/gifts/5586.png" }, { "id": "19309", "name": "Kalpten \u015Eapka", "coins": 199, "image": "assets/gifts/19309.png" }, { "id": "17049", "name": "Kavun Suyu", "coins": 199, "image": "assets/gifts/17049.png" }, { "id": "919320", "name": "Konu\u015Fan Kalp At\u0131\u015F\u0131", "coins": 199, "image": "assets/gifts/919320.png" }, { "id": "12788", "name": "Meerkat", "coins": 199, "image": "assets/gifts/12788.png" }, { "id": "133120", "name": "Mikrofona Ge\xE7in", "coins": 199, "image": "assets/gifts/133120.png" }, { "id": "17360", "name": "Minik Ku\u015Ftan \xD6p\xFCc\xFCkler", "coins": 199, "image": "assets/gifts/17360.png" }, { "id": "1162910", "name": "Mistik Pan Kaval\u0131", "coins": 199, "image": "assets/gifts/1162910.png" }, { "id": "440699", "name": "Orman Ba\u015Flang\u0131\xE7lar\u0131", "coins": 199, "image": "assets/gifts/440699.png" }, { "id": "16705", "name": "Panda T\u0131rman\u0131\u015F\u0131", "coins": 199, "image": "assets/gifts/16705.png" }, { "id": "48225", "name": "Parti Midillisi", "coins": 199, "image": "assets/gifts/48225.png" }, { "id": "8600", "name": "Pozitif enerji", "coins": 199, "image": "assets/gifts/8600.png" }, { "id": "170508", "name": "Ritim Robotu", "coins": 199, "image": "assets/gifts/170508.png" }, { "id": "16896", "name": "Rose el yap\u0131m\u0131", "coins": 199, "image": "assets/gifts/16896.png" }, { "id": "17004", "name": "Rose el yap\u0131m\u0131", "coins": 199, "image": "assets/gifts/17004.png" }, { "id": "842726", "name": "Sahanda Yumurta", "coins": 199, "image": "assets/gifts/842726.png" }, { "id": "6671", "name": "Seni Seviyorum", "coins": 199, "image": "assets/gifts/6671.png" }, { "id": "17923", "name": "\u015Eakac\u0131", "coins": 199, "image": "assets/gifts/17923.png" }, { "id": "5502", "name": "Ta\xE7", "coins": 199, "image": "assets/gifts/5502.png" }, { "id": "16735", "name": "Tatl\u0131 G\xFCl\xFCmseme", "coins": 199, "image": "assets/gifts/16735.png" }, { "id": "17559", "name": "Tatl\u0131 G\xFCl\xFCmseme", "coins": 199, "image": "assets/gifts/17559.png" }, { "id": "6713", "name": "Tezah\xFCrat", "coins": 199, "image": "assets/gifts/6713.png" }, { "id": "13075", "name": "Tezah\xFCrat Yapan Yenge\xE7", "coins": 199, "image": "assets/gifts/13075.png" }, { "id": "6642", "name": "Valiz", "coins": 199, "image": "assets/gifts/6642.png" }, { "id": "17589", "name": "Yan Yana", "coins": 199, "image": "assets/gifts/17589.png" }, { "id": "17661", "name": "Yan Yana", "coins": 199, "image": "assets/gifts/17661.png" }, { "id": "17667", "name": "Yan Yana", "coins": 199, "image": "assets/gifts/17667.png" }, { "id": "16824", "name": "Y\u0131ld\u0131z G\xF6zl\xFCk", "coins": 199, "image": "assets/gifts/16824.png" }, { "id": "13192", "name": "Y\xFCn \u015Eapka", "coins": 199, "image": "assets/gifts/13192.png" }, { "id": "14382", "name": "Y\xFCzen Ahtapot", "coins": 199, "image": "assets/gifts/14382.png" }, { "id": "170277", "name": "Ba\u011Flama", "coins": 200, "image": "assets/gifts/170277.png" }, { "id": "17962", "name": "Dilek Olay", "coins": 200, "image": "assets/gifts/17962.png" }, { "id": "56589", "name": "Dilek Olay", "coins": 200, "image": "assets/gifts/56589.png" }, { "id": "170193", "name": "Semsemia", "coins": 200, "image": "assets/gifts/170193.png" }, { "id": "15889", "name": "G\xFCl Ay\u0131", "coins": 214, "image": "assets/gifts/15889.png" }, { "id": "18728", "name": "Kedi", "coins": 222, "image": "assets/gifts/18728.png" }, { "id": "16478", "name": "Baloncuklar ve Kulakl\u0131k", "coins": 249, "image": "assets/gifts/16478.png" }, { "id": "18506", "name": "\xC7i\xE7ekli Parti Tac\u0131", "coins": 249, "image": "assets/gifts/18506.png" }, { "id": "106004", "name": "Darbuka", "coins": 249, "image": "assets/gifts/106004.png" }, { "id": "17985", "name": "De\u011Ferli Ses", "coins": 249, "image": "assets/gifts/17985.png" }, { "id": "15199", "name": "Dondurma Mikrofon", "coins": 249, "image": "assets/gifts/15199.png" }, { "id": "19308", "name": "Kalbimde Kelebekler", "coins": 249, "image": "assets/gifts/19308.png" }, { "id": "54566", "name": "Kar \xC7i\xE7e\u011Fi", "coins": 249, "image": "assets/gifts/54566.png" }, { "id": "18124", "name": "Ku\u015F \u015Eark\u0131lar\u0131", "coins": 249, "image": "assets/gifts/18124.png" }, { "id": "59775", "name": "M\xFCzi\u011Fin Enerjisi", "coins": 249, "image": "assets/gifts/59775.png" }, { "id": "15763", "name": "Ne\u015Feli Mikrofon", "coins": 249, "image": "assets/gifts/15763.png" }, { "id": "17104", "name": "Orman Elfi", "coins": 249, "image": "assets/gifts/17104.png" }, { "id": "17102", "name": "Palmiye Esintisi", "coins": 249, "image": "assets/gifts/17102.png" }, { "id": "18605", "name": "R\xFCya Gibi Keman", "coins": 249, "image": "assets/gifts/18605.png" }, { "id": "10547", "name": "S\u0131k\u0131lan Yanaklar", "coins": 249, "image": "assets/gifts/10547.png" }, { "id": "18196", "name": "S\xF6rf Yapan Penguen", "coins": 249, "image": "assets/gifts/18196.png" }, { "id": "166578", "name": "\u015Eark\u0131 S\xF6yleyen Kurba\u011Fa", "coins": 249, "image": "assets/gifts/166578.png" }, { "id": "15191", "name": "\u015Eeker Buketi", "coins": 249, "image": "assets/gifts/15191.png" }, { "id": "118814", "name": "\u015Eiir Notas\u0131", "coins": 249, "image": "assets/gifts/118814.png" }, { "id": "282675", "name": "Tempolu Davul", "coins": 249, "image": "assets/gifts/282675.png" }, { "id": "106027", "name": "Ud", "coins": 249, "image": "assets/gifts/106027.png" }, { "id": "17821", "name": "Yaramaz \xD6c\xFC", "coins": 249, "image": "assets/gifts/17821.png" }, { "id": "15924", "name": "Yaz Ortas\u0131 Sa\xE7\u0131", "coins": 249, "image": "assets/gifts/15924.png" }, { "id": "15752", "name": "Y\u0131ld\u0131z G\xF6zl\xFCk", "coins": 249, "image": "assets/gifts/15752.png" }, { "id": "127089", "name": "\xDC\xE7l\xFC \u015Eim\u015Fek", "coins": 289, "image": "assets/gifts/127089.png" }, { "id": "59450", "name": "Acemi Kupas\u0131", "coins": 299, "image": "assets/gifts/59450.png" }, { "id": "19311", "name": "A\u015Fk \xC7a\u011Fr\u0131s\u0131", "coins": 299, "image": "assets/gifts/19311.png" }, { "id": "15194", "name": "Birle\u015Fen Kalp", "coins": 299, "image": "assets/gifts/15194.png" }, { "id": "6007", "name": "Boks Eldivenleri", "coins": 299, "image": "assets/gifts/6007.png" }, { "id": "985682", "name": "Brezilya Haval\u0131 \u015Eapka", "coins": 299, "image": "assets/gifts/985682.png" }, { "id": "15394", "name": "CANLI Yay\u0131n S\u0131ralamas\u0131 Tac\u0131", "coins": 299, "image": "assets/gifts/15394.png" }, { "id": "6267", "name": "Corgi", "coins": 299, "image": "assets/gifts/6267.png" }, { "id": "121583", "name": "\xC7ello Romantizmi", "coins": 299, "image": "assets/gifts/121583.png" }, { "id": "1342931", "name": "\xC7i\xE7ekli Lavta", "coins": 299, "image": "assets/gifts/1342931.png" }, { "id": "8260", "name": "Fil Hortumu", "coins": 299, "image": "assets/gifts/8260.png" }, { "id": "1296807", "name": "Gizemli Maske", "coins": 299, "image": "assets/gifts/1296807.png" }, { "id": "17358", "name": "Hamster Ol", "coins": 299, "image": "assets/gifts/17358.png" }, { "id": "282749", "name": "Hareketli \xC7ello", "coins": 299, "image": "assets/gifts/282749.png" }, { "id": "130787", "name": "Haydi!", "coins": 299, "image": "assets/gifts/130787.png" }, { "id": "54562", "name": "\u0130lkbahar Filizi", "coins": 299, "image": "assets/gifts/54562.png" }, { "id": "60548", "name": "\u0130\u015F G\xFCc\xFC", "coins": 299, "image": "assets/gifts/60548.png" }, { "id": "1298039", "name": "Kirazl\u0131 Top", "coins": 299, "image": "assets/gifts/1298039.png" }, { "id": "19074", "name": "LIVE Ranking Headband", "coins": 299, "image": "assets/gifts/19074.png" }, { "id": "18026", "name": "Melodi G\xF6zl\xFCkleri", "coins": 299, "image": "assets/gifts/18026.png" }, { "id": "9465", "name": "Meyve Arkada\u015Flar", "coins": 299, "image": "assets/gifts/9465.png" }, { "id": "48231", "name": "Midilli Fener", "coins": 299, "image": "assets/gifts/48231.png" }, { "id": "18610", "name": "M\xFCzik Dostu", "coins": 299, "image": "assets/gifts/18610.png" }, { "id": "59318", "name": "Par\u015F\xF6men", "coins": 299, "image": "assets/gifts/59318.png" }, { "id": "18230", "name": "Penguen ve Kardan Adam", "coins": 299, "image": "assets/gifts/18230.png" }, { "id": "1370383", "name": "Piyano Fiyongu", "coins": 299, "image": "assets/gifts/1370383.png" }, { "id": "739730", "name": "Ritim Tac\u0131", "coins": 299, "image": "assets/gifts/739730.png" }, { "id": "11808", "name": "Rock Y\u0131ld\u0131z\u0131", "coins": 299, "image": "assets/gifts/11808.png" }, { "id": "16669", "name": "Rosie'nin G\xF6r\xFCn\xFCm\xFC", "coins": 299, "image": "assets/gifts/16669.png" }, { "id": "57596", "name": "Saksafon Ritmi", "coins": 299, "image": "assets/gifts/57596.png" }, { "id": "17335", "name": "Sevgi Taba\u011F\u0131", "coins": 299, "image": "assets/gifts/17335.png" }, { "id": "17172", "name": "Sevimli Patiler", "coins": 299, "image": "assets/gifts/17172.png" }, { "id": "13073", "name": "Size \xD6zel Kelebek", "coins": 299, "image": "assets/gifts/13073.png" }, { "id": "11183", "name": "Sizin \u0130\xE7in \xC7als\u0131n", "coins": 299, "image": "assets/gifts/11183.png" }, { "id": "15487", "name": "\u015Eut \xC7ekme Meydan Okumas\u0131", "coins": 299, "image": "assets/gifts/15487.png" }, { "id": "139582", "name": "Tezah\xFCrat Havlusu", "coins": 299, "image": "assets/gifts/139582.png" }, { "id": "14657", "name": "Tomurcuk Kalp", "coins": 299, "image": "assets/gifts/14657.png" }, { "id": "985702", "name": "Tropik Maske", "coins": 299, "image": "assets/gifts/985702.png" }, { "id": "57009", "name": "Uyan\u0131k Mar\u015Fmelov", "coins": 299, "image": "assets/gifts/57009.png" }, { "id": "11179", "name": "Yaramaz Tavuk", "coins": 299, "image": "assets/gifts/11179.png" }, { "id": "17845", "name": "Yarasa Ba\u015Fl\u0131klar\u0131", "coins": 299, "image": "assets/gifts/17845.png" }, { "id": "14557", "name": "Yavru K\xF6pekten \xD6p\xFCc\xFCkler", "coins": 299, "image": "assets/gifts/14557.png" }, { "id": "13912", "name": "Y\u0131ld\u0131z I\u015F\u0131\u011F\u0131 Pusulas\u0131", "coins": 299, "image": "assets/gifts/13912.png" }, { "id": "1354586", "name": "Zil", "coins": 299, "image": "assets/gifts/1354586.png" }, { "id": "5283", "name": "Elmas a\u015Fk y\xFCz\xFC\u011F\xFC", "coins": 300, "image": "assets/gifts/5283.png" }, { "id": "657072", "name": "Galaksinin En En \u0130yisi", "coins": 300, "image": "assets/gifts/657072.png" }, { "id": "13987", "name": "Ku\u015F T\xFCy\xFC Maske", "coins": 300, "image": "assets/gifts/13987.png" }, { "id": "17474", "name": "R\xFCzgar Dans\xF6z\xFC", "coins": 300, "image": "assets/gifts/17474.png" }, { "id": "60554", "name": "Anne \u015Eapkas\u0131", "coins": 349, "image": "assets/gifts/60554.png" }, { "id": "842704", "name": "DJ Fok", "coins": 349, "image": "assets/gifts/842704.png" }, { "id": "739740", "name": "Djembe Ustas\u0131", "coins": 349, "image": "assets/gifts/739740.png" }, { "id": "166583", "name": "Elektronik Ritimler", "coins": 349, "image": "assets/gifts/166583.png" }, { "id": "18195", "name": "Eski tip pilot", "coins": 349, "image": "assets/gifts/18195.png" }, { "id": "165836", "name": "Festival Bilekli\u011Fi", "coins": 349, "image": "assets/gifts/165836.png" }, { "id": "17690", "name": "Gizemli \u0130\xE7ecek", "coins": 349, "image": "assets/gifts/17690.png" }, { "id": "48232", "name": "I\u015F\u0131lt\u0131l\u0131 Midilli", "coins": 349, "image": "assets/gifts/48232.png" }, { "id": "54558", "name": "\u0130lkbahar Buketi", "coins": 349, "image": "assets/gifts/54558.png" }, { "id": "437629", "name": "Kelebek Esintisi", "coins": 349, "image": "assets/gifts/437629.png" }, { "id": "17984", "name": "Kumsal Marakas\u0131", "coins": 349, "image": "assets/gifts/17984.png" }, { "id": "17103", "name": "Meyve Suyu \u015Eapkas\u0131", "coins": 349, "image": "assets/gifts/17103.png" }, { "id": "1283010", "name": "Obur Canavar", "coins": 349, "image": "assets/gifts/1283010.png" }, { "id": "16748", "name": "Plak \xC7evirme", "coins": 349, "image": "assets/gifts/16748.png" }, { "id": "16551", "name": "Renkli \u0130zler", "coins": 349, "image": "assets/gifts/16551.png" }, { "id": "170505", "name": "Retro Kulakl\u0131k", "coins": 349, "image": "assets/gifts/170505.png" }, { "id": "110508", "name": "Retro Melodi", "coins": 349, "image": "assets/gifts/110508.png" }, { "id": "18608", "name": "Rock'\xE7\u0131 Mantar", "coins": 349, "image": "assets/gifts/18608.png" }, { "id": "18507", "name": "\u015Eeker Buketi", "coins": 349, "image": "assets/gifts/18507.png" }, { "id": "15764", "name": "Tezah\xFCrat Yapan Maymun", "coins": 349, "image": "assets/gifts/15764.png" }, { "id": "118926", "name": "Ukulele Sanat\xE7\u0131s\u0131", "coins": 349, "image": "assets/gifts/118926.png" }, { "id": "121582", "name": "Ya\u011Fmurda Chopin", "coins": 349, "image": "assets/gifts/121582.png" }, { "id": "17689", "name": "Yarasa Kanad\u0131 \u015Eapka", "coins": 349, "image": "assets/gifts/17689.png" }, { "id": "60549", "name": "Yarat\u0131c\u0131 Hayalperest", "coins": 349, "image": "assets/gifts/60549.png" }, { "id": "16477", "name": "Yavru Kedi Ol", "coins": 349, "image": "assets/gifts/16477.png" }, { "id": "985650", "name": "Y\u0131ld\u0131zl\u0131 Fok", "coins": 349, "image": "assets/gifts/985650.png" }, { "id": "18228", "name": "Zencefilli Kurabiye Adam", "coins": 349, "image": "assets/gifts/18228.png" }, { "id": "18198", "name": "A\u011F\u0131rl\u0131k Kald\u0131ran Kaplan", "coins": 399, "image": "assets/gifts/18198.png" }, { "id": "12213", "name": "Ak\u0131ll\u0131 Dost Sage", "coins": 399, "image": "assets/gifts/12213.png" }, { "id": "437599", "name": "Aurora Ritmi", "coins": 399, "image": "assets/gifts/437599.png" }, { "id": "1402876", "name": "Avanos \xC7\xF6mle\u011Fi", "coins": 399, "image": "assets/gifts/1402876.png" }, { "id": "191123", "name": "Baba Kapibara", "coins": 399, "image": "assets/gifts/191123.png" }, { "id": "9825", "name": "B\xFCy\xFCl\xFC Ritim", "coins": 399, "image": "assets/gifts/9825.png" }, { "id": "1354589", "name": "\xC7ekme \xC7ubu\u011Fu", "coins": 399, "image": "assets/gifts/1354589.png" }, { "id": "54557", "name": "\xC7i\xE7ek Perisi", "coins": 399, "image": "assets/gifts/54557.png" }, { "id": "739778", "name": "\xC7i\xE7ek Serenad\u0131", "coins": 399, "image": "assets/gifts/739778.png" }, { "id": "440703", "name": "\xC7\xF6lde Hayatta Kalma", "coins": 399, "image": "assets/gifts/440703.png" }, { "id": "133359", "name": "DJ Seti", "coins": 399, "image": "assets/gifts/133359.png" }, { "id": "12211", "name": "E\u011Flenceli Dost Jollie", "coins": 399, "image": "assets/gifts/12211.png" }, { "id": "14568", "name": "Elmay\u0131 Vur", "coins": 399, "image": "assets/gifts/14568.png" }, { "id": "8852", "name": "Fok Pamuk", "coins": 399, "image": "assets/gifts/8852.png" }, { "id": "12210", "name": "G\xFCllerin Dostu Rosie", "coins": 399, "image": "assets/gifts/12210.png" }, { "id": "8269", "name": "G\xFCnayd\u0131n", "coins": 399, "image": "assets/gifts/8269.png" }, { "id": "58236", "name": "Kakt\xFCs Dans\u0131", "coins": 399, "image": "assets/gifts/58236.png" }, { "id": "14214", "name": "Kelebek dans etsin", "coins": 399, "image": "assets/gifts/14214.png" }, { "id": "919330", "name": "Kemen\xE7e R\xFCzg\xE2r\u0131", "coins": 399, "image": "assets/gifts/919330.png" }, { "id": "11178", "name": "Keyifli Kaz", "coins": 399, "image": "assets/gifts/11178.png" }, { "id": "18505", "name": "Konfeti Ay\u0131", "coins": 399, "image": "assets/gifts/18505.png" }, { "id": "170504", "name": "Melodi Kulakl\u0131\u011F\u0131", "coins": 399, "image": "assets/gifts/170504.png" }, { "id": "18231", "name": "Noel Baba Bayku\u015F S\xFCrprizi", "coins": 399, "image": "assets/gifts/18231.png" }, { "id": "19312", "name": "Peri Madalyonu", "coins": 399, "image": "assets/gifts/19312.png" }, { "id": "15803", "name": "Pharaoh Mask", "coins": 399, "image": "assets/gifts/15803.png" }, { "id": "60555", "name": "Pilot Anne", "coins": 399, "image": "assets/gifts/60555.png" }, { "id": "170503", "name": "Ritim Kanatlar\u0131", "coins": 399, "image": "assets/gifts/170503.png" }, { "id": "12212", "name": "Rock'\xE7\u0131 Dost Rocky", "coins": 399, "image": "assets/gifts/12212.png" }, { "id": "16671", "name": "Rosie'nin Saksafonu", "coins": 399, "image": "assets/gifts/16671.png" }, { "id": "57010", "name": "R\xFCya \u015Eapkas\u0131", "coins": 399, "image": "assets/gifts/57010.png" }, { "id": "12935", "name": "Sage'in Hamlesi", "coins": 399, "image": "assets/gifts/12935.png" }, { "id": "59319", "name": "Sa\u011Fl\u0131k \u0130ksiri", "coins": 399, "image": "assets/gifts/59319.png" }, { "id": "1137705", "name": "Senkron S\xF6yle", "coins": 399, "image": "assets/gifts/1137705.png" }, { "id": "16448", "name": "Seviliyorsun", "coins": 399, "image": "assets/gifts/16448.png" }, { "id": "8914", "name": "Sonsuzluk G\xFCl\xFC", "coins": 399, "image": "assets/gifts/8914.png" }, { "id": "18606", "name": "\u015Eark\u0131 S\xF6yleyen Saksafon", "coins": 399, "image": "assets/gifts/18606.png" }, { "id": "19314", "name": "\u015Eip\u015Fak Panda", "coins": 399, "image": "assets/gifts/19314.png" }, { "id": "11181", "name": "Tom'un Sar\u0131l\u0131\u015F\u0131", "coins": 399, "image": "assets/gifts/11181.png" }, { "id": "8266", "name": "T\xFCnayd\u0131n", "coins": 399, "image": "assets/gifts/8266.png" }, { "id": "15192", "name": "Uzayl\u0131 Dost", "coins": 399, "image": "assets/gifts/15192.png" }, { "id": "57597", "name": "Vokalist Ay\u0131", "coins": 399, "image": "assets/gifts/57597.png" }, { "id": "14554", "name": "Yo\u011Furan Yavru Kedi", "coins": 399, "image": "assets/gifts/14554.png" }, { "id": "13999", "name": "Dilek Pastas\u0131", "coins": 400, "image": "assets/gifts/13999.png" }, { "id": "59774", "name": "DJ Dalgas\u0131", "coins": 400, "image": "assets/gifts/59774.png" }, { "id": "985642", "name": "Kalp At\u0131\u015F\u0131 Tu\u015Flar\u0131", "coins": 400, "image": "assets/gifts/985642.png" }, { "id": "13988", "name": "Kristal R\xFCyalar", "coins": 400, "image": "assets/gifts/13988.png" }, { "id": "15195", "name": "Mikrofon \u015Eampiyonu", "coins": 400, "image": "assets/gifts/15195.png" }, { "id": "1322348", "name": "Moped", "coins": 400, "image": "assets/gifts/1322348.png" }, { "id": "60550", "name": "Muhte\u015Fem \u015Eef", "coins": 400, "image": "assets/gifts/60550.png" }, { "id": "842694", "name": "Neon Rock Y\u0131ld\u0131z\u0131", "coins": 400, "image": "assets/gifts/842694.png" }, { "id": "437669", "name": "Pop\xE7u Papa\u011Fan", "coins": 400, "image": "assets/gifts/437669.png" }, { "id": "60547", "name": "Punch Sar\u0131lmas\u0131", "coins": 400, "image": "assets/gifts/60547.png" }, { "id": "18229", "name": "Ren Geyi\u011Fi Fincan\u0131", "coins": 400, "image": "assets/gifts/18229.png" }, { "id": "437699", "name": "Rock \u0130dol\xFC", "coins": 400, "image": "assets/gifts/437699.png" }, { "id": "110506", "name": "Rock'\xE7\u0131 Kediler", "coins": 400, "image": "assets/gifts/110506.png" }, { "id": "170501", "name": "Sihirli Akordeon", "coins": 400, "image": "assets/gifts/170501.png" }, { "id": "1241753", "name": "Siren Yank\u0131s\u0131", "coins": 400, "image": "assets/gifts/1241753.png" }, { "id": "191116", "name": "S\xFCper Baba", "coins": 400, "image": "assets/gifts/191116.png" }, { "id": "16558", "name": "Taraxacum Corgi", "coins": 400, "image": "assets/gifts/16558.png" }, { "id": "15761", "name": "U\xE7u\u015Fan Hoparl\xF6rler", "coins": 400, "image": "assets/gifts/15761.png" }, { "id": "57594", "name": "Yaramaz Yavru", "coins": 400, "image": "assets/gifts/57594.png" }, { "id": "1342924", "name": "Y\u0131ld\u0131zl\u0131 Fok", "coins": 400, "image": "assets/gifts/1342924.png" }, { "id": "15762", "name": '"Bir Daha" Alk\u0131\u015F\u0131', "coins": 449, "image": "assets/gifts/15762.png" }, { "id": "11809", "name": "\xC7arpan Kalp", "coins": 449, "image": "assets/gifts/11809.png" }, { "id": "118939", "name": "Elektronik A\u015Fk \u015Eark\u0131s\u0131", "coins": 449, "image": "assets/gifts/118939.png" }, { "id": "18137", "name": "Kaydedilmi\u015F Sesler", "coins": 449, "image": "assets/gifts/18137.png" }, { "id": "17357", "name": "Korsan Hazinesi", "coins": 449, "image": "assets/gifts/17357.png" }, { "id": "842698", "name": "Miyav Trompeti", "coins": 449, "image": "assets/gifts/842698.png" }, { "id": "18226", "name": "Noel A\u011Fac\u0131 \u015Eapkas\u0131", "coins": 449, "image": "assets/gifts/18226.png" }, { "id": "58237", "name": "Palya\xE7o Boogie", "coins": 449, "image": "assets/gifts/58237.png" }, { "id": "166579", "name": "Rock and Roll", "coins": 449, "image": "assets/gifts/166579.png" }, { "id": "1213710", "name": "Siber Yayl\u0131lar", "coins": 449, "image": "assets/gifts/1213710.png" }, { "id": "17827", "name": "\u015Eeker Ganimeti", "coins": 449, "image": "assets/gifts/17827.png" }, { "id": "1298061", "name": "\u015Eim\u015Fek G\xF6r\xFCn\xFCm\xFC", "coins": 449, "image": "assets/gifts/1298061.png" }, { "id": "18197", "name": "\u015Eirin Beyzbolcu", "coins": 449, "image": "assets/gifts/18197.png" }, { "id": "16825", "name": "Terminat\xF6r Y\xFCz\xFC", "coins": 449, "image": "assets/gifts/16825.png" }, { "id": "18199", "name": "Uzay A\u015Fk\u0131", "coins": 449, "image": "assets/gifts/18199.png" }, { "id": "19306", "name": "A\u015Fk Koalas\u0131", "coins": 450, "image": "assets/gifts/19306.png" }, { "id": "17846", "name": "Cad\u0131lar Bayram\u0131 E\u011Flenceli \u015Eapka", "coins": 450, "image": "assets/gifts/17846.png" }, { "id": "437639", "name": "E\u011Flenceli Has\u0131r \u015Eapka", "coins": 450, "image": "assets/gifts/437639.png" }, { "id": "15190", "name": "G\xFC\xE7l\xFC Zihin", "coins": 450, "image": "assets/gifts/15190.png" }, { "id": "1298057", "name": "I\u015F\u0131kl\u0131 Tezah\xFCrat", "coins": 450, "image": "assets/gifts/1298057.png" }, { "id": "230709", "name": "Kiri\u015Fte Denge", "coins": 450, "image": "assets/gifts/230709.png" }, { "id": "18509", "name": "Kutlama \u015Eapkas\u0131", "coins": 450, "image": "assets/gifts/18509.png" }, { "id": "18025", "name": "M\xFCzik \u015Eefi", "coins": 450, "image": "assets/gifts/18025.png" }, { "id": "15193", "name": "Ne\u015Feli \u015Eapka", "coins": 450, "image": "assets/gifts/15193.png" }, { "id": "191117", "name": "Ofis Pengueni", "coins": 450, "image": "assets/gifts/191117.png" }, { "id": "48221", "name": "Pati \xC7a\u011Fr\u0131s\u0131", "coins": 450, "image": "assets/gifts/48221.png" }, { "id": "133360", "name": "Pembe Kovboy", "coins": 450, "image": "assets/gifts/133360.png" }, { "id": "54560", "name": "S\xFCper Kad\u0131n", "coins": 450, "image": "assets/gifts/54560.png" }, { "id": "18607", "name": "\u015Eehirde Pop", "coins": 450, "image": "assets/gifts/18607.png" }, { "id": "57595", "name": "Tembel Bak\u0131\u015F", "coins": 450, "image": "assets/gifts/57595.png" }, { "id": "57008", "name": "Yonca \u015Eapka", "coins": 450, "image": "assets/gifts/57008.png" }, { "id": "1428884", "name": "Ada Ukulelesi", "coins": 499, "image": "assets/gifts/1428884.png" }, { "id": "8750", "name": "Alt\u0131n Mikrofon", "coins": 499, "image": "assets/gifts/8750.png" }, { "id": "8244", "name": "Eller Yukar\u0131", "coins": 499, "image": "assets/gifts/8244.png" }, { "id": "230707", "name": "G\xF6z\xFCn\xFCz Topta", "coins": 499, "image": "assets/gifts/230707.png" }, { "id": "17983", "name": "G\xFCl Ses Dalgas\u0131", "coins": 499, "image": "assets/gifts/17983.png" }, { "id": "437709", "name": "Klavye Ustas\u0131", "coins": 499, "image": "assets/gifts/437709.png" }, { "id": "15950", "name": "Lolipop Hediye Kutusu", "coins": 499, "image": "assets/gifts/15950.png" }, { "id": "5731", "name": "Mercan", "coins": 499, "image": "assets/gifts/5731.png" }, { "id": "15140", "name": "Panda Kucaklamas\u0131", "coins": 499, "image": "assets/gifts/15140.png" }, { "id": "14886", "name": "Sakura Corgi", "coins": 499, "image": "assets/gifts/14886.png" }, { "id": "15663", "name": "S\xF6rf Yapan Penguen", "coins": 499, "image": "assets/gifts/15663.png" }, { "id": "1213714", "name": "T\xFCyl\xFC Davul", "coins": 499, "image": "assets/gifts/1213714.png" }, { "id": "60553", "name": "Anne Kanguru", "coins": 500, "image": "assets/gifts/60553.png" }, { "id": "7985", "name": "Aslan Yelesi", "coins": 500, "image": "assets/gifts/7985.png" }, { "id": "12203", "name": "Aslan Yelesi", "coins": 500, "image": "assets/gifts/12203.png" }, { "id": "842710", "name": "Bal Telleri", "coins": 500, "image": "assets/gifts/842710.png" }, { "id": "437689", "name": "Bateri D\xE2hisi", "coins": 500, "image": "assets/gifts/437689.png" }, { "id": "10347", "name": "B\xFCy\xFCk Patates", "coins": 500, "image": "assets/gifts/10347.png" }, { "id": "17738", "name": "Cad\u0131lar Bayram\u0131 Hayaleti", "coins": 500, "image": "assets/gifts/17738.png" }, { "id": "56592", "name": "\xC7ay\u0131rda Blitzy", "coins": 500, "image": "assets/gifts/56592.png" }, { "id": "56593", "name": "\xC7ay\u0131rda Cooper", "coins": 500, "image": "assets/gifts/56593.png" }, { "id": "56590", "name": "\xC7ay\u0131rda Dino", "coins": 500, "image": "assets/gifts/56590.png" }, { "id": "56591", "name": "\xC7ay\u0131rda Tom", "coins": 500, "image": "assets/gifts/56591.png" }, { "id": "16071", "name": "\xC7i\xE7ek G\xF6sterisi", "coins": 500, "image": "assets/gifts/16071.png" }, { "id": "139584", "name": "Davul Patlamas\u0131", "coins": 500, "image": "assets/gifts/139584.png" }, { "id": "1354590", "name": "Demir \xC7apa", "coins": 500, "image": "assets/gifts/1354590.png" }, { "id": "1347189", "name": "Denizk\u0131z\u0131", "coins": 500, "image": "assets/gifts/1347189.png" }, { "id": "11583", "name": "DJ G\xF6zl\xFC\u011F\xFC", "coins": 500, "image": "assets/gifts/11583.png" }, { "id": "13072", "name": "Ejderha Tac\u0131", "coins": 500, "image": "assets/gifts/13072.png" }, { "id": "12160", "name": "Ekran Tutkunu", "coins": 500, "image": "assets/gifts/12160.png" }, { "id": "18508", "name": "Gizemli Kutu", "coins": 500, "image": "assets/gifts/18508.png" }, { "id": "59320", "name": "Gizemli Kutu", "coins": 500, "image": "assets/gifts/59320.png" }, { "id": "17475", "name": "G\xFCller", "coins": 500, "image": "assets/gifts/17475.png" }, { "id": "9948", "name": "Harikas\u0131n", "coins": 500, "image": "assets/gifts/9948.png" }, { "id": "7122", "name": "Hazine Tabancas\u0131", "coins": 500, "image": "assets/gifts/7122.png" }, { "id": "946648", "name": "Kalp At\u0131\u015Flar\u0131", "coins": 500, "image": "assets/gifts/946648.png" }, { "id": "19307", "name": "Kalp Gitar", "coins": 500, "image": "assets/gifts/19307.png" }, { "id": "638006", "name": "Kar\u015F\u0131n\u0131zda Jollie!", "coins": 500, "image": "assets/gifts/638006.png" }, { "id": "1298065", "name": "Kozmik DJ", "coins": 500, "image": "assets/gifts/1298065.png" }, { "id": "131887", "name": "Ma\xE7 Ustas\u0131", "coins": 500, "image": "assets/gifts/131887.png" }, { "id": "5336", "name": "Make it rain", "coins": 500, "image": "assets/gifts/5336.png" }, { "id": "11671", "name": "Manifesting", "coins": 500, "image": "assets/gifts/11671.png" }, { "id": "9623", "name": "Mikrofon B\u0131rakma", "coins": 500, "image": "assets/gifts/9623.png" }, { "id": "118928", "name": "M\xFCzikte Kaybolmak", "coins": 500, "image": "assets/gifts/118928.png" }, { "id": "56596", "name": "Ormanda Blitzy", "coins": 500, "image": "assets/gifts/56596.png" }, { "id": "56597", "name": "Ormanda Cooper", "coins": 500, "image": "assets/gifts/56597.png" }, { "id": "56594", "name": "Ormanda Dino", "coins": 500, "image": "assets/gifts/56594.png" }, { "id": "56595", "name": "Ormanda Tom", "coins": 500, "image": "assets/gifts/56595.png" }, { "id": "7168", "name": "Para Tabancas\u0131", "coins": 500, "image": "assets/gifts/7168.png" }, { "id": "8648", "name": "Pencere \xC7i\xE7ekli\u011Fi", "coins": 500, "image": "assets/gifts/8648.png" }, { "id": "16706", "name": "Prince", "coins": 500, "image": "assets/gifts/16706.png" }, { "id": "17050", "name": "Prince", "coins": 500, "image": "assets/gifts/17050.png" }, { "id": "18320", "name": "Puyo Ya\u011Fmuru!", "coins": 500, "image": "assets/gifts/18320.png" }, { "id": "8892", "name": "R\xFCya Tak\u0131m", "coins": 500, "image": "assets/gifts/8892.png" }, { "id": "1374223", "name": "Sak\u0131n \xDCfleme", "coins": 500, "image": "assets/gifts/1374223.png" }, { "id": "59882", "name": "Sava\u015F\xE7\u0131 Mi\u011Fferi", "coins": 500, "image": "assets/gifts/59882.png" }, { "id": "166581", "name": "Ses B\xFCy\xFCs\xFC", "coins": 500, "image": "assets/gifts/166581.png" }, { "id": "18232", "name": "S\u0131cac\u0131k Noel Seti", "coins": 500, "image": "assets/gifts/18232.png" }, { "id": "16897", "name": "Sihirli Aksesuar", "coins": 500, "image": "assets/gifts/16897.png" }, { "id": "17213", "name": "Sonbahar Yapraklar\u0131", "coins": 500, "image": "assets/gifts/17213.png" }, { "id": "1462722", "name": "Spark Ring Earth", "coins": 500, "image": "assets/gifts/1462722.png" }, { "id": "16637", "name": "Tav\u015Fan \u015Eapkas\u0131", "coins": 500, "image": "assets/gifts/16637.png" }, { "id": "1429011", "name": "Trol F\u0131rlad\u0131!", "coins": 500, "image": "assets/gifts/1429011.png" }, { "id": "5712", "name": "Trophy", "coins": 500, "image": "assets/gifts/5712.png" }, { "id": "10667", "name": "VR G\xF6zl\xFCkleri", "coins": 500, "image": "assets/gifts/10667.png" }, { "id": "14114", "name": "XXXL \xC7i\xE7ekler", "coins": 500, "image": "assets/gifts/14114.png" }, { "id": "14883", "name": "XXXL \xC7i\xE7ekler", "coins": 500, "image": "assets/gifts/14883.png" }, { "id": "16694", "name": "XXXL \xC7i\xE7ekler", "coins": 500, "image": "assets/gifts/16694.png" }, { "id": "15064", "name": "Yar\u0131\u015F Kask\u0131", "coins": 500, "image": "assets/gifts/15064.png" }, { "id": "57011", "name": "Y\u0131ld\u0131zl\u0131 Pofuduk", "coins": 500, "image": "assets/gifts/57011.png" }, { "id": "17947", "name": "Baloncuk \xD6p\xFCc\xFC\u011F\xFC", "coins": 530, "image": "assets/gifts/17947.png" }, { "id": "58238", "name": "Davulcu Hamster", "coins": 549, "image": "assets/gifts/58238.png" }, { "id": "57593", "name": "Kovan Ka\xE7\u0131\u015F\u0131", "coins": 549, "image": "assets/gifts/57593.png" }, { "id": "17825", "name": "Para M\u0131knat\u0131s\u0131", "coins": 549, "image": "assets/gifts/17825.png" }, { "id": "739764", "name": "Kusursuz Miyavlodi", "coins": 550, "image": "assets/gifts/739764.png" }, { "id": "62487", "name": "Holografik Futbol Kart\u0131", "coins": 599, "image": "assets/gifts/62487.png" }, { "id": "8264", "name": "\u0130yi Hafta Sonlar\u0131", "coins": 599, "image": "assets/gifts/8264.png" }, { "id": "1377046", "name": "Meyve Kutusu", "coins": 599, "image": "assets/gifts/1377046.png" }, { "id": "16672", "name": "I\u015F\u0131lt\u0131l\u0131 Kanatlar", "coins": 600, "image": "assets/gifts/16672.png" }, { "id": "1342934", "name": "Sakura Fl\xFCt\xFC", "coins": 600, "image": "assets/gifts/1342934.png" }, { "id": "166576", "name": "Sakura Tarz\u0131 DJ", "coins": 600, "image": "assets/gifts/166576.png" }, { "id": "58235", "name": "Denizat\u0131 Pop", "coins": 649, "image": "assets/gifts/58235.png" }, { "id": "5897", "name": "Ku\u011Fu", "coins": 699, "image": "assets/gifts/5897.png" }, { "id": "1322359", "name": "Cafe Racer", "coins": 700, "image": "assets/gifts/1322359.png" }, { "id": "14381", "name": "Renkli Kanatlar", "coins": 700, "image": "assets/gifts/14381.png" }, { "id": "657024", "name": "Y\u0131ld\u0131z Cazibesi", "coins": 700, "image": "assets/gifts/657024.png" }, { "id": "10925", "name": "Van Kedisi", "coins": 799, "image": "assets/gifts/10925.png" }, { "id": "118817", "name": "Efsanevi Piyanist", "coins": 800, "image": "assets/gifts/118817.png" }, { "id": "440687", "name": "Gece Krall\u0131\u011F\u0131", "coins": 899, "image": "assets/gifts/440687.png" }, { "id": "1143819", "name": "Kader kutusu", "coins": 899, "image": "assets/gifts/1143819.png" }, { "id": "1137707", "name": "Sahne K\u0131vr\u0131lmas\u0131", "coins": 899, "image": "assets/gifts/1137707.png" }, { "id": "5978", "name": "Tren", "coins": 899, "image": "assets/gifts/5978.png" }, { "id": "985636", "name": "E\u011Flenceli \u015Eapka", "coins": 900, "image": "assets/gifts/985636.png" }, { "id": "15629", "name": "Orta B\xFCy\xFCkl\xFCkte Fandom", "coins": 900, "image": "assets/gifts/15629.png" }, { "id": "14770", "name": "Batmaz Flamingo", "coins": 999, "image": "assets/gifts/14770.png" }, { "id": "6233", "name": "Birlikte Seyahat", "coins": 999, "image": "assets/gifts/6233.png" }, { "id": "16749", "name": "B\xFCy\xFCk g\xF6steri", "coins": 999, "image": "assets/gifts/16749.png" }, { "id": "223804", "name": "\u0130lahi Alev", "coins": 999, "image": "assets/gifts/223804.png" }, { "id": "5976", "name": "S\u0131cak Hava Balonu", "coins": 999, "image": "assets/gifts/5976.png" }, { "id": "9717", "name": "\u015Eansl\u0131 Airdrop Kutusu", "coins": 999, "image": "assets/gifts/9717.png" }, { "id": "9138", "name": "\xDCnl\xFC Ki\u015Fi", "coins": 999, "image": "assets/gifts/9138.png" }, { "id": "1346458", "name": "Bana Tap", "coins": 1e3, "image": "assets/gifts/1346458.png" }, { "id": "16790", "name": "Benimle dans et", "coins": 1e3, "image": "assets/gifts/16790.png" }, { "id": "9498", "name": "\xC7i\xE7ek A\xE7an \u015Eeritler", "coins": 1e3, "image": "assets/gifts/9498.png" }, { "id": "56604", "name": "\xC7\xF6lde Blitzy", "coins": 1e3, "image": "assets/gifts/56604.png" }, { "id": "56605", "name": "\xC7\xF6lde Cooper", "coins": 1e3, "image": "assets/gifts/56605.png" }, { "id": "56602", "name": "\xC7\xF6lde Dino", "coins": 1e3, "image": "assets/gifts/56602.png" }, { "id": "56603", "name": "\xC7\xF6lde Tom", "coins": 1e3, "image": "assets/gifts/56603.png" }, { "id": "7871", "name": "Davullar", "coins": 1e3, "image": "assets/gifts/7871.png" }, { "id": "7882", "name": "Davullar", "coins": 1e3, "image": "assets/gifts/7882.png" }, { "id": "973086", "name": "Demir Olta", "coins": 1e3, "image": "assets/gifts/973086.png" }, { "id": "9521", "name": "dinozor", "coins": 1e3, "image": "assets/gifts/9521.png" }, { "id": "5680", "name": "Disko topu", "coins": 1e3, "image": "assets/gifts/5680.png" }, { "id": "14399", "name": "Flamingo Ritmi", "coins": 1e3, "image": "assets/gifts/14399.png" }, { "id": "11046", "name": "Galaksi", "coins": 1e3, "image": "assets/gifts/11046.png" }, { "id": "13302", "name": "I\u015F\u0131lt\u0131l\u0131 Dans", "coins": 1e3, "image": "assets/gifts/13302.png" }, { "id": "519153", "name": "Karpuz Partisi", "coins": 1e3, "image": "assets/gifts/519153.png" }, { "id": "7123", "name": "Parlak s\u0131cak hava balonu", "coins": 1e3, "image": "assets/gifts/7123.png" }, { "id": "8972", "name": "Parlayan Denizanas\u0131", "coins": 1e3, "image": "assets/gifts/8972.png" }, { "id": "12323", "name": "Parlayan Denizanas\u0131", "coins": 1e3, "image": "assets/gifts/12323.png" }, { "id": "14397", "name": "Peri Kanatlar\u0131", "coins": 1e3, "image": "assets/gifts/14397.png" }, { "id": "15510", "name": "Piknik sepeti", "coins": 1e3, "image": "assets/gifts/15510.png" }, { "id": "59321", "name": "Sihir \u0130ksiri", "coins": 1e3, "image": "assets/gifts/59321.png" }, { "id": "56608", "name": "Tundrada Blitzy", "coins": 1e3, "image": "assets/gifts/56608.png" }, { "id": "56609", "name": "Tundrada Cooper", "coins": 1e3, "image": "assets/gifts/56609.png" }, { "id": "56606", "name": "Tundrada Dino", "coins": 1e3, "image": "assets/gifts/56606.png" }, { "id": "56607", "name": "Tundrada Tom", "coins": 1e3, "image": "assets/gifts/56607.png" }, { "id": "13171", "name": "T\xFCy Yuma\u011F\u0131", "coins": 1e3, "image": "assets/gifts/13171.png" }, { "id": "56600", "name": "Volkanda Blitzy", "coins": 1e3, "image": "assets/gifts/56600.png" }, { "id": "56601", "name": "Volkanda Cooper", "coins": 1e3, "image": "assets/gifts/56601.png" }, { "id": "56598", "name": "Volkanda Dino", "coins": 1e3, "image": "assets/gifts/56598.png" }, { "id": "56599", "name": "Volkanda Tom", "coins": 1e3, "image": "assets/gifts/56599.png" }, { "id": "11879", "name": "Z\xFCrafa", "coins": 1e3, "image": "assets/gifts/11879.png" }, { "id": "6842", "name": "Z\xFCrafa Gerry", "coins": 1e3, "image": "assets/gifts/6842.png" }, { "id": "17948", "name": "Ne\u015Fe Balonu", "coins": 1030, "image": "assets/gifts/17948.png" }, { "id": "17950", "name": "\u015Eeker Bulutlar\u0131", "coins": 1030, "image": "assets/gifts/17950.png" }, { "id": "1377045", "name": "Balkaba\u011F\u0131 Arabas\u0131", "coins": 1031, "image": "assets/gifts/1377045.png" }, { "id": "7963", "name": "Elmas A\u011Fac\u0131", "coins": 1088, "image": "assets/gifts/7963.png" }, { "id": "6090", "name": "Havai fi\u015Fek", "coins": 1088, "image": "assets/gifts/6090.png" }, { "id": "14054", "name": "Alt\u0131n Y\u0131ld\u0131zlar", "coins": 1099, "image": "assets/gifts/14054.png" }, { "id": "14057", "name": "Alt\u0131n Y\u0131ld\u0131zlar", "coins": 1099, "image": "assets/gifts/14057.png" }, { "id": "17852", "name": "\xD6zel K\u0131v\u0131lc\u0131m", "coins": 1099, "image": "assets/gifts/17852.png" }, { "id": "13263", "name": "A\u015Fk S\u0131\u011F\u0131na\u011F\u0131", "coins": 1200, "image": "assets/gifts/13263.png" }, { "id": "8964", "name": "Oyun Koltu\u011Fu", "coins": 1200, "image": "assets/gifts/8964.png" }, { "id": "437679", "name": "Tav\u015Fan DJ", "coins": 1200, "image": "assets/gifts/437679.png" }, { "id": "1296816", "name": "Cad\u0131lar Bayram\u0131 \u0130\xE7ece\u011Fi", "coins": 1299, "image": "assets/gifts/1296816.png" }, { "id": "52616", "name": "Parti Lazeri", "coins": 1300, "image": "assets/gifts/52616.png" }, { "id": "13032", "name": "Sonbahar Pikni\u011Fi", "coins": 1300, "image": "assets/gifts/13032.png" }, { "id": "9588", "name": "Ay I\u015F\u0131\u011F\u0131 \xC7i\xE7e\u011Fi", "coins": 1400, "image": "assets/gifts/9588.png" }, { "id": "14398", "name": "Canl\u0131 Sahne", "coins": 1400, "image": "assets/gifts/14398.png" }, { "id": "17951", "name": "Astro Ay\u0131", "coins": 1500, "image": "assets/gifts/17951.png" }, { "id": "9824", "name": "A\u015Fk Kilidi", "coins": 1500, "image": "assets/gifts/9824.png" }, { "id": "59883", "name": "Ate\u015Fleme Kontrol\xFC", "coins": 1500, "image": "assets/gifts/59883.png" }, { "id": "9043", "name": "Ay\u0131 Pim", "coins": 1500, "image": "assets/gifts/9043.png" }, { "id": "52617", "name": "\xC7\u0131lg\u0131n Mikrofon", "coins": 1500, "image": "assets/gifts/52617.png" }, { "id": "17949", "name": "\xC7ok Haval\u0131s\u0131n", "coins": 1500, "image": "assets/gifts/17949.png" }, { "id": "7367", "name": "Diamond King", "coins": 1500, "image": "assets/gifts/7367.png" }, { "id": "1374227", "name": "Evde Kimse Var m\u0131?", "coins": 1500, "image": "assets/gifts/1374227.png" }, { "id": "11109", "name": "EWC Kupas\u0131", "coins": 1500, "image": "assets/gifts/11109.png" }, { "id": "10668", "name": "Gelecekte Kar\u015F\u0131la\u015Fma", "coins": 1500, "image": "assets/gifts/10668.png" }, { "id": "7467", "name": "Hayallerinin Pe\u015Finde", "coins": 1500, "image": "assets/gifts/7467.png" }, { "id": "1374233", "name": "\u0130yi Alametler", "coins": 1500, "image": "assets/gifts/1374233.png" }, { "id": "11584", "name": "Kontrol Alt\u0131nda", "coins": 1500, "image": "assets/gifts/11584.png" }, { "id": "10886", "name": "Patates spagetti yiyor", "coins": 1500, "image": "assets/gifts/10886.png" }, { "id": "12852", "name": "Seviye Gemisi", "coins": 1500, "image": "assets/gifts/12852.png" }, { "id": "9909", "name": "Tebrik Kart\u0131", "coins": 1500, "image": "assets/gifts/9909.png" }, { "id": "14744", "name": "Uzay Kedisi", "coins": 1500, "image": "assets/gifts/14744.png" }, { "id": "18299", "name": "Viking Hammer", "coins": 1500, "image": "assets/gifts/18299.png" }, { "id": "14210", "name": "XXL Manifestasyon", "coins": 1500, "image": "assets/gifts/14210.png" }, { "id": "15065", "name": "Yar\u0131\u015Fta \u0130lk \xC7\u0131k\u0131\u015F", "coins": 1500, "image": "assets/gifts/15065.png" }, { "id": "10991", "name": "Y\xFCzen patates", "coins": 1500, "image": "assets/gifts/10991.png" }, { "id": "10382", "name": "Kayan Y\u0131ld\u0131zlar", "coins": 1580, "image": "assets/gifts/10382.png" }, { "id": "1165294", "name": "Kayan Y\u0131ld\u0131zlar", "coins": 1580, "image": "assets/gifts/1165294.png" }, { "id": "9457", "name": "ASMR Ba\u015Flang\u0131\xE7 Kiti", "coins": 1599, "image": "assets/gifts/9457.png" }, { "id": "14658", "name": "\xC7i\xE7ek A\xE7m\u0131\u015F Kalp", "coins": 1599, "image": "assets/gifts/14658.png" }, { "id": "223562", "name": "Kalem fener", "coins": 1599, "image": "assets/gifts/223562.png" }, { "id": "657042", "name": "Sar\u0131l Ge\xE7sin", "coins": 1600, "image": "assets/gifts/657042.png" }, { "id": "8245", "name": "Ba\u015Fl\u0131yoruz", "coins": 1799, "image": "assets/gifts/8245.png" }, { "id": "7879", "name": "\u0130lgi Oda\u011F\u0131", "coins": 1799, "image": "assets/gifts/7879.png" }, { "id": "8277", "name": "A\u015Fk Damlas\u0131", "coins": 1800, "image": "assets/gifts/8277.png" }, { "id": "10407", "name": "Dikkat et", "coins": 1800, "image": "assets/gifts/10407.png" }, { "id": "16670", "name": "Dokuz Kuyruklu Tilki", "coins": 1800, "image": "assets/gifts/16670.png" }, { "id": "105795", "name": "Freestyle", "coins": 1800, "image": "assets/gifts/105795.png" }, { "id": "6862", "name": "Cooper Eve U\xE7uyor", "coins": 1999, "image": "assets/gifts/6862.png" }, { "id": "6562", "name": "Dans Edelim", "coins": 1999, "image": "assets/gifts/6562.png" }, { "id": "7529", "name": "Gizemli Havai Fi\u015Fek", "coins": 1999, "image": "assets/gifts/7529.png" }, { "id": "946652", "name": "Haz\u0131rlanma", "coins": 1999, "image": "assets/gifts/946652.png" }, { "id": "6789", "name": "K\u0131rm\u0131z\u0131 Hal\u0131n\u0131n Y\u0131ld\u0131z\u0131", "coins": 1999, "image": "assets/gifts/6789.png" }, { "id": "11079", "name": "Sahil Kul\xFCbesi", "coins": 1999, "image": "assets/gifts/11079.png" }, { "id": "16380", "name": "Bu G\xFCl\xFC Kabul Et!", "coins": 2e3, "image": "assets/gifts/16380.png" }, { "id": "16192", "name": "G\xFC\xE7l\xFC \xC7ift", "coins": 2e3, "image": "assets/gifts/16192.png" }, { "id": "13447", "name": "Kristal Ta\xE7", "coins": 2e3, "image": "assets/gifts/13447.png" }, { "id": "6417", "name": "Kul\xFCp", "coins": 2e3, "image": "assets/gifts/6417.png" }, { "id": "15681", "name": "Tatilden CANLI Yay\u0131n", "coins": 2e3, "image": "assets/gifts/15681.png" }, { "id": "17952", "name": "Y\u0131ld\u0131zlara Do\u011Fru", "coins": 2e3, "image": "assets/gifts/17952.png" }, { "id": "6820", "name": "Balina Dal\u0131\u015F\u0131", "coins": 2150, "image": "assets/gifts/6820.png" }, { "id": "16190", "name": "A\u015Fk Limonatas\u0131", "coins": 2199, "image": "assets/gifts/16190.png" }, { "id": "5774", "name": "Deniz motoru", "coins": 2199, "image": "assets/gifts/5774.png" }, { "id": "14789", "name": "Jollie'nin Kalbi", "coins": 2199, "image": "assets/gifts/14789.png" }, { "id": "14790", "name": "Rocky'nin Yumru\u011Fu", "coins": 2199, "image": "assets/gifts/14790.png" }, { "id": "14788", "name": "Rosie'ye \xD6p\xFCc\xFCk G\xF6nderin", "coins": 2199, "image": "assets/gifts/14788.png" }, { "id": "14791", "name": "Sage'in Jeton Botu", "coins": 2199, "image": "assets/gifts/14791.png" }, { "id": "52618", "name": "I\u015F\u0131k Dalgalar\u0131", "coins": 2200, "image": "assets/gifts/52618.png" }, { "id": "17953", "name": "Buzlu Tatlar", "coins": 2380, "image": "assets/gifts/17953.png" }, { "id": "1322362", "name": "Chopper Motosiklet", "coins": 2499, "image": "assets/gifts/1322362.png" }, { "id": "62501", "name": "H\u0131zl\u0131 Ayakl\u0131 Tom", "coins": 2499, "image": "assets/gifts/62501.png" }, { "id": "15541", "name": "Yaz Bileti L", "coins": 2499, "image": "assets/gifts/15541.png" }, { "id": "11811", "name": "Hayvan Grubu", "coins": 2500, "image": "assets/gifts/11811.png" }, { "id": "16101", "name": "Uzay K\xF6pe\u011Fi", "coins": 2500, "image": "assets/gifts/16101.png" }, { "id": "7881", "name": "Sihir Sahnesi", "coins": 2599, "image": "assets/gifts/7881.png" }, { "id": "139586", "name": "Kutlama Band\u0131", "coins": 2800, "image": "assets/gifts/139586.png" }, { "id": "1347188", "name": "Ta\xE7 bal\u0131\u011F\u0131", "coins": 2800, "image": "assets/gifts/1347188.png" }, { "id": "17954", "name": "Tom ve Sam'in Deniz Yolculu\u011Fu", "coins": 2850, "image": "assets/gifts/17954.png" }, { "id": "5765", "name": "Motorsiklet", "coins": 2988, "image": "assets/gifts/5765.png" }, { "id": "13643", "name": "Pembe R\xFCya", "coins": 2988, "image": "assets/gifts/13643.png" }, { "id": "10430", "name": "Bo\u011Fa", "coins": 2999, "image": "assets/gifts/10430.png" }, { "id": "1354783", "name": "Efsane Par\u015F\xF6meni", "coins": 2999, "image": "assets/gifts/1354783.png" }, { "id": "167002", "name": "G\xFCn Bat\u0131m\u0131nda A\u015Fk", "coins": 2999, "image": "assets/gifts/167002.png" }, { "id": "1354592", "name": "\u0130\u015Faret feneri", "coins": 2999, "image": "assets/gifts/1354592.png" }, { "id": "17336", "name": "Kalp Balonu", "coins": 2999, "image": "assets/gifts/17336.png" }, { "id": "131894", "name": "Ma\xE7 Tutkunu", "coins": 2999, "image": "assets/gifts/131894.png" }, { "id": "17762", "name": "Parti Otob\xFCs\xFC", "coins": 2999, "image": "assets/gifts/17762.png" }, { "id": "9468", "name": "Ritmik Ay\u0131", "coins": 2999, "image": "assets/gifts/9468.png" }, { "id": "133121", "name": "Rosie Sahnede", "coins": 2999, "image": "assets/gifts/133121.png" }, { "id": "6431", "name": "Sahil G\xFCn\xFC", "coins": 2999, "image": "assets/gifts/6431.png" }, { "id": "12679", "name": "Seviye Atlama Sahne I\u015F\u0131\u011F\u0131", "coins": 2999, "image": "assets/gifts/12679.png" }, { "id": "1241064", "name": "Vatoz Serenad\u0131", "coins": 2999, "image": "assets/gifts/1241064.png" }, { "id": "59322", "name": "\xC7a\u011Fr\u0131 Borusu", "coins": 3e3, "image": "assets/gifts/59322.png" }, { "id": "8188", "name": "Dans Eden Ay\u0131lar", "coins": 3e3, "image": "assets/gifts/8188.png" }, { "id": "8086", "name": "Drift Yapan Araba", "coins": 3e3, "image": "assets/gifts/8086.png" }, { "id": "6563", "name": "Meteor Ya\u011Fmuru", "coins": 3e3, "image": "assets/gifts/6563.png" }, { "id": "1354593", "name": "Pervaneli S\u0131rt \xC7antas\u0131", "coins": 3e3, "image": "assets/gifts/1354593.png" }, { "id": "56612", "name": "Denizde Blitzy", "coins": 3088, "image": "assets/gifts/56612.png" }, { "id": "56613", "name": "Denizde Cooper", "coins": 3088, "image": "assets/gifts/56613.png" }, { "id": "56610", "name": "Denizde Dino", "coins": 3088, "image": "assets/gifts/56610.png" }, { "id": "56611", "name": "Denizde Tom", "coins": 3088, "image": "assets/gifts/56611.png" }, { "id": "52619", "name": "Hip-Hop\xE7u Tavuk", "coins": 3200, "image": "assets/gifts/52619.png" }, { "id": "17956", "name": "B\xFCy\xFCk Hayaller", "coins": 3350, "image": "assets/gifts/17956.png" }, { "id": "17955", "name": "Yukar\u0131 Bak", "coins": 3350, "image": "assets/gifts/17955.png" }, { "id": "9149", "name": "Dev", "coins": 3999, "image": "assets/gifts/9149.png" }, { "id": "165840", "name": "DJ Sahnesi", "coins": 3999, "image": "assets/gifts/165840.png" }, { "id": "1321071", "name": "LIVE Ranking Party", "coins": 3999, "image": "assets/gifts/1321071.png" }, { "id": "12977", "name": "\xD6zg\xFCr Ruh", "coins": 3999, "image": "assets/gifts/12977.png" }, { "id": "1462723", "name": "Spark Stage Earth", "coins": 3999, "image": "assets/gifts/1462723.png" }, { "id": "1322363", "name": "Kompakt Elektrikli Ara\xE7", "coins": 4e3, "image": "assets/gifts/1322363.png" }, { "id": "10396", "name": "Oyun Klavyesi", "coins": 4e3, "image": "assets/gifts/10396.png" }, { "id": "9532", "name": "Parlak Parla", "coins": 4088, "image": "assets/gifts/9532.png" }, { "id": "16899", "name": "Sihirli D\xFCnya", "coins": 4088, "image": "assets/gifts/16899.png" }, { "id": "15696", "name": "Bir \xDCst Seviye", "coins": 4099, "image": "assets/gifts/15696.png" }, { "id": "8564", "name": "Trakt\xF6r", "coins": 4099, "image": "assets/gifts/8564.png" }, { "id": "11810", "name": "Konseriniz", "coins": 4500, "image": "assets/gifts/11810.png" }, { "id": "13604", "name": "K\u0131zg\u0131n Ejderha", "coins": 4888, "image": "assets/gifts/13604.png" }, { "id": "5767", "name": "\xD6zel Jet", "coins": 4888, "image": "assets/gifts/5767.png" }, { "id": "7124", "name": "\xD6zel Jet", "coins": 4888, "image": "assets/gifts/7124.png" }, { "id": "6646", "name": "Yavru Kedi Leon", "coins": 4888, "image": "assets/gifts/6646.png" }, { "id": "17957", "name": "\u015Eeker B\u0131y\u0131klar", "coins": 4918, "image": "assets/gifts/17957.png" }, { "id": "17823", "name": "Buza\u011F\u0131 Benny", "coins": 4999, "image": "assets/gifts/17823.png" }, { "id": "1143821", "name": "Denizin S\u0131nav\u0131", "coins": 4999, "image": "assets/gifts/1143821.png" }, { "id": "14769", "name": "Kahraman Uzay Gemisi", "coins": 4999, "image": "assets/gifts/14769.png" }, { "id": "105810", "name": "Muhaf\u0131z Yemini", "coins": 4999, "image": "assets/gifts/105810.png" }, { "id": "14384", "name": "Sage'in Ser\xFCveni", "coins": 4999, "image": "assets/gifts/14384.png" }, { "id": "13061", "name": "Spor Araba", "coins": 4999, "image": "assets/gifts/13061.png" }, { "id": "10175", "name": "1. Y\u0131l D\xF6n\xFCm\xFC", "coins": 5e3, "image": "assets/gifts/10175.png" }, { "id": "15464", "name": "Arcane Card", "coins": 5e3, "image": "assets/gifts/15464.png" }, { "id": "547121", "name": "\xC7\xF6l Kurdu", "coins": 5e3, "image": "assets/gifts/547121.png" }, { "id": "167005", "name": "Deniz Kenar\u0131 Romantizmi", "coins": 5e3, "image": "assets/gifts/167005.png" }, { "id": "1347190", "name": "Deniz Kenar\u0131 Romantizmi", "coins": 5e3, "image": "assets/gifts/1347190.png" }, { "id": "10588", "name": "Elmas Silah", "coins": 5e3, "image": "assets/gifts/10588.png" }, { "id": "11838", "name": "Elmas Silah", "coins": 5e3, "image": "assets/gifts/11838.png" }, { "id": "14768", "name": "Elmas Silah", "coins": 5e3, "image": "assets/gifts/14768.png" }, { "id": "56861", "name": "Leon'un M\xFCh\xFCrl\xFC Pelerini", "coins": 5e3, "image": "assets/gifts/56861.png" }, { "id": "973116", "name": "Mistik Olta", "coins": 5e3, "image": "assets/gifts/973116.png" }, { "id": "15680", "name": "Tatilde CANLI Yay\u0131n", "coins": 5e3, "image": "assets/gifts/15680.png" }, { "id": "17713", "name": "Topluluk G\xFCc\xFC", "coins": 5e3, "image": "assets/gifts/17713.png" }, { "id": "9500", "name": "U\xE7an Jetler", "coins": 5e3, "image": "assets/gifts/9500.png" }, { "id": "5338", "name": "Unicorn Fantasy", "coins": 5e3, "image": "assets/gifts/5338.png" }, { "id": "5348", "name": "Unicorn Fantasy", "coins": 5e3, "image": "assets/gifts/5348.png" }, { "id": "6942", "name": "Unicorn Fantasy", "coins": 5e3, "image": "assets/gifts/6942.png" }, { "id": "8988", "name": "Uzayl\u0131 DJ", "coins": 5e3, "image": "assets/gifts/8988.png" }, { "id": "232366", "name": "Dondurma Makinesi", "coins": 5288, "image": "assets/gifts/232366.png" }, { "id": "17958", "name": "Pofuduk Dostlar", "coins": 5388, "image": "assets/gifts/17958.png" }, { "id": "10517", "name": "\xC7\xF6l Kurdu", "coins": 5500, "image": "assets/gifts/10517.png" }, { "id": "8469", "name": "Kurt", "coins": 5500, "image": "assets/gifts/8469.png" }, { "id": "8778", "name": "Kurt", "coins": 5500, "image": "assets/gifts/8778.png" }, { "id": "10892", "name": "Kurt", "coins": 5500, "image": "assets/gifts/10892.png" }, { "id": "17959", "name": "Aslanc\u0131k Bulutlarda", "coins": 5888, "image": "assets/gifts/17959.png" }, { "id": "17960", "name": "Kahraman\u0131n Ser\xFCveni", "coins": 5888, "image": "assets/gifts/17960.png" }, { "id": "133123", "name": "Hayalimdeki Sahne", "coins": 5999, "image": "assets/gifts/133123.png" }, { "id": "14659", "name": "Sad\u0131k Kalp", "coins": 5999, "image": "assets/gifts/14659.png" }, { "id": "1374235", "name": "Bir Konu\u011Fumuz Var!", "coins": 6e3, "image": "assets/gifts/1374235.png" }, { "id": "10669", "name": "Gelecek \u015Eehri", "coins": 6e3, "image": "assets/gifts/10669.png" }, { "id": "15066", "name": "G\xFC\xE7l\xFC Fini\u015F", "coins": 6e3, "image": "assets/gifts/15066.png" }, { "id": "1406461", "name": "Kapadokya'da Alt\u0131n Saat", "coins": 6e3, "image": "assets/gifts/1406461.png" }, { "id": "946664", "name": "Poz Ver", "coins": 6e3, "image": "assets/gifts/946664.png" }, { "id": "1374228", "name": "Seni Yeme\u011Fe Bekleriz", "coins": 6e3, "image": "assets/gifts/1374228.png" }, { "id": "11585", "name": "S\u0131k\u0131 \xC7al\u0131\u015F Daha S\u0131k\u0131 E\u011Flen", "coins": 6e3, "image": "assets/gifts/11585.png" }, { "id": "7841", "name": "Sizinle", "coins": 6e3, "image": "assets/gifts/7841.png" }, { "id": "10672", "name": "Yeni \u015Eehirde Sam", "coins": 6e3, "image": "assets/gifts/10672.png" }, { "id": "59884", "name": "Yenilenmi\u015F Z\u0131rh", "coins": 6e3, "image": "assets/gifts/59884.png" }, { "id": "1296819", "name": "Yokai Gecesi", "coins": 6e3, "image": "assets/gifts/1296819.png" }, { "id": "9467", "name": "Leopar Lili", "coins": 6599, "image": "assets/gifts/9467.png" }, { "id": "6790", "name": "Kutlama Zaman\u0131", "coins": 6999, "image": "assets/gifts/6790.png" }, { "id": "8247", "name": "Mutlu Partiler", "coins": 6999, "image": "assets/gifts/8247.png" }, { "id": "1137712", "name": "Son Riff K\xFCkremesi", "coins": 6999, "image": "assets/gifts/1137712.png" }, { "id": "10176", "name": "2. Y\u0131l D\xF6n\xFCm\xFC", "coins": 7e3, "image": "assets/gifts/10176.png" }, { "id": "1322365", "name": "Ralli Arabas\u0131", "coins": 7e3, "image": "assets/gifts/1322365.png" }, { "id": "47645", "name": "Siyah Ku\u011Fu", "coins": 7e3, "image": "assets/gifts/47645.png" }, { "id": "6089", "name": "Spor Araba", "coins": 7e3, "image": "assets/gifts/6089.png" }, { "id": "17961", "name": "Majestic Hearts", "coins": 7238, "image": "assets/gifts/17961.png" }, { "id": "16206", "name": "Haydi Alpha Drifter", "coins": 7700, "image": "assets/gifts/16206.png" }, { "id": "7764", "name": "Y\u0131ld\u0131z Taht\u0131", "coins": 7999, "image": "assets/gifts/7764.png" }, { "id": "8420", "name": "Y\u0131ld\u0131z Taht\u0131", "coins": 7999, "image": "assets/gifts/8420.png" }, { "id": "15048", "name": "Cennet Ku\u015Fu", "coins": 8e3, "image": "assets/gifts/15048.png" }, { "id": "1143822", "name": "F\u0131rt\u0131na Dalgas\u0131 Z\u0131rh\u0131", "coins": 8999, "image": "assets/gifts/1143822.png" }, { "id": "9486", "name": "Saksafon", "coins": 9e3, "image": "assets/gifts/9486.png" }, { "id": "8916", "name": "Leon ve Lili", "coins": 9699, "image": "assets/gifts/8916.png" }, { "id": "8417", "name": "Ahtapot", "coins": 1e4, "image": "assets/gifts/8417.png" }, { "id": "6203", "name": "G\xFCn Bat\u0131m\u0131 Otoyolu", "coins": 1e4, "image": "assets/gifts/6203.png" }, { "id": "13469", "name": "Henry", "coins": 1e4, "image": "assets/gifts/13469.png" }, { "id": "973132", "name": "Kristal Olta", "coins": 1e4, "image": "assets/gifts/973132.png" }, { "id": "6149", "name": "Y\u0131ld\u0131zlar Aras\u0131", "coins": 1e4, "image": "assets/gifts/6149.png" }, { "id": "169261", "name": "Do\u011Frulanm\u0131\u015F Arac\u0131", "coins": 10999, "image": "assets/gifts/169261.png" }, { "id": "5789", "name": "\u015Eahin", "coins": 10999, "image": "assets/gifts/5789.png" }, { "id": "7627", "name": "\u015Eahin", "coins": 10999, "image": "assets/gifts/7627.png" }, { "id": "8503", "name": "\u015Eahin", "coins": 10999, "image": "assets/gifts/8503.png" }, { "id": "16194", "name": "\u015Eahin", "coins": 10999, "image": "assets/gifts/16194.png" }, { "id": "10177", "name": "3. Y\u0131l D\xF6n\xFCm\xFC", "coins": 12e3, "image": "assets/gifts/10177.png" }, { "id": "8599", "name": "Cabrio Araba", "coins": 12e3, "image": "assets/gifts/8599.png" }, { "id": "1322366", "name": "Hot Rod'lar", "coins": 12e3, "image": "assets/gifts/1322366.png" }, { "id": "8419", "name": "K\u0131rm\u0131z\u0131 Y\u0131ld\u0131r\u0131m", "coins": 12e3, "image": "assets/gifts/8419.png" }, { "id": "15751", "name": "S\xFCperstar", "coins": 12e3, "image": "assets/gifts/15751.png" }, { "id": "127022", "name": "Efsane Binici", "coins": 12999, "image": "assets/gifts/127022.png" }, { "id": "12680", "name": "Seviye Atlama Manzaras\u0131", "coins": 12999, "image": "assets/gifts/12680.png" }, { "id": "15542", "name": "Yaz Bileti XL", "coins": 13500, "image": "assets/gifts/15542.png" }, { "id": "946670", "name": "G\xFCnd\xFCz Lansman\u0131", "coins": 13999, "image": "assets/gifts/946670.png" }, { "id": "1190501", "name": "G\xFCnd\xFCz Lansman\u0131", "coins": 13999, "image": "assets/gifts/1190501.png" }, { "id": "6588", "name": "Uzay Gemisi", "coins": 13999, "image": "assets/gifts/6588.png" }, { "id": "1322369", "name": "Canavar Kamyon", "coins": 14e3, "image": "assets/gifts/1322369.png" }, { "id": "1377331", "name": "Demir \u0130rade", "coins": 14999, "image": "assets/gifts/1377331.png" }, { "id": "972120", "name": "Kar Ay\u0131 \u015Eemsiyesi", "coins": 14999, "image": "assets/gifts/972120.png" }, { "id": "1143825", "name": "Kral\u0131n Kan\u0131t\u0131", "coins": 14999, "image": "assets/gifts/1143825.png" }, { "id": "14660", "name": "Kristal Kalp", "coins": 14999, "image": "assets/gifts/14660.png" }, { "id": "18189", "name": "Aile Zaman\u0131", "coins": 15e3, "image": "assets/gifts/18189.png" }, { "id": "53761", "name": "Asya \xC7itas\u0131", "coins": 15e3, "image": "assets/gifts/53761.png" }, { "id": "1321083", "name": "Corgi's Happy Chuseok", "coins": 15e3, "image": "assets/gifts/1321083.png" }, { "id": "51283", "name": "DJ Zirvesi", "coins": 15e3, "image": "assets/gifts/51283.png" }, { "id": "165844", "name": "DJ Zirvesi", "coins": 15e3, "image": "assets/gifts/165844.png" }, { "id": "1374230", "name": "E\u011Flence Evi", "coins": 15e3, "image": "assets/gifts/1374230.png" }, { "id": "16115", "name": "Firelight Krall\u0131\u011F\u0131", "coins": 15e3, "image": "assets/gifts/16115.png" }, { "id": "10670", "name": "Gelecek Yolculu\u011Fu", "coins": 15e3, "image": "assets/gifts/10670.png" }, { "id": "8912", "name": "G\xFCl Nebulas\u0131", "coins": 15e3, "image": "assets/gifts/8912.png" }, { "id": "16203", "name": "Haydi Asil At", "coins": 15e3, "image": "assets/gifts/16203.png" }, { "id": "1322371", "name": "Klasik Araba", "coins": 15e3, "image": "assets/gifts/1322371.png" }, { "id": "17446", "name": "Legendary Aegis", "coins": 15e3, "image": "assets/gifts/17446.png" }, { "id": "8603", "name": "Leopar", "coins": 15e3, "image": "assets/gifts/8603.png" }, { "id": "8739", "name": "Leopar", "coins": 15e3, "image": "assets/gifts/8739.png" }, { "id": "11091", "name": "Oyun Konsolu", "coins": 15e3, "image": "assets/gifts/11091.png" }, { "id": "11586", "name": "Parti Hi\xE7 Bitmesin", "coins": 15e3, "image": "assets/gifts/11586.png" }, { "id": "8970", "name": "Piramitler", "coins": 15e3, "image": "assets/gifts/8970.png" }, { "id": "9193", "name": "Riyad", "coins": 15e3, "image": "assets/gifts/9193.png" }, { "id": "1374236", "name": "R\xFCya Gibi Bir Gece", "coins": 15e3, "image": "assets/gifts/1374236.png" }, { "id": "47644", "name": "Siyah Kurt", "coins": 15e3, "image": "assets/gifts/47644.png" }, { "id": "547119", "name": "Siyah Kurt", "coins": 15e3, "image": "assets/gifts/547119.png" }, { "id": "14690", "name": "Topluluk Deste\u011Fi", "coins": 15e3, "image": "assets/gifts/14690.png" }, { "id": "13064", "name": "Beyaz Kaplan", "coins": 15999, "image": "assets/gifts/13064.png" }, { "id": "14440", "name": "Beyaz Kaplan", "coins": 15999, "image": "assets/gifts/14440.png" }, { "id": "105817", "name": "Stad", "coins": 15999, "image": "assets/gifts/105817.png" }, { "id": "1322377", "name": "Jet Arabas\u0131", "coins": 17e3, "image": "assets/gifts/1322377.png" }, { "id": "9466", "name": "Lunapark", "coins": 17e3, "image": "assets/gifts/9466.png" }, { "id": "1347187", "name": "Deniz Kabu\u011Fu \u015Eatosu", "coins": 18e3, "image": "assets/gifts/1347187.png" }, { "id": "59885", "name": "Z\u0131rh D\xFCnyaya Kar\u015F\u0131", "coins": 18999, "image": "assets/gifts/59885.png" }, { "id": "1322378", "name": "S\xFCper Otomobil", "coins": 19e3, "image": "assets/gifts/1322378.png" }, { "id": "8248", "name": "A\u015Fk U\xE7u\u015Fu", "coins": 19999, "image": "assets/gifts/8248.png" }, { "id": "1296826", "name": "Maskeli Balo", "coins": 19999, "image": "assets/gifts/1296826.png" }, { "id": "223802", "name": "Olimpos Da\u011F\u0131", "coins": 19999, "image": "assets/gifts/223802.png" }, { "id": "7125", "name": "Ayr\u0131cal\u0131kl\u0131 Mekik", "coins": 2e4, "image": "assets/gifts/7125.png" }, { "id": "6833", "name": "Castle Fantasy", "coins": 2e4, "image": "assets/gifts/6833.png" }, { "id": "10022", "name": "Gyeongbokgung", "coins": 2e4, "image": "assets/gifts/10022.png" }, { "id": "10398", "name": "Spark", "coins": 2e4, "image": "assets/gifts/10398.png" }, { "id": "6751", "name": "TikTok Uzay Meki\u011Fi", "coins": 2e4, "image": "assets/gifts/6751.png" }, { "id": "1462725", "name": "\xC7i\xE7ek A\xE7an Miras", "coins": 21e3, "image": "assets/gifts/1462725.png" }, { "id": "1322386", "name": "Pop Off", "coins": 21e3, "image": "assets/gifts/1322386.png" }, { "id": "12853", "name": "Seviye Gemisi", "coins": 21e3, "image": "assets/gifts/12853.png" }, { "id": "47646", "name": "Siyah Kaplan", "coins": 22e3, "image": "assets/gifts/47646.png" }, { "id": "1241070", "name": "Siren Aryas\u0131", "coins": 22500, "image": "assets/gifts/1241070.png" }, { "id": "14661", "name": "Sonsuz Kalp", "coins": 23999, "image": "assets/gifts/14661.png" }, { "id": "7400", "name": "Adam'\u0131n Hayali", "coins": 25999, "image": "assets/gifts/7400.png" }, { "id": "7319", "name": "Anka ku\u015Fu", "coins": 25999, "image": "assets/gifts/7319.png" }, { "id": "972130", "name": "Kardan Do\u011Fan Rin", "coins": 25999, "image": "assets/gifts/972130.png" }, { "id": "1377335", "name": "Katleden K\xF6t\xFCl\xFCk", "coins": 25999, "image": "assets/gifts/1377335.png" }, { "id": "59800", "name": "T-rex", "coins": 25999, "image": "assets/gifts/59800.png" }, { "id": "7610", "name": "Ejderha Alevi", "coins": 26999, "image": "assets/gifts/7610.png" }, { "id": "6369", "name": "Aslan", "coins": 29999, "image": "assets/gifts/6369.png" }, { "id": "15438", "name": "CANLI Yay\u0131n Efsaneleri", "coins": 29999, "image": "assets/gifts/15438.png" }, { "id": "8391", "name": "Balina Sam", "coins": 3e4, "image": "assets/gifts/8391.png" }, { "id": "8602", "name": "Goril", "coins": 3e4, "image": "assets/gifts/8602.png" }, { "id": "973150", "name": "Sihirli Olta", "coins": 3e4, "image": "assets/gifts/973150.png" }, { "id": "17710", "name": "Topluluk Efsaneleri", "coins": 3e4, "image": "assets/gifts/17710.png" }, { "id": "17824", "name": "Koruyucu Gergedan", "coins": 30999, "image": "assets/gifts/17824.png" }, { "id": "7823", "name": "Leon ve Aslan", "coins": 34e3, "image": "assets/gifts/7823.png" }, { "id": "8456", "name": "Zeus", "coins": 34e3, "image": "assets/gifts/8456.png" }, { "id": "8624", "name": "Zeus", "coins": 34e3, "image": "assets/gifts/8624.png" }, { "id": "7312", "name": "TikTok Universe+", "coins": 34999, "image": "assets/gifts/7312.png" }, { "id": "8651", "name": "Sava\u015Fan \u015Eahin", "coins": 39999, "image": "assets/gifts/8651.png" }, { "id": "8582", "name": "TikTok Stars", "coins": 39999, "image": "assets/gifts/8582.png" }, { "id": "9092", "name": "Ate\u015F Anka ku\u015Fu", "coins": 41999, "image": "assets/gifts/9092.png" }, { "id": "1377342", "name": "Adil Kral", "coins": 42999, "image": "assets/gifts/1377342.png" }, { "id": "9427", "name": "Kanatl\u0131 At", "coins": 42999, "image": "assets/gifts/9427.png" }, { "id": "972138", "name": "Yuki'nin N\xF6beti", "coins": 42999, "image": "assets/gifts/972138.png" }, { "id": "9072", "name": "TikTok Universe", "coins": 44999, "image": "assets/gifts/9072.png" }, { "id": "9101", "name": "TikTok Universe", "coins": 44999, "image": "assets/gifts/9101.png" }];
  }
});

// dist/people.mjs
function interaction(profile, type, payload, now = Date.now()) {
  if (!profileGroups.includes(type)) return profile;
  const result = { ...profile };
  result[type + "FirstAt"] = result[type + "FirstAt"] || now;
  result[type + "At"] = now;
  const increment = type === "gift" ? count(payload.giftCount) || 1 : type === "like" ? count(Number(payload.likeCount ?? payload.like_count ?? payload.count)) || 1 : 1;
  result[type + "Count"] = Math.min(1e9, count(result[type + "Count"]) + increment);
  if (type === "gift") {
    result.coinTotal = Math.min(1e9, count(result.coinTotal) + count(payload.coins));
    result.lastGiftId = String(payload.giftId ?? payload.gift_id ?? payload.gift?.id ?? "").slice(0, 32);
    result.lastGiftName = String(payload.giftName ?? payload.gift?.name ?? payload.giftDetails?.name ?? "Hediye").slice(0, 80);
  }
  delete result.lastComment;
  return result;
}
function clearInteractions(profile) {
  const result = { ...profile };
  for (const group of profileGroups) for (const suffix of ["Count", "At", "FirstAt"]) delete result[group + suffix];
  delete result.lastComment;
  delete result.coinTotal;
  delete result.lastGiftId;
  delete result.lastGiftName;
  return result;
}
var profileGroups, count;
var init_people = __esm({
  "dist/people.mjs"() {
    profileGroups = ["chat", "like", "gift"];
    count = (value) => Number.isSafeInteger(value) && value > 0 ? Math.min(value, 1e9) : 0;
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/utils.js
function readUInt(input, bits, offset = 0, isBigEndian = false) {
  const endian = isBigEndian ? "BE" : "LE";
  const methodName = `readUInt${bits}${endian}`;
  return methods[methodName](input, offset);
}
function readBox(input, offset) {
  if (input.length - offset < BOX_HEADER_SIZE)
    return void 0;
  const boxSize = readUInt32BE(input, offset);
  if (input.length - offset < boxSize)
    return void 0;
  return {
    name: toUTF8String(input, 4 + offset, 8 + offset),
    offset,
    size: boxSize
  };
}
function findBox(input, boxName, startOffset) {
  let currentOffset = startOffset;
  while (currentOffset < input.length) {
    if (input.length - currentOffset < 4)
      break;
    const boxSize = readUInt32BE(input, currentOffset);
    if (boxSize < BOX_HEADER_SIZE) {
      currentOffset += BOX_HEADER_SIZE;
      continue;
    }
    const box = readBox(input, currentOffset);
    if (!box)
      break;
    if (box.name === boxName)
      return box;
    currentOffset += box.size;
  }
  return void 0;
}
var decoder, toUTF8String, toHexString, getView, readInt16LE, readUInt16BE, readUInt16LE, readUInt24LE, readInt32LE, readUInt32BE, readUInt32LE, readUInt64, methods, BOX_HEADER_SIZE;
var init_utils = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/utils.js"() {
    decoder = new TextDecoder();
    toUTF8String = (input, start2 = 0, end = input.length) => decoder.decode(input.slice(start2, end));
    toHexString = (input, start2 = 0, end = input.length) => input.slice(start2, end).reduce((memo, i) => memo + `0${i.toString(16)}`.slice(-2), "");
    getView = (input, offset) => new DataView(input.buffer, input.byteOffset + offset);
    readInt16LE = (input, offset = 0) => getView(input, offset).getInt16(0, true);
    readUInt16BE = (input, offset = 0) => getView(input, offset).getUint16(0, false);
    readUInt16LE = (input, offset = 0) => getView(input, offset).getUint16(0, true);
    readUInt24LE = (input, offset = 0) => {
      const view = getView(input, offset);
      return view.getUint16(0, true) + (view.getUint8(2) << 16);
    };
    readInt32LE = (input, offset = 0) => getView(input, offset).getInt32(0, true);
    readUInt32BE = (input, offset = 0) => getView(input, offset).getUint32(0, false);
    readUInt32LE = (input, offset = 0) => getView(input, offset).getUint32(0, true);
    readUInt64 = (input, offset, isBigEndian) => getView(input, offset).getBigUint64(0, !isBigEndian);
    methods = {
      readUInt16BE,
      readUInt16LE,
      readUInt32BE,
      readUInt32LE
    };
    BOX_HEADER_SIZE = 8;
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/bmp.js
var BMP;
var init_bmp = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/bmp.js"() {
    init_utils();
    BMP = {
      validate: (input) => toUTF8String(input, 0, 2) === "BM",
      calculate: (input) => ({
        height: Math.abs(readInt32LE(input, 22)),
        width: readUInt32LE(input, 18)
      })
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/ico.js
function getSizeFromOffset(input, offset) {
  const value = input[offset];
  return value === 0 ? 256 : value;
}
function getImageSize(input, imageIndex) {
  const offset = SIZE_HEADER + imageIndex * SIZE_IMAGE_ENTRY;
  return {
    height: getSizeFromOffset(input, offset + 1),
    width: getSizeFromOffset(input, offset)
  };
}
var TYPE_ICON, SIZE_HEADER, SIZE_IMAGE_ENTRY, ICO;
var init_ico = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/ico.js"() {
    init_utils();
    TYPE_ICON = 1;
    SIZE_HEADER = 2 + 2 + 2;
    SIZE_IMAGE_ENTRY = 1 + 1 + 1 + 1 + 2 + 2 + 4 + 4;
    ICO = {
      validate(input) {
        const reserved = readUInt16LE(input, 0);
        const imageCount = readUInt16LE(input, 4);
        if (reserved !== 0 || imageCount === 0)
          return false;
        const imageType = readUInt16LE(input, 2);
        return imageType === TYPE_ICON;
      },
      calculate(input) {
        const nbImages = readUInt16LE(input, 4);
        if (SIZE_HEADER + nbImages * SIZE_IMAGE_ENTRY > input.length) {
          throw new TypeError("Invalid ICO");
        }
        const imageSize2 = getImageSize(input, 0);
        if (nbImages === 1)
          return imageSize2;
        const images = [];
        for (let imageIndex = 0; imageIndex < nbImages; imageIndex += 1) {
          images.push(getImageSize(input, imageIndex));
        }
        return {
          width: imageSize2.width,
          height: imageSize2.height,
          images
        };
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/cur.js
var TYPE_CURSOR, CUR;
var init_cur = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/cur.js"() {
    init_ico();
    init_utils();
    TYPE_CURSOR = 2;
    CUR = {
      validate(input) {
        const reserved = readUInt16LE(input, 0);
        const imageCount = readUInt16LE(input, 4);
        if (reserved !== 0 || imageCount === 0)
          return false;
        const imageType = readUInt16LE(input, 2);
        return imageType === TYPE_CURSOR;
      },
      calculate: (input) => ICO.calculate(input)
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/dds.js
var DDS;
var init_dds = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/dds.js"() {
    init_utils();
    DDS = {
      validate: (input) => readUInt32LE(input, 0) === 542327876,
      calculate: (input) => ({
        height: readUInt32LE(input, 12),
        width: readUInt32LE(input, 16)
      })
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/gif.js
var gifRegexp, GIF;
var init_gif = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/gif.js"() {
    init_utils();
    gifRegexp = /^GIF8[79]a/;
    GIF = {
      validate: (input) => gifRegexp.test(toUTF8String(input, 0, 6)),
      calculate: (input) => ({
        height: readUInt16LE(input, 8),
        width: readUInt16LE(input, 6)
      })
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/heif.js
var brandMap, HEIF;
var init_heif = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/heif.js"() {
    init_utils();
    brandMap = {
      avif: "avif",
      mif1: "heif",
      msf1: "heif",
      heic: "heic",
      heix: "heic",
      hevc: "heic",
      hevx: "heic"
    };
    HEIF = {
      validate(input) {
        const boxType = toUTF8String(input, 4, 8);
        if (boxType !== "ftyp")
          return false;
        const ftypBox = findBox(input, "ftyp", 0);
        if (!ftypBox)
          return false;
        const brand = toUTF8String(input, ftypBox.offset + 8, ftypBox.offset + 12);
        return brand in brandMap;
      },
      calculate(input) {
        const metaBox = findBox(input, "meta", 0);
        const iprpBox = metaBox && findBox(input, "iprp", metaBox.offset + 12);
        const ipcoBox = iprpBox && findBox(input, "ipco", iprpBox.offset + 8);
        if (!ipcoBox) {
          throw new TypeError("Invalid HEIF, no ipco box found");
        }
        const type = toUTF8String(input, 8, 12);
        const images = [];
        let currentOffset = ipcoBox.offset + 8;
        while (currentOffset < ipcoBox.offset + ipcoBox.size) {
          const ispeBox = findBox(input, "ispe", currentOffset);
          if (!ispeBox)
            break;
          if (ispeBox.size < 20) {
            throw new TypeError("Invalid HEIF");
          }
          const rawWidth = readUInt32BE(input, ispeBox.offset + 12);
          const rawHeight = readUInt32BE(input, ispeBox.offset + 16);
          const clapBox = findBox(input, "clap", currentOffset);
          let width = rawWidth;
          const height = rawHeight;
          if (clapBox && clapBox.size >= 16 && clapBox.offset < ipcoBox.offset + ipcoBox.size) {
            const cropRight = readUInt32BE(input, clapBox.offset + 12);
            width = rawWidth - cropRight;
          }
          images.push({ height, width });
          const nextOffset = ispeBox.offset + ispeBox.size;
          if (nextOffset <= currentOffset) {
            throw new TypeError("Invalid HEIF");
          }
          currentOffset = nextOffset;
        }
        if (images.length === 0) {
          throw new TypeError("Invalid HEIF, no sizes found");
        }
        return {
          width: images[0].width,
          height: images[0].height,
          type,
          ...images.length > 1 ? { images } : {}
        };
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/icns.js
function readImageHeader(input, imageOffset) {
  const imageLengthOffset = imageOffset + ENTRY_LENGTH_OFFSET;
  if (imageLengthOffset + 4 > input.length) {
    throw new TypeError("Invalid ICNS");
  }
  return [
    toUTF8String(input, imageOffset, imageLengthOffset),
    readUInt32BE(input, imageLengthOffset)
  ];
}
function getImageSize2(type) {
  const size = ICON_TYPE_SIZE[type];
  return { width: size, height: size, type };
}
var SIZE_HEADER2, FILE_LENGTH_OFFSET, ENTRY_LENGTH_OFFSET, ICON_TYPE_SIZE, ICNS;
var init_icns = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/icns.js"() {
    init_utils();
    SIZE_HEADER2 = 4 + 4;
    FILE_LENGTH_OFFSET = 4;
    ENTRY_LENGTH_OFFSET = 4;
    ICON_TYPE_SIZE = {
      ICON: 32,
      "ICN#": 32,
      "icm#": 16,
      icm4: 16,
      icm8: 16,
      "ics#": 16,
      ics4: 16,
      ics8: 16,
      is32: 16,
      s8mk: 16,
      icp4: 16,
      icl4: 32,
      icl8: 32,
      il32: 32,
      l8mk: 32,
      icp5: 32,
      ic11: 32,
      ich4: 48,
      ich8: 48,
      ih32: 48,
      h8mk: 48,
      icp6: 64,
      ic12: 32,
      it32: 128,
      t8mk: 128,
      ic07: 128,
      ic08: 256,
      ic13: 256,
      ic09: 512,
      ic14: 512,
      ic10: 1024
    };
    ICNS = {
      validate: (input) => toUTF8String(input, 0, 4) === "icns",
      calculate(input) {
        const inputLength = input.length;
        const fileLength = readUInt32BE(input, FILE_LENGTH_OFFSET);
        let imageOffset = SIZE_HEADER2;
        const images = [];
        while (imageOffset < fileLength && imageOffset < inputLength) {
          const imageHeader = readImageHeader(input, imageOffset);
          const entryLength = imageHeader[1];
          if (entryLength < 8) {
            throw new TypeError("Invalid ICNS");
          }
          const imageSize2 = getImageSize2(imageHeader[0]);
          images.push(imageSize2);
          imageOffset += entryLength;
        }
        if (images.length === 0) {
          throw new TypeError("Invalid ICNS, no sizes found");
        }
        return {
          width: images[0].width,
          height: images[0].height,
          ...images.length > 1 ? { images } : {}
        };
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/j2c.js
var J2C;
var init_j2c = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/j2c.js"() {
    init_utils();
    J2C = {
      validate: (input) => readUInt32BE(input, 0) === 4283432785,
      calculate: (input) => ({
        height: readUInt32BE(input, 12),
        width: readUInt32BE(input, 8)
      })
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/jp2.js
var JP2;
var init_jp2 = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/jp2.js"() {
    init_utils();
    JP2 = {
      validate(input) {
        const boxType = toUTF8String(input, 4, 8);
        if (boxType !== "jP  ")
          return false;
        const ftypBox = findBox(input, "ftyp", 0);
        if (!ftypBox)
          return false;
        const brand = toUTF8String(input, ftypBox.offset + 8, ftypBox.offset + 12);
        return brand === "jp2 ";
      },
      calculate(input) {
        const jp2hBox = findBox(input, "jp2h", 0);
        const ihdrBox = jp2hBox && findBox(input, "ihdr", jp2hBox.offset + 8);
        if (ihdrBox) {
          return {
            height: readUInt32BE(input, ihdrBox.offset + 8),
            width: readUInt32BE(input, ihdrBox.offset + 12)
          };
        }
        throw new TypeError("Unsupported JPEG 2000 format");
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/jpg.js
function isEXIF(input) {
  return toHexString(input, 2, 6) === EXIF_MARKER;
}
function extractSize(input, index) {
  return {
    height: readUInt16BE(input, index),
    width: readUInt16BE(input, index + 2)
  };
}
function extractOrientation(exifBlock, isBigEndian) {
  const idfOffset = 8;
  const offset = EXIF_HEADER_BYTES + idfOffset;
  const idfDirectoryEntries = readUInt(exifBlock, 16, offset, isBigEndian);
  for (let directoryEntryNumber = 0; directoryEntryNumber < idfDirectoryEntries; directoryEntryNumber++) {
    const start2 = offset + NUM_DIRECTORY_ENTRIES_BYTES + directoryEntryNumber * IDF_ENTRY_BYTES;
    const end = start2 + IDF_ENTRY_BYTES;
    if (start2 > exifBlock.length) {
      return;
    }
    const block = exifBlock.slice(start2, end);
    const tagNumber = readUInt(block, 16, 0, isBigEndian);
    if (tagNumber === 274) {
      const dataFormat = readUInt(block, 16, 2, isBigEndian);
      if (dataFormat !== 3) {
        return;
      }
      const numberOfComponents = readUInt(block, 32, 4, isBigEndian);
      if (numberOfComponents !== 1) {
        return;
      }
      return readUInt(block, 16, 8, isBigEndian);
    }
  }
}
function validateExifBlock(input, index) {
  const exifBlock = input.slice(APP1_DATA_SIZE_BYTES, index);
  const byteAlign = toHexString(exifBlock, EXIF_HEADER_BYTES, EXIF_HEADER_BYTES + TIFF_BYTE_ALIGN_BYTES);
  const isBigEndian = byteAlign === BIG_ENDIAN_BYTE_ALIGN;
  const isLittleEndian = byteAlign === LITTLE_ENDIAN_BYTE_ALIGN;
  if (isBigEndian || isLittleEndian) {
    return extractOrientation(exifBlock, isBigEndian);
  }
}
function validateInput(input, index) {
  if (index > input.length) {
    throw new TypeError("Corrupt JPG, exceeded buffer limits");
  }
}
var EXIF_MARKER, APP1_DATA_SIZE_BYTES, EXIF_HEADER_BYTES, TIFF_BYTE_ALIGN_BYTES, BIG_ENDIAN_BYTE_ALIGN, LITTLE_ENDIAN_BYTE_ALIGN, IDF_ENTRY_BYTES, NUM_DIRECTORY_ENTRIES_BYTES, JPG;
var init_jpg = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/jpg.js"() {
    init_utils();
    EXIF_MARKER = "45786966";
    APP1_DATA_SIZE_BYTES = 2;
    EXIF_HEADER_BYTES = 6;
    TIFF_BYTE_ALIGN_BYTES = 2;
    BIG_ENDIAN_BYTE_ALIGN = "4d4d";
    LITTLE_ENDIAN_BYTE_ALIGN = "4949";
    IDF_ENTRY_BYTES = 12;
    NUM_DIRECTORY_ENTRIES_BYTES = 2;
    JPG = {
      validate: (input) => toHexString(input, 0, 2) === "ffd8",
      calculate(_input) {
        let input = _input.slice(4);
        let orientation;
        let next;
        while (input.length) {
          const i = readUInt16BE(input, 0);
          validateInput(input, i);
          if (input[i] !== 255) {
            input = input.slice(1);
            continue;
          }
          if (isEXIF(input)) {
            orientation = validateExifBlock(input, i);
          }
          next = input[i + 1];
          if (next === 192 || next === 193 || next === 194) {
            const size = extractSize(input, i + 5);
            if (!orientation) {
              return size;
            }
            return {
              height: size.height,
              orientation,
              width: size.width
            };
          }
          input = input.slice(i + 2);
        }
        throw new TypeError("Invalid JPG, no size found");
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/utils/bit-reader.js
var BitReader;
var init_bit_reader = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/utils/bit-reader.js"() {
    BitReader = class {
      input;
      endianness;
      byteOffset = 2;
      bitOffset = 0;
      constructor(input, endianness) {
        this.input = input;
        this.endianness = endianness;
      }
      getBits(length = 1) {
        let result = 0;
        let bitsRead = 0;
        while (bitsRead < length) {
          if (this.byteOffset >= this.input.length) {
            throw new Error("Reached end of input");
          }
          const currentByte = this.input[this.byteOffset];
          const bitsLeft = 8 - this.bitOffset;
          const bitsToRead = Math.min(length - bitsRead, bitsLeft);
          if (this.endianness === "little-endian") {
            const mask = (1 << bitsToRead) - 1;
            const bits = currentByte >> this.bitOffset & mask;
            result |= bits << bitsRead;
          } else {
            const mask = (1 << bitsToRead) - 1 << 8 - this.bitOffset - bitsToRead;
            const bits = (currentByte & mask) >> 8 - this.bitOffset - bitsToRead;
            result = result << bitsToRead | bits;
          }
          bitsRead += bitsToRead;
          this.bitOffset += bitsToRead;
          if (this.bitOffset === 8) {
            this.byteOffset++;
            this.bitOffset = 0;
          }
        }
        return result;
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/jxl-stream.js
function calculateImageDimension(reader, isSmallImage) {
  if (isSmallImage) {
    return 8 * (1 + reader.getBits(5));
  }
  const sizeClass = reader.getBits(2);
  const extraBits = [9, 13, 18, 30][sizeClass];
  return 1 + reader.getBits(extraBits);
}
function calculateImageWidth(reader, isSmallImage, widthMode, height) {
  if (isSmallImage && widthMode === 0) {
    return 8 * (1 + reader.getBits(5));
  }
  if (widthMode === 0) {
    return calculateImageDimension(reader, false);
  }
  const aspectRatios = [1, 1.2, 4 / 3, 1.5, 16 / 9, 5 / 4, 2];
  return Math.floor(height * aspectRatios[widthMode - 1]);
}
var JXLStream;
var init_jxl_stream = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/jxl-stream.js"() {
    init_bit_reader();
    init_utils();
    JXLStream = {
      validate: (input) => {
        return toHexString(input, 0, 2) === "ff0a";
      },
      calculate(input) {
        const reader = new BitReader(input, "little-endian");
        const isSmallImage = reader.getBits(1) === 1;
        const height = calculateImageDimension(reader, isSmallImage);
        const widthMode = reader.getBits(3);
        const width = calculateImageWidth(reader, isSmallImage, widthMode, height);
        return { width, height };
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/jxl.js
function extractCodestream(input) {
  const jxlcBox = findBox(input, "jxlc", 0);
  if (jxlcBox) {
    return input.slice(jxlcBox.offset + 8, jxlcBox.offset + jxlcBox.size);
  }
  const partialStreams = extractPartialStreams(input);
  if (partialStreams.length > 0) {
    return concatenateCodestreams(partialStreams);
  }
  return void 0;
}
function extractPartialStreams(input) {
  const partialStreams = [];
  let offset = 0;
  while (offset < input.length) {
    const jxlpBox = findBox(input, "jxlp", offset);
    if (!jxlpBox)
      break;
    if (jxlpBox.size < 12) {
      throw new TypeError("Invalid JXL");
    }
    partialStreams.push(input.slice(jxlpBox.offset + 12, jxlpBox.offset + jxlpBox.size));
    offset = jxlpBox.offset + jxlpBox.size;
  }
  return partialStreams;
}
function concatenateCodestreams(partialCodestreams) {
  const totalLength = partialCodestreams.reduce((acc, curr) => acc + curr.length, 0);
  const codestream = new Uint8Array(totalLength);
  let position = 0;
  for (const partial of partialCodestreams) {
    codestream.set(partial, position);
    position += partial.length;
  }
  return codestream;
}
var JXL;
var init_jxl = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/jxl.js"() {
    init_jxl_stream();
    init_utils();
    JXL = {
      validate: (input) => {
        const boxType = toUTF8String(input, 4, 8);
        if (boxType !== "JXL ")
          return false;
        const ftypBox = findBox(input, "ftyp", 0);
        if (!ftypBox)
          return false;
        const brand = toUTF8String(input, ftypBox.offset + 8, ftypBox.offset + 12);
        return brand === "jxl ";
      },
      calculate(input) {
        const codestream = extractCodestream(input);
        if (codestream)
          return JXLStream.calculate(codestream);
        throw new TypeError("Invalid JXL");
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/ktx.js
var KTX;
var init_ktx = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/ktx.js"() {
    init_utils();
    KTX = {
      validate: (input) => {
        const signature = toUTF8String(input, 1, 7);
        return ["KTX 11", "KTX 20"].includes(signature);
      },
      calculate: (input) => {
        const type = input[5] === 49 ? "ktx" : "ktx2";
        const offset = type === "ktx" ? 36 : 20;
        return {
          height: readUInt32LE(input, offset + 4),
          width: readUInt32LE(input, offset),
          type
        };
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/png.js
var pngSignature, pngImageHeaderChunkName, pngFriedChunkName, PNG;
var init_png = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/png.js"() {
    init_utils();
    pngSignature = "PNG\r\n\n";
    pngImageHeaderChunkName = "IHDR";
    pngFriedChunkName = "CgBI";
    PNG = {
      validate(input) {
        if (pngSignature === toUTF8String(input, 1, 8)) {
          let chunkName = toUTF8String(input, 12, 16);
          if (chunkName === pngFriedChunkName) {
            chunkName = toUTF8String(input, 28, 32);
          }
          if (chunkName !== pngImageHeaderChunkName) {
            throw new TypeError("Invalid PNG");
          }
          return true;
        }
        return false;
      },
      calculate(input) {
        if (toUTF8String(input, 12, 16) === pngFriedChunkName) {
          return {
            height: readUInt32BE(input, 36),
            width: readUInt32BE(input, 32)
          };
        }
        return {
          height: readUInt32BE(input, 20),
          width: readUInt32BE(input, 16)
        };
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/pnm.js
var PNMTypes, handlers, PNM;
var init_pnm = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/pnm.js"() {
    init_utils();
    PNMTypes = {
      P1: "pbm/ascii",
      P2: "pgm/ascii",
      P3: "ppm/ascii",
      P4: "pbm",
      P5: "pgm",
      P6: "ppm",
      P7: "pam",
      PF: "pfm"
    };
    handlers = {
      default: (lines) => {
        let dimensions = [];
        while (lines.length > 0) {
          const line = lines.shift();
          if (line[0] === "#") {
            continue;
          }
          dimensions = line.split(" ");
          break;
        }
        if (dimensions.length === 2) {
          return {
            height: Number.parseInt(dimensions[1], 10),
            width: Number.parseInt(dimensions[0], 10)
          };
        }
        throw new TypeError("Invalid PNM");
      },
      pam: (lines) => {
        const size = {};
        while (lines.length > 0) {
          const line = lines.shift();
          if (line.length > 16 || line.charCodeAt(0) > 128) {
            continue;
          }
          const [key, value] = line.split(" ");
          if (key && value) {
            size[key.toLowerCase()] = Number.parseInt(value, 10);
          }
          if (size.height && size.width) {
            break;
          }
        }
        if (size.height && size.width) {
          return {
            height: size.height,
            width: size.width
          };
        }
        throw new TypeError("Invalid PAM");
      }
    };
    PNM = {
      validate: (input) => toUTF8String(input, 0, 2) in PNMTypes,
      calculate(input) {
        const signature = toUTF8String(input, 0, 2);
        const type = PNMTypes[signature];
        const lines = toUTF8String(input, 3).split(/[\r\n]+/);
        const handler = handlers[type] || handlers.default;
        return handler(lines);
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/psd.js
var PSD;
var init_psd = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/psd.js"() {
    init_utils();
    PSD = {
      validate: (input) => toUTF8String(input, 0, 4) === "8BPS",
      calculate: (input) => ({
        height: readUInt32BE(input, 14),
        width: readUInt32BE(input, 18)
      })
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/svg.js
function parseLength(len) {
  const m = unitsReg.exec(len);
  if (!m) {
    return void 0;
  }
  return Math.round(Number(m[1]) * (units[m[2]] || 1));
}
function parseViewbox(viewbox) {
  const bounds = viewbox.split(" ");
  return {
    height: parseLength(bounds[3]),
    width: parseLength(bounds[2])
  };
}
function parseAttributes(root2) {
  const width = root2.match(extractorRegExps.width);
  const height = root2.match(extractorRegExps.height);
  const viewbox = root2.match(extractorRegExps.viewbox);
  return {
    height: height && parseLength(height[2]),
    viewbox: viewbox && parseViewbox(viewbox[2]),
    width: width && parseLength(width[2])
  };
}
function calculateByDimensions(attrs) {
  return {
    height: attrs.height,
    width: attrs.width
  };
}
function calculateByViewbox(attrs, viewbox) {
  const ratio = viewbox.width / viewbox.height;
  if (attrs.width) {
    return {
      height: Math.floor(attrs.width / ratio),
      width: attrs.width
    };
  }
  if (attrs.height) {
    return {
      height: attrs.height,
      width: Math.floor(attrs.height * ratio)
    };
  }
  return {
    height: viewbox.height,
    width: viewbox.width
  };
}
var svgReg, extractorRegExps, INCH_CM, units, unitsReg, SVG;
var init_svg = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/svg.js"() {
    init_utils();
    svgReg = /<svg\s([^>"']|"[^"]*"|'[^']*')*>/;
    extractorRegExps = {
      height: /\sheight=(['"])([^%]+?)\1/,
      root: svgReg,
      viewbox: /\sviewBox=(['"])(.+?)\1/i,
      width: /\swidth=(['"])([^%]+?)\1/
    };
    INCH_CM = 2.54;
    units = {
      in: 96,
      cm: 96 / INCH_CM,
      em: 16,
      ex: 8,
      m: 96 / INCH_CM * 100,
      mm: 96 / INCH_CM / 10,
      pc: 96 / 72 / 12,
      pt: 96 / 72,
      px: 1
    };
    unitsReg = new RegExp(`^([0-9.]+(?:e\\d+)?)(${Object.keys(units).join("|")})?$`);
    SVG = {
      validate: (input) => svgReg.test(toUTF8String(input, 0, 1e3)),
      calculate(input) {
        const root2 = toUTF8String(input).match(extractorRegExps.root);
        if (root2) {
          const attrs = parseAttributes(root2[0]);
          if (attrs.width && attrs.height) {
            return calculateByDimensions(attrs);
          }
          if (attrs.viewbox) {
            return calculateByViewbox(attrs, attrs.viewbox);
          }
        }
        throw new TypeError("Invalid SVG");
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/tga.js
var TGA;
var init_tga = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/tga.js"() {
    init_utils();
    TGA = {
      validate(input) {
        return readUInt16LE(input, 0) === 0 && readUInt16LE(input, 4) === 0;
      },
      calculate(input) {
        return {
          height: readUInt16LE(input, 14),
          width: readUInt16LE(input, 12)
        };
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/tiff.js
function readIFD(input, { isBigEndian, isBigTiff }) {
  const ifdOffset = isBigTiff ? Number(readUInt64(input, 8, isBigEndian)) : readUInt(input, 32, 4, isBigEndian);
  const entryCountSize = isBigTiff ? CONSTANTS.COUNT_SIZE.BIG : CONSTANTS.COUNT_SIZE.STANDARD;
  return input.slice(ifdOffset + entryCountSize);
}
function readTagValue(input, type, offset, isBigEndian) {
  switch (type) {
    case CONSTANTS.TYPE.SHORT:
      return readUInt(input, 16, offset, isBigEndian);
    case CONSTANTS.TYPE.LONG:
      return readUInt(input, 32, offset, isBigEndian);
    case CONSTANTS.TYPE.LONG8: {
      const value = Number(readUInt64(input, offset, isBigEndian));
      if (value > Number.MAX_SAFE_INTEGER) {
        throw new TypeError("Value too large");
      }
      return value;
    }
    default:
      return 0;
  }
}
function nextTag(input, isBigTiff) {
  const entrySize = isBigTiff ? CONSTANTS.ENTRY_SIZE.BIG : CONSTANTS.ENTRY_SIZE.STANDARD;
  if (input.length > entrySize) {
    return input.slice(entrySize);
  }
}
function extractTags(input, { isBigEndian, isBigTiff }) {
  const tags = {};
  let temp = input;
  while (temp?.length) {
    const code = readUInt(temp, 16, 0, isBigEndian);
    const type = readUInt(temp, 16, 2, isBigEndian);
    const length = isBigTiff ? Number(readUInt64(temp, 4, isBigEndian)) : readUInt(temp, 32, 4, isBigEndian);
    if (code === 0)
      break;
    if (length === 1 && (type === CONSTANTS.TYPE.SHORT || type === CONSTANTS.TYPE.LONG || isBigTiff && type === CONSTANTS.TYPE.LONG8)) {
      const valueOffset = isBigTiff ? 12 : 8;
      tags[code] = readTagValue(temp, type, valueOffset, isBigEndian);
    }
    temp = nextTag(temp, isBigTiff);
  }
  return tags;
}
function determineFormat(input) {
  const signature = toUTF8String(input, 0, 2);
  const version = readUInt(input, 16, 2, signature === "MM");
  return {
    isBigEndian: signature === "MM",
    isBigTiff: version === 43
  };
}
function validateBigTIFFHeader(input, isBigEndian) {
  const byteSize = readUInt(input, 16, 4, isBigEndian);
  const reserved = readUInt(input, 16, 6, isBigEndian);
  if (byteSize !== 8 || reserved !== 0) {
    throw new TypeError("Invalid BigTIFF header");
  }
}
var CONSTANTS, signatures, TIFF;
var init_tiff = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/tiff.js"() {
    init_utils();
    CONSTANTS = {
      TAG: {
        WIDTH: 256,
        HEIGHT: 257,
        COMPRESSION: 259
      },
      TYPE: {
        SHORT: 3,
        LONG: 4,
        LONG8: 16
      },
      ENTRY_SIZE: {
        STANDARD: 12,
        BIG: 20
      },
      COUNT_SIZE: {
        STANDARD: 2,
        BIG: 8
      }
    };
    signatures = /* @__PURE__ */ new Set([
      "49492a00",
      "4d4d002a",
      "49492b00",
      "4d4d002b"
    ]);
    TIFF = {
      validate: (input) => {
        const signature = toHexString(input, 0, 4);
        return signatures.has(signature);
      },
      calculate(input) {
        const format = determineFormat(input);
        if (format.isBigTiff) {
          validateBigTIFFHeader(input, format.isBigEndian);
        }
        const ifdBuffer = readIFD(input, format);
        const tags = extractTags(ifdBuffer, format);
        const info = {
          height: tags[CONSTANTS.TAG.HEIGHT],
          width: tags[CONSTANTS.TAG.WIDTH],
          type: format.isBigTiff ? "bigtiff" : "tiff"
        };
        if (tags[CONSTANTS.TAG.COMPRESSION]) {
          info.compression = tags[CONSTANTS.TAG.COMPRESSION];
        }
        if (!info.width || !info.height) {
          throw new TypeError("Invalid Tiff. Missing tags");
        }
        return info;
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/webp.js
function calculateExtended(input) {
  return {
    height: 1 + readUInt24LE(input, 7),
    width: 1 + readUInt24LE(input, 4)
  };
}
function calculateLossless(input) {
  return {
    height: 1 + ((input[4] & 15) << 10 | input[3] << 2 | (input[2] & 192) >> 6),
    width: 1 + ((input[2] & 63) << 8 | input[1])
  };
}
function calculateLossy(input) {
  return {
    height: readInt16LE(input, 8) & 16383,
    width: readInt16LE(input, 6) & 16383
  };
}
var WEBP;
var init_webp = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/webp.js"() {
    init_utils();
    WEBP = {
      validate(input) {
        const riffHeader = "RIFF" === toUTF8String(input, 0, 4);
        const webpHeader = "WEBP" === toUTF8String(input, 8, 12);
        const vp8Header = "VP8" === toUTF8String(input, 12, 15);
        return riffHeader && webpHeader && vp8Header;
      },
      calculate(_input) {
        const chunkHeader = toUTF8String(_input, 12, 16);
        const input = _input.slice(20, 30);
        if (chunkHeader === "VP8X") {
          const extendedHeader = input[0];
          const validStart = (extendedHeader & 192) === 0;
          const validEnd = (extendedHeader & 1) === 0;
          if (validStart && validEnd) {
            return calculateExtended(input);
          }
          throw new TypeError("Invalid WebP");
        }
        if (chunkHeader === "VP8 " && input[0] !== 47) {
          return calculateLossy(input);
        }
        const signature = toHexString(input, 3, 6);
        if (chunkHeader === "VP8L" && signature !== "9d012a") {
          return calculateLossless(input);
        }
        throw new TypeError("Invalid WebP");
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/index.js
var typeHandlers, types;
var init_types = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/types/index.js"() {
    init_bmp();
    init_cur();
    init_dds();
    init_gif();
    init_heif();
    init_icns();
    init_ico();
    init_j2c();
    init_jp2();
    init_jpg();
    init_jxl();
    init_jxl_stream();
    init_ktx();
    init_png();
    init_pnm();
    init_psd();
    init_svg();
    init_tga();
    init_tiff();
    init_webp();
    typeHandlers = /* @__PURE__ */ new Map([
      ["bmp", BMP],
      ["cur", CUR],
      ["dds", DDS],
      ["gif", GIF],
      ["heif", HEIF],
      ["icns", ICNS],
      ["ico", ICO],
      ["j2c", J2C],
      ["jp2", JP2],
      ["jpg", JPG],
      ["jxl", JXL],
      ["jxl-stream", JXLStream],
      ["ktx", KTX],
      ["png", PNG],
      ["pnm", PNM],
      ["psd", PSD],
      ["svg", SVG],
      ["tga", TGA],
      ["tiff", TIFF],
      ["webp", WEBP]
    ]);
    types = Array.from(typeHandlers.keys());
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/detector.js
function detector(input) {
  const byte = input[0];
  const type = firstBytes.get(byte);
  if (type && typeHandlers.get(type)?.validate(input)) {
    return type;
  }
  return types.find((type2) => typeHandlers.get(type2)?.validate(input));
}
var firstBytes;
var init_detector = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/detector.js"() {
    init_types();
    firstBytes = /* @__PURE__ */ new Map([
      [0, "heif"],
      [56, "psd"],
      [66, "bmp"],
      [68, "dds"],
      [71, "gif"],
      [73, "tiff"],
      [77, "tiff"],
      [82, "webp"],
      [105, "icns"],
      [137, "png"],
      [255, "jpg"]
    ]);
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/lookup.js
function imageSize(input) {
  const type = detector(input);
  if (typeof type !== "undefined") {
    if (globalOptions.disabledTypes.indexOf(type) > -1) {
      throw new TypeError(`disabled file type: ${type}`);
    }
    const size = typeHandlers.get(type)?.calculate(input);
    if (size !== void 0) {
      size.type = size.type ?? type;
      if (size.images && size.images.length > 1) {
        const largestImage = size.images.reduce((largest, current) => {
          return current.width * current.height > largest.width * largest.height ? current : largest;
        }, size.images[0]);
        size.width = largestImage.width;
        size.height = largestImage.height;
      }
      return size;
    }
  }
  throw new TypeError(`unsupported file type: ${type}`);
}
var globalOptions;
var init_lookup = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/lookup.js"() {
    init_detector();
    init_types();
    globalOptions = {
      disabledTypes: []
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/index.js
var init_esm = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/image-size/dist/esm/index.js"() {
    init_lookup();
    init_types();
  }
});

// lib/vendor/storage.cjs
var require_storage = __commonJS({
  "lib/vendor/storage.cjs"(exports2, module2) {
    "use strict";
    var fs5 = require("node:fs");
    var path5 = require("node:path");
    var { randomUUID: randomUUID2 } = require("node:crypto");
    var MAX_EVENTS = 2e3;
    var OWN_EVENT = /^\d{20}-[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.tiktok-bridge\.json$/;
    var OWN_AVATAR = /^tiktok-bridge-avatar-[a-f0-9]{64}\.(png|jpg|webp|gif)$/;
    function regularFile(file) {
      const stat = fs5.lstatSync(file);
      if (!stat.isFile() || stat.isSymbolicLink()) throw new Error("unsafe-file");
      return stat;
    }
    function readJson(file, limit2 = 1024 * 1024) {
      if (regularFile(file).size > limit2) throw new Error("file-too-large");
      return JSON.parse(fs5.readFileSync(file, "utf8").replace(/^\uFEFF/, ""));
    }
    function optionalJson(file, limit2) {
      try {
        return readJson(file, limit2);
      } catch (error) {
        if (error.code === "ENOENT") return null;
        throw error;
      }
    }
    function atomicWrite(file, value) {
      const temp = path5.join(path5.dirname(file), `.${path5.basename(file)}.bridge-${randomUUID2()}.tmp`);
      let fd;
      try {
        try {
          regularFile(file);
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
        }
        fd = fs5.openSync(temp, "wx", 384);
        fs5.writeFileSync(fd, Buffer.isBuffer(value) ? value : JSON.stringify(value));
        fs5.fsyncSync(fd);
        fs5.closeSync(fd);
        fd = void 0;
        fs5.renameSync(temp, file);
      } finally {
        if (fd !== void 0) fs5.closeSync(fd);
        try {
          fs5.unlinkSync(temp);
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
        }
      }
    }
    function safeDirectory(parent, name) {
      const target = path5.join(parent, name);
      fs5.mkdirSync(target, { recursive: true });
      const stat = fs5.lstatSync(target);
      if (!stat.isDirectory() || stat.isSymbolicLink() || fs5.realpathSync(target) !== target) throw new Error("unsafe-directory");
      return target;
    }
    function layout(root2) {
      const resolvedRoot = fs5.realpathSync(path5.resolve(root2));
      const data = safeDirectory(resolvedRoot, "userdata");
      return {
        root: resolvedRoot,
        data,
        events: safeDirectory(data, "live-events"),
        avatars: safeDirectory(data, "avatars"),
        command: path5.join(data, "live-command.json"),
        status: path5.join(data, "live-status.json"),
        journal: path5.join(data, "live-bridge-journal.json"),
        lock: path5.join(data, "live-bridge-lock.json")
      };
    }
    function processAlive(pid) {
      try {
        process.kill(pid, 0);
        return true;
      } catch (error) {
        return error.code === "EPERM";
      }
    }
    function acquireLock(file) {
      const token = randomUUID2();
      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          fs5.writeFileSync(file, JSON.stringify({ owner: "tiktok-bridge", pid: process.pid, token }), { flag: "wx", mode: 384 });
          return () => {
            const current = optionalJson(file, 2048);
            if (current?.token === token && current?.owner === "tiktok-bridge") fs5.unlinkSync(file);
          };
        } catch (error) {
          if (error.code !== "EEXIST") throw error;
          const old = readJson(file, 2048);
          if (old.owner !== "tiktok-bridge" || !Number.isSafeInteger(old.pid) || old.pid < 1 || processAlive(old.pid)) {
            throw new Error("bridge-already-running-or-unowned-lock");
          }
          fs5.unlinkSync(file);
        }
      }
      throw new Error("bridge-lock-failed");
    }
    var DedupeJournal = class {
      constructor(file, limit2 = MAX_EVENTS) {
        this.file = file;
        this.limit = Math.min(MAX_EVENTS, Math.max(1, limit2));
        const saved = optionalJson(file);
        if (saved && (saved.version !== 1 || !Array.isArray(saved.entries))) throw new Error("invalid-journal");
        this.entries = (saved?.entries || []).slice(-this.limit);
        this.keys = /* @__PURE__ */ new Set();
        for (const entry of this.entries) {
          if (!Array.isArray(entry) || entry.length < 1 || entry.length > 2 || entry.some((key) => typeof key !== "string" || !/^[a-f0-9]{64}$/.test(key))) throw new Error("invalid-journal");
          for (const key of entry) this.keys.add(key);
        }
      }
      has(keys) {
        return keys.some((key) => this.keys.has(key));
      }
      remember(keys) {
        if (this.has(keys)) return false;
        const next = [...this.entries, [...keys]].slice(-this.limit);
        atomicWrite(this.file, { version: 1, entries: next });
        this.entries = next;
        this.keys = new Set(next.flat());
        return true;
      }
    };
    var EventSpool = class {
      constructor(directory, limit2 = MAX_EVENTS, now = Date.now) {
        this.directory = directory;
        this.limit = Math.min(MAX_EVENTS, Math.max(1, limit2));
        this.now = now;
        this.sequence = 0n;
        for (const name of fs5.readdirSync(directory)) {
          if (OWN_EVENT.test(name)) this.sequence = this.sequence > BigInt(name.slice(0, 20)) ? this.sequence : BigInt(name.slice(0, 20));
        }
      }
      count() {
        return fs5.readdirSync(this.directory).filter((name) => name.endsWith(".json")).length;
      }
      prune(epoch) {
        for (const name of fs5.readdirSync(this.directory)) {
          if (!OWN_EVENT.test(name)) continue;
          const file = path5.join(this.directory, name);
          try {
            const event = readJson(file, 16384);
            if (["gift", "avatar"].includes(event.kind) && typeof event.epoch === "string" && event.epoch !== epoch) fs5.unlinkSync(file);
          } catch (error) {
            if (error.code !== "ENOENT") throw error;
          }
        }
      }
      enqueue(event) {
        if (this.count() >= this.limit) throw Object.assign(new Error(`Event spool capacity ${this.limit} reached`), { code: "EVENT_OVERFLOW" });
        const timestamp = BigInt(Math.max(0, Math.floor(this.now()))) * 1000n;
        this.sequence = timestamp > this.sequence ? timestamp : this.sequence + 1n;
        const name = `${String(this.sequence).padStart(20, "0")}-${randomUUID2()}.tiktok-bridge.json`;
        atomicWrite(path5.join(this.directory, name), event);
        return name;
      }
    };
    module2.exports = {
      MAX_EVENTS,
      OWN_EVENT,
      OWN_AVATAR,
      regularFile,
      readJson,
      optionalJson,
      atomicWrite,
      safeDirectory,
      layout,
      processAlive,
      acquireLock,
      DedupeJournal,
      EventSpool
    };
  }
});

// lib/vendor/avatars.cjs
var require_avatars = __commonJS({
  "lib/vendor/avatars.cjs"(exports2, module2) {
    "use strict";
    var fs5 = require("node:fs");
    var path5 = require("node:path");
    var https = require("node:https");
    var dns = require("node:dns");
    var { createHash: createHash2 } = require("node:crypto");
    var { OWN_AVATAR, regularFile, atomicWrite } = require_storage();
    var MAX_BYTES = 2 * 1024 * 1024;
    var CDN_HOSTS = Object.freeze([
      "tiktokcdn.com",
      "tiktokcdn-us.com",
      "tiktokcdn-eu.com",
      "tiktokcdn-in.com",
      "byteoversea.com",
      "ibytedtos.com",
      "ibyteimg.com",
      "muscdn.com",
      "pstatp.com",
      "douyinpic.com",
      "douyincdn.com"
    ]);
    function avatarUrl3(value) {
      try {
        if (typeof value !== "string" || value.length > 4096) return null;
        const url = new URL(value);
        if (url.protocol !== "https:" || url.username || url.password || url.port && url.port !== "443") return null;
        if (!CDN_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`))) return null;
        url.hash = "";
        return url;
      } catch {
        return null;
      }
    }
    function publicAddress(address) {
      if (address.includes(":")) return /^[23][0-9a-f]{3}:/i.test(address) && !/^2001:db8:/i.test(address);
      const parts = address.split(".").map(Number);
      if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
      const [a, b] = parts;
      return a !== 0 && a !== 10 && a !== 127 && a < 224 && !(a === 169 && b === 254) && !(a === 172 && b >= 16 && b <= 31) && !(a === 192 && [0, 168].includes(b)) && !(a === 100 && b >= 64 && b <= 127) && !(a === 198 && [18, 19, 51].includes(b)) && !(a === 203 && b === 0);
    }
    function safeLookup(host, options, callback) {
      dns.lookup(host, { all: true, verbatim: true }, (error, addresses) => {
        if (error) return callback(error);
        if (!addresses.length || addresses.some((item) => !publicAddress(item.address))) return callback(new Error("non-public-cdn-address"));
        if (options.all) callback(null, addresses);
        else {
          const result = addresses.find((item) => !options.family || item.family === options.family);
          if (!result) callback(new Error("cdn-address-family"));
          else callback(null, result.address, result.family);
        }
      });
    }
    function imageExtension3(bytes) {
      if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "png";
      if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "jpg";
      if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "webp";
      if (bytes.length >= 6 && ["GIF87a", "GIF89a"].includes(bytes.toString("ascii", 0, 6))) return "gif";
      return "";
    }
    function readHttps(url, signal, request = https.get) {
      return new Promise((resolve, reject) => {
        const req = request(url, {
          signal,
          lookup: safeLookup,
          timeout: 8e3,
          headers: { Accept: "image/png,image/jpeg,image/webp,image/gif", "User-Agent": "TikMnG-Prototype-Avatar/1.0" }
        }, (response) => {
          const status = response.statusCode;
          if ([301, 302, 303, 307, 308].includes(status)) {
            const location2 = response.headers.location;
            response.destroy();
            resolve({ status, location: location2 });
            return;
          }
          if (status !== 200 || Number(response.headers["content-length"]) > MAX_BYTES || !/^image\/(png|jpe?g|webp|gif)(?:;|$)/i.test(response.headers["content-type"] || "")) {
            response.destroy();
            reject(new Error("avatar-response-rejected"));
            return;
          }
          let size = 0;
          const chunks = [];
          response.on("data", (chunk) => {
            size += chunk.length;
            if (size > MAX_BYTES) {
              response.destroy();
              reject(new Error("avatar-too-large"));
            } else chunks.push(chunk);
          });
          response.on("error", reject);
          response.on("aborted", () => reject(new Error("avatar-response-aborted")));
          response.on("end", () => resolve({ status, bytes: Buffer.concat(chunks) }));
        });
        req.on("error", reject);
        req.on("timeout", () => req.destroy(new Error("avatar-timeout")));
      });
    }
    async function downloadAvatar2(value, { signal, request } = {}) {
      const deadline = AbortSignal.timeout(12e3);
      const combined = signal ? AbortSignal.any([signal, deadline]) : deadline;
      let current = avatarUrl3(value);
      for (let redirects = 0; redirects <= 3; redirects++) {
        if (!current) throw new Error("avatar-url-rejected");
        const response = await readHttps(current, combined, request);
        if (response.status === 200) {
          const extension = imageExtension3(response.bytes);
          if (!extension || !response.bytes.length || response.bytes.length > MAX_BYTES) throw new Error("avatar-format-rejected");
          return { bytes: response.bytes, extension };
        }
        if (typeof response.location !== "string") throw new Error("avatar-redirect-rejected");
        current = avatarUrl3(new URL(response.location, current).href);
      }
      throw new Error("avatar-too-many-redirects");
    }
    async function convertAvatar(image, { signal } = {}) {
      if (signal?.aborted) throw new Error("avatar-cancelled");
      if (!Buffer.isBuffer(image.bytes) || image.bytes.length > MAX_BYTES || !imageExtension3(image.bytes)) throw new Error("avatar-input-rejected");
      const sharp = require("sharp");
      const bytes = await sharp(image.bytes, {
        limitInputPixels: 16 * 1024 * 1024,
        sequentialRead: true,
        animated: false,
        pages: 1,
        failOn: "warning"
      }).rotate().resize(256, 256, { fit: "cover", withoutEnlargement: true }).png({ compressionLevel: 8 }).timeout({ seconds: 5 }).toBuffer();
      if (signal?.aborted) throw new Error("avatar-cancelled");
      if (bytes.length > MAX_BYTES || imageExtension3(bytes) !== "png") throw new Error("avatar-output-rejected");
      return { bytes, extension: "png" };
    }
    var AvatarCache = class {
      constructor(directory, {
        onReady = () => {
        },
        onIssue = () => {
        },
        download = downloadAvatar2,
        convert = convertAvatar,
        maxFiles = 512,
        maxTotalBytes = 64 * 1024 * 1024,
        maxQueue = 128,
        concurrency = 2
      } = {}) {
        Object.assign(this, { directory, onReady, onIssue, download, convert });
        this.maxFiles = Math.min(2e3, Math.max(1, maxFiles));
        this.maxTotalBytes = maxTotalBytes;
        this.maxQueue = Math.min(2e3, Math.max(1, maxQueue));
        this.concurrency = Math.min(this.maxQueue, Math.max(1, concurrency));
        this.queue = [];
        this.pending = /* @__PURE__ */ new Map();
        this.announced = /* @__PURE__ */ new Set();
        this.active = 0;
        this.closed = false;
        this.trim();
      }
      files() {
        return fs5.readdirSync(this.directory).filter((name) => OWN_AVATAR.test(name)).map((name) => {
          const file = path5.join(this.directory, name);
          return { file, stat: regularFile(file) };
        });
      }
      trim(reserveBytes = 0, reserveFiles = 0) {
        const files = this.files().sort((a, b) => a.stat.mtimeMs - b.stat.mtimeMs);
        let total = files.reduce((sum, item) => sum + item.stat.size, 0);
        let count2 = files.length;
        for (const item of files) {
          if (count2 + reserveFiles <= this.maxFiles && total + reserveBytes <= this.maxTotalBytes) break;
          fs5.unlinkSync(item.file);
          total -= item.stat.size;
          count2--;
        }
        if (reserveBytes > this.maxTotalBytes) throw new Error("avatar-cache-capacity");
      }
      request(profile, epoch) {
        if (this.closed || !profile.username) return;
        const url = profile.avatarUrls.map(avatarUrl3).find(Boolean);
        if (!url) return;
        const key = JSON.stringify([epoch, profile.username, url.href]);
        if (this.pending.has(key) || this.announced.has(key)) return;
        if (this.pending.size >= this.maxQueue) {
          this.onIssue("avatar-overflow", `Avatar work capacity ${this.maxQueue} reached; portrait was not queued.`);
          return;
        }
        const task = { key, epoch, username: profile.username, url: url.href, controller: new AbortController() };
        this.pending.set(key, task);
        this.queue.push(task);
        this.pump();
      }
      pump() {
        while (!this.closed && this.active < this.concurrency && this.queue.length) {
          const task = this.queue.shift();
          this.active++;
          void this.run(task).catch(() => {
            if (!task.controller.signal.aborted) this.onIssue("avatar-download", "A real avatar could not be cached.");
          }).finally(() => {
            if (this.pending.get(task.key) === task) this.pending.delete(task.key);
            this.active--;
            this.pump();
          });
        }
      }
      async run(task) {
        const digest = createHash2("sha256").update(task.url).digest("hex");
        const existing = this.files().find((item) => path5.basename(item.file) === `tiktok-bridge-avatar-${digest}.png`);
        let file = existing?.file;
        if (existing && (existing.stat.size > MAX_BYTES || imageExtension3(fs5.readFileSync(file)) !== "png")) {
          fs5.unlinkSync(file);
          file = void 0;
        }
        if (!file) {
          const downloaded = await this.download(task.url, { signal: task.controller.signal });
          if (task.controller.signal.aborted || this.closed) return;
          const image = await this.convert(downloaded, { signal: task.controller.signal });
          if (task.controller.signal.aborted || this.closed) return;
          if (image.bytes.length > MAX_BYTES || image.bytes.length > this.maxTotalBytes || image.extension !== "png" || imageExtension3(image.bytes) !== "png") throw new Error("avatar-format-rejected");
          this.trim(image.bytes.length, 1);
          file = path5.join(this.directory, `tiktok-bridge-avatar-${digest}.${image.extension}`);
          atomicWrite(file, image.bytes);
        }
        if (task.controller.signal.aborted || this.closed) return;
        fs5.utimesSync(file, /* @__PURE__ */ new Date(), /* @__PURE__ */ new Date());
        this.onReady({ kind: "avatar", epoch: task.epoch, username: task.username, avatarFile: file });
        this.announced.add(task.key);
        if (this.announced.size > this.maxFiles) this.announced.delete(this.announced.values().next().value);
      }
      reset() {
        for (const task of this.pending.values()) task.controller.abort();
        this.pending.clear();
        this.queue.length = 0;
        this.announced.clear();
      }
      close() {
        this.closed = true;
        this.reset();
      }
    };
    module2.exports = { MAX_BYTES, CDN_HOSTS, avatarUrl: avatarUrl3, publicAddress, safeLookup, imageExtension: imageExtension3, downloadAvatar: downloadAvatar2, convertAvatar, AvatarCache };
  }
});

// lib/portrait-cache.mjs
var portrait_cache_exports = {};
__export(portrait_cache_exports, {
  PortraitCache: () => PortraitCache,
  portraitCandidates: () => portraitCandidates
});
function portraitCandidates(data) {
  const u = data.user || {}, seen = /* @__PURE__ */ new Set();
  return [
    [4, [u.avatarLarger, u.avatar_larger, data.avatarLarger, data.avatar_larger]],
    [3, [u.avatarLarge, u.avatar_large, data.avatarLarge, data.avatar_large]],
    [2, [u.avatarMedium, u.avatar_medium, u.avatarUrls, u.profilePicture, u.profilePictureUrl, u.profilePictureUrls, data.avatarUrls, data.profilePictureUrl, data.profilePictureUrls, data.profilePicture, data.avatar]],
    [1, [u.avatarThumb, u.avatar_thumb, data.avatarThumb, data.avatar_thumb]]
  ].map(([rank, values]) => ({ rank, urls: values.flatMap(imageUrls).filter((url) => {
    if (url.length > 4096 || seen.has(url)) return false;
    seen.add(url);
    return true;
  }).slice(0, 16) })).filter((candidate) => candidate.urls.length);
}
var import_node_fs, import_node_path, import_node_crypto, import_avatars, avatarUrl, downloadAvatar, imageExtension, imageUrls, PortraitCache;
var init_portrait_cache = __esm({
  "lib/portrait-cache.mjs"() {
    import_node_fs = __toESM(require("node:fs"), 1);
    import_node_path = __toESM(require("node:path"), 1);
    import_node_crypto = require("node:crypto");
    init_esm();
    import_avatars = __toESM(require_avatars(), 1);
    ({ avatarUrl, downloadAvatar, imageExtension } = import_avatars.default);
    imageUrls = (value) => typeof value === "string" ? [value] : Array.isArray(value) ? value.filter((url) => typeof url === "string") : value && typeof value === "object" ? imageUrls(value.urlList || value.url_list || value.urls || value.url) : [];
    PortraitCache = class {
      constructor(folder, { download = downloadAvatar, maxEntries = 1500, now = Date.now, maxAge = 6e5 } = {}) {
        this.now = now;
        this.maxAge = maxAge;
        this.checked = /* @__PURE__ */ new Map();
        this.forced = /* @__PURE__ */ new Map();
        this.folder = folder;
        this.download = download;
        this.maxEntries = Math.max(1, maxEntries);
        this.active = 0;
        this.activePriority = 0;
        this.activeNormal = 0;
        this.jobs = [];
        this.pending = /* @__PURE__ */ new Map();
        this.index = /* @__PURE__ */ new Map();
        this.content = /* @__PURE__ */ new Map();
        this.dimensions = /* @__PURE__ */ new Map();
        this.closed = false;
        this.failures = /* @__PURE__ */ new Map();
        import_node_fs.default.mkdirSync(folder, { recursive: true });
        try {
          const index = JSON.parse(import_node_fs.default.readFileSync(import_node_path.default.join(folder, "index.json"), "utf8"));
          for (const [key, file] of Object.entries(index)) if (/^[a-f0-9]{64}$/.test(key) && /^[a-f0-9-]{36}\.(png|jpg|webp|gif)$/.test(file) && import_node_fs.default.existsSync(import_node_path.default.join(folder, file))) this.index.set(key, file);
        } catch {
        }
        try {
          for (const [key, file] of Object.entries(JSON.parse(import_node_fs.default.readFileSync(import_node_path.default.join(folder, "content-index.json"), "utf8")))) if (/^[a-f0-9]{64}$/.test(key) && /^[a-f0-9-]{36}\.(png|jpg|webp|gif)$/.test(file) && import_node_fs.default.existsSync(import_node_path.default.join(folder, file))) this.content.set(key, file);
        } catch {
        }
      }
      async get(urls, { priority = false, forceRefresh = false } = {}) {
        for (const candidate of [...new Set(urls || [])].slice(0, 16)) {
          const url = avatarUrl(candidate);
          if (!url || this.closed) continue;
          const image = await this.getOne(url, priority, forceRefresh);
          if (image) return image;
        }
        return "";
      }
      getOne(url, priority = false, forceRefresh = false) {
        const key = (0, import_node_crypto.createHash)("sha256").update(url.href).digest("hex");
        let fallback = "";
        if (this.pending.has(key)) {
          if (priority) {
            const job = this.jobs.find((job2) => job2.key === key);
            if (job) {
              job.priority = true;
              this.pump();
            }
          }
          return this.pending.get(key);
        }
        if (this.index.has(key)) {
          const file = this.index.get(key);
          if (import_node_fs.default.existsSync(import_node_path.default.join(this.folder, file))) {
            fallback = "./tikmng/media/file/" + file.split(".")[0];
            if (!forceRefresh && (this.checked.get(key) || 0) > this.now() || (this.forced.get(key) || 0) > this.now()) return Promise.resolve(fallback);
          } else this.index.delete(key);
        }
        if ((this.failures.get(key) || 0) > this.now()) return Promise.resolve(fallback);
        if (this.pending.has(key)) {
          if (priority) {
            const job = this.jobs.find((job2) => job2.key === key);
            if (job) {
              job.priority = true;
              this.pump();
            }
          }
          return this.pending.get(key);
        }
        if (this.pending.size >= (priority ? 128 : 96)) return Promise.resolve(fallback);
        let done;
        const promise = new Promise((resolve) => done = resolve);
        this.pending.set(key, promise);
        if (forceRefresh) {
          this.forced.set(key, this.now() + 5e3);
          while (this.forced.size > this.maxEntries) this.forced.delete(this.forced.keys().next().value);
        }
        this.jobs.push({ key, url: url.href, done, priority, fallback });
        this.pump();
        return promise;
      }
      pump() {
        while (!this.closed && this.active < 3 && this.jobs.length) {
          const index = this.jobs.findIndex((job2) => job2.priority ? this.activePriority < 2 : this.activeNormal < 1);
          if (index < 0) return;
          const [job] = this.jobs.splice(index, 1);
          this.active++;
          if (job.priority) this.activePriority++;
          else this.activeNormal++;
          this.run(job).finally(() => {
            this.pending.delete(job.key);
            this.active--;
            if (job.priority) this.activePriority--;
            else this.activeNormal--;
            this.pump();
          });
        }
      }
      async run(job) {
        try {
          const image = await this.download(job.url, { signal: AbortSignal.timeout(job.priority ? 1e4 : 4e3) });
          if (this.closed) return job.done("");
          const size = imageSize(image.bytes);
          if (!size.width || !size.height || size.width > 8192 || size.height > 8192) throw new Error("Invalid portrait dimensions");
          this.checked.set(job.key, this.now() + this.maxAge);
          while (this.checked.size > this.maxEntries) this.checked.delete(this.checked.keys().next().value);
          job.done(this.store(image.bytes, image.extension, size, job.key));
          this.failures.delete(job.key);
        } catch {
          this.failures.set(job.key, this.now() + 2e4);
          while (this.failures.size > 256) this.failures.delete(this.failures.keys().next().value);
          job.done(job.fallback || "");
        }
      }
      store(bytes, extension, size, key) {
        const digest = (0, import_node_crypto.createHash)("sha256").update(bytes).digest("hex");
        let file = this.content.get(digest);
        if (!file || !import_node_fs.default.existsSync(import_node_path.default.join(this.folder, file))) {
          file = (0, import_node_crypto.randomUUID)() + "." + extension;
          import_node_fs.default.writeFileSync(import_node_path.default.join(this.folder, file), bytes, { flag: "wx", mode: 384 });
        }
        this.content.delete(digest);
        this.content.set(digest, file);
        this.index.delete(key);
        this.index.set(key, file);
        for (const map of [this.index, this.content]) while (map.size > this.maxEntries) map.delete(map.keys().next().value);
        this.dimensions.set(file.split(".")[0], { width: size.width, height: size.height });
        for (const [name, map] of [["index", this.index], ["content-index", this.content]]) {
          const temp = import_node_path.default.join(this.folder, name + ".tmp");
          import_node_fs.default.writeFileSync(temp, JSON.stringify(Object.fromEntries(map)));
          import_node_fs.default.renameSync(temp, import_node_path.default.join(this.folder, name + ".json"));
        }
        return "./tikmng/media/file/" + file.split(".")[0];
      }
      file(id) {
        if (!/^[a-f0-9-]{36}$/.test(id)) return "";
        for (const extension of ["png", "jpg", "webp", "gif"]) {
          const file = import_node_path.default.join(this.folder, id + "." + extension);
          if (import_node_fs.default.existsSync(file)) return file;
        }
        return "";
      }
      info(image) {
        const id = /^\.\/tikmng\/media\/file\/([a-f0-9-]{36})$/.exec(image || "")?.[1];
        if (!id) return { width: 0, height: 0 };
        if (this.dimensions.has(id)) return this.dimensions.get(id);
        try {
          const file = this.file(id);
          if (!file || import_node_fs.default.statSync(file).size > 5 * 1024 * 1024) return { width: 0, height: 0 };
          const size = imageSize(import_node_fs.default.readFileSync(file)), result = { width: size.width, height: size.height };
          this.dimensions.set(id, result);
          return result;
        } catch {
          return { width: 0, height: 0 };
        }
      }
      importCached(bytes) {
        return this.import(bytes, { minimum: 1 });
      }
      import(bytes, { minimum = 512 } = {}) {
        if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > 5 * 1024 * 1024) throw new Error("Foto\u011Fraf en fazla 5 MB olabilir.");
        const extension = imageExtension(bytes);
        if (!["png", "jpg", "webp"].includes(extension)) throw new Error("PNG, JPEG veya WebP foto\u011Fraf se\xE7.");
        let size;
        try {
          size = imageSize(bytes);
        } catch {
          throw new Error("Foto\u011Fraf dosyas\u0131 okunamad\u0131.");
        }
        if (Math.min(size.width || 0, size.height || 0) < minimum) throw new Error("Net g\xF6r\xFCnt\xFC i\xE7in en az 512 \xD7 512 piksel foto\u011Fraf se\xE7.");
        if (Math.max(size.width, size.height) > 4096) throw new Error("Foto\u011Fraf en fazla 4096 \xD7 4096 piksel olabilir.");
        const key = (0, import_node_crypto.createHash)("sha256").update("manual:").update(bytes).digest("hex");
        if (this.index.has(key)) return "./tikmng/media/file/" + this.index.get(key).split(".")[0];
        return this.store(bytes, extension, size, key);
      }
      close() {
        this.closed = true;
        for (const job of this.jobs) job.done("");
        this.jobs = [];
      }
    };
  }
});

// lib/portrait-identity.cjs
var require_portrait_identity = __commonJS({
  "lib/portrait-identity.cjs"(exports2, module2) {
    "use strict";
    function portraitIdentity3(value) {
      try {
        const url = new URL(value);
        if (!/^https?:$/.test(url.protocol)) return "";
        if (url.pathname === "/api/image" && url.searchParams.get("url")) return portraitIdentity3(url.searchParams.get("url"));
        if (/(?:^|\.)(?:tiktokcdn(?:-us|-eu)?\.com|ibytedtos\.com|byteoversea\.com)$/.test(url.hostname))
          return "cdn:" + url.pathname.split("~")[0].replace(/\.(?:jpe?g|png|webp)$/i, "");
        return url.origin + url.pathname + url.search;
      } catch {
        return "";
      }
    }
    function candidateIdentity2(groups) {
      for (const group of groups || []) for (const url of group.urls || []) {
        const identity = portraitIdentity3(url);
        if (identity) return identity;
      }
      return "";
    }
    function samePortrait2(groups, identity) {
      return (groups || []).map((group) => ({ ...group, urls: group.urls.filter((url) => portraitIdentity3(url) === identity) })).filter((group) => group.urls.length);
    }
    module2.exports = { portraitIdentity: portraitIdentity3, candidateIdentity: candidateIdentity2, samePortrait: samePortrait2 };
  }
});

// lib/vendor/live-session.cjs
var require_live_session = __commonJS({
  "lib/vendor/live-session.cjs"(exports2, module2) {
    "use strict";
    var CONNECT_TIMEOUT_MS = 25e3;
    var HEALTH_INTERVAL_MS = 1e4;
    var ignoreError = () => {
    };
    function failureReason(error) {
      const seen = /* @__PURE__ */ new Set();
      function describe(value) {
        if (!value || seen.has(value) || seen.size >= 8) return "";
        seen.add(value);
        if (typeof value === "string") return value;
        return [
          value.name,
          value.constructor?.name,
          value.code,
          value.message,
          value.statusCode,
          value.response?.statusCode,
          value.response?.status,
          describe(value.exception),
          describe(value.cause)
        ].join(" ");
      }
      const text = describe(error);
      if (/UserOfflineError|isn't online|is not online|not online|not (?:currently )?live|LIVE (?:has )?ended|\boffline\b/i.test(text)) return "offline";
      if (/ConnectTimeoutError|ETIMEDOUT|timeout|timed out/i.test(text)) return "timeout";
      if (/429|rate.?limit/i.test(text)) return "rate-limit";
      if (/401|403|auth|credential|api.?key|SignatureMissingTokensError|SignAPIError/i.test(text)) return "auth";
      if (/ECONN|ENOTFOUND|EAI_AGAIN|network|fetch failed|socket/i.test(text)) return "network";
      return "connection";
    }
    function validRoomId(value) {
      if (typeof value === "number" && !Number.isSafeInteger(value)) return "";
      if (!["string", "number", "bigint"].includes(typeof value)) return "";
      const roomId = String(value).trim();
      return /^[0-9]+$/.test(roomId) && /[1-9]/.test(roomId) ? roomId : "";
    }
    function createLiveSession2({
      createConnection,
      events = {},
      onStatus,
      onEvent,
      clock = Date,
      timers = globalThis,
      random = Math.random
    } = {}) {
      if (typeof createConnection !== "function") throw new TypeError("createConnection must be a function");
      const now = typeof clock === "function" && clock !== Date ? clock : () => clock.now();
      const schedule = timers.setTimeout.bind(timers);
      const unschedule = timers.clearTimeout.bind(timers);
      let generation = 0;
      let current = null;
      let retryTimer = null;
      let failures = 0;
      let closed = false;
      let state = {
        status: "disconnected",
        reason: "idle",
        username: "",
        roomId: "",
        attempt: 0,
        lastConnectedAt: null,
        lastEventAt: null,
        nextRetryAt: null,
        warningCount: 0,
        message: "Yay\u0131nc\u0131 hesab\u0131 bekleniyor."
      };
      const status = () => ({ ...state });
      const isCurrent = (token) => !closed && current === token && token.generation === generation;
      function notify(callback, ...args) {
        try {
          Promise.resolve(callback?.(...args)).catch(ignoreError);
        } catch {
        }
      }
      function publish(patch) {
        state = { ...state, ...patch };
        const snapshot = status();
        notify(onStatus, { ...snapshot });
        return snapshot;
      }
      function clearAttemptTimers(token) {
        if (token.timeout !== null) unschedule(token.timeout);
        if (token.health !== null) unschedule(token.health);
        token.timeout = token.health = null;
      }
      function retire(connection, listeners = []) {
        if (!connection) return;
        try {
          if (!connection.listeners("error").includes(ignoreError)) connection.on("error", ignoreError);
        } catch {
        }
        for (const [event, listener] of listeners) {
          try {
            connection.removeListener(event, listener);
          } catch {
          }
        }
        try {
          Promise.resolve(connection.disconnect()).catch(ignoreError);
        } catch {
        }
        try {
          connection.wsClient?.terminate();
        } catch {
        }
      }
      function finish2(token, snapshot) {
        token.resolve(snapshot);
      }
      function retry(token, reason) {
        if (!isCurrent(token)) return;
        current = null;
        clearAttemptTimers(token);
        const offline = reason === "offline" || reason === "stream-ended";
        if (offline) failures = 0;
        const base = offline ? 1e4 : Math.min(6e4, 2e3 * 2 ** Math.min(failures++, 5));
        const sample = Number(random());
        const jitter = Number.isFinite(sample) ? Math.max(0, Math.min(1, sample)) : 0.5;
        const delay = Math.min(6e4, Math.round(base * (0.8 + 0.4 * jitter)));
        const messages = {
          offline: `@${token.username} \u015Fu anda canl\u0131 yay\u0131nda de\u011Fil.`,
          "stream-ended": "Canl\u0131 yay\u0131n sona erdi. Yeni yay\u0131n bekleniyor.",
          disconnected: "Yay\u0131n ba\u011Flant\u0131s\u0131 kesildi.",
          timeout: "TikTok ba\u011Flant\u0131s\u0131 zaman a\u015F\u0131m\u0131na u\u011Frad\u0131.",
          "sdk-load": "TikTok ba\u011Flant\u0131 mod\xFCl\xFC y\xFCklenemedi.",
          "invalid-connection": "TikTok ba\u011Flant\u0131 mod\xFCl\xFC ge\xE7erli bir ba\u011Flant\u0131 olu\u015Fturamad\u0131.",
          "invalid-room": "TikTok ba\u011Flant\u0131s\u0131 ge\xE7erli bir yay\u0131n odas\u0131 do\u011Frulamad\u0131.",
          auth: "TikTok ba\u011Flant\u0131 yetkilendirmesi ba\u015Far\u0131s\u0131z. Ba\u011Flant\u0131 ayarlar\u0131n\u0131 kontrol edin.",
          "rate-limit": "TikTok ba\u011Flant\u0131 isteklerini s\u0131n\u0131rlad\u0131.",
          network: "TikTok a\u011F ba\u011Flant\u0131s\u0131 kurulamad\u0131.",
          connection: "TikTok yay\u0131n\u0131na ba\u011Flan\u0131lamad\u0131."
        };
        retryTimer = schedule(() => {
          retryTimer = null;
          if (!closed && token.generation === generation) begin(token.username, generation);
        }, delay);
        const snapshot = publish({
          status: offline ? "waiting" : "error",
          reason,
          roomId: "",
          nextRetryAt: now() + delay,
          message: `${messages[reason]} ${Math.ceil(delay / 1e3)} saniye sonra yeniden denenecek.`
        });
        finish2(token, snapshot);
        retire(token.connection, token.listeners);
      }
      function healthCheck(token) {
        if (!isCurrent(token)) return;
        token.health = schedule(() => {
          token.health = null;
          if (!isCurrent(token)) return;
          try {
            if (token.connection.isConnected === false) return retry(token, "disconnected");
          } catch {
            return retry(token, "connection");
          }
          healthCheck(token);
        }, HEALTH_INTERVAL_MS);
      }
      function bind(token) {
        const connection = token.connection;
        connection.on("error", ignoreError);
        function on(event, handler) {
          if (!event) return;
          const listener = (payload) => {
            if (!isCurrent(token)) return;
            try {
              handler(payload);
            } catch {
              retry(token, "connection");
            }
          };
          token.listeners.push([event, listener]);
          connection.on(event, listener);
        }
        function forward(type, payload) {
          if (state.status !== "connected" || !payload || typeof payload !== "object" || Array.isArray(payload)) return;
          if (type === "gift") {
            const giftType = payload.giftType ?? payload.gift?.type ?? payload.gift?.giftType ?? payload.giftDetails?.giftType ?? payload.extendedGiftInfo?.giftType ?? payload.extendedGiftInfo?.type;
            if (Number(giftType) === 1 && ![true, 1, "1", "true"].includes(payload.repeatEnd)) return;
          }
          publish({ lastEventAt: now() });
          if (isCurrent(token)) notify(onEvent, type, payload);
        }
        on(events.ERROR || "error", (error) => {
          if (state.status === "connected" && connection.isConnected === true && ["Websocket message decoding failed", "Failed to process decoded data"].includes(error?.info)) {
            publish({ warningCount: state.warningCount + 1 });
            return;
          }
          retry(token, failureReason(error));
        });
        on(events.DISCONNECTED || "disconnected", () => retry(token, "disconnected"));
        on(events.STREAM_END || "streamEnd", () => retry(token, "stream-ended"));
        for (const [key, fallback, type] of [
          ["CHAT", "chat", "chat"],
          ["GIFT", "gift", "gift"],
          ["LIKE", "like", "like"],
          ["FOLLOW", "follow", "follow"],
          ["SHARE", "share", "share"],
          ["MEMBER", "member", "member"],
          ["ROOM_USER", "roomUser", "viewer"]
        ]) on(events[key] || fallback, (payload) => forward(type, payload));
        for (const event of /* @__PURE__ */ new Set([events.SUBSCRIBE || "subscribe", events.SUB_NOTIFY || "subNotify"])) {
          on(event, (payload) => forward("subscribe", payload));
        }
        on(events.SOCIAL || "social", (payload) => {
          const label = String(payload?.common?.displayText?.key || payload?.label || payload?.displayType || payload?.event || "");
          if (/share|payla/i.test(label)) forward("share", payload);
          else if (/follow|takip/i.test(label)) forward("follow", payload);
        });
      }
      async function connect(token) {
        let loading = true;
        try {
          const connection = await createConnection(token.username);
          if (!isCurrent(token)) {
            retire(connection);
            return;
          }
          token.connection = connection;
          loading = false;
          if (!connection || typeof connection.on !== "function" || typeof connection.connect !== "function" || typeof connection.disconnect !== "function" || typeof connection.removeListener !== "function") {
            retry(token, "invalid-connection");
            return;
          }
          bind(token);
          const result = await connection.connect();
          if (!isCurrent(token)) {
            retire(connection, token.listeners);
            return;
          }
          const roomId = validRoomId(result?.roomId);
          if (!roomId || result.isConnected === false || connection.isConnected === false) {
            retry(token, "invalid-room");
            return;
          }
          clearAttemptTimers(token);
          failures = 0;
          healthCheck(token);
          finish2(token, publish({
            status: "connected",
            reason: "connected",
            roomId,
            lastConnectedAt: now(),
            nextRetryAt: null,
            message: `@${token.username} yay\u0131n\u0131na ba\u011Fl\u0131.`
          }));
        } catch (error) {
          if (!isCurrent(token)) {
            retire(token.connection, token.listeners);
            return;
          }
          retry(token, loading ? "sdk-load" : failureReason(error));
        }
      }
      function begin(username, run) {
        let resolve;
        const promise = new Promise((done) => {
          resolve = done;
        });
        const token = { username, generation: run, resolve, connection: null, listeners: [], timeout: null, health: null };
        current = token;
        token.timeout = schedule(() => retry(token, "timeout"), CONNECT_TIMEOUT_MS);
        publish({
          status: "connecting",
          reason: "connecting",
          username,
          roomId: "",
          attempt: state.attempt + 1,
          nextRetryAt: null,
          message: `@${username} yay\u0131n\u0131 aran\u0131yor.`
        });
        if (isCurrent(token)) void connect(token);
        return promise;
      }
      function cancel() {
        generation++;
        if (retryTimer !== null) unschedule(retryTimer);
        retryTimer = null;
        const old = current;
        current = null;
        if (old) clearAttemptTimers(old);
        return old;
      }
      function start2(value) {
        if (closed) return Promise.resolve(status());
        const old = cancel();
        failures = 0;
        const username = typeof value === "string" ? value.trim().replace(/^@/, "").trim() : "";
        state = {
          ...state,
          username: "",
          roomId: "",
          attempt: 0,
          lastConnectedAt: null,
          lastEventAt: null,
          nextRetryAt: null,
          warningCount: 0
        };
        if (old) finish2(old, { ...state, status: "disconnected", reason: "replaced", message: "Yay\u0131nc\u0131 hesab\u0131 de\u011Fi\u015Ftirildi." });
        const result = !username || !/^[a-zA-Z0-9_.]+$/.test(username) ? Promise.resolve(publish({
          status: "disconnected",
          reason: username ? "invalid-username" : "idle",
          message: username ? "Ge\xE7erli bir TikTok kullan\u0131c\u0131 ad\u0131 girin." : "Yay\u0131nc\u0131 hesab\u0131 bekleniyor."
        })) : begin(username, generation);
        retire(old?.connection, old?.listeners);
        return result;
      }
      function stop() {
        if (!current && retryTimer === null && state.status === "disconnected" && state.reason === (closed ? "closed" : "stopped")) return status();
        const old = cancel();
        failures = 0;
        const snapshot = publish({
          status: "disconnected",
          reason: closed ? "closed" : "stopped",
          username: "",
          roomId: "",
          nextRetryAt: null,
          message: "Ba\u011Flant\u0131 kapat\u0131ld\u0131."
        });
        if (old) finish2(old, snapshot);
        retire(old?.connection, old?.listeners);
        return snapshot;
      }
      function close() {
        if (closed) return status();
        closed = true;
        return stop();
      }
      return { start: start2, stop, status, close };
    }
    module2.exports = { createLiveSession: createLiveSession2 };
  }
});

// lib/vendor/normalize.cjs
var require_normalize = __commonJS({
  "lib/vendor/normalize.cjs"(exports2, module2) {
    "use strict";
    var { createHash: createHash2 } = require("node:crypto");
    function text(value, limit2 = 256) {
      return typeof value === "string" ? value.trim().slice(0, limit2) : "";
    }
    function username(value) {
      const result = typeof value === "string" ? value.trim().replace(/^@/, "").toLowerCase() : "";
      return /^[a-z0-9_.]{1,128}$/.test(result) ? result : "";
    }
    function identifier(value) {
      if (typeof value === "number" && (!Number.isSafeInteger(value) || value <= 0)) return "";
      if (!["string", "number", "bigint"].includes(typeof value)) return "";
      const result = String(value).trim();
      return result.length <= 256 && result !== "0" && /^[\w.:-]+$/.test(result) ? result : "";
    }
    function numericId(value) {
      const result = identifier(value);
      return /^\d{1,32}$/.test(result) && BigInt(result) > 0n ? result : "";
    }
    var first = (values, normalize2) => values.map(normalize2).find(Boolean) || "";
    function imageUrls2(value) {
      if (typeof value === "string") return [value];
      if (Array.isArray(value)) return value.filter((item) => typeof item === "string").slice(0, 8);
      if (!value || typeof value !== "object") return [];
      return imageUrls2(value.urlList || value.urls || value.url_list || value.url);
    }
    function normalizeProfile2(payload) {
      const user = payload?.user && typeof payload.user === "object" ? payload.user : {};
      const name = first([user.uniqueId, user.displayId, payload?.uniqueId, payload?.username], username);
      const senderId = first([user.userId, user.id, payload?.userId], numericId) || name;
      const nickname = first([user.nickname, user.nickName, payload?.nickname], (value) => text(value, 128)) || name;
      const avatarUrls = [
        user.avatarLarge,
        user.avatarMedium,
        user.avatarThumb,
        user.profilePicture,
        user.profilePictureUrl,
        user.profilePictureUrls,
        payload?.profilePictureUrl,
        payload?.profilePictureUrls,
        payload?.profilePicture,
        payload?.avatar
      ].flatMap(imageUrls2).filter((value) => value.length <= 4096).slice(0, 16);
      return { username: name, senderId, nickname, avatarUrls };
    }
    function terminalGift2(payload) {
      const type = payload?.giftType ?? payload?.gift?.type ?? payload?.gift?.giftType ?? payload?.giftDetails?.giftType ?? payload?.giftDetails?.type ?? payload?.extendedGiftInfo?.giftType ?? payload?.extendedGiftInfo?.type;
      const combo = Number(type) === 1 || type === void 0 && Object.hasOwn(payload || {}, "repeatEnd");
      return !combo || [true, 1, "1", "true"].includes(payload.repeatEnd);
    }
    var hash = (value) => createHash2("sha256").update(JSON.stringify(value)).digest("hex");
    function normalizeGift2(payload, epoch, roomId = "", { anonymous = false } = {}) {
      if (!payload || typeof payload !== "object" || Array.isArray(payload) || !terminalGift2(payload)) return null;
      const profile = normalizeProfile2(payload);
      const giftId = first([
        payload.giftId,
        payload.gift_id,
        payload.gift?.id,
        payload.gift?.giftId,
        payload.giftDetails?.id,
        payload.giftDetails?.giftId,
        payload.extendedGiftInfo?.id
      ], numericId);
      const msgId = first([payload.common?.msgId, payload.msgId, payload.event?.msgId, payload.eventId], identifier);
      if (!anonymous && (!profile.username || !profile.senderId) || !giftId || !msgId) return null;
      const rawCount = payload.repeatCount ?? 1;
      const repeatCount = typeof rawCount === "number" || typeof rawCount === "string" ? Number(rawCount) : NaN;
      if (!Number.isSafeInteger(repeatCount) || repeatCount < 1 || repeatCount > 2147483647) return null;
      const eventId = anonymous ? hash(["count-message", String(roomId), msgId, giftId]) : hash(["message", msgId, profile.senderId, giftId]);
      const keys = [eventId];
      const groupId = identifier(payload.groupId ?? payload.gift?.groupId);
      if (groupId) keys.push(hash(["combo", String(roomId), groupId, profile.senderId, giftId]));
      return {
        event: {
          kind: "gift",
          epoch: String(epoch),
          username: profile.username,
          nickname: profile.nickname,
          giftId,
          repeatCount,
          eventId,
          avatarFile: ""
        },
        keys,
        profile
      };
    }
    var CommandCursor = class {
      constructor(bootCommand) {
        this.seq = Number.isSafeInteger(bootCommand?.seq) && bootCommand.seq >= 0 ? bootCommand.seq : -1;
      }
      take(value) {
        if (!value || !Number.isSafeInteger(value.seq) || value.seq < 0 || value.seq <= this.seq) return null;
        this.seq = value.seq;
        if (!["connect", "disconnect", "shutdown"].includes(value.op) || typeof value.username !== "string") {
          return { seq: value.seq, op: "invalid", username: "" };
        }
        return { seq: value.seq, op: value.op, username: username(value.username) };
      }
    };
    module2.exports = { username, identifier, numericId, normalizeProfile: normalizeProfile2, terminalGift: terminalGift2, normalizeGift: normalizeGift2, CommandCursor };
  }
});

// lib/room.mjs
var room_exports = {};
__export(room_exports, {
  ContestRoom: () => ContestRoom
});
var import_node_fs2, import_node_path2, import_node_crypto2, import_portrait_identity, import_live_session, import_normalize, portraitIdentity, candidateIdentity, samePortrait, createLiveSession, normalizeProfile, normalizeGift, terminalGift, clean, validUsername, limit, ContestRoom;
var init_room = __esm({
  "lib/room.mjs"() {
    import_node_fs2 = __toESM(require("node:fs"), 1);
    import_node_path2 = __toESM(require("node:path"), 1);
    import_node_crypto2 = __toESM(require("node:crypto"), 1);
    init_top();
    init_core();
    init_frame_styles();
    init_data();
    init_people();
    init_portrait_cache();
    import_portrait_identity = __toESM(require_portrait_identity(), 1);
    import_live_session = __toESM(require_live_session(), 1);
    import_normalize = __toESM(require_normalize(), 1);
    ({ portraitIdentity, candidateIdentity, samePortrait } = import_portrait_identity.default);
    ({ createLiveSession } = import_live_session.default);
    ({ normalizeProfile, normalizeGift, terminalGift } = import_normalize.default);
    clean = (value) => normalizeUser(value);
    validUsername = (value) => /^[a-z0-9_.]{1,64}$/.test(value);
    limit = (n, max = Number.MAX_SAFE_INTEGER - 1e5) => Number.isSafeInteger(n) && n >= 0 && n <= max;
    ContestRoom = class {
      constructor({ id, folder, portraits, profileSources, vsPortraits, resolvePortrait, createConnection, createOverlay, onChange = () => {
      }, port = () => 0, accessKey = "", offline = false }) {
        Object.assign(this, { id, folder, portraits, profileSources, vsPortraits, resolvePortrait, onChange });
        this.epoch = import_node_crypto2.default.randomUUID();
        this.sources = /* @__PURE__ */ new Map();
        this.portraitSequence = 0;
        this.upgrades = /* @__PURE__ */ new Set();
        this.portraitRetry = /* @__PURE__ */ new Map();
        this.widgetClients = 0;
        this.profiles = /* @__PURE__ */ new Map();
        this.state = createState([], catalog);
        this.source = "live";
        this.version = 0;
        this.fresh = true;
        this.observed = 0;
        this.profileEpoch = 0;
        this.statistics = { chat: 0, like: 0, gift: 0, member: 0 };
        this.broadcastViewers = 0;
        this.saveTimer = null;
        this.notifyTimer = null;
        this.closed = false;
        this.offline = offline;
        this.overlayStatus = { status: "idle", ready: false, message: "HTTPS ba\u011Flant\u0131s\u0131 hen\xFCz haz\u0131rlanmad\u0131.", publicBase: "" };
        this.portraitVersions = /* @__PURE__ */ new Map();
        this.interactionEvents = /* @__PURE__ */ new Set();
        this.portraitQueue = [];
        this.warmBudget = { at: Date.now(), count: 0 };
        this.giftReceipts = [];
        this.receiptKeys = /* @__PURE__ */ new Set();
        this.settings = {};
        this.top = new TopList();
        this.load();
        this.top.award(this.state, this.profiles);
        this.live = createLiveSession({ createConnection, onStatus: (status) => {
          const previous = this.liveStatus;
          this.liveStatus = status;
          const relevant = !previous || ["status", "username", "roomId", "reason", "attempt", "nextRetryAt"].some((key) => previous[key] !== status[key]);
          if (status.roomId && this.liveRoom && this.liveRoom !== status.roomId) {
            reset(this.state);
            this.profileEpoch++;
            this.sources.clear();
            this.portraitQueue = [];
            this.interactionEvents.clear();
            this.profiles = new Map([...this.profiles].filter(([id2]) => this.state.slots.includes(id2)).map(([id2, p]) => [id2, clearInteractions(p)]));
          }
          if (status.roomId) this.liveRoom = status.roomId;
          if (relevant) this.changed();
        }, onEvent: (type, data) => this.receive(type, data) });
        this.liveStatus = this.live.status();
        this.overlay = !offline && createOverlay ? createOverlay({ store: { get: (key, fallback) => this.settings[key] ?? fallback, set: (key, value) => {
          this.settings[key] = value;
          this.save();
        } }, port: port(), accessKey, namespace: "profile-contest-test", getChannel: () => this.channel(), onStatus: (status) => {
          this.overlayStatus = status;
          this.changed();
        } }) : null;
      }
      channel() {
        return "profil-yarismasi-" + this.id.slice(0, 8);
      }
      load() {
        try {
          const saved = JSON.parse(import_node_fs2.default.readFileSync(import_node_path2.default.join(this.folder, this.id + ".json"), "utf8"));
          if (![2, 3, 4].includes(saved.version)) return;
          this.top = new TopList(saved.top);
          this.profiles = new Map((saved.profiles || []).filter((p) => p && validUsername(p.id) && typeof p.name === "string" && typeof p.image === "string" && (p.image === "" || p.image === "assets/logo.png" || /^\.\/tikmng\/media\/file\/[a-f0-9-]{36}$/.test(p.image) || /^assets\/photos\/\d+\.(png|jpg|webp)$/.test(p.image))).slice(-1500).map((p) => {
            const next = { ...p, imageSequence: 0 };
            delete next.lastComment;
            if (Array.isArray(p.portraitSources)) this.sources.set(p.id, p.portraitSources.slice(0, 4));
            return [p.id, next];
          }));
          this.state = restore(saved.state, [...this.profiles.values()], catalog);
          const old = saved.state, active = this.state.slots.slice(0, this.state.mode);
          if (old && ["idle", "running", "paused", "finished"].includes(old.phase) && old.giftPoints?.length === 4 && old.giftPoints.every((n) => limit(n))) {
            this.state.giftPoints = [...old.giftPoints];
            if (old.likePoints?.length === 4 && old.likePoints.every((n) => limit(n))) this.state.likePoints = [...old.likePoints];
            for (const [user, count2] of Object.entries(old.likeRemainders || {}).slice(0, 2e4)) if (validUsername(user) && limit(count2, 1e6)) Object.defineProperty(this.state.likeRemainders, user, { value: count2, writable: true, enumerable: true, configurable: true });
            this.state.testRound = old.testRound === true;
            this.state.votes = /* @__PURE__ */ Object.create(null);
            for (const [user, slot] of Object.entries(old.votes || {}).slice(0, 2e4)) if (validUsername(user) && Number.isInteger(slot) && slot >= 0 && slot < this.state.mode && active[slot]) Object.defineProperty(this.state.votes, user, { value: slot, writable: true, enumerable: true, configurable: true });
            this.state.phase = old.phase === "running" ? "paused" : old.phase;
            this.state.remainingMs = limit(old.remainingMs, 36e5) ? old.remainingMs : this.state.duration * 1e3;
            this.state.processed = (old.processed || []).filter((s) => typeof s === "string" && s.length < 200).slice(-2048);
            this.state.activity = (old.activity || []).filter((a) => a && Number.isInteger(a.slot) && a.slot >= 0 && a.slot < 4 && typeof a.id === "string").slice(0, 30);
            this.state.round = limit(old.round, 1e6) && old.round > 0 ? old.round : 1;
            this.state.runId = typeof old.runId === "string" && old.runId.length < 100 ? old.runId : "";
            this.state.winners = (old.winners || []).filter((n) => Number.isInteger(n) && n >= 0 && n < this.state.mode);
            this.state.resultEndsAt = this.state.phase === "finished" ? Date.now() + 8e3 : null;
            if (old.lastResult && Array.isArray(old.lastResult.totals) && old.lastResult.totals.length === 4 && old.lastResult.totals.every((row) => limit(row?.total))) this.state.lastResult = { totals: old.lastResult.totals, winners: [...this.state.winners], endedAt: limit(old.lastResult.endedAt) ? old.lastResult.endedAt : Date.now() };
            this.state.revision = limit(old.revision) ? old.revision + 1 : 1;
            if (saved.version === 2 && this.state.phase === "finished" && this.state.runId) this.top.awarded.add(this.state.runId);
          }
          for (const row of this.top.rows.values()) if (!this.profiles.has(row.id)) this.profiles.set(row.id, { id: row.id, name: row.name, image: row.image, source: "live" });
          this.source = saved.source === "demo" ? "demo" : "live";
          this.settings = saved.settings || {};
          this.liveRoom = String(saved.liveRoom || "");
          this.fresh = false;
          for (const key of (saved.giftEvents || []).slice(-2048)) if (typeof key === "string" && /^gift:[a-f0-9]{64}$/.test(key)) this.interactionEvents.add(key);
        } catch {
        }
      }
      save() {
        clearTimeout(this.saveTimer);
        if (this.closed) return;
        this.saveTimer = setTimeout(() => this.flush(), 200);
        this.saveTimer.unref?.();
      }
      flush() {
        clearTimeout(this.saveTimer);
        try {
          import_node_fs2.default.mkdirSync(this.folder, { recursive: true });
          const file = import_node_path2.default.join(this.folder, this.id + ".json"), temp = file + ".tmp";
          const state = { ...this.state, remainingMs: remaining(this.state) };
          import_node_fs2.default.writeFileSync(temp, JSON.stringify({ version: 4, top: this.top.saved(), state, source: this.source, profiles: [...this.profiles.values()], settings: this.settings, liveRoom: this.liveRoom, giftEvents: [...this.interactionEvents].filter((k) => k.startsWith("gift:")).slice(-2048) }), { mode: 384 });
          import_node_fs2.default.renameSync(temp, file);
        } catch {
          this.storageError = true;
        }
      }
      changed() {
        if (this.closed) return;
        this.top.award(this.state, this.profiles);
        for (const profile of this.profiles.values()) this.top.refresh(profile);
        this.version++;
        this.fresh = false;
        this.save();
        if (!this.notifyTimer) this.notifyTimer = setTimeout(() => {
          this.notifyTimer = null;
          this.onChange(this);
        }, 100);
      }
      presentation() {
        return { soundEnabled: this.settings.soundEnabled !== false, soundVolume: Math.max(0, Math.min(1, Number.isFinite(this.settings.soundVolume) ? this.settings.soundVolume : 0.75)), giftSoundEnabled: this.settings.giftSoundEnabled !== false, giftVolume: Math.max(0, Math.min(1, Number.isFinite(this.settings.giftVolume) ? this.settings.giftVolume : 0.4)), giftBubbles: this.settings.giftBubbles !== false, shortcutEnabled: this.settings.shortcutEnabled !== false, shortcut: ["KeyP", "Space", "F8"].includes(this.settings.shortcut) ? this.settings.shortcut : "KeyP" };
      }
      engagement() {
        return { likesPerFps: this.settings.likesPerFps || 100, fpsPerReward: this.settings.fpsPerReward || 1 };
      }
      receipts() {
        return this.giftReceipts.filter((event) => event.at > Date.now() - 2e4);
      }
      giftReceipt(event, result, key) {
        if (this.receiptKeys.has(key)) return;
        this.receiptKeys.add(key);
        if (this.receiptKeys.size > 2048) this.receiptKeys.delete(this.receiptKeys.values().next().value);
        const chosen = giftCountMode(this.state) ? result?.slot : Object.hasOwn(this.state.votes, event.user) ? this.state.votes[event.user] : null;
        const slot = Number.isInteger(chosen) && chosen < this.state.mode && (giftCountMode(this.state) || this.state.slots[chosen]) ? chosen : null;
        const sender = this.profiles.get(event.user), target = slot === null ? null : this.profiles.get(this.state.slots[slot]);
        this.giftReceipts.push({ id: import_node_crypto2.default.randomUUID(), at: Date.now(), runId: this.state.runId, sender: String(sender?.name || event.user).slice(0, 80), target: String(target?.name || "").slice(0, 80), slot, giftId: String(event.giftId), giftName: String(event.giftName || "Hediye").slice(0, 80), repeat: Math.max(1, Math.min(2147483647, Math.trunc(Number(event.repeat) || 1))), points: result?.ok ? result.points : 0, scored: !!result?.ok, status: result?.ok ? "scored" : this.state.phase !== "running" ? this.state.phase : slot === null ? "no-choice" : "unknown-value" });
        this.giftReceipts = this.receipts().slice(-96);
      }
      snapshot() {
        return { type: "state", room: this.id, epoch: this.epoch, engagement: this.engagement(), top: this.top.snapshot(), state: this.state, profiles: [...this.profiles.values()].map(({ portraitSources, lastComment, originalImage, ...p }) => p), giftReceipts: this.receipts(), source: this.source, live: this.liveStatus, observed: this.observed, viewerCount: this.broadcastViewers, overlay: this.overlayStatus, lastUsername: this.settings.lastUsername || "", presentation: this.presentation(), widgetClients: this.widgetClients, networkEnabled: !this.offline, version: this.version, fresh: this.fresh, storageError: !!this.storageError, time: Date.now() };
      }
      publicSnapshot() {
        const totals = scores(this.state), state = this.state;
        const profiles2 = state.slots.slice(0, state.mode).flatMap((id, i) => id ? [{ id: "frame" + i, username: id, name: this.profiles.get(id)?.name || id, image: this.profiles.get(id)?.image || "" }] : []);
        const event = state.activity[0];
        return { type: "state", room: this.id, epoch: this.epoch, engagement: this.engagement(), top: this.top.snapshot(), profiles: profiles2, giftReceipts: this.receipts(), presentation: this.presentation(), state: { schema: 1, scoringMode: state.scoringMode, slotGifts: state.slotGifts, lastResult: state.lastResult, mode: state.mode, frameStyle: state.frameStyle, hideEmptySlots: false, duration: state.duration, phase: state.phase, remainingMs: remaining(state), endsAt: state.endsAt, resultEndsAt: state.resultEndsAt, round: state.round, runId: state.runId, slots: state.slots.map((id, i) => id && i < state.mode ? "frame" + i : null), totals, winners: state.winners, activity: event ? [{ id: event.id, kind: event.kind, slot: event.slot, points: event.points, giftId: event.giftId, moved: event.moved }] : [] }, version: this.version, time: Date.now() };
      }
      observe(data, type) {
        const profile = normalizeProfile(data), id = profile.username;
        if (!validUsername(id)) return "";
        const old = this.profiles.get(id), next = interaction({ ...old, id, name: profile.nickname || id, image: old?.image || "", source: "live", lastSeen: Date.now() }, type, data);
        this.profiles.set(id, next);
        this.top.refresh(next);
        this.observed++;
        if (this.profiles.size > 1500) {
          const expired = [...this.profiles].find(([name]) => !this.state.slots.includes(name));
          if (expired) this.profiles.delete(expired[0]);
        }
        const candidates = portraitCandidates(data);
        if (candidates.length) {
          this.sources.set(id, candidates);
          next.portraitSources = candidates;
        }
        if (this.sources.size > 1500) this.sources.delete(this.sources.keys().next().value);
        const token = this.portraitToken(id, candidates);
        if (token) void this.updatePortrait(id, candidates.length ? candidates : this.sources.get(id) || next.portraitSources || [], this.profileEpoch, ++this.portraitSequence, this.state.slots.includes(id), token);
        if (["chat", "like", "gift"].includes(type)) this.warmPortrait(id);
        return id;
      }
      portraitToken(id, candidates = [], identityOverride = "", authoritative = false) {
        const identity = identityOverride || candidateIdentity(candidates);
        let token = this.portraitVersions.get(id);
        if (!token) {
          token = { identity: this.profiles.get(id)?.imageIdentity || "", generation: 0, retired: [] };
          this.portraitVersions.set(id, token);
          while (this.portraitVersions.size > 1500) this.portraitVersions.delete(this.portraitVersions.keys().next().value);
        }
        if (identity && identity !== token.identity) {
          if (!authoritative && token.retired.includes(identity)) return null;
          if (token.identity) token.retired = [...token.retired, token.identity].slice(-8);
          token.identity = identity;
          token.generation++;
        }
        return { ...token };
      }
      portraitCurrent(id, token) {
        return token && this.portraitVersions.get(id)?.generation === token.generation && this.portraitVersions.get(id)?.identity === token.identity;
      }
      async updatePortrait(id, candidates, epoch, sequence, thorough = false, token = this.portraitToken(id, candidates)) {
        if (!token) return;
        if (token.identity) candidates = samePortrait(candidates, token.identity);
        for (const candidate of candidates) {
          const current = this.profiles.get(id);
          if (this.closed || epoch !== this.profileEpoch || !current || current.photoOverride || !this.portraitCurrent(id, token)) return;
          if (!thorough && current.image && current.imageIdentity === token.identity && candidate.rank < (current.imageRank || 0)) continue;
          const image = await this.portraits.get(candidate.urls, { priority: thorough });
          if (!image) continue;
          const latest = this.profiles.get(id);
          if (this.closed || epoch !== this.profileEpoch || !latest || latest.photoOverride || !this.portraitCurrent(id, token)) return;
          const rank = latest.imageRank || 0, size = this.portraits.info?.(image) || { width: 0, height: 0 }, old = this.portraits.info?.(latest.image) || { width: latest.imageWidth || 0, height: latest.imageHeight || 0 };
          const pixels = Math.min(size.width, size.height), previous = Math.min(old.width, old.height);
          const worse = previous > 0 ? pixels < previous || pixels === previous && (candidate.rank < rank || candidate.rank === rank && sequence < (latest.imageSequence || 0)) : candidate.rank < rank || candidate.rank === rank && sequence < (latest.imageSequence || 0);
          if (latest.image && latest.imageIdentity === token.identity && worse) {
            if (thorough) continue;
            return;
          }
          const changed = latest.image !== image || latest.imageRank !== candidate.rank;
          latest.imageRank = candidate.rank;
          latest.imageSequence = sequence;
          latest.imageIdentity = token.identity;
          latest.imageWidth = size.width;
          latest.imageHeight = size.height;
          if (changed) latest.imageCheckedAt = Date.now();
          if (changed) {
            latest.image = image;
            this.top.refresh(latest);
            this.changed();
          }
          if (!thorough) return;
        }
      }
      warmPortrait(id, priority = false) {
        const p = this.profiles.get(id);
        if (this.offline || this.closed || p?.source !== "live" || p.photoOverride || !this.resolvePortrait && Math.min(p.imageWidth || 0, p.imageHeight || 0) >= 512 && Date.now() - (p.imageCheckedAt || 0) < 6e5 || this.upgrades.has(id)) return;
        if (!priority && (this.portraitRetry.get(id) || 0) > Date.now()) return;
        const queued = this.portraitQueue.indexOf(id);
        if (queued >= 0) {
          if (priority) {
            this.portraitQueue.splice(queued, 1);
            this.portraitQueue.unshift(id);
          }
          return;
        }
        if (Date.now() - this.warmBudget.at > 6e5) this.warmBudget = { at: Date.now(), count: 0 };
        if (!priority && (this.portraitQueue.length >= 24 || this.warmBudget.count >= 60)) return;
        p.imageStatus = "queued";
        if (priority) this.portraitQueue.unshift(id);
        else {
          this.portraitQueue.push(id);
          this.warmBudget.count++;
        }
        this.pumpPortraits();
      }
      pumpPortraits() {
        while (!this.closed && this.upgrades.size < 2 && this.portraitQueue.length) {
          const id = this.portraitQueue.shift();
          void this.upgradePortrait(id);
        }
      }
      async upgradePortrait(id) {
        const person = this.profiles.get(id);
        if (this.offline || this.closed || this.upgrades.has(id) || person?.source !== "live" || person.photoOverride) return;
        if (!this.resolvePortrait && Math.min(person.imageWidth || 0, person.imageHeight || 0) >= 512 && Date.now() - (person.imageCheckedAt || 0) < 6e5) return;
        this.upgrades.add(id);
        person.imageStatus = "loading";
        this.changed();
        const epoch = this.profileEpoch;
        let token = this.portraitToken(id);
        try {
          const candidates = this.sources.get(id) || person.portraitSources || [];
          if (candidates.length) person.portraitSources = candidates;
          let shared;
          try {
            shared = await this.resolvePortrait?.(id, { forceRefresh: Date.now() - (person.imageCheckedAt || 0) >= 6e5 });
          } catch {
          }
          if (!shared?.bytes && Math.min(person.imageWidth || 0, person.imageHeight || 0) < 512) shared = await this.vsPortraits?.get(id, candidates.flatMap((c) => c.urls));
          if (this.closed || epoch !== this.profileEpoch || !this.profiles.has(id) || !this.portraitCurrent(id, token)) return;
          const current = this.profiles.get(id);
          if (shared?.url && !shared.identity) shared = { ...shared, identity: portraitIdentity(shared.url) };
          if (shared?.bytes && current && !current.photoOverride && true) {
            if (shared.identity && shared.identity !== token.identity) {
              token = this.portraitToken(id, [], shared.identity, true);
              if (!token) return;
            }
            const image = this.portraits.importCached?.(shared.bytes) ?? this.portraits.import(shared.bytes), size = this.portraits.info(image);
            const digest = import_node_crypto2.default.createHash("sha256").update(shared.bytes).digest("hex");
            const replaced = shared.identity ? shared.identity !== current.imageIdentity : !current.imageIdentity && current.imageDigest && current.imageDigest !== digest;
            if (image && (replaced || Math.min(size.width, size.height) >= Math.min(current.imageWidth || 0, current.imageHeight || 0)) && current.image !== image) {
              Object.assign(current, { image, imageWidth: size.width, imageHeight: size.height, imageRank: 4, imageIdentity: shared.identity || token.identity, imageDigest: digest, imageSource: shared.source || "launcher-cache" });
              this.changed();
            }
          }
          if (shared?.bytes && Math.min(current?.imageWidth || 0, current?.imageHeight || 0) >= 512) return;
          const publicSources = await this.profileSources?.get(id, { preferRender: true, forceRefresh: Date.now() - (current?.imageCheckedAt || 0) >= 6e5 }) || [];
          if (this.closed || epoch !== this.profileEpoch || !this.profiles.has(id) || !this.portraitCurrent(id, token)) return;
          const nextToken = publicSources.length ? this.portraitToken(id, publicSources, "", true) : token;
          await this.updatePortrait(id, publicSources.length ? publicSources : candidates, epoch, ++this.portraitSequence, true, nextToken);
          const after = this.profiles.get(id);
          if (!after?.photoOverride && Math.min(after?.imageWidth || 0, after?.imageHeight || 0) < 512) {
            const rendered = await this.profileSources?.get(id, { renderOnly: true }) || [];
            if (!this.closed && epoch === this.profileEpoch && this.profiles.has(id) && this.portraitCurrent(id, nextToken)) {
              const renderedToken = rendered.length ? this.portraitToken(id, rendered) : nextToken;
              await this.updatePortrait(id, rendered, epoch, ++this.portraitSequence, true, renderedToken);
            }
          }
        } catch {
        } finally {
          const current = this.profiles.get(id);
          if (!this.closed && epoch === this.profileEpoch && current) {
            current.imageCheckedAt = Date.now();
            current.imageStatus = Math.min(current.imageWidth || 0, current.imageHeight || 0) >= 512 ? "ready" : "unavailable";
            this.changed();
          }
          this.portraitRetry.set(id, Date.now() + (this.resolvePortrait ? 5e3 : 6e4));
          this.upgrades.delete(id);
          this.pumpPortraits();
        }
      }
      importPortrait(id, bytes) {
        const person = this.profiles.get(id);
        if (!person || !this.state.slots.includes(id)) return { ok: false, reason: "\xD6nce foto\u011Fraf\u0131 de\u011Fi\u015Ftirilecek profili bir \xE7er\xE7eveye se\xE7." };
        try {
          const image = this.portraits.import(bytes), size = this.portraits.info(image);
          if (!person.photoOverride) person.originalImage = person.image;
          Object.assign(person, { photoOverride: true, image, imageWidth: size.width, imageHeight: size.height });
          this.changed();
          return { ok: true };
        } catch (error) {
          return { ok: false, reason: error.message };
        }
      }
      receive(type, data) {
        if (this.closed) return;
        if (Object.hasOwn(this.statistics, type)) this.statistics[type]++;
        if (type === "viewer") {
          this.broadcastViewers = Math.max(0, Math.trunc(Number(data.viewerCount ?? data.viewer_count ?? data.total ?? 0)) || 0);
          this.changed();
          return;
        }
        const message = data.common?.msgId || data.msgId;
        if (["chat", "like"].includes(type) && message) {
          const key = type + ":" + this.liveStatus.roomId + ":" + String(message).slice(0, 200);
          if (this.interactionEvents.has(key)) return;
          this.interactionEvents.add(key);
          if (this.interactionEvents.size > 2048) this.interactionEvents.delete(this.interactionEvents.values().next().value);
        }
        let gift2, coins;
        if (type === "gift") {
          if (!terminalGift(data) || (gift2 = normalizeGift(data, this.id, this.liveStatus.roomId, { anonymous: giftCountMode(this.state) })) === null) return;
          if (gift2.keys.some((key) => this.interactionEvents.has("gift:" + key))) return;
          for (const key of gift2.keys) this.interactionEvents.add("gift:" + key);
          while (this.interactionEvents.size > 4096) this.interactionEvents.delete(this.interactionEvents.values().next().value);
          const details = [data.gift, data.giftDetails, data.extendedGiftInfo].filter(Boolean), configured = catalog.find((g) => g.id === gift2.event.giftId);
          coins = [data.diamondCount, data.diamond_count, ...details.flatMap((d) => [d.diamondCount, d.diamond_count]), configured?.coins].map(Number).find((n) => Number.isSafeInteger(n) && n > 0);
        }
        const user = this.observe(type === "gift" ? { ...data, giftCount: gift2.event.repeatCount, coins: coins ? Math.min(1e9, coins * gift2.event.repeatCount) : 0 } : data, type);
        if (!user && !(type === "gift" && giftCountMode(this.state))) return;
        let result;
        if (type === "chat") result = vote(this.state, { user, text: data.comment ?? data.content ?? data.message, id: import_node_crypto2.default.createHash("sha256").update("chat:" + this.liveStatus.roomId + ":" + String(data.common?.msgId || data.msgId || import_node_crypto2.default.randomUUID())).digest("hex") });
        if (type === "like") result = like(this.state, { user, count: data.likeCount ?? data.like_count ?? data.count, id: message ? "live:" + this.liveStatus.roomId + ":" + message : import_node_crypto2.default.randomUUID() }, this.engagement());
        if (type === "gift" && terminalGift(data)) {
          if (gift2) {
            const details = [data.gift, data.giftDetails, data.extendedGiftInfo].filter(Boolean), configured = catalog.find((g) => g.id === gift2.event.giftId);
            const event = { user, giftId: gift2.event.giftId, repeat: gift2.event.repeatCount, id: gift2.keys.at(-1), coinValue: coins, giftName: String(data.giftName || details.find((d) => d.name)?.name || configured?.name || "Hediye") };
            result = gift(this.state, event);
            this.giftReceipt(event, result, "live:" + event.id);
          }
        }
        if (result?.ok) this.state.activity[0].source = "live";
        this.changed();
      }
      command(action, args = {}) {
        this.top.award(this.state, this.profiles);
        const s = this.state, locked = ["running", "paused"].includes(s.phase), no = (reason) => ({ ok: false, reason });
        let result = { ok: true };
        switch (action) {
          case "import-settings":
            if (!this.fresh) return no("Kay\u0131tl\u0131 ayarlar zaten mevcut.");
            if (args.saved?.schema === 1) {
              const saved = args.saved.frameLayout === 2 ? args.saved : { ...args.saved, slots: [null, null, null, null] };
              for (const p of profiles) if (saved.slots?.includes(p.id)) this.profiles.set(p.id, { ...p, source: "demo" });
              const mode = this.state.scoringMode, gifts = this.state.slotGifts;
              this.state = restore(saved, [...this.profiles.values()], catalog);
              this.state.scoringMode = mode;
              this.state.slotGifts = gifts;
            }
            break;
          case "examples":
            if (!this.offline) return no("Test kat\u0131l\u0131mc\u0131lar\u0131 normal oturumda kapal\u0131.");
            if (locked) return no("\xD6nce turu bitir.");
            for (const [i, p] of profiles.entries()) this.profiles.set(p.id, interaction({ ...p, source: "demo" }, i < 4 ? "chat" : "like", i < 4 ? { comment: "Merhaba" } : { likeCount: 5 }, i + 1));
            this.source = "demo";
            break;
          case "source":
            if (args.value === "demo" && !this.offline) return no("Test g\xF6r\xFCn\xFCm\xFC normal oturumda kapal\u0131.");
            this.source = args.value === "demo" ? "demo" : "live";
            break;
          case "portraits":
            for (const id of (Array.isArray(args.ids) ? args.ids : []).slice(0, 12)) if (this.profiles.has(id) && Date.now() - (this.profiles.get(id).pickerCheckedAt || 0) > 5e3) {
              const p = this.profiles.get(id);
              p.pickerCheckedAt = Date.now();
              p.imageCheckedAt = 0;
              this.warmPortrait(id, true);
            }
            break;
          case "assign":
            if (!this.profiles.has(args.id)) return no("Bu profil listede yok.");
            if (!assign(s, Number(args.slot), args.id)) return no("Tur s\u0131ras\u0131nda profil de\u011Fi\u015Ftirilemez.");
            this.warmPortrait(args.id, true);
            break;
          case "unassign":
            if (!unassign(s, Number(args.slot))) return no("Tur s\u0131ras\u0131nda profil kald\u0131r\u0131lamaz.");
            break;
          case "mode":
            if (!setMode(s, args.mode)) return no("Tur s\u0131ras\u0131nda mod de\u011Fi\u015Ftirilemez.");
            break;
          case "frame-style":
            if (!frameStyles.some((frame) => frame.id === args.id)) return no("Ge\xE7erli bir \xE7er\xE7eve se\xE7.");
            s.frameStyle = args.id;
            s.revision++;
            break;
          case "duration":
            if (locked) return no("Tur s\u0131ras\u0131nda s\xFCre de\u011Fi\u015Ftirilemez.");
            s.duration = Math.max(10, Math.min(3600, Math.trunc(Number.isFinite(Number(args.seconds)) ? Number(args.seconds) : 120)));
            if (s.phase === "idle") {
              if (giftCountMode(s)) resetTimer(s);
              else reset(s);
            }
            break;
          case "remaining-time":
            if (tick(s)) this.changed();
            if (!["running", "paused"].includes(s.phase)) return no("Ba\u015Flat\u0131lm\u0131\u015F bir tur yok.");
            s.remainingMs = Math.max(1, Math.min(3600, Math.trunc(Number(args.seconds) || 1))) * 1e3;
            if (s.phase === "running") s.endsAt = Date.now() + s.remainingMs;
            s.revision++;
            break;
          case "pause":
            if (!locked) return no("Ba\u015Flat\u0131lm\u0131\u015F bir tur yok.");
            pause(s);
            break;
          case "sound":
            this.settings.soundEnabled = args.enabled !== false;
            this.settings.soundVolume = Math.max(0, Math.min(1, Number.isFinite(Number(args.volume)) ? Number(args.volume) : 0.75));
            break;
          case "gift-feedback":
            this.settings.giftSoundEnabled = args.enabled !== false;
            this.settings.giftVolume = Math.max(0, Math.min(1, Number.isFinite(Number(args.volume)) ? Number(args.volume) : 0.4));
            this.settings.giftBubbles = args.bubbles !== false;
            break;
          case "shortcut":
            this.settings.shortcutEnabled = args.enabled !== false;
            if (["KeyP", "Space", "F8"].includes(args.key)) this.settings.shortcut = args.key;
            break;
          case "restore-portrait": {
            const person = this.profiles.get(args.id);
            if (!person || !s.slots.includes(args.id)) return no("Profil se\xE7ili de\u011Fil.");
            if (person.photoOverride) {
              const original = person.originalImage || "";
              person.image = /^\.\/tikmng\/media\/file\/[a-f0-9-]{36}$/.test(original) || /^assets\/photos\/\d+\.(png|jpg|webp)$/.test(original) ? original : "";
              person.photoOverride = false;
              person.imageRank = 0;
              const size = this.portraits.info(person.image);
              person.imageWidth = size.width;
              person.imageHeight = size.height;
              delete person.originalImage;
              void this.upgradePortrait(args.id);
            }
            break;
          }
          case "toggle":
            if (locked) pause(s);
            else if (s.phase === "finished") nextRound(s);
            else result = start(s);
            break;
          case "timer-reset":
            resetTimer(s);
            break;
          case "scoring-mode":
            if (locked) return no("\xD6nce turu bitir.");
            if (!["normal", "gift-count"].includes(args.mode)) return no("Ge\xE7erli bir say\u0131m modu se\xE7.");
            if (s.scoringMode !== args.mode) {
              s.scoringMode = args.mode;
              reset(s);
            }
            break;
          case "gift-settings":
            if (args.activate === true && !giftCountMode(s) && s.phase !== "idle") return no("Hediye adedi modunu a\xE7madan \xF6nce yeni turu haz\u0131rla.");
            result = configureGifts(s, args.giftIds, catalog);
            if (result.ok && args.activate === true && !giftCountMode(s)) {
              s.scoringMode = "gift-count";
              reset(s);
            }
            break;
          case "reset":
            reset(s);
            break;
          case "finish":
            finish(s);
            break;
          case "vote":
            if (!this.offline) return no("Test eylemleri normal oturumda kapal\u0131.");
            s.testRound = true;
            result = vote(s, { ...args, user: clean(args.user), id: args.id || import_node_crypto2.default.randomUUID() });
            if (result.ok) s.activity[0].source = "test";
            break;
          case "gift": {
            if (!this.offline) return no("Test eylemleri normal oturumda kapal\u0131.");
            s.testRound = true;
            const gift2 = catalog.find((g) => g.id === String(args.giftId));
            if (!gift2) return no("Hediye katalogda yok.");
            const event = { ...args, user: clean(args.user), id: args.id || import_node_crypto2.default.randomUUID(), coinValue: gift2.coins, giftName: gift2.name };
            result = gift(s, event);
            if (result.ok) {
              s.activity[0].source = "test";
              this.giftReceipt(event, result, "test:" + event.id);
            }
            break;
          }
          case "like":
            if (!this.offline) return no("Test eylemleri normal oturumda kapal\u0131.");
            s.testRound = true;
            result = like(s, { ...args, user: clean(args.user), id: args.id || import_node_crypto2.default.randomUUID() }, this.engagement());
            break;
          case "like-settings": {
            const threshold = Number(args.likesPerFps), reward = Number(args.fpsPerReward);
            if (!Number.isInteger(threshold) || threshold < 1 || threshold > 1e6 || !Number.isInteger(reward) || reward < 1 || reward > 1e6) return no("Be\u011Feni ve FPS de\u011Ferleri 1\u20131.000.000 aras\u0131nda olmal\u0131.");
            this.settings.likesPerFps = threshold;
            this.settings.fpsPerReward = reward;
            s.likeRemainders = /* @__PURE__ */ Object.create(null);
            break;
          }
          case "top-add": {
            const profile = this.profiles.get(args.id) || this.top.rows.get(args.id);
            if (!this.top.add(profile)) return no("Ge\xE7erli bir kat\u0131l\u0131mc\u0131 se\xE7.");
            break;
          }
          case "top-remove":
            if (!this.top.rows.delete(args.id)) return no("Bu ki\u015Fi Top listesinde yok.");
            break;
          case "top-reset":
            this.top.rows.clear();
            break;
          case "top-limit":
            if (!Number.isInteger(Number(args.limit)) || Number(args.limit) < 1 || Number(args.limit) > 100) return no("G\xF6sterilecek ki\u015Fi say\u0131s\u0131 1\u2013100 aras\u0131nda olmal\u0131.");
            this.top.limit = Number(args.limit);
            break;
          case "connect": {
            const username = clean(args.username);
            if (!validUsername(username)) return no("Ge\xE7erli bir TikTok kullan\u0131c\u0131 ad\u0131 gir.");
            if (locked && this.liveStatus.username && username !== clean(this.liveStatus.username)) return no("Yay\u0131nc\u0131y\u0131 de\u011Fi\u015Ftirmeden \xF6nce turu bitir.");
            this.source = "live";
            this.settings.lastUsername = username;
            if (!(["connected", "connecting"].includes(this.liveStatus.status) && username === clean(this.liveStatus.username))) void this.live.start(username);
            break;
          }
          case "disconnect":
            this.live.stop();
            if (s.phase === "running") pause(s);
            break;
          case "prepare-widget":
            if (!this.overlay) return no("HTTPS ba\u011Flant\u0131s\u0131 bu test oturumunda kapal\u0131.");
            this.overlay.start(this.channel());
            break;
          default:
            return no("Ge\xE7ersiz i\u015Flem.");
        }
        if (result.ok) this.changed();
        return result;
      }
      tick() {
        if (tick(this.state)) this.changed();
        if (!this.offline) for (const id of /* @__PURE__ */ new Set([...this.state.slots.slice(0, this.state.mode), ...this.top.snapshot().rows.slice(0, this.top.limit).map((row) => row.id)])) {
          let p = this.profiles.get(id);
          const row = this.top.rows.get(id);
          if (!p && row) {
            p = { id, name: row.name, image: row.image, source: "live" };
            this.profiles.set(id, p);
          }
          if (p?.source === "live" && !p.photoOverride && (this.resolvePortrait || Math.min(p.imageWidth || 0, p.imageHeight || 0) < 512) && (this.portraitRetry.get(id) || 0) <= Date.now()) this.warmPortrait(id, true);
        }
      }
      close() {
        if (this.state.phase === "running") pause(this.state);
        this.live.close();
        this.overlay?.close();
        clearTimeout(this.notifyTimer);
        this.flush();
        this.closed = true;
        clearTimeout(this.saveTimer);
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/common/unicode.js
function isSurrogate(cp) {
  return cp >= 55296 && cp <= 57343;
}
function isSurrogatePair(cp) {
  return cp >= 56320 && cp <= 57343;
}
function getSurrogatePairCodePoint(cp1, cp2) {
  return (cp1 - 55296) * 1024 + 9216 + cp2;
}
function isControlCodePoint(cp) {
  return cp !== 32 && cp !== 10 && cp !== 13 && cp !== 9 && cp !== 12 && cp >= 1 && cp <= 31 || cp >= 127 && cp <= 159;
}
function isUndefinedCodePoint(cp) {
  return cp >= 64976 && cp <= 65007 || UNDEFINED_CODE_POINTS.has(cp);
}
var UNDEFINED_CODE_POINTS, REPLACEMENT_CHARACTER, CODE_POINTS, SEQUENCES;
var init_unicode = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/common/unicode.js"() {
    UNDEFINED_CODE_POINTS = /* @__PURE__ */ new Set([
      65534,
      65535,
      131070,
      131071,
      196606,
      196607,
      262142,
      262143,
      327678,
      327679,
      393214,
      393215,
      458750,
      458751,
      524286,
      524287,
      589822,
      589823,
      655358,
      655359,
      720894,
      720895,
      786430,
      786431,
      851966,
      851967,
      917502,
      917503,
      983038,
      983039,
      1048574,
      1048575,
      1114110,
      1114111
    ]);
    REPLACEMENT_CHARACTER = "\uFFFD";
    (function(CODE_POINTS2) {
      CODE_POINTS2[CODE_POINTS2["EOF"] = -1] = "EOF";
      CODE_POINTS2[CODE_POINTS2["NULL"] = 0] = "NULL";
      CODE_POINTS2[CODE_POINTS2["TABULATION"] = 9] = "TABULATION";
      CODE_POINTS2[CODE_POINTS2["CARRIAGE_RETURN"] = 13] = "CARRIAGE_RETURN";
      CODE_POINTS2[CODE_POINTS2["LINE_FEED"] = 10] = "LINE_FEED";
      CODE_POINTS2[CODE_POINTS2["FORM_FEED"] = 12] = "FORM_FEED";
      CODE_POINTS2[CODE_POINTS2["SPACE"] = 32] = "SPACE";
      CODE_POINTS2[CODE_POINTS2["EXCLAMATION_MARK"] = 33] = "EXCLAMATION_MARK";
      CODE_POINTS2[CODE_POINTS2["QUOTATION_MARK"] = 34] = "QUOTATION_MARK";
      CODE_POINTS2[CODE_POINTS2["AMPERSAND"] = 38] = "AMPERSAND";
      CODE_POINTS2[CODE_POINTS2["APOSTROPHE"] = 39] = "APOSTROPHE";
      CODE_POINTS2[CODE_POINTS2["HYPHEN_MINUS"] = 45] = "HYPHEN_MINUS";
      CODE_POINTS2[CODE_POINTS2["SOLIDUS"] = 47] = "SOLIDUS";
      CODE_POINTS2[CODE_POINTS2["DIGIT_0"] = 48] = "DIGIT_0";
      CODE_POINTS2[CODE_POINTS2["DIGIT_9"] = 57] = "DIGIT_9";
      CODE_POINTS2[CODE_POINTS2["SEMICOLON"] = 59] = "SEMICOLON";
      CODE_POINTS2[CODE_POINTS2["LESS_THAN_SIGN"] = 60] = "LESS_THAN_SIGN";
      CODE_POINTS2[CODE_POINTS2["EQUALS_SIGN"] = 61] = "EQUALS_SIGN";
      CODE_POINTS2[CODE_POINTS2["GREATER_THAN_SIGN"] = 62] = "GREATER_THAN_SIGN";
      CODE_POINTS2[CODE_POINTS2["QUESTION_MARK"] = 63] = "QUESTION_MARK";
      CODE_POINTS2[CODE_POINTS2["LATIN_CAPITAL_A"] = 65] = "LATIN_CAPITAL_A";
      CODE_POINTS2[CODE_POINTS2["LATIN_CAPITAL_Z"] = 90] = "LATIN_CAPITAL_Z";
      CODE_POINTS2[CODE_POINTS2["RIGHT_SQUARE_BRACKET"] = 93] = "RIGHT_SQUARE_BRACKET";
      CODE_POINTS2[CODE_POINTS2["GRAVE_ACCENT"] = 96] = "GRAVE_ACCENT";
      CODE_POINTS2[CODE_POINTS2["LATIN_SMALL_A"] = 97] = "LATIN_SMALL_A";
      CODE_POINTS2[CODE_POINTS2["LATIN_SMALL_Z"] = 122] = "LATIN_SMALL_Z";
    })(CODE_POINTS || (CODE_POINTS = {}));
    SEQUENCES = {
      DASH_DASH: "--",
      CDATA_START: "[CDATA[",
      DOCTYPE: "doctype",
      SCRIPT: "script",
      PUBLIC: "public",
      SYSTEM: "system"
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/common/error-codes.js
var ERR;
var init_error_codes = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/common/error-codes.js"() {
    (function(ERR2) {
      ERR2["controlCharacterInInputStream"] = "control-character-in-input-stream";
      ERR2["noncharacterInInputStream"] = "noncharacter-in-input-stream";
      ERR2["surrogateInInputStream"] = "surrogate-in-input-stream";
      ERR2["nonVoidHtmlElementStartTagWithTrailingSolidus"] = "non-void-html-element-start-tag-with-trailing-solidus";
      ERR2["endTagWithAttributes"] = "end-tag-with-attributes";
      ERR2["endTagWithTrailingSolidus"] = "end-tag-with-trailing-solidus";
      ERR2["unexpectedSolidusInTag"] = "unexpected-solidus-in-tag";
      ERR2["unexpectedNullCharacter"] = "unexpected-null-character";
      ERR2["unexpectedQuestionMarkInsteadOfTagName"] = "unexpected-question-mark-instead-of-tag-name";
      ERR2["invalidFirstCharacterOfTagName"] = "invalid-first-character-of-tag-name";
      ERR2["unexpectedEqualsSignBeforeAttributeName"] = "unexpected-equals-sign-before-attribute-name";
      ERR2["missingEndTagName"] = "missing-end-tag-name";
      ERR2["unexpectedCharacterInAttributeName"] = "unexpected-character-in-attribute-name";
      ERR2["unknownNamedCharacterReference"] = "unknown-named-character-reference";
      ERR2["missingSemicolonAfterCharacterReference"] = "missing-semicolon-after-character-reference";
      ERR2["unexpectedCharacterAfterDoctypeSystemIdentifier"] = "unexpected-character-after-doctype-system-identifier";
      ERR2["unexpectedCharacterInUnquotedAttributeValue"] = "unexpected-character-in-unquoted-attribute-value";
      ERR2["eofBeforeTagName"] = "eof-before-tag-name";
      ERR2["eofInTag"] = "eof-in-tag";
      ERR2["missingAttributeValue"] = "missing-attribute-value";
      ERR2["missingWhitespaceBetweenAttributes"] = "missing-whitespace-between-attributes";
      ERR2["missingWhitespaceAfterDoctypePublicKeyword"] = "missing-whitespace-after-doctype-public-keyword";
      ERR2["missingWhitespaceBetweenDoctypePublicAndSystemIdentifiers"] = "missing-whitespace-between-doctype-public-and-system-identifiers";
      ERR2["missingWhitespaceAfterDoctypeSystemKeyword"] = "missing-whitespace-after-doctype-system-keyword";
      ERR2["missingQuoteBeforeDoctypePublicIdentifier"] = "missing-quote-before-doctype-public-identifier";
      ERR2["missingQuoteBeforeDoctypeSystemIdentifier"] = "missing-quote-before-doctype-system-identifier";
      ERR2["missingDoctypePublicIdentifier"] = "missing-doctype-public-identifier";
      ERR2["missingDoctypeSystemIdentifier"] = "missing-doctype-system-identifier";
      ERR2["abruptDoctypePublicIdentifier"] = "abrupt-doctype-public-identifier";
      ERR2["abruptDoctypeSystemIdentifier"] = "abrupt-doctype-system-identifier";
      ERR2["cdataInHtmlContent"] = "cdata-in-html-content";
      ERR2["incorrectlyOpenedComment"] = "incorrectly-opened-comment";
      ERR2["eofInScriptHtmlCommentLikeText"] = "eof-in-script-html-comment-like-text";
      ERR2["eofInDoctype"] = "eof-in-doctype";
      ERR2["nestedComment"] = "nested-comment";
      ERR2["abruptClosingOfEmptyComment"] = "abrupt-closing-of-empty-comment";
      ERR2["eofInComment"] = "eof-in-comment";
      ERR2["incorrectlyClosedComment"] = "incorrectly-closed-comment";
      ERR2["eofInCdata"] = "eof-in-cdata";
      ERR2["absenceOfDigitsInNumericCharacterReference"] = "absence-of-digits-in-numeric-character-reference";
      ERR2["nullCharacterReference"] = "null-character-reference";
      ERR2["surrogateCharacterReference"] = "surrogate-character-reference";
      ERR2["characterReferenceOutsideUnicodeRange"] = "character-reference-outside-unicode-range";
      ERR2["controlCharacterReference"] = "control-character-reference";
      ERR2["noncharacterCharacterReference"] = "noncharacter-character-reference";
      ERR2["missingWhitespaceBeforeDoctypeName"] = "missing-whitespace-before-doctype-name";
      ERR2["missingDoctypeName"] = "missing-doctype-name";
      ERR2["invalidCharacterSequenceAfterDoctypeName"] = "invalid-character-sequence-after-doctype-name";
      ERR2["duplicateAttribute"] = "duplicate-attribute";
      ERR2["nonConformingDoctype"] = "non-conforming-doctype";
      ERR2["missingDoctype"] = "missing-doctype";
      ERR2["misplacedDoctype"] = "misplaced-doctype";
      ERR2["endTagWithoutMatchingOpenElement"] = "end-tag-without-matching-open-element";
      ERR2["closingOfElementWithOpenChildElements"] = "closing-of-element-with-open-child-elements";
      ERR2["disallowedContentInNoscriptInHead"] = "disallowed-content-in-noscript-in-head";
      ERR2["openElementsLeftAfterEof"] = "open-elements-left-after-eof";
      ERR2["abandonedHeadElementChild"] = "abandoned-head-element-child";
      ERR2["misplacedStartTagForHeadElement"] = "misplaced-start-tag-for-head-element";
      ERR2["nestedNoscriptInHead"] = "nested-noscript-in-head";
      ERR2["eofInElementThatCanContainOnlyText"] = "eof-in-element-that-can-contain-only-text";
    })(ERR || (ERR = {}));
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/tokenizer/preprocessor.js
var DEFAULT_BUFFER_WATERLINE, Preprocessor;
var init_preprocessor = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/tokenizer/preprocessor.js"() {
    init_unicode();
    init_error_codes();
    DEFAULT_BUFFER_WATERLINE = 1 << 16;
    Preprocessor = class {
      constructor(handler) {
        this.handler = handler;
        this.html = "";
        this.pos = -1;
        this.lastGapPos = -2;
        this.gapStack = [];
        this.skipNextNewLine = false;
        this.lastChunkWritten = false;
        this.endOfChunkHit = false;
        this.bufferWaterline = DEFAULT_BUFFER_WATERLINE;
        this.isEol = false;
        this.lineStartPos = 0;
        this.droppedBufferSize = 0;
        this.line = 1;
        this.lastErrOffset = -1;
      }
      /** The column on the current line. If we just saw a gap (eg. a surrogate pair), return the index before. */
      get col() {
        return this.pos - this.lineStartPos + Number(this.lastGapPos !== this.pos);
      }
      get offset() {
        return this.droppedBufferSize + this.pos;
      }
      getError(code, cpOffset) {
        const { line, col, offset } = this;
        const startCol = col + cpOffset;
        const startOffset = offset + cpOffset;
        return {
          code,
          startLine: line,
          endLine: line,
          startCol,
          endCol: startCol,
          startOffset,
          endOffset: startOffset
        };
      }
      _err(code) {
        if (this.handler.onParseError && this.lastErrOffset !== this.offset) {
          this.lastErrOffset = this.offset;
          this.handler.onParseError(this.getError(code, 0));
        }
      }
      _addGap() {
        this.gapStack.push(this.lastGapPos);
        this.lastGapPos = this.pos;
      }
      _processSurrogate(cp) {
        if (this.pos !== this.html.length - 1) {
          const nextCp = this.html.charCodeAt(this.pos + 1);
          if (isSurrogatePair(nextCp)) {
            this.pos++;
            this._addGap();
            return getSurrogatePairCodePoint(cp, nextCp);
          }
        } else if (!this.lastChunkWritten) {
          this.endOfChunkHit = true;
          return CODE_POINTS.EOF;
        }
        this._err(ERR.surrogateInInputStream);
        return cp;
      }
      willDropParsedChunk() {
        return this.pos > this.bufferWaterline;
      }
      dropParsedChunk() {
        if (this.willDropParsedChunk()) {
          this.html = this.html.substring(this.pos);
          this.lineStartPos -= this.pos;
          this.droppedBufferSize += this.pos;
          this.pos = 0;
          this.lastGapPos = -2;
          this.gapStack.length = 0;
        }
      }
      write(chunk, isLastChunk) {
        if (this.html.length > 0) {
          this.html += chunk;
        } else {
          this.html = chunk;
        }
        this.endOfChunkHit = false;
        this.lastChunkWritten = isLastChunk;
      }
      insertHtmlAtCurrentPos(chunk) {
        this.html = this.html.substring(0, this.pos + 1) + chunk + this.html.substring(this.pos + 1);
        this.endOfChunkHit = false;
      }
      startsWith(pattern, caseSensitive) {
        if (this.pos + pattern.length > this.html.length) {
          this.endOfChunkHit = !this.lastChunkWritten;
          return false;
        }
        if (caseSensitive) {
          return this.html.startsWith(pattern, this.pos);
        }
        for (let i = 0; i < pattern.length; i++) {
          const cp = this.html.charCodeAt(this.pos + i) | 32;
          if (cp !== pattern.charCodeAt(i)) {
            return false;
          }
        }
        return true;
      }
      peek(offset) {
        const pos = this.pos + offset;
        if (pos >= this.html.length) {
          this.endOfChunkHit = !this.lastChunkWritten;
          return CODE_POINTS.EOF;
        }
        const code = this.html.charCodeAt(pos);
        return code === CODE_POINTS.CARRIAGE_RETURN ? CODE_POINTS.LINE_FEED : code;
      }
      advance() {
        this.pos++;
        if (this.isEol) {
          this.isEol = false;
          this.line++;
          this.lineStartPos = this.pos;
        }
        if (this.pos >= this.html.length) {
          this.endOfChunkHit = !this.lastChunkWritten;
          return CODE_POINTS.EOF;
        }
        let cp = this.html.charCodeAt(this.pos);
        if (cp === CODE_POINTS.CARRIAGE_RETURN) {
          this.isEol = true;
          this.skipNextNewLine = true;
          return CODE_POINTS.LINE_FEED;
        }
        if (cp === CODE_POINTS.LINE_FEED) {
          this.isEol = true;
          if (this.skipNextNewLine) {
            this.line--;
            this.skipNextNewLine = false;
            this._addGap();
            return this.advance();
          }
        }
        this.skipNextNewLine = false;
        if (isSurrogate(cp)) {
          cp = this._processSurrogate(cp);
        }
        const isCommonValidRange = this.handler.onParseError === null || cp > 31 && cp < 127 || cp === CODE_POINTS.LINE_FEED || cp === CODE_POINTS.CARRIAGE_RETURN || cp > 159 && cp < 64976;
        if (!isCommonValidRange) {
          this._checkForProblematicCharacters(cp);
        }
        return cp;
      }
      _checkForProblematicCharacters(cp) {
        if (isControlCodePoint(cp)) {
          this._err(ERR.controlCharacterInInputStream);
        } else if (isUndefinedCodePoint(cp)) {
          this._err(ERR.noncharacterInInputStream);
        }
      }
      retreat(count2) {
        this.pos -= count2;
        while (this.pos < this.lastGapPos) {
          this.lastGapPos = this.gapStack.pop();
          this.pos--;
        }
        this.isEol = false;
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/common/token.js
var token_exports = {};
__export(token_exports, {
  TokenType: () => TokenType,
  getTokenAttr: () => getTokenAttr
});
function getTokenAttr(token, attrName) {
  for (let i = token.attrs.length - 1; i >= 0; i--) {
    if (token.attrs[i].name === attrName) {
      return token.attrs[i].value;
    }
  }
  return null;
}
var TokenType;
var init_token = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/common/token.js"() {
    (function(TokenType2) {
      TokenType2[TokenType2["CHARACTER"] = 0] = "CHARACTER";
      TokenType2[TokenType2["NULL_CHARACTER"] = 1] = "NULL_CHARACTER";
      TokenType2[TokenType2["WHITESPACE_CHARACTER"] = 2] = "WHITESPACE_CHARACTER";
      TokenType2[TokenType2["START_TAG"] = 3] = "START_TAG";
      TokenType2[TokenType2["END_TAG"] = 4] = "END_TAG";
      TokenType2[TokenType2["COMMENT"] = 5] = "COMMENT";
      TokenType2[TokenType2["DOCTYPE"] = 6] = "DOCTYPE";
      TokenType2[TokenType2["EOF"] = 7] = "EOF";
      TokenType2[TokenType2["HIBERNATION"] = 8] = "HIBERNATION";
    })(TokenType || (TokenType = {}));
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/entities/dist/decode-codepoint.js
function isInvalidCodePoint(codePoint) {
  return codePoint === 0 || codePoint >= 55296 && codePoint <= 57343 || codePoint > 1114111;
}
function replaceCodePoint(codePoint) {
  if (isInvalidCodePoint(codePoint)) {
    return 65533;
  }
  if (codePoint >= 128 && codePoint <= 159) {
    return c1[codePoint - 128] || codePoint;
  }
  return codePoint;
}
function replaceCodePointXML(codePoint) {
  return isInvalidCodePoint(codePoint) ? 65533 : codePoint;
}
var c1;
var init_decode_codepoint = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/entities/dist/decode-codepoint.js"() {
    c1 = [
      8364,
      0,
      8218,
      402,
      8222,
      8230,
      8224,
      8225,
      710,
      8240,
      352,
      8249,
      338,
      0,
      381,
      0,
      0,
      8216,
      8217,
      8220,
      8221,
      8226,
      8211,
      8212,
      732,
      8482,
      353,
      8250,
      339,
      0,
      382,
      376
    ];
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/entities/dist/internal/decode-shared.js
function decodeTrieDict(input, resultLength, atomCount, dict1AtomCount, ngramCount, dictSize) {
  const base = 91;
  const inputLength = input.length;
  const twoCharBias = dictSize * (base - 1);
  let pos = 0;
  const readSlotCode = () => {
    const c12 = BASE91_INVERSE[input.charCodeAt(pos++)];
    return c12 < dictSize ? c12 : c12 * base - twoCharBias + BASE91_INVERSE[input.charCodeAt(pos++)];
  };
  const dict2AtomCount = atomCount - dict1AtomCount;
  const slotCount = atomCount + ngramCount;
  const single = new Int32Array(slotCount);
  single.fill(-1, dict1AtomCount, dictSize);
  single.fill(-1, dictSize + dict2AtomCount, slotCount);
  const start2 = new Int32Array(slotCount);
  const length = new Int32Array(slotCount);
  function decodeDelta(count2, off) {
    let previous = 0;
    let slot = off;
    const end = off + count2;
    while (slot < end) {
      const code = BASE91_INVERSE[input.charCodeAt(pos++)];
      if (code < 89) {
        previous += code;
        single[slot++] = previous;
      } else if (code === 89) {
        let runLength = BASE91_INVERSE[input.charCodeAt(pos++)] + 2;
        while (runLength--)
          single[slot++] = ++previous;
      } else {
        const next = BASE91_INVERSE[input.charCodeAt(pos++)];
        previous += 89 + // eslint-disable-next-line unicorn/prefer-minimal-ternary -- branches read a different number of side-effecting input bytes
        (next < 90 ? next * base + BASE91_INVERSE[input.charCodeAt(pos++)] : BASE91_INVERSE[input.charCodeAt(pos++)] * 8281 + BASE91_INVERSE[input.charCodeAt(pos++)] * base + BASE91_INVERSE[input.charCodeAt(pos++)]);
        single[slot++] = previous;
      }
    }
  }
  decodeDelta(dict1AtomCount, 0);
  decodeDelta(dict2AtomCount, dictSize);
  const references = new Int32Array(ngramCount * 2);
  let poolSize = 0;
  let ngramIndex = 0;
  function readNgramReferences(count2, startSlot) {
    for (let index = 0; index < count2; index++) {
      const slot = startSlot + index;
      const a = readSlotCode();
      const b = readSlotCode();
      references[ngramIndex * 2] = a;
      references[ngramIndex * 2 + 1] = b;
      ngramIndex += 1;
      start2[slot] = poolSize;
      const entryLength = (single[a] < 0 ? length[a] : 1) + (single[b] < 0 ? length[b] : 1);
      length[slot] = entryLength;
      poolSize += entryLength;
    }
  }
  readNgramReferences(ngramCount - dictSize + dict1AtomCount, dictSize + dict2AtomCount);
  readNgramReferences(dictSize - dict1AtomCount, dict1AtomCount);
  const pool = new Uint16Array(poolSize);
  let write = 0;
  for (let index = 0; index < ngramIndex; index++) {
    for (let half = 0; half < 2; half++) {
      const source = references[index * 2 + half];
      const value = single[source];
      if (value < 0) {
        let read = start2[source];
        const readEnd = read + length[source];
        while (read < readEnd)
          pool[write++] = pool[read++];
      } else {
        pool[write++] = value;
      }
    }
  }
  const out = new Uint16Array(resultLength);
  let outIndex = 0;
  while (pos < inputLength) {
    let slot = BASE91_INVERSE[input.charCodeAt(pos++)];
    if (slot >= dictSize) {
      slot = slot * base - twoCharBias + BASE91_INVERSE[input.charCodeAt(pos++)];
    }
    const value = single[slot];
    if (value < 0) {
      let read = start2[slot];
      const readEnd = read + length[slot];
      while (read < readEnd)
        out[outIndex++] = pool[read++];
    } else {
      out[outIndex++] = value;
    }
  }
  return out;
}
var BASE91_INVERSE;
var init_decode_shared = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/entities/dist/internal/decode-shared.js"() {
    BASE91_INVERSE = /* @__PURE__ */ (() => {
      const table = new Uint8Array(127);
      let code = 0;
      for (let char = 33; char <= 126; char++) {
        if (char !== 34 && char !== 36 && char !== 92) {
          table[char] = code++;
        }
      }
      return table;
    })();
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/entities/dist/generated/decode-data-html.js
var htmlDecodeTree;
var init_decode_data_html = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/entities/dist/generated/decode-data-html.js"() {
    init_decode_shared();
    htmlDecodeTree = /* @__PURE__ */ decodeTrieDict("!}.&u%}'&}*'~!6*)%&,~!J~!J~%L~y<~!R,~~%Lu~~#GD~~#|)1#%}^%}2%+#.##%##%}&%##%'#%##&%#%#'%#&#%#&#'#%%#&#%##%#)%''%&%#%#'%#%%#%%}%%%#%#&(23#%%#&-%0%('1#(##%#'##+%'*.:1}#%#6-+(%'%%#%%%}#L'2351&('%}&/N'(0(/*-%(%%}#'+&T%7.2}#&%&#%#36/5##%&%%#&#%%#))2%%##%&&'0~!#*+&'%1~!%).'3q?&%'1~!.##%6(~!+%%%(Gw'rT~!E#<nA%#jZ~!H%(~!42##~!*31&~!G%U~#)5~#`3~!J~!Z~%]~%Y~%C~!q~!u~#kz~%#~!6'~!D~!U~!?~#T~!c%~!G#'~%7|~!G~!J~!G&~#pb~(Df}#%}*&}#%##%##%##&#-}&'#'&%#.++}%mI,#,@&(}*%}*'%&##&#%##%}&0}#.},U},%}+%}&%}#%##&}B%(}(%}+%)})%##%#&}&%##%&}<%}>%#%&}*%}(%}9%}/%})%}*%}*%}?&}&%}3%}&*#%})%#%#)}#&#-#+*%E%%'%'#%}#*V##&##I}#&&##%&%#&&Qf%%))w/0+&%#(#.%-''''++++7}>%4'',##1,#%#&%##&#'##&#*#9)%&%}#*}%,#+P(%A&%#'&##wSD',9E00#y#@}(+}&%&>~!#~!X}#*}(&&}(&}(,%}%&#+&}#&}I%#%}%)#(},'%#*}4%%#%}(''}#/##(##),%-##%%)#&}(.}&%#&}%%}*&#%},&&}&%}#%*'#%})%}D&}&%}-&}6&#&}-,%}#%})-(~+`~,=?~I9'9%~!,#%})%})%}@%}?%}(~!?~#<~#pP~#BG~#=1#%K+~#?#~%;)~#A~#mF1~#A'~'X%'~#lR~#N~'N~#r~#m#-~#i'?%#'%~#B%##%,%#~#_%#0%~#]732~,w~2+#:&#%&'0%&>%}#>##F+)#%&&#(+_}4&}-%}(&}@&}O7Fdf0@+/v4}&WU##&/0#&'('B#%}.%}'+#%}#%%&#&%#%##+#&#)#6#'#.},%}c%},%#%##%&#&%#&~#>'*-.%##%##%}#%%}%'~#)D1}#%*&~#_%%'(~#S2%'.}#~#=##*'*-%}&'%'##&&~'E%.#&~#M4}%%##&'%#~#O1##%&#'+~#<B%##%%'%+~#;#@%}#&%#&&%#(~#H1}'%'##&&~#?A}&'~#D#%32}'&&&&~#[}'(#%}'~#;C})&}%%#%~#=&%,3}%'(#%%~#^'#&&)#%'~#Y%-~#d-%'~#^%%&#&&&}#~#b~2t*&'~&(~&@~0%~e~3}%*''0})&}+~!9##-}#%-hD*)1fC#%/&/fB#40~!+#)*4~!+~!K'&:~!/*7~!.#~!H~!L':~%x&~!H#~!*~%1~!I#~!+A~#p'~!F~~#-#~,,(~.Z~!V~%;'B'mq-W~!N~%I%#&&#&}#%},%%}'%}+X#%}#&}(%}'%}<%}#%}%%'}'%}:~![)9@~%>~#UA%-%##&~!C%~!-.9:~!1~!-^2/:a~!y,D*J#-5)/4~%23,~#G~!L1~!0X3`~!2+~!!0-~&E~!W~!o,>Y&]~%cZx_&~#O*9#A#'#+I'%#)~!0B*-5A+-((F&*M#)(-7-5+'-3a5Vi~!Y~!?+[)%3),ERHm~!+:D,VG.+)?fB%%*(%)'(#&80%1'8`K8?`+'Z#&O&'H5#*9)A%%5&3))0%39+.*7#()&&*=4@**L)<'_&*+..;(#*+)./&0#3)%')-8(4ixD(&.}%,('aI:,)%,k2231T)I'#/-W7,/'Q#.'Y24+h')37</31&83##&0#),H(?'&?/1##%#&&#%''-%&&&#(&''&#.-'%#%%(,')*'&#&#'##%(%(#%('#&##%%%%('%#%#%%#%#&%##h>w+v<ayvyvcg.uuhKr}g/v|g>u9i[~>g5uI~=RvdwEg;v/g;uk!!TTSx]@RT!U!#!@VBRUU!'UTe-d0c`e&gSdicedFcrdTaqb.kYcAohdYd@a3e+d}dMdtd.aJ#bqcK`dle/e.e'dwdPdodddjbEb}ogd^ofdpduc6j?l%d{drdqc)d7bacOdQ%T#Y)X.sR[yH>6Vyv3[xwLu>vo'!*.[yBacahoj>6Rew3[xqdZa#!a&#^(X-[yG>6Vyu3[xvg3sEr|g.u/Ri9db0T#^(Xa)!-[y;>6Vylg4wKs{JwNZt3@3r=c4Z([xlg;wKt!cpq's@v7A'*a(a+!-a#[y<3Dt?3Dt'>6Vym3[xmg9rxsNJwLZt4~?r?db1T#`-!(Xa,!0[yS>6Vz%NuQs.g4wKtnJwNZtS@3r>c4Z([y%g;wKtrdga8!a(!#&T*Y-Xa#!a0<or[yc3Dtq>6Vz43[y3JwNZtf@3s!Ju}!%Dti:pm3c_%X#tjB5pkd6q!r]u?voC'*-a.a2!0a&a+[yI3DtI3Ds~3DtH>6Vyw3[xx;:s#~<5pKJwNZtE@3r~d`a)!a2T#a.(!+U.X1[yT3Dt`3Dtv>6Vz&3[y&g9rxwzcxstPu.<rAJwLZtT~?r@dZa%!a.&^*Za(/Reu[ya>6Vz23[y1g3sEr}wkg{NuQRg{ci(U#5@b`~,cg#U(2WnH5wugcRh7dX#T(Y,a'Ta!!a,[yZ<]mj>6Vz,3[y+Pv#5ReZKu+=,%!H}7ABwkaS?Rh:BcW(X#<]mrj:ubv/ARekdg%!(!a.*Ta(Y.X1!#sP>Rl*Dt6[y>>6Vyo3Wf*jOvuumvuRgRJuq*!:9<B@bX~3jVv&v@s@5Re[d/rQt{uAvo&a&a*)a2!,0Wf!3Dt0=Bs'>6Re}3[xy~<5s%JwJZt1~Gs)c;&!#2sJkNuXvzq7rxu,Re8dka4!a8(aEZ+a@Y.X1Xa)[yd=Bs(3DtP>6Vz53[y4cX#X&Re:avRe9~<5s&JwJZtQ~Gs*i^rzvdRg+Jv{%!2sbB@bX}kdga,!Za?&^*T1/!a'Dt+[y6>6Vyf3Wf%g/u;s4hGu6?Rh-JvZ,!c%#&RoX54Rivj7uyvf8RgTKvZB%*!2sGh<vu5Rgq<=C::9bb~#dZ#T&Ta6Y.X*Dt>[y93Wf)coZ(T,6VyifluvRgC@95@B@bX~/hFu34cC#T,k/unq8w8Q5RkUklwQuzunq8w8Q5Rk8d/rJu?v8w9)-&!a0a;a&aIWejg3sEr/h1s<DtDJvyZqY5aws3Jvy!&Wei~Hr1:au5@Bag>23E~5c:Z&bX};kKv?w&unuVu5Rjc;>bs)#~@:Rh.=ay<a]C;b`}Vd6s/t{uAvoaxa()!a,a7%-a#a2Dt,[yF2Wo[>6Vyt3[xuNuPRi&NuPwpi#RoWh?vf8Ri%Jv]!%Ri:KvxD!.'2WeAjZu`q9rxu,Re7woeAg-unLq(qA_/*2Wg_g3u5q^9:4E}/jTrxrzv=Wkkd~0UX#^^Xa-a1a5T&a=U1a'*aEa]!a*aPaA-adok[y54Rn>;:p3~Dp5g9rpsFNvZqjg3uJp4~<5p0Pw;5qlJwNZt*@3p1Pw:5p/Ou!5p2JvG'!6Vye=<qnJvh_[xhg3v,Rh3kOwOw-sDuev/Re^dha[a%!%!a+#Ta7)-5TaCaO!aka!a)sf[yb2>Rl!9ARiq5E}Qg=ucRkBE|oJrJ_@Wk~@Wk{JrJ_@Wk|@WkyJrJ_@Wk}@WkzJvO_[y2g-vMRmiKuYC!)&>Ri;>Ri<@3RkNc](X#@9Rk=g5vuRmhKvDB!+'=]meg3u4Rmgd)#Y'Vz3CARmfd`a+!%T'!+#Ta1Ta6TaM-sTDt9[yA9sYd'%Y#s[[xpj:ueunaXRgEjRq,v-vuqdd2'`#6Rev<32@5>:2<E}5xIo9a*X#Y(;5RePJvD_g>vyRgNj8w)v8<wggs:RgXiZt|vjx,hSq3ah!-(~@:Ro/Ou!5RhWj^v(pyw8unRhUdx-UY#^Ua.a3a70!)%UX1TaDa)'omRiRRhE[y:3Dsz=Br,>6Vyj3[xkg6ruwjcqsrPw;5r*Ku]D'Zt-@3r(~?r.i[vwv]dU1a--U#`a4(g/vsRhPOu!5RhLj:rmu9Wo!~@:wdh@g/vsRiTjXuvvNr}:RhBj^v(pyw8unRn]dz1UYa'a+^Y(!aETZalaRY.Ta?a4[yDJw1!#qLsW>6Vyrfzq-pLflpwRe|Js>%!Dt@3Dt&Jvy_[xs~HrnjMuwpsw'RecKu+D#'!t<~Grl~?rjg5u-x,gwp{ah!-(~@:Rg~Ou!5Rh'jXuvvNr}:Rh#cW#X/c;&!#2sLi[v7u7RgpJv)(!iLrxu,Re6j7v@s@5Se[e7d`aW!Za(a`T.a#!a3!&aDa-!9)Dt_=6s+3[x~~DR|h~DS6avhGun5RkZj3w)v-]mkKunB!&*]kb97R|i<ARk<c:Z(6Vy}Juh'!wziMRoS:F|vkLuauJv5vtvQRh1d='T+Y#VyO~DR|jcF#T'7R|g97R|kJv3'!ay<Rj,Jvh&!:ReXcsa6*a+#a#_aIRf9aLRf?c,Z&Rf5Rf7c.Z&Rf;Rf>cQ#%T'p-Rf8Rf=ct#%'(*!,p,Rf4p+Rf6Rf:Rf<d~'Ua%U*^UYa(!a,-!#a4YaTalaEX0a8a<Weo3Dt/3Dsx=Br93Wen~Dr;~<5p<JwNZt2@3p=Pw:5p;Ou!5r3c7&!#:p>3Ds}KvGB)_6Vyk2sM=<r7x'eovA(!hFu1ARf}cV#X&@r5j6rvwQa^Rf3c=Za'wkghJv__g;unRggA53B9=b^}%j6uduo5Jq;!(hIv%2Re`Ou4ARe_e%a#^^^Xa&!a*a2!&a6YaP!*ad!#a:aE/5Rn?[y@>6Vyp;:pE~DrY~<5pBJwNZt8@3pCh=rt3rWPw:5pAJup_[xoNuPpF9c!#'45pD5ARn)d8#X'X*3@rU72s]h>v<<sSjJpqvewOJq/(!hNw'5ReBk0s2u3w/w'5ReE5@Jq.!a+JQ!&WeU23d(#Y&RjG5]jBk!u7w&u0udARjEe#+^^^Ub#!a2/a`Z(agT1!a-a;|@TaG!aS[yV=Re~fow'RguNuPRe?bz#'>RoUWeL>:Cbb|?JwPZtVg6ruRmzJvD'!6Vz(g/vmRh~Jvy_[y(g9voRgyx*cy(#2>Ri2B9b]~9kIw9u7rluJu3Rg]dI#a%UY'@=p%CAx.gQZ&RhwwygtRm{x5g_Z'+ABqR9Woa=Bp&dV#^*Xa'!&@o{g4v]Rk;Jv{!%Rk[wkkiA5RkiwwfUB=x,fUuqC&*!>RfTg8v0RfV~ARfSd;rJsAuAv9wR'ae+/aO!a@aza/a#[yQ@Wg!2Wemg3sEr0JvB_g>uvReWg2v+Re=KupB_+[y!2AbY~-~Hr2AJwD!(h<~El>h<~El?Kun@+_:9b`}Kg-v/Ri3g;vtwyk_9]k_d=&T#*U.6qh@Ab`|K9:H|CJv[!&3Dtex'fDwC%!Rf[9WlMd[(^X,!a%Z06Vz!@WgBg=v~Rgvg,QRe@awd,#Y+jTv|Q~EfWj]uNr|~FRfXdy#Y&^Ua%!aO.!(a)Ua;=!a@aKap!a-,a!Ta]a[rSa]p?[y82sK=Bq~;:p:~<5p8Pw:5p7d'#Y'Wf(;RnRi[u4w&RgJJvG'!6Vyh=<r#ijuuv/sIKuYD'ZtG@3p9~Gr&d2#`(g<vtRgFj`u5w&rqpxRf2CJuY!+:wfnTOu!5Rg}jNs1ucv&RfwJvA!&3@q|BDcC#T,k/unq8w8Q5RkTklwQuzunq8w8Q5Rk9dga#!a'!a=#a0!:+Tb*b@aO.a4!aba8aFJv^}?!VyR~Dr<g;u%Rn.~<5p[x'e`wNZtR@3p]Pw:5pZhNvjBp.woe_g5u-r4JwF!%DtO3:ooc7&!#:p^3DtpLuGw(!+%)Dtk6Vz#2sd=<r8d'#Y([y#<x3gJt`w@!)%}MRiowzikRij=]ilxAf3,U(#B2Rf#g0v-Rm[ck{`U#]giKv3>)!&6Ri154s,KuGB_%@r68r:dJ|t`#X(9<E|u2@H|rx3gJu?w'!+'1Nu7Reg4=H~+9<wxgY95Rm]xLggZ-`(X}U2:Ri4h<uOawRmsJv__5@bb{jbV~3dka#a'a]!,#a+U=a>b6a3b%!/aKa/)!arwve^VyJ;:pR~DpTg3uJpS~<5pOPw;5qmPw:5pNOu!5pQJvG'!6Vyx=<qoJvA!{~Jup!%@qk7Rn/KvyD!}''[xz;>wkh'?Rh,x8gyt`w5D!&),(SgyccRgztJ@3pPB5p#d'(Y#<]mmifubw&RgoJvE&!82s^JvF&!8Rf,ADb]~;x=h'rNu]vK!,%'*0RnORh)4Rh*AqQg-vaRnNg;wHwkh'ba~4cE#Ta*x3gctyw@'!+%RnFRnD<4Rn@hFvK5RnCxWg[#`&a0Ua()`1Rm75Rg[c]%X#qi8Rg^NvdRj>BwzgZauwji7Rm6A4wgg]d1#&(*,.0a#Rm;Rm<Rm=Rm>Rm?Rm@RmARmBe%#^^^Xaea?aC/b+(,!a+a#!a/!>a&Ta<aKbD!2wphBRnk[yPw}hE|.=Br-3Dtm>6Vy~g6urRf.x,hPrNav!%'RnqRo%Ro#Nu;q[Pw;5r+JwNZtM@3r)d'#Y'Weh;xChL#`&RnmRnoKu}>%(!Rne~Bs-;2wjcussJv+'!aYSO}6@B<5?ba~8LrNvj!.%*ROwungw~ng~:9;Ri^>wtnig;wHRnixDh@|(UZ.x1h@|)!#:2<H|*xHn]#-UX'3Ro)z=iT}6ARns=Bwsn_wpnaRncw]aR(#UXa&Ua*a/=]iPd'#Y&Ro'WnXf{QRm2hNvj]nZd`'T~&1`{|`#9b]{}c:'!#Wl{>@=be}]?cl{{U#:5Abb}Jds#^YaF!a*b4a#a3aPa>&Tb!bH!*a_!Eau?/a&RjY<]gj>6Vz*;:pe~DrZg,QRj1JwNZtX@wihspcJvZ&!VyX9WmOJu|!|N2WmHJvh&!]ht~Bpbcn&T(!#RmQ<s7Nu;padH#X'`+WmJ@>RmKCARhnKup=!)&Wf+:RhqNuPpf9c!#'45pd5AwghpARn(Ls@w!%,)!RmP@Wfe<E|IJva!&WmNg8vsRmLd`*.`#Y'Xa!axRn*]hrA8Rhug5s@rXg8u!RmMd8#X'X*3@rV72smdI*#UY&RmICARho~GsgxVgd)Ta'U-Y&Xa!T#RnEWnA@Wffg1uDRi0hFvK5RnBxGnG&#`%owp)@wsf+bX}Ze-*1!a*^^^Ua|!#a.aq&Ya2!a>.a6!a:aO`aJDtL[y`@Wg#>6Vz12@wzoYRoZNuPRi!NuPRhzg=ucRi,@=b`{Yg=ucRi-ACJvB!&Sh[ebSh]ebi`wUuFRm4Jw2_[y0JvB!.<Ju(!&SoG}6Shd}6<Ju(!&SoH}6She}6Kur@._g5vHRieJvx!{L2G{Kx6gd'T#?Rh82Wi5cZ#X(g1w)Rm5dW-Y(Ta#!a)!#aYa=wnfE=su2>>bU{0j9udv:<svj8uQv-7RgHdE%#^'sq9sp=>Bb_{TJv`!&g/r|snj6v(us5d,#Y(56H}[978H}]Jw5!&g1rushJvB!+j;v{u5?zDhd}6}bj;v{u5?zDhe}6}ce*#`(^^^a[aea!=!a6a*aoXb1a.!aAbL!b>,b'aL!aV@Wf|2Wlg3[y/JwNZt^@3piPw:5pgJunZou3@rsJva&!Vy_g<v~Rm#JvG'!6Vz0=<r{Ju{%!:pj@WfsiXuJu3Rm:JvZ&!WfA~Bph@c4Z&Dtwax5rubx(#:awRk1@d,#Y&RfjRfid1#,Y(@Wfp2Wlrg5s@ryKu[@!,'=]ig9wlk?Rk>g5u-rqJvy'!@9RkQcH(T#=>Ri~@<wkj(Wj(KuZB*!&<7rw@9RkRcH(T#=>Ri}@<wkj)Wj)dg(Ta2Xa9X#`-!a*CARhg@@=I}d9x;c~#X%so=<sj>2@@=aybb}XjWv0Q~EfEj3vLv;<d,#Y(56H}`978H}_dgaPaFa'a/!#a3Y0a_a;a|!1(a7-[yE3[xt;:pJNvZrrg3uJrvJwNZt=@3pIh=rt3rxPw:5pGOu!5rpJvG'!6Vys=<rz@c4Z&Dt(ax5rtJvZ!&~BpH@wsfNg-vaRlNci*U#=<wei<F}a5@Jq.!a*JQ!%@qZ23d(#Y&RjH5]jCk!u7w&u0udARjFd/prq=tyvpaEa(a:.!a1aZ(@@=I}:9wpd%=<sX55w_h}@@=I{t=ay<aU@@=I}T=ay<2@@=I})?C9:9au@9Cb]}DP~=x-fAZ(2Wl1=ay<aU@@=I}>5@d##Y+jTv|vV~EfFj]uNpn~FRfGdgaK!Z2&!a8a-Tb({E!acTbM*!a(DtY[yYd'%Y#sl[y*hHvh>Re5x2c{Z}.j4uCvcawRiMd+#X+_x&d!},<5RkX;2Hzw@x,gavfB-!{CcF&T#Roe;RodwWbBg5urRgaKvHC*_6Vz+<4opieuew&Rmq@d]&Y)X,T#X0Rh}<BqP=4qS9:ReMg/ujReNJw0!/<Jui%!bd{kawwnemRelAxUa?a3#*.&UX(Ya+a/RhvRnQ<o}9Wmtd-#Y&RgSRmw9;Rmxay=Rmyg-vaRmuxEhSrNu,v-voC!%(aR.a(a7+1Ro1>Ro5CE{A9b]{@;5x#eO{:g;urRi+KrNA!%(Ro3>Ro79;Ri_Ku@>{;&!x%gX|{KunA_+g5QRj/g3u5Rj#g>uERj%wio/xRhS&!,!#^1U}wba{8>>@=be}qC@:D5ba{7Ku+A&!}x?ba}t>>@=be}se(aA^^^Uat!b0#{pa+awUazbGa#aLb9bgaWac'a5TbS=Br!d1#`%scp_Jvl!#rT>Re0JvX&!VyN=H{Fcm#U&:pY=ReaJv2&!]h0=]nUJvG'!6Vy|=<r%JrM_=]h2@Wlud'#)U'Wf'b]{i=]h/Jvh!&~BpWg=v]RnMx+ny#'Nu;pVwjnu=]nwxJnx,T#`&Reqwjnt=]nvieu9vrRjLLuYwP(#+!th@wih5pX~Gr'g5v/Rh4KunA'!-CARnP@wwiN:Rm_9x'cvw>!|l=<saKvAA!0&3@q}>w^e1bp#&Re2Re3BDx7gH#T|f5H|eKuZ>!%(:qNAH{]Jv6!+3B2B9=b^{X<5<B92:E{ZLvhwA(a;a%!igQuyRmad+#Y}m@3Rh5d8#X'X*:AqUAHzmaxwbh<aXRnVcF}RT#Nw&cj#U(BWnug/vsRntdka)(a3+.Zb7aYYan1!bVa@Xa}[y^@b[{G=H{+hFu73Rj&Pv#5ReQcK%T#sig1v{Rj'Ku+D#'!t]~Grm~?rkKuMB!01d5#`'Vy.ta3Dtu~Hroc8#'{^45s85AwZbP&!#Rn!wghxWn#KvEA!)&2RlA2RlBx:h|#(T,=]j09Wobz>x]z/@awRoTd+#Y(az]hFhCrm4d,#Y+jTv|Q~EfMj]uNr|~FRfOdCa!Xa9_X#@<plJvf!%b`{(9;Rgwc;.!#2x7cw#T|UDb]|T5Ju={(!=@E{&Jv)&!Ab`{'awJvf!~*>>@=be{#KuY>!+&4Ezyi[ugv&RjIdea+T)#UXa&T-T&a!Rh9auRmW=]kLg5vuRn+g3u4Rn-Ow6ARn,hHus5xNk?#UX(U~)/g8v0RkD~AwkkF?Ri.OuNBwkkA?Ri/d|a2`a*^UYa.!aBTZaTa'Xa;!(!2!-a#b2[yC>6Vyq3[xr2Wi?g1rusVh%s?DtF~<5rbJs;%!DtBfswKtCj[uvuSsEu3RgVx3o:u+wN'*Zt;@3rd~Grh~?rfg8w)Lq)qE&-a%!>bI|`jWv0vV~EfCjTv|vV~Ef@j]uNpn~FRfBcK#T']gWNu7x,k7q4ai(0!hHv8<RhmkMu9vrsBuev/RhlCJvB!,g<v{wchh~@:Rhji[vrv{wchi~@:RhkdS&a5UY#Ta!RgPwwiI5BwciI~@:Rh`x'iJvj'!5]iJPu8Bwch]~@:Rhach)U#h3rp]gLh@t|Ax,hTq3ah!-(~@:Ro0Ou!5RhXj^v(pyw8unRhVd|)`,^UYas!a?/a2Z'a^Ta{Tb7Ta(a#!a,Wf&9sZ3DtAadamov=Bqt3[xig8vsRm~>waiL2b`{QJv*_Ouv2qgj<v]v2BqfdR'X*X#Y-@3qr~Gqv~?p6hHv-]glPup5Lq+q?_%*b_{qF{n9b^{rOu4ARhpKvCD!+&~Bqp:5Dbb}nwoiKl&unuTuBv]v+ueunaXRf0=Jvh!0nKufu8v1w&w7q%w&uHrz:Rgnj5w,uxDJq/(!hNw'5ReCk0s2u3w/w'5ReFd>Za&!*UaA=<wkgsRnSJv^!%Refifw3vyRgOKu_B'!,<]gkiiu:w&Rh<=C@a^<B57@2F{[<B5@aW:=3away9A5aW=<B=C@a^<B57@2F{Ie-#`(^^^bCara.b8aza6!/bZ,!adTbnTbOb+aFaS!aAT9@Wf~2Wli3Dtl2@d,#Y&RfnRfmJwJZtN~GqyJva&!VyMg<v~Rm%iXuJu3Rm9Jv[_=]ih9wlkDRkCd1#`(@Wg>2Wls3cH#T(@<Rj*=>Ri|b~'#23s9h<~El.d'#Y&Dtxi^rzvdRl#d*#U%(o|B2s`hJwSaxRmDKv4B&!1:Rmdd5#`'Vx}to~Hq{x'f1v3(!BA5ba|bJv_&!Wfug1v]ReIdO+U/Y#&G}-8wze=Rh{g1v]ReHg/uQRf/by#)ibQwERl/cH#T(@<Rj+=>Ri{cNu+vlax-!(#a0qa9<Rii2;;bU{H;x<i=&X#Rk`<4wwi=C9H~8xAI(Y#<azRi@45wXI<B9;5bb~7dL(X#Xa(+!aL6Vy{g5QqOau:5au2@ay547EzbxOcU(UX-T#Ta#:Cbb|A?wjh/b_|SOw6ARgtihr}u7Rhy<d1#T)X1@@=I|~=ay<2@@=aybb}Sj3vLv;<d,#Y(56H}A978H}@dGpvs@uAu`vcw9*!aFa+ai%(b!aXa8.a?a[ozWey=sU2@G}Nch&U#Rf_WexKu+D#'!t:~Gr`~?r^j]uNr|~FRg*j^psurwJt|RmcKv)@&!)7Rkv~Br[@wxfO:Rl3co#U'6Rezj_q#vIuavjRltwzeyh@vr5JqD0!>aY?C9:9au@9Cb]}9cl#U*5;5<H||jbuus1ucv&Rfvg1v~d/pppzqFr^a--a~!aMat1(hFv;Wiz@@=Izoj5uuv-7Rix~Cw`fk2WlVcZ#X,k)u3vWs@u2]ktg;wEx'fBq(_2Wg/jTv|vV~EfoJv]!15x'hzqG!(P~EfU~CRl_j6v(us5x4i-#T(2WmZ?C2F|d>Kq<aj1!*jTqIsBv=Wl`~Cw`fi2WlWj`v0u*~>RlR=c>Z,k#u3vWs@u2]kr<c1Z+jTqIsBv=Wla~Cw`fm2WlXdmb3!a{(arZa`bkTa%TbQTa-a9+c'!aM!/[yL=Bqug.w'RifhFvyDRj.g>vgwyk^9]k^Jv3_@WfbAARkhJw2_[x|JvB_wkoIRoKwkoJRoLd'(Y#<]gm=<9<H|yd'%_X#skDtb3awwqkgNulRkgdB#^',9:p'hJwSaxRmEBwVb8@4=H|qLu+w50&!)@3qs~?pU>Awwn;;Rn=c:Z'ARn<=<qwKvC@!/&~BqqJv6!&]eVb^z^xRge'/a%+^`#Sge}6<4Rn3=]n0Pw2>Rn8Jw0!&>Rn:>Rn6cY#a7+!a&=<wkaNw~h3z_c5Z{=wjh#=]nLKv^D!&)Vyz=bW|swYb<WetcG#T(2wxa@qVx@gD#Y&b^|V5JwG&!5bb|pg/w&RgD@x=kHs=uAvn!a%%/'+RmSRh694Ro`g-vaRmRhHv-]mlxCcS#`&ba~.5cD#Ta)P~=d,#Y(56H{>978H{Dd_#{2^Y%_+qbbb{6g3sERhsbU{?dfa.,`a(Xa<!aiX#(55RiG54RiHcI#T'WiU3RiVNvdwtfcRlKNvdd,#Y&RlHRlExQgf.1*^T'X#Sgf}6Wn4=]hfPrk>Rn7Jw0!&>Rn5>Rn9Lunw?&a2!,5<oq@@wqfdRlJj5Q~=d,#Y(~ARfcOuN]fdDKw;ay(}i!547E}j?cI#T(@5bV}iCbV}hdv(^^Tb?a40,b##Tbo!a*bR!a<b|a/!aKai!aU[yK=]o^g:v>ReGJwPZtK<7Rh+h<~El,Pv#5ReR@awwxjCg,ulRjDJv6&!]j!z?aQeeg>w=Sh<eeJw;!&axEzOg,Qosc!#*:wkeJ]eJ>x'h-u(!%Ro.w~h.zPdNZ(X,Ya![x{;9ReY;wkgxRiF:x?ap#Y&RmUg<s2Rkod]+UY0TZ'!a&A9sw<=bczLNvuw{gqzNhJwSaxRmCKuLay!#&s_Rf-55b^{uJvZa!!c%#(55Ri654wmiu5RiuawLu,vp!+}^%b_}Y9;wkgxba}o>A9:=b^}zKuh=a''!3awRk3c*'!#aHRk6c+Z&Rk5Rk4Jv)&!awRjSawd9*`#0?C2@EzMj8u<uJ5RmbjQrquJu3x,k>uq@_+=ayb^|W~ARkEOuN]k@7dhzV^X/X&a-#zRzSb`zXcJzTT#2WkVKvDBzW!%FzY9;5bbzWjQrquJu3Jw3%!b`zU=ayb^zQd:#X(T-a!6Vyywxh}=b]{Jg=u1RiAdGp~qHtzv!w(wA+a+a;<!aJaYai'anasb(=azRmV:Cbb{MLq2vb!%')RjuRjrRjtRjqx3jnqCw3!%')Rk(Rk+Rk&Rk)Lq2vb!%')Rj{RjxRjzRjwLq2vb!%')RjsRjpRjfRjex3jcqCw3!%')Rk'Rk*RjkRjl9<CbbzfOu4ARhxLq2vb!%')RjyRjvRjhRjgx=joq*uKvb!%')+-Rk.Rk%Rj~Rk-Rk#Rj}x=jdq*uKvb!%')+-Rk,Rk!Rj|RjmRjjRjidAq&qKs@uAv8Aa.'*-a@a&0!aM@a5[y73Dsy3Ds|3Dt):wxgI2sHJwJZt.~Gqxwsf0ikrzt}Rl0Jvy_[xj~HqzKv_A|D!&WfP8axRoVcf,U#k(v]v+ueunaXRf1Ju}'!g8u#Ri=jQw!sCunLprq>!,')~<5qeGzq9F{W=c##%s5au:5aU3CBE|;d4#X(D!a&6Vygx(b;#(=]ed?C2F{N<capoq2r[a&!aPa9,'Pw;5s:@@=I|,55w_h|@@=IzcP~=x'fCqB_2Wl2>aU@@=I|1OuNBc1Z+jTqIsBv=Wlc~Cw`fl2WlZ~AcTa%!Z+jTqIsBv=Wlb~Cw`fh2WlYk+uNqJsBv=WlSg,u3dca3#UXaMYa)TaB-=cM|7T#<bI}l5@B932:aV2G{BOuNBJq:|M!5Ezt=<B=C@a^<B57@2F{v>cB{/T#=ay<bI{3Jv6!a.6BKq0ah&+!5E}HP~Ef{978BaU@@=Iza<7d#.Y#978BaU@@=IzH~AJq0!(@@=IzG978BaU@@=IzFe,aU*Y&^^^bvJb,b:bFad!a,c2Ta>aL.bo6!a#CbTa'T#Re{2Wlh2@G{yg6t~Ro_NvdRfticuRQRllJv3&!x&c|zs@Jw3!%RflwpfkRlpKuL;%(!Re<@G|C2GzdhIvuBwgjAg-u0RjAKQB%!(GzZ@G|5NuuRl7d='T+Y#Vy[g<v~Rm!==G|>JvA!)@wma=]m1ifuaw&RmnLs@vT'!|/+[y,g:v>ReTJw1!#qX=x!eC{bLu+wT&)ZtZauq_~Graci&U#F|89:r_Lupvq!.)&2RlG8RfaC=x!eF{_h?rpWlmd&'!#X|&]k::xJey#`'T|+<E|&2@H|%dE#(^,g;u.RiEg6vjRiC9xCkA{O|zY#g=ucRmXKs0@!&*@G|m@awRknJuh!,3d(}gY}eJvj!%Rm):Jw3!%Rm+Rm-Ls0w(&!a(a#@b[|6cZ#X'7RkxWgAOu4ARn'dH'U#Y*Vz-Wm'CARm}d]*#a%^a*T'aK!a<9bV{PC=p*Jw4!&SgxcbB5r]idw(wBRmF7xFkt#&`(Rm/Rm8E|!JuY_9:Rl5=wrgr2:bbxd@xXfB(a*#T+!.X0X1Ta/a'T&RlDRfL>RlyARl9b[z[>RfZ:RlL:RfRwlg/ARl;9;RlxKv,A/!%7s69<74=BA5ba{-8Bde#`a<XaKYa1,a'P~=wxfB2bZ}}?C972@@=I}r8@55B9;5bb}G978B2@@=aybb}3j3vLv;<Jw3&!>Rfk=ayb^}4~Ad1#`*@@=aybb{w2@>==<bbz]dx+UY#^UaF!a9!bB'Ya1.!ajXa#%olRhD[y=3Dt#Ov5BrHKuMB%!(Rf^Wep~HrJwkiQjKr|~FRg)Ku+D#'!t5~GrF~?rDdV)UY,Z/_7RkuG{<~BrBg,rlsO:235B@bX}|d?a1!#`(6Vyn5@d##Y+jTv|vV~EfIj]uNpn~FRfH7Lq2vb1!a9-978BaU@@=Iz9978BbU}#~AJq0!(@@=Iz8978BaU@@=Iz7~AJQ|}!978BbU}!JvkaK!AdUa21-U#`a+(g/vsRn~Ou!5RPj:rmu9WhOjXuvvNr}:RhAj^v(pyw8unRn[kPr}p|u7vwv]RiSBd;pppzq@qHQa?(b.!a.a`@.|xa(hFv;Wiyj5uuv-7Riw~Cw`fg2WlU978BbU|wOuNBJqG!(P~EfD~CRlQcZ#X,k)u3vWs@u2]ksg;wEx'f@q1_2Wg.j]uNpn~FRfqJv]!15x'h{qG!(@@=IzK~CRl^j6v(us5x4i,#T(2WmY?C2F{1>Kq<aj1!*jTqIsBv=Wld~Cw`fj2Wl[j`v0u*~>RlT=c>Z,k#u3vWs@u2]kq<c1Z+jTqIsBv=Wle~Cw`fn2Wl]dn1#c(a(b^a2!b/bAT(bj!aDa7bu,a_a{c0!2T0g:v>ReD2@G{42@G{5~DpM~<5rc=Bx6i>{RT#RnI@zCx]y]z:2Jv[!zr5Awyk]9]k]dD(Y+X#6Vz.g=wKtgwhaCwgmTWj2Lu,w%_+/[y-B;b^xeg3u3Rj-2@bX{*KrJ<!+'@Wg(g?QRlC@Jv`!%b[zIwsfII}8JQ_@w|kW|=Jv(%!AqcOuNBJvEzh!bYzjLs@wP#(0!oy@>RkdJwMZtc3Dtd@BcG#T'9bWxg2@2Fznd*#Y+;2x'c}w<zizixNgwa#Z'U+!/!a'!a+w~g~z6wcn{Rn}wcnzRn|5Rh%=]nJg5vuRmvNvdRlvcprJu}w*az*a#!%.a.'Bot9qT]kj@Wg'ay2Gzv@Jv`!%b[zEwsfHI}1;ck#Ux`<Cbbx_Lu+w!a&0*!wko*wwo,So,}6Juqxf!E}PigQuyRm`d3(`#8>Rn%:A5B;bZ~%KvhCa!a2!x>k7#Uxb@b{#xaRk7Jw0!)>wwhlShl}6>wwhmShm}6CJvB!.x'hhvj{!!5Bwkhhbaz}x'hivjz~!5Bwkhibaz|xEhTrNu,v-vpD!a%&/)a3a.,%Ro2t[CE{)@3re9b]{%wjo09:rgc:Z&Ro6=<riifuaw&RmoKrNA!%(Ro4>Ro89;Ri`dSaL'UYzxZb)7Rka3xRhT&!,!#^1U}vbaz{>>@=be}yC@:D5bazzKu+A&!}{?ba}y>>@=be}wxBh[t`u~vJvr!%a!a()a,a0a4RoC=]o;Ju(!%RoGRhdwjh`=]oAg>w#Ro?g5vuRo=NvdRl|Ku]C.!&;RoEJvB!%RoORoMBx'h[v+_?w~h`}~5?w~hd~!xKh]oiptu-utv.vp!#%&a30a@a'a+(a/aOp(o~p!RoDJu(!%RoHRhewjha=]oBNvdRl}g>w#Ro@g5vuRo>c[#X']o<CauRoRAd-#Y':RkpauRoQKu]C.!&;RoFJvB!%RoNRoPBx'h]v+_?w~ha}t5?w~he}ue!/UbhYacXaW^Tc&a;b:a-c/#b&aja1(!cL+!bKbt!bmcRc9aIc?8[yW3Dtt94Rg`Jv}!&SiRMzBhEebShEMNuPRe>x7gL#TzuwjirRipc<Z&>on;>z=h-MSh.Mwqczx'a7vj&!>Re4@=ResJt__NuPRi*NuPRi)j]uNr|~FRfzKrJ>_+@Wfy@Wf]2WocKrJ<!+'@Wg%g/QRl@@Jv`!&awRl<wsfFIzgLu(w*!.*&ShBMwvhIRhI9;RhNx1hK'!#Sn]Mx1hK~0!#:2<H~7cNu+w7D*'1ZtW>Rn1~?rOc:Z&Rn2=<rQ<7wjh&=BSnLMc]#X(6Vz)w[b=a!U#9wzgMc3#&(RgMRitRis<x,gKt`ax!&+SioM=BSilMc3#&(RgKRinRimKurB,!&SiQMzBhDebShDM6BJQ!(P~Efx978B2@@=I}WLrJw!!,a*&@G}O@9wkibRid@@x'fKwC!&SlDMSfLMjUv~Q~EfKKv3@a+!(hFv-]mpx/hYZ(C5RiWz<o/MwkhY?So/M@x,gbvfB*&!SgEM:SoeeehFu3:Rgbda(,^TZa)X/7Sg[eb:2RgI~BrMC@wgkc:wwkcRerx3h(uUvK!&*,SnOM4Sh*MArRg;wHRh(x=h;rJvPwI!a4',a'0@Wg&=BSh/Mg>w=Rh=g3w*wwgGRgGcW(X#;Sg}M2Gzk@Jv`!&awRl=wsfGIz`dKZ*T'Y-:RhR7RhQg5u-p`j6v(us5d,#Y+~Awkia?RicOuNBwkibba}Ld6p~tyu_vbAa'a+!a/'a3aEa8a!>Sh,ebJv{!&Sh@ebSaReb9;SgwebNuPRi(NvdRl)NuPRi'hHu^<Rm^Jvv_@Wl(g;u1Si/ebKu'B&!*Sh?eb@Wl'z@aPeb95Si.ebcpputyvjB)!,&a+0a%ShAMWeK@G}C@WfJ9;RhMwvhH9w{ia}ix,hJvRA1(!zAn[MRhHx1hJ~*!#hFv(BSn[MBJQ!(@@=I~'978B2@@=I}2db.Ua<'X}+T#a0XaG2G}E;wkg|wuh!Rh!x,hZu,@)!&So0MVy)C5RiXACJvB!&5RiY5RiZg8w)cG}*T#2@bU}=KsA>(!a.3wkhZba~(x,h^u(A!&(SoCMRhb5Bz=h[eb?w~hb~6x,h_u(A!&(SoDMRhc5Bz=h]eb?w~hc~6e)aA1T#T,^^^c-bMb&blcPaP(a/!0!bA=b5c@a(!bfbrc#2afwmhARnjwchORnp2Wlf3DtsNvdRl-2@wpa<]m0bx(#:awRk2@Jw3!%RfhwpfgRlnKQB%!(G{V@G|'NuuRl6d='T+Y#VyUg<v~Rl~==G|<Jv+'!aYShC}6@B<5?ba~8@Jw3'!g2QRljhLrpWlOd+#Y'g.w'rIg>w*wgj@g-u0Rj@Lu+wT&)ZtUauq]~GrGci&U#F|39:rELrNvj!.%*RhCwunfw~nf~:9;Ri]>wtnhg;wHRnhx3hDs@v~!/+'@Wfr@9RkSNu&Rlo=@<5GzoKs0@_+@Wl+@awRkmJuh!-3d(}pY#qWJvj!%Rm(:Jw3!%Rm,Rm*de&!1U-U#`)Re;@G|.@9Ri82@wjfvRlq=@<5GzpLvOvr!).&2RlF8Rf`C=x!eE{.Jw3_g2QRlkhLrpWlPde(!#U{s,UXa*Ta'[y'g:v>ReS;x0PZ&RnlRnn~HrKJw1}f!=x!eB|2w]aP(#Xa&a*Ta.Ua2a7=]iOd'#Y&Ro&WnWg;u.RiDg6vjRiBNvdRlzhNvj]nYJuW_2Wm3x)kFze{9d])!a.!,Y01!#&aC!a3RndC=ox~BrC@2b^{pg,rlse7x'ksuq!%Rm.E{xidw(wBRmGx9o+)X#wwo-So-}69:Rl4@xSf@a#XZ'X)X,Ta(/ARl8b[xc>RfY:RlI:RfQwlg.ARl:9;Rlwdn'#^XafaQa1X1TaHTa)@b[{zcZ#X'7RkwWg@Ou4ARn&x)kG#{,g7u/RkGdH'U#Y*Vz'Wm&CARm|bx#(A]gUbUzJj9Q~=d,#Y(56H}l978H{U7d,0#U*2>ABb_xZ978BbU{e~AJQ{g!978BbU{hxMh?ad{oUYZ.x1h?{l!#:2<H{mx3n[t{vl!,&a%3Ro(z=iS}6ARnr=Bwsn^wvn`Rnbd`*T}B0!#^X'BG{c9b]{a>>@=be}F?JvS!&BG{d7BG}(Bde#`a1X,Ya@!a'P~=wxf@2bZ}I56B2@@=aybb}08@55B9;5bb}<j3vLv;<Jw3&!>Rfg=ayb^}&OuNBKuLA!)a!P~=x#fD{f2@>==<bbzl?C972@@=Ix^d6rSu,v7w*C(0a)a6#B+a%!sQ[y?3Dt%3[xn~<5rLOu!5p@Ku+D#'!t7~GrP~?rNKvlaya7'!h+v-5qMg=t|cd,U#5AAaa5Abb{S@52B5@a[@52B5Gx[iXueu;d<#`a(!/549C;ag>23ExY5@Dah89b^~689Jv)!~2b[~1Lv'w(%*!a#bX|aPrmawRe]keu7uhv-q6rxu,q`xTo]/a5aU!bNaDXbi!b-!ao!b<bwA!#5@B932:aV2G|:d-)Y#hJrL>RhG<7@C5<H|_=Cau:5aj5@B932:bJ|ng>vIbs)#?C2F|9jPv0w.vISh-MKvUaz(.!9ABbb|[5;5<H|Eg>unwfh;9:4E|YjQsBt|vjx'hYq3!(?C2F|J:2<BaY?C2F|GOu!5x,g|p{ah!-(?C2F|c9:4E|OjXuvvNr}:Rh&i[w*t|cd+U#jJvsu)vsSn~Mkfrmu9p}u7vwv]So!McW#Xa!ax5@A5aY:5;5<H|>kJv~vYrquJu3x4ib#T)2@SmZM?C2F|Bj:rmu9@xPhI(a*a#U#`a3-5Abb|L~@:RhK9:4E|0@52B5G|#C::aY?C2F|-:2<BaY?C2F|.5Jvk!a)javYrquJu3x4ia#T)2@SmYM?C2F|HAxPhH(!a#U#`a*-5Abb|4~@:RhJ9:4E|R@52B5G|F:2<BaY?C2F|Sc^#Xa2j=Qq5CJvB!-g<v{z;hhM?C2F|Zi[vrv{z;hiM?C2F|XKsA>!a)-g<v{z;h[eb?C2F|]i[vrv{z;h]eb?C2F|^iZu.vix,hZq3ah!.(?C2F|QOu!5ShXM:2<BaY?C2F|P", 13494, 2713, 49, 25, 61);
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/entities/dist/generated/decode-data-xml.js
var xmlDecodeTree;
var init_decode_data_xml = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/entities/dist/generated/decode-data-xml.js"() {
    xmlDecodeTree = /* @__PURE__ */ new Uint16Array([
      512,
      26465,
      29036,
      7,
      0,
      2,
      4,
      116,
      24638,
      116,
      24636,
      8693,
      29807,
      24610,
      621,
      1,
      0,
      0,
      3,
      112,
      24614,
      111,
      115,
      24615
    ]);
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/entities/dist/internal/bin-trie-flags.js
var BinTrieFlags;
var init_bin_trie_flags = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/entities/dist/internal/bin-trie-flags.js"() {
    (function(BinTrieFlags2) {
      BinTrieFlags2[BinTrieFlags2["VALUE_LENGTH"] = 49152] = "VALUE_LENGTH";
      BinTrieFlags2[BinTrieFlags2["FLAG13"] = 8192] = "FLAG13";
      BinTrieFlags2[BinTrieFlags2["BRANCH_LENGTH"] = 8064] = "BRANCH_LENGTH";
      BinTrieFlags2[BinTrieFlags2["JUMP_TABLE"] = 127] = "JUMP_TABLE";
      BinTrieFlags2[BinTrieFlags2["VALUE_MASK"] = 8191] = "VALUE_MASK";
    })(BinTrieFlags || (BinTrieFlags = {}));
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/entities/dist/decode.js
function isNumber(code) {
  return code - CharCodes.ZERO >>> 0 <= 9;
}
function isHexadecimalCharacter(code) {
  return (code | TO_LOWER_BIT) - CharCodes.LOWER_A >>> 0 <= 5;
}
function isAlpha(code) {
  return (code | TO_LOWER_BIT) - CharCodes.LOWER_A >>> 0 <= 25;
}
function isEntityInAttributeInvalidEnd(code) {
  return code === CharCodes.EQUALS || isAlpha(code) || isNumber(code);
}
function determineBranch(decodeTree, current, nodeIndex, char) {
  const branchCount = (current & BinTrieFlags.BRANCH_LENGTH) >> 7;
  const jumpOffset = current & BinTrieFlags.JUMP_TABLE;
  if (jumpOffset) {
    if (branchCount === 0) {
      return char === jumpOffset ? nodeIndex : -1;
    }
    const slot = char - jumpOffset;
    if (slot >>> 0 >= branchCount)
      return -1;
    const stored = decodeTree[nodeIndex + slot];
    return stored === 0 ? -1 : nodeIndex + branchCount + stored - 1 & 65535;
  }
  if (branchCount === 0)
    return -1;
  const packedKeySlots = branchCount + 1 >> 1;
  const branchEnd = nodeIndex + packedKeySlots + branchCount;
  for (let index = 0; index < branchCount; index++) {
    const packed = decodeTree[nodeIndex + (index >> 1)];
    const key = packed >> ((index & 1) << 3) & 255;
    if (key === char) {
      const pointerIndex = nodeIndex + packedKeySlots + index;
      return branchEnd + decodeTree[pointerIndex] & 65535;
    }
    if (key > char)
      return -1;
  }
  return -1;
}
var CharCodes, TO_LOWER_BIT, EntityDecoderState, DecodingMode, EntityDecoder;
var init_decode = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/entities/dist/decode.js"() {
    init_decode_codepoint();
    init_decode_data_xml();
    init_bin_trie_flags();
    init_decode_data_html();
    (function(CharCodes2) {
      CharCodes2[CharCodes2["AMP"] = 38] = "AMP";
      CharCodes2[CharCodes2["NUM"] = 35] = "NUM";
      CharCodes2[CharCodes2["SEMI"] = 59] = "SEMI";
      CharCodes2[CharCodes2["EQUALS"] = 61] = "EQUALS";
      CharCodes2[CharCodes2["ZERO"] = 48] = "ZERO";
      CharCodes2[CharCodes2["NINE"] = 57] = "NINE";
      CharCodes2[CharCodes2["LOWER_A"] = 97] = "LOWER_A";
      CharCodes2[CharCodes2["LOWER_X"] = 120] = "LOWER_X";
    })(CharCodes || (CharCodes = {}));
    TO_LOWER_BIT = 32;
    (function(EntityDecoderState2) {
      EntityDecoderState2[EntityDecoderState2["EntityStart"] = 0] = "EntityStart";
      EntityDecoderState2[EntityDecoderState2["NumericStart"] = 1] = "NumericStart";
      EntityDecoderState2[EntityDecoderState2["NumericDecimal"] = 2] = "NumericDecimal";
      EntityDecoderState2[EntityDecoderState2["NumericHex"] = 3] = "NumericHex";
      EntityDecoderState2[EntityDecoderState2["NamedEntity"] = 4] = "NamedEntity";
    })(EntityDecoderState || (EntityDecoderState = {}));
    (function(DecodingMode2) {
      DecodingMode2[DecodingMode2["Legacy"] = 0] = "Legacy";
      DecodingMode2[DecodingMode2["Strict"] = 1] = "Strict";
      DecodingMode2[DecodingMode2["Attribute"] = 2] = "Attribute";
    })(DecodingMode || (DecodingMode = {}));
    EntityDecoder = class {
      decodeTree;
      emitCodePoint;
      errors;
      /** The current state of the decoder. */
      state = EntityDecoderState.EntityStart;
      /** Characters that were consumed while parsing an entity. */
      consumed = 1;
      /**
       * The result of the entity.
       *
       * For named entities: the trie index of the best legacy match so far
       * (0 = none). For numeric entities: the accumulated code point.
       */
      result = 0;
      /** The current index in the decode tree. */
      treeIndex = 0;
      /**
       * Characters consumed since the last recorded legacy match, plus one.
       * Invariant at the top of the `stateNamedEntity` loop: `excess` equals
       * the number of unrecorded consumed characters + 1.
       */
      // biome-ignore lint/correctness/noUnusedPrivateClassMembers: False positive (read via destructuring)
      excess = 1;
      /** The mode in which the decoder is operating. */
      decodeMode = DecodingMode.Strict;
      /** The number of characters that have been consumed in the current run. */
      // biome-ignore lint/correctness/noUnusedPrivateClassMembers: False positive
      runConsumed = 0;
      constructor(decodeTree, emitCodePoint, errors) {
        this.decodeTree = decodeTree;
        this.emitCodePoint = emitCodePoint;
        this.errors = errors;
      }
      /**
       * Resets the instance to make it reusable.
       * @param decodeMode Entity decoding mode to use.
       */
      startEntity(decodeMode) {
        this.decodeMode = decodeMode;
        this.state = EntityDecoderState.EntityStart;
        this.result = 0;
        this.treeIndex = 0;
        this.excess = 1;
        this.consumed = 1;
        this.runConsumed = 0;
      }
      /**
       * Write an entity to the decoder. This can be called multiple times with partial entities.
       * If the entity is incomplete, the decoder will return -1.
       *
       * Mirrors the non-streaming `decodeWithTrie`, but with the ability to stop decoding if the
       * entity is incomplete, and resume when the next string is written.
       * @param input The string containing the entity (or a continuation of the entity).
       * @param offset The offset at which the entity begins. Should be 0 if this is not the first call.
       * @returns The number of characters that were consumed, or -1 if the entity is incomplete.
       */
      write(input, offset) {
        switch (this.state) {
          case EntityDecoderState.EntityStart: {
            if (input.charCodeAt(offset) === CharCodes.NUM) {
              this.state = EntityDecoderState.NumericStart;
              this.consumed += 1;
              return this.stateNumericStart(input, offset + 1);
            }
            this.state = EntityDecoderState.NamedEntity;
            return this.stateNamedEntity(input, offset);
          }
          case EntityDecoderState.NumericStart: {
            return this.stateNumericStart(input, offset);
          }
          case EntityDecoderState.NumericDecimal: {
            return this.stateNumericDecimal(input, offset);
          }
          case EntityDecoderState.NumericHex: {
            return this.stateNumericHex(input, offset);
          }
          default: {
            return this.stateNamedEntity(input, offset);
          }
        }
      }
      /**
       * Switches between the numeric decimal and hexadecimal states.
       *
       * Equivalent to the `Numeric character reference state` in the HTML spec.
       * @param input The string containing the entity (or a continuation of the entity).
       * @param offset The current offset.
       * @returns The number of characters that were consumed, or -1 if the entity is incomplete.
       */
      // eslint-disable-next-line unicorn/consistent-class-member-order
      stateNumericStart(input, offset) {
        if (offset >= input.length) {
          return -1;
        }
        if ((input.charCodeAt(offset) | TO_LOWER_BIT) === CharCodes.LOWER_X) {
          this.state = EntityDecoderState.NumericHex;
          this.consumed += 1;
          return this.stateNumericHex(input, offset + 1);
        }
        this.state = EntityDecoderState.NumericDecimal;
        return this.stateNumericDecimal(input, offset);
      }
      /**
       * Parses a hexadecimal numeric entity.
       *
       * Equivalent to the `Hexademical character reference state` in the HTML
       * spec. Digit parsing matches the hex loop in `parseNumericEntity`.
       * The accumulated value is preserved for numeric validation callbacks.
       * @param input The string containing the entity (or a continuation of the entity).
       * @param offset The current offset.
       * @returns The number of characters that were consumed, or -1 if the entity is incomplete.
       */
      stateNumericHex(input, offset) {
        const inputLength = input.length;
        let { result } = this;
        let { consumed } = this;
        while (offset < inputLength) {
          const char = input.charCodeAt(offset);
          if (isNumber(char) || isHexadecimalCharacter(char)) {
            const digit = char <= CharCodes.NINE ? char - CharCodes.ZERO : (char | TO_LOWER_BIT) - CharCodes.LOWER_A + 10;
            result = result * 16 + digit;
            consumed += 1;
            offset += 1;
          } else {
            this.result = result;
            this.consumed = consumed;
            return this.emitNumericEntity(char, 3);
          }
        }
        this.result = result;
        this.consumed = consumed;
        return -1;
      }
      /**
       * Parses a decimal numeric entity.
       *
       * Equivalent to the `Decimal character reference state` in the HTML
       * spec. Digit parsing matches the decimal loop in `parseNumericEntity`.
       * The accumulated value is preserved for numeric validation callbacks.
       * @param input The string containing the entity (or a continuation of the entity).
       * @param offset The current offset.
       * @returns The number of characters that were consumed, or -1 if the entity is incomplete.
       */
      stateNumericDecimal(input, offset) {
        const inputLength = input.length;
        let { result } = this;
        let { consumed } = this;
        while (offset < inputLength) {
          const digit = input.charCodeAt(offset) - CharCodes.ZERO;
          if (digit >>> 0 > 9) {
            this.result = result;
            this.consumed = consumed;
            return this.emitNumericEntity(digit + CharCodes.ZERO, 2);
          }
          result = result * 10 + digit;
          consumed += 1;
          offset += 1;
        }
        this.result = result;
        this.consumed = consumed;
        return -1;
      }
      /**
       * Validate and emit a numeric entity.
       *
       * Implements the logic from the `Hexademical character reference start
       * state` and `Numeric character reference end state` in the HTML spec.
       * @param lastCp The last code point of the entity. Used to see if the
       *               entity was terminated with a semicolon.
       * @param expectedLength The minimum number of characters that should be
       *                       consumed. Used to validate that at least one digit
       *                       was consumed.
       * @returns The number of characters that were consumed.
       */
      emitNumericEntity(lastCp, expectedLength) {
        if (this.consumed <= expectedLength) {
          this.errors?.absenceOfDigitsInNumericCharacterReference(this.consumed);
          return 0;
        }
        if (lastCp === CharCodes.SEMI) {
          this.consumed += 1;
        } else if (this.decodeMode === DecodingMode.Strict) {
          return 0;
        }
        this.emitCodePoint((this.decodeTree === xmlDecodeTree ? replaceCodePointXML : replaceCodePoint)(this.result), this.consumed);
        if (this.errors) {
          if (lastCp !== CharCodes.SEMI) {
            this.errors.missingSemicolonAfterCharacterReference();
          }
          this.errors.validateNumericCharacterReference(this.result);
        }
        return this.consumed;
      }
      /**
       * Flush locally-tracked walk state back to the fields, then emit the
       * recorded legacy match or reject (cold path — at most once per
       * entity). Called after failed navigation (leaf node, branch miss, or
       * compact-run mismatch). In attribute mode, reject if no legacy was
       * recorded at the current node, if we descended past it, or if the
       * pending input character is an invalid attribute terminator.
       * @param consumed Locally-tracked consumed count.
       * @param excess Locally-tracked excess count.
       * @param char Pending input character (may be the mismatching char).
       * @param valueLength Value length at the current trie node.
       */
      flushAndEmitLegacyOrReject(consumed, excess, char, valueLength) {
        this.consumed = consumed;
        this.excess = excess;
        return this.result === 0 || this.decodeMode === DecodingMode.Attribute && (valueLength === 0 || excess > 1 || isEntityInAttributeInvalidEnd(char)) ? 0 : this.emitNotTerminatedNamedEntity();
      }
      /**
       * Parses a named entity.
       *
       * Equivalent to the `Named character reference state` in the HTML spec.
       * @param input The string containing the entity (or a continuation of the entity).
       * @param offset The current offset.
       * @returns The number of characters that were consumed, or -1 if the entity is incomplete.
       */
      stateNamedEntity(input, offset) {
        const { decodeTree } = this;
        const inputLength = input.length;
        const isStrict = this.decodeMode === DecodingMode.Strict;
        let { treeIndex } = this;
        let { excess } = this;
        let { consumed } = this;
        let current = decodeTree[treeIndex];
        while (offset < inputLength) {
          while ((current & (BinTrieFlags.VALUE_LENGTH | BinTrieFlags.FLAG13)) === 0 && (current & BinTrieFlags.JUMP_TABLE) !== 0) {
            const char2 = input.charCodeAt(offset);
            const jumpOffset = current & BinTrieFlags.JUMP_TABLE;
            const branchCount = (current & BinTrieFlags.BRANCH_LENGTH) >> 7;
            if (branchCount === 0) {
              if (char2 !== jumpOffset) {
                return this.flushAndEmitLegacyOrReject(consumed, excess, char2, 0);
              }
              treeIndex += 1;
            } else {
              const slot = char2 - jumpOffset;
              if (slot >>> 0 >= branchCount) {
                return this.flushAndEmitLegacyOrReject(consumed, excess, char2, 0);
              }
              const stored = decodeTree[treeIndex + 1 + slot];
              if (stored === 0) {
                return this.flushAndEmitLegacyOrReject(consumed, excess, char2, 0);
              }
              treeIndex = treeIndex + branchCount + stored & 65535;
            }
            current = decodeTree[treeIndex];
            offset += 1;
            excess += 1;
            if (offset >= inputLength)
              break;
          }
          if (offset >= inputLength)
            break;
          if ((current & (BinTrieFlags.VALUE_LENGTH | BinTrieFlags.FLAG13)) === BinTrieFlags.FLAG13) {
            const runLength = (current & BinTrieFlags.BRANCH_LENGTH) >> 7;
            let { runConsumed } = this;
            if (runConsumed === 0) {
              const char2 = input.charCodeAt(offset);
              if (char2 !== (current & BinTrieFlags.JUMP_TABLE)) {
                return this.flushAndEmitLegacyOrReject(consumed, excess, char2, 0);
              }
              offset += 1;
              excess += 1;
              runConsumed = 1;
            }
            while (runConsumed < runLength) {
              if (offset >= inputLength) {
                this.treeIndex = treeIndex;
                this.excess = excess;
                this.consumed = consumed;
                this.runConsumed = runConsumed;
                return -1;
              }
              const charIndexInPacked = runConsumed - 1;
              const packedWord = decodeTree[treeIndex + 1 + (charIndexInPacked >> 1)];
              const expectedChar = packedWord >> ((charIndexInPacked & 1) << 3) & 255;
              const char2 = input.charCodeAt(offset);
              if (char2 !== expectedChar) {
                this.runConsumed = 0;
                return this.flushAndEmitLegacyOrReject(consumed, excess, char2, 0);
              }
              offset += 1;
              excess += 1;
              runConsumed += 1;
            }
            this.runConsumed = 0;
            treeIndex += 1 + (runLength >> 1);
            current = decodeTree[treeIndex];
            continue;
          }
          const valueLength = current >>> 14;
          const char = input.charCodeAt(offset);
          if (valueLength !== 0) {
            if (!isStrict && (current & BinTrieFlags.FLAG13) === 0) {
              this.result = treeIndex;
              consumed += excess - 1;
              excess = 1;
            }
            if (char === CharCodes.SEMI) {
              return this.emitNamedEntityData(treeIndex, valueLength, consumed + excess);
            }
            if (valueLength === 1) {
              return this.flushAndEmitLegacyOrReject(consumed, excess, char, valueLength);
            }
          }
          const next = determineBranch(decodeTree, current, treeIndex + (valueLength || 1), char);
          if (next < 0) {
            return this.flushAndEmitLegacyOrReject(consumed, excess, char, valueLength);
          }
          treeIndex = next;
          current = decodeTree[treeIndex];
          offset += 1;
          excess += 1;
        }
        if (!isStrict && current >>> 14 !== 0 && (current & BinTrieFlags.FLAG13) === 0) {
          this.result = treeIndex;
          consumed += excess - 1;
          excess = 1;
        }
        this.treeIndex = treeIndex;
        this.excess = excess;
        this.consumed = consumed;
        return -1;
      }
      /**
       * Emit a named entity that was not terminated with a semicolon.
       * @returns The number of characters consumed.
       */
      emitNotTerminatedNamedEntity() {
        const { result, decodeTree } = this;
        const valueLength = decodeTree[result] >>> 14;
        this.emitNamedEntityData(result, valueLength, this.consumed);
        this.errors?.missingSemicolonAfterCharacterReference();
        return this.consumed;
      }
      /**
       * Emit a named entity.
       * @param result The index of the entity in the decode tree.
       * @param valueLength Encoded value length (header plus any value words).
       * @param consumed The number of characters consumed.
       * @returns The number of characters consumed.
       */
      emitNamedEntityData(result, valueLength, consumed) {
        const { decodeTree } = this;
        this.emitCodePoint(valueLength === 1 ? decodeTree[result] & BinTrieFlags.VALUE_MASK : decodeTree[result + 1], consumed);
        if (valueLength === 3) {
          this.emitCodePoint(decodeTree[result + 2], consumed);
        }
        return consumed;
      }
      /**
       * Signal to the parser that the end of the input was reached.
       *
       * Remaining data will be emitted and relevant errors will be produced.
       * @returns The number of characters consumed.
       */
      end() {
        switch (this.state) {
          case EntityDecoderState.NamedEntity: {
            return this.result !== 0 && (this.decodeMode !== DecodingMode.Attribute || this.result === this.treeIndex) ? this.emitNotTerminatedNamedEntity() : 0;
          }
          // Otherwise, emit a numeric entity if we have one.
          case EntityDecoderState.NumericDecimal: {
            return this.emitNumericEntity(0, 2);
          }
          case EntityDecoderState.NumericHex: {
            return this.emitNumericEntity(0, 3);
          }
          case EntityDecoderState.NumericStart: {
            this.errors?.absenceOfDigitsInNumericCharacterReference(this.consumed);
            return 0;
          }
          default: {
            return 0;
          }
        }
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/common/html.js
var html_exports = {};
__export(html_exports, {
  ATTRS: () => ATTRS,
  DOCUMENT_MODE: () => DOCUMENT_MODE,
  NS: () => NS,
  NUMBERED_HEADERS: () => NUMBERED_HEADERS,
  SPECIAL_ELEMENTS: () => SPECIAL_ELEMENTS,
  TAG_ID: () => TAG_ID,
  TAG_NAMES: () => TAG_NAMES,
  getTagID: () => getTagID,
  hasUnescapedText: () => hasUnescapedText
});
function getTagID(tagName) {
  var _a;
  return (_a = TAG_NAME_TO_ID.get(tagName)) !== null && _a !== void 0 ? _a : TAG_ID.UNKNOWN;
}
function hasUnescapedText(tn, scriptingEnabled) {
  return UNESCAPED_TEXT.has(tn) || scriptingEnabled && tn === TAG_NAMES.NOSCRIPT;
}
var NS, ATTRS, DOCUMENT_MODE, TAG_NAMES, TAG_ID, TAG_NAME_TO_ID, $, SPECIAL_ELEMENTS, NUMBERED_HEADERS, UNESCAPED_TEXT;
var init_html = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/common/html.js"() {
    (function(NS2) {
      NS2["HTML"] = "http://www.w3.org/1999/xhtml";
      NS2["MATHML"] = "http://www.w3.org/1998/Math/MathML";
      NS2["SVG"] = "http://www.w3.org/2000/svg";
      NS2["XLINK"] = "http://www.w3.org/1999/xlink";
      NS2["XML"] = "http://www.w3.org/XML/1998/namespace";
      NS2["XMLNS"] = "http://www.w3.org/2000/xmlns/";
    })(NS || (NS = {}));
    (function(ATTRS2) {
      ATTRS2["TYPE"] = "type";
      ATTRS2["ACTION"] = "action";
      ATTRS2["ENCODING"] = "encoding";
      ATTRS2["PROMPT"] = "prompt";
      ATTRS2["NAME"] = "name";
      ATTRS2["COLOR"] = "color";
      ATTRS2["FACE"] = "face";
      ATTRS2["SIZE"] = "size";
    })(ATTRS || (ATTRS = {}));
    (function(DOCUMENT_MODE2) {
      DOCUMENT_MODE2["NO_QUIRKS"] = "no-quirks";
      DOCUMENT_MODE2["QUIRKS"] = "quirks";
      DOCUMENT_MODE2["LIMITED_QUIRKS"] = "limited-quirks";
    })(DOCUMENT_MODE || (DOCUMENT_MODE = {}));
    (function(TAG_NAMES2) {
      TAG_NAMES2["A"] = "a";
      TAG_NAMES2["ADDRESS"] = "address";
      TAG_NAMES2["ANNOTATION_XML"] = "annotation-xml";
      TAG_NAMES2["APPLET"] = "applet";
      TAG_NAMES2["AREA"] = "area";
      TAG_NAMES2["ARTICLE"] = "article";
      TAG_NAMES2["ASIDE"] = "aside";
      TAG_NAMES2["B"] = "b";
      TAG_NAMES2["BASE"] = "base";
      TAG_NAMES2["BASEFONT"] = "basefont";
      TAG_NAMES2["BGSOUND"] = "bgsound";
      TAG_NAMES2["BIG"] = "big";
      TAG_NAMES2["BLOCKQUOTE"] = "blockquote";
      TAG_NAMES2["BODY"] = "body";
      TAG_NAMES2["BR"] = "br";
      TAG_NAMES2["BUTTON"] = "button";
      TAG_NAMES2["CAPTION"] = "caption";
      TAG_NAMES2["CENTER"] = "center";
      TAG_NAMES2["CODE"] = "code";
      TAG_NAMES2["COL"] = "col";
      TAG_NAMES2["COLGROUP"] = "colgroup";
      TAG_NAMES2["DD"] = "dd";
      TAG_NAMES2["DESC"] = "desc";
      TAG_NAMES2["DETAILS"] = "details";
      TAG_NAMES2["DIALOG"] = "dialog";
      TAG_NAMES2["DIR"] = "dir";
      TAG_NAMES2["DIV"] = "div";
      TAG_NAMES2["DL"] = "dl";
      TAG_NAMES2["DT"] = "dt";
      TAG_NAMES2["EM"] = "em";
      TAG_NAMES2["EMBED"] = "embed";
      TAG_NAMES2["FIELDSET"] = "fieldset";
      TAG_NAMES2["FIGCAPTION"] = "figcaption";
      TAG_NAMES2["FIGURE"] = "figure";
      TAG_NAMES2["FONT"] = "font";
      TAG_NAMES2["FOOTER"] = "footer";
      TAG_NAMES2["FOREIGN_OBJECT"] = "foreignObject";
      TAG_NAMES2["FORM"] = "form";
      TAG_NAMES2["FRAME"] = "frame";
      TAG_NAMES2["FRAMESET"] = "frameset";
      TAG_NAMES2["H1"] = "h1";
      TAG_NAMES2["H2"] = "h2";
      TAG_NAMES2["H3"] = "h3";
      TAG_NAMES2["H4"] = "h4";
      TAG_NAMES2["H5"] = "h5";
      TAG_NAMES2["H6"] = "h6";
      TAG_NAMES2["HEAD"] = "head";
      TAG_NAMES2["HEADER"] = "header";
      TAG_NAMES2["HGROUP"] = "hgroup";
      TAG_NAMES2["HR"] = "hr";
      TAG_NAMES2["HTML"] = "html";
      TAG_NAMES2["I"] = "i";
      TAG_NAMES2["IMG"] = "img";
      TAG_NAMES2["IMAGE"] = "image";
      TAG_NAMES2["INPUT"] = "input";
      TAG_NAMES2["IFRAME"] = "iframe";
      TAG_NAMES2["KEYGEN"] = "keygen";
      TAG_NAMES2["LABEL"] = "label";
      TAG_NAMES2["LI"] = "li";
      TAG_NAMES2["LINK"] = "link";
      TAG_NAMES2["LISTING"] = "listing";
      TAG_NAMES2["MAIN"] = "main";
      TAG_NAMES2["MALIGNMARK"] = "malignmark";
      TAG_NAMES2["MARQUEE"] = "marquee";
      TAG_NAMES2["MATH"] = "math";
      TAG_NAMES2["MENU"] = "menu";
      TAG_NAMES2["META"] = "meta";
      TAG_NAMES2["MGLYPH"] = "mglyph";
      TAG_NAMES2["MI"] = "mi";
      TAG_NAMES2["MO"] = "mo";
      TAG_NAMES2["MN"] = "mn";
      TAG_NAMES2["MS"] = "ms";
      TAG_NAMES2["MTEXT"] = "mtext";
      TAG_NAMES2["NAV"] = "nav";
      TAG_NAMES2["NOBR"] = "nobr";
      TAG_NAMES2["NOFRAMES"] = "noframes";
      TAG_NAMES2["NOEMBED"] = "noembed";
      TAG_NAMES2["NOSCRIPT"] = "noscript";
      TAG_NAMES2["OBJECT"] = "object";
      TAG_NAMES2["OL"] = "ol";
      TAG_NAMES2["OPTGROUP"] = "optgroup";
      TAG_NAMES2["OPTION"] = "option";
      TAG_NAMES2["P"] = "p";
      TAG_NAMES2["PARAM"] = "param";
      TAG_NAMES2["PLAINTEXT"] = "plaintext";
      TAG_NAMES2["PRE"] = "pre";
      TAG_NAMES2["RB"] = "rb";
      TAG_NAMES2["RP"] = "rp";
      TAG_NAMES2["RT"] = "rt";
      TAG_NAMES2["RTC"] = "rtc";
      TAG_NAMES2["RUBY"] = "ruby";
      TAG_NAMES2["S"] = "s";
      TAG_NAMES2["SCRIPT"] = "script";
      TAG_NAMES2["SEARCH"] = "search";
      TAG_NAMES2["SECTION"] = "section";
      TAG_NAMES2["SELECT"] = "select";
      TAG_NAMES2["SOURCE"] = "source";
      TAG_NAMES2["SMALL"] = "small";
      TAG_NAMES2["SPAN"] = "span";
      TAG_NAMES2["STRIKE"] = "strike";
      TAG_NAMES2["STRONG"] = "strong";
      TAG_NAMES2["STYLE"] = "style";
      TAG_NAMES2["SUB"] = "sub";
      TAG_NAMES2["SUMMARY"] = "summary";
      TAG_NAMES2["SUP"] = "sup";
      TAG_NAMES2["TABLE"] = "table";
      TAG_NAMES2["TBODY"] = "tbody";
      TAG_NAMES2["TEMPLATE"] = "template";
      TAG_NAMES2["TEXTAREA"] = "textarea";
      TAG_NAMES2["TFOOT"] = "tfoot";
      TAG_NAMES2["TD"] = "td";
      TAG_NAMES2["TH"] = "th";
      TAG_NAMES2["THEAD"] = "thead";
      TAG_NAMES2["TITLE"] = "title";
      TAG_NAMES2["TR"] = "tr";
      TAG_NAMES2["TRACK"] = "track";
      TAG_NAMES2["TT"] = "tt";
      TAG_NAMES2["U"] = "u";
      TAG_NAMES2["UL"] = "ul";
      TAG_NAMES2["SVG"] = "svg";
      TAG_NAMES2["VAR"] = "var";
      TAG_NAMES2["WBR"] = "wbr";
      TAG_NAMES2["XMP"] = "xmp";
    })(TAG_NAMES || (TAG_NAMES = {}));
    (function(TAG_ID2) {
      TAG_ID2[TAG_ID2["UNKNOWN"] = 0] = "UNKNOWN";
      TAG_ID2[TAG_ID2["A"] = 1] = "A";
      TAG_ID2[TAG_ID2["ADDRESS"] = 2] = "ADDRESS";
      TAG_ID2[TAG_ID2["ANNOTATION_XML"] = 3] = "ANNOTATION_XML";
      TAG_ID2[TAG_ID2["APPLET"] = 4] = "APPLET";
      TAG_ID2[TAG_ID2["AREA"] = 5] = "AREA";
      TAG_ID2[TAG_ID2["ARTICLE"] = 6] = "ARTICLE";
      TAG_ID2[TAG_ID2["ASIDE"] = 7] = "ASIDE";
      TAG_ID2[TAG_ID2["B"] = 8] = "B";
      TAG_ID2[TAG_ID2["BASE"] = 9] = "BASE";
      TAG_ID2[TAG_ID2["BASEFONT"] = 10] = "BASEFONT";
      TAG_ID2[TAG_ID2["BGSOUND"] = 11] = "BGSOUND";
      TAG_ID2[TAG_ID2["BIG"] = 12] = "BIG";
      TAG_ID2[TAG_ID2["BLOCKQUOTE"] = 13] = "BLOCKQUOTE";
      TAG_ID2[TAG_ID2["BODY"] = 14] = "BODY";
      TAG_ID2[TAG_ID2["BR"] = 15] = "BR";
      TAG_ID2[TAG_ID2["BUTTON"] = 16] = "BUTTON";
      TAG_ID2[TAG_ID2["CAPTION"] = 17] = "CAPTION";
      TAG_ID2[TAG_ID2["CENTER"] = 18] = "CENTER";
      TAG_ID2[TAG_ID2["CODE"] = 19] = "CODE";
      TAG_ID2[TAG_ID2["COL"] = 20] = "COL";
      TAG_ID2[TAG_ID2["COLGROUP"] = 21] = "COLGROUP";
      TAG_ID2[TAG_ID2["DD"] = 22] = "DD";
      TAG_ID2[TAG_ID2["DESC"] = 23] = "DESC";
      TAG_ID2[TAG_ID2["DETAILS"] = 24] = "DETAILS";
      TAG_ID2[TAG_ID2["DIALOG"] = 25] = "DIALOG";
      TAG_ID2[TAG_ID2["DIR"] = 26] = "DIR";
      TAG_ID2[TAG_ID2["DIV"] = 27] = "DIV";
      TAG_ID2[TAG_ID2["DL"] = 28] = "DL";
      TAG_ID2[TAG_ID2["DT"] = 29] = "DT";
      TAG_ID2[TAG_ID2["EM"] = 30] = "EM";
      TAG_ID2[TAG_ID2["EMBED"] = 31] = "EMBED";
      TAG_ID2[TAG_ID2["FIELDSET"] = 32] = "FIELDSET";
      TAG_ID2[TAG_ID2["FIGCAPTION"] = 33] = "FIGCAPTION";
      TAG_ID2[TAG_ID2["FIGURE"] = 34] = "FIGURE";
      TAG_ID2[TAG_ID2["FONT"] = 35] = "FONT";
      TAG_ID2[TAG_ID2["FOOTER"] = 36] = "FOOTER";
      TAG_ID2[TAG_ID2["FOREIGN_OBJECT"] = 37] = "FOREIGN_OBJECT";
      TAG_ID2[TAG_ID2["FORM"] = 38] = "FORM";
      TAG_ID2[TAG_ID2["FRAME"] = 39] = "FRAME";
      TAG_ID2[TAG_ID2["FRAMESET"] = 40] = "FRAMESET";
      TAG_ID2[TAG_ID2["H1"] = 41] = "H1";
      TAG_ID2[TAG_ID2["H2"] = 42] = "H2";
      TAG_ID2[TAG_ID2["H3"] = 43] = "H3";
      TAG_ID2[TAG_ID2["H4"] = 44] = "H4";
      TAG_ID2[TAG_ID2["H5"] = 45] = "H5";
      TAG_ID2[TAG_ID2["H6"] = 46] = "H6";
      TAG_ID2[TAG_ID2["HEAD"] = 47] = "HEAD";
      TAG_ID2[TAG_ID2["HEADER"] = 48] = "HEADER";
      TAG_ID2[TAG_ID2["HGROUP"] = 49] = "HGROUP";
      TAG_ID2[TAG_ID2["HR"] = 50] = "HR";
      TAG_ID2[TAG_ID2["HTML"] = 51] = "HTML";
      TAG_ID2[TAG_ID2["I"] = 52] = "I";
      TAG_ID2[TAG_ID2["IMG"] = 53] = "IMG";
      TAG_ID2[TAG_ID2["IMAGE"] = 54] = "IMAGE";
      TAG_ID2[TAG_ID2["INPUT"] = 55] = "INPUT";
      TAG_ID2[TAG_ID2["IFRAME"] = 56] = "IFRAME";
      TAG_ID2[TAG_ID2["KEYGEN"] = 57] = "KEYGEN";
      TAG_ID2[TAG_ID2["LABEL"] = 58] = "LABEL";
      TAG_ID2[TAG_ID2["LI"] = 59] = "LI";
      TAG_ID2[TAG_ID2["LINK"] = 60] = "LINK";
      TAG_ID2[TAG_ID2["LISTING"] = 61] = "LISTING";
      TAG_ID2[TAG_ID2["MAIN"] = 62] = "MAIN";
      TAG_ID2[TAG_ID2["MALIGNMARK"] = 63] = "MALIGNMARK";
      TAG_ID2[TAG_ID2["MARQUEE"] = 64] = "MARQUEE";
      TAG_ID2[TAG_ID2["MATH"] = 65] = "MATH";
      TAG_ID2[TAG_ID2["MENU"] = 66] = "MENU";
      TAG_ID2[TAG_ID2["META"] = 67] = "META";
      TAG_ID2[TAG_ID2["MGLYPH"] = 68] = "MGLYPH";
      TAG_ID2[TAG_ID2["MI"] = 69] = "MI";
      TAG_ID2[TAG_ID2["MO"] = 70] = "MO";
      TAG_ID2[TAG_ID2["MN"] = 71] = "MN";
      TAG_ID2[TAG_ID2["MS"] = 72] = "MS";
      TAG_ID2[TAG_ID2["MTEXT"] = 73] = "MTEXT";
      TAG_ID2[TAG_ID2["NAV"] = 74] = "NAV";
      TAG_ID2[TAG_ID2["NOBR"] = 75] = "NOBR";
      TAG_ID2[TAG_ID2["NOFRAMES"] = 76] = "NOFRAMES";
      TAG_ID2[TAG_ID2["NOEMBED"] = 77] = "NOEMBED";
      TAG_ID2[TAG_ID2["NOSCRIPT"] = 78] = "NOSCRIPT";
      TAG_ID2[TAG_ID2["OBJECT"] = 79] = "OBJECT";
      TAG_ID2[TAG_ID2["OL"] = 80] = "OL";
      TAG_ID2[TAG_ID2["OPTGROUP"] = 81] = "OPTGROUP";
      TAG_ID2[TAG_ID2["OPTION"] = 82] = "OPTION";
      TAG_ID2[TAG_ID2["P"] = 83] = "P";
      TAG_ID2[TAG_ID2["PARAM"] = 84] = "PARAM";
      TAG_ID2[TAG_ID2["PLAINTEXT"] = 85] = "PLAINTEXT";
      TAG_ID2[TAG_ID2["PRE"] = 86] = "PRE";
      TAG_ID2[TAG_ID2["RB"] = 87] = "RB";
      TAG_ID2[TAG_ID2["RP"] = 88] = "RP";
      TAG_ID2[TAG_ID2["RT"] = 89] = "RT";
      TAG_ID2[TAG_ID2["RTC"] = 90] = "RTC";
      TAG_ID2[TAG_ID2["RUBY"] = 91] = "RUBY";
      TAG_ID2[TAG_ID2["S"] = 92] = "S";
      TAG_ID2[TAG_ID2["SCRIPT"] = 93] = "SCRIPT";
      TAG_ID2[TAG_ID2["SEARCH"] = 94] = "SEARCH";
      TAG_ID2[TAG_ID2["SECTION"] = 95] = "SECTION";
      TAG_ID2[TAG_ID2["SELECT"] = 96] = "SELECT";
      TAG_ID2[TAG_ID2["SOURCE"] = 97] = "SOURCE";
      TAG_ID2[TAG_ID2["SMALL"] = 98] = "SMALL";
      TAG_ID2[TAG_ID2["SPAN"] = 99] = "SPAN";
      TAG_ID2[TAG_ID2["STRIKE"] = 100] = "STRIKE";
      TAG_ID2[TAG_ID2["STRONG"] = 101] = "STRONG";
      TAG_ID2[TAG_ID2["STYLE"] = 102] = "STYLE";
      TAG_ID2[TAG_ID2["SUB"] = 103] = "SUB";
      TAG_ID2[TAG_ID2["SUMMARY"] = 104] = "SUMMARY";
      TAG_ID2[TAG_ID2["SUP"] = 105] = "SUP";
      TAG_ID2[TAG_ID2["TABLE"] = 106] = "TABLE";
      TAG_ID2[TAG_ID2["TBODY"] = 107] = "TBODY";
      TAG_ID2[TAG_ID2["TEMPLATE"] = 108] = "TEMPLATE";
      TAG_ID2[TAG_ID2["TEXTAREA"] = 109] = "TEXTAREA";
      TAG_ID2[TAG_ID2["TFOOT"] = 110] = "TFOOT";
      TAG_ID2[TAG_ID2["TD"] = 111] = "TD";
      TAG_ID2[TAG_ID2["TH"] = 112] = "TH";
      TAG_ID2[TAG_ID2["THEAD"] = 113] = "THEAD";
      TAG_ID2[TAG_ID2["TITLE"] = 114] = "TITLE";
      TAG_ID2[TAG_ID2["TR"] = 115] = "TR";
      TAG_ID2[TAG_ID2["TRACK"] = 116] = "TRACK";
      TAG_ID2[TAG_ID2["TT"] = 117] = "TT";
      TAG_ID2[TAG_ID2["U"] = 118] = "U";
      TAG_ID2[TAG_ID2["UL"] = 119] = "UL";
      TAG_ID2[TAG_ID2["SVG"] = 120] = "SVG";
      TAG_ID2[TAG_ID2["VAR"] = 121] = "VAR";
      TAG_ID2[TAG_ID2["WBR"] = 122] = "WBR";
      TAG_ID2[TAG_ID2["XMP"] = 123] = "XMP";
    })(TAG_ID || (TAG_ID = {}));
    TAG_NAME_TO_ID = /* @__PURE__ */ new Map([
      [TAG_NAMES.A, TAG_ID.A],
      [TAG_NAMES.ADDRESS, TAG_ID.ADDRESS],
      [TAG_NAMES.ANNOTATION_XML, TAG_ID.ANNOTATION_XML],
      [TAG_NAMES.APPLET, TAG_ID.APPLET],
      [TAG_NAMES.AREA, TAG_ID.AREA],
      [TAG_NAMES.ARTICLE, TAG_ID.ARTICLE],
      [TAG_NAMES.ASIDE, TAG_ID.ASIDE],
      [TAG_NAMES.B, TAG_ID.B],
      [TAG_NAMES.BASE, TAG_ID.BASE],
      [TAG_NAMES.BASEFONT, TAG_ID.BASEFONT],
      [TAG_NAMES.BGSOUND, TAG_ID.BGSOUND],
      [TAG_NAMES.BIG, TAG_ID.BIG],
      [TAG_NAMES.BLOCKQUOTE, TAG_ID.BLOCKQUOTE],
      [TAG_NAMES.BODY, TAG_ID.BODY],
      [TAG_NAMES.BR, TAG_ID.BR],
      [TAG_NAMES.BUTTON, TAG_ID.BUTTON],
      [TAG_NAMES.CAPTION, TAG_ID.CAPTION],
      [TAG_NAMES.CENTER, TAG_ID.CENTER],
      [TAG_NAMES.CODE, TAG_ID.CODE],
      [TAG_NAMES.COL, TAG_ID.COL],
      [TAG_NAMES.COLGROUP, TAG_ID.COLGROUP],
      [TAG_NAMES.DD, TAG_ID.DD],
      [TAG_NAMES.DESC, TAG_ID.DESC],
      [TAG_NAMES.DETAILS, TAG_ID.DETAILS],
      [TAG_NAMES.DIALOG, TAG_ID.DIALOG],
      [TAG_NAMES.DIR, TAG_ID.DIR],
      [TAG_NAMES.DIV, TAG_ID.DIV],
      [TAG_NAMES.DL, TAG_ID.DL],
      [TAG_NAMES.DT, TAG_ID.DT],
      [TAG_NAMES.EM, TAG_ID.EM],
      [TAG_NAMES.EMBED, TAG_ID.EMBED],
      [TAG_NAMES.FIELDSET, TAG_ID.FIELDSET],
      [TAG_NAMES.FIGCAPTION, TAG_ID.FIGCAPTION],
      [TAG_NAMES.FIGURE, TAG_ID.FIGURE],
      [TAG_NAMES.FONT, TAG_ID.FONT],
      [TAG_NAMES.FOOTER, TAG_ID.FOOTER],
      [TAG_NAMES.FOREIGN_OBJECT, TAG_ID.FOREIGN_OBJECT],
      [TAG_NAMES.FORM, TAG_ID.FORM],
      [TAG_NAMES.FRAME, TAG_ID.FRAME],
      [TAG_NAMES.FRAMESET, TAG_ID.FRAMESET],
      [TAG_NAMES.H1, TAG_ID.H1],
      [TAG_NAMES.H2, TAG_ID.H2],
      [TAG_NAMES.H3, TAG_ID.H3],
      [TAG_NAMES.H4, TAG_ID.H4],
      [TAG_NAMES.H5, TAG_ID.H5],
      [TAG_NAMES.H6, TAG_ID.H6],
      [TAG_NAMES.HEAD, TAG_ID.HEAD],
      [TAG_NAMES.HEADER, TAG_ID.HEADER],
      [TAG_NAMES.HGROUP, TAG_ID.HGROUP],
      [TAG_NAMES.HR, TAG_ID.HR],
      [TAG_NAMES.HTML, TAG_ID.HTML],
      [TAG_NAMES.I, TAG_ID.I],
      [TAG_NAMES.IMG, TAG_ID.IMG],
      [TAG_NAMES.IMAGE, TAG_ID.IMAGE],
      [TAG_NAMES.INPUT, TAG_ID.INPUT],
      [TAG_NAMES.IFRAME, TAG_ID.IFRAME],
      [TAG_NAMES.KEYGEN, TAG_ID.KEYGEN],
      [TAG_NAMES.LABEL, TAG_ID.LABEL],
      [TAG_NAMES.LI, TAG_ID.LI],
      [TAG_NAMES.LINK, TAG_ID.LINK],
      [TAG_NAMES.LISTING, TAG_ID.LISTING],
      [TAG_NAMES.MAIN, TAG_ID.MAIN],
      [TAG_NAMES.MALIGNMARK, TAG_ID.MALIGNMARK],
      [TAG_NAMES.MARQUEE, TAG_ID.MARQUEE],
      [TAG_NAMES.MATH, TAG_ID.MATH],
      [TAG_NAMES.MENU, TAG_ID.MENU],
      [TAG_NAMES.META, TAG_ID.META],
      [TAG_NAMES.MGLYPH, TAG_ID.MGLYPH],
      [TAG_NAMES.MI, TAG_ID.MI],
      [TAG_NAMES.MO, TAG_ID.MO],
      [TAG_NAMES.MN, TAG_ID.MN],
      [TAG_NAMES.MS, TAG_ID.MS],
      [TAG_NAMES.MTEXT, TAG_ID.MTEXT],
      [TAG_NAMES.NAV, TAG_ID.NAV],
      [TAG_NAMES.NOBR, TAG_ID.NOBR],
      [TAG_NAMES.NOFRAMES, TAG_ID.NOFRAMES],
      [TAG_NAMES.NOEMBED, TAG_ID.NOEMBED],
      [TAG_NAMES.NOSCRIPT, TAG_ID.NOSCRIPT],
      [TAG_NAMES.OBJECT, TAG_ID.OBJECT],
      [TAG_NAMES.OL, TAG_ID.OL],
      [TAG_NAMES.OPTGROUP, TAG_ID.OPTGROUP],
      [TAG_NAMES.OPTION, TAG_ID.OPTION],
      [TAG_NAMES.P, TAG_ID.P],
      [TAG_NAMES.PARAM, TAG_ID.PARAM],
      [TAG_NAMES.PLAINTEXT, TAG_ID.PLAINTEXT],
      [TAG_NAMES.PRE, TAG_ID.PRE],
      [TAG_NAMES.RB, TAG_ID.RB],
      [TAG_NAMES.RP, TAG_ID.RP],
      [TAG_NAMES.RT, TAG_ID.RT],
      [TAG_NAMES.RTC, TAG_ID.RTC],
      [TAG_NAMES.RUBY, TAG_ID.RUBY],
      [TAG_NAMES.S, TAG_ID.S],
      [TAG_NAMES.SCRIPT, TAG_ID.SCRIPT],
      [TAG_NAMES.SEARCH, TAG_ID.SEARCH],
      [TAG_NAMES.SECTION, TAG_ID.SECTION],
      [TAG_NAMES.SELECT, TAG_ID.SELECT],
      [TAG_NAMES.SOURCE, TAG_ID.SOURCE],
      [TAG_NAMES.SMALL, TAG_ID.SMALL],
      [TAG_NAMES.SPAN, TAG_ID.SPAN],
      [TAG_NAMES.STRIKE, TAG_ID.STRIKE],
      [TAG_NAMES.STRONG, TAG_ID.STRONG],
      [TAG_NAMES.STYLE, TAG_ID.STYLE],
      [TAG_NAMES.SUB, TAG_ID.SUB],
      [TAG_NAMES.SUMMARY, TAG_ID.SUMMARY],
      [TAG_NAMES.SUP, TAG_ID.SUP],
      [TAG_NAMES.TABLE, TAG_ID.TABLE],
      [TAG_NAMES.TBODY, TAG_ID.TBODY],
      [TAG_NAMES.TEMPLATE, TAG_ID.TEMPLATE],
      [TAG_NAMES.TEXTAREA, TAG_ID.TEXTAREA],
      [TAG_NAMES.TFOOT, TAG_ID.TFOOT],
      [TAG_NAMES.TD, TAG_ID.TD],
      [TAG_NAMES.TH, TAG_ID.TH],
      [TAG_NAMES.THEAD, TAG_ID.THEAD],
      [TAG_NAMES.TITLE, TAG_ID.TITLE],
      [TAG_NAMES.TR, TAG_ID.TR],
      [TAG_NAMES.TRACK, TAG_ID.TRACK],
      [TAG_NAMES.TT, TAG_ID.TT],
      [TAG_NAMES.U, TAG_ID.U],
      [TAG_NAMES.UL, TAG_ID.UL],
      [TAG_NAMES.SVG, TAG_ID.SVG],
      [TAG_NAMES.VAR, TAG_ID.VAR],
      [TAG_NAMES.WBR, TAG_ID.WBR],
      [TAG_NAMES.XMP, TAG_ID.XMP]
    ]);
    $ = TAG_ID;
    SPECIAL_ELEMENTS = {
      [NS.HTML]: /* @__PURE__ */ new Set([
        $.ADDRESS,
        $.APPLET,
        $.AREA,
        $.ARTICLE,
        $.ASIDE,
        $.BASE,
        $.BASEFONT,
        $.BGSOUND,
        $.BLOCKQUOTE,
        $.BODY,
        $.BR,
        $.BUTTON,
        $.CAPTION,
        $.CENTER,
        $.COL,
        $.COLGROUP,
        $.DD,
        $.DETAILS,
        $.DIR,
        $.DIV,
        $.DL,
        $.DT,
        $.EMBED,
        $.FIELDSET,
        $.FIGCAPTION,
        $.FIGURE,
        $.FOOTER,
        $.FORM,
        $.FRAME,
        $.FRAMESET,
        $.H1,
        $.H2,
        $.H3,
        $.H4,
        $.H5,
        $.H6,
        $.HEAD,
        $.HEADER,
        $.HGROUP,
        $.HR,
        $.HTML,
        $.IFRAME,
        $.IMG,
        $.INPUT,
        $.LI,
        $.LINK,
        $.LISTING,
        $.MAIN,
        $.MARQUEE,
        $.MENU,
        $.META,
        $.NAV,
        $.NOEMBED,
        $.NOFRAMES,
        $.NOSCRIPT,
        $.OBJECT,
        $.OL,
        $.P,
        $.PARAM,
        $.PLAINTEXT,
        $.PRE,
        $.SCRIPT,
        $.SECTION,
        $.SELECT,
        $.SOURCE,
        $.STYLE,
        $.SUMMARY,
        $.TABLE,
        $.TBODY,
        $.TD,
        $.TEMPLATE,
        $.TEXTAREA,
        $.TFOOT,
        $.TH,
        $.THEAD,
        $.TITLE,
        $.TR,
        $.TRACK,
        $.UL,
        $.WBR,
        $.XMP
      ]),
      [NS.MATHML]: /* @__PURE__ */ new Set([$.MI, $.MO, $.MN, $.MS, $.MTEXT, $.ANNOTATION_XML]),
      [NS.SVG]: /* @__PURE__ */ new Set([$.TITLE, $.FOREIGN_OBJECT, $.DESC]),
      [NS.XLINK]: /* @__PURE__ */ new Set(),
      [NS.XML]: /* @__PURE__ */ new Set(),
      [NS.XMLNS]: /* @__PURE__ */ new Set()
    };
    NUMBERED_HEADERS = /* @__PURE__ */ new Set([$.H1, $.H2, $.H3, $.H4, $.H5, $.H6]);
    UNESCAPED_TEXT = /* @__PURE__ */ new Set([
      TAG_NAMES.STYLE,
      TAG_NAMES.SCRIPT,
      TAG_NAMES.XMP,
      TAG_NAMES.IFRAME,
      TAG_NAMES.NOEMBED,
      TAG_NAMES.NOFRAMES,
      TAG_NAMES.PLAINTEXT
    ]);
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/tokenizer/index.js
function isAsciiDigit(cp) {
  return cp >= CODE_POINTS.DIGIT_0 && cp <= CODE_POINTS.DIGIT_9;
}
function isAsciiUpper(cp) {
  return cp >= CODE_POINTS.LATIN_CAPITAL_A && cp <= CODE_POINTS.LATIN_CAPITAL_Z;
}
function isAsciiLower(cp) {
  return cp >= CODE_POINTS.LATIN_SMALL_A && cp <= CODE_POINTS.LATIN_SMALL_Z;
}
function isAsciiLetter(cp) {
  return isAsciiLower(cp) || isAsciiUpper(cp);
}
function isAsciiAlphaNumeric(cp) {
  return isAsciiLetter(cp) || isAsciiDigit(cp);
}
function toAsciiLower(cp) {
  return cp + 32;
}
function isWhitespace(cp) {
  return cp === CODE_POINTS.SPACE || cp === CODE_POINTS.LINE_FEED || cp === CODE_POINTS.TABULATION || cp === CODE_POINTS.FORM_FEED;
}
function isScriptDataDoubleEscapeSequenceEnd(cp) {
  return isWhitespace(cp) || cp === CODE_POINTS.SOLIDUS || cp === CODE_POINTS.GREATER_THAN_SIGN;
}
function getErrorForNumericCharacterReference(code) {
  if (code === CODE_POINTS.NULL) {
    return ERR.nullCharacterReference;
  } else if (code > 1114111) {
    return ERR.characterReferenceOutsideUnicodeRange;
  } else if (isSurrogate(code)) {
    return ERR.surrogateCharacterReference;
  } else if (isUndefinedCodePoint(code)) {
    return ERR.noncharacterCharacterReference;
  } else if (isControlCodePoint(code) || code === CODE_POINTS.CARRIAGE_RETURN) {
    return ERR.controlCharacterReference;
  }
  return null;
}
var State, TokenizerMode, Tokenizer;
var init_tokenizer = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/tokenizer/index.js"() {
    init_preprocessor();
    init_unicode();
    init_token();
    init_decode();
    init_error_codes();
    init_html();
    (function(State2) {
      State2[State2["DATA"] = 0] = "DATA";
      State2[State2["RCDATA"] = 1] = "RCDATA";
      State2[State2["RAWTEXT"] = 2] = "RAWTEXT";
      State2[State2["SCRIPT_DATA"] = 3] = "SCRIPT_DATA";
      State2[State2["PLAINTEXT"] = 4] = "PLAINTEXT";
      State2[State2["TAG_OPEN"] = 5] = "TAG_OPEN";
      State2[State2["END_TAG_OPEN"] = 6] = "END_TAG_OPEN";
      State2[State2["TAG_NAME"] = 7] = "TAG_NAME";
      State2[State2["RCDATA_LESS_THAN_SIGN"] = 8] = "RCDATA_LESS_THAN_SIGN";
      State2[State2["RCDATA_END_TAG_OPEN"] = 9] = "RCDATA_END_TAG_OPEN";
      State2[State2["RCDATA_END_TAG_NAME"] = 10] = "RCDATA_END_TAG_NAME";
      State2[State2["RAWTEXT_LESS_THAN_SIGN"] = 11] = "RAWTEXT_LESS_THAN_SIGN";
      State2[State2["RAWTEXT_END_TAG_OPEN"] = 12] = "RAWTEXT_END_TAG_OPEN";
      State2[State2["RAWTEXT_END_TAG_NAME"] = 13] = "RAWTEXT_END_TAG_NAME";
      State2[State2["SCRIPT_DATA_LESS_THAN_SIGN"] = 14] = "SCRIPT_DATA_LESS_THAN_SIGN";
      State2[State2["SCRIPT_DATA_END_TAG_OPEN"] = 15] = "SCRIPT_DATA_END_TAG_OPEN";
      State2[State2["SCRIPT_DATA_END_TAG_NAME"] = 16] = "SCRIPT_DATA_END_TAG_NAME";
      State2[State2["SCRIPT_DATA_ESCAPE_START"] = 17] = "SCRIPT_DATA_ESCAPE_START";
      State2[State2["SCRIPT_DATA_ESCAPE_START_DASH"] = 18] = "SCRIPT_DATA_ESCAPE_START_DASH";
      State2[State2["SCRIPT_DATA_ESCAPED"] = 19] = "SCRIPT_DATA_ESCAPED";
      State2[State2["SCRIPT_DATA_ESCAPED_DASH"] = 20] = "SCRIPT_DATA_ESCAPED_DASH";
      State2[State2["SCRIPT_DATA_ESCAPED_DASH_DASH"] = 21] = "SCRIPT_DATA_ESCAPED_DASH_DASH";
      State2[State2["SCRIPT_DATA_ESCAPED_LESS_THAN_SIGN"] = 22] = "SCRIPT_DATA_ESCAPED_LESS_THAN_SIGN";
      State2[State2["SCRIPT_DATA_ESCAPED_END_TAG_OPEN"] = 23] = "SCRIPT_DATA_ESCAPED_END_TAG_OPEN";
      State2[State2["SCRIPT_DATA_ESCAPED_END_TAG_NAME"] = 24] = "SCRIPT_DATA_ESCAPED_END_TAG_NAME";
      State2[State2["SCRIPT_DATA_DOUBLE_ESCAPE_START"] = 25] = "SCRIPT_DATA_DOUBLE_ESCAPE_START";
      State2[State2["SCRIPT_DATA_DOUBLE_ESCAPED"] = 26] = "SCRIPT_DATA_DOUBLE_ESCAPED";
      State2[State2["SCRIPT_DATA_DOUBLE_ESCAPED_DASH"] = 27] = "SCRIPT_DATA_DOUBLE_ESCAPED_DASH";
      State2[State2["SCRIPT_DATA_DOUBLE_ESCAPED_DASH_DASH"] = 28] = "SCRIPT_DATA_DOUBLE_ESCAPED_DASH_DASH";
      State2[State2["SCRIPT_DATA_DOUBLE_ESCAPED_LESS_THAN_SIGN"] = 29] = "SCRIPT_DATA_DOUBLE_ESCAPED_LESS_THAN_SIGN";
      State2[State2["SCRIPT_DATA_DOUBLE_ESCAPE_END"] = 30] = "SCRIPT_DATA_DOUBLE_ESCAPE_END";
      State2[State2["BEFORE_ATTRIBUTE_NAME"] = 31] = "BEFORE_ATTRIBUTE_NAME";
      State2[State2["ATTRIBUTE_NAME"] = 32] = "ATTRIBUTE_NAME";
      State2[State2["AFTER_ATTRIBUTE_NAME"] = 33] = "AFTER_ATTRIBUTE_NAME";
      State2[State2["BEFORE_ATTRIBUTE_VALUE"] = 34] = "BEFORE_ATTRIBUTE_VALUE";
      State2[State2["ATTRIBUTE_VALUE_DOUBLE_QUOTED"] = 35] = "ATTRIBUTE_VALUE_DOUBLE_QUOTED";
      State2[State2["ATTRIBUTE_VALUE_SINGLE_QUOTED"] = 36] = "ATTRIBUTE_VALUE_SINGLE_QUOTED";
      State2[State2["ATTRIBUTE_VALUE_UNQUOTED"] = 37] = "ATTRIBUTE_VALUE_UNQUOTED";
      State2[State2["AFTER_ATTRIBUTE_VALUE_QUOTED"] = 38] = "AFTER_ATTRIBUTE_VALUE_QUOTED";
      State2[State2["SELF_CLOSING_START_TAG"] = 39] = "SELF_CLOSING_START_TAG";
      State2[State2["BOGUS_COMMENT"] = 40] = "BOGUS_COMMENT";
      State2[State2["MARKUP_DECLARATION_OPEN"] = 41] = "MARKUP_DECLARATION_OPEN";
      State2[State2["COMMENT_START"] = 42] = "COMMENT_START";
      State2[State2["COMMENT_START_DASH"] = 43] = "COMMENT_START_DASH";
      State2[State2["COMMENT"] = 44] = "COMMENT";
      State2[State2["COMMENT_LESS_THAN_SIGN"] = 45] = "COMMENT_LESS_THAN_SIGN";
      State2[State2["COMMENT_LESS_THAN_SIGN_BANG"] = 46] = "COMMENT_LESS_THAN_SIGN_BANG";
      State2[State2["COMMENT_LESS_THAN_SIGN_BANG_DASH"] = 47] = "COMMENT_LESS_THAN_SIGN_BANG_DASH";
      State2[State2["COMMENT_LESS_THAN_SIGN_BANG_DASH_DASH"] = 48] = "COMMENT_LESS_THAN_SIGN_BANG_DASH_DASH";
      State2[State2["COMMENT_END_DASH"] = 49] = "COMMENT_END_DASH";
      State2[State2["COMMENT_END"] = 50] = "COMMENT_END";
      State2[State2["COMMENT_END_BANG"] = 51] = "COMMENT_END_BANG";
      State2[State2["DOCTYPE"] = 52] = "DOCTYPE";
      State2[State2["BEFORE_DOCTYPE_NAME"] = 53] = "BEFORE_DOCTYPE_NAME";
      State2[State2["DOCTYPE_NAME"] = 54] = "DOCTYPE_NAME";
      State2[State2["AFTER_DOCTYPE_NAME"] = 55] = "AFTER_DOCTYPE_NAME";
      State2[State2["AFTER_DOCTYPE_PUBLIC_KEYWORD"] = 56] = "AFTER_DOCTYPE_PUBLIC_KEYWORD";
      State2[State2["BEFORE_DOCTYPE_PUBLIC_IDENTIFIER"] = 57] = "BEFORE_DOCTYPE_PUBLIC_IDENTIFIER";
      State2[State2["DOCTYPE_PUBLIC_IDENTIFIER_DOUBLE_QUOTED"] = 58] = "DOCTYPE_PUBLIC_IDENTIFIER_DOUBLE_QUOTED";
      State2[State2["DOCTYPE_PUBLIC_IDENTIFIER_SINGLE_QUOTED"] = 59] = "DOCTYPE_PUBLIC_IDENTIFIER_SINGLE_QUOTED";
      State2[State2["AFTER_DOCTYPE_PUBLIC_IDENTIFIER"] = 60] = "AFTER_DOCTYPE_PUBLIC_IDENTIFIER";
      State2[State2["BETWEEN_DOCTYPE_PUBLIC_AND_SYSTEM_IDENTIFIERS"] = 61] = "BETWEEN_DOCTYPE_PUBLIC_AND_SYSTEM_IDENTIFIERS";
      State2[State2["AFTER_DOCTYPE_SYSTEM_KEYWORD"] = 62] = "AFTER_DOCTYPE_SYSTEM_KEYWORD";
      State2[State2["BEFORE_DOCTYPE_SYSTEM_IDENTIFIER"] = 63] = "BEFORE_DOCTYPE_SYSTEM_IDENTIFIER";
      State2[State2["DOCTYPE_SYSTEM_IDENTIFIER_DOUBLE_QUOTED"] = 64] = "DOCTYPE_SYSTEM_IDENTIFIER_DOUBLE_QUOTED";
      State2[State2["DOCTYPE_SYSTEM_IDENTIFIER_SINGLE_QUOTED"] = 65] = "DOCTYPE_SYSTEM_IDENTIFIER_SINGLE_QUOTED";
      State2[State2["AFTER_DOCTYPE_SYSTEM_IDENTIFIER"] = 66] = "AFTER_DOCTYPE_SYSTEM_IDENTIFIER";
      State2[State2["BOGUS_DOCTYPE"] = 67] = "BOGUS_DOCTYPE";
      State2[State2["CDATA_SECTION"] = 68] = "CDATA_SECTION";
      State2[State2["CDATA_SECTION_BRACKET"] = 69] = "CDATA_SECTION_BRACKET";
      State2[State2["CDATA_SECTION_END"] = 70] = "CDATA_SECTION_END";
      State2[State2["CHARACTER_REFERENCE"] = 71] = "CHARACTER_REFERENCE";
      State2[State2["AMBIGUOUS_AMPERSAND"] = 72] = "AMBIGUOUS_AMPERSAND";
    })(State || (State = {}));
    TokenizerMode = {
      DATA: State.DATA,
      RCDATA: State.RCDATA,
      RAWTEXT: State.RAWTEXT,
      SCRIPT_DATA: State.SCRIPT_DATA,
      PLAINTEXT: State.PLAINTEXT,
      CDATA_SECTION: State.CDATA_SECTION
    };
    Tokenizer = class {
      constructor(options, handler) {
        this.options = options;
        this.handler = handler;
        this.paused = false;
        this.inLoop = false;
        this.inForeignNode = false;
        this.lastStartTagName = "";
        this.active = false;
        this.state = State.DATA;
        this.returnState = State.DATA;
        this.entityStartPos = 0;
        this.consumedAfterSnapshot = -1;
        this.currentCharacterToken = null;
        this.currentToken = null;
        this.currentAttr = { name: "", value: "" };
        this.preprocessor = new Preprocessor(handler);
        this.currentLocation = this.getCurrentLocation(-1);
        this.entityDecoder = new EntityDecoder(htmlDecodeTree, (cp, consumed) => {
          this.preprocessor.pos = this.entityStartPos + consumed - 1;
          this._flushCodePointConsumedAsCharacterReference(cp);
        }, handler.onParseError ? {
          missingSemicolonAfterCharacterReference: () => {
            this._err(ERR.missingSemicolonAfterCharacterReference, 1);
          },
          absenceOfDigitsInNumericCharacterReference: (consumed) => {
            this._err(ERR.absenceOfDigitsInNumericCharacterReference, this.entityStartPos - this.preprocessor.pos + consumed);
          },
          validateNumericCharacterReference: (code) => {
            const error = getErrorForNumericCharacterReference(code);
            if (error)
              this._err(error, 1);
          }
        } : void 0);
      }
      //Errors
      _err(code, cpOffset = 0) {
        var _a, _b;
        (_b = (_a = this.handler).onParseError) === null || _b === void 0 ? void 0 : _b.call(_a, this.preprocessor.getError(code, cpOffset));
      }
      // NOTE: `offset` may never run across line boundaries.
      getCurrentLocation(offset) {
        if (!this.options.sourceCodeLocationInfo) {
          return null;
        }
        return {
          startLine: this.preprocessor.line,
          startCol: this.preprocessor.col - offset,
          startOffset: this.preprocessor.offset - offset,
          endLine: -1,
          endCol: -1,
          endOffset: -1
        };
      }
      _runParsingLoop() {
        if (this.inLoop)
          return;
        this.inLoop = true;
        while (this.active && !this.paused) {
          this.consumedAfterSnapshot = 0;
          const cp = this._consume();
          if (!this._ensureHibernation()) {
            this._callState(cp);
          }
        }
        this.inLoop = false;
      }
      //API
      pause() {
        this.paused = true;
      }
      resume(writeCallback) {
        if (!this.paused) {
          throw new Error("Parser was already resumed");
        }
        this.paused = false;
        if (this.inLoop)
          return;
        this._runParsingLoop();
        if (!this.paused) {
          writeCallback === null || writeCallback === void 0 ? void 0 : writeCallback();
        }
      }
      write(chunk, isLastChunk, writeCallback) {
        this.active = true;
        this.preprocessor.write(chunk, isLastChunk);
        this._runParsingLoop();
        if (!this.paused) {
          writeCallback === null || writeCallback === void 0 ? void 0 : writeCallback();
        }
      }
      insertHtmlAtCurrentPos(chunk) {
        this.active = true;
        this.preprocessor.insertHtmlAtCurrentPos(chunk);
        this._runParsingLoop();
      }
      //Hibernation
      _ensureHibernation() {
        if (this.preprocessor.endOfChunkHit) {
          this.preprocessor.retreat(this.consumedAfterSnapshot);
          this.consumedAfterSnapshot = 0;
          this.active = false;
          return true;
        }
        return false;
      }
      //Consumption
      _consume() {
        this.consumedAfterSnapshot++;
        return this.preprocessor.advance();
      }
      _advanceBy(count2) {
        this.consumedAfterSnapshot += count2;
        for (let i = 0; i < count2; i++) {
          this.preprocessor.advance();
        }
      }
      _consumeSequenceIfMatch(pattern, caseSensitive) {
        if (this.preprocessor.startsWith(pattern, caseSensitive)) {
          this._advanceBy(pattern.length - 1);
          return true;
        }
        return false;
      }
      //Token creation
      _createStartTagToken() {
        this.currentToken = {
          type: TokenType.START_TAG,
          tagName: "",
          tagID: TAG_ID.UNKNOWN,
          selfClosing: false,
          ackSelfClosing: false,
          attrs: [],
          location: this.getCurrentLocation(1)
        };
      }
      _createEndTagToken() {
        this.currentToken = {
          type: TokenType.END_TAG,
          tagName: "",
          tagID: TAG_ID.UNKNOWN,
          selfClosing: false,
          ackSelfClosing: false,
          attrs: [],
          location: this.getCurrentLocation(2)
        };
      }
      _createCommentToken(offset) {
        this.currentToken = {
          type: TokenType.COMMENT,
          data: "",
          location: this.getCurrentLocation(offset)
        };
      }
      _createDoctypeToken(initialName) {
        this.currentToken = {
          type: TokenType.DOCTYPE,
          name: initialName,
          forceQuirks: false,
          publicId: null,
          systemId: null,
          location: this.currentLocation
        };
      }
      _createCharacterToken(type, chars) {
        this.currentCharacterToken = {
          type,
          chars,
          location: this.currentLocation
        };
      }
      //Tag attributes
      _createAttr(attrNameFirstCh) {
        this.currentAttr = {
          name: attrNameFirstCh,
          value: ""
        };
        this.currentLocation = this.getCurrentLocation(0);
      }
      _leaveAttrName() {
        var _a;
        var _b;
        const token = this.currentToken;
        if (getTokenAttr(token, this.currentAttr.name) === null) {
          token.attrs.push(this.currentAttr);
          if (token.location && this.currentLocation) {
            const attrLocations = (_a = (_b = token.location).attrs) !== null && _a !== void 0 ? _a : _b.attrs = /* @__PURE__ */ Object.create(null);
            attrLocations[this.currentAttr.name] = this.currentLocation;
            this._leaveAttrValue();
          }
        } else {
          this._err(ERR.duplicateAttribute);
        }
      }
      _leaveAttrValue() {
        if (this.currentLocation) {
          this.currentLocation.endLine = this.preprocessor.line;
          this.currentLocation.endCol = this.preprocessor.col;
          this.currentLocation.endOffset = this.preprocessor.offset;
        }
      }
      //Token emission
      prepareToken(ct) {
        this._emitCurrentCharacterToken(ct.location);
        this.currentToken = null;
        if (ct.location) {
          ct.location.endLine = this.preprocessor.line;
          ct.location.endCol = this.preprocessor.col + 1;
          ct.location.endOffset = this.preprocessor.offset + 1;
        }
        this.currentLocation = this.getCurrentLocation(-1);
      }
      emitCurrentTagToken() {
        const ct = this.currentToken;
        this.prepareToken(ct);
        ct.tagID = getTagID(ct.tagName);
        if (ct.type === TokenType.START_TAG) {
          this.lastStartTagName = ct.tagName;
          this.handler.onStartTag(ct);
        } else {
          if (ct.attrs.length > 0) {
            this._err(ERR.endTagWithAttributes);
          }
          if (ct.selfClosing) {
            this._err(ERR.endTagWithTrailingSolidus);
          }
          this.handler.onEndTag(ct);
        }
        this.preprocessor.dropParsedChunk();
      }
      emitCurrentComment(ct) {
        this.prepareToken(ct);
        this.handler.onComment(ct);
        this.preprocessor.dropParsedChunk();
      }
      emitCurrentDoctype(ct) {
        this.prepareToken(ct);
        this.handler.onDoctype(ct);
        this.preprocessor.dropParsedChunk();
      }
      _emitCurrentCharacterToken(nextLocation) {
        if (this.currentCharacterToken) {
          if (nextLocation && this.currentCharacterToken.location) {
            this.currentCharacterToken.location.endLine = nextLocation.startLine;
            this.currentCharacterToken.location.endCol = nextLocation.startCol;
            this.currentCharacterToken.location.endOffset = nextLocation.startOffset;
          }
          switch (this.currentCharacterToken.type) {
            case TokenType.CHARACTER: {
              this.handler.onCharacter(this.currentCharacterToken);
              break;
            }
            case TokenType.NULL_CHARACTER: {
              this.handler.onNullCharacter(this.currentCharacterToken);
              break;
            }
            case TokenType.WHITESPACE_CHARACTER: {
              this.handler.onWhitespaceCharacter(this.currentCharacterToken);
              break;
            }
          }
          this.currentCharacterToken = null;
        }
      }
      _emitEOFToken() {
        const location2 = this.getCurrentLocation(0);
        if (location2) {
          location2.endLine = location2.startLine;
          location2.endCol = location2.startCol;
          location2.endOffset = location2.startOffset;
        }
        this._emitCurrentCharacterToken(location2);
        this.handler.onEof({ type: TokenType.EOF, location: location2 });
        this.active = false;
      }
      //Characters emission
      //OPTIMIZATION: The specification uses only one type of character token (one token per character).
      //This causes a huge memory overhead and a lot of unnecessary parser loops. parse5 uses 3 groups of characters.
      //If we have a sequence of characters that belong to the same group, the parser can process it
      //as a single solid character token.
      //So, there are 3 types of character tokens in parse5:
      //1)TokenType.NULL_CHARACTER - \u0000-character sequences (e.g. '\u0000\u0000\u0000')
      //2)TokenType.WHITESPACE_CHARACTER - any whitespace/new-line character sequences (e.g. '\n  \r\t   \f')
      //3)TokenType.CHARACTER - any character sequence which don't belong to groups 1 and 2 (e.g. 'abcdef1234@@#$%^')
      _appendCharToCurrentCharacterToken(type, ch) {
        if (this.currentCharacterToken) {
          if (this.currentCharacterToken.type === type) {
            this.currentCharacterToken.chars += ch;
            return;
          } else {
            this.currentLocation = this.getCurrentLocation(0);
            this._emitCurrentCharacterToken(this.currentLocation);
            this.preprocessor.dropParsedChunk();
          }
        }
        this._createCharacterToken(type, ch);
      }
      _emitCodePoint(cp) {
        const type = isWhitespace(cp) ? TokenType.WHITESPACE_CHARACTER : cp === CODE_POINTS.NULL ? TokenType.NULL_CHARACTER : TokenType.CHARACTER;
        this._appendCharToCurrentCharacterToken(type, cp < 65536 ? String.fromCharCode(cp) : String.fromCodePoint(cp));
      }
      //NOTE: used when we emit characters explicitly.
      //This is always for non-whitespace and non-null characters, which allows us to avoid additional checks.
      _emitChars(ch) {
        this._appendCharToCurrentCharacterToken(TokenType.CHARACTER, ch);
      }
      // Character reference helpers
      _startCharacterReference() {
        this.returnState = this.state;
        this.state = State.CHARACTER_REFERENCE;
        this.entityStartPos = this.preprocessor.pos;
        this.entityDecoder.startEntity(this._isCharacterReferenceInAttribute() ? DecodingMode.Attribute : DecodingMode.Legacy);
      }
      _isCharacterReferenceInAttribute() {
        return this.returnState === State.ATTRIBUTE_VALUE_DOUBLE_QUOTED || this.returnState === State.ATTRIBUTE_VALUE_SINGLE_QUOTED || this.returnState === State.ATTRIBUTE_VALUE_UNQUOTED;
      }
      _flushCodePointConsumedAsCharacterReference(cp) {
        if (this._isCharacterReferenceInAttribute()) {
          this.currentAttr.value += String.fromCodePoint(cp);
        } else {
          this._emitCodePoint(cp);
        }
      }
      // Calling states this way turns out to be much faster than any other approach.
      _callState(cp) {
        switch (this.state) {
          case State.DATA: {
            this._stateData(cp);
            break;
          }
          case State.RCDATA: {
            this._stateRcdata(cp);
            break;
          }
          case State.RAWTEXT: {
            this._stateRawtext(cp);
            break;
          }
          case State.SCRIPT_DATA: {
            this._stateScriptData(cp);
            break;
          }
          case State.PLAINTEXT: {
            this._statePlaintext(cp);
            break;
          }
          case State.TAG_OPEN: {
            this._stateTagOpen(cp);
            break;
          }
          case State.END_TAG_OPEN: {
            this._stateEndTagOpen(cp);
            break;
          }
          case State.TAG_NAME: {
            this._stateTagName(cp);
            break;
          }
          case State.RCDATA_LESS_THAN_SIGN: {
            this._stateRcdataLessThanSign(cp);
            break;
          }
          case State.RCDATA_END_TAG_OPEN: {
            this._stateRcdataEndTagOpen(cp);
            break;
          }
          case State.RCDATA_END_TAG_NAME: {
            this._stateRcdataEndTagName(cp);
            break;
          }
          case State.RAWTEXT_LESS_THAN_SIGN: {
            this._stateRawtextLessThanSign(cp);
            break;
          }
          case State.RAWTEXT_END_TAG_OPEN: {
            this._stateRawtextEndTagOpen(cp);
            break;
          }
          case State.RAWTEXT_END_TAG_NAME: {
            this._stateRawtextEndTagName(cp);
            break;
          }
          case State.SCRIPT_DATA_LESS_THAN_SIGN: {
            this._stateScriptDataLessThanSign(cp);
            break;
          }
          case State.SCRIPT_DATA_END_TAG_OPEN: {
            this._stateScriptDataEndTagOpen(cp);
            break;
          }
          case State.SCRIPT_DATA_END_TAG_NAME: {
            this._stateScriptDataEndTagName(cp);
            break;
          }
          case State.SCRIPT_DATA_ESCAPE_START: {
            this._stateScriptDataEscapeStart(cp);
            break;
          }
          case State.SCRIPT_DATA_ESCAPE_START_DASH: {
            this._stateScriptDataEscapeStartDash(cp);
            break;
          }
          case State.SCRIPT_DATA_ESCAPED: {
            this._stateScriptDataEscaped(cp);
            break;
          }
          case State.SCRIPT_DATA_ESCAPED_DASH: {
            this._stateScriptDataEscapedDash(cp);
            break;
          }
          case State.SCRIPT_DATA_ESCAPED_DASH_DASH: {
            this._stateScriptDataEscapedDashDash(cp);
            break;
          }
          case State.SCRIPT_DATA_ESCAPED_LESS_THAN_SIGN: {
            this._stateScriptDataEscapedLessThanSign(cp);
            break;
          }
          case State.SCRIPT_DATA_ESCAPED_END_TAG_OPEN: {
            this._stateScriptDataEscapedEndTagOpen(cp);
            break;
          }
          case State.SCRIPT_DATA_ESCAPED_END_TAG_NAME: {
            this._stateScriptDataEscapedEndTagName(cp);
            break;
          }
          case State.SCRIPT_DATA_DOUBLE_ESCAPE_START: {
            this._stateScriptDataDoubleEscapeStart(cp);
            break;
          }
          case State.SCRIPT_DATA_DOUBLE_ESCAPED: {
            this._stateScriptDataDoubleEscaped(cp);
            break;
          }
          case State.SCRIPT_DATA_DOUBLE_ESCAPED_DASH: {
            this._stateScriptDataDoubleEscapedDash(cp);
            break;
          }
          case State.SCRIPT_DATA_DOUBLE_ESCAPED_DASH_DASH: {
            this._stateScriptDataDoubleEscapedDashDash(cp);
            break;
          }
          case State.SCRIPT_DATA_DOUBLE_ESCAPED_LESS_THAN_SIGN: {
            this._stateScriptDataDoubleEscapedLessThanSign(cp);
            break;
          }
          case State.SCRIPT_DATA_DOUBLE_ESCAPE_END: {
            this._stateScriptDataDoubleEscapeEnd(cp);
            break;
          }
          case State.BEFORE_ATTRIBUTE_NAME: {
            this._stateBeforeAttributeName(cp);
            break;
          }
          case State.ATTRIBUTE_NAME: {
            this._stateAttributeName(cp);
            break;
          }
          case State.AFTER_ATTRIBUTE_NAME: {
            this._stateAfterAttributeName(cp);
            break;
          }
          case State.BEFORE_ATTRIBUTE_VALUE: {
            this._stateBeforeAttributeValue(cp);
            break;
          }
          case State.ATTRIBUTE_VALUE_DOUBLE_QUOTED: {
            this._stateAttributeValueDoubleQuoted(cp);
            break;
          }
          case State.ATTRIBUTE_VALUE_SINGLE_QUOTED: {
            this._stateAttributeValueSingleQuoted(cp);
            break;
          }
          case State.ATTRIBUTE_VALUE_UNQUOTED: {
            this._stateAttributeValueUnquoted(cp);
            break;
          }
          case State.AFTER_ATTRIBUTE_VALUE_QUOTED: {
            this._stateAfterAttributeValueQuoted(cp);
            break;
          }
          case State.SELF_CLOSING_START_TAG: {
            this._stateSelfClosingStartTag(cp);
            break;
          }
          case State.BOGUS_COMMENT: {
            this._stateBogusComment(cp);
            break;
          }
          case State.MARKUP_DECLARATION_OPEN: {
            this._stateMarkupDeclarationOpen(cp);
            break;
          }
          case State.COMMENT_START: {
            this._stateCommentStart(cp);
            break;
          }
          case State.COMMENT_START_DASH: {
            this._stateCommentStartDash(cp);
            break;
          }
          case State.COMMENT: {
            this._stateComment(cp);
            break;
          }
          case State.COMMENT_LESS_THAN_SIGN: {
            this._stateCommentLessThanSign(cp);
            break;
          }
          case State.COMMENT_LESS_THAN_SIGN_BANG: {
            this._stateCommentLessThanSignBang(cp);
            break;
          }
          case State.COMMENT_LESS_THAN_SIGN_BANG_DASH: {
            this._stateCommentLessThanSignBangDash(cp);
            break;
          }
          case State.COMMENT_LESS_THAN_SIGN_BANG_DASH_DASH: {
            this._stateCommentLessThanSignBangDashDash(cp);
            break;
          }
          case State.COMMENT_END_DASH: {
            this._stateCommentEndDash(cp);
            break;
          }
          case State.COMMENT_END: {
            this._stateCommentEnd(cp);
            break;
          }
          case State.COMMENT_END_BANG: {
            this._stateCommentEndBang(cp);
            break;
          }
          case State.DOCTYPE: {
            this._stateDoctype(cp);
            break;
          }
          case State.BEFORE_DOCTYPE_NAME: {
            this._stateBeforeDoctypeName(cp);
            break;
          }
          case State.DOCTYPE_NAME: {
            this._stateDoctypeName(cp);
            break;
          }
          case State.AFTER_DOCTYPE_NAME: {
            this._stateAfterDoctypeName(cp);
            break;
          }
          case State.AFTER_DOCTYPE_PUBLIC_KEYWORD: {
            this._stateAfterDoctypePublicKeyword(cp);
            break;
          }
          case State.BEFORE_DOCTYPE_PUBLIC_IDENTIFIER: {
            this._stateBeforeDoctypePublicIdentifier(cp);
            break;
          }
          case State.DOCTYPE_PUBLIC_IDENTIFIER_DOUBLE_QUOTED: {
            this._stateDoctypePublicIdentifierDoubleQuoted(cp);
            break;
          }
          case State.DOCTYPE_PUBLIC_IDENTIFIER_SINGLE_QUOTED: {
            this._stateDoctypePublicIdentifierSingleQuoted(cp);
            break;
          }
          case State.AFTER_DOCTYPE_PUBLIC_IDENTIFIER: {
            this._stateAfterDoctypePublicIdentifier(cp);
            break;
          }
          case State.BETWEEN_DOCTYPE_PUBLIC_AND_SYSTEM_IDENTIFIERS: {
            this._stateBetweenDoctypePublicAndSystemIdentifiers(cp);
            break;
          }
          case State.AFTER_DOCTYPE_SYSTEM_KEYWORD: {
            this._stateAfterDoctypeSystemKeyword(cp);
            break;
          }
          case State.BEFORE_DOCTYPE_SYSTEM_IDENTIFIER: {
            this._stateBeforeDoctypeSystemIdentifier(cp);
            break;
          }
          case State.DOCTYPE_SYSTEM_IDENTIFIER_DOUBLE_QUOTED: {
            this._stateDoctypeSystemIdentifierDoubleQuoted(cp);
            break;
          }
          case State.DOCTYPE_SYSTEM_IDENTIFIER_SINGLE_QUOTED: {
            this._stateDoctypeSystemIdentifierSingleQuoted(cp);
            break;
          }
          case State.AFTER_DOCTYPE_SYSTEM_IDENTIFIER: {
            this._stateAfterDoctypeSystemIdentifier(cp);
            break;
          }
          case State.BOGUS_DOCTYPE: {
            this._stateBogusDoctype(cp);
            break;
          }
          case State.CDATA_SECTION: {
            this._stateCdataSection(cp);
            break;
          }
          case State.CDATA_SECTION_BRACKET: {
            this._stateCdataSectionBracket(cp);
            break;
          }
          case State.CDATA_SECTION_END: {
            this._stateCdataSectionEnd(cp);
            break;
          }
          case State.CHARACTER_REFERENCE: {
            this._stateCharacterReference();
            break;
          }
          case State.AMBIGUOUS_AMPERSAND: {
            this._stateAmbiguousAmpersand(cp);
            break;
          }
          default: {
            throw new Error("Unknown state");
          }
        }
      }
      // State machine
      // Data state
      //------------------------------------------------------------------
      _stateData(cp) {
        switch (cp) {
          case CODE_POINTS.LESS_THAN_SIGN: {
            this.state = State.TAG_OPEN;
            break;
          }
          case CODE_POINTS.AMPERSAND: {
            this._startCharacterReference();
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            this._emitCodePoint(cp);
            break;
          }
          case CODE_POINTS.EOF: {
            this._emitEOFToken();
            break;
          }
          default: {
            this._emitCodePoint(cp);
          }
        }
      }
      //  RCDATA state
      //------------------------------------------------------------------
      _stateRcdata(cp) {
        switch (cp) {
          case CODE_POINTS.AMPERSAND: {
            this._startCharacterReference();
            break;
          }
          case CODE_POINTS.LESS_THAN_SIGN: {
            this.state = State.RCDATA_LESS_THAN_SIGN;
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            this._emitChars(REPLACEMENT_CHARACTER);
            break;
          }
          case CODE_POINTS.EOF: {
            this._emitEOFToken();
            break;
          }
          default: {
            this._emitCodePoint(cp);
          }
        }
      }
      // RAWTEXT state
      //------------------------------------------------------------------
      _stateRawtext(cp) {
        switch (cp) {
          case CODE_POINTS.LESS_THAN_SIGN: {
            this.state = State.RAWTEXT_LESS_THAN_SIGN;
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            this._emitChars(REPLACEMENT_CHARACTER);
            break;
          }
          case CODE_POINTS.EOF: {
            this._emitEOFToken();
            break;
          }
          default: {
            this._emitCodePoint(cp);
          }
        }
      }
      // Script data state
      //------------------------------------------------------------------
      _stateScriptData(cp) {
        switch (cp) {
          case CODE_POINTS.LESS_THAN_SIGN: {
            this.state = State.SCRIPT_DATA_LESS_THAN_SIGN;
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            this._emitChars(REPLACEMENT_CHARACTER);
            break;
          }
          case CODE_POINTS.EOF: {
            this._emitEOFToken();
            break;
          }
          default: {
            this._emitCodePoint(cp);
          }
        }
      }
      // PLAINTEXT state
      //------------------------------------------------------------------
      _statePlaintext(cp) {
        switch (cp) {
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            this._emitChars(REPLACEMENT_CHARACTER);
            break;
          }
          case CODE_POINTS.EOF: {
            this._emitEOFToken();
            break;
          }
          default: {
            this._emitCodePoint(cp);
          }
        }
      }
      // Tag open state
      //------------------------------------------------------------------
      _stateTagOpen(cp) {
        if (isAsciiLetter(cp)) {
          this._createStartTagToken();
          this.state = State.TAG_NAME;
          this._stateTagName(cp);
        } else
          switch (cp) {
            case CODE_POINTS.EXCLAMATION_MARK: {
              this.state = State.MARKUP_DECLARATION_OPEN;
              break;
            }
            case CODE_POINTS.SOLIDUS: {
              this.state = State.END_TAG_OPEN;
              break;
            }
            case CODE_POINTS.QUESTION_MARK: {
              this._err(ERR.unexpectedQuestionMarkInsteadOfTagName);
              this._createCommentToken(1);
              this.state = State.BOGUS_COMMENT;
              this._stateBogusComment(cp);
              break;
            }
            case CODE_POINTS.EOF: {
              this._err(ERR.eofBeforeTagName);
              this._emitChars("<");
              this._emitEOFToken();
              break;
            }
            default: {
              this._err(ERR.invalidFirstCharacterOfTagName);
              this._emitChars("<");
              this.state = State.DATA;
              this._stateData(cp);
            }
          }
      }
      // End tag open state
      //------------------------------------------------------------------
      _stateEndTagOpen(cp) {
        if (isAsciiLetter(cp)) {
          this._createEndTagToken();
          this.state = State.TAG_NAME;
          this._stateTagName(cp);
        } else
          switch (cp) {
            case CODE_POINTS.GREATER_THAN_SIGN: {
              this._err(ERR.missingEndTagName);
              this.state = State.DATA;
              break;
            }
            case CODE_POINTS.EOF: {
              this._err(ERR.eofBeforeTagName);
              this._emitChars("</");
              this._emitEOFToken();
              break;
            }
            default: {
              this._err(ERR.invalidFirstCharacterOfTagName);
              this._createCommentToken(2);
              this.state = State.BOGUS_COMMENT;
              this._stateBogusComment(cp);
            }
          }
      }
      // Tag name state
      //------------------------------------------------------------------
      _stateTagName(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.SPACE:
          case CODE_POINTS.LINE_FEED:
          case CODE_POINTS.TABULATION:
          case CODE_POINTS.FORM_FEED: {
            this.state = State.BEFORE_ATTRIBUTE_NAME;
            break;
          }
          case CODE_POINTS.SOLIDUS: {
            this.state = State.SELF_CLOSING_START_TAG;
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this.state = State.DATA;
            this.emitCurrentTagToken();
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            token.tagName += REPLACEMENT_CHARACTER;
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInTag);
            this._emitEOFToken();
            break;
          }
          default: {
            token.tagName += String.fromCodePoint(isAsciiUpper(cp) ? toAsciiLower(cp) : cp);
          }
        }
      }
      // RCDATA less-than sign state
      //------------------------------------------------------------------
      _stateRcdataLessThanSign(cp) {
        if (cp === CODE_POINTS.SOLIDUS) {
          this.state = State.RCDATA_END_TAG_OPEN;
        } else {
          this._emitChars("<");
          this.state = State.RCDATA;
          this._stateRcdata(cp);
        }
      }
      // RCDATA end tag open state
      //------------------------------------------------------------------
      _stateRcdataEndTagOpen(cp) {
        if (isAsciiLetter(cp)) {
          this.state = State.RCDATA_END_TAG_NAME;
          this._stateRcdataEndTagName(cp);
        } else {
          this._emitChars("</");
          this.state = State.RCDATA;
          this._stateRcdata(cp);
        }
      }
      handleSpecialEndTag(_cp) {
        if (!this.preprocessor.startsWith(this.lastStartTagName, false)) {
          return !this._ensureHibernation();
        }
        this._createEndTagToken();
        const token = this.currentToken;
        token.tagName = this.lastStartTagName;
        const cp = this.preprocessor.peek(this.lastStartTagName.length);
        switch (cp) {
          case CODE_POINTS.SPACE:
          case CODE_POINTS.LINE_FEED:
          case CODE_POINTS.TABULATION:
          case CODE_POINTS.FORM_FEED: {
            this._advanceBy(this.lastStartTagName.length);
            this.state = State.BEFORE_ATTRIBUTE_NAME;
            return false;
          }
          case CODE_POINTS.SOLIDUS: {
            this._advanceBy(this.lastStartTagName.length);
            this.state = State.SELF_CLOSING_START_TAG;
            return false;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this._advanceBy(this.lastStartTagName.length);
            this.emitCurrentTagToken();
            this.state = State.DATA;
            return false;
          }
          default: {
            return !this._ensureHibernation();
          }
        }
      }
      // RCDATA end tag name state
      //------------------------------------------------------------------
      _stateRcdataEndTagName(cp) {
        if (this.handleSpecialEndTag(cp)) {
          this._emitChars("</");
          this.state = State.RCDATA;
          this._stateRcdata(cp);
        }
      }
      // RAWTEXT less-than sign state
      //------------------------------------------------------------------
      _stateRawtextLessThanSign(cp) {
        if (cp === CODE_POINTS.SOLIDUS) {
          this.state = State.RAWTEXT_END_TAG_OPEN;
        } else {
          this._emitChars("<");
          this.state = State.RAWTEXT;
          this._stateRawtext(cp);
        }
      }
      // RAWTEXT end tag open state
      //------------------------------------------------------------------
      _stateRawtextEndTagOpen(cp) {
        if (isAsciiLetter(cp)) {
          this.state = State.RAWTEXT_END_TAG_NAME;
          this._stateRawtextEndTagName(cp);
        } else {
          this._emitChars("</");
          this.state = State.RAWTEXT;
          this._stateRawtext(cp);
        }
      }
      // RAWTEXT end tag name state
      //------------------------------------------------------------------
      _stateRawtextEndTagName(cp) {
        if (this.handleSpecialEndTag(cp)) {
          this._emitChars("</");
          this.state = State.RAWTEXT;
          this._stateRawtext(cp);
        }
      }
      // Script data less-than sign state
      //------------------------------------------------------------------
      _stateScriptDataLessThanSign(cp) {
        switch (cp) {
          case CODE_POINTS.SOLIDUS: {
            this.state = State.SCRIPT_DATA_END_TAG_OPEN;
            break;
          }
          case CODE_POINTS.EXCLAMATION_MARK: {
            this.state = State.SCRIPT_DATA_ESCAPE_START;
            this._emitChars("<!");
            break;
          }
          default: {
            this._emitChars("<");
            this.state = State.SCRIPT_DATA;
            this._stateScriptData(cp);
          }
        }
      }
      // Script data end tag open state
      //------------------------------------------------------------------
      _stateScriptDataEndTagOpen(cp) {
        if (isAsciiLetter(cp)) {
          this.state = State.SCRIPT_DATA_END_TAG_NAME;
          this._stateScriptDataEndTagName(cp);
        } else {
          this._emitChars("</");
          this.state = State.SCRIPT_DATA;
          this._stateScriptData(cp);
        }
      }
      // Script data end tag name state
      //------------------------------------------------------------------
      _stateScriptDataEndTagName(cp) {
        if (this.handleSpecialEndTag(cp)) {
          this._emitChars("</");
          this.state = State.SCRIPT_DATA;
          this._stateScriptData(cp);
        }
      }
      // Script data escape start state
      //------------------------------------------------------------------
      _stateScriptDataEscapeStart(cp) {
        if (cp === CODE_POINTS.HYPHEN_MINUS) {
          this.state = State.SCRIPT_DATA_ESCAPE_START_DASH;
          this._emitChars("-");
        } else {
          this.state = State.SCRIPT_DATA;
          this._stateScriptData(cp);
        }
      }
      // Script data escape start dash state
      //------------------------------------------------------------------
      _stateScriptDataEscapeStartDash(cp) {
        if (cp === CODE_POINTS.HYPHEN_MINUS) {
          this.state = State.SCRIPT_DATA_ESCAPED_DASH_DASH;
          this._emitChars("-");
        } else {
          this.state = State.SCRIPT_DATA;
          this._stateScriptData(cp);
        }
      }
      // Script data escaped state
      //------------------------------------------------------------------
      _stateScriptDataEscaped(cp) {
        switch (cp) {
          case CODE_POINTS.HYPHEN_MINUS: {
            this.state = State.SCRIPT_DATA_ESCAPED_DASH;
            this._emitChars("-");
            break;
          }
          case CODE_POINTS.LESS_THAN_SIGN: {
            this.state = State.SCRIPT_DATA_ESCAPED_LESS_THAN_SIGN;
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            this._emitChars(REPLACEMENT_CHARACTER);
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInScriptHtmlCommentLikeText);
            this._emitEOFToken();
            break;
          }
          default: {
            this._emitCodePoint(cp);
          }
        }
      }
      // Script data escaped dash state
      //------------------------------------------------------------------
      _stateScriptDataEscapedDash(cp) {
        switch (cp) {
          case CODE_POINTS.HYPHEN_MINUS: {
            this.state = State.SCRIPT_DATA_ESCAPED_DASH_DASH;
            this._emitChars("-");
            break;
          }
          case CODE_POINTS.LESS_THAN_SIGN: {
            this.state = State.SCRIPT_DATA_ESCAPED_LESS_THAN_SIGN;
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            this.state = State.SCRIPT_DATA_ESCAPED;
            this._emitChars(REPLACEMENT_CHARACTER);
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInScriptHtmlCommentLikeText);
            this._emitEOFToken();
            break;
          }
          default: {
            this.state = State.SCRIPT_DATA_ESCAPED;
            this._emitCodePoint(cp);
          }
        }
      }
      // Script data escaped dash dash state
      //------------------------------------------------------------------
      _stateScriptDataEscapedDashDash(cp) {
        switch (cp) {
          case CODE_POINTS.HYPHEN_MINUS: {
            this._emitChars("-");
            break;
          }
          case CODE_POINTS.LESS_THAN_SIGN: {
            this.state = State.SCRIPT_DATA_ESCAPED_LESS_THAN_SIGN;
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this.state = State.SCRIPT_DATA;
            this._emitChars(">");
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            this.state = State.SCRIPT_DATA_ESCAPED;
            this._emitChars(REPLACEMENT_CHARACTER);
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInScriptHtmlCommentLikeText);
            this._emitEOFToken();
            break;
          }
          default: {
            this.state = State.SCRIPT_DATA_ESCAPED;
            this._emitCodePoint(cp);
          }
        }
      }
      // Script data escaped less-than sign state
      //------------------------------------------------------------------
      _stateScriptDataEscapedLessThanSign(cp) {
        if (cp === CODE_POINTS.SOLIDUS) {
          this.state = State.SCRIPT_DATA_ESCAPED_END_TAG_OPEN;
        } else if (isAsciiLetter(cp)) {
          this._emitChars("<");
          this.state = State.SCRIPT_DATA_DOUBLE_ESCAPE_START;
          this._stateScriptDataDoubleEscapeStart(cp);
        } else {
          this._emitChars("<");
          this.state = State.SCRIPT_DATA_ESCAPED;
          this._stateScriptDataEscaped(cp);
        }
      }
      // Script data escaped end tag open state
      //------------------------------------------------------------------
      _stateScriptDataEscapedEndTagOpen(cp) {
        if (isAsciiLetter(cp)) {
          this.state = State.SCRIPT_DATA_ESCAPED_END_TAG_NAME;
          this._stateScriptDataEscapedEndTagName(cp);
        } else {
          this._emitChars("</");
          this.state = State.SCRIPT_DATA_ESCAPED;
          this._stateScriptDataEscaped(cp);
        }
      }
      // Script data escaped end tag name state
      //------------------------------------------------------------------
      _stateScriptDataEscapedEndTagName(cp) {
        if (this.handleSpecialEndTag(cp)) {
          this._emitChars("</");
          this.state = State.SCRIPT_DATA_ESCAPED;
          this._stateScriptDataEscaped(cp);
        }
      }
      // Script data double escape start state
      //------------------------------------------------------------------
      _stateScriptDataDoubleEscapeStart(cp) {
        if (this.preprocessor.startsWith(SEQUENCES.SCRIPT, false) && isScriptDataDoubleEscapeSequenceEnd(this.preprocessor.peek(SEQUENCES.SCRIPT.length))) {
          this._emitCodePoint(cp);
          for (let i = 0; i < SEQUENCES.SCRIPT.length; i++) {
            this._emitCodePoint(this._consume());
          }
          this.state = State.SCRIPT_DATA_DOUBLE_ESCAPED;
        } else if (!this._ensureHibernation()) {
          this.state = State.SCRIPT_DATA_ESCAPED;
          this._stateScriptDataEscaped(cp);
        }
      }
      // Script data double escaped state
      //------------------------------------------------------------------
      _stateScriptDataDoubleEscaped(cp) {
        switch (cp) {
          case CODE_POINTS.HYPHEN_MINUS: {
            this.state = State.SCRIPT_DATA_DOUBLE_ESCAPED_DASH;
            this._emitChars("-");
            break;
          }
          case CODE_POINTS.LESS_THAN_SIGN: {
            this.state = State.SCRIPT_DATA_DOUBLE_ESCAPED_LESS_THAN_SIGN;
            this._emitChars("<");
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            this._emitChars(REPLACEMENT_CHARACTER);
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInScriptHtmlCommentLikeText);
            this._emitEOFToken();
            break;
          }
          default: {
            this._emitCodePoint(cp);
          }
        }
      }
      // Script data double escaped dash state
      //------------------------------------------------------------------
      _stateScriptDataDoubleEscapedDash(cp) {
        switch (cp) {
          case CODE_POINTS.HYPHEN_MINUS: {
            this.state = State.SCRIPT_DATA_DOUBLE_ESCAPED_DASH_DASH;
            this._emitChars("-");
            break;
          }
          case CODE_POINTS.LESS_THAN_SIGN: {
            this.state = State.SCRIPT_DATA_DOUBLE_ESCAPED_LESS_THAN_SIGN;
            this._emitChars("<");
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            this.state = State.SCRIPT_DATA_DOUBLE_ESCAPED;
            this._emitChars(REPLACEMENT_CHARACTER);
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInScriptHtmlCommentLikeText);
            this._emitEOFToken();
            break;
          }
          default: {
            this.state = State.SCRIPT_DATA_DOUBLE_ESCAPED;
            this._emitCodePoint(cp);
          }
        }
      }
      // Script data double escaped dash dash state
      //------------------------------------------------------------------
      _stateScriptDataDoubleEscapedDashDash(cp) {
        switch (cp) {
          case CODE_POINTS.HYPHEN_MINUS: {
            this._emitChars("-");
            break;
          }
          case CODE_POINTS.LESS_THAN_SIGN: {
            this.state = State.SCRIPT_DATA_DOUBLE_ESCAPED_LESS_THAN_SIGN;
            this._emitChars("<");
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this.state = State.SCRIPT_DATA;
            this._emitChars(">");
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            this.state = State.SCRIPT_DATA_DOUBLE_ESCAPED;
            this._emitChars(REPLACEMENT_CHARACTER);
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInScriptHtmlCommentLikeText);
            this._emitEOFToken();
            break;
          }
          default: {
            this.state = State.SCRIPT_DATA_DOUBLE_ESCAPED;
            this._emitCodePoint(cp);
          }
        }
      }
      // Script data double escaped less-than sign state
      //------------------------------------------------------------------
      _stateScriptDataDoubleEscapedLessThanSign(cp) {
        if (cp === CODE_POINTS.SOLIDUS) {
          this.state = State.SCRIPT_DATA_DOUBLE_ESCAPE_END;
          this._emitChars("/");
        } else {
          this.state = State.SCRIPT_DATA_DOUBLE_ESCAPED;
          this._stateScriptDataDoubleEscaped(cp);
        }
      }
      // Script data double escape end state
      //------------------------------------------------------------------
      _stateScriptDataDoubleEscapeEnd(cp) {
        if (this.preprocessor.startsWith(SEQUENCES.SCRIPT, false) && isScriptDataDoubleEscapeSequenceEnd(this.preprocessor.peek(SEQUENCES.SCRIPT.length))) {
          this._emitCodePoint(cp);
          for (let i = 0; i < SEQUENCES.SCRIPT.length; i++) {
            this._emitCodePoint(this._consume());
          }
          this.state = State.SCRIPT_DATA_ESCAPED;
        } else if (!this._ensureHibernation()) {
          this.state = State.SCRIPT_DATA_DOUBLE_ESCAPED;
          this._stateScriptDataDoubleEscaped(cp);
        }
      }
      // Before attribute name state
      //------------------------------------------------------------------
      _stateBeforeAttributeName(cp) {
        switch (cp) {
          case CODE_POINTS.SPACE:
          case CODE_POINTS.LINE_FEED:
          case CODE_POINTS.TABULATION:
          case CODE_POINTS.FORM_FEED: {
            break;
          }
          case CODE_POINTS.SOLIDUS:
          case CODE_POINTS.GREATER_THAN_SIGN:
          case CODE_POINTS.EOF: {
            this.state = State.AFTER_ATTRIBUTE_NAME;
            this._stateAfterAttributeName(cp);
            break;
          }
          case CODE_POINTS.EQUALS_SIGN: {
            this._err(ERR.unexpectedEqualsSignBeforeAttributeName);
            this._createAttr("=");
            this.state = State.ATTRIBUTE_NAME;
            break;
          }
          default: {
            this._createAttr("");
            this.state = State.ATTRIBUTE_NAME;
            this._stateAttributeName(cp);
          }
        }
      }
      // Attribute name state
      //------------------------------------------------------------------
      _stateAttributeName(cp) {
        switch (cp) {
          case CODE_POINTS.SPACE:
          case CODE_POINTS.LINE_FEED:
          case CODE_POINTS.TABULATION:
          case CODE_POINTS.FORM_FEED:
          case CODE_POINTS.SOLIDUS:
          case CODE_POINTS.GREATER_THAN_SIGN:
          case CODE_POINTS.EOF: {
            this._leaveAttrName();
            this.state = State.AFTER_ATTRIBUTE_NAME;
            this._stateAfterAttributeName(cp);
            break;
          }
          case CODE_POINTS.EQUALS_SIGN: {
            this._leaveAttrName();
            this.state = State.BEFORE_ATTRIBUTE_VALUE;
            break;
          }
          case CODE_POINTS.QUOTATION_MARK:
          case CODE_POINTS.APOSTROPHE:
          case CODE_POINTS.LESS_THAN_SIGN: {
            this._err(ERR.unexpectedCharacterInAttributeName);
            this.currentAttr.name += String.fromCodePoint(cp);
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            this.currentAttr.name += REPLACEMENT_CHARACTER;
            break;
          }
          default: {
            this.currentAttr.name += String.fromCodePoint(isAsciiUpper(cp) ? toAsciiLower(cp) : cp);
          }
        }
      }
      // After attribute name state
      //------------------------------------------------------------------
      _stateAfterAttributeName(cp) {
        switch (cp) {
          case CODE_POINTS.SPACE:
          case CODE_POINTS.LINE_FEED:
          case CODE_POINTS.TABULATION:
          case CODE_POINTS.FORM_FEED: {
            break;
          }
          case CODE_POINTS.SOLIDUS: {
            this.state = State.SELF_CLOSING_START_TAG;
            break;
          }
          case CODE_POINTS.EQUALS_SIGN: {
            this.state = State.BEFORE_ATTRIBUTE_VALUE;
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this.state = State.DATA;
            this.emitCurrentTagToken();
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInTag);
            this._emitEOFToken();
            break;
          }
          default: {
            this._createAttr("");
            this.state = State.ATTRIBUTE_NAME;
            this._stateAttributeName(cp);
          }
        }
      }
      // Before attribute value state
      //------------------------------------------------------------------
      _stateBeforeAttributeValue(cp) {
        switch (cp) {
          case CODE_POINTS.SPACE:
          case CODE_POINTS.LINE_FEED:
          case CODE_POINTS.TABULATION:
          case CODE_POINTS.FORM_FEED: {
            break;
          }
          case CODE_POINTS.QUOTATION_MARK: {
            this.state = State.ATTRIBUTE_VALUE_DOUBLE_QUOTED;
            break;
          }
          case CODE_POINTS.APOSTROPHE: {
            this.state = State.ATTRIBUTE_VALUE_SINGLE_QUOTED;
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this._err(ERR.missingAttributeValue);
            this.state = State.DATA;
            this.emitCurrentTagToken();
            break;
          }
          default: {
            this.state = State.ATTRIBUTE_VALUE_UNQUOTED;
            this._stateAttributeValueUnquoted(cp);
          }
        }
      }
      // Attribute value (double-quoted) state
      //------------------------------------------------------------------
      _stateAttributeValueDoubleQuoted(cp) {
        switch (cp) {
          case CODE_POINTS.QUOTATION_MARK: {
            this.state = State.AFTER_ATTRIBUTE_VALUE_QUOTED;
            break;
          }
          case CODE_POINTS.AMPERSAND: {
            this._startCharacterReference();
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            this.currentAttr.value += REPLACEMENT_CHARACTER;
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInTag);
            this._emitEOFToken();
            break;
          }
          default: {
            this.currentAttr.value += String.fromCodePoint(cp);
          }
        }
      }
      // Attribute value (single-quoted) state
      //------------------------------------------------------------------
      _stateAttributeValueSingleQuoted(cp) {
        switch (cp) {
          case CODE_POINTS.APOSTROPHE: {
            this.state = State.AFTER_ATTRIBUTE_VALUE_QUOTED;
            break;
          }
          case CODE_POINTS.AMPERSAND: {
            this._startCharacterReference();
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            this.currentAttr.value += REPLACEMENT_CHARACTER;
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInTag);
            this._emitEOFToken();
            break;
          }
          default: {
            this.currentAttr.value += String.fromCodePoint(cp);
          }
        }
      }
      // Attribute value (unquoted) state
      //------------------------------------------------------------------
      _stateAttributeValueUnquoted(cp) {
        switch (cp) {
          case CODE_POINTS.SPACE:
          case CODE_POINTS.LINE_FEED:
          case CODE_POINTS.TABULATION:
          case CODE_POINTS.FORM_FEED: {
            this._leaveAttrValue();
            this.state = State.BEFORE_ATTRIBUTE_NAME;
            break;
          }
          case CODE_POINTS.AMPERSAND: {
            this._startCharacterReference();
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this._leaveAttrValue();
            this.state = State.DATA;
            this.emitCurrentTagToken();
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            this.currentAttr.value += REPLACEMENT_CHARACTER;
            break;
          }
          case CODE_POINTS.QUOTATION_MARK:
          case CODE_POINTS.APOSTROPHE:
          case CODE_POINTS.LESS_THAN_SIGN:
          case CODE_POINTS.EQUALS_SIGN:
          case CODE_POINTS.GRAVE_ACCENT: {
            this._err(ERR.unexpectedCharacterInUnquotedAttributeValue);
            this.currentAttr.value += String.fromCodePoint(cp);
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInTag);
            this._emitEOFToken();
            break;
          }
          default: {
            this.currentAttr.value += String.fromCodePoint(cp);
          }
        }
      }
      // After attribute value (quoted) state
      //------------------------------------------------------------------
      _stateAfterAttributeValueQuoted(cp) {
        switch (cp) {
          case CODE_POINTS.SPACE:
          case CODE_POINTS.LINE_FEED:
          case CODE_POINTS.TABULATION:
          case CODE_POINTS.FORM_FEED: {
            this._leaveAttrValue();
            this.state = State.BEFORE_ATTRIBUTE_NAME;
            break;
          }
          case CODE_POINTS.SOLIDUS: {
            this._leaveAttrValue();
            this.state = State.SELF_CLOSING_START_TAG;
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this._leaveAttrValue();
            this.state = State.DATA;
            this.emitCurrentTagToken();
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInTag);
            this._emitEOFToken();
            break;
          }
          default: {
            this._err(ERR.missingWhitespaceBetweenAttributes);
            this.state = State.BEFORE_ATTRIBUTE_NAME;
            this._stateBeforeAttributeName(cp);
          }
        }
      }
      // Self-closing start tag state
      //------------------------------------------------------------------
      _stateSelfClosingStartTag(cp) {
        switch (cp) {
          case CODE_POINTS.GREATER_THAN_SIGN: {
            const token = this.currentToken;
            token.selfClosing = true;
            this.state = State.DATA;
            this.emitCurrentTagToken();
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInTag);
            this._emitEOFToken();
            break;
          }
          default: {
            this._err(ERR.unexpectedSolidusInTag);
            this.state = State.BEFORE_ATTRIBUTE_NAME;
            this._stateBeforeAttributeName(cp);
          }
        }
      }
      // Bogus comment state
      //------------------------------------------------------------------
      _stateBogusComment(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this.state = State.DATA;
            this.emitCurrentComment(token);
            break;
          }
          case CODE_POINTS.EOF: {
            this.emitCurrentComment(token);
            this._emitEOFToken();
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            token.data += REPLACEMENT_CHARACTER;
            break;
          }
          default: {
            token.data += String.fromCodePoint(cp);
          }
        }
      }
      // Markup declaration open state
      //------------------------------------------------------------------
      _stateMarkupDeclarationOpen(cp) {
        if (this._consumeSequenceIfMatch(SEQUENCES.DASH_DASH, true)) {
          this._createCommentToken(SEQUENCES.DASH_DASH.length + 1);
          this.state = State.COMMENT_START;
        } else if (this._consumeSequenceIfMatch(SEQUENCES.DOCTYPE, false)) {
          this.currentLocation = this.getCurrentLocation(SEQUENCES.DOCTYPE.length + 1);
          this.state = State.DOCTYPE;
        } else if (this._consumeSequenceIfMatch(SEQUENCES.CDATA_START, true)) {
          if (this.inForeignNode) {
            this.state = State.CDATA_SECTION;
          } else {
            this._err(ERR.cdataInHtmlContent);
            this._createCommentToken(SEQUENCES.CDATA_START.length + 1);
            this.currentToken.data = "[CDATA[";
            this.state = State.BOGUS_COMMENT;
          }
        } else if (!this._ensureHibernation()) {
          this._err(ERR.incorrectlyOpenedComment);
          this._createCommentToken(2);
          this.state = State.BOGUS_COMMENT;
          this._stateBogusComment(cp);
        }
      }
      // Comment start state
      //------------------------------------------------------------------
      _stateCommentStart(cp) {
        switch (cp) {
          case CODE_POINTS.HYPHEN_MINUS: {
            this.state = State.COMMENT_START_DASH;
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this._err(ERR.abruptClosingOfEmptyComment);
            this.state = State.DATA;
            const token = this.currentToken;
            this.emitCurrentComment(token);
            break;
          }
          default: {
            this.state = State.COMMENT;
            this._stateComment(cp);
          }
        }
      }
      // Comment start dash state
      //------------------------------------------------------------------
      _stateCommentStartDash(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.HYPHEN_MINUS: {
            this.state = State.COMMENT_END;
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this._err(ERR.abruptClosingOfEmptyComment);
            this.state = State.DATA;
            this.emitCurrentComment(token);
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInComment);
            this.emitCurrentComment(token);
            this._emitEOFToken();
            break;
          }
          default: {
            token.data += "-";
            this.state = State.COMMENT;
            this._stateComment(cp);
          }
        }
      }
      // Comment state
      //------------------------------------------------------------------
      _stateComment(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.HYPHEN_MINUS: {
            this.state = State.COMMENT_END_DASH;
            break;
          }
          case CODE_POINTS.LESS_THAN_SIGN: {
            token.data += "<";
            this.state = State.COMMENT_LESS_THAN_SIGN;
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            token.data += REPLACEMENT_CHARACTER;
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInComment);
            this.emitCurrentComment(token);
            this._emitEOFToken();
            break;
          }
          default: {
            token.data += String.fromCodePoint(cp);
          }
        }
      }
      // Comment less-than sign state
      //------------------------------------------------------------------
      _stateCommentLessThanSign(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.EXCLAMATION_MARK: {
            token.data += "!";
            this.state = State.COMMENT_LESS_THAN_SIGN_BANG;
            break;
          }
          case CODE_POINTS.LESS_THAN_SIGN: {
            token.data += "<";
            break;
          }
          default: {
            this.state = State.COMMENT;
            this._stateComment(cp);
          }
        }
      }
      // Comment less-than sign bang state
      //------------------------------------------------------------------
      _stateCommentLessThanSignBang(cp) {
        if (cp === CODE_POINTS.HYPHEN_MINUS) {
          this.state = State.COMMENT_LESS_THAN_SIGN_BANG_DASH;
        } else {
          this.state = State.COMMENT;
          this._stateComment(cp);
        }
      }
      // Comment less-than sign bang dash state
      //------------------------------------------------------------------
      _stateCommentLessThanSignBangDash(cp) {
        if (cp === CODE_POINTS.HYPHEN_MINUS) {
          this.state = State.COMMENT_LESS_THAN_SIGN_BANG_DASH_DASH;
        } else {
          this.state = State.COMMENT_END_DASH;
          this._stateCommentEndDash(cp);
        }
      }
      // Comment less-than sign bang dash dash state
      //------------------------------------------------------------------
      _stateCommentLessThanSignBangDashDash(cp) {
        if (cp !== CODE_POINTS.GREATER_THAN_SIGN && cp !== CODE_POINTS.EOF) {
          this._err(ERR.nestedComment);
        }
        this.state = State.COMMENT_END;
        this._stateCommentEnd(cp);
      }
      // Comment end dash state
      //------------------------------------------------------------------
      _stateCommentEndDash(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.HYPHEN_MINUS: {
            this.state = State.COMMENT_END;
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInComment);
            this.emitCurrentComment(token);
            this._emitEOFToken();
            break;
          }
          default: {
            token.data += "-";
            this.state = State.COMMENT;
            this._stateComment(cp);
          }
        }
      }
      // Comment end state
      //------------------------------------------------------------------
      _stateCommentEnd(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this.state = State.DATA;
            this.emitCurrentComment(token);
            break;
          }
          case CODE_POINTS.EXCLAMATION_MARK: {
            this.state = State.COMMENT_END_BANG;
            break;
          }
          case CODE_POINTS.HYPHEN_MINUS: {
            token.data += "-";
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInComment);
            this.emitCurrentComment(token);
            this._emitEOFToken();
            break;
          }
          default: {
            token.data += "--";
            this.state = State.COMMENT;
            this._stateComment(cp);
          }
        }
      }
      // Comment end bang state
      //------------------------------------------------------------------
      _stateCommentEndBang(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.HYPHEN_MINUS: {
            token.data += "--!";
            this.state = State.COMMENT_END_DASH;
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this._err(ERR.incorrectlyClosedComment);
            this.state = State.DATA;
            this.emitCurrentComment(token);
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInComment);
            this.emitCurrentComment(token);
            this._emitEOFToken();
            break;
          }
          default: {
            token.data += "--!";
            this.state = State.COMMENT;
            this._stateComment(cp);
          }
        }
      }
      // DOCTYPE state
      //------------------------------------------------------------------
      _stateDoctype(cp) {
        switch (cp) {
          case CODE_POINTS.SPACE:
          case CODE_POINTS.LINE_FEED:
          case CODE_POINTS.TABULATION:
          case CODE_POINTS.FORM_FEED: {
            this.state = State.BEFORE_DOCTYPE_NAME;
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this.state = State.BEFORE_DOCTYPE_NAME;
            this._stateBeforeDoctypeName(cp);
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInDoctype);
            this._createDoctypeToken(null);
            const token = this.currentToken;
            token.forceQuirks = true;
            this.emitCurrentDoctype(token);
            this._emitEOFToken();
            break;
          }
          default: {
            this._err(ERR.missingWhitespaceBeforeDoctypeName);
            this.state = State.BEFORE_DOCTYPE_NAME;
            this._stateBeforeDoctypeName(cp);
          }
        }
      }
      // Before DOCTYPE name state
      //------------------------------------------------------------------
      _stateBeforeDoctypeName(cp) {
        if (isAsciiUpper(cp)) {
          this._createDoctypeToken(String.fromCharCode(toAsciiLower(cp)));
          this.state = State.DOCTYPE_NAME;
        } else
          switch (cp) {
            case CODE_POINTS.SPACE:
            case CODE_POINTS.LINE_FEED:
            case CODE_POINTS.TABULATION:
            case CODE_POINTS.FORM_FEED: {
              break;
            }
            case CODE_POINTS.NULL: {
              this._err(ERR.unexpectedNullCharacter);
              this._createDoctypeToken(REPLACEMENT_CHARACTER);
              this.state = State.DOCTYPE_NAME;
              break;
            }
            case CODE_POINTS.GREATER_THAN_SIGN: {
              this._err(ERR.missingDoctypeName);
              this._createDoctypeToken(null);
              const token = this.currentToken;
              token.forceQuirks = true;
              this.emitCurrentDoctype(token);
              this.state = State.DATA;
              break;
            }
            case CODE_POINTS.EOF: {
              this._err(ERR.eofInDoctype);
              this._createDoctypeToken(null);
              const token = this.currentToken;
              token.forceQuirks = true;
              this.emitCurrentDoctype(token);
              this._emitEOFToken();
              break;
            }
            default: {
              this._createDoctypeToken(String.fromCodePoint(cp));
              this.state = State.DOCTYPE_NAME;
            }
          }
      }
      // DOCTYPE name state
      //------------------------------------------------------------------
      _stateDoctypeName(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.SPACE:
          case CODE_POINTS.LINE_FEED:
          case CODE_POINTS.TABULATION:
          case CODE_POINTS.FORM_FEED: {
            this.state = State.AFTER_DOCTYPE_NAME;
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this.state = State.DATA;
            this.emitCurrentDoctype(token);
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            token.name += REPLACEMENT_CHARACTER;
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInDoctype);
            token.forceQuirks = true;
            this.emitCurrentDoctype(token);
            this._emitEOFToken();
            break;
          }
          default: {
            token.name += String.fromCodePoint(isAsciiUpper(cp) ? toAsciiLower(cp) : cp);
          }
        }
      }
      // After DOCTYPE name state
      //------------------------------------------------------------------
      _stateAfterDoctypeName(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.SPACE:
          case CODE_POINTS.LINE_FEED:
          case CODE_POINTS.TABULATION:
          case CODE_POINTS.FORM_FEED: {
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this.state = State.DATA;
            this.emitCurrentDoctype(token);
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInDoctype);
            token.forceQuirks = true;
            this.emitCurrentDoctype(token);
            this._emitEOFToken();
            break;
          }
          default: {
            if (this._consumeSequenceIfMatch(SEQUENCES.PUBLIC, false)) {
              this.state = State.AFTER_DOCTYPE_PUBLIC_KEYWORD;
            } else if (this._consumeSequenceIfMatch(SEQUENCES.SYSTEM, false)) {
              this.state = State.AFTER_DOCTYPE_SYSTEM_KEYWORD;
            } else if (!this._ensureHibernation()) {
              this._err(ERR.invalidCharacterSequenceAfterDoctypeName);
              token.forceQuirks = true;
              this.state = State.BOGUS_DOCTYPE;
              this._stateBogusDoctype(cp);
            }
          }
        }
      }
      // After DOCTYPE public keyword state
      //------------------------------------------------------------------
      _stateAfterDoctypePublicKeyword(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.SPACE:
          case CODE_POINTS.LINE_FEED:
          case CODE_POINTS.TABULATION:
          case CODE_POINTS.FORM_FEED: {
            this.state = State.BEFORE_DOCTYPE_PUBLIC_IDENTIFIER;
            break;
          }
          case CODE_POINTS.QUOTATION_MARK: {
            this._err(ERR.missingWhitespaceAfterDoctypePublicKeyword);
            token.publicId = "";
            this.state = State.DOCTYPE_PUBLIC_IDENTIFIER_DOUBLE_QUOTED;
            break;
          }
          case CODE_POINTS.APOSTROPHE: {
            this._err(ERR.missingWhitespaceAfterDoctypePublicKeyword);
            token.publicId = "";
            this.state = State.DOCTYPE_PUBLIC_IDENTIFIER_SINGLE_QUOTED;
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this._err(ERR.missingDoctypePublicIdentifier);
            token.forceQuirks = true;
            this.state = State.DATA;
            this.emitCurrentDoctype(token);
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInDoctype);
            token.forceQuirks = true;
            this.emitCurrentDoctype(token);
            this._emitEOFToken();
            break;
          }
          default: {
            this._err(ERR.missingQuoteBeforeDoctypePublicIdentifier);
            token.forceQuirks = true;
            this.state = State.BOGUS_DOCTYPE;
            this._stateBogusDoctype(cp);
          }
        }
      }
      // Before DOCTYPE public identifier state
      //------------------------------------------------------------------
      _stateBeforeDoctypePublicIdentifier(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.SPACE:
          case CODE_POINTS.LINE_FEED:
          case CODE_POINTS.TABULATION:
          case CODE_POINTS.FORM_FEED: {
            break;
          }
          case CODE_POINTS.QUOTATION_MARK: {
            token.publicId = "";
            this.state = State.DOCTYPE_PUBLIC_IDENTIFIER_DOUBLE_QUOTED;
            break;
          }
          case CODE_POINTS.APOSTROPHE: {
            token.publicId = "";
            this.state = State.DOCTYPE_PUBLIC_IDENTIFIER_SINGLE_QUOTED;
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this._err(ERR.missingDoctypePublicIdentifier);
            token.forceQuirks = true;
            this.state = State.DATA;
            this.emitCurrentDoctype(token);
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInDoctype);
            token.forceQuirks = true;
            this.emitCurrentDoctype(token);
            this._emitEOFToken();
            break;
          }
          default: {
            this._err(ERR.missingQuoteBeforeDoctypePublicIdentifier);
            token.forceQuirks = true;
            this.state = State.BOGUS_DOCTYPE;
            this._stateBogusDoctype(cp);
          }
        }
      }
      // DOCTYPE public identifier (double-quoted) state
      //------------------------------------------------------------------
      _stateDoctypePublicIdentifierDoubleQuoted(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.QUOTATION_MARK: {
            this.state = State.AFTER_DOCTYPE_PUBLIC_IDENTIFIER;
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            token.publicId += REPLACEMENT_CHARACTER;
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this._err(ERR.abruptDoctypePublicIdentifier);
            token.forceQuirks = true;
            this.emitCurrentDoctype(token);
            this.state = State.DATA;
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInDoctype);
            token.forceQuirks = true;
            this.emitCurrentDoctype(token);
            this._emitEOFToken();
            break;
          }
          default: {
            token.publicId += String.fromCodePoint(cp);
          }
        }
      }
      // DOCTYPE public identifier (single-quoted) state
      //------------------------------------------------------------------
      _stateDoctypePublicIdentifierSingleQuoted(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.APOSTROPHE: {
            this.state = State.AFTER_DOCTYPE_PUBLIC_IDENTIFIER;
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            token.publicId += REPLACEMENT_CHARACTER;
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this._err(ERR.abruptDoctypePublicIdentifier);
            token.forceQuirks = true;
            this.emitCurrentDoctype(token);
            this.state = State.DATA;
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInDoctype);
            token.forceQuirks = true;
            this.emitCurrentDoctype(token);
            this._emitEOFToken();
            break;
          }
          default: {
            token.publicId += String.fromCodePoint(cp);
          }
        }
      }
      // After DOCTYPE public identifier state
      //------------------------------------------------------------------
      _stateAfterDoctypePublicIdentifier(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.SPACE:
          case CODE_POINTS.LINE_FEED:
          case CODE_POINTS.TABULATION:
          case CODE_POINTS.FORM_FEED: {
            this.state = State.BETWEEN_DOCTYPE_PUBLIC_AND_SYSTEM_IDENTIFIERS;
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this.state = State.DATA;
            this.emitCurrentDoctype(token);
            break;
          }
          case CODE_POINTS.QUOTATION_MARK: {
            this._err(ERR.missingWhitespaceBetweenDoctypePublicAndSystemIdentifiers);
            token.systemId = "";
            this.state = State.DOCTYPE_SYSTEM_IDENTIFIER_DOUBLE_QUOTED;
            break;
          }
          case CODE_POINTS.APOSTROPHE: {
            this._err(ERR.missingWhitespaceBetweenDoctypePublicAndSystemIdentifiers);
            token.systemId = "";
            this.state = State.DOCTYPE_SYSTEM_IDENTIFIER_SINGLE_QUOTED;
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInDoctype);
            token.forceQuirks = true;
            this.emitCurrentDoctype(token);
            this._emitEOFToken();
            break;
          }
          default: {
            this._err(ERR.missingQuoteBeforeDoctypeSystemIdentifier);
            token.forceQuirks = true;
            this.state = State.BOGUS_DOCTYPE;
            this._stateBogusDoctype(cp);
          }
        }
      }
      // Between DOCTYPE public and system identifiers state
      //------------------------------------------------------------------
      _stateBetweenDoctypePublicAndSystemIdentifiers(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.SPACE:
          case CODE_POINTS.LINE_FEED:
          case CODE_POINTS.TABULATION:
          case CODE_POINTS.FORM_FEED: {
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this.emitCurrentDoctype(token);
            this.state = State.DATA;
            break;
          }
          case CODE_POINTS.QUOTATION_MARK: {
            token.systemId = "";
            this.state = State.DOCTYPE_SYSTEM_IDENTIFIER_DOUBLE_QUOTED;
            break;
          }
          case CODE_POINTS.APOSTROPHE: {
            token.systemId = "";
            this.state = State.DOCTYPE_SYSTEM_IDENTIFIER_SINGLE_QUOTED;
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInDoctype);
            token.forceQuirks = true;
            this.emitCurrentDoctype(token);
            this._emitEOFToken();
            break;
          }
          default: {
            this._err(ERR.missingQuoteBeforeDoctypeSystemIdentifier);
            token.forceQuirks = true;
            this.state = State.BOGUS_DOCTYPE;
            this._stateBogusDoctype(cp);
          }
        }
      }
      // After DOCTYPE system keyword state
      //------------------------------------------------------------------
      _stateAfterDoctypeSystemKeyword(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.SPACE:
          case CODE_POINTS.LINE_FEED:
          case CODE_POINTS.TABULATION:
          case CODE_POINTS.FORM_FEED: {
            this.state = State.BEFORE_DOCTYPE_SYSTEM_IDENTIFIER;
            break;
          }
          case CODE_POINTS.QUOTATION_MARK: {
            this._err(ERR.missingWhitespaceAfterDoctypeSystemKeyword);
            token.systemId = "";
            this.state = State.DOCTYPE_SYSTEM_IDENTIFIER_DOUBLE_QUOTED;
            break;
          }
          case CODE_POINTS.APOSTROPHE: {
            this._err(ERR.missingWhitespaceAfterDoctypeSystemKeyword);
            token.systemId = "";
            this.state = State.DOCTYPE_SYSTEM_IDENTIFIER_SINGLE_QUOTED;
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this._err(ERR.missingDoctypeSystemIdentifier);
            token.forceQuirks = true;
            this.state = State.DATA;
            this.emitCurrentDoctype(token);
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInDoctype);
            token.forceQuirks = true;
            this.emitCurrentDoctype(token);
            this._emitEOFToken();
            break;
          }
          default: {
            this._err(ERR.missingQuoteBeforeDoctypeSystemIdentifier);
            token.forceQuirks = true;
            this.state = State.BOGUS_DOCTYPE;
            this._stateBogusDoctype(cp);
          }
        }
      }
      // Before DOCTYPE system identifier state
      //------------------------------------------------------------------
      _stateBeforeDoctypeSystemIdentifier(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.SPACE:
          case CODE_POINTS.LINE_FEED:
          case CODE_POINTS.TABULATION:
          case CODE_POINTS.FORM_FEED: {
            break;
          }
          case CODE_POINTS.QUOTATION_MARK: {
            token.systemId = "";
            this.state = State.DOCTYPE_SYSTEM_IDENTIFIER_DOUBLE_QUOTED;
            break;
          }
          case CODE_POINTS.APOSTROPHE: {
            token.systemId = "";
            this.state = State.DOCTYPE_SYSTEM_IDENTIFIER_SINGLE_QUOTED;
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this._err(ERR.missingDoctypeSystemIdentifier);
            token.forceQuirks = true;
            this.state = State.DATA;
            this.emitCurrentDoctype(token);
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInDoctype);
            token.forceQuirks = true;
            this.emitCurrentDoctype(token);
            this._emitEOFToken();
            break;
          }
          default: {
            this._err(ERR.missingQuoteBeforeDoctypeSystemIdentifier);
            token.forceQuirks = true;
            this.state = State.BOGUS_DOCTYPE;
            this._stateBogusDoctype(cp);
          }
        }
      }
      // DOCTYPE system identifier (double-quoted) state
      //------------------------------------------------------------------
      _stateDoctypeSystemIdentifierDoubleQuoted(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.QUOTATION_MARK: {
            this.state = State.AFTER_DOCTYPE_SYSTEM_IDENTIFIER;
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            token.systemId += REPLACEMENT_CHARACTER;
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this._err(ERR.abruptDoctypeSystemIdentifier);
            token.forceQuirks = true;
            this.emitCurrentDoctype(token);
            this.state = State.DATA;
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInDoctype);
            token.forceQuirks = true;
            this.emitCurrentDoctype(token);
            this._emitEOFToken();
            break;
          }
          default: {
            token.systemId += String.fromCodePoint(cp);
          }
        }
      }
      // DOCTYPE system identifier (single-quoted) state
      //------------------------------------------------------------------
      _stateDoctypeSystemIdentifierSingleQuoted(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.APOSTROPHE: {
            this.state = State.AFTER_DOCTYPE_SYSTEM_IDENTIFIER;
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            token.systemId += REPLACEMENT_CHARACTER;
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this._err(ERR.abruptDoctypeSystemIdentifier);
            token.forceQuirks = true;
            this.emitCurrentDoctype(token);
            this.state = State.DATA;
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInDoctype);
            token.forceQuirks = true;
            this.emitCurrentDoctype(token);
            this._emitEOFToken();
            break;
          }
          default: {
            token.systemId += String.fromCodePoint(cp);
          }
        }
      }
      // After DOCTYPE system identifier state
      //------------------------------------------------------------------
      _stateAfterDoctypeSystemIdentifier(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.SPACE:
          case CODE_POINTS.LINE_FEED:
          case CODE_POINTS.TABULATION:
          case CODE_POINTS.FORM_FEED: {
            break;
          }
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this.emitCurrentDoctype(token);
            this.state = State.DATA;
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInDoctype);
            token.forceQuirks = true;
            this.emitCurrentDoctype(token);
            this._emitEOFToken();
            break;
          }
          default: {
            this._err(ERR.unexpectedCharacterAfterDoctypeSystemIdentifier);
            this.state = State.BOGUS_DOCTYPE;
            this._stateBogusDoctype(cp);
          }
        }
      }
      // Bogus DOCTYPE state
      //------------------------------------------------------------------
      _stateBogusDoctype(cp) {
        const token = this.currentToken;
        switch (cp) {
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this.emitCurrentDoctype(token);
            this.state = State.DATA;
            break;
          }
          case CODE_POINTS.NULL: {
            this._err(ERR.unexpectedNullCharacter);
            break;
          }
          case CODE_POINTS.EOF: {
            this.emitCurrentDoctype(token);
            this._emitEOFToken();
            break;
          }
          default:
        }
      }
      // CDATA section state
      //------------------------------------------------------------------
      _stateCdataSection(cp) {
        switch (cp) {
          case CODE_POINTS.RIGHT_SQUARE_BRACKET: {
            this.state = State.CDATA_SECTION_BRACKET;
            break;
          }
          case CODE_POINTS.EOF: {
            this._err(ERR.eofInCdata);
            this._emitEOFToken();
            break;
          }
          default: {
            this._emitCodePoint(cp);
          }
        }
      }
      // CDATA section bracket state
      //------------------------------------------------------------------
      _stateCdataSectionBracket(cp) {
        if (cp === CODE_POINTS.RIGHT_SQUARE_BRACKET) {
          this.state = State.CDATA_SECTION_END;
        } else {
          this._emitChars("]");
          this.state = State.CDATA_SECTION;
          this._stateCdataSection(cp);
        }
      }
      // CDATA section end state
      //------------------------------------------------------------------
      _stateCdataSectionEnd(cp) {
        switch (cp) {
          case CODE_POINTS.GREATER_THAN_SIGN: {
            this.state = State.DATA;
            break;
          }
          case CODE_POINTS.RIGHT_SQUARE_BRACKET: {
            this._emitChars("]");
            break;
          }
          default: {
            this._emitChars("]]");
            this.state = State.CDATA_SECTION;
            this._stateCdataSection(cp);
          }
        }
      }
      // Character reference state
      //------------------------------------------------------------------
      _stateCharacterReference() {
        let length = this.entityDecoder.write(this.preprocessor.html, this.preprocessor.pos);
        if (length < 0) {
          if (this.preprocessor.lastChunkWritten) {
            length = this.entityDecoder.end();
          } else {
            this.active = false;
            this.preprocessor.pos = this.preprocessor.html.length - 1;
            this.consumedAfterSnapshot = 0;
            this.preprocessor.endOfChunkHit = true;
            return;
          }
        }
        if (length === 0) {
          this.preprocessor.pos = this.entityStartPos;
          this._flushCodePointConsumedAsCharacterReference(CODE_POINTS.AMPERSAND);
          this.state = !this._isCharacterReferenceInAttribute() && isAsciiAlphaNumeric(this.preprocessor.peek(1)) ? State.AMBIGUOUS_AMPERSAND : this.returnState;
        } else {
          this.state = this.returnState;
        }
      }
      // Ambiguos ampersand state
      //------------------------------------------------------------------
      _stateAmbiguousAmpersand(cp) {
        if (isAsciiAlphaNumeric(cp)) {
          this._flushCodePointConsumedAsCharacterReference(cp);
        } else {
          if (cp === CODE_POINTS.SEMICOLON) {
            this._err(ERR.unknownNamedCharacterReference);
          }
          this.state = this.returnState;
          this._callState(cp);
        }
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/parser/open-element-stack.js
var IMPLICIT_END_TAG_REQUIRED, IMPLICIT_END_TAG_REQUIRED_THOROUGHLY, SCOPING_ELEMENTS_HTML, SCOPING_ELEMENTS_HTML_LIST, SCOPING_ELEMENTS_HTML_BUTTON, SCOPING_ELEMENTS_MATHML, SCOPING_ELEMENTS_SVG, TABLE_ROW_CONTEXT, TABLE_BODY_CONTEXT, TABLE_CONTEXT, TABLE_CELLS, OpenElementStack;
var init_open_element_stack = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/parser/open-element-stack.js"() {
    init_html();
    IMPLICIT_END_TAG_REQUIRED = /* @__PURE__ */ new Set([TAG_ID.DD, TAG_ID.DT, TAG_ID.LI, TAG_ID.OPTGROUP, TAG_ID.OPTION, TAG_ID.P, TAG_ID.RB, TAG_ID.RP, TAG_ID.RT, TAG_ID.RTC]);
    IMPLICIT_END_TAG_REQUIRED_THOROUGHLY = /* @__PURE__ */ new Set([
      ...IMPLICIT_END_TAG_REQUIRED,
      TAG_ID.CAPTION,
      TAG_ID.COLGROUP,
      TAG_ID.TBODY,
      TAG_ID.TD,
      TAG_ID.TFOOT,
      TAG_ID.TH,
      TAG_ID.THEAD,
      TAG_ID.TR
    ]);
    SCOPING_ELEMENTS_HTML = /* @__PURE__ */ new Set([
      TAG_ID.APPLET,
      TAG_ID.CAPTION,
      TAG_ID.HTML,
      TAG_ID.MARQUEE,
      TAG_ID.OBJECT,
      TAG_ID.TABLE,
      TAG_ID.TD,
      TAG_ID.TEMPLATE,
      TAG_ID.TH
    ]);
    SCOPING_ELEMENTS_HTML_LIST = /* @__PURE__ */ new Set([...SCOPING_ELEMENTS_HTML, TAG_ID.OL, TAG_ID.UL]);
    SCOPING_ELEMENTS_HTML_BUTTON = /* @__PURE__ */ new Set([...SCOPING_ELEMENTS_HTML, TAG_ID.BUTTON]);
    SCOPING_ELEMENTS_MATHML = /* @__PURE__ */ new Set([TAG_ID.ANNOTATION_XML, TAG_ID.MI, TAG_ID.MN, TAG_ID.MO, TAG_ID.MS, TAG_ID.MTEXT]);
    SCOPING_ELEMENTS_SVG = /* @__PURE__ */ new Set([TAG_ID.DESC, TAG_ID.FOREIGN_OBJECT, TAG_ID.TITLE]);
    TABLE_ROW_CONTEXT = /* @__PURE__ */ new Set([TAG_ID.TR, TAG_ID.TEMPLATE, TAG_ID.HTML]);
    TABLE_BODY_CONTEXT = /* @__PURE__ */ new Set([TAG_ID.TBODY, TAG_ID.TFOOT, TAG_ID.THEAD, TAG_ID.TEMPLATE, TAG_ID.HTML]);
    TABLE_CONTEXT = /* @__PURE__ */ new Set([TAG_ID.TABLE, TAG_ID.TEMPLATE, TAG_ID.HTML]);
    TABLE_CELLS = /* @__PURE__ */ new Set([TAG_ID.TD, TAG_ID.TH]);
    OpenElementStack = class {
      get currentTmplContentOrNode() {
        return this._isInTemplate() ? this.treeAdapter.getTemplateContent(this.current) : this.current;
      }
      constructor(document2, treeAdapter, handler) {
        this.treeAdapter = treeAdapter;
        this.handler = handler;
        this.items = [];
        this.tagIDs = [];
        this.stackTop = -1;
        this.tmplCount = 0;
        this.currentTagId = TAG_ID.UNKNOWN;
        this.current = document2;
      }
      //Index of element
      _indexOf(element) {
        return this.items.lastIndexOf(element, this.stackTop);
      }
      //Update current element
      _isInTemplate() {
        return this.currentTagId === TAG_ID.TEMPLATE && this.treeAdapter.getNamespaceURI(this.current) === NS.HTML;
      }
      _updateCurrentElement() {
        this.current = this.items[this.stackTop];
        this.currentTagId = this.tagIDs[this.stackTop];
      }
      //Mutations
      push(element, tagID) {
        this.stackTop++;
        this.items[this.stackTop] = element;
        this.current = element;
        this.tagIDs[this.stackTop] = tagID;
        this.currentTagId = tagID;
        if (this._isInTemplate()) {
          this.tmplCount++;
        }
        this.handler.onItemPush(element, tagID, true);
      }
      pop() {
        const popped = this.current;
        if (this.tmplCount > 0 && this._isInTemplate()) {
          this.tmplCount--;
        }
        this.stackTop--;
        this._updateCurrentElement();
        this.handler.onItemPop(popped, true);
      }
      replace(oldElement, newElement) {
        const idx = this._indexOf(oldElement);
        this.items[idx] = newElement;
        if (idx === this.stackTop) {
          this.current = newElement;
        }
      }
      insertAfter(referenceElement, newElement, newElementID) {
        const insertionIdx = this._indexOf(referenceElement) + 1;
        this.items.splice(insertionIdx, 0, newElement);
        this.tagIDs.splice(insertionIdx, 0, newElementID);
        this.stackTop++;
        if (insertionIdx === this.stackTop) {
          this._updateCurrentElement();
        }
        if (this.current && this.currentTagId !== void 0) {
          this.handler.onItemPush(this.current, this.currentTagId, insertionIdx === this.stackTop);
        }
      }
      popUntilTagNamePopped(tagName) {
        let targetIdx = this.stackTop + 1;
        do {
          targetIdx = this.tagIDs.lastIndexOf(tagName, targetIdx - 1);
        } while (targetIdx > 0 && this.treeAdapter.getNamespaceURI(this.items[targetIdx]) !== NS.HTML);
        this.shortenToLength(Math.max(targetIdx, 0));
      }
      shortenToLength(idx) {
        while (this.stackTop >= idx) {
          const popped = this.current;
          if (this.tmplCount > 0 && this._isInTemplate()) {
            this.tmplCount -= 1;
          }
          this.stackTop--;
          this._updateCurrentElement();
          this.handler.onItemPop(popped, this.stackTop < idx);
        }
      }
      popUntilElementPopped(element) {
        const idx = this._indexOf(element);
        this.shortenToLength(Math.max(idx, 0));
      }
      popUntilPopped(tagNames, targetNS) {
        const idx = this._indexOfTagNames(tagNames, targetNS);
        this.shortenToLength(Math.max(idx, 0));
      }
      popUntilNumberedHeaderPopped() {
        this.popUntilPopped(NUMBERED_HEADERS, NS.HTML);
      }
      popUntilTableCellPopped() {
        this.popUntilPopped(TABLE_CELLS, NS.HTML);
      }
      popAllUpToHtmlElement() {
        this.tmplCount = 0;
        this.shortenToLength(1);
      }
      _indexOfTagNames(tagNames, namespace) {
        for (let i = this.stackTop; i >= 0; i--) {
          if (tagNames.has(this.tagIDs[i]) && this.treeAdapter.getNamespaceURI(this.items[i]) === namespace) {
            return i;
          }
        }
        return -1;
      }
      clearBackTo(tagNames, targetNS) {
        const idx = this._indexOfTagNames(tagNames, targetNS);
        this.shortenToLength(idx + 1);
      }
      clearBackToTableContext() {
        this.clearBackTo(TABLE_CONTEXT, NS.HTML);
      }
      clearBackToTableBodyContext() {
        this.clearBackTo(TABLE_BODY_CONTEXT, NS.HTML);
      }
      clearBackToTableRowContext() {
        this.clearBackTo(TABLE_ROW_CONTEXT, NS.HTML);
      }
      remove(element) {
        const idx = this._indexOf(element);
        if (idx >= 0) {
          if (idx === this.stackTop) {
            this.pop();
          } else {
            this.items.splice(idx, 1);
            this.tagIDs.splice(idx, 1);
            this.stackTop--;
            this._updateCurrentElement();
            this.handler.onItemPop(element, false);
          }
        }
      }
      //Search
      tryPeekProperlyNestedBodyElement() {
        return this.stackTop >= 1 && this.tagIDs[1] === TAG_ID.BODY ? this.items[1] : null;
      }
      contains(element) {
        return this._indexOf(element) > -1;
      }
      getCommonAncestor(element) {
        const elementIdx = this._indexOf(element) - 1;
        return elementIdx >= 0 ? this.items[elementIdx] : null;
      }
      isRootHtmlElementCurrent() {
        return this.stackTop === 0 && this.tagIDs[0] === TAG_ID.HTML;
      }
      //Element in scope
      hasInDynamicScope(tagName, htmlScope) {
        for (let i = this.stackTop; i >= 0; i--) {
          const tn = this.tagIDs[i];
          switch (this.treeAdapter.getNamespaceURI(this.items[i])) {
            case NS.HTML: {
              if (tn === tagName)
                return true;
              if (htmlScope.has(tn))
                return false;
              break;
            }
            case NS.SVG: {
              if (SCOPING_ELEMENTS_SVG.has(tn))
                return false;
              break;
            }
            case NS.MATHML: {
              if (SCOPING_ELEMENTS_MATHML.has(tn))
                return false;
              break;
            }
          }
        }
        return true;
      }
      hasInScope(tagName) {
        return this.hasInDynamicScope(tagName, SCOPING_ELEMENTS_HTML);
      }
      hasInListItemScope(tagName) {
        return this.hasInDynamicScope(tagName, SCOPING_ELEMENTS_HTML_LIST);
      }
      hasInButtonScope(tagName) {
        return this.hasInDynamicScope(tagName, SCOPING_ELEMENTS_HTML_BUTTON);
      }
      hasNumberedHeaderInScope() {
        for (let i = this.stackTop; i >= 0; i--) {
          const tn = this.tagIDs[i];
          switch (this.treeAdapter.getNamespaceURI(this.items[i])) {
            case NS.HTML: {
              if (NUMBERED_HEADERS.has(tn))
                return true;
              if (SCOPING_ELEMENTS_HTML.has(tn))
                return false;
              break;
            }
            case NS.SVG: {
              if (SCOPING_ELEMENTS_SVG.has(tn))
                return false;
              break;
            }
            case NS.MATHML: {
              if (SCOPING_ELEMENTS_MATHML.has(tn))
                return false;
              break;
            }
          }
        }
        return true;
      }
      hasInTableScope(tagName) {
        for (let i = this.stackTop; i >= 0; i--) {
          if (this.treeAdapter.getNamespaceURI(this.items[i]) !== NS.HTML) {
            continue;
          }
          switch (this.tagIDs[i]) {
            case tagName: {
              return true;
            }
            case TAG_ID.TABLE:
            case TAG_ID.HTML: {
              return false;
            }
          }
        }
        return true;
      }
      hasTableBodyContextInTableScope() {
        for (let i = this.stackTop; i >= 0; i--) {
          if (this.treeAdapter.getNamespaceURI(this.items[i]) !== NS.HTML) {
            continue;
          }
          switch (this.tagIDs[i]) {
            case TAG_ID.TBODY:
            case TAG_ID.THEAD:
            case TAG_ID.TFOOT: {
              return true;
            }
            case TAG_ID.TABLE:
            case TAG_ID.HTML: {
              return false;
            }
          }
        }
        return true;
      }
      hasInSelectScope(tagName) {
        for (let i = this.stackTop; i >= 0; i--) {
          if (this.treeAdapter.getNamespaceURI(this.items[i]) !== NS.HTML) {
            continue;
          }
          switch (this.tagIDs[i]) {
            case tagName: {
              return true;
            }
            case TAG_ID.OPTION:
            case TAG_ID.OPTGROUP: {
              break;
            }
            default: {
              return false;
            }
          }
        }
        return true;
      }
      //Implied end tags
      generateImpliedEndTags() {
        while (this.currentTagId !== void 0 && IMPLICIT_END_TAG_REQUIRED.has(this.currentTagId)) {
          this.pop();
        }
      }
      generateImpliedEndTagsThoroughly() {
        while (this.currentTagId !== void 0 && IMPLICIT_END_TAG_REQUIRED_THOROUGHLY.has(this.currentTagId)) {
          this.pop();
        }
      }
      generateImpliedEndTagsWithExclusion(exclusionId) {
        while (this.currentTagId !== void 0 && this.currentTagId !== exclusionId && IMPLICIT_END_TAG_REQUIRED_THOROUGHLY.has(this.currentTagId)) {
          this.pop();
        }
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/parser/formatting-element-list.js
var NOAH_ARK_CAPACITY, EntryType, MARKER, FormattingElementList;
var init_formatting_element_list = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/parser/formatting-element-list.js"() {
    NOAH_ARK_CAPACITY = 3;
    (function(EntryType2) {
      EntryType2[EntryType2["Marker"] = 0] = "Marker";
      EntryType2[EntryType2["Element"] = 1] = "Element";
    })(EntryType || (EntryType = {}));
    MARKER = { type: EntryType.Marker };
    FormattingElementList = class {
      constructor(treeAdapter) {
        this.treeAdapter = treeAdapter;
        this.entries = [];
        this.bookmark = null;
      }
      //Noah Ark's condition
      //OPTIMIZATION: at first we try to find possible candidates for exclusion using
      //lightweight heuristics without thorough attributes check.
      _getNoahArkConditionCandidates(newElement, neAttrs) {
        const candidates = [];
        const neAttrsLength = neAttrs.length;
        const neTagName = this.treeAdapter.getTagName(newElement);
        const neNamespaceURI = this.treeAdapter.getNamespaceURI(newElement);
        for (let i = 0; i < this.entries.length; i++) {
          const entry = this.entries[i];
          if (entry.type === EntryType.Marker) {
            break;
          }
          const { element } = entry;
          if (this.treeAdapter.getTagName(element) === neTagName && this.treeAdapter.getNamespaceURI(element) === neNamespaceURI) {
            const elementAttrs = this.treeAdapter.getAttrList(element);
            if (elementAttrs.length === neAttrsLength) {
              candidates.push({ idx: i, attrs: elementAttrs });
            }
          }
        }
        return candidates;
      }
      _ensureNoahArkCondition(newElement) {
        if (this.entries.length < NOAH_ARK_CAPACITY)
          return;
        const neAttrs = this.treeAdapter.getAttrList(newElement);
        const candidates = this._getNoahArkConditionCandidates(newElement, neAttrs);
        if (candidates.length < NOAH_ARK_CAPACITY)
          return;
        const neAttrsMap = new Map(neAttrs.map((neAttr) => [neAttr.name, neAttr.value]));
        let validCandidates = 0;
        for (let i = 0; i < candidates.length; i++) {
          const candidate = candidates[i];
          if (candidate.attrs.every((cAttr) => neAttrsMap.get(cAttr.name) === cAttr.value)) {
            validCandidates += 1;
            if (validCandidates >= NOAH_ARK_CAPACITY) {
              this.entries.splice(candidate.idx, 1);
            }
          }
        }
      }
      //Mutations
      insertMarker() {
        this.entries.unshift(MARKER);
      }
      pushElement(element, token) {
        this._ensureNoahArkCondition(element);
        this.entries.unshift({
          type: EntryType.Element,
          element,
          token
        });
      }
      insertElementAfterBookmark(element, token) {
        const bookmarkIdx = this.entries.indexOf(this.bookmark);
        this.entries.splice(bookmarkIdx, 0, {
          type: EntryType.Element,
          element,
          token
        });
      }
      removeEntry(entry) {
        const entryIndex = this.entries.indexOf(entry);
        if (entryIndex !== -1) {
          this.entries.splice(entryIndex, 1);
        }
      }
      /**
       * Clears the list of formatting elements up to the last marker.
       *
       * @see https://html.spec.whatwg.org/multipage/parsing.html#clear-the-list-of-active-formatting-elements-up-to-the-last-marker
       */
      clearToLastMarker() {
        const markerIdx = this.entries.indexOf(MARKER);
        if (markerIdx === -1) {
          this.entries.length = 0;
        } else {
          this.entries.splice(0, markerIdx + 1);
        }
      }
      //Search
      getElementEntryInScopeWithTagName(tagName) {
        const entry = this.entries.find((entry2) => entry2.type === EntryType.Marker || this.treeAdapter.getTagName(entry2.element) === tagName);
        return entry && entry.type === EntryType.Element ? entry : null;
      }
      getElementEntry(element) {
        return this.entries.find((entry) => entry.type === EntryType.Element && entry.element === element);
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/tree-adapters/default.js
var defaultTreeAdapter;
var init_default = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/tree-adapters/default.js"() {
    init_html();
    defaultTreeAdapter = {
      //Node construction
      createDocument() {
        return {
          nodeName: "#document",
          mode: DOCUMENT_MODE.NO_QUIRKS,
          childNodes: []
        };
      },
      createDocumentFragment() {
        return {
          nodeName: "#document-fragment",
          childNodes: []
        };
      },
      createElement(tagName, namespaceURI, attrs) {
        return {
          nodeName: tagName,
          tagName,
          attrs,
          namespaceURI,
          childNodes: [],
          parentNode: null
        };
      },
      createCommentNode(data) {
        return {
          nodeName: "#comment",
          data,
          parentNode: null
        };
      },
      createTextNode(value) {
        return {
          nodeName: "#text",
          value,
          parentNode: null
        };
      },
      //Tree mutation
      appendChild(parentNode, newNode) {
        parentNode.childNodes.push(newNode);
        newNode.parentNode = parentNode;
      },
      insertBefore(parentNode, newNode, referenceNode) {
        const insertionIdx = parentNode.childNodes.indexOf(referenceNode);
        parentNode.childNodes.splice(insertionIdx, 0, newNode);
        newNode.parentNode = parentNode;
      },
      setTemplateContent(templateElement, contentElement) {
        templateElement.content = contentElement;
      },
      getTemplateContent(templateElement) {
        return templateElement.content;
      },
      setDocumentType(document2, name, publicId, systemId) {
        const doctypeNode = document2.childNodes.find((node) => node.nodeName === "#documentType");
        if (doctypeNode) {
          doctypeNode.name = name;
          doctypeNode.publicId = publicId;
          doctypeNode.systemId = systemId;
        } else {
          const node = {
            nodeName: "#documentType",
            name,
            publicId,
            systemId,
            parentNode: null
          };
          defaultTreeAdapter.appendChild(document2, node);
        }
      },
      setDocumentMode(document2, mode) {
        document2.mode = mode;
      },
      getDocumentMode(document2) {
        return document2.mode;
      },
      detachNode(node) {
        if (node.parentNode) {
          const idx = node.parentNode.childNodes.indexOf(node);
          node.parentNode.childNodes.splice(idx, 1);
          node.parentNode = null;
        }
      },
      insertText(parentNode, text) {
        if (parentNode.childNodes.length > 0) {
          const prevNode = parentNode.childNodes[parentNode.childNodes.length - 1];
          if (defaultTreeAdapter.isTextNode(prevNode)) {
            prevNode.value += text;
            return;
          }
        }
        defaultTreeAdapter.appendChild(parentNode, defaultTreeAdapter.createTextNode(text));
      },
      insertTextBefore(parentNode, text, referenceNode) {
        const prevNode = parentNode.childNodes[parentNode.childNodes.indexOf(referenceNode) - 1];
        if (prevNode && defaultTreeAdapter.isTextNode(prevNode)) {
          prevNode.value += text;
        } else {
          defaultTreeAdapter.insertBefore(parentNode, defaultTreeAdapter.createTextNode(text), referenceNode);
        }
      },
      adoptAttributes(recipient, attrs) {
        const recipientAttrsMap = new Set(recipient.attrs.map((attr) => attr.name));
        for (let j = 0; j < attrs.length; j++) {
          if (!recipientAttrsMap.has(attrs[j].name)) {
            recipient.attrs.push(attrs[j]);
          }
        }
      },
      //Tree traversing
      getFirstChild(node) {
        return node.childNodes[0];
      },
      getChildNodes(node) {
        return node.childNodes;
      },
      getParentNode(node) {
        return node.parentNode;
      },
      getAttrList(element) {
        return element.attrs;
      },
      //Node data
      getTagName(element) {
        return element.tagName;
      },
      getNamespaceURI(element) {
        return element.namespaceURI;
      },
      getTextNodeContent(textNode) {
        return textNode.value;
      },
      getCommentNodeContent(commentNode) {
        return commentNode.data;
      },
      getDocumentTypeNodeName(doctypeNode) {
        return doctypeNode.name;
      },
      getDocumentTypeNodePublicId(doctypeNode) {
        return doctypeNode.publicId;
      },
      getDocumentTypeNodeSystemId(doctypeNode) {
        return doctypeNode.systemId;
      },
      //Node types
      isTextNode(node) {
        return node.nodeName === "#text";
      },
      isCommentNode(node) {
        return node.nodeName === "#comment";
      },
      isDocumentTypeNode(node) {
        return node.nodeName === "#documentType";
      },
      isElementNode(node) {
        return Object.prototype.hasOwnProperty.call(node, "tagName");
      },
      // Source code location
      setNodeSourceCodeLocation(node, location2) {
        node.sourceCodeLocation = location2;
      },
      getNodeSourceCodeLocation(node) {
        return node.sourceCodeLocation;
      },
      updateNodeSourceCodeLocation(node, endLocation) {
        node.sourceCodeLocation = { ...node.sourceCodeLocation, ...endLocation };
      }
    };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/common/doctype.js
function hasPrefix(publicId, prefixes) {
  return prefixes.some((prefix) => publicId.startsWith(prefix));
}
function isConforming(token) {
  return token.name === VALID_DOCTYPE_NAME && token.publicId === null && (token.systemId === null || token.systemId === VALID_SYSTEM_ID);
}
function getDocumentMode(token) {
  if (token.name !== VALID_DOCTYPE_NAME) {
    return DOCUMENT_MODE.QUIRKS;
  }
  const { systemId } = token;
  if (systemId && systemId.toLowerCase() === QUIRKS_MODE_SYSTEM_ID) {
    return DOCUMENT_MODE.QUIRKS;
  }
  let { publicId } = token;
  if (publicId !== null) {
    publicId = publicId.toLowerCase();
    if (QUIRKS_MODE_PUBLIC_IDS.has(publicId)) {
      return DOCUMENT_MODE.QUIRKS;
    }
    let prefixes = systemId === null ? QUIRKS_MODE_NO_SYSTEM_ID_PUBLIC_ID_PREFIXES : QUIRKS_MODE_PUBLIC_ID_PREFIXES;
    if (hasPrefix(publicId, prefixes)) {
      return DOCUMENT_MODE.QUIRKS;
    }
    prefixes = systemId === null ? LIMITED_QUIRKS_PUBLIC_ID_PREFIXES : LIMITED_QUIRKS_WITH_SYSTEM_ID_PUBLIC_ID_PREFIXES;
    if (hasPrefix(publicId, prefixes)) {
      return DOCUMENT_MODE.LIMITED_QUIRKS;
    }
  }
  return DOCUMENT_MODE.NO_QUIRKS;
}
var VALID_DOCTYPE_NAME, VALID_SYSTEM_ID, QUIRKS_MODE_SYSTEM_ID, QUIRKS_MODE_PUBLIC_ID_PREFIXES, QUIRKS_MODE_NO_SYSTEM_ID_PUBLIC_ID_PREFIXES, QUIRKS_MODE_PUBLIC_IDS, LIMITED_QUIRKS_PUBLIC_ID_PREFIXES, LIMITED_QUIRKS_WITH_SYSTEM_ID_PUBLIC_ID_PREFIXES;
var init_doctype = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/common/doctype.js"() {
    init_html();
    VALID_DOCTYPE_NAME = "html";
    VALID_SYSTEM_ID = "about:legacy-compat";
    QUIRKS_MODE_SYSTEM_ID = "http://www.ibm.com/data/dtd/v11/ibmxhtml1-transitional.dtd";
    QUIRKS_MODE_PUBLIC_ID_PREFIXES = [
      "+//silmaril//dtd html pro v0r11 19970101//",
      "-//as//dtd html 3.0 aswedit + extensions//",
      "-//advasoft ltd//dtd html 3.0 aswedit + extensions//",
      "-//ietf//dtd html 2.0 level 1//",
      "-//ietf//dtd html 2.0 level 2//",
      "-//ietf//dtd html 2.0 strict level 1//",
      "-//ietf//dtd html 2.0 strict level 2//",
      "-//ietf//dtd html 2.0 strict//",
      "-//ietf//dtd html 2.0//",
      "-//ietf//dtd html 2.1e//",
      "-//ietf//dtd html 3.0//",
      "-//ietf//dtd html 3.2 final//",
      "-//ietf//dtd html 3.2//",
      "-//ietf//dtd html 3//",
      "-//ietf//dtd html level 0//",
      "-//ietf//dtd html level 1//",
      "-//ietf//dtd html level 2//",
      "-//ietf//dtd html level 3//",
      "-//ietf//dtd html strict level 0//",
      "-//ietf//dtd html strict level 1//",
      "-//ietf//dtd html strict level 2//",
      "-//ietf//dtd html strict level 3//",
      "-//ietf//dtd html strict//",
      "-//ietf//dtd html//",
      "-//metrius//dtd metrius presentational//",
      "-//microsoft//dtd internet explorer 2.0 html strict//",
      "-//microsoft//dtd internet explorer 2.0 html//",
      "-//microsoft//dtd internet explorer 2.0 tables//",
      "-//microsoft//dtd internet explorer 3.0 html strict//",
      "-//microsoft//dtd internet explorer 3.0 html//",
      "-//microsoft//dtd internet explorer 3.0 tables//",
      "-//netscape comm. corp.//dtd html//",
      "-//netscape comm. corp.//dtd strict html//",
      "-//o'reilly and associates//dtd html 2.0//",
      "-//o'reilly and associates//dtd html extended 1.0//",
      "-//o'reilly and associates//dtd html extended relaxed 1.0//",
      "-//sq//dtd html 2.0 hotmetal + extensions//",
      "-//softquad software//dtd hotmetal pro 6.0::19990601::extensions to html 4.0//",
      "-//softquad//dtd hotmetal pro 4.0::19971010::extensions to html 4.0//",
      "-//spyglass//dtd html 2.0 extended//",
      "-//sun microsystems corp.//dtd hotjava html//",
      "-//sun microsystems corp.//dtd hotjava strict html//",
      "-//w3c//dtd html 3 1995-03-24//",
      "-//w3c//dtd html 3.2 draft//",
      "-//w3c//dtd html 3.2 final//",
      "-//w3c//dtd html 3.2//",
      "-//w3c//dtd html 3.2s draft//",
      "-//w3c//dtd html 4.0 frameset//",
      "-//w3c//dtd html 4.0 transitional//",
      "-//w3c//dtd html experimental 19960712//",
      "-//w3c//dtd html experimental 970421//",
      "-//w3c//dtd w3 html//",
      "-//w3o//dtd w3 html 3.0//",
      "-//webtechs//dtd mozilla html 2.0//",
      "-//webtechs//dtd mozilla html//"
    ];
    QUIRKS_MODE_NO_SYSTEM_ID_PUBLIC_ID_PREFIXES = [
      ...QUIRKS_MODE_PUBLIC_ID_PREFIXES,
      "-//w3c//dtd html 4.01 frameset//",
      "-//w3c//dtd html 4.01 transitional//"
    ];
    QUIRKS_MODE_PUBLIC_IDS = /* @__PURE__ */ new Set([
      "-//w3o//dtd w3 html strict 3.0//en//",
      "-/w3c/dtd html 4.0 transitional/en",
      "html"
    ]);
    LIMITED_QUIRKS_PUBLIC_ID_PREFIXES = ["-//w3c//dtd xhtml 1.0 frameset//", "-//w3c//dtd xhtml 1.0 transitional//"];
    LIMITED_QUIRKS_WITH_SYSTEM_ID_PUBLIC_ID_PREFIXES = [
      ...LIMITED_QUIRKS_PUBLIC_ID_PREFIXES,
      "-//w3c//dtd html 4.01 frameset//",
      "-//w3c//dtd html 4.01 transitional//"
    ];
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/common/foreign-content.js
var foreign_content_exports = {};
__export(foreign_content_exports, {
  SVG_TAG_NAMES_ADJUSTMENT_MAP: () => SVG_TAG_NAMES_ADJUSTMENT_MAP,
  adjustTokenMathMLAttrs: () => adjustTokenMathMLAttrs,
  adjustTokenSVGAttrs: () => adjustTokenSVGAttrs,
  adjustTokenSVGTagName: () => adjustTokenSVGTagName,
  adjustTokenXMLAttrs: () => adjustTokenXMLAttrs,
  causesExit: () => causesExit,
  isIntegrationPoint: () => isIntegrationPoint
});
function causesExit(startTagToken) {
  const tn = startTagToken.tagID;
  const isFontWithAttrs = tn === TAG_ID.FONT && startTagToken.attrs.some(({ name }) => name === ATTRS.COLOR || name === ATTRS.SIZE || name === ATTRS.FACE);
  return isFontWithAttrs || EXITS_FOREIGN_CONTENT.has(tn);
}
function adjustTokenMathMLAttrs(token) {
  for (let i = 0; i < token.attrs.length; i++) {
    if (token.attrs[i].name === DEFINITION_URL_ATTR) {
      token.attrs[i].name = ADJUSTED_DEFINITION_URL_ATTR;
      break;
    }
  }
}
function adjustTokenSVGAttrs(token) {
  for (let i = 0; i < token.attrs.length; i++) {
    const adjustedAttrName = SVG_ATTRS_ADJUSTMENT_MAP.get(token.attrs[i].name);
    if (adjustedAttrName != null) {
      token.attrs[i].name = adjustedAttrName;
    }
  }
}
function adjustTokenXMLAttrs(token) {
  for (let i = 0; i < token.attrs.length; i++) {
    const adjustedAttrEntry = XML_ATTRS_ADJUSTMENT_MAP.get(token.attrs[i].name);
    if (adjustedAttrEntry) {
      token.attrs[i].prefix = adjustedAttrEntry.prefix;
      token.attrs[i].name = adjustedAttrEntry.name;
      token.attrs[i].namespace = adjustedAttrEntry.namespace;
    }
  }
}
function adjustTokenSVGTagName(token) {
  const adjustedTagName = SVG_TAG_NAMES_ADJUSTMENT_MAP.get(token.tagName);
  if (adjustedTagName != null) {
    token.tagName = adjustedTagName;
    token.tagID = getTagID(token.tagName);
  }
}
function isMathMLTextIntegrationPoint(tn, ns) {
  return ns === NS.MATHML && (tn === TAG_ID.MI || tn === TAG_ID.MO || tn === TAG_ID.MN || tn === TAG_ID.MS || tn === TAG_ID.MTEXT);
}
function isHtmlIntegrationPoint(tn, ns, attrs) {
  if (ns === NS.MATHML && tn === TAG_ID.ANNOTATION_XML) {
    for (let i = 0; i < attrs.length; i++) {
      if (attrs[i].name === ATTRS.ENCODING) {
        const value = attrs[i].value.toLowerCase();
        return value === MIME_TYPES.TEXT_HTML || value === MIME_TYPES.APPLICATION_XML;
      }
    }
  }
  return ns === NS.SVG && (tn === TAG_ID.FOREIGN_OBJECT || tn === TAG_ID.DESC || tn === TAG_ID.TITLE);
}
function isIntegrationPoint(tn, ns, attrs, foreignNS) {
  return (!foreignNS || foreignNS === NS.HTML) && isHtmlIntegrationPoint(tn, ns, attrs) || (!foreignNS || foreignNS === NS.MATHML) && isMathMLTextIntegrationPoint(tn, ns);
}
var MIME_TYPES, DEFINITION_URL_ATTR, ADJUSTED_DEFINITION_URL_ATTR, SVG_ATTRS_ADJUSTMENT_MAP, XML_ATTRS_ADJUSTMENT_MAP, SVG_TAG_NAMES_ADJUSTMENT_MAP, EXITS_FOREIGN_CONTENT;
var init_foreign_content = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/common/foreign-content.js"() {
    init_html();
    MIME_TYPES = {
      TEXT_HTML: "text/html",
      APPLICATION_XML: "application/xhtml+xml"
    };
    DEFINITION_URL_ATTR = "definitionurl";
    ADJUSTED_DEFINITION_URL_ATTR = "definitionURL";
    SVG_ATTRS_ADJUSTMENT_MAP = new Map([
      "attributeName",
      "attributeType",
      "baseFrequency",
      "baseProfile",
      "calcMode",
      "clipPathUnits",
      "diffuseConstant",
      "edgeMode",
      "filterUnits",
      "glyphRef",
      "gradientTransform",
      "gradientUnits",
      "kernelMatrix",
      "kernelUnitLength",
      "keyPoints",
      "keySplines",
      "keyTimes",
      "lengthAdjust",
      "limitingConeAngle",
      "markerHeight",
      "markerUnits",
      "markerWidth",
      "maskContentUnits",
      "maskUnits",
      "numOctaves",
      "pathLength",
      "patternContentUnits",
      "patternTransform",
      "patternUnits",
      "pointsAtX",
      "pointsAtY",
      "pointsAtZ",
      "preserveAlpha",
      "preserveAspectRatio",
      "primitiveUnits",
      "refX",
      "refY",
      "repeatCount",
      "repeatDur",
      "requiredExtensions",
      "requiredFeatures",
      "specularConstant",
      "specularExponent",
      "spreadMethod",
      "startOffset",
      "stdDeviation",
      "stitchTiles",
      "surfaceScale",
      "systemLanguage",
      "tableValues",
      "targetX",
      "targetY",
      "textLength",
      "viewBox",
      "viewTarget",
      "xChannelSelector",
      "yChannelSelector",
      "zoomAndPan"
    ].map((attr) => [attr.toLowerCase(), attr]));
    XML_ATTRS_ADJUSTMENT_MAP = /* @__PURE__ */ new Map([
      ["xlink:actuate", { prefix: "xlink", name: "actuate", namespace: NS.XLINK }],
      ["xlink:arcrole", { prefix: "xlink", name: "arcrole", namespace: NS.XLINK }],
      ["xlink:href", { prefix: "xlink", name: "href", namespace: NS.XLINK }],
      ["xlink:role", { prefix: "xlink", name: "role", namespace: NS.XLINK }],
      ["xlink:show", { prefix: "xlink", name: "show", namespace: NS.XLINK }],
      ["xlink:title", { prefix: "xlink", name: "title", namespace: NS.XLINK }],
      ["xlink:type", { prefix: "xlink", name: "type", namespace: NS.XLINK }],
      ["xml:lang", { prefix: "xml", name: "lang", namespace: NS.XML }],
      ["xml:space", { prefix: "xml", name: "space", namespace: NS.XML }],
      ["xmlns", { prefix: "", name: "xmlns", namespace: NS.XMLNS }],
      ["xmlns:xlink", { prefix: "xmlns", name: "xlink", namespace: NS.XMLNS }]
    ]);
    SVG_TAG_NAMES_ADJUSTMENT_MAP = new Map([
      "altGlyph",
      "altGlyphDef",
      "altGlyphItem",
      "animateColor",
      "animateMotion",
      "animateTransform",
      "clipPath",
      "feBlend",
      "feColorMatrix",
      "feComponentTransfer",
      "feComposite",
      "feConvolveMatrix",
      "feDiffuseLighting",
      "feDisplacementMap",
      "feDistantLight",
      "feFlood",
      "feFuncA",
      "feFuncB",
      "feFuncG",
      "feFuncR",
      "feGaussianBlur",
      "feImage",
      "feMerge",
      "feMergeNode",
      "feMorphology",
      "feOffset",
      "fePointLight",
      "feSpecularLighting",
      "feSpotLight",
      "feTile",
      "feTurbulence",
      "foreignObject",
      "glyphRef",
      "linearGradient",
      "radialGradient",
      "textPath"
    ].map((tn) => [tn.toLowerCase(), tn]));
    EXITS_FOREIGN_CONTENT = /* @__PURE__ */ new Set([
      TAG_ID.B,
      TAG_ID.BIG,
      TAG_ID.BLOCKQUOTE,
      TAG_ID.BODY,
      TAG_ID.BR,
      TAG_ID.CENTER,
      TAG_ID.CODE,
      TAG_ID.DD,
      TAG_ID.DIV,
      TAG_ID.DL,
      TAG_ID.DT,
      TAG_ID.EM,
      TAG_ID.EMBED,
      TAG_ID.H1,
      TAG_ID.H2,
      TAG_ID.H3,
      TAG_ID.H4,
      TAG_ID.H5,
      TAG_ID.H6,
      TAG_ID.HEAD,
      TAG_ID.HR,
      TAG_ID.I,
      TAG_ID.IMG,
      TAG_ID.LI,
      TAG_ID.LISTING,
      TAG_ID.MENU,
      TAG_ID.META,
      TAG_ID.NOBR,
      TAG_ID.OL,
      TAG_ID.P,
      TAG_ID.PRE,
      TAG_ID.RUBY,
      TAG_ID.S,
      TAG_ID.SMALL,
      TAG_ID.SPAN,
      TAG_ID.STRONG,
      TAG_ID.STRIKE,
      TAG_ID.SUB,
      TAG_ID.SUP,
      TAG_ID.TABLE,
      TAG_ID.TT,
      TAG_ID.U,
      TAG_ID.UL,
      TAG_ID.VAR
    ]);
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/parser/index.js
function aaObtainFormattingElementEntry(p, token) {
  let formattingElementEntry = p.activeFormattingElements.getElementEntryInScopeWithTagName(token.tagName);
  if (formattingElementEntry) {
    if (!p.openElements.contains(formattingElementEntry.element)) {
      p.activeFormattingElements.removeEntry(formattingElementEntry);
      formattingElementEntry = null;
    } else if (!p.openElements.hasInScope(token.tagID)) {
      formattingElementEntry = null;
    }
  } else {
    genericEndTagInBody(p, token);
  }
  return formattingElementEntry;
}
function aaObtainFurthestBlock(p, formattingElementEntry) {
  let furthestBlock = null;
  let idx = p.openElements.stackTop;
  for (; idx >= 0; idx--) {
    const element = p.openElements.items[idx];
    if (element === formattingElementEntry.element) {
      break;
    }
    if (p._isSpecialElement(element, p.openElements.tagIDs[idx])) {
      furthestBlock = element;
    }
  }
  if (!furthestBlock) {
    p.openElements.shortenToLength(Math.max(idx, 0));
    p.activeFormattingElements.removeEntry(formattingElementEntry);
  }
  return furthestBlock;
}
function aaInnerLoop(p, furthestBlock, formattingElement) {
  let lastElement = furthestBlock;
  let nextElement = p.openElements.getCommonAncestor(furthestBlock);
  for (let i = 0, element = nextElement; element !== formattingElement; i++, element = nextElement) {
    nextElement = p.openElements.getCommonAncestor(element);
    const elementEntry = p.activeFormattingElements.getElementEntry(element);
    const counterOverflow = elementEntry && i >= AA_INNER_LOOP_ITER;
    const shouldRemoveFromOpenElements = !elementEntry || counterOverflow;
    if (shouldRemoveFromOpenElements) {
      if (counterOverflow) {
        p.activeFormattingElements.removeEntry(elementEntry);
      }
      p.openElements.remove(element);
    } else {
      element = aaRecreateElementFromEntry(p, elementEntry);
      if (lastElement === furthestBlock) {
        p.activeFormattingElements.bookmark = elementEntry;
      }
      p.treeAdapter.detachNode(lastElement);
      p.treeAdapter.appendChild(element, lastElement);
      lastElement = element;
    }
  }
  return lastElement;
}
function aaRecreateElementFromEntry(p, elementEntry) {
  const ns = p.treeAdapter.getNamespaceURI(elementEntry.element);
  const newElement = p.treeAdapter.createElement(elementEntry.token.tagName, ns, elementEntry.token.attrs);
  p.openElements.replace(elementEntry.element, newElement);
  elementEntry.element = newElement;
  return newElement;
}
function aaInsertLastNodeInCommonAncestor(p, commonAncestor, lastElement) {
  const tn = p.treeAdapter.getTagName(commonAncestor);
  const tid = getTagID(tn);
  if (p._isElementCausesFosterParenting(tid)) {
    p._fosterParentElement(lastElement);
  } else {
    const ns = p.treeAdapter.getNamespaceURI(commonAncestor);
    if (tid === TAG_ID.TEMPLATE && ns === NS.HTML) {
      commonAncestor = p.treeAdapter.getTemplateContent(commonAncestor);
    }
    p.treeAdapter.appendChild(commonAncestor, lastElement);
  }
}
function aaReplaceFormattingElement(p, furthestBlock, formattingElementEntry) {
  const ns = p.treeAdapter.getNamespaceURI(formattingElementEntry.element);
  const { token } = formattingElementEntry;
  const newElement = p.treeAdapter.createElement(token.tagName, ns, token.attrs);
  p._adoptNodes(furthestBlock, newElement);
  p.treeAdapter.appendChild(furthestBlock, newElement);
  p.activeFormattingElements.insertElementAfterBookmark(newElement, token);
  p.activeFormattingElements.removeEntry(formattingElementEntry);
  p.openElements.remove(formattingElementEntry.element);
  p.openElements.insertAfter(furthestBlock, newElement, token.tagID);
}
function callAdoptionAgency(p, token) {
  for (let i = 0; i < AA_OUTER_LOOP_ITER; i++) {
    const formattingElementEntry = aaObtainFormattingElementEntry(p, token);
    if (!formattingElementEntry) {
      break;
    }
    const furthestBlock = aaObtainFurthestBlock(p, formattingElementEntry);
    if (!furthestBlock) {
      break;
    }
    p.activeFormattingElements.bookmark = formattingElementEntry;
    const lastElement = aaInnerLoop(p, furthestBlock, formattingElementEntry.element);
    const commonAncestor = p.openElements.getCommonAncestor(formattingElementEntry.element);
    p.treeAdapter.detachNode(lastElement);
    if (commonAncestor)
      aaInsertLastNodeInCommonAncestor(p, commonAncestor, lastElement);
    aaReplaceFormattingElement(p, furthestBlock, formattingElementEntry);
  }
}
function appendComment(p, token) {
  p._appendCommentNode(token, p.openElements.currentTmplContentOrNode);
}
function appendCommentToRootHtmlElement(p, token) {
  p._appendCommentNode(token, p.openElements.items[0]);
}
function appendCommentToDocument(p, token) {
  p._appendCommentNode(token, p.document);
}
function stopParsing(p, token) {
  p.stopped = true;
  if (token.location) {
    const target = p.fragmentContext ? 0 : 2;
    for (let i = p.openElements.stackTop; i >= target; i--) {
      p._setEndLocation(p.openElements.items[i], token);
    }
    if (!p.fragmentContext && p.openElements.stackTop >= 0) {
      const htmlElement = p.openElements.items[0];
      const htmlLocation = p.treeAdapter.getNodeSourceCodeLocation(htmlElement);
      if (htmlLocation && !htmlLocation.endTag) {
        p._setEndLocation(htmlElement, token);
        if (p.openElements.stackTop >= 1) {
          const bodyElement = p.openElements.items[1];
          const bodyLocation = p.treeAdapter.getNodeSourceCodeLocation(bodyElement);
          if (bodyLocation && !bodyLocation.endTag) {
            p._setEndLocation(bodyElement, token);
          }
        }
      }
    }
  }
}
function doctypeInInitialMode(p, token) {
  p._setDocumentType(token);
  const mode = token.forceQuirks ? DOCUMENT_MODE.QUIRKS : getDocumentMode(token);
  if (!isConforming(token)) {
    p._err(token, ERR.nonConformingDoctype);
  }
  p.treeAdapter.setDocumentMode(p.document, mode);
  p.insertionMode = InsertionMode.BEFORE_HTML;
}
function tokenInInitialMode(p, token) {
  p._err(token, ERR.missingDoctype, true);
  p.treeAdapter.setDocumentMode(p.document, DOCUMENT_MODE.QUIRKS);
  p.insertionMode = InsertionMode.BEFORE_HTML;
  p._processToken(token);
}
function startTagBeforeHtml(p, token) {
  if (token.tagID === TAG_ID.HTML) {
    p._insertElement(token, NS.HTML);
    p.insertionMode = InsertionMode.BEFORE_HEAD;
  } else {
    tokenBeforeHtml(p, token);
  }
}
function endTagBeforeHtml(p, token) {
  const tn = token.tagID;
  if (tn === TAG_ID.HTML || tn === TAG_ID.HEAD || tn === TAG_ID.BODY || tn === TAG_ID.BR) {
    tokenBeforeHtml(p, token);
  }
}
function tokenBeforeHtml(p, token) {
  p._insertFakeRootElement();
  p.insertionMode = InsertionMode.BEFORE_HEAD;
  p._processToken(token);
}
function startTagBeforeHead(p, token) {
  switch (token.tagID) {
    case TAG_ID.HTML: {
      startTagInBody(p, token);
      break;
    }
    case TAG_ID.HEAD: {
      p._insertElement(token, NS.HTML);
      p.headElement = p.openElements.current;
      p.insertionMode = InsertionMode.IN_HEAD;
      break;
    }
    default: {
      tokenBeforeHead(p, token);
    }
  }
}
function endTagBeforeHead(p, token) {
  const tn = token.tagID;
  if (tn === TAG_ID.HEAD || tn === TAG_ID.BODY || tn === TAG_ID.HTML || tn === TAG_ID.BR) {
    tokenBeforeHead(p, token);
  } else {
    p._err(token, ERR.endTagWithoutMatchingOpenElement);
  }
}
function tokenBeforeHead(p, token) {
  p._insertFakeElement(TAG_NAMES.HEAD, TAG_ID.HEAD);
  p.headElement = p.openElements.current;
  p.insertionMode = InsertionMode.IN_HEAD;
  p._processToken(token);
}
function startTagInHead(p, token) {
  switch (token.tagID) {
    case TAG_ID.HTML: {
      startTagInBody(p, token);
      break;
    }
    case TAG_ID.BASE:
    case TAG_ID.BASEFONT:
    case TAG_ID.BGSOUND:
    case TAG_ID.LINK:
    case TAG_ID.META: {
      p._appendElement(token, NS.HTML);
      token.ackSelfClosing = true;
      break;
    }
    case TAG_ID.TITLE: {
      p._switchToTextParsing(token, TokenizerMode.RCDATA);
      break;
    }
    case TAG_ID.NOSCRIPT: {
      if (p.options.scriptingEnabled) {
        p._switchToTextParsing(token, TokenizerMode.RAWTEXT);
      } else {
        p._insertElement(token, NS.HTML);
        p.insertionMode = InsertionMode.IN_HEAD_NO_SCRIPT;
      }
      break;
    }
    case TAG_ID.NOFRAMES:
    case TAG_ID.STYLE: {
      p._switchToTextParsing(token, TokenizerMode.RAWTEXT);
      break;
    }
    case TAG_ID.SCRIPT: {
      p._switchToTextParsing(token, TokenizerMode.SCRIPT_DATA);
      break;
    }
    case TAG_ID.TEMPLATE: {
      p._insertTemplate(token);
      p.activeFormattingElements.insertMarker();
      p.framesetOk = false;
      p.insertionMode = InsertionMode.IN_TEMPLATE;
      p.tmplInsertionModeStack.unshift(InsertionMode.IN_TEMPLATE);
      break;
    }
    case TAG_ID.HEAD: {
      p._err(token, ERR.misplacedStartTagForHeadElement);
      break;
    }
    default: {
      tokenInHead(p, token);
    }
  }
}
function endTagInHead(p, token) {
  switch (token.tagID) {
    case TAG_ID.HEAD: {
      p.openElements.pop();
      p.insertionMode = InsertionMode.AFTER_HEAD;
      break;
    }
    case TAG_ID.BODY:
    case TAG_ID.BR:
    case TAG_ID.HTML: {
      tokenInHead(p, token);
      break;
    }
    case TAG_ID.TEMPLATE: {
      templateEndTagInHead(p, token);
      break;
    }
    default: {
      p._err(token, ERR.endTagWithoutMatchingOpenElement);
    }
  }
}
function templateEndTagInHead(p, token) {
  if (p.openElements.tmplCount > 0) {
    p.openElements.generateImpliedEndTagsThoroughly();
    if (p.openElements.currentTagId !== TAG_ID.TEMPLATE) {
      p._err(token, ERR.closingOfElementWithOpenChildElements);
    }
    p.openElements.popUntilTagNamePopped(TAG_ID.TEMPLATE);
    p.activeFormattingElements.clearToLastMarker();
    p.tmplInsertionModeStack.shift();
    p._resetInsertionMode();
  } else {
    p._err(token, ERR.endTagWithoutMatchingOpenElement);
  }
}
function tokenInHead(p, token) {
  p.openElements.pop();
  p.insertionMode = InsertionMode.AFTER_HEAD;
  p._processToken(token);
}
function startTagInHeadNoScript(p, token) {
  switch (token.tagID) {
    case TAG_ID.HTML: {
      startTagInBody(p, token);
      break;
    }
    case TAG_ID.BASEFONT:
    case TAG_ID.BGSOUND:
    case TAG_ID.HEAD:
    case TAG_ID.LINK:
    case TAG_ID.META:
    case TAG_ID.NOFRAMES:
    case TAG_ID.STYLE: {
      startTagInHead(p, token);
      break;
    }
    case TAG_ID.NOSCRIPT: {
      p._err(token, ERR.nestedNoscriptInHead);
      break;
    }
    default: {
      tokenInHeadNoScript(p, token);
    }
  }
}
function endTagInHeadNoScript(p, token) {
  switch (token.tagID) {
    case TAG_ID.NOSCRIPT: {
      p.openElements.pop();
      p.insertionMode = InsertionMode.IN_HEAD;
      break;
    }
    case TAG_ID.BR: {
      tokenInHeadNoScript(p, token);
      break;
    }
    default: {
      p._err(token, ERR.endTagWithoutMatchingOpenElement);
    }
  }
}
function tokenInHeadNoScript(p, token) {
  const errCode = token.type === TokenType.EOF ? ERR.openElementsLeftAfterEof : ERR.disallowedContentInNoscriptInHead;
  p._err(token, errCode);
  p.openElements.pop();
  p.insertionMode = InsertionMode.IN_HEAD;
  p._processToken(token);
}
function startTagAfterHead(p, token) {
  switch (token.tagID) {
    case TAG_ID.HTML: {
      startTagInBody(p, token);
      break;
    }
    case TAG_ID.BODY: {
      p._insertElement(token, NS.HTML);
      p.framesetOk = false;
      p.insertionMode = InsertionMode.IN_BODY;
      break;
    }
    case TAG_ID.FRAMESET: {
      p._insertElement(token, NS.HTML);
      p.insertionMode = InsertionMode.IN_FRAMESET;
      break;
    }
    case TAG_ID.BASE:
    case TAG_ID.BASEFONT:
    case TAG_ID.BGSOUND:
    case TAG_ID.LINK:
    case TAG_ID.META:
    case TAG_ID.NOFRAMES:
    case TAG_ID.SCRIPT:
    case TAG_ID.STYLE:
    case TAG_ID.TEMPLATE:
    case TAG_ID.TITLE: {
      p._err(token, ERR.abandonedHeadElementChild);
      p.openElements.push(p.headElement, TAG_ID.HEAD);
      startTagInHead(p, token);
      p.openElements.remove(p.headElement);
      break;
    }
    case TAG_ID.HEAD: {
      p._err(token, ERR.misplacedStartTagForHeadElement);
      break;
    }
    default: {
      tokenAfterHead(p, token);
    }
  }
}
function endTagAfterHead(p, token) {
  switch (token.tagID) {
    case TAG_ID.BODY:
    case TAG_ID.HTML:
    case TAG_ID.BR: {
      tokenAfterHead(p, token);
      break;
    }
    case TAG_ID.TEMPLATE: {
      templateEndTagInHead(p, token);
      break;
    }
    default: {
      p._err(token, ERR.endTagWithoutMatchingOpenElement);
    }
  }
}
function tokenAfterHead(p, token) {
  p._insertFakeElement(TAG_NAMES.BODY, TAG_ID.BODY);
  p.insertionMode = InsertionMode.IN_BODY;
  modeInBody(p, token);
}
function modeInBody(p, token) {
  switch (token.type) {
    case TokenType.CHARACTER: {
      characterInBody(p, token);
      break;
    }
    case TokenType.WHITESPACE_CHARACTER: {
      whitespaceCharacterInBody(p, token);
      break;
    }
    case TokenType.COMMENT: {
      appendComment(p, token);
      break;
    }
    case TokenType.START_TAG: {
      startTagInBody(p, token);
      break;
    }
    case TokenType.END_TAG: {
      endTagInBody(p, token);
      break;
    }
    case TokenType.EOF: {
      eofInBody(p, token);
      break;
    }
    default:
  }
}
function whitespaceCharacterInBody(p, token) {
  p._reconstructActiveFormattingElements();
  p._insertCharacters(token);
}
function characterInBody(p, token) {
  p._reconstructActiveFormattingElements();
  p._insertCharacters(token);
  p.framesetOk = false;
}
function htmlStartTagInBody(p, token) {
  if (p.openElements.tmplCount === 0) {
    p.treeAdapter.adoptAttributes(p.openElements.items[0], token.attrs);
  }
}
function bodyStartTagInBody(p, token) {
  const bodyElement = p.openElements.tryPeekProperlyNestedBodyElement();
  if (bodyElement && p.openElements.tmplCount === 0) {
    p.framesetOk = false;
    p.treeAdapter.adoptAttributes(bodyElement, token.attrs);
  }
}
function framesetStartTagInBody(p, token) {
  const bodyElement = p.openElements.tryPeekProperlyNestedBodyElement();
  if (p.framesetOk && bodyElement) {
    p.treeAdapter.detachNode(bodyElement);
    p.openElements.popAllUpToHtmlElement();
    p._insertElement(token, NS.HTML);
    p.insertionMode = InsertionMode.IN_FRAMESET;
  }
}
function addressStartTagInBody(p, token) {
  if (p.openElements.hasInButtonScope(TAG_ID.P)) {
    p._closePElement();
  }
  p._insertElement(token, NS.HTML);
}
function numberedHeaderStartTagInBody(p, token) {
  if (p.openElements.hasInButtonScope(TAG_ID.P)) {
    p._closePElement();
  }
  if (p.openElements.currentTagId !== void 0 && NUMBERED_HEADERS.has(p.openElements.currentTagId)) {
    p.openElements.pop();
  }
  p._insertElement(token, NS.HTML);
}
function preStartTagInBody(p, token) {
  if (p.openElements.hasInButtonScope(TAG_ID.P)) {
    p._closePElement();
  }
  p._insertElement(token, NS.HTML);
  p.skipNextNewLine = true;
  p.framesetOk = false;
}
function formStartTagInBody(p, token) {
  const inTemplate = p.openElements.tmplCount > 0;
  if (!p.formElement || inTemplate) {
    if (p.openElements.hasInButtonScope(TAG_ID.P)) {
      p._closePElement();
    }
    p._insertElement(token, NS.HTML);
    if (!inTemplate) {
      p.formElement = p.openElements.current;
    }
  }
}
function listItemStartTagInBody(p, token) {
  p.framesetOk = false;
  const tn = token.tagID;
  for (let i = p.openElements.stackTop; i >= 0; i--) {
    const elementId = p.openElements.tagIDs[i];
    if (tn === TAG_ID.LI && elementId === TAG_ID.LI || (tn === TAG_ID.DD || tn === TAG_ID.DT) && (elementId === TAG_ID.DD || elementId === TAG_ID.DT)) {
      p.openElements.generateImpliedEndTagsWithExclusion(elementId);
      p.openElements.popUntilTagNamePopped(elementId);
      break;
    }
    if (elementId !== TAG_ID.ADDRESS && elementId !== TAG_ID.DIV && elementId !== TAG_ID.P && p._isSpecialElement(p.openElements.items[i], elementId)) {
      break;
    }
  }
  if (p.openElements.hasInButtonScope(TAG_ID.P)) {
    p._closePElement();
  }
  p._insertElement(token, NS.HTML);
}
function plaintextStartTagInBody(p, token) {
  if (p.openElements.hasInButtonScope(TAG_ID.P)) {
    p._closePElement();
  }
  p._insertElement(token, NS.HTML);
  p.tokenizer.state = TokenizerMode.PLAINTEXT;
}
function buttonStartTagInBody(p, token) {
  if (p.openElements.hasInScope(TAG_ID.BUTTON)) {
    p.openElements.generateImpliedEndTags();
    p.openElements.popUntilTagNamePopped(TAG_ID.BUTTON);
  }
  p._reconstructActiveFormattingElements();
  p._insertElement(token, NS.HTML);
  p.framesetOk = false;
}
function aStartTagInBody(p, token) {
  const activeElementEntry = p.activeFormattingElements.getElementEntryInScopeWithTagName(TAG_NAMES.A);
  if (activeElementEntry) {
    callAdoptionAgency(p, token);
    p.openElements.remove(activeElementEntry.element);
    p.activeFormattingElements.removeEntry(activeElementEntry);
  }
  p._reconstructActiveFormattingElements();
  p._insertElement(token, NS.HTML);
  p.activeFormattingElements.pushElement(p.openElements.current, token);
}
function bStartTagInBody(p, token) {
  p._reconstructActiveFormattingElements();
  p._insertElement(token, NS.HTML);
  p.activeFormattingElements.pushElement(p.openElements.current, token);
}
function nobrStartTagInBody(p, token) {
  p._reconstructActiveFormattingElements();
  if (p.openElements.hasInScope(TAG_ID.NOBR)) {
    callAdoptionAgency(p, token);
    p._reconstructActiveFormattingElements();
  }
  p._insertElement(token, NS.HTML);
  p.activeFormattingElements.pushElement(p.openElements.current, token);
}
function appletStartTagInBody(p, token) {
  p._reconstructActiveFormattingElements();
  p._insertElement(token, NS.HTML);
  p.activeFormattingElements.insertMarker();
  p.framesetOk = false;
}
function tableStartTagInBody(p, token) {
  if (p.treeAdapter.getDocumentMode(p.document) !== DOCUMENT_MODE.QUIRKS && p.openElements.hasInButtonScope(TAG_ID.P)) {
    p._closePElement();
  }
  p._insertElement(token, NS.HTML);
  p.framesetOk = false;
  p.insertionMode = InsertionMode.IN_TABLE;
}
function areaStartTagInBody(p, token) {
  p._reconstructActiveFormattingElements();
  p._appendElement(token, NS.HTML);
  p.framesetOk = false;
  token.ackSelfClosing = true;
}
function isHiddenInput(token) {
  const inputType = getTokenAttr(token, ATTRS.TYPE);
  return inputType != null && inputType.toLowerCase() === HIDDEN_INPUT_TYPE;
}
function inputStartTagInBody(p, token) {
  p._reconstructActiveFormattingElements();
  p._appendElement(token, NS.HTML);
  if (!isHiddenInput(token)) {
    p.framesetOk = false;
  }
  token.ackSelfClosing = true;
}
function paramStartTagInBody(p, token) {
  p._appendElement(token, NS.HTML);
  token.ackSelfClosing = true;
}
function hrStartTagInBody(p, token) {
  if (p.openElements.hasInButtonScope(TAG_ID.P)) {
    p._closePElement();
  }
  p._appendElement(token, NS.HTML);
  p.framesetOk = false;
  token.ackSelfClosing = true;
}
function imageStartTagInBody(p, token) {
  token.tagName = TAG_NAMES.IMG;
  token.tagID = TAG_ID.IMG;
  areaStartTagInBody(p, token);
}
function textareaStartTagInBody(p, token) {
  p._insertElement(token, NS.HTML);
  p.skipNextNewLine = true;
  p.tokenizer.state = TokenizerMode.RCDATA;
  p.originalInsertionMode = p.insertionMode;
  p.framesetOk = false;
  p.insertionMode = InsertionMode.TEXT;
}
function xmpStartTagInBody(p, token) {
  if (p.openElements.hasInButtonScope(TAG_ID.P)) {
    p._closePElement();
  }
  p._reconstructActiveFormattingElements();
  p.framesetOk = false;
  p._switchToTextParsing(token, TokenizerMode.RAWTEXT);
}
function iframeStartTagInBody(p, token) {
  p.framesetOk = false;
  p._switchToTextParsing(token, TokenizerMode.RAWTEXT);
}
function rawTextStartTagInBody(p, token) {
  p._switchToTextParsing(token, TokenizerMode.RAWTEXT);
}
function selectStartTagInBody(p, token) {
  p._reconstructActiveFormattingElements();
  p._insertElement(token, NS.HTML);
  p.framesetOk = false;
  p.insertionMode = p.insertionMode === InsertionMode.IN_TABLE || p.insertionMode === InsertionMode.IN_CAPTION || p.insertionMode === InsertionMode.IN_TABLE_BODY || p.insertionMode === InsertionMode.IN_ROW || p.insertionMode === InsertionMode.IN_CELL ? InsertionMode.IN_SELECT_IN_TABLE : InsertionMode.IN_SELECT;
}
function optgroupStartTagInBody(p, token) {
  if (p.openElements.currentTagId === TAG_ID.OPTION) {
    p.openElements.pop();
  }
  p._reconstructActiveFormattingElements();
  p._insertElement(token, NS.HTML);
}
function rbStartTagInBody(p, token) {
  if (p.openElements.hasInScope(TAG_ID.RUBY)) {
    p.openElements.generateImpliedEndTags();
  }
  p._insertElement(token, NS.HTML);
}
function rtStartTagInBody(p, token) {
  if (p.openElements.hasInScope(TAG_ID.RUBY)) {
    p.openElements.generateImpliedEndTagsWithExclusion(TAG_ID.RTC);
  }
  p._insertElement(token, NS.HTML);
}
function mathStartTagInBody(p, token) {
  p._reconstructActiveFormattingElements();
  adjustTokenMathMLAttrs(token);
  adjustTokenXMLAttrs(token);
  if (token.selfClosing) {
    p._appendElement(token, NS.MATHML);
  } else {
    p._insertElement(token, NS.MATHML);
  }
  token.ackSelfClosing = true;
}
function svgStartTagInBody(p, token) {
  p._reconstructActiveFormattingElements();
  adjustTokenSVGAttrs(token);
  adjustTokenXMLAttrs(token);
  if (token.selfClosing) {
    p._appendElement(token, NS.SVG);
  } else {
    p._insertElement(token, NS.SVG);
  }
  token.ackSelfClosing = true;
}
function genericStartTagInBody(p, token) {
  p._reconstructActiveFormattingElements();
  p._insertElement(token, NS.HTML);
}
function startTagInBody(p, token) {
  switch (token.tagID) {
    case TAG_ID.I:
    case TAG_ID.S:
    case TAG_ID.B:
    case TAG_ID.U:
    case TAG_ID.EM:
    case TAG_ID.TT:
    case TAG_ID.BIG:
    case TAG_ID.CODE:
    case TAG_ID.FONT:
    case TAG_ID.SMALL:
    case TAG_ID.STRIKE:
    case TAG_ID.STRONG: {
      bStartTagInBody(p, token);
      break;
    }
    case TAG_ID.A: {
      aStartTagInBody(p, token);
      break;
    }
    case TAG_ID.H1:
    case TAG_ID.H2:
    case TAG_ID.H3:
    case TAG_ID.H4:
    case TAG_ID.H5:
    case TAG_ID.H6: {
      numberedHeaderStartTagInBody(p, token);
      break;
    }
    case TAG_ID.P:
    case TAG_ID.DL:
    case TAG_ID.OL:
    case TAG_ID.UL:
    case TAG_ID.DIV:
    case TAG_ID.DIR:
    case TAG_ID.NAV:
    case TAG_ID.MAIN:
    case TAG_ID.MENU:
    case TAG_ID.ASIDE:
    case TAG_ID.CENTER:
    case TAG_ID.FIGURE:
    case TAG_ID.FOOTER:
    case TAG_ID.HEADER:
    case TAG_ID.HGROUP:
    case TAG_ID.DIALOG:
    case TAG_ID.DETAILS:
    case TAG_ID.ADDRESS:
    case TAG_ID.ARTICLE:
    case TAG_ID.SEARCH:
    case TAG_ID.SECTION:
    case TAG_ID.SUMMARY:
    case TAG_ID.FIELDSET:
    case TAG_ID.BLOCKQUOTE:
    case TAG_ID.FIGCAPTION: {
      addressStartTagInBody(p, token);
      break;
    }
    case TAG_ID.LI:
    case TAG_ID.DD:
    case TAG_ID.DT: {
      listItemStartTagInBody(p, token);
      break;
    }
    case TAG_ID.BR:
    case TAG_ID.IMG:
    case TAG_ID.WBR:
    case TAG_ID.AREA:
    case TAG_ID.EMBED:
    case TAG_ID.KEYGEN: {
      areaStartTagInBody(p, token);
      break;
    }
    case TAG_ID.HR: {
      hrStartTagInBody(p, token);
      break;
    }
    case TAG_ID.RB:
    case TAG_ID.RTC: {
      rbStartTagInBody(p, token);
      break;
    }
    case TAG_ID.RT:
    case TAG_ID.RP: {
      rtStartTagInBody(p, token);
      break;
    }
    case TAG_ID.PRE:
    case TAG_ID.LISTING: {
      preStartTagInBody(p, token);
      break;
    }
    case TAG_ID.XMP: {
      xmpStartTagInBody(p, token);
      break;
    }
    case TAG_ID.SVG: {
      svgStartTagInBody(p, token);
      break;
    }
    case TAG_ID.HTML: {
      htmlStartTagInBody(p, token);
      break;
    }
    case TAG_ID.BASE:
    case TAG_ID.LINK:
    case TAG_ID.META:
    case TAG_ID.STYLE:
    case TAG_ID.TITLE:
    case TAG_ID.SCRIPT:
    case TAG_ID.BGSOUND:
    case TAG_ID.BASEFONT:
    case TAG_ID.TEMPLATE: {
      startTagInHead(p, token);
      break;
    }
    case TAG_ID.BODY: {
      bodyStartTagInBody(p, token);
      break;
    }
    case TAG_ID.FORM: {
      formStartTagInBody(p, token);
      break;
    }
    case TAG_ID.NOBR: {
      nobrStartTagInBody(p, token);
      break;
    }
    case TAG_ID.MATH: {
      mathStartTagInBody(p, token);
      break;
    }
    case TAG_ID.TABLE: {
      tableStartTagInBody(p, token);
      break;
    }
    case TAG_ID.INPUT: {
      inputStartTagInBody(p, token);
      break;
    }
    case TAG_ID.PARAM:
    case TAG_ID.TRACK:
    case TAG_ID.SOURCE: {
      paramStartTagInBody(p, token);
      break;
    }
    case TAG_ID.IMAGE: {
      imageStartTagInBody(p, token);
      break;
    }
    case TAG_ID.BUTTON: {
      buttonStartTagInBody(p, token);
      break;
    }
    case TAG_ID.APPLET:
    case TAG_ID.OBJECT:
    case TAG_ID.MARQUEE: {
      appletStartTagInBody(p, token);
      break;
    }
    case TAG_ID.IFRAME: {
      iframeStartTagInBody(p, token);
      break;
    }
    case TAG_ID.SELECT: {
      selectStartTagInBody(p, token);
      break;
    }
    case TAG_ID.OPTION:
    case TAG_ID.OPTGROUP: {
      optgroupStartTagInBody(p, token);
      break;
    }
    case TAG_ID.NOEMBED:
    case TAG_ID.NOFRAMES: {
      rawTextStartTagInBody(p, token);
      break;
    }
    case TAG_ID.FRAMESET: {
      framesetStartTagInBody(p, token);
      break;
    }
    case TAG_ID.TEXTAREA: {
      textareaStartTagInBody(p, token);
      break;
    }
    case TAG_ID.NOSCRIPT: {
      if (p.options.scriptingEnabled) {
        rawTextStartTagInBody(p, token);
      } else {
        genericStartTagInBody(p, token);
      }
      break;
    }
    case TAG_ID.PLAINTEXT: {
      plaintextStartTagInBody(p, token);
      break;
    }
    case TAG_ID.COL:
    case TAG_ID.TH:
    case TAG_ID.TD:
    case TAG_ID.TR:
    case TAG_ID.HEAD:
    case TAG_ID.FRAME:
    case TAG_ID.TBODY:
    case TAG_ID.TFOOT:
    case TAG_ID.THEAD:
    case TAG_ID.CAPTION:
    case TAG_ID.COLGROUP: {
      break;
    }
    default: {
      genericStartTagInBody(p, token);
    }
  }
}
function bodyEndTagInBody(p, token) {
  if (p.openElements.hasInScope(TAG_ID.BODY)) {
    p.insertionMode = InsertionMode.AFTER_BODY;
    if (p.options.sourceCodeLocationInfo) {
      const bodyElement = p.openElements.tryPeekProperlyNestedBodyElement();
      if (bodyElement) {
        p._setEndLocation(bodyElement, token);
      }
    }
  }
}
function htmlEndTagInBody(p, token) {
  if (p.openElements.hasInScope(TAG_ID.BODY)) {
    p.insertionMode = InsertionMode.AFTER_BODY;
    endTagAfterBody(p, token);
  }
}
function addressEndTagInBody(p, token) {
  const tn = token.tagID;
  if (p.openElements.hasInScope(tn)) {
    p.openElements.generateImpliedEndTags();
    p.openElements.popUntilTagNamePopped(tn);
  }
}
function formEndTagInBody(p) {
  const inTemplate = p.openElements.tmplCount > 0;
  const { formElement } = p;
  if (!inTemplate) {
    p.formElement = null;
  }
  if ((formElement || inTemplate) && p.openElements.hasInScope(TAG_ID.FORM)) {
    p.openElements.generateImpliedEndTags();
    if (inTemplate) {
      p.openElements.popUntilTagNamePopped(TAG_ID.FORM);
    } else if (formElement) {
      p.openElements.remove(formElement);
    }
  }
}
function pEndTagInBody(p) {
  if (!p.openElements.hasInButtonScope(TAG_ID.P)) {
    p._insertFakeElement(TAG_NAMES.P, TAG_ID.P);
  }
  p._closePElement();
}
function liEndTagInBody(p) {
  if (p.openElements.hasInListItemScope(TAG_ID.LI)) {
    p.openElements.generateImpliedEndTagsWithExclusion(TAG_ID.LI);
    p.openElements.popUntilTagNamePopped(TAG_ID.LI);
  }
}
function ddEndTagInBody(p, token) {
  const tn = token.tagID;
  if (p.openElements.hasInScope(tn)) {
    p.openElements.generateImpliedEndTagsWithExclusion(tn);
    p.openElements.popUntilTagNamePopped(tn);
  }
}
function numberedHeaderEndTagInBody(p) {
  if (p.openElements.hasNumberedHeaderInScope()) {
    p.openElements.generateImpliedEndTags();
    p.openElements.popUntilNumberedHeaderPopped();
  }
}
function appletEndTagInBody(p, token) {
  const tn = token.tagID;
  if (p.openElements.hasInScope(tn)) {
    p.openElements.generateImpliedEndTags();
    p.openElements.popUntilTagNamePopped(tn);
    p.activeFormattingElements.clearToLastMarker();
  }
}
function brEndTagInBody(p) {
  p._reconstructActiveFormattingElements();
  p._insertFakeElement(TAG_NAMES.BR, TAG_ID.BR);
  p.openElements.pop();
  p.framesetOk = false;
}
function genericEndTagInBody(p, token) {
  const tn = token.tagName;
  const tid = token.tagID;
  for (let i = p.openElements.stackTop; i > 0; i--) {
    const element = p.openElements.items[i];
    const elementId = p.openElements.tagIDs[i];
    if (tid === elementId && (tid !== TAG_ID.UNKNOWN || p.treeAdapter.getTagName(element) === tn)) {
      p.openElements.generateImpliedEndTagsWithExclusion(tid);
      if (p.openElements.stackTop >= i)
        p.openElements.shortenToLength(i);
      break;
    }
    if (p._isSpecialElement(element, elementId)) {
      break;
    }
  }
}
function endTagInBody(p, token) {
  switch (token.tagID) {
    case TAG_ID.A:
    case TAG_ID.B:
    case TAG_ID.I:
    case TAG_ID.S:
    case TAG_ID.U:
    case TAG_ID.EM:
    case TAG_ID.TT:
    case TAG_ID.BIG:
    case TAG_ID.CODE:
    case TAG_ID.FONT:
    case TAG_ID.NOBR:
    case TAG_ID.SMALL:
    case TAG_ID.STRIKE:
    case TAG_ID.STRONG: {
      callAdoptionAgency(p, token);
      break;
    }
    case TAG_ID.P: {
      pEndTagInBody(p);
      break;
    }
    case TAG_ID.DL:
    case TAG_ID.UL:
    case TAG_ID.OL:
    case TAG_ID.DIR:
    case TAG_ID.DIV:
    case TAG_ID.NAV:
    case TAG_ID.PRE:
    case TAG_ID.MAIN:
    case TAG_ID.MENU:
    case TAG_ID.ASIDE:
    case TAG_ID.BUTTON:
    case TAG_ID.CENTER:
    case TAG_ID.FIGURE:
    case TAG_ID.FOOTER:
    case TAG_ID.HEADER:
    case TAG_ID.HGROUP:
    case TAG_ID.DIALOG:
    case TAG_ID.ADDRESS:
    case TAG_ID.ARTICLE:
    case TAG_ID.DETAILS:
    case TAG_ID.SEARCH:
    case TAG_ID.SECTION:
    case TAG_ID.SUMMARY:
    case TAG_ID.LISTING:
    case TAG_ID.FIELDSET:
    case TAG_ID.BLOCKQUOTE:
    case TAG_ID.FIGCAPTION: {
      addressEndTagInBody(p, token);
      break;
    }
    case TAG_ID.LI: {
      liEndTagInBody(p);
      break;
    }
    case TAG_ID.DD:
    case TAG_ID.DT: {
      ddEndTagInBody(p, token);
      break;
    }
    case TAG_ID.H1:
    case TAG_ID.H2:
    case TAG_ID.H3:
    case TAG_ID.H4:
    case TAG_ID.H5:
    case TAG_ID.H6: {
      numberedHeaderEndTagInBody(p);
      break;
    }
    case TAG_ID.BR: {
      brEndTagInBody(p);
      break;
    }
    case TAG_ID.BODY: {
      bodyEndTagInBody(p, token);
      break;
    }
    case TAG_ID.HTML: {
      htmlEndTagInBody(p, token);
      break;
    }
    case TAG_ID.FORM: {
      formEndTagInBody(p);
      break;
    }
    case TAG_ID.APPLET:
    case TAG_ID.OBJECT:
    case TAG_ID.MARQUEE: {
      appletEndTagInBody(p, token);
      break;
    }
    case TAG_ID.TEMPLATE: {
      templateEndTagInHead(p, token);
      break;
    }
    default: {
      genericEndTagInBody(p, token);
    }
  }
}
function eofInBody(p, token) {
  if (p.tmplInsertionModeStack.length > 0) {
    eofInTemplate(p, token);
  } else {
    stopParsing(p, token);
  }
}
function endTagInText(p, token) {
  var _a;
  if (token.tagID === TAG_ID.SCRIPT) {
    (_a = p.scriptHandler) === null || _a === void 0 ? void 0 : _a.call(p, p.openElements.current);
  }
  p.openElements.pop();
  p.insertionMode = p.originalInsertionMode;
}
function eofInText(p, token) {
  p._err(token, ERR.eofInElementThatCanContainOnlyText);
  p.openElements.pop();
  p.insertionMode = p.originalInsertionMode;
  p.onEof(token);
}
function characterInTable(p, token) {
  if (p.openElements.currentTagId !== void 0 && TABLE_STRUCTURE_TAGS.has(p.openElements.currentTagId)) {
    p.pendingCharacterTokens.length = 0;
    p.hasNonWhitespacePendingCharacterToken = false;
    p.originalInsertionMode = p.insertionMode;
    p.insertionMode = InsertionMode.IN_TABLE_TEXT;
    switch (token.type) {
      case TokenType.CHARACTER: {
        characterInTableText(p, token);
        break;
      }
      case TokenType.WHITESPACE_CHARACTER: {
        whitespaceCharacterInTableText(p, token);
        break;
      }
    }
  } else {
    tokenInTable(p, token);
  }
}
function captionStartTagInTable(p, token) {
  p.openElements.clearBackToTableContext();
  p.activeFormattingElements.insertMarker();
  p._insertElement(token, NS.HTML);
  p.insertionMode = InsertionMode.IN_CAPTION;
}
function colgroupStartTagInTable(p, token) {
  p.openElements.clearBackToTableContext();
  p._insertElement(token, NS.HTML);
  p.insertionMode = InsertionMode.IN_COLUMN_GROUP;
}
function colStartTagInTable(p, token) {
  p.openElements.clearBackToTableContext();
  p._insertFakeElement(TAG_NAMES.COLGROUP, TAG_ID.COLGROUP);
  p.insertionMode = InsertionMode.IN_COLUMN_GROUP;
  startTagInColumnGroup(p, token);
}
function tbodyStartTagInTable(p, token) {
  p.openElements.clearBackToTableContext();
  p._insertElement(token, NS.HTML);
  p.insertionMode = InsertionMode.IN_TABLE_BODY;
}
function tdStartTagInTable(p, token) {
  p.openElements.clearBackToTableContext();
  p._insertFakeElement(TAG_NAMES.TBODY, TAG_ID.TBODY);
  p.insertionMode = InsertionMode.IN_TABLE_BODY;
  startTagInTableBody(p, token);
}
function tableStartTagInTable(p, token) {
  if (p.openElements.hasInTableScope(TAG_ID.TABLE)) {
    p.openElements.popUntilTagNamePopped(TAG_ID.TABLE);
    p._resetInsertionMode();
    p._processStartTag(token);
  }
}
function inputStartTagInTable(p, token) {
  if (isHiddenInput(token)) {
    p._appendElement(token, NS.HTML);
  } else {
    tokenInTable(p, token);
  }
  token.ackSelfClosing = true;
}
function formStartTagInTable(p, token) {
  if (!p.formElement && p.openElements.tmplCount === 0) {
    p._insertElement(token, NS.HTML);
    p.formElement = p.openElements.current;
    p.openElements.pop();
  }
}
function startTagInTable(p, token) {
  switch (token.tagID) {
    case TAG_ID.TD:
    case TAG_ID.TH:
    case TAG_ID.TR: {
      tdStartTagInTable(p, token);
      break;
    }
    case TAG_ID.STYLE:
    case TAG_ID.SCRIPT:
    case TAG_ID.TEMPLATE: {
      startTagInHead(p, token);
      break;
    }
    case TAG_ID.COL: {
      colStartTagInTable(p, token);
      break;
    }
    case TAG_ID.FORM: {
      formStartTagInTable(p, token);
      break;
    }
    case TAG_ID.TABLE: {
      tableStartTagInTable(p, token);
      break;
    }
    case TAG_ID.TBODY:
    case TAG_ID.TFOOT:
    case TAG_ID.THEAD: {
      tbodyStartTagInTable(p, token);
      break;
    }
    case TAG_ID.INPUT: {
      inputStartTagInTable(p, token);
      break;
    }
    case TAG_ID.CAPTION: {
      captionStartTagInTable(p, token);
      break;
    }
    case TAG_ID.COLGROUP: {
      colgroupStartTagInTable(p, token);
      break;
    }
    default: {
      tokenInTable(p, token);
    }
  }
}
function endTagInTable(p, token) {
  switch (token.tagID) {
    case TAG_ID.TABLE: {
      if (p.openElements.hasInTableScope(TAG_ID.TABLE)) {
        p.openElements.popUntilTagNamePopped(TAG_ID.TABLE);
        p._resetInsertionMode();
      }
      break;
    }
    case TAG_ID.TEMPLATE: {
      templateEndTagInHead(p, token);
      break;
    }
    case TAG_ID.BODY:
    case TAG_ID.CAPTION:
    case TAG_ID.COL:
    case TAG_ID.COLGROUP:
    case TAG_ID.HTML:
    case TAG_ID.TBODY:
    case TAG_ID.TD:
    case TAG_ID.TFOOT:
    case TAG_ID.TH:
    case TAG_ID.THEAD:
    case TAG_ID.TR: {
      break;
    }
    default: {
      tokenInTable(p, token);
    }
  }
}
function tokenInTable(p, token) {
  const savedFosterParentingState = p.fosterParentingEnabled;
  p.fosterParentingEnabled = true;
  modeInBody(p, token);
  p.fosterParentingEnabled = savedFosterParentingState;
}
function whitespaceCharacterInTableText(p, token) {
  p.pendingCharacterTokens.push(token);
}
function characterInTableText(p, token) {
  p.pendingCharacterTokens.push(token);
  p.hasNonWhitespacePendingCharacterToken = true;
}
function tokenInTableText(p, token) {
  let i = 0;
  if (p.hasNonWhitespacePendingCharacterToken) {
    for (; i < p.pendingCharacterTokens.length; i++) {
      tokenInTable(p, p.pendingCharacterTokens[i]);
    }
  } else {
    for (; i < p.pendingCharacterTokens.length; i++) {
      p._insertCharacters(p.pendingCharacterTokens[i]);
    }
  }
  p.insertionMode = p.originalInsertionMode;
  p._processToken(token);
}
function startTagInCaption(p, token) {
  const tn = token.tagID;
  if (TABLE_VOID_ELEMENTS.has(tn)) {
    if (p.openElements.hasInTableScope(TAG_ID.CAPTION)) {
      p.openElements.generateImpliedEndTags();
      p.openElements.popUntilTagNamePopped(TAG_ID.CAPTION);
      p.activeFormattingElements.clearToLastMarker();
      p.insertionMode = InsertionMode.IN_TABLE;
      startTagInTable(p, token);
    }
  } else {
    startTagInBody(p, token);
  }
}
function endTagInCaption(p, token) {
  const tn = token.tagID;
  switch (tn) {
    case TAG_ID.CAPTION:
    case TAG_ID.TABLE: {
      if (p.openElements.hasInTableScope(TAG_ID.CAPTION)) {
        p.openElements.generateImpliedEndTags();
        p.openElements.popUntilTagNamePopped(TAG_ID.CAPTION);
        p.activeFormattingElements.clearToLastMarker();
        p.insertionMode = InsertionMode.IN_TABLE;
        if (tn === TAG_ID.TABLE) {
          endTagInTable(p, token);
        }
      }
      break;
    }
    case TAG_ID.BODY:
    case TAG_ID.COL:
    case TAG_ID.COLGROUP:
    case TAG_ID.HTML:
    case TAG_ID.TBODY:
    case TAG_ID.TD:
    case TAG_ID.TFOOT:
    case TAG_ID.TH:
    case TAG_ID.THEAD:
    case TAG_ID.TR: {
      break;
    }
    default: {
      endTagInBody(p, token);
    }
  }
}
function startTagInColumnGroup(p, token) {
  switch (token.tagID) {
    case TAG_ID.HTML: {
      startTagInBody(p, token);
      break;
    }
    case TAG_ID.COL: {
      p._appendElement(token, NS.HTML);
      token.ackSelfClosing = true;
      break;
    }
    case TAG_ID.TEMPLATE: {
      startTagInHead(p, token);
      break;
    }
    default: {
      tokenInColumnGroup(p, token);
    }
  }
}
function endTagInColumnGroup(p, token) {
  switch (token.tagID) {
    case TAG_ID.COLGROUP: {
      if (p.openElements.currentTagId === TAG_ID.COLGROUP) {
        p.openElements.pop();
        p.insertionMode = InsertionMode.IN_TABLE;
      }
      break;
    }
    case TAG_ID.TEMPLATE: {
      templateEndTagInHead(p, token);
      break;
    }
    case TAG_ID.COL: {
      break;
    }
    default: {
      tokenInColumnGroup(p, token);
    }
  }
}
function tokenInColumnGroup(p, token) {
  if (p.openElements.currentTagId === TAG_ID.COLGROUP) {
    p.openElements.pop();
    p.insertionMode = InsertionMode.IN_TABLE;
    p._processToken(token);
  }
}
function startTagInTableBody(p, token) {
  switch (token.tagID) {
    case TAG_ID.TR: {
      p.openElements.clearBackToTableBodyContext();
      p._insertElement(token, NS.HTML);
      p.insertionMode = InsertionMode.IN_ROW;
      break;
    }
    case TAG_ID.TH:
    case TAG_ID.TD: {
      p.openElements.clearBackToTableBodyContext();
      p._insertFakeElement(TAG_NAMES.TR, TAG_ID.TR);
      p.insertionMode = InsertionMode.IN_ROW;
      startTagInRow(p, token);
      break;
    }
    case TAG_ID.CAPTION:
    case TAG_ID.COL:
    case TAG_ID.COLGROUP:
    case TAG_ID.TBODY:
    case TAG_ID.TFOOT:
    case TAG_ID.THEAD: {
      if (p.openElements.hasTableBodyContextInTableScope()) {
        p.openElements.clearBackToTableBodyContext();
        p.openElements.pop();
        p.insertionMode = InsertionMode.IN_TABLE;
        startTagInTable(p, token);
      }
      break;
    }
    default: {
      startTagInTable(p, token);
    }
  }
}
function endTagInTableBody(p, token) {
  const tn = token.tagID;
  switch (token.tagID) {
    case TAG_ID.TBODY:
    case TAG_ID.TFOOT:
    case TAG_ID.THEAD: {
      if (p.openElements.hasInTableScope(tn)) {
        p.openElements.clearBackToTableBodyContext();
        p.openElements.pop();
        p.insertionMode = InsertionMode.IN_TABLE;
      }
      break;
    }
    case TAG_ID.TABLE: {
      if (p.openElements.hasTableBodyContextInTableScope()) {
        p.openElements.clearBackToTableBodyContext();
        p.openElements.pop();
        p.insertionMode = InsertionMode.IN_TABLE;
        endTagInTable(p, token);
      }
      break;
    }
    case TAG_ID.BODY:
    case TAG_ID.CAPTION:
    case TAG_ID.COL:
    case TAG_ID.COLGROUP:
    case TAG_ID.HTML:
    case TAG_ID.TD:
    case TAG_ID.TH:
    case TAG_ID.TR: {
      break;
    }
    default: {
      endTagInTable(p, token);
    }
  }
}
function startTagInRow(p, token) {
  switch (token.tagID) {
    case TAG_ID.TH:
    case TAG_ID.TD: {
      p.openElements.clearBackToTableRowContext();
      p._insertElement(token, NS.HTML);
      p.insertionMode = InsertionMode.IN_CELL;
      p.activeFormattingElements.insertMarker();
      break;
    }
    case TAG_ID.CAPTION:
    case TAG_ID.COL:
    case TAG_ID.COLGROUP:
    case TAG_ID.TBODY:
    case TAG_ID.TFOOT:
    case TAG_ID.THEAD:
    case TAG_ID.TR: {
      if (p.openElements.hasInTableScope(TAG_ID.TR)) {
        p.openElements.clearBackToTableRowContext();
        p.openElements.pop();
        p.insertionMode = InsertionMode.IN_TABLE_BODY;
        startTagInTableBody(p, token);
      }
      break;
    }
    default: {
      startTagInTable(p, token);
    }
  }
}
function endTagInRow(p, token) {
  switch (token.tagID) {
    case TAG_ID.TR: {
      if (p.openElements.hasInTableScope(TAG_ID.TR)) {
        p.openElements.clearBackToTableRowContext();
        p.openElements.pop();
        p.insertionMode = InsertionMode.IN_TABLE_BODY;
      }
      break;
    }
    case TAG_ID.TABLE: {
      if (p.openElements.hasInTableScope(TAG_ID.TR)) {
        p.openElements.clearBackToTableRowContext();
        p.openElements.pop();
        p.insertionMode = InsertionMode.IN_TABLE_BODY;
        endTagInTableBody(p, token);
      }
      break;
    }
    case TAG_ID.TBODY:
    case TAG_ID.TFOOT:
    case TAG_ID.THEAD: {
      if (p.openElements.hasInTableScope(token.tagID) || p.openElements.hasInTableScope(TAG_ID.TR)) {
        p.openElements.clearBackToTableRowContext();
        p.openElements.pop();
        p.insertionMode = InsertionMode.IN_TABLE_BODY;
        endTagInTableBody(p, token);
      }
      break;
    }
    case TAG_ID.BODY:
    case TAG_ID.CAPTION:
    case TAG_ID.COL:
    case TAG_ID.COLGROUP:
    case TAG_ID.HTML:
    case TAG_ID.TD:
    case TAG_ID.TH: {
      break;
    }
    default: {
      endTagInTable(p, token);
    }
  }
}
function startTagInCell(p, token) {
  const tn = token.tagID;
  if (TABLE_VOID_ELEMENTS.has(tn)) {
    if (p.openElements.hasInTableScope(TAG_ID.TD) || p.openElements.hasInTableScope(TAG_ID.TH)) {
      p._closeTableCell();
      startTagInRow(p, token);
    }
  } else {
    startTagInBody(p, token);
  }
}
function endTagInCell(p, token) {
  const tn = token.tagID;
  switch (tn) {
    case TAG_ID.TD:
    case TAG_ID.TH: {
      if (p.openElements.hasInTableScope(tn)) {
        p.openElements.generateImpliedEndTags();
        p.openElements.popUntilTagNamePopped(tn);
        p.activeFormattingElements.clearToLastMarker();
        p.insertionMode = InsertionMode.IN_ROW;
      }
      break;
    }
    case TAG_ID.TABLE:
    case TAG_ID.TBODY:
    case TAG_ID.TFOOT:
    case TAG_ID.THEAD:
    case TAG_ID.TR: {
      if (p.openElements.hasInTableScope(tn)) {
        p._closeTableCell();
        endTagInRow(p, token);
      }
      break;
    }
    case TAG_ID.BODY:
    case TAG_ID.CAPTION:
    case TAG_ID.COL:
    case TAG_ID.COLGROUP:
    case TAG_ID.HTML: {
      break;
    }
    default: {
      endTagInBody(p, token);
    }
  }
}
function startTagInSelect(p, token) {
  switch (token.tagID) {
    case TAG_ID.HTML: {
      startTagInBody(p, token);
      break;
    }
    case TAG_ID.OPTION: {
      if (p.openElements.currentTagId === TAG_ID.OPTION) {
        p.openElements.pop();
      }
      p._insertElement(token, NS.HTML);
      break;
    }
    case TAG_ID.OPTGROUP: {
      if (p.openElements.currentTagId === TAG_ID.OPTION) {
        p.openElements.pop();
      }
      if (p.openElements.currentTagId === TAG_ID.OPTGROUP) {
        p.openElements.pop();
      }
      p._insertElement(token, NS.HTML);
      break;
    }
    case TAG_ID.HR: {
      if (p.openElements.currentTagId === TAG_ID.OPTION) {
        p.openElements.pop();
      }
      if (p.openElements.currentTagId === TAG_ID.OPTGROUP) {
        p.openElements.pop();
      }
      p._appendElement(token, NS.HTML);
      token.ackSelfClosing = true;
      break;
    }
    case TAG_ID.INPUT:
    case TAG_ID.KEYGEN:
    case TAG_ID.TEXTAREA:
    case TAG_ID.SELECT: {
      if (p.openElements.hasInSelectScope(TAG_ID.SELECT)) {
        p.openElements.popUntilTagNamePopped(TAG_ID.SELECT);
        p._resetInsertionMode();
        if (token.tagID !== TAG_ID.SELECT) {
          p._processStartTag(token);
        }
      }
      break;
    }
    case TAG_ID.SCRIPT:
    case TAG_ID.TEMPLATE: {
      startTagInHead(p, token);
      break;
    }
    default:
  }
}
function endTagInSelect(p, token) {
  switch (token.tagID) {
    case TAG_ID.OPTGROUP: {
      if (p.openElements.stackTop > 0 && p.openElements.currentTagId === TAG_ID.OPTION && p.openElements.tagIDs[p.openElements.stackTop - 1] === TAG_ID.OPTGROUP) {
        p.openElements.pop();
      }
      if (p.openElements.currentTagId === TAG_ID.OPTGROUP) {
        p.openElements.pop();
      }
      break;
    }
    case TAG_ID.OPTION: {
      if (p.openElements.currentTagId === TAG_ID.OPTION) {
        p.openElements.pop();
      }
      break;
    }
    case TAG_ID.SELECT: {
      if (p.openElements.hasInSelectScope(TAG_ID.SELECT)) {
        p.openElements.popUntilTagNamePopped(TAG_ID.SELECT);
        p._resetInsertionMode();
      }
      break;
    }
    case TAG_ID.TEMPLATE: {
      templateEndTagInHead(p, token);
      break;
    }
    default:
  }
}
function startTagInSelectInTable(p, token) {
  const tn = token.tagID;
  if (tn === TAG_ID.CAPTION || tn === TAG_ID.TABLE || tn === TAG_ID.TBODY || tn === TAG_ID.TFOOT || tn === TAG_ID.THEAD || tn === TAG_ID.TR || tn === TAG_ID.TD || tn === TAG_ID.TH) {
    p.openElements.popUntilTagNamePopped(TAG_ID.SELECT);
    p._resetInsertionMode();
    p._processStartTag(token);
  } else {
    startTagInSelect(p, token);
  }
}
function endTagInSelectInTable(p, token) {
  const tn = token.tagID;
  if (tn === TAG_ID.CAPTION || tn === TAG_ID.TABLE || tn === TAG_ID.TBODY || tn === TAG_ID.TFOOT || tn === TAG_ID.THEAD || tn === TAG_ID.TR || tn === TAG_ID.TD || tn === TAG_ID.TH) {
    if (p.openElements.hasInTableScope(tn)) {
      p.openElements.popUntilTagNamePopped(TAG_ID.SELECT);
      p._resetInsertionMode();
      p.onEndTag(token);
    }
  } else {
    endTagInSelect(p, token);
  }
}
function startTagInTemplate(p, token) {
  switch (token.tagID) {
    // First, handle tags that can start without a mode change
    case TAG_ID.BASE:
    case TAG_ID.BASEFONT:
    case TAG_ID.BGSOUND:
    case TAG_ID.LINK:
    case TAG_ID.META:
    case TAG_ID.NOFRAMES:
    case TAG_ID.SCRIPT:
    case TAG_ID.STYLE:
    case TAG_ID.TEMPLATE:
    case TAG_ID.TITLE: {
      startTagInHead(p, token);
      break;
    }
    // Re-process the token in the appropriate mode
    case TAG_ID.CAPTION:
    case TAG_ID.COLGROUP:
    case TAG_ID.TBODY:
    case TAG_ID.TFOOT:
    case TAG_ID.THEAD: {
      p.tmplInsertionModeStack[0] = InsertionMode.IN_TABLE;
      p.insertionMode = InsertionMode.IN_TABLE;
      startTagInTable(p, token);
      break;
    }
    case TAG_ID.COL: {
      p.tmplInsertionModeStack[0] = InsertionMode.IN_COLUMN_GROUP;
      p.insertionMode = InsertionMode.IN_COLUMN_GROUP;
      startTagInColumnGroup(p, token);
      break;
    }
    case TAG_ID.TR: {
      p.tmplInsertionModeStack[0] = InsertionMode.IN_TABLE_BODY;
      p.insertionMode = InsertionMode.IN_TABLE_BODY;
      startTagInTableBody(p, token);
      break;
    }
    case TAG_ID.TD:
    case TAG_ID.TH: {
      p.tmplInsertionModeStack[0] = InsertionMode.IN_ROW;
      p.insertionMode = InsertionMode.IN_ROW;
      startTagInRow(p, token);
      break;
    }
    default: {
      p.tmplInsertionModeStack[0] = InsertionMode.IN_BODY;
      p.insertionMode = InsertionMode.IN_BODY;
      startTagInBody(p, token);
    }
  }
}
function endTagInTemplate(p, token) {
  if (token.tagID === TAG_ID.TEMPLATE) {
    templateEndTagInHead(p, token);
  }
}
function eofInTemplate(p, token) {
  if (p.openElements.tmplCount > 0) {
    p.openElements.popUntilTagNamePopped(TAG_ID.TEMPLATE);
    p.activeFormattingElements.clearToLastMarker();
    p.tmplInsertionModeStack.shift();
    p._resetInsertionMode();
    p.onEof(token);
  } else {
    stopParsing(p, token);
  }
}
function startTagAfterBody(p, token) {
  if (token.tagID === TAG_ID.HTML) {
    startTagInBody(p, token);
  } else {
    tokenAfterBody(p, token);
  }
}
function endTagAfterBody(p, token) {
  var _a;
  if (token.tagID === TAG_ID.HTML) {
    if (!p.fragmentContext) {
      p.insertionMode = InsertionMode.AFTER_AFTER_BODY;
    }
    if (p.options.sourceCodeLocationInfo && p.openElements.tagIDs[0] === TAG_ID.HTML) {
      p._setEndLocation(p.openElements.items[0], token);
      const bodyElement = p.openElements.items[1];
      if (bodyElement && !((_a = p.treeAdapter.getNodeSourceCodeLocation(bodyElement)) === null || _a === void 0 ? void 0 : _a.endTag)) {
        p._setEndLocation(bodyElement, token);
      }
    }
  } else {
    tokenAfterBody(p, token);
  }
}
function tokenAfterBody(p, token) {
  p.insertionMode = InsertionMode.IN_BODY;
  modeInBody(p, token);
}
function startTagInFrameset(p, token) {
  switch (token.tagID) {
    case TAG_ID.HTML: {
      startTagInBody(p, token);
      break;
    }
    case TAG_ID.FRAMESET: {
      p._insertElement(token, NS.HTML);
      break;
    }
    case TAG_ID.FRAME: {
      p._appendElement(token, NS.HTML);
      token.ackSelfClosing = true;
      break;
    }
    case TAG_ID.NOFRAMES: {
      startTagInHead(p, token);
      break;
    }
    default:
  }
}
function endTagInFrameset(p, token) {
  if (token.tagID === TAG_ID.FRAMESET && !p.openElements.isRootHtmlElementCurrent()) {
    p.openElements.pop();
    if (!p.fragmentContext && p.openElements.currentTagId !== TAG_ID.FRAMESET) {
      p.insertionMode = InsertionMode.AFTER_FRAMESET;
    }
  }
}
function startTagAfterFrameset(p, token) {
  switch (token.tagID) {
    case TAG_ID.HTML: {
      startTagInBody(p, token);
      break;
    }
    case TAG_ID.NOFRAMES: {
      startTagInHead(p, token);
      break;
    }
    default:
  }
}
function endTagAfterFrameset(p, token) {
  if (token.tagID === TAG_ID.HTML) {
    p.insertionMode = InsertionMode.AFTER_AFTER_FRAMESET;
  }
}
function startTagAfterAfterBody(p, token) {
  if (token.tagID === TAG_ID.HTML) {
    startTagInBody(p, token);
  } else {
    tokenAfterAfterBody(p, token);
  }
}
function tokenAfterAfterBody(p, token) {
  p.insertionMode = InsertionMode.IN_BODY;
  modeInBody(p, token);
}
function startTagAfterAfterFrameset(p, token) {
  switch (token.tagID) {
    case TAG_ID.HTML: {
      startTagInBody(p, token);
      break;
    }
    case TAG_ID.NOFRAMES: {
      startTagInHead(p, token);
      break;
    }
    default:
  }
}
function nullCharacterInForeignContent(p, token) {
  token.chars = REPLACEMENT_CHARACTER;
  p._insertCharacters(token);
}
function characterInForeignContent(p, token) {
  p._insertCharacters(token);
  p.framesetOk = false;
}
function popUntilHtmlOrIntegrationPoint(p) {
  while (p.treeAdapter.getNamespaceURI(p.openElements.current) !== NS.HTML && p.openElements.currentTagId !== void 0 && !p._isIntegrationPoint(p.openElements.currentTagId, p.openElements.current)) {
    p.openElements.pop();
  }
}
function startTagInForeignContent(p, token) {
  if (causesExit(token)) {
    popUntilHtmlOrIntegrationPoint(p);
    p._startTagOutsideForeignContent(token);
  } else {
    const current = p._getAdjustedCurrentElement();
    const currentNs = p.treeAdapter.getNamespaceURI(current);
    if (currentNs === NS.MATHML) {
      adjustTokenMathMLAttrs(token);
    } else if (currentNs === NS.SVG) {
      adjustTokenSVGTagName(token);
      adjustTokenSVGAttrs(token);
    }
    adjustTokenXMLAttrs(token);
    if (token.selfClosing) {
      p._appendElement(token, currentNs);
    } else {
      p._insertElement(token, currentNs);
    }
    token.ackSelfClosing = true;
  }
}
function endTagInForeignContent(p, token) {
  if (token.tagID === TAG_ID.P || token.tagID === TAG_ID.BR) {
    popUntilHtmlOrIntegrationPoint(p);
    p._endTagOutsideForeignContent(token);
    return;
  }
  for (let i = p.openElements.stackTop; i > 0; i--) {
    const element = p.openElements.items[i];
    if (p.treeAdapter.getNamespaceURI(element) === NS.HTML) {
      p._endTagOutsideForeignContent(token);
      break;
    }
    const tagName = p.treeAdapter.getTagName(element);
    if (tagName.toLowerCase() === token.tagName) {
      token.tagName = tagName;
      p.openElements.shortenToLength(i);
      break;
    }
  }
}
var HIDDEN_INPUT_TYPE, AA_OUTER_LOOP_ITER, AA_INNER_LOOP_ITER, InsertionMode, BASE_LOC, TABLE_STRUCTURE_TAGS, defaultParserOptions, Parser, TABLE_VOID_ELEMENTS;
var init_parser = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/parser/index.js"() {
    init_tokenizer();
    init_open_element_stack();
    init_formatting_element_list();
    init_default();
    init_doctype();
    init_foreign_content();
    init_error_codes();
    init_unicode();
    init_html();
    init_token();
    HIDDEN_INPUT_TYPE = "hidden";
    AA_OUTER_LOOP_ITER = 8;
    AA_INNER_LOOP_ITER = 3;
    (function(InsertionMode2) {
      InsertionMode2[InsertionMode2["INITIAL"] = 0] = "INITIAL";
      InsertionMode2[InsertionMode2["BEFORE_HTML"] = 1] = "BEFORE_HTML";
      InsertionMode2[InsertionMode2["BEFORE_HEAD"] = 2] = "BEFORE_HEAD";
      InsertionMode2[InsertionMode2["IN_HEAD"] = 3] = "IN_HEAD";
      InsertionMode2[InsertionMode2["IN_HEAD_NO_SCRIPT"] = 4] = "IN_HEAD_NO_SCRIPT";
      InsertionMode2[InsertionMode2["AFTER_HEAD"] = 5] = "AFTER_HEAD";
      InsertionMode2[InsertionMode2["IN_BODY"] = 6] = "IN_BODY";
      InsertionMode2[InsertionMode2["TEXT"] = 7] = "TEXT";
      InsertionMode2[InsertionMode2["IN_TABLE"] = 8] = "IN_TABLE";
      InsertionMode2[InsertionMode2["IN_TABLE_TEXT"] = 9] = "IN_TABLE_TEXT";
      InsertionMode2[InsertionMode2["IN_CAPTION"] = 10] = "IN_CAPTION";
      InsertionMode2[InsertionMode2["IN_COLUMN_GROUP"] = 11] = "IN_COLUMN_GROUP";
      InsertionMode2[InsertionMode2["IN_TABLE_BODY"] = 12] = "IN_TABLE_BODY";
      InsertionMode2[InsertionMode2["IN_ROW"] = 13] = "IN_ROW";
      InsertionMode2[InsertionMode2["IN_CELL"] = 14] = "IN_CELL";
      InsertionMode2[InsertionMode2["IN_SELECT"] = 15] = "IN_SELECT";
      InsertionMode2[InsertionMode2["IN_SELECT_IN_TABLE"] = 16] = "IN_SELECT_IN_TABLE";
      InsertionMode2[InsertionMode2["IN_TEMPLATE"] = 17] = "IN_TEMPLATE";
      InsertionMode2[InsertionMode2["AFTER_BODY"] = 18] = "AFTER_BODY";
      InsertionMode2[InsertionMode2["IN_FRAMESET"] = 19] = "IN_FRAMESET";
      InsertionMode2[InsertionMode2["AFTER_FRAMESET"] = 20] = "AFTER_FRAMESET";
      InsertionMode2[InsertionMode2["AFTER_AFTER_BODY"] = 21] = "AFTER_AFTER_BODY";
      InsertionMode2[InsertionMode2["AFTER_AFTER_FRAMESET"] = 22] = "AFTER_AFTER_FRAMESET";
    })(InsertionMode || (InsertionMode = {}));
    BASE_LOC = {
      startLine: -1,
      startCol: -1,
      startOffset: -1,
      endLine: -1,
      endCol: -1,
      endOffset: -1
    };
    TABLE_STRUCTURE_TAGS = /* @__PURE__ */ new Set([TAG_ID.TABLE, TAG_ID.TBODY, TAG_ID.TFOOT, TAG_ID.THEAD, TAG_ID.TR]);
    defaultParserOptions = {
      scriptingEnabled: true,
      sourceCodeLocationInfo: false,
      treeAdapter: defaultTreeAdapter,
      onParseError: null
    };
    Parser = class {
      constructor(options, document2, fragmentContext = null, scriptHandler = null) {
        this.fragmentContext = fragmentContext;
        this.scriptHandler = scriptHandler;
        this.currentToken = null;
        this.stopped = false;
        this.insertionMode = InsertionMode.INITIAL;
        this.originalInsertionMode = InsertionMode.INITIAL;
        this.headElement = null;
        this.formElement = null;
        this.currentNotInHTML = false;
        this.tmplInsertionModeStack = [];
        this.pendingCharacterTokens = [];
        this.hasNonWhitespacePendingCharacterToken = false;
        this.framesetOk = true;
        this.skipNextNewLine = false;
        this.fosterParentingEnabled = false;
        this.options = {
          ...defaultParserOptions,
          ...options
        };
        this.treeAdapter = this.options.treeAdapter;
        this.onParseError = this.options.onParseError;
        if (this.onParseError) {
          this.options.sourceCodeLocationInfo = true;
        }
        this.document = document2 !== null && document2 !== void 0 ? document2 : this.treeAdapter.createDocument();
        this.tokenizer = new Tokenizer(this.options, this);
        this.activeFormattingElements = new FormattingElementList(this.treeAdapter);
        this.fragmentContextID = fragmentContext ? getTagID(this.treeAdapter.getTagName(fragmentContext)) : TAG_ID.UNKNOWN;
        this._setContextModes(fragmentContext !== null && fragmentContext !== void 0 ? fragmentContext : this.document, this.fragmentContextID);
        this.openElements = new OpenElementStack(this.document, this.treeAdapter, this);
      }
      // API
      static parse(html, options) {
        const parser = new this(options);
        parser.tokenizer.write(html, true);
        return parser.document;
      }
      static getFragmentParser(fragmentContext, options) {
        const opts = {
          ...defaultParserOptions,
          ...options
        };
        fragmentContext !== null && fragmentContext !== void 0 ? fragmentContext : fragmentContext = opts.treeAdapter.createElement(TAG_NAMES.TEMPLATE, NS.HTML, []);
        const documentMock = opts.treeAdapter.createElement("documentmock", NS.HTML, []);
        const parser = new this(opts, documentMock, fragmentContext);
        if (parser.fragmentContextID === TAG_ID.TEMPLATE) {
          parser.tmplInsertionModeStack.unshift(InsertionMode.IN_TEMPLATE);
        }
        parser._initTokenizerForFragmentParsing();
        parser._insertFakeRootElement();
        parser._resetInsertionMode();
        parser._findFormInFragmentContext();
        return parser;
      }
      getFragment() {
        const rootElement = this.treeAdapter.getFirstChild(this.document);
        const fragment = this.treeAdapter.createDocumentFragment();
        this._adoptNodes(rootElement, fragment);
        return fragment;
      }
      //Errors
      /** @internal */
      _err(token, code, beforeToken) {
        var _a;
        if (!this.onParseError)
          return;
        const loc = (_a = token.location) !== null && _a !== void 0 ? _a : BASE_LOC;
        const err = {
          code,
          startLine: loc.startLine,
          startCol: loc.startCol,
          startOffset: loc.startOffset,
          endLine: beforeToken ? loc.startLine : loc.endLine,
          endCol: beforeToken ? loc.startCol : loc.endCol,
          endOffset: beforeToken ? loc.startOffset : loc.endOffset
        };
        this.onParseError(err);
      }
      //Stack events
      /** @internal */
      onItemPush(node, tid, isTop) {
        var _a, _b;
        (_b = (_a = this.treeAdapter).onItemPush) === null || _b === void 0 ? void 0 : _b.call(_a, node);
        if (isTop && this.openElements.stackTop > 0)
          this._setContextModes(node, tid);
      }
      /** @internal */
      onItemPop(node, isTop) {
        var _a, _b;
        if (this.options.sourceCodeLocationInfo) {
          this._setEndLocation(node, this.currentToken);
        }
        (_b = (_a = this.treeAdapter).onItemPop) === null || _b === void 0 ? void 0 : _b.call(_a, node, this.openElements.current);
        if (isTop) {
          let current;
          let currentTagId;
          if (this.openElements.stackTop === 0 && this.fragmentContext) {
            current = this.fragmentContext;
            currentTagId = this.fragmentContextID;
          } else {
            ({ current, currentTagId } = this.openElements);
          }
          this._setContextModes(current, currentTagId);
        }
      }
      _setContextModes(current, tid) {
        const isHTML = current === this.document || current && this.treeAdapter.getNamespaceURI(current) === NS.HTML;
        this.currentNotInHTML = !isHTML;
        this.tokenizer.inForeignNode = !isHTML && current !== void 0 && tid !== void 0 && !this._isIntegrationPoint(tid, current);
      }
      /** @protected */
      _switchToTextParsing(currentToken, nextTokenizerState) {
        this._insertElement(currentToken, NS.HTML);
        this.tokenizer.state = nextTokenizerState;
        this.originalInsertionMode = this.insertionMode;
        this.insertionMode = InsertionMode.TEXT;
      }
      switchToPlaintextParsing() {
        this.insertionMode = InsertionMode.TEXT;
        this.originalInsertionMode = InsertionMode.IN_BODY;
        this.tokenizer.state = TokenizerMode.PLAINTEXT;
      }
      //Fragment parsing
      /** @protected */
      _getAdjustedCurrentElement() {
        return this.openElements.stackTop === 0 && this.fragmentContext ? this.fragmentContext : this.openElements.current;
      }
      /** @protected */
      _findFormInFragmentContext() {
        let node = this.fragmentContext;
        while (node) {
          if (this.treeAdapter.getTagName(node) === TAG_NAMES.FORM) {
            this.formElement = node;
            break;
          }
          node = this.treeAdapter.getParentNode(node);
        }
      }
      _initTokenizerForFragmentParsing() {
        if (!this.fragmentContext || this.treeAdapter.getNamespaceURI(this.fragmentContext) !== NS.HTML) {
          return;
        }
        switch (this.fragmentContextID) {
          case TAG_ID.TITLE:
          case TAG_ID.TEXTAREA: {
            this.tokenizer.state = TokenizerMode.RCDATA;
            break;
          }
          case TAG_ID.STYLE:
          case TAG_ID.XMP:
          case TAG_ID.IFRAME:
          case TAG_ID.NOEMBED:
          case TAG_ID.NOFRAMES:
          case TAG_ID.NOSCRIPT: {
            this.tokenizer.state = TokenizerMode.RAWTEXT;
            break;
          }
          case TAG_ID.SCRIPT: {
            this.tokenizer.state = TokenizerMode.SCRIPT_DATA;
            break;
          }
          case TAG_ID.PLAINTEXT: {
            this.tokenizer.state = TokenizerMode.PLAINTEXT;
            break;
          }
          default:
        }
      }
      //Tree mutation
      /** @protected */
      _setDocumentType(token) {
        const name = token.name || "";
        const publicId = token.publicId || "";
        const systemId = token.systemId || "";
        this.treeAdapter.setDocumentType(this.document, name, publicId, systemId);
        if (token.location) {
          const documentChildren = this.treeAdapter.getChildNodes(this.document);
          const docTypeNode = documentChildren.find((node) => this.treeAdapter.isDocumentTypeNode(node));
          if (docTypeNode) {
            this.treeAdapter.setNodeSourceCodeLocation(docTypeNode, token.location);
          }
        }
      }
      /** @protected */
      _attachElementToTree(element, location2) {
        if (this.options.sourceCodeLocationInfo) {
          const loc = location2 && {
            ...location2,
            startTag: location2
          };
          this.treeAdapter.setNodeSourceCodeLocation(element, loc);
        }
        if (this._shouldFosterParentOnInsertion()) {
          this._fosterParentElement(element);
        } else {
          const parent = this.openElements.currentTmplContentOrNode;
          this.treeAdapter.appendChild(parent !== null && parent !== void 0 ? parent : this.document, element);
        }
      }
      /**
       * For self-closing tags. Add an element to the tree, but skip adding it
       * to the stack.
       */
      /** @protected */
      _appendElement(token, namespaceURI) {
        const element = this.treeAdapter.createElement(token.tagName, namespaceURI, token.attrs);
        this._attachElementToTree(element, token.location);
      }
      /** @protected */
      _insertElement(token, namespaceURI) {
        const element = this.treeAdapter.createElement(token.tagName, namespaceURI, token.attrs);
        this._attachElementToTree(element, token.location);
        this.openElements.push(element, token.tagID);
      }
      /** @protected */
      _insertFakeElement(tagName, tagID) {
        const element = this.treeAdapter.createElement(tagName, NS.HTML, []);
        this._attachElementToTree(element, null);
        this.openElements.push(element, tagID);
      }
      /** @protected */
      _insertTemplate(token) {
        const tmpl = this.treeAdapter.createElement(token.tagName, NS.HTML, token.attrs);
        const content = this.treeAdapter.createDocumentFragment();
        this.treeAdapter.setTemplateContent(tmpl, content);
        this._attachElementToTree(tmpl, token.location);
        this.openElements.push(tmpl, token.tagID);
        if (this.options.sourceCodeLocationInfo)
          this.treeAdapter.setNodeSourceCodeLocation(content, null);
      }
      /** @protected */
      _insertFakeRootElement() {
        const element = this.treeAdapter.createElement(TAG_NAMES.HTML, NS.HTML, []);
        if (this.options.sourceCodeLocationInfo)
          this.treeAdapter.setNodeSourceCodeLocation(element, null);
        this.treeAdapter.appendChild(this.openElements.current, element);
        this.openElements.push(element, TAG_ID.HTML);
      }
      /** @protected */
      _appendCommentNode(token, parent) {
        const commentNode = this.treeAdapter.createCommentNode(token.data);
        this.treeAdapter.appendChild(parent, commentNode);
        if (this.options.sourceCodeLocationInfo) {
          this.treeAdapter.setNodeSourceCodeLocation(commentNode, token.location);
        }
      }
      /** @protected */
      _insertCharacters(token) {
        let parent;
        let beforeElement;
        if (this._shouldFosterParentOnInsertion()) {
          ({ parent, beforeElement } = this._findFosterParentingLocation());
          if (beforeElement) {
            this.treeAdapter.insertTextBefore(parent, token.chars, beforeElement);
          } else {
            this.treeAdapter.insertText(parent, token.chars);
          }
        } else {
          parent = this.openElements.currentTmplContentOrNode;
          this.treeAdapter.insertText(parent, token.chars);
        }
        if (!token.location)
          return;
        const siblings = this.treeAdapter.getChildNodes(parent);
        const textNodeIdx = beforeElement ? siblings.lastIndexOf(beforeElement) : siblings.length;
        const textNode = siblings[textNodeIdx - 1];
        const tnLoc = this.treeAdapter.getNodeSourceCodeLocation(textNode);
        if (tnLoc) {
          const { endLine, endCol, endOffset } = token.location;
          this.treeAdapter.updateNodeSourceCodeLocation(textNode, { endLine, endCol, endOffset });
        } else if (this.options.sourceCodeLocationInfo) {
          this.treeAdapter.setNodeSourceCodeLocation(textNode, token.location);
        }
      }
      /** @protected */
      _adoptNodes(donor, recipient) {
        for (let child = this.treeAdapter.getFirstChild(donor); child; child = this.treeAdapter.getFirstChild(donor)) {
          this.treeAdapter.detachNode(child);
          this.treeAdapter.appendChild(recipient, child);
        }
      }
      /** @protected */
      _setEndLocation(element, closingToken) {
        if (this.treeAdapter.getNodeSourceCodeLocation(element) && closingToken.location) {
          const ctLoc = closingToken.location;
          const tn = this.treeAdapter.getTagName(element);
          const endLoc = (
            // NOTE: For cases like <p> <p> </p> - First 'p' closes without a closing
            // tag and for cases like <td> <p> </td> - 'p' closes without a closing tag.
            closingToken.type === TokenType.END_TAG && tn === closingToken.tagName ? {
              endTag: { ...ctLoc },
              endLine: ctLoc.endLine,
              endCol: ctLoc.endCol,
              endOffset: ctLoc.endOffset
            } : {
              endLine: ctLoc.startLine,
              endCol: ctLoc.startCol,
              endOffset: ctLoc.startOffset
            }
          );
          this.treeAdapter.updateNodeSourceCodeLocation(element, endLoc);
        }
      }
      //Token processing
      shouldProcessStartTagTokenInForeignContent(token) {
        if (!this.currentNotInHTML)
          return false;
        let current;
        let currentTagId;
        if (this.openElements.stackTop === 0 && this.fragmentContext) {
          current = this.fragmentContext;
          currentTagId = this.fragmentContextID;
        } else {
          ({ current, currentTagId } = this.openElements);
        }
        if (token.tagID === TAG_ID.SVG && this.treeAdapter.getTagName(current) === TAG_NAMES.ANNOTATION_XML && this.treeAdapter.getNamespaceURI(current) === NS.MATHML) {
          return false;
        }
        return (
          // Check that `current` is not an integration point for HTML or MathML elements.
          this.tokenizer.inForeignNode || // If it _is_ an integration point, then we might have to check that it is not an HTML
          // integration point.
          (token.tagID === TAG_ID.MGLYPH || token.tagID === TAG_ID.MALIGNMARK) && currentTagId !== void 0 && !this._isIntegrationPoint(currentTagId, current, NS.HTML)
        );
      }
      /** @protected */
      _processToken(token) {
        switch (token.type) {
          case TokenType.CHARACTER: {
            this.onCharacter(token);
            break;
          }
          case TokenType.NULL_CHARACTER: {
            this.onNullCharacter(token);
            break;
          }
          case TokenType.COMMENT: {
            this.onComment(token);
            break;
          }
          case TokenType.DOCTYPE: {
            this.onDoctype(token);
            break;
          }
          case TokenType.START_TAG: {
            this._processStartTag(token);
            break;
          }
          case TokenType.END_TAG: {
            this.onEndTag(token);
            break;
          }
          case TokenType.EOF: {
            this.onEof(token);
            break;
          }
          case TokenType.WHITESPACE_CHARACTER: {
            this.onWhitespaceCharacter(token);
            break;
          }
        }
      }
      //Integration points
      /** @protected */
      _isIntegrationPoint(tid, element, foreignNS) {
        const ns = this.treeAdapter.getNamespaceURI(element);
        const attrs = this.treeAdapter.getAttrList(element);
        return isIntegrationPoint(tid, ns, attrs, foreignNS);
      }
      //Active formatting elements reconstruction
      /** @protected */
      _reconstructActiveFormattingElements() {
        const listLength = this.activeFormattingElements.entries.length;
        if (listLength) {
          const endIndex = this.activeFormattingElements.entries.findIndex((entry) => entry.type === EntryType.Marker || this.openElements.contains(entry.element));
          const unopenIdx = endIndex === -1 ? listLength - 1 : endIndex - 1;
          for (let i = unopenIdx; i >= 0; i--) {
            const entry = this.activeFormattingElements.entries[i];
            this._insertElement(entry.token, this.treeAdapter.getNamespaceURI(entry.element));
            entry.element = this.openElements.current;
          }
        }
      }
      //Close elements
      /** @protected */
      _closeTableCell() {
        this.openElements.generateImpliedEndTags();
        this.openElements.popUntilTableCellPopped();
        this.activeFormattingElements.clearToLastMarker();
        this.insertionMode = InsertionMode.IN_ROW;
      }
      /** @protected */
      _closePElement() {
        this.openElements.generateImpliedEndTagsWithExclusion(TAG_ID.P);
        this.openElements.popUntilTagNamePopped(TAG_ID.P);
      }
      //Insertion modes
      /** @protected */
      _resetInsertionMode() {
        for (let i = this.openElements.stackTop; i >= 0; i--) {
          switch (i === 0 && this.fragmentContext ? this.fragmentContextID : this.openElements.tagIDs[i]) {
            case TAG_ID.TR: {
              this.insertionMode = InsertionMode.IN_ROW;
              return;
            }
            case TAG_ID.TBODY:
            case TAG_ID.THEAD:
            case TAG_ID.TFOOT: {
              this.insertionMode = InsertionMode.IN_TABLE_BODY;
              return;
            }
            case TAG_ID.CAPTION: {
              this.insertionMode = InsertionMode.IN_CAPTION;
              return;
            }
            case TAG_ID.COLGROUP: {
              this.insertionMode = InsertionMode.IN_COLUMN_GROUP;
              return;
            }
            case TAG_ID.TABLE: {
              this.insertionMode = InsertionMode.IN_TABLE;
              return;
            }
            case TAG_ID.BODY: {
              this.insertionMode = InsertionMode.IN_BODY;
              return;
            }
            case TAG_ID.FRAMESET: {
              this.insertionMode = InsertionMode.IN_FRAMESET;
              return;
            }
            case TAG_ID.SELECT: {
              this._resetInsertionModeForSelect(i);
              return;
            }
            case TAG_ID.TEMPLATE: {
              this.insertionMode = this.tmplInsertionModeStack[0];
              return;
            }
            case TAG_ID.HTML: {
              this.insertionMode = this.headElement ? InsertionMode.AFTER_HEAD : InsertionMode.BEFORE_HEAD;
              return;
            }
            case TAG_ID.TD:
            case TAG_ID.TH: {
              if (i > 0) {
                this.insertionMode = InsertionMode.IN_CELL;
                return;
              }
              break;
            }
            case TAG_ID.HEAD: {
              if (i > 0) {
                this.insertionMode = InsertionMode.IN_HEAD;
                return;
              }
              break;
            }
          }
        }
        this.insertionMode = InsertionMode.IN_BODY;
      }
      /** @protected */
      _resetInsertionModeForSelect(selectIdx) {
        if (selectIdx > 0) {
          for (let i = selectIdx - 1; i > 0; i--) {
            const tn = this.openElements.tagIDs[i];
            if (tn === TAG_ID.TEMPLATE) {
              break;
            } else if (tn === TAG_ID.TABLE) {
              this.insertionMode = InsertionMode.IN_SELECT_IN_TABLE;
              return;
            }
          }
        }
        this.insertionMode = InsertionMode.IN_SELECT;
      }
      //Foster parenting
      /** @protected */
      _isElementCausesFosterParenting(tn) {
        return TABLE_STRUCTURE_TAGS.has(tn);
      }
      /** @protected */
      _shouldFosterParentOnInsertion() {
        return this.fosterParentingEnabled && this.openElements.currentTagId !== void 0 && this._isElementCausesFosterParenting(this.openElements.currentTagId);
      }
      /** @protected */
      _findFosterParentingLocation() {
        for (let i = this.openElements.stackTop; i >= 0; i--) {
          const openElement = this.openElements.items[i];
          switch (this.openElements.tagIDs[i]) {
            case TAG_ID.TEMPLATE: {
              if (this.treeAdapter.getNamespaceURI(openElement) === NS.HTML) {
                return { parent: this.treeAdapter.getTemplateContent(openElement), beforeElement: null };
              }
              break;
            }
            case TAG_ID.TABLE: {
              const parent = this.treeAdapter.getParentNode(openElement);
              if (parent) {
                return { parent, beforeElement: openElement };
              }
              return { parent: this.openElements.items[i - 1], beforeElement: null };
            }
            default:
          }
        }
        return { parent: this.openElements.items[0], beforeElement: null };
      }
      /** @protected */
      _fosterParentElement(element) {
        const location2 = this._findFosterParentingLocation();
        if (location2.beforeElement) {
          this.treeAdapter.insertBefore(location2.parent, element, location2.beforeElement);
        } else {
          this.treeAdapter.appendChild(location2.parent, element);
        }
      }
      //Special elements
      /** @protected */
      _isSpecialElement(element, id) {
        const ns = this.treeAdapter.getNamespaceURI(element);
        return SPECIAL_ELEMENTS[ns].has(id);
      }
      /** @internal */
      onCharacter(token) {
        this.skipNextNewLine = false;
        if (this.tokenizer.inForeignNode) {
          characterInForeignContent(this, token);
          return;
        }
        switch (this.insertionMode) {
          case InsertionMode.INITIAL: {
            tokenInInitialMode(this, token);
            break;
          }
          case InsertionMode.BEFORE_HTML: {
            tokenBeforeHtml(this, token);
            break;
          }
          case InsertionMode.BEFORE_HEAD: {
            tokenBeforeHead(this, token);
            break;
          }
          case InsertionMode.IN_HEAD: {
            tokenInHead(this, token);
            break;
          }
          case InsertionMode.IN_HEAD_NO_SCRIPT: {
            tokenInHeadNoScript(this, token);
            break;
          }
          case InsertionMode.AFTER_HEAD: {
            tokenAfterHead(this, token);
            break;
          }
          case InsertionMode.IN_BODY:
          case InsertionMode.IN_CAPTION:
          case InsertionMode.IN_CELL:
          case InsertionMode.IN_TEMPLATE: {
            characterInBody(this, token);
            break;
          }
          case InsertionMode.TEXT:
          case InsertionMode.IN_SELECT:
          case InsertionMode.IN_SELECT_IN_TABLE: {
            this._insertCharacters(token);
            break;
          }
          case InsertionMode.IN_TABLE:
          case InsertionMode.IN_TABLE_BODY:
          case InsertionMode.IN_ROW: {
            characterInTable(this, token);
            break;
          }
          case InsertionMode.IN_TABLE_TEXT: {
            characterInTableText(this, token);
            break;
          }
          case InsertionMode.IN_COLUMN_GROUP: {
            tokenInColumnGroup(this, token);
            break;
          }
          case InsertionMode.AFTER_BODY: {
            tokenAfterBody(this, token);
            break;
          }
          case InsertionMode.AFTER_AFTER_BODY: {
            tokenAfterAfterBody(this, token);
            break;
          }
          default:
        }
      }
      /** @internal */
      onNullCharacter(token) {
        this.skipNextNewLine = false;
        if (this.tokenizer.inForeignNode) {
          nullCharacterInForeignContent(this, token);
          return;
        }
        switch (this.insertionMode) {
          case InsertionMode.INITIAL: {
            tokenInInitialMode(this, token);
            break;
          }
          case InsertionMode.BEFORE_HTML: {
            tokenBeforeHtml(this, token);
            break;
          }
          case InsertionMode.BEFORE_HEAD: {
            tokenBeforeHead(this, token);
            break;
          }
          case InsertionMode.IN_HEAD: {
            tokenInHead(this, token);
            break;
          }
          case InsertionMode.IN_HEAD_NO_SCRIPT: {
            tokenInHeadNoScript(this, token);
            break;
          }
          case InsertionMode.AFTER_HEAD: {
            tokenAfterHead(this, token);
            break;
          }
          case InsertionMode.TEXT: {
            this._insertCharacters(token);
            break;
          }
          case InsertionMode.IN_TABLE:
          case InsertionMode.IN_TABLE_BODY:
          case InsertionMode.IN_ROW: {
            characterInTable(this, token);
            break;
          }
          case InsertionMode.IN_COLUMN_GROUP: {
            tokenInColumnGroup(this, token);
            break;
          }
          case InsertionMode.AFTER_BODY: {
            tokenAfterBody(this, token);
            break;
          }
          case InsertionMode.AFTER_AFTER_BODY: {
            tokenAfterAfterBody(this, token);
            break;
          }
          default:
        }
      }
      /** @internal */
      onComment(token) {
        this.skipNextNewLine = false;
        if (this.currentNotInHTML) {
          appendComment(this, token);
          return;
        }
        switch (this.insertionMode) {
          case InsertionMode.INITIAL:
          case InsertionMode.BEFORE_HTML:
          case InsertionMode.BEFORE_HEAD:
          case InsertionMode.IN_HEAD:
          case InsertionMode.IN_HEAD_NO_SCRIPT:
          case InsertionMode.AFTER_HEAD:
          case InsertionMode.IN_BODY:
          case InsertionMode.IN_TABLE:
          case InsertionMode.IN_CAPTION:
          case InsertionMode.IN_COLUMN_GROUP:
          case InsertionMode.IN_TABLE_BODY:
          case InsertionMode.IN_ROW:
          case InsertionMode.IN_CELL:
          case InsertionMode.IN_SELECT:
          case InsertionMode.IN_SELECT_IN_TABLE:
          case InsertionMode.IN_TEMPLATE:
          case InsertionMode.IN_FRAMESET:
          case InsertionMode.AFTER_FRAMESET: {
            appendComment(this, token);
            break;
          }
          case InsertionMode.IN_TABLE_TEXT: {
            tokenInTableText(this, token);
            break;
          }
          case InsertionMode.AFTER_BODY: {
            appendCommentToRootHtmlElement(this, token);
            break;
          }
          case InsertionMode.AFTER_AFTER_BODY:
          case InsertionMode.AFTER_AFTER_FRAMESET: {
            appendCommentToDocument(this, token);
            break;
          }
          default:
        }
      }
      /** @internal */
      onDoctype(token) {
        this.skipNextNewLine = false;
        switch (this.insertionMode) {
          case InsertionMode.INITIAL: {
            doctypeInInitialMode(this, token);
            break;
          }
          case InsertionMode.BEFORE_HEAD:
          case InsertionMode.IN_HEAD:
          case InsertionMode.IN_HEAD_NO_SCRIPT:
          case InsertionMode.AFTER_HEAD: {
            this._err(token, ERR.misplacedDoctype);
            break;
          }
          case InsertionMode.IN_TABLE_TEXT: {
            tokenInTableText(this, token);
            break;
          }
          default:
        }
      }
      /** @internal */
      onStartTag(token) {
        this.skipNextNewLine = false;
        this.currentToken = token;
        this._processStartTag(token);
        if (token.selfClosing && !token.ackSelfClosing) {
          this._err(token, ERR.nonVoidHtmlElementStartTagWithTrailingSolidus);
        }
      }
      /**
       * Processes a given start tag.
       *
       * `onStartTag` checks if a self-closing tag was recognized. When a token
       * is moved inbetween multiple insertion modes, this check for self-closing
       * could lead to false positives. To avoid this, `_processStartTag` is used
       * for nested calls.
       *
       * @param token The token to process.
       * @protected
       */
      _processStartTag(token) {
        if (this.shouldProcessStartTagTokenInForeignContent(token)) {
          startTagInForeignContent(this, token);
        } else {
          this._startTagOutsideForeignContent(token);
        }
      }
      /** @protected */
      _startTagOutsideForeignContent(token) {
        switch (this.insertionMode) {
          case InsertionMode.INITIAL: {
            tokenInInitialMode(this, token);
            break;
          }
          case InsertionMode.BEFORE_HTML: {
            startTagBeforeHtml(this, token);
            break;
          }
          case InsertionMode.BEFORE_HEAD: {
            startTagBeforeHead(this, token);
            break;
          }
          case InsertionMode.IN_HEAD: {
            startTagInHead(this, token);
            break;
          }
          case InsertionMode.IN_HEAD_NO_SCRIPT: {
            startTagInHeadNoScript(this, token);
            break;
          }
          case InsertionMode.AFTER_HEAD: {
            startTagAfterHead(this, token);
            break;
          }
          case InsertionMode.IN_BODY: {
            startTagInBody(this, token);
            break;
          }
          case InsertionMode.IN_TABLE: {
            startTagInTable(this, token);
            break;
          }
          case InsertionMode.IN_TABLE_TEXT: {
            tokenInTableText(this, token);
            break;
          }
          case InsertionMode.IN_CAPTION: {
            startTagInCaption(this, token);
            break;
          }
          case InsertionMode.IN_COLUMN_GROUP: {
            startTagInColumnGroup(this, token);
            break;
          }
          case InsertionMode.IN_TABLE_BODY: {
            startTagInTableBody(this, token);
            break;
          }
          case InsertionMode.IN_ROW: {
            startTagInRow(this, token);
            break;
          }
          case InsertionMode.IN_CELL: {
            startTagInCell(this, token);
            break;
          }
          case InsertionMode.IN_SELECT: {
            startTagInSelect(this, token);
            break;
          }
          case InsertionMode.IN_SELECT_IN_TABLE: {
            startTagInSelectInTable(this, token);
            break;
          }
          case InsertionMode.IN_TEMPLATE: {
            startTagInTemplate(this, token);
            break;
          }
          case InsertionMode.AFTER_BODY: {
            startTagAfterBody(this, token);
            break;
          }
          case InsertionMode.IN_FRAMESET: {
            startTagInFrameset(this, token);
            break;
          }
          case InsertionMode.AFTER_FRAMESET: {
            startTagAfterFrameset(this, token);
            break;
          }
          case InsertionMode.AFTER_AFTER_BODY: {
            startTagAfterAfterBody(this, token);
            break;
          }
          case InsertionMode.AFTER_AFTER_FRAMESET: {
            startTagAfterAfterFrameset(this, token);
            break;
          }
          default:
        }
      }
      /** @internal */
      onEndTag(token) {
        this.skipNextNewLine = false;
        this.currentToken = token;
        if (this.currentNotInHTML) {
          endTagInForeignContent(this, token);
        } else {
          this._endTagOutsideForeignContent(token);
        }
      }
      /** @protected */
      _endTagOutsideForeignContent(token) {
        switch (this.insertionMode) {
          case InsertionMode.INITIAL: {
            tokenInInitialMode(this, token);
            break;
          }
          case InsertionMode.BEFORE_HTML: {
            endTagBeforeHtml(this, token);
            break;
          }
          case InsertionMode.BEFORE_HEAD: {
            endTagBeforeHead(this, token);
            break;
          }
          case InsertionMode.IN_HEAD: {
            endTagInHead(this, token);
            break;
          }
          case InsertionMode.IN_HEAD_NO_SCRIPT: {
            endTagInHeadNoScript(this, token);
            break;
          }
          case InsertionMode.AFTER_HEAD: {
            endTagAfterHead(this, token);
            break;
          }
          case InsertionMode.IN_BODY: {
            endTagInBody(this, token);
            break;
          }
          case InsertionMode.TEXT: {
            endTagInText(this, token);
            break;
          }
          case InsertionMode.IN_TABLE: {
            endTagInTable(this, token);
            break;
          }
          case InsertionMode.IN_TABLE_TEXT: {
            tokenInTableText(this, token);
            break;
          }
          case InsertionMode.IN_CAPTION: {
            endTagInCaption(this, token);
            break;
          }
          case InsertionMode.IN_COLUMN_GROUP: {
            endTagInColumnGroup(this, token);
            break;
          }
          case InsertionMode.IN_TABLE_BODY: {
            endTagInTableBody(this, token);
            break;
          }
          case InsertionMode.IN_ROW: {
            endTagInRow(this, token);
            break;
          }
          case InsertionMode.IN_CELL: {
            endTagInCell(this, token);
            break;
          }
          case InsertionMode.IN_SELECT: {
            endTagInSelect(this, token);
            break;
          }
          case InsertionMode.IN_SELECT_IN_TABLE: {
            endTagInSelectInTable(this, token);
            break;
          }
          case InsertionMode.IN_TEMPLATE: {
            endTagInTemplate(this, token);
            break;
          }
          case InsertionMode.AFTER_BODY: {
            endTagAfterBody(this, token);
            break;
          }
          case InsertionMode.IN_FRAMESET: {
            endTagInFrameset(this, token);
            break;
          }
          case InsertionMode.AFTER_FRAMESET: {
            endTagAfterFrameset(this, token);
            break;
          }
          case InsertionMode.AFTER_AFTER_BODY: {
            tokenAfterAfterBody(this, token);
            break;
          }
          default:
        }
      }
      /** @internal */
      onEof(token) {
        switch (this.insertionMode) {
          case InsertionMode.INITIAL: {
            tokenInInitialMode(this, token);
            break;
          }
          case InsertionMode.BEFORE_HTML: {
            tokenBeforeHtml(this, token);
            break;
          }
          case InsertionMode.BEFORE_HEAD: {
            tokenBeforeHead(this, token);
            break;
          }
          case InsertionMode.IN_HEAD: {
            tokenInHead(this, token);
            break;
          }
          case InsertionMode.IN_HEAD_NO_SCRIPT: {
            tokenInHeadNoScript(this, token);
            break;
          }
          case InsertionMode.AFTER_HEAD: {
            tokenAfterHead(this, token);
            break;
          }
          case InsertionMode.IN_BODY:
          case InsertionMode.IN_TABLE:
          case InsertionMode.IN_CAPTION:
          case InsertionMode.IN_COLUMN_GROUP:
          case InsertionMode.IN_TABLE_BODY:
          case InsertionMode.IN_ROW:
          case InsertionMode.IN_CELL:
          case InsertionMode.IN_SELECT:
          case InsertionMode.IN_SELECT_IN_TABLE: {
            eofInBody(this, token);
            break;
          }
          case InsertionMode.TEXT: {
            eofInText(this, token);
            break;
          }
          case InsertionMode.IN_TABLE_TEXT: {
            tokenInTableText(this, token);
            break;
          }
          case InsertionMode.IN_TEMPLATE: {
            eofInTemplate(this, token);
            break;
          }
          case InsertionMode.AFTER_BODY:
          case InsertionMode.IN_FRAMESET:
          case InsertionMode.AFTER_FRAMESET:
          case InsertionMode.AFTER_AFTER_BODY:
          case InsertionMode.AFTER_AFTER_FRAMESET: {
            stopParsing(this, token);
            break;
          }
          default:
        }
      }
      /** @internal */
      onWhitespaceCharacter(token) {
        if (this.skipNextNewLine) {
          this.skipNextNewLine = false;
          if (token.chars.charCodeAt(0) === CODE_POINTS.LINE_FEED) {
            if (token.chars.length === 1) {
              return;
            }
            token.chars = token.chars.substr(1);
          }
        }
        if (this.tokenizer.inForeignNode) {
          this._insertCharacters(token);
          return;
        }
        switch (this.insertionMode) {
          case InsertionMode.IN_HEAD:
          case InsertionMode.IN_HEAD_NO_SCRIPT:
          case InsertionMode.AFTER_HEAD:
          case InsertionMode.TEXT:
          case InsertionMode.IN_COLUMN_GROUP:
          case InsertionMode.IN_SELECT:
          case InsertionMode.IN_SELECT_IN_TABLE:
          case InsertionMode.IN_FRAMESET:
          case InsertionMode.AFTER_FRAMESET: {
            this._insertCharacters(token);
            break;
          }
          case InsertionMode.IN_BODY:
          case InsertionMode.IN_CAPTION:
          case InsertionMode.IN_CELL:
          case InsertionMode.IN_TEMPLATE:
          case InsertionMode.AFTER_BODY:
          case InsertionMode.AFTER_AFTER_BODY:
          case InsertionMode.AFTER_AFTER_FRAMESET: {
            whitespaceCharacterInBody(this, token);
            break;
          }
          case InsertionMode.IN_TABLE:
          case InsertionMode.IN_TABLE_BODY:
          case InsertionMode.IN_ROW: {
            characterInTable(this, token);
            break;
          }
          case InsertionMode.IN_TABLE_TEXT: {
            whitespaceCharacterInTableText(this, token);
            break;
          }
          default:
        }
      }
    };
    TABLE_VOID_ELEMENTS = /* @__PURE__ */ new Set([TAG_ID.CAPTION, TAG_ID.COL, TAG_ID.COLGROUP, TAG_ID.TBODY, TAG_ID.TD, TAG_ID.TFOOT, TAG_ID.TH, TAG_ID.THEAD, TAG_ID.TR]);
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/entities/dist/escape.js
function getEscape(char) {
  return char === 34 ? "&quot;" : char === 38 ? "&amp;" : char === 39 ? "&apos;" : char === 60 ? "&lt;" : char === 62 ? "&gt;" : "&nbsp;";
}
function escapeWithRegex(re, data) {
  re.lastIndex = 0;
  if (!re.test(data))
    return data;
  let out = "";
  let last = 0;
  do {
    const index = re.lastIndex - 1;
    if (last !== index)
      out += data.substring(last, index);
    const char = data.charCodeAt(index);
    out += getEscape(char);
    last = index + 1;
  } while (re.test(data));
  return out + data.substring(last);
}
function escapeAttribute(data) {
  return escapeWithRegex(attributeEscapeRegex, data);
}
function escapeText(data) {
  return escapeWithRegex(textEscapeRegex, data);
}
var attributeEscapeRegex, textEscapeRegex;
var init_escape = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/entities/dist/escape.js"() {
    attributeEscapeRegex = /["&\u{A0}]/gu;
    textEscapeRegex = /[&<>\u{A0}]/gu;
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/serializer/index.js
function isVoidElement(node, options) {
  return options.treeAdapter.isElementNode(node) && options.treeAdapter.getNamespaceURI(node) === NS.HTML && VOID_ELEMENTS.has(options.treeAdapter.getTagName(node));
}
function serialize(node, options) {
  const opts = { ...defaultOpts, ...options };
  if (isVoidElement(node, opts)) {
    return "";
  }
  return serializeChildNodes(node, opts);
}
function serializeOuter(node, options) {
  const opts = { ...defaultOpts, ...options };
  return serializeNode(node, opts);
}
function serializeChildNodes(parentNode, options) {
  let html = "";
  const container = options.treeAdapter.isElementNode(parentNode) && options.treeAdapter.getTagName(parentNode) === TAG_NAMES.TEMPLATE && options.treeAdapter.getNamespaceURI(parentNode) === NS.HTML ? options.treeAdapter.getTemplateContent(parentNode) : parentNode;
  const childNodes = options.treeAdapter.getChildNodes(container);
  if (childNodes) {
    for (const currentNode of childNodes) {
      html += serializeNode(currentNode, options);
    }
  }
  return html;
}
function serializeNode(node, options) {
  if (options.treeAdapter.isElementNode(node)) {
    return serializeElement(node, options);
  }
  if (options.treeAdapter.isTextNode(node)) {
    return serializeTextNode(node, options);
  }
  if (options.treeAdapter.isCommentNode(node)) {
    return serializeCommentNode(node, options);
  }
  if (options.treeAdapter.isDocumentTypeNode(node)) {
    return serializeDocumentTypeNode(node, options);
  }
  return "";
}
function serializeElement(node, options) {
  const tn = options.treeAdapter.getTagName(node);
  return `<${tn}${serializeAttributes(node, options)}>${isVoidElement(node, options) ? "" : `${serializeChildNodes(node, options)}</${tn}>`}`;
}
function serializeAttributes(node, { treeAdapter }) {
  let html = "";
  for (const attr of treeAdapter.getAttrList(node)) {
    html += " ";
    if (attr.namespace) {
      switch (attr.namespace) {
        case NS.XML: {
          html += `xml:${attr.name}`;
          break;
        }
        case NS.XMLNS: {
          if (attr.name !== "xmlns") {
            html += "xmlns:";
          }
          html += attr.name;
          break;
        }
        case NS.XLINK: {
          html += `xlink:${attr.name}`;
          break;
        }
        default: {
          html += `${attr.prefix}:${attr.name}`;
        }
      }
    } else {
      html += attr.name;
    }
    html += `="${escapeAttribute(attr.value)}"`;
  }
  return html;
}
function serializeTextNode(node, options) {
  const { treeAdapter } = options;
  const content = treeAdapter.getTextNodeContent(node);
  const parent = treeAdapter.getParentNode(node);
  const parentTn = parent && treeAdapter.isElementNode(parent) && treeAdapter.getTagName(parent);
  return parentTn && treeAdapter.getNamespaceURI(parent) === NS.HTML && hasUnescapedText(parentTn, options.scriptingEnabled) ? content : escapeText(content);
}
function serializeCommentNode(node, { treeAdapter }) {
  return `<!--${treeAdapter.getCommentNodeContent(node)}-->`;
}
function serializeDocumentTypeNode(node, { treeAdapter }) {
  return `<!DOCTYPE ${treeAdapter.getDocumentTypeNodeName(node)}>`;
}
var VOID_ELEMENTS, defaultOpts;
var init_serializer = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/serializer/index.js"() {
    init_html();
    init_escape();
    init_default();
    VOID_ELEMENTS = /* @__PURE__ */ new Set([
      TAG_NAMES.AREA,
      TAG_NAMES.BASE,
      TAG_NAMES.BASEFONT,
      TAG_NAMES.BGSOUND,
      TAG_NAMES.BR,
      TAG_NAMES.COL,
      TAG_NAMES.EMBED,
      TAG_NAMES.FRAME,
      TAG_NAMES.HR,
      TAG_NAMES.IMG,
      TAG_NAMES.INPUT,
      TAG_NAMES.KEYGEN,
      TAG_NAMES.LINK,
      TAG_NAMES.META,
      TAG_NAMES.PARAM,
      TAG_NAMES.SOURCE,
      TAG_NAMES.TRACK,
      TAG_NAMES.WBR
    ]);
    defaultOpts = { treeAdapter: defaultTreeAdapter, scriptingEnabled: true };
  }
});

// C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/index.js
var dist_exports = {};
__export(dist_exports, {
  ErrorCodes: () => ERR,
  Parser: () => Parser,
  Token: () => token_exports,
  Tokenizer: () => Tokenizer,
  TokenizerMode: () => TokenizerMode,
  defaultTreeAdapter: () => defaultTreeAdapter,
  foreignContent: () => foreign_content_exports,
  html: () => html_exports,
  parse: () => parse,
  parseFragment: () => parseFragment,
  serialize: () => serialize,
  serializeOuter: () => serializeOuter
});
function parse(html, options) {
  return Parser.parse(html, options);
}
function parseFragment(fragmentContext, html, options) {
  if (typeof fragmentContext === "string") {
    options = html;
    html = fragmentContext;
    fragmentContext = null;
  }
  const parser = Parser.getFragmentParser(fragmentContext, options);
  parser.tokenizer.write(html, true);
  return parser.getFragment();
}
var init_dist = __esm({
  "C:/Users/User/Documents/Codex/2026-09-29/imdi-bizim-bir-projemiz-vard-bir-2/outputs/profil-yarismasi-onizleme/node_modules/parse5/dist/index.js"() {
    init_parser();
    init_default();
    init_parser();
    init_serializer();
    init_error_codes();
    init_foreign_content();
    init_html();
    init_token();
    init_tokenizer();
  }
});

// lib/profile-sources.mjs
var profile_sources_exports = {};
__export(profile_sources_exports, {
  ProfileSources: () => ProfileSources,
  extractSources: () => extractSources
});
function extractSources(html, username) {
  if (typeof html !== "string" || html.length > 15e5 || !valid(username)) return [];
  const scripts = [];
  function walk(node) {
    if (node.tagName === "script") {
      const id = node.attrs?.find((a) => a.name === "id")?.value;
      if (["__UNIVERSAL_DATA_FOR_REHYDRATION__", "SIGI_STATE"].includes(id)) scripts.push({ id, text: (node.childNodes || []).map((n) => n.value || "").join("") });
    }
    for (const child of node.childNodes || []) walk(child);
  }
  walk(parse(html));
  const found = [];
  for (const script of scripts) try {
    const state = JSON.parse(script.text);
    const user = script.id === "SIGI_STATE" ? state.UserModule?.users?.[username] : state.__DEFAULT_SCOPE__?.["webapp.user-detail"]?.userInfo?.user;
    if (normalize(user?.uniqueId) !== username) continue;
    found.push(...portraitCandidates({ user }));
  } catch {
  }
  return found.sort((a, b) => b.rank - a.rank);
}
var normalize, valid, ProfileSources;
var init_profile_sources = __esm({
  "lib/profile-sources.mjs"() {
    init_dist();
    init_portrait_cache();
    normalize = (value) => typeof value === "string" ? value.trim().replace(/^@/, "").toLowerCase() : "";
    valid = (name) => /^[a-z0-9_.]{1,64}$/.test(name);
    ProfileSources = class {
      constructor({ fetch: request = globalThis.fetch, now = Date.now, render } = {}) {
        this.fetch = request;
        this.render = render;
        this.now = now;
        this.cache = /* @__PURE__ */ new Map();
        this.pending = /* @__PURE__ */ new Map();
        this.queue = [];
        this.active = 0;
        this.closed = false;
        this.controllers = /* @__PURE__ */ new Set();
        this.forced = /* @__PURE__ */ new Map();
      }
      get(username, { renderOnly = false, preferRender = false, forceRefresh = false } = {}) {
        if (!valid(username) || this.closed) return Promise.resolve([]);
        if (renderOnly && !this.render) return Promise.resolve([]);
        const key = renderOnly ? "render:" + username : username;
        const cached = this.cache.get(key);
        if (this.pending.has(key)) return this.pending.get(key);
        if (forceRefresh && (this.forced.get(key) || 0) > this.now()) return Promise.resolve(cached?.sources || []);
        if (!forceRefresh && cached && cached.until > this.now()) return Promise.resolve(cached.sources);
        if (this.pending.has(key)) return this.pending.get(key);
        if (this.pending.size >= 16) return Promise.resolve([]);
        let done;
        const promise = new Promise((resolve) => done = resolve);
        this.pending.set(key, promise);
        if (forceRefresh) {
          this.forced.set(key, this.now() + 5e3);
          while (this.forced.size > 120) this.forced.delete(this.forced.keys().next().value);
          this.cache.delete("render:" + username);
        }
        this.queue.push({ username, key, renderOnly, preferRender, forceRefresh, done });
        void this.pump();
        return promise;
      }
      async pump() {
        if (this.active >= 2 || this.closed) return;
        this.active++;
        while (!this.closed && this.queue.length) {
          const job = this.queue.shift();
          let sources = [];
          if (!job.renderOnly && !(job.preferRender && this.render)) try {
            sources = await this.read(job.username);
          } catch {
          }
          if ((job.renderOnly || !sources.some((s) => s.rank >= 3)) && this.render && !this.closed) {
            const key = "render:" + job.username, cached = this.cache.get(key);
            let rendered = [];
            if (cached && cached.until > this.now()) rendered = cached.sources;
            else {
              try {
                rendered = await this.render(job.username);
              } catch {
              }
              this.cache.set(key, { sources: rendered, until: this.now() + (rendered.length ? 6e5 : 6e4) });
            }
            sources = [...rendered, ...sources];
          }
          if (this.cache.size >= 60) this.cache.delete(this.cache.keys().next().value);
          if (!sources.length && this.cache.get(job.key)?.sources.length) sources = this.cache.get(job.key).sources;
          this.cache.set(job.key, { sources, until: this.now() + (sources.length ? 10 * 60 * 1e3 : 6e4) });
          this.pending.delete(job.key);
          job.done(sources);
        }
        this.active--;
      }
      async read(username) {
        const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 6500);
        this.controllers.add(controller);
        try {
          let url = new URL("https://www.tiktok.com/@" + encodeURIComponent(username));
          for (let redirect = 0; redirect < 3; redirect++) {
            const response = await this.fetch(url, { redirect: "manual", signal: controller.signal, headers: { Accept: "text/html", "User-Agent": "TikMnG-ProfileContest/0.2" } });
            if ([301, 302, 303, 307, 308].includes(response.status)) {
              const location2 = response.headers.get("location");
              await response.body?.cancel();
              if (!location2) return [];
              const next = new URL(location2, url);
              if (next.origin !== "https://www.tiktok.com" || next.username || next.password || !next.pathname.startsWith("/@" + username)) return [];
              url = next;
              continue;
            }
            if (response.status !== 200 || !response.headers.get("content-type")?.includes("text/html") || Number(response.headers.get("content-length")) > 15e5) {
              await response.body?.cancel();
              return [];
            }
            const chunks = [];
            let size = 0;
            for await (const chunk of response.body) {
              size += chunk.length;
              if (size > 15e5) {
                controller.abort();
                return [];
              }
              chunks.push(Buffer.from(chunk));
            }
            return extractSources(Buffer.concat(chunks).toString("utf8"), username);
          }
          return [];
        } finally {
          clearTimeout(timer);
          this.controllers.delete(controller);
        }
      }
      close() {
        this.closed = true;
        for (const controller of this.controllers) controller.abort();
        for (const job of this.queue) {
          job.done([]);
          this.pending.delete(job.key);
        }
        this.queue = [];
      }
    };
  }
});

// lib/vs-portraits.mjs
var vs_portraits_exports = {};
__export(vs_portraits_exports, {
  VsPortraits: () => VsPortraits
});
function photo(bytes) {
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > maxBytes || !["png", "jpg", "webp"].includes(imageExtension2(bytes))) return null;
  try {
    const size = imageSize(bytes);
    if (Math.min(size.width, size.height) < 512 || Math.max(size.width, size.height) > 4096) return null;
    return { bytes, width: size.width, height: size.height };
  } catch {
    return null;
  }
}
var import_node_fs3, import_node_path3, import_avatars2, import_portrait_identity2, avatarUrl2, imageExtension2, portraitIdentity2, valid2, maxBytes, VsPortraits;
var init_vs_portraits = __esm({
  "lib/vs-portraits.mjs"() {
    import_node_fs3 = __toESM(require("node:fs"), 1);
    import_node_path3 = __toESM(require("node:path"), 1);
    init_esm();
    import_avatars2 = __toESM(require_avatars(), 1);
    import_portrait_identity2 = __toESM(require_portrait_identity(), 1);
    ({ avatarUrl: avatarUrl2, imageExtension: imageExtension2 } = import_avatars2.default);
    ({ portraitIdentity: portraitIdentity2 } = import_portrait_identity2.default);
    valid2 = (name) => typeof name === "string" && /^[a-z0-9_.]{1,64}$/.test(name);
    maxBytes = 5 * 1024 * 1024;
    VsPortraits = class {
      constructor({ folders = [], fetch: request = globalThis.fetch, base = "http://127.0.0.1:3000", now = Date.now } = {}) {
        const url = new URL(base);
        if (url.protocol !== "http:" || url.hostname !== "127.0.0.1" || url.username || url.password || url.pathname !== "/") throw new Error("VS service must be local");
        this.base = url.origin;
        this.folders = [...new Set(folders.map((p) => import_node_path3.default.resolve(p)))];
        this.fetch = request;
        this.now = now;
        this.pending = /* @__PURE__ */ new Map();
        this.retry = /* @__PURE__ */ new Map();
        this.queue = [];
        this.active = false;
        this.closed = false;
        this.controllers = /* @__PURE__ */ new Set();
      }
      cached(username, urls = []) {
        let best = null;
        if (!valid2(username)) return null;
        for (const folder of this.folders) try {
          const stem = import_node_path3.default.join(folder, "user_" + username), file = stem + ".bin", meta = JSON.parse(import_node_fs3.default.readFileSync(stem + ".json", "utf8"));
          if (!avatarUrl2(meta.url) || urls.length && !urls.some((url) => portraitIdentity2(url) === portraitIdentity2(meta.url))) continue;
          const stat = import_node_fs3.default.lstatSync(file);
          if (!stat.isFile() || stat.isSymbolicLink() || stat.size > maxBytes) continue;
          const candidate = photo(import_node_fs3.default.readFileSync(file));
          if (candidate) candidate.url = meta.url;
          if (candidate && (!best || Math.min(candidate.width, candidate.height) > Math.min(best.width, best.height))) best = candidate;
        } catch {
        }
        return best;
      }
      get(username, urls = []) {
        if (this.closed || !valid2(username)) return Promise.resolve(null);
        const cached = this.cached(username, urls);
        if (cached) return Promise.resolve({ ...cached, source: "vs-cache" });
        if (this.pending.has(username)) return this.pending.get(username);
        const original = urls.map(avatarUrl2).find(Boolean);
        if (!original || this.pending.size >= 8 || (this.retry.get(username) || 0) > this.now()) return Promise.resolve(null);
        let done;
        const result = new Promise((resolve) => done = resolve);
        this.pending.set(username, result);
        this.queue.push({ username, url: original.href, done });
        void this.pump();
        return result;
      }
      async pump() {
        if (this.active || this.closed) return;
        this.active = true;
        while (!this.closed && this.queue.length) {
          const task = this.queue.shift();
          let result = null;
          try {
            result = await this.read(task);
          } catch {
          }
          this.retry.set(task.username, this.now() + 6e4);
          if (this.retry.size > 100) this.retry.delete(this.retry.keys().next().value);
          this.pending.delete(task.username);
          task.done(result);
        }
        this.active = false;
      }
      async read(task) {
        const controller = new AbortController();
        this.controllers.add(controller);
        const timer = setTimeout(() => controller.abort(), 28e3);
        try {
          const health = await this.fetch(this.base + "/api/health", { redirect: "error", signal: AbortSignal.any([controller.signal, AbortSignal.timeout(1200)]) });
          if (!health.ok || !health.headers.get("content-type")?.includes("application/json") || Number(health.headers.get("content-length")) > 4096) {
            await health.body?.cancel();
            return null;
          }
          const identityChunks = [];
          let identitySize = 0;
          for await (const chunk of health.body) {
            identitySize += chunk.length;
            if (identitySize > 4096) {
              controller.abort();
              return null;
            }
            identityChunks.push(Buffer.from(chunk));
          }
          const identity = JSON.parse(Buffer.concat(identityChunks).toString("utf8"));
          if (identity.app !== "tiktok-vs" || identity.ok !== true) return null;
          const url = new URL("/api/image", this.base);
          url.searchParams.set("highres", "1");
          url.searchParams.set("user", task.username);
          url.searchParams.set("url", task.url);
          const response = await this.fetch(url, { redirect: "error", signal: controller.signal });
          if (!response.ok || !/^image\/(png|jpeg|webp)(?:;|$)/i.test(response.headers.get("content-type") || "") || Number(response.headers.get("content-length")) > maxBytes) {
            await response.body?.cancel();
            return null;
          }
          const chunks = [];
          let size = 0;
          for await (const chunk of response.body) {
            size += chunk.length;
            if (size > maxBytes) {
              controller.abort();
              return null;
            }
            chunks.push(Buffer.from(chunk));
          }
          const result = photo(Buffer.concat(chunks));
          return result ? { ...result, url: task.url, source: "vs-service" } : null;
        } finally {
          clearTimeout(timer);
          this.controllers.delete(controller);
        }
      }
      close() {
        this.closed = true;
        for (const controller of this.controllers) controller.abort();
        for (const task of this.queue) {
          task.done(null);
          this.pending.delete(task.username);
        }
        this.queue = [];
      }
    };
  }
});

// dist/media.mjs
var media_exports = {};
__export(media_exports, {
  WINNER_AUDIO_ID: () => WINNER_AUDIO_ID,
  winnerAudioURL: () => winnerAudioURL
});
var WINNER_AUDIO_ID, winnerAudioURL;
var init_media = __esm({
  "dist/media.mjs"() {
    WINNER_AUDIO_ID = "ee41fae8-7fab-48d1-94f2-31b3d1643d15";
    winnerAudioURL = () => new URL("./tikmng/media/file/" + WINNER_AUDIO_ID, typeof document === "undefined" ? location.href : document.baseURI).href;
  }
});

// package.json
var require_package = __commonJS({
  "package.json"(exports2, module2) {
    module2.exports = {
      name: "tikmng-profile-contest-preview",
      version: "0.4.3",
      private: true,
      dependencies: {
        "image-size": "2.0.4",
        parse5: "8.0.1"
      }
    };
  }
});

// serve.cjs
var http = require("node:http");
var fs4 = require("node:fs");
var path4 = require("node:path");
var crypto2 = require("node:crypto");
var { pathToFileURL } = require("node:url");
var runtime = require_runtime();
var ID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
var mime = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif", ".ico": "image/x-icon", ".ogg": "audio/ogg" };
var project = __dirname;
var root = path4.join(project, "dist");
var csp = "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; base-uri 'self'; form-action 'self'; object-src 'none'";
async function createHost(options = {}) {
  const { ContestRoom: ContestRoom2 } = await Promise.resolve().then(() => (init_room(), room_exports));
  const { PortraitCache: PortraitCache2 } = await Promise.resolve().then(() => (init_portrait_cache(), portrait_cache_exports));
  const { ProfileSources: ProfileSources2 } = await Promise.resolve().then(() => (init_profile_sources(), profile_sources_exports));
  const { VsPortraits: VsPortraits2 } = await Promise.resolve().then(() => (init_vs_portraits(), vs_portraits_exports));
  const { WINNER_AUDIO_ID: WINNER_AUDIO_ID2 } = await Promise.resolve().then(() => (init_media(), media_exports));
  const { frameStyles: frameStyles2, frameAssetId: frameAssetId2, awardAssetId: awardAssetId2 } = await Promise.resolve().then(() => (init_frame_styles(), frame_styles_exports));
  const artwork = new Map([...frameStyles2.map((frame) => [frameAssetId2(frame.id), frame.id]), [awardAssetId2, "award"]]);
  const { parse: parse2, parseFragment: parseFragment2, serialize: serialize2 } = await Promise.resolve().then(() => (init_dist(), dist_exports));
  const overlayDocument = parse2(fs4.readFileSync(path4.join(root, "widget.html"), "utf8"));
  const overlayHead = overlayDocument.childNodes.find((node) => node.tagName === "html").childNodes.find((node) => node.tagName === "head");
  overlayHead.childNodes = parseFragment2('<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>TikMnG Profil Yar\u0131\u015Fmas\u0131</title><link rel="stylesheet" href="./tikmng/media/client.css"><script src="./tikmng/media/client.js" defer></script>').childNodes;
  const overlayHTML = serialize2(overlayDocument);
  const folder = path4.resolve(options.dataDir || process.env.TIKMNG_CONTEST_DATA_DIR || runtime.defaultData);
  fs4.mkdirSync(path4.join(folder, "rooms"), { recursive: true });
  const portraits = new PortraitCache2(path4.join(folder, "portraits"), options.portraits);
  const profileSources = new ProfileSources2(options.profileSources);
  const vsPortraits = new VsPortraits2({ folders: runtime.vsPortraitFolders(), ...options.vsPortraits });
  const rooms = /* @__PURE__ */ new Map(), subscribers = /* @__PURE__ */ new Map(), accessKey = crypto2.randomBytes(16).toString("hex");
  let port = options.port ?? Number(process.env.TIKMNG_CONTEST_PORT || 44140), closing = false;
  const json = (res, status, value) => {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
    res.end(JSON.stringify(value));
  };
  function publicSignature(snapshot) {
    const s = snapshot.state;
    return JSON.stringify([s.scoringMode, s.slotGifts, s.lastResult, s.mode, s.frameStyle, s.phase, s.duration, s.round, s.runId, s.endsAt, s.resultEndsAt, s.phase === "running" ? null : s.remainingMs, s.totals, s.winners, s.activity, snapshot.profiles, snapshot.presentation, snapshot.giftReceipts, snapshot.engagement, snapshot.top]);
  }
  function publish(room) {
    const publicState = room.publicSnapshot(), signature = publicSignature(publicState);
    for (const client of subscribers.get(room.id) || []) try {
      if (!client.control && client.signature === signature) continue;
      client.signature = signature;
      client.res.write("data: " + JSON.stringify(client.control ? room.snapshot() : publicState) + "\n\n");
    } catch {
    }
  }
  function getRoom(id) {
    if (!ID.test(id)) return null;
    if (!rooms.has(id)) {
      if (rooms.size >= 16) return null;
      rooms.set(id, new ContestRoom2({
        id,
        folder: path4.join(folder, "rooms"),
        portraits,
        profileSources,
        vsPortraits,
        resolvePortrait: options.resolvePortrait,
        onChange: publish,
        port: () => port,
        accessKey,
        createConnection: options.createConnection || runtime.createConnection,
        createOverlay: options.createOverlay || runtime.createOverlay,
        offline: options.offline || process.env.TIKMNG_DISABLE_NETWORK === "1"
      }));
    }
    return rooms.get(id);
  }
  function file(res, file2, method = "GET") {
    fs4.stat(file2, (error, stat) => {
      if (error || !stat.isFile()) {
        res.writeHead(404);
        return res.end("Not found");
      }
      res.writeHead(200, {
        "Content-Type": mime[path4.extname(file2)] || "application/octet-stream",
        "Content-Length": stat.size,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy": csp
      });
      if (method === "HEAD") return res.end();
      fs4.createReadStream(file2).pipe(res);
    });
  }
  function stream(req, res, room, control, topOnly = false) {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", "Connection": "keep-alive", "X-Accel-Buffering": "no" });
    const snapshot = control ? room.snapshot() : room.publicSnapshot();
    res.write(": connected\n\n");
    res.write("data: " + JSON.stringify(snapshot) + "\n\n");
    const client = { res, control, signature: control ? "" : publicSignature(snapshot) };
    if (!subscribers.has(room.id)) subscribers.set(room.id, /* @__PURE__ */ new Set());
    subscribers.get(room.id).add(client);
    if (!control && !topOnly) {
      room.widgetClients++;
      room.changed();
    }
    const ping = setInterval(() => res.write(": ping\n\n"), 15e3);
    ping.unref?.();
    req.on("close", () => {
      clearInterval(ping);
      subscribers.get(room.id)?.delete(client);
      if (!control && !topOnly) {
        room.widgetClients = Math.max(0, room.widgetClients - 1);
        room.changed();
      }
    });
  }
  const server = http.createServer(async (req, res) => {
    try {
      if (closing) {
        res.writeHead(503);
        return res.end();
      }
      if (!["127.0.0.1:" + port, "localhost:" + port].includes(req.headers.host)) {
        res.writeHead(403);
        return res.end();
      }
      const url = new URL(req.url, "http://127.0.0.1:" + port), p = url.pathname;
      const origin = req.headers.origin;
      const localOrigins = ["http://127.0.0.1:" + port, "http://localhost:" + port];
      if (origin && !localOrigins.includes(origin) || req.headers["sec-fetch-site"] === "cross-site") {
        res.writeHead(403);
        return res.end();
      }
      if (req.method === "GET" && p === "/api/health") return json(res, 200, { app: "tikmng-profile-contest", protocol: 2, version: require_package().version, desktopPortraits: typeof options.profileSources?.render === "function", port, pid: process.pid });
      const upload = p.match(/^\/api\/sessions\/([a-f0-9-]{36})\/portrait\/([a-z0-9_.]{1,64})$/);
      if (upload) {
        if (req.method !== "POST") return json(res, 405, { error: "Yaln\u0131zca foto\u011Fraf y\xFCklenebilir." });
        const room = getRoom(upload[1]);
        if (!room) return json(res, 400, { error: "Ge\xE7ersiz oturum." });
        if (!/^image\/(png|jpeg|webp)(?:;|$)/.test(String(req.headers["content-type"]))) return json(res, 415, { error: "PNG, JPEG veya WebP foto\u011Fraf se\xE7." });
        if (Number(req.headers["content-length"]) > 5 * 1024 * 1024) {
          req.resume();
          return json(res, 413, { error: "Foto\u011Fraf en fazla 5 MB olabilir." });
        }
        const chunks = [];
        let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 5 * 1024 * 1024) return json(res, 413, { error: "Foto\u011Fraf en fazla 5 MB olabilir." });
          chunks.push(chunk);
        }
        const result = room.importPortrait(upload[2], Buffer.concat(chunks));
        return json(res, result.ok ? 200 : 400, { result, snapshot: room.snapshot() });
      }
      const api = p.match(/^\/api\/sessions\/([a-f0-9-]{36})\/(state|events|control-events|commands)$/);
      if (api) {
        const room = getRoom(api[1]);
        if (!room) return json(res, 400, { error: "Ge\xE7ersiz oturum veya oturum s\u0131n\u0131r\u0131." });
        const action = api[2];
        if (req.method === "GET" && action === "state") return json(res, 200, room.snapshot());
        if (req.method === "GET" && ["events", "control-events"].includes(action)) return stream(req, res, room, action === "control-events");
        if (req.method === "POST" && action === "commands") {
          if (!String(req.headers["content-type"]).startsWith("application/json")) return json(res, 415, { error: "JSON gerekli." });
          let body = "", size = 0;
          for await (const chunk of req) {
            size += chunk.length;
            if (size > 128 * 1024) return json(res, 413, { error: "\u0130stek \xE7ok b\xFCy\xFCk." });
            body += chunk;
          }
          let command;
          try {
            command = JSON.parse(body);
          } catch {
            return json(res, 400, { error: "Ge\xE7ersiz JSON." });
          }
          const result = room.command(command.action, command.args);
          return json(res, 200, { result, snapshot: room.snapshot() });
        }
        return json(res, 405, { error: "\u0130\u015Flem desteklenmiyor." });
      }
      if (!["GET", "HEAD"].includes(req.method)) {
        res.writeHead(405);
        return res.end();
      }
      if (p === "/tikmng/media/events") {
        const room = getRoom(url.searchParams.get("room") || "");
        if (!room) return json(res, 400, { error: "Ge\xE7ersiz oturum." });
        return stream(req, res, room, false, ["top", "bar"].includes(url.searchParams.get("view")));
      }
      if (p === "/tikmng/media/poll") {
        const room = getRoom(url.searchParams.get("room") || "");
        return room ? json(res, 200, room.publicSnapshot()) : json(res, 400, { error: "Ge\xE7ersiz oturum." });
      }
      if (p === "/widget-overlay.html" || /^\/tikmng\/media(?:\/[a-f0-9-]{36})?$/.test(p)) {
        const room = getRoom(url.searchParams.get("room") || "");
        if (!room) return json(res, 400, { error: "Ge\xE7ersiz oturum." });
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Content-Security-Policy": csp, "Referrer-Policy": "no-referrer" });
        const prefix = /^\/overlays\/[a-zA-Z0-9_-]+$/.test(req.headers["x-tikmng-overlay-base"] || "") ? req.headers["x-tikmng-overlay-base"] : "";
        return res.end(overlayHTML.replace("<head>", '<head><base href="' + prefix + '/">'));
      }
      if (p === "/tikmng/media/client.css") {
        res.writeHead(200, { "Content-Type": "text/css; charset=utf-8", "Cache-Control": "no-store" });
        return res.end(["styles.css", "frames.css", "winner.css", "gift-feedback.css", "widget.css", "frame-gallery.css", "animated-frames.css"].map((name) => fs4.readFileSync(path4.join(root, name), "utf8")).join("\n"));
      }
      if (p === "/tikmng/media/client.js") return file(res, path4.join(root, "widget-bundle.js"), req.method);
      const avatar = p.match(/^\/tikmng\/media\/file\/([a-f0-9-]{36})$/);
      if (avatar) {
        if (avatar[1] === WINNER_AUDIO_ID2) return file(res, path4.join(root, "assets/winner.ogg"), req.method);
        if (artwork.has(avatar[1])) return file(res, path4.join(root, "assets/frames", artwork.get(avatar[1]) + ".webp"), req.method);
        const target2 = portraits.file(avatar[1]);
        if (target2) return file(res, target2, req.method);
        res.writeHead(404);
        return res.end();
      }
      const gift2 = p.match(/^\/widget\/gift-assets\/(\d+)\.png$/);
      if (gift2) return file(res, path4.join(root, "assets/gifts", gift2[1] + ".png"), req.method);
      let target;
      try {
        target = path4.resolve(root, "." + decodeURIComponent(p));
      } catch {
        res.writeHead(400);
        return res.end();
      }
      const relative = path4.relative(root, target);
      if (relative.startsWith("..") || path4.isAbsolute(relative)) {
        res.writeHead(403);
        return res.end();
      }
      if (target === root || target === root + path4.sep) target = path4.join(root, "index.html");
      return file(res, target, req.method);
    } catch {
      if (!res.headersSent) json(res, 500, { error: "Yerel sunucu i\u015Flemi tamamlayamad\u0131." });
      else res.end();
    }
  });
  const tick2 = setInterval(() => {
    for (const room of rooms.values()) room.tick();
  }, 200);
  tick2.unref?.();
  async function listen() {
    while (true) {
      try {
        await new Promise((resolve, reject) => {
          server.once("error", reject);
          server.listen(port, "127.0.0.1", () => {
            server.removeListener("error", reject);
            resolve();
          });
        });
        break;
      } catch (error) {
        if (error.code === "EADDRINUSE" && port >= 44140 && port < 44160) port++;
        else throw error;
      }
    }
    port = server.address().port;
    const base = "http://127.0.0.1:" + port;
    if (options.record !== false) {
      fs4.writeFileSync(path4.join(project, "local-url.txt"), base);
      fs4.writeFileSync(path4.join(folder, "runtime.json"), JSON.stringify({ app: "tikmng-profile-contest", port, pid: process.pid, base }));
    }
    return base;
  }
  async function close() {
    if (closing) return;
    closing = true;
    clearInterval(tick2);
    profileSources.close();
    vsPortraits.close();
    for (const room of rooms.values()) room.close();
    for (const clients of subscribers.values()) for (const client of clients) client.res.end();
    portraits.close();
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
  return { listen, close, getRoom, server, get port() {
    return port;
  }, folder };
}
module.exports = { createHost };
if (require.main === module) {
  createHost().then(async (host) => {
    console.log("Local: " + await host.listen());
    for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => host.close().finally(() => process.exit(0)));
  }).catch(() => {
    console.error("Profil Yar\u0131\u015Fmas\u0131 sunucusu ba\u015Flat\u0131lamad\u0131.");
    process.exitCode = 1;
  });
}
