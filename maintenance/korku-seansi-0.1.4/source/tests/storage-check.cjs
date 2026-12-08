'use strict';
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), vm = require('node:vm');
const { atomicJSON, readJSON } = require('../bridge/storage.cjs');
const source = fs.readFileSync(path.join(__dirname, '../bridge/storage.cjs'), 'utf8');

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'market-storage-'));
  const file = path.join(root, 'journal.json'), old = { schema: 1, pending: [{ id: 'keep', amount: 7 }] };
  atomicJSON(file, old);
  t.after(() => {
    const resolved = fs.realpathSync(root);
    assert.equal(path.dirname(resolved), fs.realpathSync(os.tmpdir()));
    fs.rmSync(resolved, { recursive: true });
  });
  return { root, file, old, next: { schema: 1, pending: [{ id: 'keep', amount: 7 }, { id: 'new', amount: 3 }] } };
}
function injected(overrides = {}) {
  const calls = { open: 0, write: 0, flush: 0, close: 0, renames: [], waits: [], unlinks: [] };
  const io = Object.create(fs);
  for (const [method, key] of [['openSync', 'open'], ['writeFileSync', 'write'], ['fsyncSync', 'flush'], ['closeSync', 'close']])
    io[method] = (...args) => { calls[key]++; return (overrides[method] || fs[method])(...args); };
  io.renameSync = (...args) => { calls.renames.push(args); return (overrides.renameSync || fs.renameSync)(...args); };
  io.unlinkSync = file => { calls.unlinks.push(file); return (overrides.unlinkSync || fs.unlinkSync)(file); };
  const module = { exports: {} };
  vm.runInNewContext(source, { module, require: name => name === 'node:fs' ? io : require(name),
    Int32Array, SharedArrayBuffer, Atomics: { wait: (...args) => { calls.waits.push(args[3]); return 'timed-out'; } } });
  return { atomicJSON: module.exports.atomicJSON, calls };
}

for (const code of ['EPERM', 'EACCES', 'EBUSY']) {
  test(code + ' reader contention retries the same complete flushed file, replacing once', t => {
    const f = fixture(t); let attempts = 0;
    const writer = injected({ renameSync(temporary, target) {
      assert.equal(target, f.file); assert.deepEqual(readJSON(target), f.old); assert.deepEqual(readJSON(temporary), f.next);
      if (++attempts < 3) throw Object.assign(new Error('reader contention'), { code });
      fs.renameSync(temporary, target);
    } });
    writer.atomicJSON(f.file, f.next);
    assert.deepEqual(readJSON(f.file), f.next);
    assert.deepEqual(writer.calls.waits, [4, 8]);
    assert.equal(writer.calls.open, 1); assert.equal(writer.calls.write, 1); assert.equal(writer.calls.flush, 1); assert.equal(writer.calls.close, 1);
    assert.equal(new Set(writer.calls.renames.map(row => row[0])).size, 1); assert.equal(writer.calls.renames.length, 3);
    assert.deepEqual(writer.calls.unlinks, []); assert.deepEqual(fs.readdirSync(f.root), ['journal.json']);
  });
  test(code + ' persistent contention stops after eight attempts and preserves the original journal', t => {
    const f = fixture(t), failure = Object.assign(new Error('locked journal'), { code });
    const writer = injected({ renameSync() { throw failure; } });
    assert.throws(() => writer.atomicJSON(f.file, f.next), error => error === failure);
    assert.equal(writer.calls.renames.length, 8); assert.deepEqual(writer.calls.waits, [4, 8, 16, 32, 40, 40, 40]);
    assert.equal(writer.calls.waits.reduce((sum, ms) => sum + ms, 0), 180);
    assert.equal(writer.calls.write, 1); assert.equal(writer.calls.flush, 1);
    assert.deepEqual(readJSON(f.file), f.old); assert.deepEqual(fs.readdirSync(f.root), ['journal.json']);
    assert.equal(writer.calls.unlinks.length, 1); assert.notEqual(writer.calls.unlinks[0], f.file);
  });
}

test('the last permitted retry can succeed without rewriting the journal', t => {
  const f = fixture(t); let attempts = 0;
  const writer = injected({ renameSync(...args) {
    if (++attempts < 8) throw Object.assign(new Error('brief lock'), { code: 'EPERM' });
    fs.renameSync(...args);
  } });
  writer.atomicJSON(f.file, f.next);
  assert.equal(attempts, 8); assert.equal(writer.calls.write, 1); assert.deepEqual(readJSON(f.file), f.next);
});

for (const code of ['EIO', 'ENOENT', 'EXDEV', 'ENOSPC']) test(code + ' is not retried or hidden', t => {
  const f = fixture(t), failure = Object.assign(new Error('permanent storage failure'), { code });
  const writer = injected({ renameSync() { throw failure; } });
  assert.throws(() => writer.atomicJSON(f.file, f.next), error => error === failure);
  assert.equal(writer.calls.renames.length, 1); assert.deepEqual(writer.calls.waits, []);
  assert.deepEqual(readJSON(f.file), f.old); assert.deepEqual(fs.readdirSync(f.root), ['journal.json']);
});

test('flush failure never publishes partial data or starts rename retries', t => {
  const f = fixture(t), failure = Object.assign(new Error('flush failed'), { code: 'EIO' });
  const writer = injected({ fsyncSync() { throw failure; } });
  assert.throws(() => writer.atomicJSON(f.file, f.next), error => error === failure);
  assert.equal(writer.calls.close, 1); assert.deepEqual(writer.calls.renames, []); assert.deepEqual(writer.calls.waits, []);
  assert.deepEqual(readJSON(f.file), f.old); assert.deepEqual(fs.readdirSync(f.root), ['journal.json']);
});

test('temporary cleanup failure does not mask the original rename error or delete the valid journal', t => {
  const f = fixture(t), failure = Object.assign(new Error('original rename failure'), { code: 'EPERM' });
  const writer = injected({ renameSync() { throw failure; }, unlinkSync() { throw Object.assign(new Error('cleanup denied'), { code: 'EACCES' }); } });
  assert.throws(() => writer.atomicJSON(f.file, f.next), error => error === failure);
  assert.deepEqual(readJSON(f.file), f.old); assert.equal(fs.readdirSync(f.root).length, 2);
  assert.notEqual(writer.calls.unlinks[0], f.file);
});

test('normal atomically created and replaced files retain valid JSON and leave no staging files', t => {
  const f = fixture(t), fresh = path.join(f.root, 'fresh.json');
  atomicJSON(fresh, f.old); atomicJSON(fresh, f.next);
  assert.deepEqual(readJSON(fresh), f.next); assert.deepEqual(readJSON(f.file), f.old);
  assert.deepEqual(fs.readdirSync(f.root).sort(), ['fresh.json', 'journal.json']);
});
