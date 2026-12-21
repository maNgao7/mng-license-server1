import { followPostBar, mountDuelWidget } from './post-widget-view.mjs';
import { mountTournamentWidget } from './tournament-widget.mjs';
import { mountTournamentGifts } from './tournament-gifts.mjs';
import { mountTournamentSound } from './tournament-sfx.mjs';
import { mountTournamentWinners, tournamentStandingsViews } from './tournament-winners.mjs';
import { mountJoinQueueWidget } from './join-queue-widget.mjs';

const requested = new URL(location.href).searchParams.get('view');
const prefix = location.pathname.split('/widget/')[0];
function scopeWidgetAssets(value) {
  if (!prefix) return value;
  if (typeof value === 'string') return value.startsWith('/widget/') ? prefix + value : value;
  if (Array.isArray(value)) return value.map(scopeWidgetAssets);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, scopeWidgetAssets(item)]));
}
const viewMode = requested === 'tournament' ? 'tournament' : ['bar', 'votes'].includes(requested) ? requested : 'profiles';
if (requested === 'queue') {
  const endpoint = prefix + '/widget/state?type=post-vs&view=queue';
  const queue = mountJoinQueueWidget(document, { stateUrl: endpoint, streamUrl: endpoint + '&transport=events' });
  window.addEventListener('pagehide', () => queue.destroy(), { once: true });
} else if (requested === 'tournament-gifts') {
  const endpoint = prefix + '/widget/state?type=post-vs&view=tournament-gifts';
  const gifts = mountTournamentGifts(document, {
    stateUrl: endpoint,
    streamUrl: endpoint + '&transport=events',
    giftImageUrl: id => prefix + '/widget/gift-assets/' + id + '.png',
    scopeImage: scopeWidgetAssets,
  });
  window.addEventListener('pagehide', () => gifts.destroy(), { once: true });
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
} else if (tournamentStandingsViews.includes(requested)) {
  const endpoint = prefix + '/widget/state?type=post-vs&view=' + requested;
  const widget = mountTournamentWinners({
    streamUrl: endpoint + '&transport=events',
    stateUrl: endpoint,
    view: requested,
    scopeImage: scopeWidgetAssets,
  });
  window.addEventListener('pagehide', () => widget.destroy(), { once: true });
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
} else if (viewMode === 'tournament') {
  document.body.classList.add('tournament-view');
  const endpoint = prefix + '/widget/state?type=post-vs&view=tournament';
  const sound = mountTournamentSound({ autoplay: true });
  const tournament = mountTournamentWidget(document, { streamUrl: endpoint + '&transport=events', stateUrl: endpoint,
    onRender(state) { sound.setVolume(state.volume ?? 100); sound.render(state); } });
  window.addEventListener('pagehide', () => { tournament.destroy(); sound.destroy(); }, { once: true });
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
} else if (viewMode === 'bar' || viewMode === 'votes') {
  const view = mountDuelWidget(document, {viewMode});
  const endpoint = prefix + '/widget/state?type=post-vs&view=' + viewMode;
  const stop = followPostBar({ viewMode, stateUrl: endpoint, streamUrl: endpoint + '&transport=events',
    render: state => view.render(scopeWidgetAssets(state)) });
  window.addEventListener('pagehide', () => { stop(); view.destroy(); }, { once: true });
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
} else {
const view = mountDuelWidget(document, {viewMode});
const endpoint = prefix + '/widget/state?type=post-vs&view=' + viewMode;
let received = false;
const stream = new EventSource(endpoint + '&transport=events');
stream.onmessage = event => {
  try { view.render(scopeWidgetAssets(JSON.parse(event.data))); received = true; } catch {}
};
fetch(endpoint, {cache:'no-store'}).then(response => response.json()).then(snapshot => {
  if (!received) view.render(scopeWidgetAssets(snapshot));
}).catch(() => {});
window.addEventListener('pagehide', () => { stream.close(); view.destroy(); }, {once:true});
}
