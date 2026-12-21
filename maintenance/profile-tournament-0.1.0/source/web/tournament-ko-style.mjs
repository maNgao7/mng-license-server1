const styles = ['claw', 'mouth', 'shatter', 'eggs'];

export function chooseTournamentKoStyle(previous) {
  const choices = styles.filter(style => style !== previous);
  return choices[Math.floor(Math.random() * choices.length)];
}

export function tournamentKoMatch(state) {
  const match = state.currentMatch;
  if (!match || state.phase !== 'ko') return match;
  // The KO result is authoritative even when a frame omits the duplicated
  // winner/loser fields on currentMatch (for example during recovery).
  return { ...match, winner: match.winner ?? state.lastKO?.winner,
    loser: match.loser ?? state.lastKO?.loser };
}

export function tournamentKoStyle(state) {
  const match = tournamentKoMatch(state);
  if (state.lastKO?.final && state.lastKO?.champion && match?.loser &&
      state.lastKO.champion.username === match?.winner?.username)
    return ['santa', 'heart'].includes(state.lastKO.style) ? state.lastKO.style : 'duel';
  const style = state.lastKO?.style;
  return styles.includes(style) ? style : styles[0];
}
