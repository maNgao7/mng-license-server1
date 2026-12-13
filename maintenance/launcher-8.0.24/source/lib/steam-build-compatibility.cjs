'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const { assertSafePath, hashFile } = require('./download.cjs');

// Only manifest-indexed files enter the private copy. Check the whole source
// index before a different Steam build can start an install or repair.
async function verifySteamBuild(demo, verified, signal) {
    const installed = demo.buildId;
    const expected = verified.manifest.steam.buildId;
    if (typeof installed !== 'string' || !/^\d+$/.test(installed)
        || typeof expected !== 'string' || !/^\d+$/.test(expected)) {
        throw new Error('Steam demo derleme numarası doğrulanamadı.');
    }
    if (installed === expected) return;
    for (const item of verified.base.values()) {
        signal?.throwIfAborted();
        const source = assertSafePath(path.join(demo.directory, item.path));
        const stat = await fs.lstat(source).catch(error => {
            if (error.code !== 'ENOENT') throw error;
            return null;
        });
        if (!stat?.isFile() || stat.size !== item.bytes || await hashFile(source, signal) !== item.sha256) {
            throw new Error(`Steam demo sürümü desteklenmiyor. Kurulu derleme: ${installed}. Paket derlemesi: ${expected}. Eşleşmeyen dosya: ${item.path}. Oyun paketinin güncellemesini kontrol edin.`);
        }
    }
}

module.exports = { verifySteamBuild };
