import { mountDust } from './tournament-dust.mjs';

const render = mountDust(document.querySelector('canvas'));
async function refresh() {
  try {
    const response = await fetch('./api/tournament/dust', { cache: 'no-store', signal: AbortSignal.timeout(2500) });
    if (response.ok) render(await response.json());
  } catch {
    render({ speed: 0, intensity: 0 });
  } finally {
    setTimeout(refresh, 750);
  }
}
void refresh();
