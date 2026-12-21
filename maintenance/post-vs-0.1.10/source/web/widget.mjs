import { followPostBar, mountDuelWidget } from './widget-view.mjs';
import { mountProfilePicker } from './profile-picker.mjs';
import { mountTournamentWidget } from './tournament-widget.mjs';
import { mountTournamentGifts } from './tournament-gifts.mjs';
import { mountTournamentWinners, tournamentStandingsViews } from './tournament-winners.mjs';
import { mountJoinQueueWidget } from './join-queue-widget.mjs';

const page = new URL(location.href);
const requested=page.searchParams.get('view');
const viewMode=requested==='tournament'?'tournament':['bar','votes'].includes(requested)?requested:'profiles';
if (requested === 'queue') {
  const embedded = page.searchParams.get('preview') === '1' && window.parent !== window;
  const queue = mountJoinQueueWidget(document, { stateUrl: './api/state?view=queue', streamUrl: './api/events?view=queue', connect: !embedded });
  const receive = event => {
    if (event.source === window.parent && event.origin === location.origin && event.data?.type === 'post-vs-queue') queue.render(event.data.state);
  };
  if (embedded) {
    window.addEventListener('message', receive);
    fetch('./api/state?view=queue', {cache:'no-store'}).then(r=>r.json()).then(state=>queue.render(state)).catch(()=>{});
  }
  window.addEventListener('pagehide', () => { window.removeEventListener('message', receive); queue.destroy(); }, { once: true });
} else if (requested === 'tournament-gifts') {
  const embedded = page.searchParams.get('preview') === '1' && window.parent !== window;
  const gifts = mountTournamentGifts(document, { connect: !embedded });
  const receive = event => {
    if (event.source === window.parent && event.origin === location.origin && event.data?.type === 'post-vs-tournament-gifts') {
      gifts.render(event.data.state);
    }
  };
  if (embedded) window.addEventListener('message', receive);
  window.addEventListener('pagehide', () => {
    window.removeEventListener('message', receive);
    gifts.destroy();
  }, { once: true });
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
} else if (tournamentStandingsViews.includes(requested)) {
  const embedded = page.searchParams.get('preview') === '1' && window.parent !== window;
  const widget = mountTournamentWinners({
    streamUrl: './api/events?view=' + requested,
    stateUrl: './api/state?view=' + requested,
    view: requested,
    connect: !embedded,
  });
  const receive = event => {
    if (event.source === window.parent && event.origin === location.origin
        && event.data?.type === 'post-vs-standings' && event.data.view === requested) widget.render(event.data.state);
  };
  if (embedded) window.addEventListener('message', receive);
  window.addEventListener('pagehide', () => {
    window.removeEventListener('message', receive);
    widget.destroy();
  }, { once: true });
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
} else if(viewMode==='tournament'){
  document.body.classList.add('tournament-view');
  if (page.searchParams.get('layout') === 'stacked' && window.parent !== window)
    document.body.classList.add('tournament-stacked-view');
  const rehearsalMode = page.searchParams.get('preview') === '1';
  const tournament = mountTournamentWidget(document, { connect: !rehearsalMode });
  const rehearsal = rehearsalMode
    ? (await import('./tournament-rehearsal.mjs')).mountTournamentRehearsal(document, tournament) : null;
  window.addEventListener('pagehide',()=>{rehearsal?.destroy();tournament.destroy();},{once:true});
  window.addEventListener('pageshow',event=>{if(event.persisted) location.reload();});
}else{
if (viewMode === 'bar' && page.searchParams.get('preview') === '1') document.body.dataset.barPreview = '';
const editor = viewMode === 'profiles' && page.searchParams.has('key')
  && Boolean(window.frameElement?.matches('iframe[data-profile-editor]'));
const view = mountDuelWidget(document, { viewMode, editor });
const picker=viewMode==='profiles'?mountProfilePicker({render:state=>{view.render(state);picker.render(state);}}):{render(){},destroy(){}};
const render=state=>{view.render(state);picker.render(state);};
let receivedStreamState = false;
const barView = viewMode === 'bar' || viewMode === 'votes';
const embedded = barView && page.searchParams.get('preview') === '1' && window.parent !== window;
const stateUrl = './api/state?view=' + viewMode;
const streamUrl = './api/events?view=' + viewMode;
const stop = barView && !embedded ? followPostBar({ viewMode, stateUrl, streamUrl, render }) : null;
const eventSource = barView ? null : new EventSource(streamUrl);
const receivePreview = event => {
  if (event.source === window.parent && event.origin === location.origin && event.data?.type === 'post-vs-bar-preview') {
    receivedStreamState = true;
    render(event.data.state);
  }
};
if (embedded) window.addEventListener('message', receivePreview);
if (eventSource) eventSource.onmessage = event => {
  try {
    const state = JSON.parse(event.data);
    receivedStreamState = true;
    render(state);
  } catch {}
};
eventSource?.addEventListener('portraits', () => picker.refreshPortraits?.());
if (!stop) fetch(stateUrl, { cache: 'no-store' }).then(response => response.json()).then(state => {
  if (!receivedStreamState) render(state);
}).catch(() => {});

window.addEventListener('pagehide', () => {
  stop?.();
  eventSource?.close();
  window.removeEventListener('message', receivePreview);
  view.destroy();
  picker.destroy();
}, { once: true });
if (stop) window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
}
