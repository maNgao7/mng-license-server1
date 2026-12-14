'use strict';
const fs = require('node:fs');
const { validateRules, LIMITS } = require('./actions.cjs');

const MAX_PENDING = 128, DRAIN_BUDGET = 8, MAX_ENTRY_BYTES = 8192;

// Persist normalized actions, never incoming LIVE packets. The native command
// keeps the original action ID on every retry, including after an inbox write
// succeeded but publishing the shorter pending list failed.
function createOutgoing(file, { write, send, onAccepted = () => {}, io = fs, limit = MAX_PENDING, budget = DRAIN_BUDGET, snapshotState, restoreState, stateVersion }) {
  let pending = [], loaded = false, dirty = false, error = '', persistedVersion;
  function fail(message, cause) {
    error = message + (cause ? ': ' + cause.message : '');
    throw new Error(error);
  }
  function checked(action) {
    if (!action || action.type !== 'action' || !/^[a-f0-9]{64}$/.test(action.id)
        || !Number.isSafeInteger(action.amount) || action.amount < 1 || action.amount > LIMITS.actionAmount)
      throw new Error('Geçersiz bekleyen eylem.');
    validateRules([{ giftId: '1', action: action.action, amount: 1, level: action.level }]);
    const bytes = JSON.stringify(action);
    if (Buffer.byteLength(bytes) > MAX_ENTRY_BYTES) throw new Error('Bekleyen eylem çok büyük.');
    return JSON.parse(bytes);
  }
  function load() {
    if (loaded) return;
    try {
      if (io.existsSync(file)) {
        if (io.statSync(file).size > MAX_PENDING * MAX_ENTRY_BYTES + 32 * 1024 * 1024) throw new Error('Bekleyen eylem kaydı çok büyük.');
        const saved = JSON.parse(io.readFileSync(file, 'utf8'));
        if (saved.schema !== 1 || !Array.isArray(saved.pending) || saved.pending.length > limit)
          throw new Error('Bekleyen eylem kaydı doğrulanamadı.');
        const restored = saved.pending.map(checked);
        if (new Set(restored.map(action => action.id)).size !== restored.length) throw new Error('Tekrarlanan bekleyen eylem kimliği.');
        if (Object.hasOwn(saved, 'normalization') && restoreState) restoreState(saved.normalization);
        pending = restored;
      }
      loaded = true; error = ''; persistedVersion = stateVersion?.();
      for (const action of pending) onAccepted(action);
    } catch (cause) { fail('Bekleyen eylem kaydı okunamadı; kayıt korundu', cause); }
  }
  function publish(next) {
    try {
      write(file, { schema: 1, pending: next, ...(snapshotState ? { normalization: snapshotState() } : {}) });
      persistedVersion = stateVersion?.();
    }
    catch (cause) { fail('Bekleyen eylemler kaydedilemedi; uygulamayı kapatmayın', cause); }
  }
  function save() {
    load();
    if (dirty || stateVersion && persistedVersion !== stateVersion()) { publish(pending); dirty = false; }
  }
  return {
    load, save,
    get count() { return pending.length; },
    get error() { return error; },
    get unsaved() { return dirty || Boolean(stateVersion && persistedVersion !== stateVersion()); },
    accept(normalize) {
      load();
      // Reserve capacity BEFORE normalization consumes a receipt. Stop LIVE on
      // overflow, keeping every previously accepted action; never evict a head.
      if (pending.length >= limit) fail('Bekleyen eylem kuyruğu dolu; yayın durduruldu.');
      const action = normalize();
      if (!action) { save(); return false; }
      if (pending.some(existing => existing.id === action.id)) return false;
      pending.push(checked(action)); dirty = true;
      save();
      onAccepted(action);
      return true;
    },
    flush() {
      save();
      for (let sent = 0; pending.length && sent < budget; sent++) {
        try { if (send(pending[0]) === false) break; }
        catch (cause) { fail('Eylem teslimi bekliyor', cause); }
        const next = pending.slice(1);
        // Cleanup is committed only AFTER the atomic, flushed inbox write.
        // On cleanup failure retain the head in memory and on disk for replay.
        publish(next); pending = next;
      }
      error = '';
    }
  };
}
module.exports = { createOutgoing, MAX_PENDING, DRAIN_BUDGET };
