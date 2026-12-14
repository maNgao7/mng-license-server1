'use strict';
const path = require('node:path');
const { createRequire } = require('node:module');

// Staged packages first. Optional existing installations are development inputs,
// never baked into the release. Do not import Launcher account/settings files.
function installed(name, env = process.env) {
  try { return require.resolve(name); } catch {}
  const roots = [env.ANT_NODE_MODULES, env.BALLOON_NODE_MODULES,
    path.resolve(__dirname, '../runtime/node_modules'),
    path.resolve(__dirname, '../../runtime/node_modules')].filter(Boolean);
  for (const root of roots) {
    try { return createRequire(path.join(path.resolve(root), '__ant_resolver.cjs')).resolve(name); }
    catch {}
  }
  throw new Error(`Missing staged ${name}; stage runtime/node_modules or supply ANT_NODE_MODULES.`);
}
module.exports = { installed };
