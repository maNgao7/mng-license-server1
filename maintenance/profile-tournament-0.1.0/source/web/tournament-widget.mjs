import confetti from './vendor/canvas-confetti-1.9.3.mjs';
import { followTournamentState } from './tournament-state-feed.mjs';
import { tournamentKoMatch, tournamentKoStyle } from './tournament-ko-style.mjs';
import { mountHolidayArt } from './tournament-holiday-art.mjs';
import { mountLoveArt } from './tournament-love-art.mjs';
import {ensureAskAtmosphere,renderAskHit} from './tournament-ask-art.mjs';
import { createSeatRemovalEffect } from './tournament-seat-effect.mjs';

const SIDES = ['left', 'right'];
const MIN_HD_SIZE = 512;
// Each glint is centred on an edge, with its long axis along the frame.
const SHIMMER_STOPS = [
  [28, 0, 0], [100, 64, 90], [60, 100, 0], [0, 32, 90],
  [74, 0, 0], [100, 26, 90], [30, 100, 0], [0, 72, 90],
];

export function mountTournamentWidget(doc = document, {
  streamUrl = './api/events?view=tournament',
  stateUrl = './api/state?view=tournament',
  connect = true,
  onRender,
} = {}) {
  const get = id => doc.getElementById(id);
  const stage = get('tournament-stage');
  const holiday = mountHolidayArt(stage);
  const love = mountLoveArt(stage);
  let askArt;
  const lobby = get('tournament-lobby');
  const connectionStatus = get('tournament-connection-status');
  const fight = get('tournament-fight');
  const champion = get('tournament-champion');
  const westernFinale = get('western-finale');
  const clock = get('fight-clock');
  const announcement = get('arena-announcement');
  const queue = get('arena-queue-faces');
  const joinNotices = get('arena-join-notices');
  const noticeTimers = new Map();
  const advancing = get('arena-advancing-faces');
  const voterLayers = new Map(SIDES.map(side => [side, get(`fighter-${side}`).querySelector('.arena-voter-layer')]));
  const eggVolley = fight.querySelector('.ko-egg-volley');
  const heartburst = fight.querySelector('.ko-heartburst');
  const portraits = new Map();
  for (const badge of fight.querySelectorAll('.shield-badge')) {
    const crest = doc.createElementNS('http://www.w3.org/2000/svg', 'svg');
    crest.setAttribute('class', 'shield-crest');
    const use = doc.createElementNS('http://www.w3.org/2000/svg', 'use');
    use.setAttribute('href', '#arena-shield');
    crest.append(use);
    badge.prepend(crest);
  }
  const activeFx = new Map();
  const readyAssets = new Map();
  const motion = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let closed = false;
  let previous;
  const lobbyCards = new Map();
  const lobbyRemoval = createSeatRemovalEffect(renderLobby);
  let queueKey;
  let previousQueue;
  let queueRevision;
  let advancingKey;
  let burst;
  let matchKey;
  let lastImpactId = 0;
  let shimmerStep = 0;

  function text(id, value) {
    const node = get(id);
    const content = String(value ?? '');
    if (node.textContent !== content) node.textContent = content;
  }

  function decodePortrait(source) {
    const cached = readyAssets.get(source);
    if (cached && (!cached.retryAt || performance.now() < cached.retryAt)) return cached;
    const image = new Image();
    image.fetchPriority = 'high';
    const asset = { image };
    image.src = source;
    const decoding = typeof image.decode === 'function' ? image.decode() : new Promise((resolve, reject) => {
      if (image.complete && image.naturalWidth) resolve();
      else { image.onload = resolve; image.onerror = reject; }
    });
    asset.ready = decoding.then(() => {
      asset.decoded = true;
    }, () => {
      asset.retryAt = performance.now() + 1200;
    });
    readyAssets.set(source, asset);
    if (readyAssets.size > 48) readyAssets.delete(readyAssets.keys().next().value);
    return asset;
  }

  function portrait(id, fallbackId, profile) {
    const image = get(id);
    const fallback = get(fallbackId);
    const username = profile?.username || '';
    const identity = profile?.avatarIdentity || '';
    // The relay can publish a new file before its size metadata catches up.
    // Use the decoded image dimensions as the final authority.
    const source = profile?.avatarUrl || '';
    const alternate = profile?.avatarFallbackUrl || '';
    const previousPhoto = portraits.get(id);
    if (previousPhoto?.username === username && previousPhoto.identity === identity
      && previousPhoto.source === source && previousPhoto.alternate === alternate
      && (!previousPhoto.retryAt || performance.now() < previousPhoto.retryAt)) return;
    const samePlayer = previousPhoto?.username === username;
    clearTimeout(previousPhoto?.retryTimer);
    const samePhoto = samePlayer && previousPhoto.identity === identity;
    const sameSource = samePhoto && previousPhoto.source === source && previousPhoto.alternate === alternate;
    const pending = { username, identity, source, alternate, shownSize: samePhoto ? previousPhoto.shownSize : 0,
      retries: sameSource ? previousPhoto.retries : 0 };
    portraits.set(id, pending);
    if (!samePlayer) {
      image.hidden = true;
      image.removeAttribute('src');
      delete image.dataset.hd;
    }
    fallback.hidden = !image.hidden;
    fallback.textContent = '';
    const immediate = alternate || source;
    if (!samePlayer && immediate) {
      image.src = immediate;
      image.hidden = false;
      fallback.hidden = true;
    }
    function load(url, primary) {
      if (!url || image.getAttribute('src') === url) return;
      const asset = decodePortrait(url);
      function show() {
        if (closed || portraits.get(id) !== pending) return;
        if (!asset.decoded) {
          pending.retryAt = Math.min(pending.retryAt ?? Infinity, asset.retryAt);
          if (!pending.retryTimer && pending.retries < 3) {
            pending.retryTimer = setTimeout(() => {
              if (closed || portraits.get(id) !== pending) return;
              pending.retries++;
              portrait(id, fallbackId, profile);
            }, 1300 + pending.retries * 500);
          }
          return;
        }
        const size = Math.min(asset.image.naturalWidth, asset.image.naturalHeight);
        const hd = size >= MIN_HD_SIZE;
        if (!image.hidden && (pending.shownSize > size || (!primary && pending.shownSize === size))) return;
        pending.shownSize = size;
        image.dataset.hd = String(hd);
        image.src = url;
        image.hidden = false;
        fallback.hidden = true;
      }
      if (asset.decoded) show();
      else void asset.ready.then(show);
    }
    if (source !== alternate) load(alternate, false);
    load(source, true);
  }

  function setPlayer(side, state) {
    const match = state.currentMatch;
    const profile = match[side];
    const node = get(`fighter-${side}`);
    const combo = match.combo?.[side];
    const comboLabel = get(`fighter-${side}-combo`);
    portrait(`fighter-${side}-avatar`, `fighter-${side}-fallback`, profile);
    comboLabel.hidden = !combo?.active || state.phase !== 'fighting';
    if (!comboLabel.hidden) {
      const count = `×${combo.count}`;
      if (comboLabel.textContent !== count) comboLabel.textContent = count;
      comboLabel.setAttribute('aria-label', `Kombo ${combo.count}, oy başına ${combo.damage || 5} hasar`);
    }
    node.toggleAttribute('data-combo', !comboLabel.hidden);
    const shieldOn = state.phase === 'shield' && state.shield?.side === side;
    node.toggleAttribute('data-shield', shieldOn);
    if (shieldOn) {
      const seconds = Math.max(1, Math.ceil(state.shield.remainingMs / 1000));
      const timer = node.querySelector('.shield-badge b');
      if (timer.textContent !== String(seconds)) timer.textContent = seconds;
    }
    if (state.phase === 'ko') {
      node.dataset.result = !match.winner ? 'draw' : match.winner.username === profile?.username ? 'winner' : 'loser';
    } else {
      delete node.dataset.result;
    }
  }

  function face(profile, cls, position) {
    const node = doc.createElement('span');
    node.className = cls;
    node.textContent = String(position + 1);
    if (profile.avatarUrl || profile.avatarFallbackUrl) {
      const img = doc.createElement('img');
      img.alt = '';
      img.decoding = 'async';
      const {avatarUrl, avatarFallbackUrl} = profile;
      img.src = avatarFallbackUrl || avatarUrl;
      if (avatarFallbackUrl && avatarUrl && avatarUrl !== avatarFallbackUrl) {
        const original = new Image();
        original.src = avatarUrl;
        void original.decode().then(() => { img.src = avatarUrl; }, () => {});
      }
      img.addEventListener('error', () => { img.hidden = true; });
      img.addEventListener('load', () => { img.hidden = false; });
      node.append(img);
    }
    return node;
  }

  function renderLobby(state) {
    const entrants = state.entrants || [];
    const capacity = state.capacity || 16;
    const slots = get('tournament-slots');
    const visibleSlots = Math.min(32, capacity);
    const firstVisible = Math.max(0, Math.min(capacity - visibleSlots,
      Math.ceil((Math.min(capacity, entrants.length + 1) - visibleSlots) / 8) * 8));
    const preferred = new Map();
    const cards = Array.from({ length: Math.min(visibleSlots, capacity - firstVisible) }, (_, offset) => {
        const index = firstVisible + offset;
        const profile = entrants[index]?.profile;
        const next = !profile && index === entrants.length;
        const signature = JSON.stringify([profile?.username, profile?.avatarUrl, profile?.avatarFallbackUrl, next]);
        const existing = lobbyCards.get(index);
        if (existing?.signature === signature) {
          preferred.set(index, existing);
          return existing.card;
        }
        const card = doc.createElement('div');
        card.setAttribute('role', 'listitem');
        card.className = profile ? 'lobby-slot has-entrant' : 'lobby-slot';
        if (next) card.dataset.next = '';
        card.setAttribute('aria-label', profile ? `Dolu sıra ${index + 1}` : `Boş sıra ${index + 1}`);
        if (profile) {
          const slotFace = face(profile, 'lobby-face', index);
          const label = doc.createElement('span');
          label.className = 'lobby-seat-index';
          label.textContent = String(index + 1).padStart(2, '0');
          card.append(slotFace, label);
        } else {
          const label = doc.createElement('span');
          label.className = 'lobby-number';
          label.textContent = String(index + 1).padStart(2, '0');
          card.append(label);
        }
        preferred.set(index, { signature, card, username: profile?.username });
        return card;
    });
    slots.dataset.few = String(capacity <= 8);
    const retained = new Set(cards);
    for (const card of Array.from(slots.children)) if (!retained.has(card)) card.remove();
    cards.forEach((card, position) => {
      const following = slots.children[position];
      if (following !== card) slots.insertBefore(card, following || null);
    });
    lobbyCards.clear();
    for (const [index, entry] of preferred) lobbyCards.set(index, entry);
    text('tournament-lobby-status', `${entrants.length} / ${capacity}`);
  }

  function renderQueue(state) {
    const waiting = state.nextEntrants || [];
    const round = state.rounds?.[state.roundIndex];
    const pendingMatches = round?.matches?.slice((state.matchIndex ?? -1) + 1) || [];
    const matches = pendingMatches.slice(0, 2).map(match => [match.left, match.right].filter(Boolean)).filter(pair => pair.length);
    const everyone = pendingMatches.length ? matches.flat() : waiting.slice(0, 5);
    const key = JSON.stringify([pendingMatches.length, everyone.map(profile => [profile.username, profile.avatarUrl, profile.avatarFallbackUrl])]);
    text('arena-queue-count', pendingMatches.length ? `SIRADA ${pendingMatches.length} MAÇ` : `SIRADA ${waiting.length}`);
    if (key !== queueKey) {
      const faces = pendingMatches.length ? matches.map((pair, index) => {
        const group = doc.createElement('span');
        group.className = 'arena-queue-pair';
        group.setAttribute('aria-label', `Sıradaki ${index + 1}. maç`);
        const vs = doc.createElement('b');
        vs.textContent = 'VS';
        group.append(face(pair[0], 'queue-face', index * 2));
        if (pair[1]) group.append(vs, face(pair[1], 'queue-face', index * 2 + 1));
        return group;
      }) : everyone.map((profile, index) => face(profile, 'queue-face', index));
      if (pendingMatches.length > matches.length) {
        const more = doc.createElement('span');
        more.className = 'arena-queue-more';
        more.textContent = '+' + (pendingMatches.length - matches.length);
        faces.push(more);
      }
      queue.replaceChildren(...faces);
      queueKey = key;
    }
    const qualified = state.advancing || [];
    get('arena-advancing').hidden = !qualified.length;
    text('arena-advancing-label', `ÜST TURA ÇIKANLAR ${qualified.length}`);
    const latest = qualified.slice(-8);
    const nextKey = JSON.stringify(latest.map(profile => [profile.username, profile.avatarUrl, profile.avatarFallbackUrl]));
    if (nextKey !== advancingKey) {
      advancing.replaceChildren(...latest.map((profile, index) => face(profile, 'queue-face', index)));
      advancingKey = nextKey;
    }
    for (const side of SIDES) {
      const profile = pendingMatches[0]?.[side];
      if (profile?.avatarUrl) decodePortrait(profile.avatarUrl);
      if (profile?.avatarFallbackUrl) decodePortrait(profile.avatarFallbackUrl);
    }
  }

  function removeNotice(node) {
    clearTimeout(noticeTimers.get(node));
    noticeTimers.delete(node);
    node.remove();
  }

  function trackNextEntrants(state, isFight) {
    if (!isFight) {
      previousQueue = undefined;
      queueRevision = undefined;
      for (const node of noticeTimers.keys()) removeNotice(node);
      return;
    }
    if (state.revision != null && queueRevision != null && state.revision <= queueRevision) return;
    const current = new Set((state.nextEntrants || []).map(profile => profile.username));
    const remaining = (state.bracketCount || state.entrants?.length || state.capacity) - (state.eliminated?.length || 0);
    if (previousQueue && remaining <= 6) {
      for (const key of current) {
        if (previousQueue.has(key)) continue;
        if (noticeTimers.size === 3) removeNotice(joinNotices.firstElementChild);
        const notice = doc.createElement('span');
        notice.textContent = 'Sıraya katıldı';
        joinNotices.append(notice);
        noticeTimers.set(notice, setTimeout(() => removeNotice(notice), 1600));
      }
    }
    previousQueue = current;
    queueRevision = state.revision;
  }

  function animate(node, frames, duration, easing = 'ease-out') {
    activeFx.get(node)?.cancel();
    const effect = node.animate(frames, { duration, easing });
    activeFx.set(node, effect);
    effect.onfinish = () => { if (activeFx.get(node) === effect) activeFx.delete(node); };
  }

  function clearVoterBubbles() {
    for (const layer of voterLayers.values()) layer.replaceChildren();
  }

  function voterBubble(side, profile) {
    const layer = voterLayers.get(side);
    if (!layer || !profile?.avatarUrl) return;
    const badge = doc.createElement('span');
    const number = doc.createElement('b');
    number.textContent = side === 'left' ? '1' : '2';
    badge.className = 'arena-voter-bubble t-' + side;
    if (layer.childElementCount >= 3) layer.firstElementChild.remove();
    const occupied = new Set([...layer.children].map(item => Number(item.dataset.slot)));
    const slots = [0, 1, 2, 3, 4, 5].filter(slot => !occupied.has(slot));
    const slot = slots[Math.floor(Math.random() * slots.length)];
    badge.dataset.slot = String(slot);
    badge.style.left = `${[18, 49, 79][slot % 3] + (Math.random() - .5) * 8}%`;
    badge.style.top = `${(slot < 3 ? 38 : 70) + (Math.random() - .5) * 14}%`;
    const image = doc.createElement('img');
    image.alt = '';
    image.decoding = 'async';
    image.addEventListener('error', () => badge.remove(), { once: true });
    image.src = profile.avatarUrl;
    badge.append(image, number);
    badge.addEventListener('animationend', () => badge.remove(), { once: true });
    layer.append(badge);
  }

  function voteContact(attackerSide, target, flash, damage, amount, strong, options = {}) {
    flash.dataset.kind = strong ? 'vote-combo' : 'vote-hit';
    damage.dataset.kind = options.damageKind || 'vote-hit';
    damage.textContent = options.label || ('−' + amount);
    if (!motion) {
      animate(damage, [{ opacity: 1 }, { opacity: 1, offset: .7 }, { opacity: 0 }], 220, 'linear');
      return;
    }

    const direction = attackerSide === 'left' ? 1 : -1;
    const attackerFighter = get(`fighter-${attackerSide}`);
    const attacker = attackerFighter.querySelector('.fighter-photo');
    const defender = target.querySelector('.fighter-photo');
    const width = attacker.offsetWidth;
    const gap = Math.abs(target.offsetLeft - attackerFighter.offsetLeft) - width;
    const stretch = strong ? 1.18 : 1.11;
    const overlap = width * (strong ? .05 : .025);
    const reach = Math.max(0, gap - width * (stretch - 1) / 2 + overlap);
    const recoilDistance = strong ? 3.9 : 3.2;
    const recoilAngle = strong ? 5.5 : 4;
    const hitDuration = 220;
    const contact = .27;
    const damageDuration = 470;
    const previousLunge = activeFx.get(attacker);
    const elapsed = Number(previousLunge?.currentTime);
    // A rapid repeat in the same direction advances the current wind-up.
    const resumeAt = previousLunge?.id === 'vote-lunge' && elapsed < contact * hitDuration ? elapsed : 0;

    animate(attacker, [
      { transform: 'none' },
      { transform: `translateX(${-direction * 1.65}cqw) rotate(${-direction * 3}deg) scale(.97,1.04)`, offset: .10, easing: 'ease-in' },
      { transform: `translate(${direction * reach}px,-.55cqw) scale(${stretch},.96)`, offset: contact },
      { transform: `translateX(${direction * reach * .92}px) rotate(${direction * 2}deg) scale(1.07,.97)`, offset: .36, easing: 'cubic-bezier(.16,.82,.3,1)' },
      { transform: `translateX(${-direction * .55}cqw) rotate(${-direction * 1}deg)`, offset: .78, easing: 'ease-out' },
      { transform: 'none' },
    ], hitDuration, 'linear');
    activeFx.get(attacker).id = 'vote-lunge';
    animate(defender, [
      { transform: 'none' },
      { transform: 'none', offset: contact, easing: 'ease-out' },
      { transform: `translate(${direction * recoilDistance}cqw,.45cqw) rotate(${direction * recoilAngle}deg) scale(.96,1.035)`, offset: .39, easing: 'ease-out' },
      { transform: `translateX(${-direction * .45}cqw) rotate(${-direction * 1.2}deg)`, offset: .65 },
      { transform: 'none', offset: .8 },
      { transform: 'none' },
    ], hitDuration, 'linear');
    animate(flash, [
      { opacity: 0 },
      { opacity: 0, offset: contact - .02 },
      { opacity: strong ? 1 : .86, offset: contact + .025, easing: 'ease-out' },
      { opacity: 0, offset: .75 },
      { opacity: 0 },
    ], hitDuration, 'linear');
    animate(damage, [
      { opacity: 0, transform: 'translateY(.65cqw) scale(.8)' },
      { opacity: 0, transform: 'translateY(.65cqw) scale(.8)', offset: contact * hitDuration / damageDuration },
      { opacity: 1, transform: 'translateY(0) scale(1.19)', offset: .21, easing: 'ease-out' },
      { opacity: 1, transform: 'translateY(-1.5cqw) scale(1)', offset: .61 },
      { opacity: 0, transform: 'translateY(-3.1cqw) scale(.95)' },
    ], damageDuration, 'linear');
    if (resumeAt > 0) {
      for (const node of [attacker, defender, flash, damage]) activeFx.get(node).currentTime = resumeAt;
    }
  }

  function matchEntrance() {
    if (!motion) return;
    for (const side of SIDES) {
      const direction = side === 'left' ? -1 : 1;
      animate(get(`fighter-${side}`), [
        { transform: `translateX(${direction * 76}%) rotate(${direction * 14}deg) scale(.8)`, opacity: 0 },
        { transform: `translateX(${direction * -25}%) rotate(${direction * -6}deg) scale(1.04)`, opacity: 1, offset: .49 },
        { transform: `translateX(${direction * -28}%) rotate(${direction * -3}deg) scale(1.025,.97)`, offset: .57 },
        { transform: `translateX(${direction * 5}%) rotate(${direction * 3}deg)`, offset: .76 },
        { transform: 'none', opacity: 1 },
      ], 570);
    }
    animate(get('arena-entry-spark'), [
      { opacity: 0, scale: .1 }, { opacity: 0, scale: .25, offset: .45 },
      { opacity: 1, scale: 1, offset: .58 }, { opacity: 0, scale: 1.8 },
    ], 555);
  }

  function shimmer(attacker, target) {
    if (!motion) return;
    const green = attacker.querySelector('.fighter-shimmer');
    const red = target.querySelector('.fighter-shimmer');
    green.dataset.role = 'attacker';
    red.dataset.role = 'target';
    // A burst of inputs shares the fade already on screen.
    if (activeFx.get(green)?.playState === 'running') return;
    for (const [node, offset] of [[green, 0], [red, 2]]) {
      const [x, y, angle] = SHIMMER_STOPS[(shimmerStep + offset) % SHIMMER_STOPS.length];
      node.style.left = x + '%';
      node.style.top = y + '%';
      node.style.rotate = angle + 'deg';
      animate(node, [{ opacity: 0 }, { opacity: .54, offset: .35 }, { opacity: 0 }], 650, 'ease-in-out');
    }
    shimmerStep = (shimmerStep + 1) % SHIMMER_STOPS.length;
  }

  function impactEffect(impact) {
    if (!['vote', 'bar'].includes(impact.source) || !SIDES.includes(impact.side)) return;
    const side = impact.attacker || (impact.side === 'left' ? 'right' : 'left');
    if (!SIDES.includes(side)) return;
    const target = get(`fighter-${impact.side}`);
    const flash = target.querySelector('.fighter-impact');
    const damage = get(`fighter-${impact.side}-damage`);
    if (impact.amount > 0 && impact.kind !== 'blocked') {
      shimmer(get(`fighter-${side}`), target);
      if (fight.dataset.phase !== 'ko') {
        if (impact.source === 'vote') voterBubble(side, impact.voter);
        voteContact(side, target, flash, damage, impact.amount, impact.kind === 'combo');
        return;
      }
    } else if (impact.kind !== 'blocked') return;
    flash.dataset.kind = impact.kind;
    damage.dataset.kind = impact.kind;
    damage.textContent = impact.kind === 'blocked' ? 'KALKAN' : '−' + impact.amount;
    if (motion) animate(flash, [{ opacity: 0 }, { opacity: .29, offset: .37 }, { opacity: 0 }], 410);
    animate(damage, [
      { opacity: 0, transform: 'translate(-50%, 10%) scale(.65)' },
      { opacity: 1, transform: 'translate(-50%, 0) scale(1.15)', offset: .19 },
      { opacity: 1, offset: .57 },
      { opacity: 0, transform: 'translate(-50%, -115%) scale(.9)' },
    ], motion ? 720 : 150);
  }

  function celebrate() {
    if (!motion) return;
    burst ||= confetti.create(get('champion-confetti'), { resize: true, useWorker: false });
    void burst({ particleCount: 72, spread: 84, startVelocity: 27, origin: { x: .5, y: .52 },
      colors: ['#49e6ff', '#ff6d94', '#ffd46b'] });
  }

  function startKo(state) {
    const style = state.lastKO?.reason === 'inactive-draw' ? 'draw' : tournamentKoStyle(state);
    fight.dataset.koStyle = style;
    const match = state.currentMatch;
    const losingSide = match.winner?.username === match.left?.username ? 'right' : 'left';
    fight.dataset.losingSide = losingSide;
    for (const side of SIDES) activeFx.get(get(`fighter-${side}`))?.cancel();
    if (style === 'santa') {
      holiday.playFinal({ winnerAvatar: get(`fighter-${losingSide === 'left' ? 'right' : 'left'}-avatar`).getAttribute('src')
        || match.winner?.avatarFallbackUrl || match.winner?.avatarUrl, winnerSide: losingSide === 'left' ? 'right' : 'left' });
      return;
    }
    if (style === 'duel') {
      westernFinale.hidden = false;
      return;
    }
    if (style === 'draw') return;
    if (style === 'eggs') {
      const targets = [[22,37],[62,60],[47,27],[77,48],[35,58],[58,77],
        [23,74],[73,30],[49,52],[39,42],[70,68]];
      eggVolley.replaceChildren(...targets.map(([x, y], index) => {
        const spot = doc.createElement('span');
        spot.className = 'ko-egg-spot';
        spot.style.left = x + '%';
        spot.style.top = y + '%';
        spot.style.setProperty('--egg-delay', `${150 + 90 * index}ms`);
        spot.style.setProperty('--egg-turn', `${index * 94}deg`);
        spot.append(doc.createElement('i'), doc.createElement('b'));
        return spot;
      }));
      return;
    }
    if (style === 'heart') {
      heartburst.hidden = false;
      heartburst.dataset.active = 'true';
      return;
    }
    if (style === 'mouth') return;
    const photo = get(`fighter-${losingSide}`).querySelector('.fighter-photo');
    const original = photo.querySelector('img');
    const shards = doc.createElement('div');
    shards.className = 'ko-shards';
    shards.setAttribute('aria-hidden', 'true');
    const fragmentCount = style === 'claw' ? 8 : 3;
    for (let index = 0; index < fragmentCount; index++) {
      const piece = doc.createElement('i');
      piece.className = 'ko-shard';
      if (!original.hidden && original.currentSrc) {
        const image = doc.createElement('img');
        image.alt = '';
        image.src = original.currentSrc;
        piece.append(image);
      }
      shards.append(piece);
    }
    photo.append(shards);
  }

  function resetKo() {
    holiday.resetFinal();
    if (!fight.dataset.koStyle) return;
    delete fight.dataset.koStyle;
    delete fight.dataset.losingSide;
    westernFinale.hidden = true;
    fight.querySelectorAll('.ko-shards').forEach(node => node.remove());
    eggVolley.replaceChildren();
    for (const overlay of [heartburst]) {
      if (overlay) {
        overlay.hidden = true;
        delete overlay.dataset.active;
      }
    }
  }

  function render(state) {
    if (closed || !state) return;
    if (state.phase === 'ko') state = { ...state, currentMatch: tournamentKoMatch(state) };
    if (previous?.paused !== state.paused) {
      for (const effect of activeFx.values()) state.paused ? effect.pause() : effect.play();
    }
    const { currentMatch: match, phase } = state;
    stage.toggleAttribute('data-join-closed', state.chatJoinOpen === false);
    const koChampion = phase === 'ko' && state.lastKO?.champion;
    // Keep the entire KO scene visible until the engine enters champion.
    // A champion already attached to the KO must not bypass the finale.
    const championProfile = phase === 'champion' && state.champion;
    const isFight = !championProfile && Boolean(match) && ['countdown', 'fighting', 'shield', 'ko'].includes(phase);
    trackNextEntrants(state, isFight);
    lobby.hidden = isFight || Boolean(championProfile);
    fight.hidden = !isFight;
    champion.hidden = !championProfile;
    holiday.setEnabled(state.holidayMode === true, isFight ? fight : championProfile ? champion : lobby);
    love.setEnabled(state.loveMode === true && state.holidayMode !== true, isFight ? fight : championProfile ? champion : lobby);
    stage.classList.toggle('ask-mode',state.askMode===true);
    if(state.askMode===true)askArt=ensureAskAtmosphere(isFight?fight:championProfile?champion:lobby,true);
    else{askArt?.destroy();askArt=undefined;}
    stage.toggleAttribute('data-paused', Boolean(state.paused) && isFight);

    connectionStatus.hidden = true;
    if (!lobby.hidden) lobbyRemoval.update(state, event => {
      if (event.queue !== 'current') return null;
      for (const {username,card} of lobbyCards.values()) {
        if (username === event.profile.username) return card;
      }
      return null;
    });
    else lobbyRemoval.destroy();
    if (championProfile) {
      portrait('champion-avatar', 'champion-fallback', championProfile);
      if (phase !== previous?.phase) celebrate();
    }

    if (isFight) {
      const elapsed = (state.eliminated || []).length;
      const routeSize = state.bracketCount || state.entrants?.length || state.capacity || 16;
      const nextMatchKey = state.roundIndex + ':' + match.id + ':' + match.startsAt;
      const newMatch = nextMatchKey !== matchKey;
      fight.dataset.phase = phase;
      for (const side of SIDES) setPlayer(side, state);
      const koChanged = phase === 'ko' && (previous?.phase !== 'ko' || nextMatchKey !== matchKey
        || state.lastKO?.at !== previous?.lastKO?.at || state.lastKO?.style !== previous?.lastKO?.style);
      if (koChanged) {
        for (const side of SIDES) activeFx.get(get(`fighter-${side}`).querySelector('.fighter-photo'))?.cancel();
        resetKo();
        clearVoterBubbles();
        startKo(state);
      } else if (phase !== 'ko') resetKo();
      if (fight.dataset.koStyle === 'duel') {
        for (const side of SIDES) portrait(`western-${side}-avatar`, `western-${side}-fallback`, match[side]);
        portrait('western-champion-avatar', 'western-champion-fallback', match.winner);
      }
      if (fight.dataset.koStyle === 'santa') {
        const winnerSide = fight.dataset.losingSide === 'left' ? 'right' : 'left';
        holiday.updateWinner(get(`fighter-${winnerSide}-avatar`).getAttribute('src') ||
          match.winner?.avatarFallbackUrl || match.winner?.avatarUrl);
      }
      text('tournament-round', state.roundTitle || '');
      const matchesLeft = state.matchesLeft ?? routeSize - 1 - elapsed;
      text('tournament-alive', `${routeSize - elapsed} KİŞİ • ${matchesLeft} MAÇ KALDI`);
      const isFinal = matchesLeft <= 1 && state.roundTitle === 'BÜYÜK FİNAL';
      fight.toggleAttribute('data-final', isFinal);
      text('countdown-title', isFinal ? 'FİNAL KAPIŞMASI' : 'SIRADAKİ MAÇ');
      const seconds = match.clockSeconds ?? Math.ceil((match.remainingMs || 0) / 1000);
      const countdown = Math.max(1, Math.ceil((match.countdownRemainingMs || 0) / 1000));
      text('fight-clock', phase === 'ko' ? 'KO' : String(seconds).padStart(2, '0'));
      clock.toggleAttribute('data-urgent', seconds <= 10 && phase === 'fighting');
      clock.removeAttribute('data-closing');
      clock.toggleAttribute('data-clock-paused', Boolean(state.paused));
      get('fight-countdown').hidden = phase !== 'countdown';
      text('countdown-count', countdown);
      if (phase === 'countdown' && !state.paused && nextMatchKey !== matchKey && previous) matchEntrance();
      const started = phase === 'fighting' && previous?.phase === 'countdown' && matchKey === nextMatchKey;
      const newKo = phase === 'ko' && previous?.phase !== 'ko';
      if (started || newKo) {
        announcement.hidden = false;
        announcement.textContent = started ? 'DÖVÜŞ!' : 'K.O.!';
        announcement.dataset.kind = started ? 'start' : 'ko';
        animate(announcement, [{ opacity: 0, scale: 1.9 }, { opacity: 1, scale: 1, offset: .19 },
          { opacity: 1, scale: 1, offset: .64 }, { opacity: 0, scale: .9 }], motion ? (newKo ? 420 : 780) : 210);
      } else if (phase !== 'fighting' && phase !== 'ko') {
        announcement.hidden = true;
      }
      if (motion && phase === 'countdown' && !state.paused &&
          (nextMatchKey !== matchKey || Math.ceil((previous?.currentMatch?.countdownRemainingMs || 0) / 1000) !== countdown)) {
        animate(get('countdown-count'), [{ opacity: 0, scale: 1.6 }, { opacity: 1, scale: 1, offset: .25 },
          { opacity: 1, scale: .93 }], 510);
      }
      get('ko-screen').hidden = phase !== 'ko';
      fight.toggleAttribute('data-no-crown', phase === 'ko' && Boolean(state.lastKO?.final) &&
        !(koChampion && koChampion.username === match.winner?.username));
      if (phase === 'ko') {
        const winningPhoto = get('fighter-left').dataset.result === 'winner' ? 1 : 2;
        text('ko-winner', match.winner ? `Fotoğraf ${winningPhoto} kazandı!` : 'BERABERE');
        text('ko-loser', match.winner ? '' : 'İki oyuncu da elendi');
        get('ko-loser').hidden = Boolean(match.winner);
      }
      if (newMatch) {
        clearVoterBubbles();
        for (const node of fight.querySelectorAll('.fighter-shimmer')) {
          activeFx.get(node)?.cancel();
          activeFx.delete(node);
        }
        lastImpactId = 0;
      }
      const impact = match.impact;
      if (Number.isSafeInteger(impact?.id) && impact.id > lastImpactId) {
        lastImpactId = impact.id;
        if (!newMatch && !state.paused && phase !== 'countdown') {
          impactEffect(impact);
          if(state.askMode===true)renderAskHit(fight,{side:impact.side,strength:Math.max(1,Number(impact.amount)||1)});
        }
      }
      renderQueue(state);
      const status = get('arena-status');
      status.hidden = phase !== 'shield';
      text('arena-status', 'SON ŞANS KALKANI');
      matchKey = nextMatchKey;
    } else {
      if (matchKey) {
        clearVoterBubbles();
      }
      resetKo();
      matchKey = undefined;
    }
    previous = state;
    onRender?.(state);
  }

  stage.hidden = false;
  if (connect) connectionStatus.hidden = false;
  const stopFeed = connect ? followTournamentState({ streamUrl, stateUrl, render, window: doc.defaultView }) : null;
  return { render, destroy() {
    closed = true;
    stopFeed?.();
    holiday.destroy();
    love.destroy();
    askArt?.destroy();
    burst?.reset();
    lobbyRemoval.destroy();
    for (const node of noticeTimers.keys()) removeNotice(node);
    clearVoterBubbles();
    for (const effect of activeFx.values()) effect.cancel();
    activeFx.clear();
    readyAssets.clear();
    for (const photo of portraits.values()) clearTimeout(photo.retryTimer);
  } };
}
