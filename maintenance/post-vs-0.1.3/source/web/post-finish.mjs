const defaultPortrait = './brand-logo.png';

export function createPostFinish(stage, renderCards) {
  const overlay = stage.ownerDocument.createElement('div');
  overlay.className = 'post-win';
  overlay.hidden = true;
  overlay.innerHTML = '<div class="post-win-light"></div><div class="post-win-content"><strong>WIN</strong><img alt=""><span></span></div>';
  stage.append(overlay);
  const portrait = overlay.querySelector('img');
  const title = overlay.querySelector('span');
  let portraitSource, portraitFallback;

  function clear() {
    overlay.hidden = true;
    stage.removeAttribute('data-post-hero');
    portrait.onerror = null;
    portrait.removeAttribute('src');
    portraitSource = portraitFallback = undefined;
  }

  return {
    render(state) {
      const result = state.phase === 'finished' ? state.lastResult : null;
      if (!result?.winner) {
        if (!overlay.hidden) clear();
        renderCards(state);
        return;
      }

      const leftWins = result.winnerSide === 'left';
      const selected = leftWins ? state.owner : state.opponent;
      const winner = selected?.username === result.winner.username ? selected : result.winner;
      stage.setAttribute('data-post-hero', '');
      renderCards({ ...state, owner: leftWins ? winner : null, opponent: leftWins ? null : winner });

      const name = winner.nickname || winner.username;
      const source = winner.avatarUrl || winner.avatarFallbackUrl || defaultPortrait;
      const fallback = winner.avatarFallbackUrl || defaultPortrait;
      if (source !== portraitSource || fallback !== portraitFallback) {
        portraitSource = source;
        portraitFallback = fallback;
        portrait.onerror = () => {
          const next = portrait.getAttribute('src') === source && fallback !== source ? fallback : defaultPortrait;
          if (next === defaultPortrait) portrait.onerror = null;
          if (next !== portrait.getAttribute('src')) portrait.src = next;
        };
        portrait.src = source;
      }
      portrait.alt = name;
      title.textContent = name;
      overlay.hidden = false;
    },
    destroy() { clear(); overlay.remove(); },
  };
}
