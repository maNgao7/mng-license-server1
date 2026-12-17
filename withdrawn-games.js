const withdrawnGames = new Set(['snow-war', 'gelene-gecene']);

export function isWithdrawnGame(id) {
    return withdrawnGames.has(id);
}
