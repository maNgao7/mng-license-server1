const DURATION = 400;

// Keep the departing seat in the display briefly while the authoritative
// roster updates immediately. The next frame can replace it after the effect.
export function createSeatRemovalEffect(render) {
  let latest, seen, timer;
  return {
    update(state, findSeat) {
      latest = state;
      const event = state.lastRemoval;
      let seat;
      if (event && event.id !== seen) seat = findSeat(event);
      seen = event?.id;
      if (seat && !seat.hasAttribute('data-departing') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        seat.dataset.departing = '';
        seat.setAttribute('aria-hidden', 'true');
        seat.querySelectorAll('button').forEach(button => { button.disabled = true; });
        const hit = seat.ownerDocument.createElement('i');
        hit.className = 'tournament-seat-impact';
        hit.setAttribute('aria-hidden', 'true');
        hit.append(seat.ownerDocument.createElement('b'));
        seat.append(hit);
        clearTimeout(timer);
        timer = setTimeout(() => {
          timer = undefined;
          render(latest);
        }, DURATION);
      }
      if (!timer) render(state);
    },
    destroy() { clearTimeout(timer); timer = undefined; },
  };
}
