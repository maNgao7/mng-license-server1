'use strict';
const fs=require('node:fs'),path=require('node:path');
const esbuild=require(process.env.TIKMNG_ESBUILD||'D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/esbuild');
const output=esbuild.buildSync({entryPoints:[path.join(__dirname,'dist/widget.mjs')],bundle:true,write:false,format:'iife',platform:'browser',target:'chrome110',minify:true});
fs.writeFileSync(path.join(__dirname,'dist/widget-bundle.js'),fs.readFileSync(path.join(__dirname,'dist/assets/lucide.js'),'utf8')+'\n'+output.outputFiles[0].text);
console.log('Widget browser bundle ready.');
