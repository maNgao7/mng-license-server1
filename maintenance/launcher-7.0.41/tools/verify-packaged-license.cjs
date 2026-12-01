'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');

// Inspect shipped bytes, not an external repair file or the build source alone.
const source = path.resolve(__dirname, '..');
const archive = path.resolve(process.argv[2] || '');
assert.ok(process.argv[2], 'Pass the shipped resources/app.asar');
const fd = fs.openSync(archive, 'r');
const header = Buffer.alloc(16);
fs.readSync(fd, header, 0, 16, 0);
const headerLength = header.readUInt32LE(12);
assert.ok(headerLength > 0 && headerLength < 16 * 1024 * 1024, 'Invalid ASAR header');
const headerBytes = Buffer.alloc(headerLength);
fs.readSync(fd, headerBytes, 0, headerLength, 16);
const tree = JSON.parse(headerBytes.toString('utf8'));
function read(name) {
    const entry = name.split('/').reduce((node, key) => node?.files?.[key], tree);
    assert.ok(entry && !entry.unpacked, 'Required file missing from app.asar: ' + name);
    const size = Number(entry.size), offset = Number(entry.offset);
    assert.ok(Number.isSafeInteger(size) && size >= 0 && Number.isSafeInteger(offset) && offset >= 0);
    const bytes = Buffer.alloc(size);
    assert.equal(fs.readSync(fd, bytes, 0, size, 8 + header.readUInt32LE(4) + offset), size);
    return bytes;
}
try {
    const matched = ['main.js', 'preload.js', 'lib/license-server.cjs', 'license-server.txt'];
    const hash = bytes => createHash('sha256').update(bytes).digest('hex');
    for (const name of matched) assert.equal(hash(read(name)), hash(fs.readFileSync(path.join(source, name))), name + ' differs from reviewed source');
    const manifest = JSON.parse(read('package.json'));
    assert.equal(manifest.version, '7.0.41');
    assert.equal(read('license-server.txt').toString('utf8').trim(), 'https://mng-license-server1.onrender.com');
    assert.ok(read('main.js').toString('utf8').includes("require('./lib/license-server.cjs').resolveLicenseServer"));
    console.log(JSON.stringify({ passed: true, version: manifest.version, archive, matched, embeddedHttpsServer: true }));
} finally { fs.closeSync(fd); }
