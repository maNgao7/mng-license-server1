'use strict';
// Local preparation only. Re-run after the main agent fills the ZIP hash/bytes.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {createHash} = require('node:crypto');
let asar;
try { asar = require('@electron/asar'); }
catch { asar = require('D:/TikMnG-Genel-Guncelleme-20261112/launcher-release/node_modules/@electron/asar'); }
const root = path.resolve(__dirname, '..');
const baseline = 'D:/TikMnG-Launcher-8.0.33-dist/prepackaged';
const output = 'D:/TikMnG-Launcher-8.0.34-dist';
const prepared = path.join(output, 'prepackaged');
const changed = require('../changed-files.json').changed;
const hash = data => createHash('sha256').update(data).digest('hex');

function integrity(data) {
    const blockSize = 4 * 1024 * 1024, blocks = [];
    for (let i = 0; i < data.length; i += blockSize) blocks.push(hash(data.subarray(i, i + blockSize)));
    return {algorithm:'SHA256', hash:hash(data), blockSize, blocks};
}

function entry(header, relative) {
    assert.ok(!relative.includes('..') && !path.isAbsolute(relative));
    let folder = header;
    const parts = relative.split('/');
    for (const part of parts.slice(0, -1)) {
        folder.files ||= {};
        folder = folder.files[part] ||= {files:{}};
    }
    folder.files ||= {};
    return folder.files[parts.at(-1)] ||= {};
}

function prepare() {
    assert.equal(path.resolve(root), path.resolve('D:/TikMnG-Launcher-8.0.34-work'));
    assert.equal(require('../package.json').version, '8.0.34');
    const baseArchive = path.join(baseline, 'resources/app.asar');
    assert.equal(JSON.parse(asar.extractFile(baseArchive, 'package.json')).version, '8.0.33');
    fs.mkdirSync(output, {recursive:true});
    if (!fs.existsSync(prepared)) {
        console.log('Copying the 8.0.33 runtime into the isolated 8.0.34 prepackaged directory.');
        fs.cpSync(baseline, prepared, {recursive:true, force:false, errorOnExist:true,
            filter:file => !/^app-8\.[\d.]+\.asar(?:\.unpacked)?$/.test(path.basename(file))});
    }
    const {header:baseHeader, headerSize} = asar.getRawHeader(baseArchive);
    const header = structuredClone(baseHeader);
    const payloadStart = 8 + headerSize;
    const payloadSize = fs.statSync(baseArchive).size - payloadStart;
    const packed = [], proof = [];
    let appendOffset = payloadSize;
    for (const relative of changed) {
        const bytes = fs.readFileSync(path.join(root, relative));
        const node = entry(header, relative);
        node.size = bytes.length;
        node.integrity = integrity(bytes);
        if (node.unpacked || relative.startsWith('renderer/assets/')) {
            node.unpacked = true;
            delete node.offset;
            const destination = path.join(prepared, 'resources/app.asar.unpacked', relative);
            fs.mkdirSync(path.dirname(destination), {recursive:true});
            fs.copyFileSync(path.join(root, relative), destination);
        } else {
            node.offset = String(appendOffset);
            packed.push(bytes);
            appendOffset += bytes.length;
        }
        proof.push({path:relative, bytes:bytes.length, sha256:hash(bytes), unpacked:node.unpacked === true});
    }
    // Preserve the baseline's payload offsets and every untouched unpacked flag.
    // New packed source bytes are appended; only the ASAR header is replaced.
    const json = Buffer.from(JSON.stringify(header));
    const padded = (json.length + 3) & ~3;
    const headerBuffer = Buffer.alloc(8 + padded);
    headerBuffer.writeUInt32LE(4 + padded, 0);
    headerBuffer.writeUInt32LE(json.length, 4);
    json.copy(headerBuffer, 8);
    const sizeBuffer = Buffer.alloc(8);
    sizeBuffer.writeUInt32LE(4, 0);
    sizeBuffer.writeUInt32LE(headerBuffer.length, 4);
    const archive = path.join(prepared, 'resources/app-8.0.34.asar');
    const temporary = archive + '.tmp';
    const input = fs.openSync(baseArchive, 'r'), target = fs.openSync(temporary, 'w');
    try {
        fs.writeSync(target, sizeBuffer);
        fs.writeSync(target, headerBuffer);
        const buffer = Buffer.alloc(4 * 1024 * 1024);
        for (let position = payloadStart; position < payloadStart + payloadSize;) {
            const count = fs.readSync(input, buffer, 0, Math.min(buffer.length, payloadStart + payloadSize - position), position);
            assert.ok(count > 0);
            fs.writeSync(target, buffer, 0, count);
            position += count;
        }
        for (const bytes of packed) fs.writeSync(target, bytes);
    } finally { fs.closeSync(input); fs.closeSync(target); }
    fs.renameSync(temporary, archive);
    fs.copyFileSync(archive, path.join(prepared, 'resources/app.asar'));
    asar.uncacheAll?.();
    const finalArchive = path.join(prepared, 'resources/app.asar');
    for (const relative of changed)
        assert.deepEqual(asar.extractFile(finalArchive, path.normalize(relative)), fs.readFileSync(path.join(root, relative)), relative);
    assert.equal(JSON.parse(asar.extractFile(finalArchive, 'package.json')).version, '8.0.34');
    const game = JSON.parse(asar.extractFile(finalArchive, path.normalize('lib/published-games.json'))).games.find(game => game.id === 'profile-arena');
    const catalogReady = /^[a-f0-9]{64}$/.test(game.sha256) && !/^0+$/.test(game.sha256)
        && Number.isSafeInteger(game.bytes) && game.bytes > 0;
    fs.writeFileSync(path.join(output, 'archive-proof.json'), JSON.stringify({version:'8.0.34', baseline:'8.0.33',
        preparedAt:new Date().toISOString(), prepared, changed:proof, catalogReady,
        pending:catalogReady ? [] : ['profile-arena.sha256','profile-arena.bytes'],
        installerBuilt:false, published:false}, null, 2) + '\n');
    console.log(JSON.stringify({prepared, changed:changed.length, catalogReady,
        next:catalogReady ? 'Ready for local EXE build.' : 'Fill ZIP sha256/bytes, then re-run this script before EXE build.'}));
}
if (require.main === module) { try { prepare(); } catch (error) { console.error(error); process.exitCode = 1; } }
module.exports = {prepare};
