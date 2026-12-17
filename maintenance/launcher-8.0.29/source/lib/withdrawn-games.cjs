'use strict';

const games = new Set(['snow-war', 'gelene-gecene']);
module.exports = id => games.has(id);
