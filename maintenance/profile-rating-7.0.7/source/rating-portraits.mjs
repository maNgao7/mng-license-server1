import fs from 'node:fs';
import path from 'node:path';
import engine from './rating-portrait-engine.cjs';
import tekeTek from './rating-teke-tek-portraits.cjs';
import identityTools from './portrait-identity.cjs';
import policy from './portrait-policy.cjs';
const {portraitIdentity, candidateIdentity, samePortrait} = identityTools;
const clean = value => String(value || '').replace(/^@+/, '').toLowerCase();
const valid = value => /^[a-z0-9_.]{1,64}$/.test(value);

// Teke Tek 0.5.18 source lanes and byte cache; this owns no LIVE connection.
export class RatingPortraits {
  constructor({folder, render, download, now = Date.now, onChange = () => {}, lookup = true, sourcesEngine = engine}) {
    this.now = now; this.onChange = onChange; this.closed = false; this.folder = folder;
    this.guard = policy.createPortraitGuard({now}); this.people = new Map(); this.tasks = new Set();
    this.bytes = new engine.PortraitCache(folder, {download, now});
    try {
      const saved = JSON.parse(fs.readFileSync(path.join(folder, 'people.json'), 'utf8'));
      if (saved.schema === 1) for (const row of saved.rows || []) {
        if (!valid(row?.username) || !row.image || !this.bytes.file(row.image.split('/').at(-1))) continue;
        const size = this.bytes.info(row.image);
        this.people.set(row.username, {...row, avatarWidth: Math.min(size.width, size.height)});
        this.guard.observe(row.username, row.url);
      }
    } catch {}
    const cache = {
      lookup: name => this.people.get(name), observationIdentity: name => this.guard.peek(name)?.identity || '',
      hasFreshOriginal: name => { const row = this.people.get(name); return row?.avatarWidth >= 512 && this.now() - row.checkedAt < 600000; },
      applyOriginals: (name, groups, options) => this.apply(name, groups, options),
      prioritizeOriginals: groups => { for (const group of groups) void this.bytes.get(group.urls, {priority: true}); }
    };
    const ProfileSources = class extends sourcesEngine.ProfileSources {
      constructor(options) { super({...options, render}); }
    };
    this.originals = lookup ? tekeTek.createTekeTekPortraits({cache, engine: {ProfileSources}, now}) : null;
  }
  track(task) { this.tasks.add(task); void task.finally(() => this.tasks.delete(task)); return task; }
  observe(username, data = {}, {selected = false} = {}) {
    username = clean(username); if (!valid(username) || this.closed) return;
    const groups = engine.portraitCandidates(data), token = this.guard.observe(username, groups[0]?.urls[0] || '');
    const candidates = samePortrait(groups, token.identity);
    // Start the event URL before any public/shared source lookup can block it.
    if (candidates.length) {
      const preview = candidates.findLast(group => group.rank <= 2) || candidates[0];
      void this.track(this.apply(username, [preview], {token, priority: selected}));
      if (candidates.length > 1) void this.track(this.apply(username, candidates, {token, priority: true}));
    }
    this.originals?.lookup(username, {selectedPortrait: selected, visiblePortrait: true});
    return this.people.get(username);
  }
  async apply(username, groups, {token = this.guard.observe(username, groups[0]?.urls[0] || ''), selectedPortrait, priority = false, forceRefresh = false} = {}) {
    // Teke Tek checks the observation generation around the entire source lookup.
    const nextIdentity = candidateIdentity(groups);
    if (!nextIdentity || this.closed || !this.guard.current(username, token)) return;
    if (nextIdentity !== token.identity) {
      if (this.guard.peek(username)?.retired.includes(nextIdentity)) return;
      token = this.guard.observe(username, groups[0].urls[0], {authoritative: true});
    }
    for (const group of samePortrait(groups, token.identity)) {
      const image = await this.bytes.get(group.urls, {priority: priority || !!selectedPortrait?.(), forceRefresh});
      if (!image || this.closed || !this.guard.current(username, token)) continue;
      const size = this.bytes.info(image), width = Math.min(size.width, size.height), old = this.people.get(username);
      if (old?.identity === token.identity && old.avatarWidth > width) continue;
      const row = {username, identity: token.identity, url: group.urls[0], image, avatarWidth: width, checkedAt: this.now()};
      this.people.set(username, row);
      while (this.people.size > 1500) this.people.delete(this.people.keys().next().value);
      this.save();
      if (old?.image !== image || old?.identity !== row.identity) this.onChange(username, this.source(username));
    }
  }
  source(username) {
    const row = this.people.get(clean(username));
    return row ? '/api/image?rating=1&user=' + encodeURIComponent(row.username) + '&photo=' + encodeURIComponent(row.identity) + '&v=' + row.image.split('/').at(-1) : '';
  }
  photo(username) {
    const row = this.people.get(clean(username)); return row && this.bytes.file(row.image.split('/').at(-1));
  }
  save() {
    try { const file = path.join(this.folder, 'people.json'); fs.writeFileSync(file + '.tmp', JSON.stringify({schema: 1, rows: [...this.people.values()]})); fs.renameSync(file + '.tmp', file); } catch {}
  }
  async idle(username) { await this.originals?.idle(clean(username)); await Promise.all([...this.tasks]); }
  close() { this.closed = true; this.originals?.close(); this.bytes.close(); }
}
