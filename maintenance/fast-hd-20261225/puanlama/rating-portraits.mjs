import fs from 'node:fs';
import path from 'node:path';
import engine from './rating-portrait-engine.cjs';
import tekeTek from './rating-teke-tek-portraits.cjs';
import identityTools from './portrait-identity.cjs';
import policy from './portrait-policy.cjs';
const {candidateIdentity, samePortrait} = identityTools;
const clean = value => String(value || '').replace(/^@+/, '').toLowerCase();
const valid = value => /^[a-z0-9_.]{1,64}$/.test(value);
const renditions = groups => {
  const distinct = new Set(groups.map(group => group.urls[0]));
  for (const group of groups) if (distinct.size < 6 && group.urls[1]) distinct.add(group.urls[1]);
  return [...distinct].slice(0, 6);
};

// Teke Tek 0.5.18 source lanes and byte cache; this owns no LIVE connection.
export class RatingPortraits {
  constructor({folder, render, download, now = Date.now, onChange = () => {}, lookup = true, sourcesEngine = engine}) {
    this.now = now; this.onChange = onChange; this.closed = false; this.folder = folder;
    this.guard = policy.createPortraitGuard({now}); this.people = new Map(); this.tasks = new Set();
    this.observations = new Map();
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
      hasFreshOriginal: name => { const row = this.ready(name); return row?.avatarWidth >= 512 && this.now() - row.checkedAt < 600000; },
      applyOriginals: (name, groups, options) => this.apply(name, groups, options),
      prioritizeOriginals: (groups, name) => {
        const token = this.guard.peek(name);
        const [url] = renditions(samePortrait(groups, token?.identity));
        if (url) void this.bytes.get([url], {priority: true, owner: name});
      }
    };
    const ProfileSources = class extends sourcesEngine.ProfileSources {
      constructor(options) { super({...options, render}); }
    };
    this.originals = lookup ? tekeTek.createTekeTekPortraits({cache, engine: {ProfileSources}, canRender: !!render, now}) : null;
  }
  track(task) { this.tasks.add(task); void task.finally(() => this.tasks.delete(task)); return task; }
  observe(username, data = {}, {selected = false, visible = true, forceRefresh = false} = {}) {
    username = clean(username); if (!valid(username) || this.closed) return;
    const groups = engine.portraitCandidates(data);
    const token = this.guard.observe(username, groups[0]?.urls[0] || '');
    const matches = samePortrait(groups, token.identity);
    const previous = this.observations.get(username);
    const observed = matches.length ? matches : previous?.identity === token.identity ? previous.groups : [];
    const signature = JSON.stringify(observed);
    const now = this.now();
    if (observed.length && (signature !== previous?.signature || selected && !previous.selected || now - previous.at > 5000)) {
      this.observations.delete(username);
      this.observations.set(username, {signature, identity: token.identity, groups: observed, selected, at: now});
      while (this.observations.size > 1500) this.observations.delete(this.observations.keys().next().value);
      void this.track(this.apply(username, observed, {token, priority: selected}));
    }
    this.originals?.lookup(username, {selectedPortrait: selected, visiblePortrait: visible, forceRefresh});
    return this.ready(username);
  }
  async apply(username, groups, {token = this.guard.observe(username, ''), selectedPortrait, priority = false} = {}) {
    if (this.closed || !this.guard.current(username, token)) return;
    let matches = samePortrait(groups, token.identity);
    if (!matches.length) {
      const nextIdentity = candidateIdentity(groups);
      if (!nextIdentity || this.guard.peek(username)?.retired.includes(nextIdentity)) return;
      token = this.guard.observe(username, groups[0].urls[0], {authoritative: true});
      matches = samePortrait(groups, token.identity);
    }
    const urls = renditions(matches);
    const preferred = urls[0];
    // An event thumbnail and each existing rendition can finish independently.
    // Keep the reserved download slots for the preferred sources of selected profiles.
    const preview = matches.findLast(group => group.rank <= 2)?.urls[0];
    if (preview && preview !== preferred && urls.includes(preview)) {
      urls.splice(urls.indexOf(preview), 1);
      urls.splice(1, 0, preview);
    }
    await Promise.all(urls.map(async url => {
      const visible = priority || !!selectedPortrait?.();
      const image = await this.bytes.get([url], {priority: visible && url === preferred, owner: username, visible});
      if (!image || this.closed || !this.guard.current(username, token)) return;
      const size = this.bytes.info(image), width = Math.min(size.width, size.height), old = this.people.get(username);
      if (!width || old?.identity === token.identity && old.avatarWidth >= width) return;
      const row = {username, identity: token.identity, url, image, avatarWidth: width, checkedAt: this.now()};
      this.people.set(username, row);
      while (this.people.size > 1500) this.people.delete(this.people.keys().next().value);
      this.save();
      this.onChange(username, this.source(username));
    }));
  }
  ready(username) {
    username = clean(username);
    const row = this.people.get(username);
    return row?.identity === this.guard.peek(username)?.identity ? row : undefined;
  }
  source(username) {
    const row = this.ready(username);
    return row ? '/api/image?rating=1&user=' + encodeURIComponent(row.username) + '&photo=' + encodeURIComponent(row.identity) + '&v=' + row.image.split('/').at(-1) : '';
  }
  photo(username, identity) {
    const row = this.ready(username);
    return row && (!identity || identity === row.identity) ? this.bytes.file(row.image.split('/').at(-1)) : undefined;
  }
  save() {
    try { const file = path.join(this.folder, 'people.json'); fs.writeFileSync(file + '.tmp', JSON.stringify({schema: 1, rows: [...this.people.values()]})); fs.renameSync(file + '.tmp', file); } catch {}
  }
  async idle(username) { await this.originals?.idle(clean(username)); await Promise.all([...this.tasks]); }
  close() { this.closed = true; this.originals?.close(); this.bytes.close(); }
}
