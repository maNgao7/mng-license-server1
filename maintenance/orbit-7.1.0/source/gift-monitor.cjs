'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHmac, randomBytes, randomUUID } = require('node:crypto');
const { createGiftNormalizer } = require('./runtime/gift-normalizer.cjs');
const { readProfile } = require('./runtime/pk-profiles.cjs');

const DEFAULT_IDS = ['5269', '5319', '5658', '5303'];
const RECENT_LIMIT = 100;
const HEX = /^[a-f0-9]{64}$/;
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const integer = value => Number.isSafeInteger(value) && value >= 0;
const flag = value => [true, 1, '1', 'true'].includes(value);
const historical = value => ['initial', 'isInitial', 'replay', 'isReplay', 'historical',
  'isHistorical', 'isTest', 'test', 'synthetic'].some(key => flag(value?.[key]));

function failure(code, message) {
  return Object.assign(new Error(message), { code });
}

function giftId(value) {
  if (typeof value !== 'string' && !Number.isSafeInteger(value)) return '';
  const text = String(value).trim();
  return /^\d{1,20}$/.test(text) && BigInt(text) > 0n ? BigInt(text).toString() : '';
}

function exactKeys(value, keys) {
  return value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

function writeFlushed(file, text) {
  const fd = fs.openSync(file, 'wx', 0o600);
  try {
    try {
      fs.writeFileSync(fd, text, 'utf8');
      fs.fsyncSync(fd);
    } finally {
      fs.closeSync(fd);
    }
  } catch (error) {
    // We own this exclusive temp file, including a partially written one.
    // A cleanup failure is detected by persist and disables subsequent writes.
    try { fs.unlinkSync(file); } catch {}
    throw error;
  }
}

/**
 * Display-only gift totals. No connection, player, scoring or profile state.
 * Slots are zero-based. configure accepts 1..4 IDs or {id}/{giftId} rows.
 * defaultGiftIds applies only to a new store; saved selections always win.
 * All mutations are synchronous and become visible only after durable writes.
 * .bak mirrors the committed revision; it is never silently replayed as an
 * older ledger. Missing/damaged/divergent files or interrupted writes require
 * explicit recovery (GIFT_MONITOR_RECOVERY_REQUIRED), never an empty ledger.
 */
function createGiftMonitor({ file, catalog, maxReceipts = 50000, defaultGiftIds = DEFAULT_IDS } = {}) {
  if (typeof file !== 'string' || !file.trim()) throw new TypeError('A gift monitor file is required.');
  if (!Number.isSafeInteger(maxReceipts) || maxReceipts < 1) throw new TypeError('maxReceipts must be positive.');
  const rows = Array.isArray(catalog) ? catalog : catalog?.entries;
  if (!Array.isArray(rows)) throw new TypeError('A gift catalog array is required.');
  const gifts = new Map();
  for (const row of rows) {
    const id = giftId(row?.id ?? row?.giftId);
    if (!id || gifts.has(id)) continue;
    gifts.set(id, {
      id,
      name: typeof row.name === 'string' ? row.name.slice(0, 128) : '',
      coins: integer(row.coins) ? row.coins : 0,
      image: typeof row.image === 'string' ? row.image.slice(0, 2048) : '',
    });
  }
  const normalize = createGiftNormalizer({ readProfile, portraitCandidates: () => [] });
  const main = path.resolve(file), backup = main + '.bak';
  const temporary = main + '.tmp', backupTemporary = backup + '.tmp';
  const recoveryError = () => failure('GIFT_MONITOR_RECOVERY_REQUIRED',
    'Gift monitor files need explicit recovery; counting is disabled to prevent replay.');
  let closed = false, committed;

  function selections(value) {
    if (!Array.isArray(value) || value.length < 1 || value.length > 4)
      throw new TypeError('One to four gift slots are required.');
    const ids = value.map((row, slot) => {
      if (row && typeof row === 'object' && Object.hasOwn(row, 'slot') && row.slot !== slot)
        throw new TypeError('Gift slot indexes must match their zero-based positions.');
      const id = giftId(row && typeof row === 'object' ? row.id ?? row.giftId : row);
      if (!id || !gifts.has(id)) throw new TypeError('Each slot must select a positive gift ID from the catalog.');
      return id;
    });
    if (new Set(ids).size !== ids.length) throw new TypeError('Gift IDs must be unique.');
    return ids;
  }

  function validate(value) {
    if (!exactKeys(value, ['schemaVersion', 'revision', 'key', 'slots', 'recent', 'receipts', 'streaks'])
      || value.schemaVersion !== 1 || !integer(value.revision) || !HEX.test(value.key)) throw recoveryError();
    try { selections(value.slots); } catch { throw recoveryError(); }
    if (value.slots.some(row => !exactKeys(row, ['id', 'count']) || row.id !== giftId(row.id) || !integer(row.count)))
      throw recoveryError();
    if (!Array.isArray(value.receipts) || value.receipts.length > maxReceipts
      || value.receipts.some(key => typeof key !== 'string' || !HEX.test(key))
      || new Set(value.receipts).size !== value.receipts.length) throw recoveryError();
    if (!Array.isArray(value.streaks) || value.streaks.length > maxReceipts
      || value.streaks.some(row => !Array.isArray(row) || row.length !== 2 || typeof row[0] !== 'string'
        || !HEX.test(row[0]) || !integer(row[1]) || row[1] < 1)
      || new Set(value.streaks.map(row => row[0])).size !== value.streaks.length) throw recoveryError();
    if (!Array.isArray(value.recent) || value.recent.length > RECENT_LIMIT
      || value.recent.some(row => !exactKeys(row, ['id', 'giftId', 'count', 'at'])
        || typeof row.id !== 'string' || !UUID.test(row.id)
        || row.giftId !== giftId(row.giftId) || !integer(row.count) || row.count < 1 || !integer(row.at)))
      throw recoveryError();
    return value;
  }

  // The backup is prepared first, then the primary rename is the commit point.
  // A failed primary rename restores the previous backup before allowing retry.
  // An interrupted transaction leaves a temp file or differing mirror, which
  // startup rejects. Neither receipt nor streak entries are ever evicted.
  function persist(next) {
    if (closed) throw recoveryError();
    if (committed === undefined) {
      if ([main, backup, temporary, backupTemporary].some(candidate => fs.existsSync(candidate))) {
        closed = true;
        throw recoveryError();
      }
    } else {
      try {
        if (fs.readFileSync(main, 'utf8') !== committed || fs.readFileSync(backup, 'utf8') !== committed
          || fs.existsSync(temporary) || fs.existsSync(backupTemporary)) throw recoveryError();
      } catch {
        closed = true;
        throw recoveryError();
      }
    }
    const serialized = JSON.stringify(next) + '\n';
    let backupMoved = false, ownTemporary = false, ownBackupTemporary = false;
    try {
      writeFlushed(temporary, serialized);
      ownTemporary = true;
      writeFlushed(backupTemporary, serialized);
      ownBackupTemporary = true;
      fs.renameSync(backupTemporary, backup);
      ownBackupTemporary = false;
      backupMoved = true;
      fs.renameSync(temporary, main);
      ownTemporary = false;
    } catch {
      try {
        if (ownBackupTemporary) fs.unlinkSync(backupTemporary);
        if (backupMoved) {
          if (committed === undefined) fs.unlinkSync(backup);
          else {
            writeFlushed(backupTemporary, committed);
            fs.renameSync(backupTemporary, backup);
          }
        }
        if (ownTemporary) fs.unlinkSync(temporary);
        // Partial writes can leave an owned temp even when writeFlushed throws.
        if (fs.existsSync(temporary) || fs.existsSync(backupTemporary)) closed = true;
      } catch {
        closed = true;
      }
      throw failure('GIFT_MONITOR_WRITE_FAILED', 'Gift monitor write failed; no display count was applied.');
    }
    committed = serialized;
  }

  let state;
  try {
    if (fs.existsSync(temporary) || fs.existsSync(backupTemporary)) throw recoveryError();
    const hasMain = fs.existsSync(main), hasBackup = fs.existsSync(backup);
    if (hasMain !== hasBackup) throw recoveryError();
    if (hasMain) {
      committed = fs.readFileSync(main, 'utf8');
      if (fs.readFileSync(backup, 'utf8') !== committed) throw recoveryError();
      state = validate(JSON.parse(committed));
    }
  } catch {
    throw recoveryError();
  }
  if (!state) {
    state = { schemaVersion: 1, revision: 0, key: randomBytes(32).toString('hex'),
      slots: selections(defaultGiftIds).map(id => ({ id, count: 0 })), recent: [], receipts: [], streaks: [] };
    fs.mkdirSync(path.dirname(main), { recursive: true });
    persist(state);
  }
  let receipts = new Set(state.receipts), streaks = new Map(state.streaks);
  const digest = value => createHmac('sha256', state.key).update(JSON.stringify(value)).digest('hex');

  function commit(next) {
    if (closed) throw recoveryError();
    if (!Number.isSafeInteger(state.revision + 1)) throw failure('GIFT_MONITOR_OVERFLOW', 'Gift monitor revision capacity reached.');
    next.revision = state.revision + 1;
    persist(next);
    state = next;
    receipts = new Set(state.receipts);
    streaks = new Map(state.streaks);
  }

  function snapshot() {
    return { schemaVersion: 1, revision: state.revision,
      slots: state.slots.map((row, slot) => ({ slot, ...gifts.get(row.id), count: row.count })),
      recent: state.recent.map(row => ({ ...row })) };
  }

  // Project immediately after shared normalization. Identity and portrait
  // fields never enter state, receipts, snapshots, or returned display events.
  function envelope(payload, { roomId, username, isDelta }) {
    const room = typeof roomId === 'string' || typeof roomId === 'bigint' || Number.isSafeInteger(roomId)
      ? String(roomId).trim() : '';
    if (!room || room === '0' || room.length > 256) return null;
    const event = normalize(payload, { roomId: room, isDelta });
    if (!event) return null;
    const id = giftId(event.giftId);
    if (!id) return null;
    const channel = typeof username === 'string' ? username.trim().replace(/^@/, '').toLowerCase() : '';
    return { giftId: id, count: event.repeatCount,
      aliases: [...new Set(event.eventAliases.map(alias => digest([channel, room, 'event', alias])))],
      streak: event.streakId ? digest([channel, room, event.uniqueId, id, 'streak', event.streakId]) : '' };
  }

  return {
    snapshot,
    configure(slots) {
      if (closed) throw recoveryError();
      const ids = selections(slots);
      if (ids.length === state.slots.length && ids.every((id, slot) => state.slots[slot].id === id)) return snapshot();
      commit({ ...state,
        slots: ids.map((id, slot) => ({ id, count: state.slots[slot]?.id === id ? state.slots[slot].count : 0 })),
        recent: state.recent.filter(row => ids.includes(row.giftId)) });
      return snapshot();
    },
    reset() {
      if (closed) throw recoveryError();
      if (state.recent.length || state.slots.some(row => row.count))
        commit({ ...state, slots: state.slots.map(row => ({ id: row.id, count: 0 })), recent: [] });
      return snapshot();
    },
    ingest(payload, { roomId, isDelta = false, username, isTest = false } = {}) {
      if (closed) throw recoveryError();
      // Test previews belong to the client and cannot consume a live receipt.
      if (flag(isTest) || historical(payload) || historical(payload?.common)) return null;
      const event = envelope(payload, { roomId, username, isDelta });
      if (!event) return null;
      const unseen = event.aliases.filter(key => !receipts.has(key));
      const previous = event.streak ? streaks.get(event.streak) || 0 : 0;
      const count = event.streak ? Math.max(0, event.count - previous)
        : unseen.length === event.aliases.length ? event.count : 0;
      if (!unseen.length && !count) return null;
      if (receipts.size + unseen.length > maxReceipts
        || event.streak && !streaks.has(event.streak) && streaks.size >= maxReceipts)
        throw failure('GIFT_MONITOR_CAPACITY', 'Gift monitor receipt capacity reached; no old receipts were dropped.');
      const slot = state.slots.findIndex(row => row.id === event.giftId);
      if (slot >= 0 && !Number.isSafeInteger(state.slots[slot].count + count))
        throw failure('GIFT_MONITOR_OVERFLOW', 'Gift display count capacity reached.');
      const display = count && slot >= 0
        ? { id: randomUUID(), giftId: event.giftId, count, at: Date.now() } : null;
      const nextStreaks = new Map(streaks);
      if (event.streak) nextStreaks.set(event.streak, Math.max(previous, event.count));
      commit({ ...state,
        slots: state.slots.map((row, index) => ({ id: row.id, count: row.count + (index === slot ? count : 0) })),
        recent: display ? [...state.recent, display].slice(-RECENT_LIMIT) : state.recent,
        receipts: [...receipts, ...unseen], streaks: [...nextStreaks] });
      return display ? { ...display } : null;
    },
  };
}

module.exports = { createGiftMonitor };
