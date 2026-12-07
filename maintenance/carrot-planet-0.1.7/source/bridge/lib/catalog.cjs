'use strict';
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_CATALOG = path.resolve(__dirname, '../../../balloon-house/mod/art/gifts.json');
function canonicalId(value) {
  if (typeof value !== 'string' && !Number.isSafeInteger(value)) return '';
  const id = String(value).trim();
  return /^\d{1,20}$/.test(id) && BigInt(id) > 0n ? BigInt(id).toString() : '';
}
function normalizeCatalog(rows) {
  const unique = new Map();
  for (const raw of Array.isArray(rows) ? rows : []) {
    if (!raw || typeof raw !== 'object') continue;
    const id = canonicalId(raw.id ?? raw.giftId ?? raw.gift_id);
    if (!id) continue;
    const name = [raw.name, raw.giftName, raw.gift_name].find(v => typeof v === 'string' && v.trim());
    const coins = raw.coins ?? raw.diamondCount ?? raw.diamond_count;
    const row = { id, name: name ? name.trim().slice(0, 128) : '',
      coins: Number.isSafeInteger(coins) && coins >= 0 ? coins : null, icon: raw.icon === true };
    const prior = unique.get(id);
    unique.set(id, prior ? { id, name: prior.name || row.name, coins: prior.coins ?? row.coins,
      icon: prior.icon || row.icon } : row);
  }
  return [...unique.values()];
}
function mergeCatalog(local, live) {
  const merged = new Map(normalizeCatalog(local).map(gift => [gift.id, gift]));
  for (const gift of normalizeCatalog(live)) {
    const cached = merged.get(gift.id);
    // Current room metadata wins when supplied. Only the vetted local catalog
    // can advertise icons: live booleans/URLs never acquire file-read authority.
    merged.set(gift.id, { id: gift.id, name: gift.name || cached?.name || '',
      coins: gift.coins ?? cached?.coins ?? null, icon: cached?.icon === true });
  }
  return [...merged.values()]
    .sort((a, b) => (a.coins ?? Infinity) - (b.coins ?? Infinity)
      || a.name.localeCompare(b.name, 'tr') || a.id.localeCompare(b.id));
}
function loadCatalog(file = DEFAULT_CATALOG) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
  if (!Array.isArray(raw)) throw new Error('Yerel hediye kataloğu geçersiz.');
  const iconRoot = path.join(path.dirname(file), 'gifts');
  const files = new Map(), cache = new Map();
  const entries = normalizeCatalog(raw);
  for (const row of raw) {
    const id = canonicalId(row?.id ?? row?.giftId);
    if (!id || row.icon !== `res://mod/art/gifts/${id}.png` || files.has(id)) continue;
    const candidate = path.join(iconRoot, `${id}.png`);
    if (!fs.existsSync(candidate)) continue;
    const real = fs.realpathSync(candidate), root = fs.realpathSync(iconRoot);
    const relative = path.relative(root, real);
    if (relative.startsWith('..') || path.isAbsolute(relative)) continue;
    files.set(id, real);
  }
  for (const gift of entries) gift.icon = files.has(gift.id);
  if (!entries.length) throw new Error('Yerel hediye kataloğu boş.');
  return {
    entries,
    // Renderer supplies only an ID; it cannot read an arbitrary path or URL.
    icon(value) {
      const id = canonicalId(value), iconFile = files.get(id);
      if (!iconFile) return '';
      if (cache.has(id)) return cache.get(id);
      if (fs.statSync(iconFile).size > 131072) return '';
      const bytes = fs.readFileSync(iconFile);
      if (!bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return '';
      const data = 'data:image/png;base64,' + bytes.toString('base64');
      cache.set(id, data);
      return data;
    }
  };
}
module.exports = { DEFAULT_CATALOG, canonicalId, normalizeCatalog, mergeCatalog, loadCatalog };
