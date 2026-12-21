function initials(profile, fallback) {
  const label = String(profile?.nickname || profile?.username || fallback).trim();
  return [...label][0]?.toLocaleUpperCase('tr-TR') || fallback;
}

function formatTime(ms) {
  const seconds = Math.ceil(Math.max(0, ms) / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

const winnerRevealMs = 3000;
let victoryArtId = 0;

function victoryArt() {
  const id = `duel-victory-${++victoryArtId}`;
  const wing = mirrored => `<g transform="${mirrored ? 'translate(448 113) scale(-1 1)' : 'translate(352 113)'}">
    <g class="winner-wing">
      <g class="wing-flight">
        <use href="#${id}-feathers"/>
        <use href="#${id}-veins"/>
      </g>
      <use href="#${id}-filigree"/>
    </g>
  </g>`;
  const sparks = [
    [75, 106], [104, 65], [129, 141], [166, 37], [181, 168], [216, 78], [228, 188],
    [262, 28], [281, 145], [308, 60], [492, 60], [519, 145], [538, 28], [572, 188],
    [584, 78], [619, 168], [634, 37], [671, 141], [696, 65], [725, 106],
  ].map(([x, y], index) => `<g transform="translate(${x} ${y}) scale(${[.56, .8, .65, 1][index % 4]})">
    <use class="winner-spark" href="#${id}-spark"
      data-drift-x="${Math.round((x - 400) * .13)}" data-drift-y="${Math.round((y - 111) * .18)}" data-spark-delay="${index % 5 * 65}"/>
  </g>`).join('');

  return `<svg class="winner-art" viewBox="0 0 800 240" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="${id}-metal" gradientUnits="userSpaceOnUse" x1="-248" y1="-73" x2="-13" y2="43">
        <stop stop-color="#fff4bf"/><stop offset=".25" stop-color="#eaaa49"/>
        <stop offset=".46" stop-color="#80400f"/><stop offset=".61" stop-color="#f5ca71"/>
        <stop offset=".8" stop-color="#b77324"/><stop offset="1" stop-color="#4d1e0b"/>
      </linearGradient>
      <linearGradient id="${id}-rim" x2=".85" y2="1">
        <stop stop-color="#fff7c8"/><stop offset=".42" stop-color="#f2be60"/>
        <stop offset="1" stop-color="#8f4b1e"/>
      </linearGradient>
      <radialGradient id="${id}-rays" gradientUnits="userSpaceOnUse" cx="400" cy="111" r="332">
        <stop stop-color="#fff6be" stop-opacity=".88"/>
        <stop offset=".45" stop-color="#f0ac49" stop-opacity=".37"/>
        <stop offset="1" stop-color="#f0ac49" stop-opacity="0"/>
      </radialGradient>
      <g id="${id}-feathers" fill="url(#${id}-metal)" stroke="url(#${id}-rim)" stroke-width="1.25" stroke-linejoin="round">
        <path d="M-5 9C-78-12-148-46-259-83c41 49 98 66 184 86Z"/>
        <path d="M-8 13C-88 4-162-34-247-55c45 42 106 61 171 66Z"/>
        <path d="M-11 18C-94 19-176-19-234-31c38 35 91 51 160 52Z"/>
        <path d="M-14 24C-98 31-171 2-214-5c35 31 81 41 140 35Z"/>
        <path d="M-17 28C-96 44-152 23-192 17c27 28 71 36 125 22Z"/>
        <path d="M-19 32C-89 55-129 42-166 39c26 23 63 25 107 9Z"/>
        <path d="M-19 37C-65 59-99 56-137 56c29 19 57 13 88-3Z"/>
        <path d="M-18 41C-50 63-75 68-106 70c23 13 49 6 71-12Z"/>
      </g>
      <path id="${id}-veins" d="M-242-72c45 33 110 50 152 68m-141-44c47 28 96 43 136 51m-124-26c32 20 78 35 111 38m-90-13c25 15 56 20 81 23m-60-1 48 12m-22 9 27 3m-2 12 25-3m4 15 23-6" fill="none" stroke="#fff0b2" stroke-opacity=".7" stroke-width="1" stroke-linecap="round"/>
      <g id="${id}-filigree">
        <path d="M2 12C-32-28-83-35-124-41c26 18 49 29 73 38C-82-7-111-9-140-16c19 17 53 31 82 33-16 6-37 11-57 12 29 12 65 9 88-3 10 1 17 3 25 7Z"
          fill="#412218" stroke="url(#${id}-rim)" stroke-width="1.5"/>
        <path d="M-126-34C-79-24-51-19-34-5s11 30-4 29c-13-1-15-13-7-17 7-4 13 4 9 7m-86-24c21 11 44 16 67 19m-45 20c18-1 30-6 46-12m-7-35c-14 1-21-8-24-16"
          fill="none" stroke="#f8cc79" stroke-width="1.4" stroke-linecap="round"/>
        <path d="M-62 17c-3-7-10-12-9-22 3 3 6 6 10 6-1-6 1-10 4-14 2 4 4 8 2 14 5-2 7-4 10-8 0 9-5 15-13 20l-3 9-3-1Z"
          fill="#ffdb86" stroke="#a35429" stroke-width=".8"/>
        <path d="m-14-8 12 15-12 15-12-15Z" fill="#a44b37" stroke="#ffe3a0" stroke-width="2"/>
        <path d="m-14-4 5 9-5 5-5-5Z" fill="#ffdbaa"/>
      </g>
      <path id="${id}-spark" d="M0-6 1.4-1.4 6 0 1.4 1.4 0 6-1.4 1.4-6 0-1.4-1.4Z"/>
    </defs>
    <g class="winner-rays" fill="url(#${id}-rays)">
      <path d="M400 111 91 21l61 6Zm0 0L26 86l43 16Zm0 0L11 145l83-7Zm0 0L64 202l69-11Zm0 0L172 238l49-9Zm0 0L258 0l25 4Zm0 0L369 0h17Zm0 0L431 0h-17Zm0 0L542 0l-25 4Zm0 0L709 21l-61 6Zm0 0L774 86l-43 16Zm0 0L789 145l-83-7Zm0 0L736 202l-69-11Zm0 0L628 238l-49-9Z"/>
    </g>
    <g fill="none" stroke="url(#${id}-rim)">
      <path opacity=".5" d="M207 57h105l21-18 37-1m60 0 37 1 21 18h105M117 173h164l26 23h48m90 0h48l26-23h164"/>
      <path opacity=".45" d="M325 113a75 75 0 0 1 150 0m0 0a75 75 0 0 1-150 0" stroke-dasharray="1 4"/>
      <circle opacity=".35" cx="400" cy="113" r="68"/>
      <path opacity=".8" d="m113 173 4-4 4 4-4 4Zm566 0 4-4 4 4-4 4Z"/>
    </g>
    ${wing(false)}${wing(true)}
    <g class="winner-sparks">${sparks}</g>
  </svg>`;
}

let lionArtId = 0;

// Inline art also survives the Launcher's single-document, read-only relay.
// Two fixed rigs; no event-created particles, canvases or animation timers.
function lionArt() {
  const id = `duel-lion-${++lionArtId}`;
  return `<span class="lion-rig">
    <svg class="lion-body" viewBox="0 0 82 52" aria-hidden="true" focusable="false">
      <defs><linearGradient id="${id}-fur" x1="0" y1="0" x2="0.8" y2="1"><stop stop-color="#f6cc6e"/><stop offset=".45" stop-color="#bf7727"/><stop offset="1" stop-color="#7d3e12"/></linearGradient><linearGradient id="${id}-belly"><stop stop-color="#ffdc8d"/><stop offset="1" stop-color="#ce9344"/></linearGradient></defs>
      <g stroke="#703e17" stroke-width=".8" stroke-linejoin="round">
        <g class="lion-tail"><path d="M17 27C4 24 3 10 7 7c5-3 7 0 7 3" fill="none" stroke="#c58b3a" stroke-width="2.6"/><path d="M14 6c-4 1-4 5-1 6 4 0 5-4 1-6Z" fill="#643014"/></g>
        <path d="M24 30c-3 4-3 10-4 14l-2 3c-1 2 0 3 3 3h8l1-2-5-2 6-11M50 28l-2 18-2 2c-1 2 0 2 2 2h8l1-2-4-2 5-18" fill="#a25d20"/>
        <path d="M15 22c5-6 15-7 26-6 8 1 12-2 18-2l7 8-4 10c-7 1-13-1-17 1l-14 1-11-3c-5-2-7-5-5-9Z" fill="url(#${id}-fur)"/>
        <path d="M21 28c10 4 20 4 31-1l5 4c-11 4-24 6-34 2Z" fill="url(#${id}-belly)" stroke="none"/>
        <g class="lion-back-leg"><path d="M24 26c7 2 9 6 5 11l-4 8 4 2c2 2 1 3-2 3H17c-3-1-2-3-1-4l4-10c-4-3-2-8 4-10Z" fill="url(#${id}-fur)"/><path d="m19 47 1 3m3-3 1 3" fill="none"/></g>
        <g class="lion-arm"><path d="M55 23c5-2 8 0 7 6l-3 16 4 2c2 2 0 3-2 3H51c-2-1-1-3 1-4l1-13c-2-5-2-8 2-10Z" fill="url(#${id}-fur)"/><path d="m54 47 1 3m3-3 1 3" fill="none"/><g class="lion-talons" fill="#fce9ba"><path d="m56 49 2 2h-3Zm4 0 2 2h-3Z"/></g></g>
        <path d="M18 23c5-4 12-5 19-3M33 28l9-2" fill="none" stroke="#f8d180" stroke-opacity=".7"/>
      </g>
    </svg>
    <span class="lion-face lion-calm"></span><span class="lion-face lion-roar"></span>
    <span class="lion-fire">
      <svg viewBox="0 0 64 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <defs>
          <linearGradient id="${id}-fire" x1="0" y1="1" x2=".5" y2="0">
            <stop stop-color="#ffffd7"/><stop offset=".22" stop-color="#ffe75b"/>
            <stop offset=".57" stop-color="#ff961c"/><stop offset=".86" stop-color="#ed4915"/>
            <stop offset="1" stop-color="#94200b" stop-opacity="0"/>
          </linearGradient>
          <radialGradient id="${id}-soot">
            <stop stop-color="#101014" stop-opacity=".86"/><stop offset=".62" stop-color="#18181d" stop-opacity=".68"/>
            <stop offset="1" stop-color="#121216" stop-opacity="0"/>
          </radialGradient>
        </defs>
        <g class="lion-smoke" fill="url(#${id}-soot)">
          <ellipse class="lion-smoke-puff" cx="37" cy="33" rx="14" ry="14"/>
          <ellipse class="lion-smoke-puff" cx="40" cy="29" rx="15" ry="13"/>
          <ellipse class="lion-smoke-puff" cx="34" cy="25" rx="14" ry="12"/>
          <ellipse class="lion-smoke-puff" cx="43" cy="22" rx="15" ry="12"/>
          <ellipse class="lion-smoke-puff" cx="36" cy="19" rx="14" ry="12"/>
          <ellipse class="lion-smoke-puff" cx="42" cy="17" rx="15" ry="11"/>
        </g>
        <g class="lion-flame-tongues">
          <path d="M0 97C12 96 20 89 22 77c2-11-4-17 0-26 2 8 6 12 9 13 8-13-3-25 6-36-1 12 8 13 10 24 2-4 3-8 2-13 12 12-1 25 0 33 3-2 5-5 6-8 3 17-14 29-29 32L0 100Z" fill="url(#${id}-fire)"/>
          <path d="M0 98c21-3 28-11 28-25 7 6 2 11 4 13 9-10 3-20 9-29-1 17 8 19 2 30-9 10-25 12-43 12Z" fill="#ffd544"/>
          <path d="M0 98c16-1 30-7 34-16 2 7-6 14-15 16l-19 2Z" fill="#fff5ab"/>
        </g>
      </svg>
    </span>
    <svg class="lion-claws" viewBox="0 0 20 24" aria-hidden="true" focusable="false">
      <path d="M3 2 10 15M8 1l7 14M13 0l6 13" fill="none" stroke="#ffedac" stroke-width="1.4" stroke-linecap="round"/>
    </svg>
  </span>`;
}

export function mountDuelWidget(root = document, { localPortraits = true, viewMode, bearBar = false } = {}) {
  const stage = root.matches?.('.duel-stage') ? root : root.querySelector('.duel-stage');
  if (!stage) throw new TypeError('Teke Tek Profil widget markup is missing.');
  // Remote HTTPS documents run this same module inline. Their key authenticates
  // the read-only relay; it must never select the local editing presentation.
  const requestedView = new URL(globalThis.location?.href || 'http://localhost/').searchParams.get('view');
  const broadcastView = viewMode || (localPortraits === false ? requestedView === 'bar' ? 'bar' : 'profiles' : 'control');
  if (broadcastView === 'bar' || broadcastView === 'profiles') stage.dataset.broadcastView = broadcastView;
  const bar=document.createElement('div');bar.className='duel-balance';
  bar.setAttribute('aria-label','Canlı puan dengesi');
  bar.innerHTML='<span class="balance-total balance-total-left"><img class="balance-gift balance-gift-left" alt="" hidden><strong class="balance-left">0</strong></span><span class="balance-rail" aria-hidden="true"><i></i></span><span class="balance-total balance-total-right"><strong class="balance-right">0</strong><img class="balance-gift balance-gift-right" alt="" hidden></span>';
  const lions = document.createElement('span');
  lions.className = 'balance-lions';
  lions.setAttribute('aria-hidden', 'true');
  bar.toggleAttribute('data-bear-bar', bearBar);
  lions.innerHTML = ['left', 'right'].map((side, index) =>
    `<span class="balance-lion lion-${side}">${bearBar
      ? `<span class="lion-rig"><img class="balance-bear" src="${index === 0 ? './art/polar-bear.webp' : './art/brown-bear.webp'}" alt="" draggable="false"></span>`
      : lionArt()}</span>`
  ).join('');
  bar.querySelector('.balance-rail').append(lions);
  stage.prepend(bar);
  const railFill = bar.querySelector('.balance-rail i');
  function fitLions() {
    if (broadcastView !== 'bar') return;
    const rail = railFill.parentElement;
    const width = rail.clientWidth;
    if (!width) return;    const leftWidth = bar.querySelector('.balance-total-left').getBoundingClientRect().width;
    const rightWidth = bar.querySelector('.balance-total-right').getBoundingClientRect().width;
    rail.style.setProperty('--lion-size', Math.max(44,Math.min(120,width*.15,(width-leftWidth-rightWidth-46)/2))+'px');
    const clearance=lions.offsetWidth/2+8;
    rail.style.setProperty('--lion-left-inset', (leftWidth + clearance) + 'px');
    rail.style.setProperty('--lion-right-inset', (rightWidth + clearance) + 'px');
  }
  const barResize = broadcastView === 'bar' ? new ResizeObserver(fitLions) : null;
  if (barResize) for (const node of [railFill.parentElement, ...bar.querySelectorAll('.balance-total')]) barResize.observe(node);
  let previousBarScores={left:0,right:0},lionBurstTimer;
  function setBarScores(left, right) {
    const side=left>right?'left':right>left?'right':'';
    if (!bearBar && side && ((side === 'left' ? left : right) - previousBarScores[side]) >= 5) {
      const rig = lions.querySelector('.lion-' + side + ' .lion-rig');
      clearTimeout(lionBurstTimer);
      for (const old of lions.querySelectorAll('.is-burst')) old.classList.remove('is-burst');
      void rig.offsetWidth;
      rig.classList.add('is-burst');
      lionBurstTimer = setTimeout(() => rig.classList.remove('is-burst'), 600);
    } else if (bearBar && latest.phase === 'running' && previousBarScores.left + previousBarScores.right < left + right
        && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const actor = left > previousBarScores.left ? 'left' : 'right';
      const sprite = lions.querySelector('.lion-' + actor + ' .balance-bear');
      for (const current of sprite.getAnimations()) current.cancel();
      sprite.animate([{transform:'translateX(0)'}, {transform:'translateX(8%)'}, {transform:'translateX(0)'}], {duration:230});
    }
    previousBarScores={left,right};
    const share = left + right ? left / (left + right) : .5;
    railFill.style.width = `${Math.round(share * 10000) / 100}%`;
    bar.querySelector('.balance-rail').style.setProperty('--flame-share', railFill.style.width);
    for (const [selector, value] of [['.balance-left', left], ['.balance-right', right]]) {
      const score = bar.querySelector(selector);
      score.textContent = String(value);
      score.style.setProperty('--score-digits', String(score.textContent.length));
    }
    fitLions();
  }
  const query = selector => stage.querySelector(selector);
  const elements = {
    stage,
    timer: query('#timer'), phase: query('#phase'),
    left: {
      avatar: query('#left-avatar'), fallback: query('#left-fallback'),
      name: query('#left-name'), handle: query('#left-handle'),
      score: query('#left-score'), track: query('#left-track'), card: query('.duelist-left'),
      gift: query('#left-gift'),
    },
    right: {
      avatar: query('#right-avatar'), fallback: query('#right-fallback'),
      name: query('#right-name'), handle: query('#right-handle'),
      score: query('#right-score'), track: query('#right-track'), card: query('.duelist-right'),
      gift: query('#right-gift'),
    },
    flash: query('#gift-flash'),
  };
    if (Object.values(elements).some(value => !value) || Object.values(elements.left).some(value => !value)
    || Object.values(elements.right).some(value => !value)) {
    throw new TypeError('Teke Tek Profil widget markup is incomplete.');
  }

  let latest = null;
  let lastActivity = '';
  let snapshotReceivedAt = 0;
  let flashTimer;
  let winnerTimer;
  let destroyed = false;
  const portraitRetries = new Map();
  const winnerReveal = document.createElement('div');
  winnerReveal.className = 'winner-reveal';
  winnerReveal.hidden = true;
  stage.style.setProperty('--victory-duration', `${winnerRevealMs}ms`);
  winnerReveal.innerHTML = `${victoryArt()}
    <div class="winner-card" role="status">
      <span class="winner-label">
        <svg viewBox="0 0 32 24" aria-hidden="true" focusable="false">
          <path d="M16 2A10 10 0 1 0 23 16 8 8 0 0 1 16 2Zm9 1 1.3 3.5H30l-2.9 2.2 1.1 3.5L25 10l-3.2 2.2 1.1-3.5L20 6.5h3.7Z"/>
        </svg>
        KAZANAN
      </span>
      <div class="winner-portrait"><img class="winner-avatar" alt="" hidden><span class="winner-fallback"></span></div>
      <strong class="winner-name"></strong><span class="winner-handle"></span>
    </div>`;
  for(const spark of winnerReveal.querySelectorAll('.winner-spark')){spark.style.setProperty('--drift-x',spark.dataset.driftX+'px');spark.style.setProperty('--drift-y',spark.dataset.driftY+'px');spark.style.setProperty('--spark-delay',spark.dataset.sparkDelay+'ms');}
  stage.append(winnerReveal);
  const winnerPortrait = {
    name: winnerReveal.querySelector('.winner-name'),
    handle: winnerReveal.querySelector('.winner-handle'),
    avatar: winnerReveal.querySelector('img'),
    fallback: winnerReveal.querySelector('.winner-fallback'),
  };

  function setProfile(side, profile, fallbackName, fallbackLetter) {
    if (side.card) {
      if (profile?.username) side.card.dataset.username = profile.username;
      else delete side.card.dataset.username;
    }
    side.name.textContent = '';
    side.handle.textContent = '';
    side.handle.removeAttribute('title');
    side.fallback.textContent = profile ? '👤' : fallbackLetter;
    const localUrl = localPortraits && profile?.username ? `./api/portrait?username=${encodeURIComponent(profile.username)}` : '';
    const url = profile?.avatarUrl || profile?.avatarFallbackUrl || localUrl;
    let resolvedUrl = '';
    try { if (url) resolvedUrl = new URL(url, location.href).href; } catch {}
    const avatar = side.avatar;
    const alternate = profile?.avatarFallbackUrl ? new URL(profile.avatarFallbackUrl, location.href).href : '';
    if (resolvedUrl && avatar.dataset.original === resolvedUrl && avatar.dataset.alternate === alternate) return;

    clearTimeout(portraitRetries.get(side)?.timer);
    portraitRetries.delete(side);
    avatar.hidden = true;
    side.fallback.hidden = false;
    if (!resolvedUrl) {
      delete avatar.dataset.original;
      delete avatar.dataset.alternate;
      avatar.onload = avatar.onerror = null;
      avatar.removeAttribute('src');
      return;
    }

    avatar.dataset.original = resolvedUrl;
    avatar.dataset.alternate = alternate;
    const localSource = localUrl ? new URL(localUrl, location.href) : null;
    let portraitSource = resolvedUrl;
    const current = () => !destroyed && avatar.dataset.original === resolvedUrl && avatar.dataset.alternate === alternate;
    avatar.onerror = () => {
      if (!current()) return;
      avatar.hidden = true;
      side.fallback.hidden = false;
      if (alternate && portraitSource === resolvedUrl && alternate !== resolvedUrl) {
        portraitSource = alternate;
        avatar.src = portraitSource;
        return;
      }
      const source = new URL(portraitSource);
      if (localSource && (source.origin !== localSource.origin || source.pathname !== localSource.pathname)) {
        portraitSource = localSource.href;
        avatar.src = portraitSource;
        return;
      }
      const retry = portraitRetries.get(side) || { count: 0, timer: null };
      if (retry.timer || retry.count >= 4) return;
      retry.count++;
      retry.timer = setTimeout(() => {
        retry.timer = null;
        if (!current()) return;
        source.searchParams.set('retry', String(retry.count));
        avatar.src = source.href;
      }, 2500);
      portraitRetries.set(side, retry);
    };
    avatar.onload = () => {
      if (!current() || !avatar.complete || !avatar.naturalWidth) return;
      avatar.hidden = false;
      side.fallback.hidden = true;
    };
    avatar.src = resolvedUrl;
  }

  function hideWinner() {
    if (winnerReveal.hidden) return;
    clearTimeout(winnerTimer);
    winnerReveal.hidden = true;
    stage.removeAttribute('data-celebrating');
    setProfile(winnerPortrait, null, '', '');
  }

  function renderWinner(snapshot, previous) {
    if (broadcastView === 'bar') { hideWinner(); return; }
    const username = snapshot.phase === 'finished' && snapshot.lastResult?.winner?.username;
    // The relay rewrites the side portraits for browser sources.
    const profile = username && [snapshot.owner, snapshot.opponent].find(player => player?.username === username);
    if (!profile) {
      hideWinner();
      return;
    }
    if (!winnerReveal.hidden) {
      setProfile(winnerPortrait, profile, '', '+');
      return;
    }
    const resultAge = Date.now() - snapshot.lastResult.endedAt;
    const watchedRound = previous?.phase === 'running' || previous?.phase === 'paused';
    if (previous?.phase === 'finished' || (!watchedRound && !(resultAge >= 0 && resultAge < winnerRevealMs))) return;

    setProfile(winnerPortrait, profile, '', '+');
    winnerReveal.hidden = false;
    stage.setAttribute('data-celebrating', '');
    winnerTimer = setTimeout(hideWinner, winnerRevealMs);
  }

  function clearFlash() {
    clearTimeout(flashTimer);
    elements.flash.textContent = '';
    elements.flash.classList.remove('bump');
  }

  function pulse(event) {
    if (!event?.eventId || event.eventId === lastActivity) return;
    lastActivity = event.eventId;
    const card = event.side === 'left' ? elements.left.card : elements.right.card;
    card.classList.remove('scored');
    elements.flash.classList.remove('bump');
    void card.offsetWidth;
    card.classList.add('scored');
    elements.flash.textContent = `${event.giftName || 'Hediye'} · +${Number(event.points) || 1}`;
    elements.flash.dataset.side = event.side;
    elements.flash.classList.add('bump');
    clearTimeout(flashTimer);
    flashTimer = setTimeout(clearFlash, 650);
  }

  function render(snapshot) {
    if (!snapshot || destroyed) return;
    const previous = latest;
    latest = snapshot;
    stage.toggleAttribute('data-left-player', Boolean(snapshot.owner?.username));
    stage.toggleAttribute('data-right-player', Boolean(snapshot.opponent?.username));
    snapshotReceivedAt = Date.now();
    const left = Number(snapshot.scores?.left) || 0;
    const right = Number(snapshot.scores?.right) || 0;
    const maxScore = Math.max(left, right);
    const ended = snapshot.phase === 'finished' || (snapshot.phase === 'running' && snapshot.remainingMs <= 0);
    const keepScores = bearBar && ended;
    setBarScores(ended && !keepScores ? 0 : left, ended && !keepScores ? 0 : right);
    stage.dataset.leader = (ended && !keepScores) || left === right ? 'tie' : left > right ? 'left' : 'right';
    if (bearBar) {
      const winnerSide = snapshot.phase === 'finished' && left !== right ? stage.dataset.leader : '';
      if (winnerSide) bar.dataset.resultSide = winnerSide;
      else delete bar.dataset.resultSide;
    }
    setProfile(elements.left, snapshot.owner, 'Bir oyuncu seç', '+');
    setProfile(elements.right, snapshot.opponent, 'Bir oyuncu seç', '+');
    const labels = [[elements.left.gift, snapshot.giftConfig?.roseGiftLabel || 'Gül'], [elements.right.gift, snapshot.giftConfig?.tiktokGiftLabel || 'Hediye']];
    for (const [chip, label] of labels) {
      const image = chip.querySelector('img');
      chip.querySelector('span').textContent = label;
      chip.setAttribute('aria-label',label);
      const activity = snapshot.activity?.find(item => item.side === (chip.id === 'left-gift' ? 'left' : 'right') && item.giftImage)?.giftImage;
      const configured = chip.id === 'left-gift' ? snapshot.giftConfig?.roseGiftImage : snapshot.giftConfig?.tiktokGiftImage;
      const source = activity || configured || (chip.id === 'left-gift' ? './gifts/5655.png' : './gifts/5269.png');
      if (source) { image.src = source; image.hidden = false; }
      else { image.removeAttribute('src'); image.hidden = true; }
      const barImage = bar.querySelector(chip.id === 'left-gift' ? '.balance-gift-left' : '.balance-gift-right');
      if (source) {
        if (barImage.getAttribute('src') !== source) barImage.src = source;
        barImage.hidden = false;
      } else { barImage.removeAttribute('src'); barImage.hidden = true; }
    }
    for (const [side, value] of [[elements.left, left], [elements.right, right]]) {
      side.score.textContent = String(value);
      side.track.style.width = `${Math.max(0, Math.min(100, maxScore ? (value / maxScore) * 100 : 0))}%`;
    }
    elements.timer.textContent = formatTime(snapshot.remainingMs ?? 0);
    elements.phase.textContent = '';
    elements.stage.dataset.phase = snapshot.phase || 'idle';
    renderWinner(snapshot, previous);
    if (snapshot.phase === 'running') pulse(snapshot.activity?.[0]);
    else clearFlash();
  }

  const timer = setInterval(() => {
    if (!latest) return;
    const elapsed = latest.phase === 'running' ? Date.now() - snapshotReceivedAt : 0;
    const remaining = Math.max(0, (latest.remainingMs ?? 0) - elapsed);
    elements.timer.textContent = formatTime(remaining);
    if (!bearBar && latest.phase === 'running' && remaining === 0) {
      setBarScores(0, 0);
      stage.dataset.leader = 'tie';
    }
  }, 200);

  return {
    render,
    destroy() {
      destroyed = true;clearTimeout(lionBurstTimer);
      clearInterval(timer);
      barResize?.disconnect();
      clearFlash();
      hideWinner();
      for (const retry of portraitRetries.values()) clearTimeout(retry.timer);
      portraitRetries.clear();
      winnerReveal.remove();
      stage.style.removeProperty('--victory-duration');
    },
  };
}
