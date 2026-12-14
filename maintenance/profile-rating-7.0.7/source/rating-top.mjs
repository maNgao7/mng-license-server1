import fs from 'node:fs';
const identity = value => typeof value === 'string' ? value.trim().replace(/^@+/, '').toLowerCase() : '';
const valid = value => /^[a-z0-9_.]{1,64}$/.test(value);
const score = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 10;

// A rating is a 0–10 average, never a win count or a gift/coin total.
export class RatingTop {
  constructor(file) {
    this.file = file; this.rows = new Map(); this.nextId = 1;
    try {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (saved.schema !== 1 || !Array.isArray(saved.rows)) return;
      for (const row of saved.rows.slice(0, 5000)) {
        const id = identity(row?.uniqueId);
        if (!valid(id) || !score(row.ortalama)) continue;
        const old = this.rows.get(id);
        if (old && old.ortalama >= row.ortalama) continue;
        const rowId = Number.isSafeInteger(row.id) && row.id > 0 && row.id < Number.MAX_SAFE_INTEGER && ![...this.rows.values()].some(other => other.id === row.id) ? row.id : this.nextId;
        this.nextId = Math.max(this.nextId, rowId + 1);
        this.rows.set(id, {id: rowId, uniqueId: id, nickname: String(row.nickname || id).slice(0, 100),
          profilePictureUrl: typeof row.profilePictureUrl === 'string' ? row.profilePictureUrl.slice(0, 4096) : '',
          ortalama: row.ortalama, oySayisi: Number.isSafeInteger(row.oySayisi) && row.oySayisi >= 0 ? row.oySayisi : 0});
      }
    } catch {}
  }
  snapshot() { return [...this.rows.values()].sort((a,b) => b.ortalama - a.ortalama || a.id - b.id).map(row => ({...row})); }
  save() {
    const temp = this.file + '.tmp';
    try { fs.writeFileSync(temp, JSON.stringify({schema: 1, rows: this.snapshot()}), {mode: 0o600}); fs.renameSync(temp, this.file); this.storageError = false; }
    catch { this.storageError = true; }
  }
  record(profile, average, votes = 0, {manual = false} = {}) {
    const id = identity(profile?.uniqueId);
    if (!valid(id) || !score(average) || !Number.isSafeInteger(votes) || votes < 0) return false;
    const old = this.rows.get(id), row = old || {id: this.nextId++, uniqueId: id, profilePictureUrl: '', ortalama: average, oySayisi: votes};
    if (!old || manual || average > row.ortalama) { row.ortalama = average; row.oySayisi = votes; }
    row.nickname = String(profile.nickname || row.nickname || id).slice(0, 100);
    if (typeof profile.profilePictureUrl === 'string' && profile.profilePictureUrl) row.profilePictureUrl = profile.profilePictureUrl.slice(0, 4096);
    this.rows.set(id, row); this.save(); return true;
  }
  remove(id) {
    const row = [...this.rows.values()].find(row => row.id === id);
    if (!row) return false;
    this.rows.delete(row.uniqueId); this.save(); return true;
  }
  refresh(profile) {
    const row = this.rows.get(identity(profile?.uniqueId));
    if (!row) return;
    if (profile.profilePictureUrl) row.profilePictureUrl = profile.profilePictureUrl;
    if (profile.nickname) row.nickname = String(profile.nickname).slice(0, 100);
    this.save();
  }
}
