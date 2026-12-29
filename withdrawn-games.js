const withdrawnGames = new Set(['snow-war', 'gelene-gecene', 'bacak-temizleme']);

export function isWithdrawnGame(id) {
    return withdrawnGames.has(id);
}
