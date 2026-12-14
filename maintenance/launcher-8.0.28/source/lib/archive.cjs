'use strict';

const fs = require('./game-file-system.cjs');
const path = require('node:path');
const { promisify } = require('node:util');
const { pipeline } = require('node:stream/promises');
const yauzl = require('yauzl');
const { assertSafePath, ensureDirectory, safeRelativePath, throwIfAborted } = require('./download.cjs');

const openZip = promisify(yauzl.open);
const MAX_EXTRACTED_BYTES = 12 * 1024 ** 3;

async function extractGameArchive(zipPath, destination, { signal } = {}) {
    const root = assertSafePath(destination);
    ensureDirectory(root);
    if ((await fs.promises.readdir(root)).length) throw new Error('Paket yalnızca boş bir geçici klasöre açılabilir.');
    throwIfAborted(signal);
    const zip = await openZip(assertSafePath(zipPath), {
        lazyEntries: true, autoClose: false, strictFileNames: true, validateEntrySizes: true
    });

    let bytes = 0;
    let entries = 0;
    try {
        await new Promise((resolve, reject) => {
            zip.on('error', reject);
            zip.once('end', resolve);
            zip.on('entry', entry => {
                extractEntry(entry).then(() => zip.readEntry(), reject).catch(reject);
            });
            zip.readEntry();
        });
    } finally {
        zip.close();
    }

    async function extractEntry(entry) {
        throwIfAborted(signal);
        const mode = (entry.externalFileAttributes >>> 16) & 0xffff;
        const type = mode & 0xf000;
        const isDirectory = entry.fileName.endsWith('/') || type === 0x4000 ||
            (entry.versionMadeBy >>> 8 === 0 && entry.externalFileAttributes === 16);
        const name = safeRelativePath(entry.fileName.replace(/\/$/, ''));
        if ((type && type !== 0x4000 && type !== 0x8000) || (entry.generalPurposeBitFlag & 1))
            throw new Error('Paket güvenli olmayan bir dosya veya bağlantı içeriyor.');
        if (name.startsWith('__MACOSX/')) return;
        if (++entries > 100000 || (bytes += entry.uncompressedSize) > MAX_EXTRACTED_BYTES)
            throw new Error('Paket açılma sınırını aşıyor.');

        const target = assertSafePath(path.join(root, name));
        await fs.promises.mkdir(isDirectory ? target : path.dirname(target), { recursive: true });
        if (isDirectory) return;
        const stream = await promisify(zip.openReadStream.bind(zip))(entry);
        await pipeline(stream, fs.createWriteStream(target, { flags: 'wx', mode: mode & 0o777 || 0o644 }), { signal });
    }
}

module.exports = { extractGameArchive };
