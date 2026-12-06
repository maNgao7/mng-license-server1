'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const NAME = 'TikMNG-Havuc-Gezegeni-Hediyeler';
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

// Only the bundled user-supplied PNG can be exported. Request text never
// determines a source, destination or filename; existing downloads stay intact.
function exportGiftPoster(source, downloads) {
  const bytes = fs.readFileSync(source);
  if (bytes.length < 24 || bytes.length > 16 * 1024 * 1024
      || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a'
      || bytes.toString('ascii', 12, 16) !== 'IHDR')
    throw new Error('Paketli hediye görseli okunamadı.');
  const folder = path.resolve(downloads), hash = digest(bytes);
  fs.mkdirSync(folder, { recursive: true });
  for (let i = 0; i < 100; i++) {
    const file = path.join(folder, NAME + (i ? '-' + (i + 1) : '') + '.png');
    try { fs.writeFileSync(file, bytes, { flag: 'wx' }); return file; }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const stat = fs.lstatSync(file);
      if (stat.isFile() && !stat.isSymbolicLink() && stat.size === bytes.length
          && digest(fs.readFileSync(file)) === hash) return file;
    }
  }
  throw new Error('İndirilenler klasöründe bu görsel için boş dosya adı bulunamadı.');
}
module.exports = { exportGiftPoster };
