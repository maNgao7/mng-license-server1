'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const renameWait = new Int32Array(new SharedArrayBuffer(4));

function replaceAtomic(temporary, file) {
  for (let attempt = 0; ; attempt++) {
    try { fs.renameSync(temporary, file); return; }
    catch (error) {
      // Windows readers can briefly omit FILE_SHARE_DELETE. Retry only the
      // replacement of this same flushed file, never the action or whole write.
      // Match the native writer's bounded 8 attempts / 180 ms total wait.
      if (!['EPERM', 'EACCES', 'EBUSY'].includes(error.code) || attempt >= 7) throw error;
      Atomics.wait(renameWait, 0, 0, Math.min(40, 4 * 2 ** attempt));
    }
  }
}

function readJSON(file, maximum = 65536) {
  if (fs.statSync(file).size > maximum) throw new Error(`JSON exceeds ${maximum} bytes: ${path.basename(file)}`);
  return JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}
function atomicJSON(file, value) {
  const temporary = file + '.' + randomUUID() + '.tmp';
  let fd, writeError;
  try {
    fd = fs.openSync(temporary, 'wx');
    fs.writeFileSync(fd, JSON.stringify(value));
    fs.fsyncSync(fd); fs.closeSync(fd); fd = undefined;
    replaceAtomic(temporary, file);
  } catch (error) {
    writeError = error;
    throw error;
  } finally {
    try { if (fd !== undefined) fs.closeSync(fd); }
    catch (error) { if (!writeError) throw error; }
    try { if (fs.existsSync(temporary)) fs.unlinkSync(temporary); }
    catch (error) { if (!writeError) throw error; }
  }
}
// Read at most limit+1 matching entries; do not allocate an unbounded directory list.
function entries(directory, matches, limit) {
  const found = [], dir = fs.opendirSync(directory);
  try {
    let row;
    while ((row = dir.readSync())) {
      if (matches(row.name)) {
        if (!row.isFile()) throw new Error('Expected a regular control file: ' + row.name);
        found.push(row.name);
        if (found.length > limit) throw new Error('Control directory capacity reached: ' + path.basename(directory));
      }
    }
  } finally { dir.closeSync(); }
  return found.sort();
}
function acquireLock(file) {
  const owner = { pid: process.pid, nonce: randomUUID() };
  for (let attempt = 0; attempt < 2; attempt++) {
    let fd;
    try { fd = fs.openSync(file, 'wx'); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const previous = readJSON(file, 1024);
      if (!Number.isSafeInteger(previous.pid) || previous.pid < 1) throw new Error('Invalid bridge owner lock; inspect ' + file);
      let alive = true;
      try { process.kill(previous.pid, 0); } catch (cause) { if (cause.code === 'ESRCH') alive = false; }
      if (alive) throw new Error('A bridge already owns this game or data directory.');
      fs.unlinkSync(file); // A dead process cannot own a LIVE session.
      continue;
    }
    try { fs.writeFileSync(fd, JSON.stringify(owner)); fs.fsyncSync(fd); }
    finally { fs.closeSync(fd); }
    return () => {
      if (fs.existsSync(file) && readJSON(file, 1024).nonce === owner.nonce) fs.unlinkSync(file);
    };
  }
  throw new Error('Cannot acquire bridge ownership.');
}
module.exports = { readJSON, atomicJSON, entries, acquireLock };
