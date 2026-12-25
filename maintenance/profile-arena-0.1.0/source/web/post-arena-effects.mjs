const INTRO_MS = 1180;
const STRIKE_MS = 520;
const CONTACT_MS = 170;
const FLASH_MS = 240;
const timing = { duration: INTRO_MS, easing: 'linear', fill: 'both' };
const timestamp = value => typeof value === 'number' && Number.isFinite(value) ? value : null;
const sequenceOf = impact => Number.isSafeInteger(impact?.sequence) && impact.sequence >= 0 ? impact.sequence : 0;

/**
 * Mount once per profile stage, after its .duelist-left/right cards exist.
 * Load post-arena-effects.css after post-styles.css in both preview/broadcast.
 * render() reads only phase, time (server epoch ms), owner/opponent presence,
 * and postArena: { roundId, startedAt, impact: { sequence, side, at } }.
 * The first snapshot of each round seeds impact.sequence without replaying it.
 * Paused/idle snapshots consume impacts silently; finished releases the cards
 * immediately for post-finish. No scores, profiles or server state are mutated.
 * Budget: five DOM nodes, five animations, three timeouts, one pending impact.
 */
export function createPostArenaEffects(stage, onContact = () => {}) {
  const doc = stage.ownerDocument;
  const view = doc.defaultView;
  const reduced = view.matchMedia('(prefers-reduced-motion: reduce)');
  const overlay = doc.createElement('div');
  overlay.className = 'post-arena-effects';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.hidden = true;
  overlay.innerHTML = '<div class="post-arena-intro" hidden><strong class="post-arena-versus">VS</strong><strong class="post-arena-battle">Başla!</strong></div><i class="post-arena-flash" hidden></i>';
  stage.append(overlay);
  const intro = overlay.querySelector('.post-arena-intro');
  const versus = overlay.querySelector('.post-arena-versus');
  const battle = overlay.querySelector('.post-arena-battle');
  const flash = overlay.querySelector('.post-arena-flash');
  const introAnimations = [], strikeAnimations = [];
  let introTimer = null, strikeTimer = null, contactTimer = null;
  let destroyed = false, roundId, startedAt = null, sequence = 0;
  let introDone = false, striking = false, pending = null, phase, hasPair = false, active = false;
  let attackingCard = null, hitCard = null;
  let serverStamp = null, clockBase = Date.now(), clockObserved = view.performance.now();

  // Re-rendering the same server snapshot must not freeze or rewind the intro.
  function now() {
    return clockBase + Math.max(0, view.performance.now() - clockObserved);
  }
  function observeClock(value) {
    const next = timestamp(value);
    if (next !== null && (serverStamp === null || next > serverStamp)) {
      serverStamp = next;
      clockBase = next;
      clockObserved = view.performance.now();
    }
  }
  function visibility() {
    overlay.hidden = intro.hidden && flash.hidden;
  }
  function cancel(animations) {
    animations.splice(0).forEach(animation => animation.cancel());
  }
  function animate(node, frames, options, animations, elapsed = 0) {
    const animation = node.animate(frames, options);
    animation.currentTime = elapsed;
    // cancel() rejects finished; keep cancellation local to this module.
    animation.finished.catch(() => {});
    animations.push(animation);
    return animation;
  }
  function clearIntro() {
    view.clearTimeout(introTimer); introTimer = null;
    cancel(introAnimations);
    intro.hidden = true;
    visibility();
  }
  function clearStrike() {
    view.clearTimeout(strikeTimer); strikeTimer = null;
    view.clearTimeout(contactTimer); contactTimer = null;
    cancel(strikeAnimations);
    attackingCard?.removeAttribute('data-post-arena-attack');
    hitCard?.removeAttribute('data-post-arena-hit');
    attackingCard = hitCard = null;
    striking = false;
    pending = null;
    flash.hidden = true;
    visibility();
  }
  function clear() { clearIntro(); clearStrike(); }

  function renderIntro() {
    const elapsed = now() - startedAt;
    if (introDone) return;
    if (elapsed >= INTRO_MS) { introDone = true; clearIntro(); return; }
    let resync = !introAnimations.length;
    if (resync) {
      intro.hidden = false;
      visibility();
      const vsFrames = [
        { opacity: 0, scale: .72, rotate: '-6deg' },
        { opacity: 1, scale: 1.06, rotate: '0deg', offset: .12 },
        { opacity: 1, scale: 1, rotate: '0deg', offset: .32 },
        { opacity: 0, scale: 1.12, rotate: '0deg', offset: .43 },
        { opacity: 0, scale: 1, rotate: '0deg' },
      ];
      const battleFrames = [
        { opacity: 0, scale: .86 },
        { opacity: 0, scale: .86, offset: .44 },
        { opacity: 1, scale: 1.06, offset: .55 },
        { opacity: 1, scale: 1, offset: .76 },
        { opacity: 0, scale: 1.04 },
      ];
      const frames = entries => reduced.matches
        ? entries.map(({ opacity, offset }) => ({ opacity, ...(offset === undefined ? {} : { offset }) }))
        : entries;
      animate(versus, frames(vsFrames), timing, introAnimations, elapsed);
      animate(battle, frames(battleFrames), timing, introAnimations, elapsed);
    } else {
      // Small delivery jitter need not disturb animations that already run.
      resync = Math.abs(Number(introAnimations[0].currentTime) - elapsed) > 80;
      if (resync) introAnimations.forEach(animation => { animation.currentTime = elapsed; });
    }
    if (resync) {
      view.clearTimeout(introTimer);
      introTimer = view.setTimeout(() => {
        introTimer = null;
        introDone = true;
        clearIntro();
      }, Math.min(2147483647, Math.max(0, INTRO_MS - elapsed)));
    }
  }

  function playStrike(impact) {
    const elapsed = now() - impact.at;
    if (elapsed < 0 || elapsed >= STRIKE_MS || phase !== 'running' || !hasPair || destroyed) return;
    const other = impact.side === 'left' ? 'right' : 'left';
    const attacker = stage.querySelector('.duelist-' + impact.side);
    const target = stage.querySelector('.duelist-' + other);
    if (!attacker || !target || stage.hasAttribute('data-post-finish') || stage.hasAttribute('data-post-hero')) return;
    const area = stage.getBoundingClientRect();
    const a = attacker.getBoundingClientRect(), b = target.getBoundingClientRect();
    if (!area.width || !area.height || !a.width || !b.width) return;
    const scaleX = area.width / (stage.offsetWidth || area.width);
    const scaleY = area.height / (stage.offsetHeight || area.height);
    const direction = impact.side === 'left' ? 1 : -1;
    const gap = Math.max(0, direction === 1 ? b.left - a.right : a.left - b.right) / scaleX;
    const travel = Math.min(area.width / scaleX * .45, gap + Math.min(24, b.width / scaleX * .1));
    // Size recoil to the actual post, including scaled editor previews.
    const recoil = Math.min(15, b.width / scaleX * .045);
    const move = (x, y = 0) => `${direction * x}px ${y}px`;
    const portrait = target.querySelector('.portrait-wrap')?.getBoundingClientRect() || b;
    flash.dataset.side = impact.side;
    flash.style.setProperty('--post-contact-size', Math.min(176, Math.max(54, b.width / scaleX * .6)) + 'px');
    flash.style.left = ((direction === 1 ? portrait.left + portrait.width * .3 : portrait.right - portrait.width * .3) - area.left) / scaleX - stage.clientLeft + 'px';
    flash.style.top = (portrait.top + portrait.height * .48 - area.top) / scaleY - stage.clientTop + 'px';
    striking = true;
    if (!reduced.matches) {
      attackingCard = attacker; hitCard = target;
      attacker.setAttribute('data-post-arena-attack', '');
      target.setAttribute('data-post-arena-hit', '');
      animate(attacker, [
        { translate: '0 0', rotate: '0deg' },
        { translate: move(-7, 1), rotate: `${-direction * 1}deg`, offset: .14 },
        { translate: move(travel, -3), rotate: `${direction * 1.3}deg`, offset: CONTACT_MS / STRIKE_MS },
        { translate: move(travel, -3), rotate: `${direction * 1.3}deg`, offset: .38 },
        { translate: move(travel * .3), rotate: `${-direction * .3}deg`, offset: .64 },
        { translate: '0 0', rotate: '0deg' },
      ], { duration: STRIKE_MS, easing: 'linear', fill: 'both' }, strikeAnimations, elapsed);
      animate(target, [
        { translate: '0 0', rotate: '0deg' },
        { translate: '0 0', rotate: '0deg', offset: CONTACT_MS / STRIKE_MS },
        { translate: move(recoil, -3), rotate: `${direction * 2}deg`, offset: .39 },
        { translate: move(recoil, -3), rotate: `${direction * 2}deg`, offset: .45 },
        { translate: move(-recoil * .28, 1), rotate: `${-direction * .7}deg`, offset: .62 },
        { translate: move(recoil * .12), rotate: `${direction * .25}deg`, offset: .79 },
        { translate: '0 0', rotate: '0deg' },
      ], { duration: STRIKE_MS, easing: 'linear', fill: 'both' }, strikeAnimations, elapsed);
    }
    function contact() {
      contactTimer = null;
      const age = now() - impact.at - CONTACT_MS;
      // Throttled background tabs must not emit an overdue flash.
      if (destroyed || phase !== 'running' || age >= FLASH_MS) return;
      onContact();
      flash.hidden = false;
      visibility();
      const frames = reduced.matches ? [{ opacity: .5 }, { opacity: 0 }] : [
        { opacity: 0, scale: .74, translate: move(-8, -5) },
        { opacity: 1, scale: 1, translate: '0 0', offset: .12 },
        { opacity: .95, scale: 1.03, translate: move(3, 2), offset: .44 },
        { opacity: 0, scale: 1.09, translate: move(8, 6) },
      ];
      animate(flash, frames, { duration: FLASH_MS, easing: 'ease-out', fill: 'both' }, strikeAnimations, Math.max(0, age));
    }
    if (elapsed >= CONTACT_MS) contact();
    else contactTimer = view.setTimeout(contact, CONTACT_MS - elapsed);
    strikeTimer = view.setTimeout(() => {
      strikeTimer = null;
      const next = pending;
      clearStrike();
      if (next) playStrike(next);
    }, STRIKE_MS - elapsed);
  }

  function motionChanged() {
    clear();
    if (!destroyed && active) renderIntro();
  }
  reduced.addEventListener('change', motionChanged);

  return {
    render(state) {
      if (destroyed) return;
      observeClock(state?.time);
      active = false;
      phase = state?.phase;
      hasPair = Boolean(state?.owner && state?.opponent);
      const arena = state?.postArena;
      const start = timestamp(arena?.startedAt);
      if (arena?.roundId == null || start === null) { clear(); return; }
      const newRound = roundId !== arena.roundId;
      if (newRound) {
        clear();
        roundId = arena.roundId;
        startedAt = start;
        introDone = false;
        sequence = sequenceOf(arena.impact);
      }
      const nextSequence = sequenceOf(arena.impact);
      const fresh = !newRound && nextSequence > sequence;
      sequence = Math.max(sequence, nextSequence);
      if (phase !== 'running' || !hasPair || stage.hasAttribute('data-post-finish') || stage.hasAttribute('data-post-hero')) {
        clear();
        if (phase === 'finished') introDone = true;
        return;
      }
      active = true;
      renderIntro();
      if (!fresh) return;
      const { side } = arena.impact;
      const at = timestamp(arena.impact.at);
      if ((side !== 'left' && side !== 'right') || at === null) return;
      const age = now() - at;
      if (age < 0 || age >= STRIKE_MS) return;
      // Do not restart an in-flight strike. Replace the single pending slot.
      const impact = { side, at };
      if (striking) pending = impact;
      else playStrike(impact);
    },
    destroy() {
      if (destroyed) return;
      destroyed = true;
      reduced.removeEventListener('change', motionChanged);
      clear();
      overlay.remove();
    },
  };
}
