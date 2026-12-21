'use strict';

const fs = require('node:fs');
const path = require('node:path');

const MAX_PORTRAIT_BYTES = 5 * 1024 * 1024;
const versionPattern = /^portrait-([a-f0-9-]{36})\.png$/;

function createLauncherPortraitReader(appData, now = Date.now) {
  return createPortraitIndexReader(appData && path.join(appData, 'mng-tiktok-game', 'widget-portraits-v1'), now);
}

function createPortraitIndexReader(directory, now = Date.now) {
  const index = directory && path.join(directory, 'people-v1.json');
  let nextCheck = 0, indexVersion = '', people = new Map();

  function refresh() {
    if (!index || now() < nextCheck) return;
    nextCheck = now() + 1000;
    try {
      const data = fs.lstatSync(index);
      if (!data.isFile() || data.isSymbolicLink() || data.size > 1024 * 1024) return;
      const version = [data.mtimeMs, data.ctimeMs, data.size].join(':');
      if (version === indexVersion) return;
      const saved = JSON.parse(fs.readFileSync(index, 'utf8'));
      if (saved.schemaVersion !== 1 || !Array.isArray(saved.people)) return;
      const next = new Map();
      for (const row of saved.people.slice(-1500)) {
        if (!/^[a-z0-9_.]{1,64}$/.test(row?.username) || !Number.isFinite(row.width)
          || row.width < 1 || row.width > 8192) continue;
        const filename = /^\/widget\/gift-assets\/(portrait-[a-f0-9-]{36}\.png)$/.exec(row.image || '')?.[1];
        if (filename) next.set(row.username, { ...row, filename });
      }
      people = next;
      indexVersion = version;
    } catch { /* The Launcher may be writing a new snapshot. */ }
  }

  function file(filename) {
    const id = versionPattern.exec(filename)?.[1];
    if (!directory || !id) return null;
    for (const extension of ['png', 'jpg', 'webp']) {
      const filename = path.join(directory, id + '.' + extension);
      try {
        const stat = fs.lstatSync(filename);
        if (stat.isFile() && !stat.isSymbolicLink() && stat.size > 0 && stat.size <= MAX_PORTRAIT_BYTES)
          return { filename, mtimeMs: stat.mtimeMs };
      } catch { /* Try the next supported original format. */ }
    }
    return null;
  }

  return {
    lookup(username) {
      refresh();
      const row = people.get(username);
      if (!row) return null;
      const found = file(row.filename);
      return found ? { ...row, mtimeMs: found.mtimeMs } : null;
    },
    read(filename) {
      const found = file(filename);
      try { return found ? fs.readFileSync(found.filename) : null; }
      catch { return null; }
    },
  };
}

module.exports = { createLauncherPortraitReader, createPortraitIndexReader, MAX_PORTRAIT_BYTES };
