'use strict';
const path = require('node:path');
const { createRequire } = require('node:module');

// Read installed dependencies; never import launcher settings or account files.
const previewRuntime = path.resolve(__dirname,
  '../../../../work/ring-release-7038/game/Ring/resources/app/runtime/shared');
function installed(name, env = process.env) {
  const roots = [env.BALLOON_NODE_MODULES,
    path.join(env.BALLOON_LIVE_RUNTIME || previewRuntime, 'runtime/node_modules')].filter(Boolean);
  try { return require.resolve(name); } catch {}
  for (const root of roots) {
    try { return createRequire(path.join(path.resolve(root), '__balloon_resolver.cjs')).resolve(name); }
    catch {}
  }
  throw new Error(`Missing installed ${name}; set BALLOON_NODE_MODULES to an existing node_modules directory.`);
}
module.exports = { installed };
