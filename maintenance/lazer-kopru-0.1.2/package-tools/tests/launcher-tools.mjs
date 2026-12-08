import fs from 'node:fs';
import path from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';

if (!process.env.LASER_LAUNCHER_ROOT) throw Error('Set LASER_LAUNCHER_ROOT to the existing Launcher 8.0.13 source/dependency directory.');
export const launcherRoot = path.resolve(process.env.LASER_LAUNCHER_ROOT);
export const requireLauncher = createRequire(path.join(launcherRoot, 'package.json'));
assert.equal(requireLauncher('./package.json').version, '8.0.13');
export const {createGameLibrary} = requireLauncher('./lib/game-library.cjs');
export const {extractGameArchive} = requireLauncher('./lib/archive.cjs');
export const yauzl = requireLauncher('yauzl');

// Inspect raw names before yauzl's lenient compatibility normalization. Check
// local headers too: central-directory-only assertions miss malformed writers.
export async function archiveNames(file) {
  return new Promise((resolve, reject) => {
    yauzl.open(file, {lazyEntries: true, decodeStrings: false}, (error, zip) => {
      if (error) return reject(error);
      const names = [], localNames = [], fd = fs.openSync(file, 'r');
      let done = false;
      const finish = error => {
        if (done) return;
        done = true;
        fs.closeSync(fd);
        if (error) { zip.close(); reject(error); } else resolve({names, localNames});
      };
      zip.on('error', finish);
      zip.on('end', () => finish());
      zip.on('entry', entry => {
        try {
          const header = Buffer.alloc(30);
          assert.equal(fs.readSync(fd, header, 0, 30, entry.relativeOffsetOfLocalHeader), 30);
          assert.equal(header.readUInt32LE(0), 0x04034b50);
          const name = Buffer.alloc(header.readUInt16LE(26));
          assert.equal(fs.readSync(fd, name, 0, name.length, entry.relativeOffsetOfLocalHeader + 30), name.length);
          names.push(entry.fileName.toString('utf8'));
          localNames.push(name.toString('utf8'));
          zip.readEntry();
        } catch (error) { finish(error); }
      });
      zip.readEntry();
    });
  });
}

export async function strictNames(file) {
  return new Promise((resolve, reject) => {
    yauzl.open(file, {lazyEntries: true, strictFileNames: true, validateEntrySizes: true}, (error, zip) => {
      if (error) return reject(error);
      const names = [];
      zip.on('error', error => { zip.close(); reject(error); });
      zip.on('entry', entry => { names.push(entry.fileName); zip.readEntry(); });
      zip.on('end', () => resolve(names));
      zip.readEntry();
    });
  });
}
