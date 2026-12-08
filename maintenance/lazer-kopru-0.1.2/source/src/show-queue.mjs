const TYPES = new Set(['name', 'heart', 'rabbit', 'butterfly']);
const MAX_SHOWS = 100;
const MAX_EVENT_IDS = 4096;

// Count Unicode code points, never UTF-16 halves. NFC preserves Turkish letters.
function cleanText(value) {
  return Array.from(value.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').trim())
    .slice(0, 40).join('');
}

function checkTime(now) {
  if (!Number.isFinite(now)) throw new TypeError('now must be finite milliseconds');
}

/**
 * Manual show queue; caller owns IDs and the clock.
 * enqueue({ id, type, text?, duration = 8, source = 'manual', sender? }, now)
 * returns { ok: true, id } or { ok: false, reason }. duration is seconds.
 * sender is optional display text; source is an opaque nonempty string.
 * update(now), skip(now), and clear() return detached snapshots.
 * snapshot(now) is read-only; call update(now) to advance expired shows.
 * length includes current. upcoming excludes current. Backward clocks clamp
 * to the last mutation time. No timers, callbacks, randomness, or persistence.
 */
export class ShowQueue {
  #current = null;
  #upcoming = [];
  #seen = new Set();
  #now = -Infinity;

  enqueue(event, now) {
    checkTime(now);
    if (!event || typeof event !== 'object' || Array.isArray(event)) {
      return { ok: false, reason: 'invalid-event' };
    }
    const { id, type, text = '', duration = 8, source = 'manual', sender } = event;
    if (typeof id !== 'string' || !id.trim()) {
      return { ok: false, reason: 'invalid-id' };
    }
    // IDs are opaque: do not change their namespace or normalize their contents.
    if (this.#seen.has(id)) return { ok: false, reason: 'duplicate-id' };
    if (!TYPES.has(type)) return { ok: false, reason: 'invalid-type' };
    if (!Number.isFinite(duration) || duration < 2 || duration > 30) {
      return { ok: false, reason: 'invalid-duration' };
    }
    if (typeof text !== 'string') return { ok: false, reason: 'invalid-text' };
    const displayText = cleanText(text);
    if (type === 'name' && !displayText) return { ok: false, reason: 'empty-name' };
    if (typeof source !== 'string' || !source.trim()) {
      return { ok: false, reason: 'invalid-source' };
    }
    if (sender !== undefined && typeof sender !== 'string') {
      return { ok: false, reason: 'invalid-sender' };
    }

    // Expired shows free capacity before a new event is admitted. Rejections
    // never consume an ID, so a caller may retry a queue-full event later.
    this.#advance(now);
    if (this.#upcoming.length + Number(this.#current !== null) >= MAX_SHOWS) {
      return { ok: false, reason: 'queue-full' };
    }
    const show = { id, type, text: displayText, duration, durationMs: duration * 1000, source };
    if (sender !== undefined) show.sender = cleanText(sender);
    this.#seen.add(id);
    if (this.#seen.size > MAX_EVENT_IDS) {
      this.#seen.delete(this.#seen.values().next().value);
    }
    if (this.#current) this.#upcoming.push(show);
    else this.#current = { ...show, startedAt: this.#now };
    return { ok: true, id };
  }

  update(now) {
    this.#advance(now);
    return this.snapshot(this.#now);
  }

  // First catch up to now, then skip the show that is active at that time.
  skip(now) {
    this.#advance(now);
    if (this.#current) {
      const next = this.#upcoming.shift();
      this.#current = next ? { ...next, startedAt: this.#now } : null;
    }
    return this.snapshot(this.#now);
  }

  // Intentionally retain replay protection, including IDs of canceled shows.
  clear() {
    this.#current = null;
    this.#upcoming = [];
    return this.snapshot(Number.isFinite(this.#now) ? this.#now : 0);
  }

  snapshot(now) {
    checkTime(now);
    const time = Math.max(now, this.#now);
    let current = null;
    if (this.#current) {
      const elapsedMs = Math.min(this.#current.durationMs, Math.max(0, time - this.#current.startedAt));
      current = { ...this.#current, elapsedMs, progress: elapsedMs / this.#current.durationMs };
    }
    return {
      current,
      upcoming: this.#upcoming.map(show => ({ ...show })),
      length: this.#upcoming.length + Number(current !== null),
    };
  }

  #advance(now) {
    checkTime(now);
    this.#now = Math.max(now, this.#now);
    // At most 100 shows exist. Anchor each successor to the exact deadline,
    // not the render frame, so late updates preserve every show's time slot.
    for (let remaining = MAX_SHOWS; this.#current && remaining > 0; remaining -= 1) {
      const deadline = this.#current.startedAt + this.#current.durationMs;
      if (this.#now < deadline) break;
      const next = this.#upcoming.shift();
      this.#current = next ? { ...next, startedAt: deadline } : null;
    }
  }
}
