'use strict';

const games = new Set(['snow-war', 'gelene-gecene', 'bacak-temizleme']);
module.exports = id => games.has(id);
