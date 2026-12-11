const IMPACTS = [190, 410];
const HERO_AT = 690;
const DONE_AT = 3420;

export function createPostFinish(stage, renderCards) {
  const overlay = document.createElement('div');
  overlay.className = 'post-win';
  overlay.hidden = true;
  overlay.innerHTML = '<div class="post-win-light"></div><div class="post-win-content"><strong>WIN</strong><img alt=""><span></span></div>';
  stage.append(overlay);
  const portrait = overlay.querySelector('img');
  const title = overlay.querySelector('span');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let latest, playedId, running = false;
  const timers = new Set(), animated = new Set(), fragments = new Set();

  function animate(node, frames, options) {
    const effect = node.animate(frames, options);
    animated.add(effect);
    effect.finished.then(() => animated.delete(effect), () => animated.delete(effect));
    return effect;
  }
  function after(ms, task) {
    const timer = setTimeout(() => { timers.delete(timer); task(); }, Math.max(0, ms));
    timers.add(timer);
  }
  function clear() {
    timers.forEach(clearTimeout); timers.clear();
    animated.forEach(effect => effect.cancel()); animated.clear();
    fragments.forEach(node => node.remove()); fragments.clear();
    overlay.hidden = true;
    stage.removeAttribute('data-post-hero');
    stage.removeAttribute('data-post-finish');
    running = false;
  }

  function shatter(target, direction, final) {
    const area = stage.getBoundingClientRect(), origin = target.getBoundingClientRect();
    const count = final ? 18 : 7;
    for (let index = 0; index < count; index++) {
      const fragment = document.createElement('i');
      fragment.className = 'post-win-shard';
      fragment.style.left = origin.left - area.left + origin.width * (.29 + ((index * 13) % 29) / 67) + 'px';
      fragment.style.top = origin.top - area.top + origin.height * (.2 + ((index * 19) % 51) / 81) + 'px';
      stage.append(fragment); fragments.add(fragment);
      const spread = (25 + ((index * 53) % 130)) * direction;
      const lift = (index % 5 - 2) * 27;
      const effect = animate(fragment, [
        { transform:'translate(-50%,-50%) scale(.4)', opacity:0 },
        { transform:'translate(-50%,-50%) scale(1)', opacity:1, offset:.13 },
        { transform:`translate(${spread}px,${lift}px) rotate(${index * 71}deg) scale(.54)`, opacity:0 },
      ], { duration: final ? 590 : 370, easing:'cubic-bezier(.18,.7,.3,1)' });
      effect.finished.then(() => { fragment.remove(); fragments.delete(fragment); }, () => {});
    }
    animate(target, [
      { translate:'0 0' },
      { translate:`${direction * 12}px -3px`, rotate:`${direction * 3}deg`, offset:.22 },
      { translate:`${direction * 6}px 2px`, rotate:`${-direction * 1.8}deg`, offset:.53 },
      { translate:'0 0', rotate:'0deg' },
    ], { duration:220, easing:'ease-out' });
  }

  function play(state, result, elapsed) {
    running = true;
    stage.setAttribute('data-post-finish','');
    const side = result.winnerSide;
    const other = side === 'left' ? 'right' : 'left';
    const scene = { ...state, owner: side === 'left' ? result.winner : result.loser,
      opponent: side === 'right' ? result.winner : result.loser };
    renderCards(scene);
    const card = stage.querySelector('.duelist-' + side);
    const target = stage.querySelector('.duelist-' + other);
    const direction = side === 'left' ? 1 : -1;
    if (!reduced.matches && elapsed < IMPACTS[1] && card && target) {
      const a = card.getBoundingClientRect(), b = target.getBoundingClientRect();
      const gap = direction === 1 ? b.left - a.right : a.left - b.right;
      const travel = Math.max(18, gap + b.width * .13);
      const thrust = n => `${direction * travel * n}px 0`;
      const strike = animate(card, [
        { translate:'0 0', offset:0 }, { translate:thrust(-.09), offset:.16 },
        { translate:thrust(.94), offset:.33 }, { translate:thrust(.17), offset:.46 },
        { translate:thrust(1), offset:.71 }, { translate:thrust(.28), offset:.91 },
        { translate:'0 0', offset:1 },
      ], { duration:580, easing:'linear' });
      strike.currentTime = Math.max(0, elapsed);
      IMPACTS.forEach((time, index) => {
        if (time >= elapsed) after(time - elapsed, () => shatter(target, direction, index === 1));
      });
    }
    after(reduced.matches ? 0 : HERO_AT - elapsed, () => {
      stage.setAttribute('data-post-hero','');
      const name = result.winner.nickname || result.winner.username;
      const src = result.winner.avatarUrl || './brand-logo.png';
      portrait.onerror = () => { portrait.onerror = null; portrait.src = './brand-logo.png'; };
      portrait.src = src;
      portrait.alt = name;
      title.textContent = name;
      overlay.hidden = false;
      if (!reduced.matches) animate(overlay.querySelector('.post-win-content'), [
        { opacity:0, scale:.69 }, { opacity:1, scale:1.045, offset:.66 }, { opacity:1, scale:1 },
      ], { duration:485, easing:'ease-out' });
    });
    after(DONE_AT - elapsed, () => { clear(); renderCards(latest); });
  }

  return {
    render(state) {
      latest = state;
      if (running && state.phase !== 'finished') clear();
      const result = state.phase === 'finished' ? state.lastResult : null;
      const id = result?.winner && result?.loser ? result.endedAt : null;
      if (id != null && id !== playedId) {
        playedId = id;
        const elapsed = Math.max(0, Date.now() - id);
        if (elapsed < DONE_AT) { clear(); play(state, result, elapsed); return; }
      }
      if (!running) renderCards(state);
    },
    destroy() { clear(); overlay.remove(); },
  };
}
