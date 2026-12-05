'use strict';
const path=require('node:path');
const esbuild=require(process.env.TIKMNG_ESBUILD||'D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/esbuild');
esbuild.buildSync({entryPoints:[path.join(__dirname,'serve.cjs')],outfile:path.join(__dirname,'host.cjs'),bundle:true,platform:'node',format:'cjs',target:'node20',external:['sharp'],legalComments:'none'});
require('./build-widget.cjs');
