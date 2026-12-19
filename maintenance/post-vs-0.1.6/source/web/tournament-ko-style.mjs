const styles = ['claw', 'mouth', 'shatter', 'eggs', 'giftbox', 'snowdrop', 'candy'];

export function chooseTournamentKoStyle(previous) {
  const choices = styles.filter(style => style !== previous);
  return choices[Math.floor(Math.random() * choices.length)];
}

export function tournamentKoStyle(state) {
  if (state.lastKO?.final && state.lastKO?.champion && state.currentMatch?.loser &&
      state.lastKO.champion.username === state.currentMatch?.winner?.username)
    return ['santa', 'heart'].includes(state.lastKO.style) ? state.lastKO.style : 'duel';
  const style = state.lastKO?.style;
  return styles.includes(style) ? style : styles[0];
}
