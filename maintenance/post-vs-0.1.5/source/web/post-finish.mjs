const defaultPortrait = './brand-logo.png';

export function createPostFinish(stage, renderCards) {
  const overlay = stage.ownerDocument.createElement('div');
  overlay.className = 'post-win';
  overlay.hidden = true;
  overlay.innerHTML = '<div class="post-win-light"></div><div class="post-win-content"><strong>WIN</strong><img alt=""><span></span></div>';
  stage.append(overlay);
  const portrait = overlay.querySelector('img');
  const title = overlay.querySelector('span');
  let winnerCard;
  let claw, displayedRound;
  let previousState;

  function updatePortrait() {
    const source = winnerCard && !winnerCard.hidden && winnerCard.currentSrc;
    if (source && portrait.src !== source) portrait.src = source;
    else if (!portrait.getAttribute('src')) portrait.src = defaultPortrait;
  }

  function clear() {
    overlay.hidden = true;
    stage.removeAttribute('data-post-hero');
    winnerCard?.removeEventListener('load', updatePortrait);
    winnerCard = undefined;
    portrait.removeAttribute('src');
    claw?.remove();
    claw = displayedRound = undefined;
  }

  return {
    render(state) {
      const result = state.phase === 'finished' ? state.lastResult : null;
      if (!result?.winner) {
        if (!overlay.hidden) clear();
        renderCards(state);
        previousState = state;
        return;
      }

      const leftWins = result.winnerSide === 'left';
      const round = state.postArena?.roundId ?? result.endedAt;
      if (round !== displayedRound) {
        claw?.remove();
        claw = stage.ownerDocument.createElement('div');
        claw.className = 'post-claw';
        claw.setAttribute('data-loser', leftWins ? 'right' : 'left');
        claw.setAttribute('aria-hidden', 'true');
        claw.innerHTML = '<i></i><i></i><i></i><b></b><b></b><b></b><b></b>';
        const loser = leftWins ? previousState?.opponent : previousState?.owner;
        if (previousState?.phase === 'running' && (loser?.avatarUrl || loser?.avatarFallbackUrl)) {
          const picture = stage.ownerDocument.createElement('img');
          picture.src = loser.avatarUrl || loser.avatarFallbackUrl;
          picture.alt = '';
          claw.prepend(picture);
        }
        overlay.appendChild(claw);
        displayedRound = round;
      }
      const selected = leftWins ? state.owner : state.opponent;
      const winner = selected?.username === result.winner.username ? selected : result.winner;
      stage.setAttribute('data-post-hero', '');
      renderCards({ ...state, owner: leftWins ? winner : null, opponent: leftWins ? null : winner });

      const name = winner.nickname || winner.username;
      const photo = stage.querySelector('.duelist-' + (leftWins ? 'left' : 'right') + ' .portrait');
      if (photo !== winnerCard) {
        winnerCard?.removeEventListener('load', updatePortrait);
        winnerCard = photo;
        winnerCard?.addEventListener('load', updatePortrait);
      }
      updatePortrait();
      portrait.alt = name;
      title.textContent = name;
      overlay.hidden = false;
      previousState = state;
    },
    destroy() { clear(); overlay.remove(); },
  };
}
