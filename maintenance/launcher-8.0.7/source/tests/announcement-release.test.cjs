'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const previous = path.resolve(root, '../../launcher-8.0.6/source');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));

test('8.0.7 changes version/build metadata while keeping every locked dependency identical to 8.0.6', () => {
    const pkg = read(path.join(root, 'package.json')), old = read(path.join(previous, 'package.json'));
    const lock = read(path.join(root, 'package-lock.json')), prior = read(path.join(previous, 'package-lock.json'));
    assert.deepEqual([pkg.version, lock.version, lock.packages[''].version], ['8.0.7', '8.0.7', '8.0.7']);
    assert.equal(pkg.build.directories.output, 'D:/TikMnG-Orbit-Preview-20261206/launcher-8.0.7');
    assert.deepEqual(pkg.dependencies, old.dependencies);
    assert.deepEqual(pkg.devDependencies, old.devDependencies);
    lock.version = prior.version;
    lock.packages[''].version = prior.packages[''].version;
    assert.deepEqual(lock, prior);
    assert.equal(pkg.build.electronVersion, '31.7.7');
});

test('8.0.7 preserves all game catalogs, entry points, widgets and native compatibility bytes', () => {
    const files = ['main.js', 'preload.js', 'license-server.txt'];
    function collect(relative) {
        for (const entry of fs.readdirSync(path.join(previous, relative), { withFileTypes: true })) {
            const name = relative + '/' + entry.name;
            if (entry.isDirectory()) collect(name);
            else if (entry.isFile()) files.push(name);
        }
    }
    collect('lib'); collect('renderer');
    // The baseline currently carries this same fix; excluding the one owned
    // module also permits main to restore the immutable 8.0.6 archive later.
    for (const relative of files.filter(name => name !== 'lib/game-announcements.cjs'))
        assert.deepEqual(fs.readFileSync(path.join(root, relative)), fs.readFileSync(path.join(previous, relative)), relative);
});
