import { followTournamentState } from './tournament-state-feed.mjs';
import {ensureAskAtmosphere,renderAskHit} from './tournament-ask-art.mjs';

const sides = {
  left: { key: 'rose', defaultId: '5655', label: 'Gül' },
  right: { key: 'tiktok', defaultId: '5269', label: 'TikTok' },
};
const maxRainIcons = 16;

function giftCount(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

export function mountTournamentGifts(doc = document, {
  stateUrl = './api/state?view=tournament-gifts',
  streamUrl = './api/events?view=tournament-gifts',
  giftImageUrl = id => './api/gift-image?id=' + id,
  scopeImage = url => url,
  connect = true,
  container,
} = {}) {
  const win = doc.defaultView;
  const stage = doc.getElementById('tournament-gifts-template').content.firstElementChild.cloneNode(true);
  const clock = stage.querySelector('#fight-clock');
  if (container) {
    clock.id = 'rehearsal-fight-clock';
    stage.classList.add('rehearsal-gifts');
    container.prepend(stage);
  } else {
    doc.title = 'Turnuva · Can, puan ve hediyeler';
    doc.getElementById('duel-stage').remove();
    doc.getElementById('tournament-stage').remove();
    doc.body.classList.add('tournament-gifts-view');
    doc.body.append(stage);
  }
  const meters = Object.fromEntries(Object.keys(sides).map(side => {
    const meter = stage.querySelector(`[data-gift-side="${side}"]`);
    const icon = meter.querySelector('.fighter-choice img');
    icon.addEventListener('load', () => { icon.hidden = !icon.hasAttribute('src'); });
    icon.addEventListener('error', () => { icon.hidden = true; });
    return [side, {
      icon,
      options:[...meter.querySelectorAll('.gift-option')],
      bar: meter.querySelector('.fighter-hp'),
      fill: meter.querySelector('.hp-fill'),
      trail: meter.querySelector('.hp-trail'),
      health: meter.querySelector('#fighter-' + side + '-hp-bar'),
      points: meter.querySelector('#fighter-' + side + '-points'),
      rain: meter.querySelector('.tournament-gift-rain'),
      hp: 100,
    }];
  }));
  const motion = win.matchMedia('(prefers-reduced-motion: reduce)');
  let previous;
  let previousMatch;
  let closed = false;

  function renderIcon(side, config, enabled) {
    const { key, defaultId, label } = sides[side];
    const ids=config[key+'GiftIds']?.length?config[key+'GiftIds'].slice(0,2):[defaultId];
    const gifts=config[key+'Gifts']||[];
    meters[side].options.forEach((option,index)=>{
      const icon=option.querySelector('img'),value=option.querySelector('.gift-value');
      const id=String(ids[index]||'');
      option.dataset.giftId=id;
      option.hidden=!enabled||!/^\d{1,12}$/.test(id);
      if(option.hidden){icon.hidden=true;icon.removeAttribute('src');return;}
      const gift=gifts.find(row=>String(row.id)===id)||{};
      const source=scopeImage(gift.image||(index===0&&config[key+'GiftImage'])||giftImageUrl(id));
      const coins=Number(gift.coins);
      value.textContent=Number.isSafeInteger(coins)&&coins>0?coins.toLocaleString('tr-TR'):'1';
      value.title=value.textContent+' coin / puan';
      icon.alt=gift.name||(index===0?config[key+'GiftLabel']:null)||label;
      if(icon.getAttribute('src')!==source){icon.onload=()=>{icon.hidden=false;};icon.onerror=()=>{icon.hidden=true;};icon.hidden=true;icon.src=source;}
    });
  }

  function renderMeter(side, state, newMatch) {
    const { match, paused, phase, shieldSide } = state;
    const meter = meters[side];
    const { bar, fill, trail, health, points } = meter;
    const value = state.giftBar?.hp?.[side];
    const hp = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 100;
    const score = String(giftCount(state.giftBar?.[side]));
    if (points.textContent !== score) points.textContent = score;
    if (newMatch || hp !== meter.hp) {
      const damaged = !newMatch && hp < meter.hp && !motion.matches && !paused;
      const from = damaged ? win.getComputedStyle(trail).transform : '';
      const scale = `scaleX(${hp / 100})`;
      trail.getAnimations().forEach(effect => effect.cancel());
      fill.style.transform = trail.style.transform = scale;
      if (damaged) trail.animate(
        [{ transform: from }, { transform: from, offset: .43 }, { transform: scale }],
        720,
      );
      health.textContent = hp;
      meter.hp = hp;
    }
    bar.dataset.health = hp <= 25 ? 'low' : hp <= 50 ? 'mid' : 'high';
    bar.toggleAttribute('data-guard', phase === 'shield' && shieldSide === side);
  }

  function animateGift(activity, totals) {
    const { id, side, giftId, amount, rainUnits, giftImage } = activity;
    if (!previous || id == null || id === previous.id || !Object.hasOwn(sides, side)
        || totals[side] <= previous.totals[side] || !giftCount(amount) || motion.matches) return;
    const { rain } = meters[side];
    const icon=meters[side].options.find(option=>option.dataset.giftId===String(giftId))?.querySelector('img')||meters[side].icon;
    if(stage.classList.contains('ask-mode'))renderAskHit(stage,{side,strength:Math.min(4,1+Math.log10(amount))});
    if (!icon.hidden) {
      icon.getAnimations().forEach(effect => effect.cancel());
      icon.animate([
        { transform: 'scale(1)' }, { transform: 'scale(1.18)', offset: .26 }, { transform: 'scale(1)' },
      ], { duration: 370, easing: 'ease-out' });
    }
    if (!giftCount(rainUnits) || !/^\d{1,12}$/.test(giftId)) return;
    const source = scopeImage(giftImage || giftImageUrl(giftId));
    const iconCount = rainUnits >= 100 ? 16 : rainUnits >= 50 ? 12 : 8;
    while (rain.childElementCount + iconCount > maxRainIcons) rain.firstElementChild.remove();
    const icons = doc.createDocumentFragment();
    for (let index = 0; index < iconCount; index++) {
      const icon = doc.createElement('img');
      icon.alt = '';
      icon.decoding = 'async';
      icon.style.left = `${5 + 80 * ((index * .618) % 1)}%`;
      icon.style.setProperty('--rain-delay', `${28 * index}ms`);
      icon.style.setProperty('--rain-size', `${3.2 + index % 4 * .45}cqw`);
      icon.style.setProperty('--rain-drift', `${(index % 3 - 1) * 1.1}cqw`);
      icon.style.setProperty('--rain-turn', `${(index % 5 - 2) * 12}deg`);
      const remove = () => icon.remove();
      icon.addEventListener('animationend', remove, { once: true });
      icon.addEventListener('error', remove, { once: true });
      icon.src = source;
      icons.append(icon);
    }
    rain.append(icons);
  }

  function render(state) {
    if (closed || !state) return;
    stage.classList.toggle('holiday-mode', state.holidayMode === true);
    stage.classList.toggle('love-mode', state.loveMode === true && state.holidayMode !== true);
    stage.classList.toggle('ask-mode',state.askMode===true);
    ensureAskAtmosphere(stage,state.askMode===true);
    const { giftBar = {}, giftConfig = {}, giftsEnabled, match, matchSeconds, phase, paused } = state;
    const hasMatch = Boolean(match);
    const newMatch = hasMatch !== Boolean(previousMatch) || match?.startsAt !== previousMatch?.startsAt;
    const seconds = match?.clockSeconds ?? (Number.isFinite(match?.remainingMs)
      ? Math.ceil(Math.max(0, match.remainingMs) / 1000)
      : (Number.isFinite(matchSeconds) ? matchSeconds : 15));
    const time = phase === 'ko' && hasMatch ? 'KO' : String(seconds).padStart(2, '0');
    if (clock.textContent !== time) clock.textContent = time;
    clock.toggleAttribute('data-urgent', hasMatch && seconds <= 10 && phase === 'fighting');
    clock.removeAttribute('data-closing');
    clock.toggleAttribute('data-clock-paused', Boolean(paused));
    stage.toggleAttribute('data-paused', Boolean(paused));
    for (const side of Object.keys(sides)) {
      renderMeter(side, state, newMatch);
      renderIcon(side, giftConfig, giftsEnabled !== false);
      if (paused !== previous?.paused) {
        for (const effect of meters[side].trail.getAnimations()) paused ? effect.pause() : effect.play();
      }
    }
    previousMatch = match;
    const { activity } = giftBar;
    const totals = { left: giftCount(giftBar.left), right: giftCount(giftBar.right) };
    const reset = previous && (totals.left < previous.totals.left || totals.right < previous.totals.right);
    if (giftsEnabled === false || reset || newMatch) {
      for (const { rain, icon } of Object.values(meters)) {
        rain.replaceChildren();
        icon.getAnimations().forEach(effect => effect.cancel());
      }
    } else if (activity) {
      animateGift(activity, totals);
    }
    previous = { totals, id: activity?.id, paused };
  }

  render({ giftsEnabled: false });
  previous = undefined;
  const stopFeed = connect ? followTournamentState({ streamUrl, stateUrl, render, window: win }) : null;
  return { render, destroy() {
    closed = true;
    stopFeed?.();
    ensureAskAtmosphere(stage,false);
    stage.remove();
  } };
}
