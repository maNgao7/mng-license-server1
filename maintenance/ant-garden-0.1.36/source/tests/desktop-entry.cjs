'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {isDesktopEntry}=require('../desktop.cjs');
const root=path.resolve(__dirname,'..');
assert.equal(isDesktopEntry(['electron.exe',root],root),true);
assert.equal(isDesktopEntry(['electron.exe',path.join(root,'desktop.cjs')],root),true);
assert.equal(isDesktopEntry(['electron.exe',path.join(root,'tests/game-live-check.cjs')],root),false);
assert.equal(isDesktopEntry(['electron.exe'],root),false);
console.log('PASS: desktop directory/file starts; imported diagnostic stays passive');
