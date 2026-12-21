/** Aşk is a fourth, independent theme. No Love/holiday or gameplay state is changed.
 * Caller owns .ask-mode on the stage and loads tournament-ask.css after tournament.css.
 * ensureAskAtmosphere(activePanel, true) reuses one 24-bubble layer per stage.
 * ensureAskAtmosphere(oldPanel, false) / returnedHandle.destroy() tears it down.
 * renderAskHit(fightPanel, {side:'left', strength:1}) returns an idempotent cancel().
 * Call hits only for new, accepted anonymous impacts; this module has no event replay.
 */
export const MAX_ASK_BUBBLES = 24;
const SVG_NS = 'http://www.w3.org/2000/svg';
const HEART = 'M64 113C53 103 12 79 10 48C8 18 42 8 64 35C86 8 120 18 118 48C116 79 75 103 64 113Z';

// Locally authored hollow glass: translucent body, pearlescent rim, two specular
// arcs and a tiny caustic. No SVG filters, fonts, bitmap assets or external URLs.
function heartArtwork(pearl = false, solid = false) {
  const body = pearl ? '#f9e7ff' : '#ff85b7';
  return `<svg xmlns="${SVG_NS}" viewBox="0 0 128 128" fill="none">
    <defs>
      <radialGradient id="body" cx=".31" cy=".2" r=".91">
        <stop stop-color="#fffaf5" stop-opacity="${solid ? '.97' : '.38'}"/>
        <stop offset=".38" stop-color="${body}" stop-opacity="${solid ? '.94' : '.055'}"/>
        <stop offset=".71" stop-color="#f961a3" stop-opacity="${solid ? '.91' : '.09'}"/>
        <stop offset="1" stop-color="#b94e99" stop-opacity="${solid ? '1' : '.42'}"/>
      </radialGradient>
      <linearGradient id="rim" x1=".12" y1=".08" x2=".83" y2=".95">
        <stop stop-color="#fffaf4"/><stop offset=".28" stop-color="#ffd7f0" stop-opacity=".44"/>
        <stop offset=".52" stop-color="#fa87bc" stop-opacity=".42"/>
        <stop offset=".78" stop-color="#f4e7ff"/><stop offset="1" stop-color="#ffc9e0"/>
      </linearGradient>
    </defs>
    <path d="${HEART}" fill="url(#body)" stroke="url(#rim)" stroke-width="2.3"/>
    <path d="M19 48C17 28 38 22 50 34" stroke="#fffaf7" stroke-width="4.3" stroke-linecap="round" opacity=".86"/>
    <path d="M73 34C85 22 102 28 107 39" stroke="#fff1ff" stroke-width="2.2" stroke-linecap="round" opacity=".66"/>
    <path d="M27 74Q40 91 62 104Q83 92 97 77" stroke="#fff4fb" stroke-width="1.8" stroke-linecap="round" opacity=".47"/>
    <path d="M38 96Q49 108 62 113" stroke="#f1c5ff" stroke-width="2.7" stroke-linecap="round" opacity=".68"/>
    <ellipse cx="25" cy="57" rx="2.1" ry="4" fill="#fffaf8" opacity=".74"/>
  </svg>`;
}

const svgUrl = source => `url("data:image/svg+xml,${encodeURIComponent(source)}")`;
const ROSE_GLASS = svgUrl(heartArtwork());
const PEARL_GLASS = svgUrl(heartArtwork(true));
const PEARL_PULSE = svgUrl(heartArtwork(true, true));
const byContainer = new WeakMap();
const byStage = new WeakMap();
const hits = new WeakMap();
const noop = () => {};

function scopeFor(container) {
  return container.closest?.('.tournament-stage,.tournament-gifts-stage,.winners-panel,.ask-mode') || container;
}

function decorative(doc, className) {
  const element = doc.createElement('div');
  element.className = className;
  element.setAttribute('aria-hidden', 'true');
  return element;
}

function setArtwork(element) {
  element.style.setProperty('--ask-rose-art', ROSE_GLASS);
  element.style.setProperty('--ask-pearl-art', PEARL_GLASS);
  element.style.setProperty('--ask-pulse-art', PEARL_PULSE);
}

function createAtmosphere(container, scope) {
  const layer = decorative(container.ownerDocument, 'ask-atmosphere');
  setArtwork(layer);
  for (let index = 0; index < MAX_ASK_BUBBLES; index++) {
    const bubble = container.ownerDocument.createElement('i');
    bubble.className = 'ask-bubble';
    bubble.dataset.depth = String(index % 3);
    bubble.dataset.pearl = String(index % 4 === 0);
    // Only the outer rails; opaque portraits stay above the whole layer.
    const rail = 1.8 + (index % 4) * 2.3;
    bubble.style.setProperty('--ask-x', `${index % 2 ? 100 - rail : rail}%`);
    bubble.style.setProperty('--ask-size', `${[7.8, 4.6, 2.5][index % 3] + index % 2 * .6}cqw`);
    bubble.style.setProperty('--ask-speed', `${16 + index % 7 * 2.3}s`);
    bubble.style.setProperty('--ask-delay', `${-index * 2.71}s`);
    bubble.style.setProperty('--ask-drift', `${index % 2 ? -1.8 : 1.8}cqw`);
    bubble.style.setProperty('--ask-turn', `${index % 2 ? 11 : -11}deg`);
    layer.append(bubble);
  }
  const state = { container, scope, layer, handle: null };
  state.handle = Object.freeze({
    destroy() {
      if (byStage.get(scope) !== state) return;
      clearAskHit(state.container);
      layer.remove();
      byContainer.delete(state.container);
      byStage.delete(scope);
    },
  });
  return state;
}

/** Idempotent. Does not toggle theme classes or alter existing panel children.
 * Moving to another panel of the same stage moves the existing layer, keeping
 * the total at 24. A late disable call for the old panel cannot remove the new one.
 */
export function ensureAskAtmosphere(container, enabled = true) {
  if (!container?.ownerDocument) return null;
  if (enabled !== true) {
    byContainer.get(container)?.handle.destroy();
    clearAskHit(container);
    return null;
  }
  const scope = scopeFor(container);
  let state = byStage.get(scope);
  if (!state) {
    state = createAtmosphere(container, scope);
    byStage.set(scope, state);
  } else if (state.container !== container) {
    clearAskHit(state.container);
    byContainer.delete(state.container);
    state.container = container;
  }
  byContainer.set(container, state);
  if (state.layer.parentElement !== container) container.prepend(state.layer);
  return state.handle;
}

/** Clears only this panel's hit (or all hits when called with the stage). */
export function clearAskHit(container) {
  if (!container) return;
  const scope = scopeFor(container);
  const hit = hits.get(scope);
  if (hit && (hit.container === container || scope === container)) hit.cancel();
}

/** One compact, pearlescent heart impact. side identifies the RECEIVING side.
 * Bounds: one live hit per stage, <=18 fragments, 1020ms including cleanup.
 * No timers/animation frames are used by the continuous atmosphere.
 */
export function renderAskHit(container, { side = 'left', strength = 1 } = {}) {
  if (!container?.ownerDocument || !container.closest?.('.ask-mode') || !['left', 'right'].includes(side)) return noop;
  const scope = scopeFor(container);
  hits.get(scope)?.cancel();
  if (container.closest?.('[data-paused]')) return noop;
  const doc = container.ownerDocument;
  const view = doc.defaultView;
  const reduced = Boolean(view?.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const weight = Number.isFinite(strength) ? Math.min(3, Math.max(1, strength)) : 1;
  const duration = reduced ? 260 : 940;
  const layer = decorative(doc, 'ask-hit');
  layer.dataset.side = side;
  layer.dataset.reduced = String(reduced);
  setArtwork(layer);
  layer.style.setProperty('--ask-hit-duration', `${duration}ms`);
  layer.style.setProperty('--ask-hit-weight', String(1 + (weight - 1) * .14));
  const pulse = decorative(doc, 'ask-hit-pulse');
  const ring = decorative(doc, 'ask-hit-ring');
  layer.append(ring, pulse);
  if (!reduced) {
    const count = Math.min(18, 12 + Math.round(weight * 2));
    for (let index = 0; index < count; index++) {
      const fragment = doc.createElement('i');
      fragment.className = 'ask-hit-fragment';
      // Arcs expand vertically into the top/bottom gutters, not across faces.
      const angle = (index * 137.508) * Math.PI / 180;
      fragment.style.setProperty('--ask-dx', `${(Math.cos(angle) * (2 + index % 3)).toFixed(2)}cqw`);
      fragment.style.setProperty('--ask-dy', `${(Math.sin(angle) * (8 + index % 4 * 2)).toFixed(2)}cqw`);
      fragment.style.setProperty('--ask-fragment-size', `${1.1 + index % 4 * .5}cqw`);
      fragment.style.setProperty('--ask-fragment-turn', `${index * 41 % 120 - 60}deg`);
      fragment.style.setProperty('--ask-fragment-delay', `${index % 3 * 28}ms`);
      fragment.dataset.pearl = String(index % 3 === 0);
      layer.append(fragment);
    }
  }
  let timer;
  let active = true;
  const schedule = view?.setTimeout?.bind(view) || globalThis.setTimeout;
  const unschedule = view?.clearTimeout?.bind(view) || globalThis.clearTimeout;
  const cancel = () => {
    if (!active) return;
    active = false;
    unschedule(timer);
    layer.removeEventListener('animationend', onEnd);
    layer.remove();
    if (hits.get(scope)?.cancel === cancel) hits.delete(scope);
  };
  const onEnd = event => {
    if (event.target === layer) cancel();
  };
  layer.addEventListener('animationend', onEnd);
  hits.set(scope, { container, cancel });
  container.append(layer);
  // Also removes a hit when CSS is absent, a panel is replaced or motion pauses.
  timer = schedule(cancel, duration + 80);
  return cancel;
}
