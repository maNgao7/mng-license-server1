import { mountDuelWidget as mountOriginalDuel } from './duel-widget-view.mjs';
import { createPostFinish } from './post-finish.mjs';
import { createPostArenaEffects } from './post-arena-effects.mjs';
import { mountJoinQueueWidget } from './join-queue-widget.mjs';
import { mountPostSceneAudio } from './post-scene-audio.mjs';
import { followWidgetState } from './tournament-state-feed.mjs';

const heartPath = 'M24 43c-2-1-17-11-20-21C1 12 8 6 15 7c4 0 7 2 9 6 2-4 5-6 9-6 7-1 14 5 11 15-3 10-18 20-20 21Z';
const number = new Intl.NumberFormat('tr-TR');
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function followPostBar({ viewMode, streamUrl, stateUrl, render }) {
  const votes = viewMode === 'votes';
  return followWidgetState({
    streamUrl, stateUrl, render,
    valid: state => typeof state?.phase === 'string' && (votes
      ? Boolean(state.voting?.points && state.voting.config)
      : Boolean(state.scores && state.giftConfig)),
    isActive: state => state.phase === 'running' || state.phase === 'paused',
    // Both bars draw scores, settings and effects. The ticking clock is hidden.
    snapshotKey: state => JSON.stringify(state.scoreMode === 'combined'
      ? [state.phase, state.scoreMode, state.scores, state.giftConfig, state.voting, state.activity] : votes
      ? [state.phase, state.voting]
      : [state.phase, state.scores, state.giftConfig, state.activity]),
  });
}

function mountVoteBar(stage) {
  stage.dataset.broadcastView = 'bar';
  stage.replaceChildren();
  const bar = document.createElement('div');
  bar.className = 'duel-balance chat-vote-bar';
  bar.setAttribute('aria-label', 'Sohbet oylaması');
  bar.hidden = true;
  bar.innerHTML = `
    <span class="balance-total balance-total-left"><span class="balance-vote-prompt"><b class="balance-vote-key" data-key="left">1</b><small>YAZ</small></span><strong class="balance-left" data-count="left">0</strong></span>
    <span class="balance-rail" aria-hidden="true"><i></i>
      <span class="vote-heart vote-heart-left"><svg viewBox="0 0 48 48"><path d="${heartPath}"/><path class="heart-shine" d="M10 17c1-4 4-5 7-4"/></svg></span>
      <span class="vote-heart vote-heart-right"><svg viewBox="0 0 48 48"><path d="${heartPath}"/><path class="heart-shine" d="M10 17c1-4 4-5 7-4"/></svg></span>
    </span>
    <span class="balance-total balance-total-right"><strong class="balance-right" data-count="right">0</strong><span class="balance-vote-prompt"><b class="balance-vote-key" data-key="right">2</b><small>YAZ</small></span></span>`;
  stage.append(bar);
  const rail = bar.querySelector('.balance-rail');
  const fill = rail.querySelector('i');
  const sides = ['left', 'right'].map(side => ({
    side, heart: rail.querySelector('.vote-heart-' + side),
    key: bar.querySelector('[data-key="' + side + '"]'),
    score: bar.querySelector('[data-count="' + side + '"]'),
    total: bar.querySelector('.balance-total-' + side),
  }));
  let left = 0, right = 0, previous;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function position() {
    const width = rail.clientWidth;
    if (!width) return;
    const total = left + right;
    const momentum = 1 - Math.exp(-total / 5);
    const advantage = total ? (left - right) / total : 0;
    const pressure = advantage * momentum;
    const heartSize = sides[0].heart.offsetWidth;
    const gap = (heartSize + 9) / width * 100;
    const leftStart = Math.min(33, (sides[0].total.offsetWidth + heartSize * .71 + 8) / width * 100);
    const rightStart = 100 - Math.min(33, (sides[1].total.offsetWidth + heartSize * .71 + 8) / width * 100);
    const contact = clamp(50 + 30 * pressure, leftStart + gap / 2, rightStart - gap / 2);
    const positions = [
      leftStart + (contact - gap / 2 - leftStart) * momentum,
      rightStart + (contact + gap / 2 - rightStart) * momentum,
    ];
    sides.forEach(({ heart }, index) => {
      const lead = index === 0 ? pressure : -pressure;
      heart.style.setProperty('--heart-position', positions[index] + '%');
      heart.style.setProperty('--heart-scale', String(1 + lead * 0.41));
    });
  }
  const observer = new ResizeObserver(position);
  observer.observe(rail);
  sides.forEach(({ total }) => observer.observe(total));

  return {
    render(state) {
      const vote = state?.voting;
      bar.hidden = !vote?.config?.enabled;
      if (bar.hidden) { previous = null; return; }
      left = Math.max(0, Number(vote.points?.left) || 0);
      right = Math.max(0, Number(vote.points?.right) || 0);
      if (state.phase === 'finished' && left !== right) bar.dataset.resultSide = left > right ? 'left' : 'right';
      else delete bar.dataset.resultSide;
      const values = [left, right];
      fill.style.width = (left + right ? 100 * left / (left + right) : 50) + '%';
      position();
      sides.forEach(({ side, heart, key, score }, index) => {
        const keyword = vote.config[side + 'Keyword'] || String(index + 1);
        key.textContent = keyword;
        key.toggleAttribute('data-word', [...keyword].length > 1);
        score.textContent = number.format(values[index]);
        score.style.setProperty('--score-digits', String(score.textContent.length));
        if (!reducedMotion.matches && state.phase === 'running' && previous?.roundId === vote.roundId
            && values[index] > previous.values[index]) {
          const shape = heart.querySelector('svg');
          for (const animation of shape.getAnimations()) animation.cancel();
          shape.animate([{ transform:'scale(1)' }, { transform:'scale(1.19)', offset:.28 },
            { transform:'scale(.97)', offset:.62 }, { transform:'scale(1)' }],
          { duration:390, easing:'cubic-bezier(.2,.75,.35,1)' });
        }
      });
      previous = { roundId: vote.roundId, values };
    },
    destroy() { observer.disconnect(); bar.remove(); },
  };
}

const metricIcons = [
  '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8L12 21l8.8-8.6a5.5 5.5 0 0 0 0-7.8Z"/>',
  '<path d="M21 11.5a9 9 0 0 1-9 9 10 10 0 0 1-4.8-1.2L3 21l1.3-4.7A9 9 0 1 1 21 11.5Z"/>',
  '<rect x="7" y="7" width="13" height="13" rx="2"/><path d="M16 4H6a2 2 0 0 0-2 2v10"/>',
];
const metricNames = ['beğeni', 'yorum', 'gönderi'];
const footerIcons = metricNames.map((name, index) => `<span class="post-metric" title="Örnek ${name} sayısı">
  <svg viewBox="0 0 24 24" aria-hidden="true">${metricIcons[index]}</svg><span data-post-counter="${index}"></span></span>`).join('');
const sampleLabel = '<span class="post-metric-demo" title="Oyun içi örnek sayaçlar">Örnek</span>';
const placeholderAvatar = './brand-logo.png';

function sampleCount(username, metric) {
  // Stable across the editor and broadcast. Independent of every live counter.
  let hash = 2166136261;
  for (const character of username + '|' + metric) hash = Math.imul(hash ^ character.codePointAt(0), 16777619);
  const ranges = [[78, 14730], [5, 1140], [7, 570]];
  return ranges[metric][0] + ((hash >>> 0) % ranges[metric][1]);
}

export function mountDuelWidget(root = document, options = {}) {
  const mode = options.viewMode || 'profiles';
  document.body.classList.add('post-page', 'view-' + mode);
  const stage = root.matches?.('.duel-stage') ? root : root.querySelector('.duel-stage');
  if (mode === 'bar' || mode === 'votes') {
    let bar, combined = false, hints;
    return {
      render(state) {
        if (!state) return;
        if (!bar) {
          combined = state.scoreMode === 'combined';
          bar = mode === 'votes' && !combined ? mountVoteBar(stage)
            : mountOriginalDuel(root, { ...options, viewMode:'bar', bearBar:true });
          if (combined) {
            stage.dataset.combinedBar = '';
            stage.setAttribute('aria-label', 'Hediye ve sohbet ortak puanı');
            hints = ['left', 'right'].map(side => {
              const label = document.createElement('span');
              label.className = 'combined-bar-label';
              label.dataset.combinedSide = side;
              stage.querySelector('.balance-total-' + side).append(label);
              return label;
            });
          }
        }
        bar.render(state);
        stage.hidden = combined ? state.giftConfig?.enabled === false && state.voting?.config?.enabled === false
          : mode === 'bar' && state.giftConfig?.enabled === false;
        if (hints) {
          for (const [index, side] of ['left', 'right'].entries()) {
            const fallback = String(index + 1);
            const keyword = state.voting?.config?.[side + 'Keyword'] || fallback;
            hints[index].textContent = state.voting?.config?.enabled === false ? '' : keyword + ' YAZ';
          }
        }
      },
      destroy() { hints?.forEach(label => label.remove()); bar?.destroy(); },
    };
  }
  const view = mountOriginalDuel(root, { ...options, viewMode:'profiles' });
  const lobby = document.createElement('div');
  lobby.className = 'post-lobby';
  lobby.hidden = true;
  stage.append(lobby);
  const queue = mountJoinQueueWidget(lobby, {connect:false,embedded:true});
  const label = document.createElement('span');
  label.className = 'post-lobby-label'; label.textContent = 'GÖNDERİ VS';
  lobby.querySelector('header').prepend(label);
  const cards = ['left','right'].map(side => {
    const card = stage.querySelector('.duelist-' + side);
    const header = document.createElement('header');
    header.className = 'post-header';
    header.innerHTML = '<img class="post-mini-avatar" src="./brand-logo.png" alt=""><span class="post-identity"><strong class="post-username"></strong><span class="post-header-subtitle"></span></span><span class="post-menu" aria-hidden="true">•••</span>';
    const footer = document.createElement('footer');
    footer.className = 'post-footer';
    footer.innerHTML = `<div class="post-actions">${footerIcons}${sampleLabel}</div><div class="post-caption"><strong></strong></div>`;
    card.prepend(header); card.append(footer);
    const entry = { card, header, footer, mini:header.querySelector('img'), main:card.querySelector('.portrait'),
      username:header.querySelector('.post-username'), subtitle:header.querySelector('.post-header-subtitle'),
      caption:footer.querySelector('.post-caption strong'), counts:footer.querySelectorAll('[data-post-counter]') };
    const backup = document.createElement('img');
    backup.className = 'post-photo-backup';
    backup.alt = '';
    backup.hidden = true;
    entry.main.after(backup);
    entry.backup = backup;
    entry.syncPhoto = () => {
      const src = entry.main.currentSrc;
      const selected = Boolean(entry.profileName);
      const size = Math.min(entry.main.naturalWidth, entry.main.naturalHeight);
      const ready = selected && entry.main.complete && src === entry.main.src && size > 0;
      entry.card.toggleAttribute('data-photo-pending', selected && !ready);
      const fallback = selected && !ready && entry.lastPhoto;
      backup.hidden = !fallback || backup.currentSrc !== fallback.src || !backup.naturalWidth;
      if (!ready) {
        if (fallback && backup.src !== fallback.src) {
          backup.src = fallback.src;
        }
        return;
      }
      entry.lastPhoto = {src};
      if (entry.mini.dataset.source === src) return;
      entry.mini.dataset.source = src;
      entry.mini.onerror = () => { entry.mini.onerror = null; entry.mini.src = placeholderAvatar; };
      entry.mini.src = src;
    };
    entry.main.addEventListener('load', entry.syncPhoto);
    backup.addEventListener('load', entry.syncPhoto);
    return entry;
  });

  function renderCards(state) {
    // The post ending is staged separately. The original renderer only draws
    // the portraits and the clock for this view.
    const automatic = (state.participation?.enabled ?? state.joinQueue?.enabled) === true;
    const waiting = automatic && state.phase === 'idle';
    stage.toggleAttribute('data-post-lobby', waiting);
    lobby.hidden = !waiting;
    const participation = state.participation || state.joinQueue;
    queue.render({enabled:waiting,entries:waiting ? participation?.entries || [] : []});
    view.render({ ...state, ...(waiting ? {owner:null,opponent:null} : {}), activity: [], lastResult: null });
    [waiting ? null : state.owner, waiting ? null : state.opponent].forEach((profile, index) => {
      const card = cards[index];
      const username = profile?.username || '';
      card.card.toggleAttribute('data-has-profile', Boolean(username));
      card.username.textContent = username || (index ? 'Sağ gönderi' : 'Sol gönderi');
      card.subtitle.textContent = profile?.nickname && profile.nickname !== username ? profile.nickname : 'Gönderi VS';
      card.caption.textContent = profile?.nickname || username || '';
      if (card.card.dataset.sampleFor !== username) {
        card.card.dataset.sampleFor = username;
        card.counts.forEach((node, metric) => {
          const value = username ? number.format(sampleCount(username, metric))
            : '';
          node.textContent = value;
          node.parentElement.setAttribute('aria-label', 'Örnek ' + metricNames[metric] + ' sayısı: ' + value);
        });
      }
      const identity = profile?.avatarIdentity || (card.profileName === username ? card.identity : '') || '';
      if (card.profileName !== username || (card.identity && card.identity !== identity)) {
        card.profileName = username;
        card.lastPhoto = null;
        card.backup.hidden = true;
        card.backup.removeAttribute('src');
        card.mini.onerror = null;
        card.mini.dataset.source = placeholderAvatar;
        card.mini.src = placeholderAvatar;
      }
      card.identity = identity;
      card.syncPhoto();
      card.main.alt = username ? username + ' gönderisi' : '';
    });
  }
  const finish = createPostFinish(stage, renderCards);
  const sound = mountPostSceneAudio({local: location.pathname === '/widget'});
  const arena = createPostArenaEffects(stage, sound.impact);
  return {
    render(state) { if (state) { finish.render(state); arena.render(state); sound.render(state); } },
    destroy() {
      sound.destroy(); queue.destroy(); arena.destroy(); finish.destroy(); view.destroy(); lobby.remove();
      for (const { header, footer, main, backup, syncPhoto } of cards) {
        main.removeEventListener('load', syncPhoto);
        backup.removeEventListener('load', syncPhoto);
        backup.remove();
        header.remove();
        footer.remove();
      }
    },
  };
}
