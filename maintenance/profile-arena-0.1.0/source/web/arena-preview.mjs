import {mountDuelWidget} from './arena-widget.mjs';

const loopback = page => page.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(page.hostname);

export function arenaViewOptions(address, embedded = false) {
  const page = new URL(address), requested = page.searchParams.get('view');
  const key = page.searchParams.get('key') || '';
  const localPreview = loopback(page) && requested === 'preview' && page.searchParams.get('preview') === '1';
  const simulation = localPreview && page.searchParams.get('effects') === '1';
  const preview = localPreview && (simulation || Boolean(key));
  return {
    viewMode: preview ? 'preview' : ['bar', 'votes', 'winners'].includes(requested) ? requested : 'profiles',
    simulation, editor: preview && !simulation && embedded && Boolean(key),
    key: preview && !simulation ? key : '',
  };
}

// Local windows are independent of the external HTTPS relay. Only the combined
// real-state preview carries the private API key; copy buttons keep public URLs.
export function localArenaUrl(address, view = 'preview', {simulation = false, theme = 'default'} = {}) {
  const page = new URL(address), target = new URL('./widget', page);
  target.search = '';
  target.searchParams.set('view', view);
  if (view === 'preview') {
    target.searchParams.set('preview', '1');
    if (simulation) target.searchParams.set('effects', '1');
    else if (page.searchParams.get('key')) target.searchParams.set('key', page.searchParams.get('key'));
  }
  if (view === 'winners') target.searchParams.set('theme', theme);
  return target.href;
}

function fixtureAvatar(color, label) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="640" viewBox="0 0 640 640"><rect width="640" height="640" rx="48" fill="${color}"/><circle cx="320" cy="244" r="105" fill="#fff" opacity=".8"/><path d="M120 570a200 200 0 0 1 400 0" fill="#fff" opacity=".65"/><text x="320" y="610" text-anchor="middle" font-size="28" fill="#fff">DENEME ${label}</text></svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(svg);
}

// This state machine belongs only to a local renderer. It has no server,
// persistence, LIVE, gift configuration or participant dependencies.
export function createArenaSimulation(render, now = Date.now) {
  const left = {username: 'deneme_sol', nickname: 'Deneme · Sol', avatarUrl: fixtureAvatar('#286d70', '1'), avatarWidth: 640};
  const right = {username: 'deneme_sag', nickname: 'Deneme · Sağ', avatarUrl: fixtureAvatar('#87465e', '2'), avatarWidth: 640};
  let round = 0, sequence = 0, closed = false, state;
  const send = next => {
    if (closed) return;
    state = next;
    render(structuredClone(state));
  };
  function start({intro = true} = {}) {
    const time = now();
    send({schema: 1, phase: 'running', scoreMode: 'combined', durationSeconds: 120, remainingMs: 120000, time,
      owner: left, opponent: right, totalScores: {left: 0, right: 0}, activity: [],
      giftConfig: {roseGiftIds: ['5655'], tiktokGiftIds: ['5269'], roseGiftImage: './gifts/5655.png', tiktokGiftImage: './gifts/5269.png', roseGiftLabel: 'Gül', tiktokGiftLabel: 'TikTok'},
      joinQueue: {enabled: false, entries: []}, arena: {donors: {left: [], right: []}, streaks: {left: 0, right: 0}, winners: []},
      postArena: {roundId: 'local-demo-' + ++round, startedAt: time - (intro ? 0 : 1500), impact: {sequence: sequence++, side: null, at: time}},
    });
  }
  function vote(side) {
    if (closed || !['left', 'right'].includes(side)) return;
    if (state?.phase !== 'running') start({intro: false});
    const time = now();
    send({...state, time, totalScores: {...state.totalScores, [side]: state.totalScores[side] + 1},
      postArena: {...state.postArena, impact: {sequence: sequence++, side, at: time}}});
  }
  function winner() {
    if (closed) return;
    if (state?.phase !== 'running') start({intro: false});
    const time = now(), side = state.totalScores.right > state.totalScores.left ? 'right' : 'left';
    const profile = side === 'left' ? left : right, loser = side === 'left' ? right : left;
    send({...state, time, phase: 'finished', remainingMs: 0,
      lastResult: {winner: profile, loser, winnerSide: side, endedAt: time},
      arena: {...state.arena, streaks: {...state.arena.streaks, [side]: 1}, winners: [{profile, wins: 1}]}});
  }
  return {start, vote, winner, destroy() {closed = true;}};
}

export function mountArenaPreview(doc = document, {mount = mountDuelWidget, now = Date.now} = {}) {
  const stage = doc.getElementById('duel-stage');
  const styles = doc.createElement('link');
  styles.rel = 'stylesheet'; styles.href = './arena-preview.css'; doc.head.append(styles);
  const panel = doc.createElement('section');
  panel.className = 'arena-preview-controls'; panel.setAttribute('aria-label', 'Yerel animasyon denemesi');
  const label = doc.createElement('strong'); label.textContent = 'DENEME · Yerel animasyon provası';
  const note = doc.createElement('p'); note.textContent = 'Örnek profiller kullanılır. Bu düğmeler yayını, skorları, kayıtları ve hediye ayarlarını değiştirmez.';
  const status = doc.createElement('output'); status.setAttribute('aria-live', 'polite');
  panel.append(label, note);
  stage.before(panel);
  doc.body.classList.add('arena-preview-simulation');
  const widget = mount(doc, {viewMode: 'preview', editor: false});
  const simulation = createArenaSimulation(state => widget.render(state), now);
  const actions = [
    ['start', 'Başlamayı dene', () => simulation.start(), 'Başlama efekti'],
    ['left', 'Sol oyu dene', () => simulation.vote('left'), 'Sol oy efekti'],
    ['right', 'Sağ oyu dene', () => simulation.vote('right'), 'Sağ oy efekti'],
    ['winner', 'Kazananı dene', () => simulation.winner(), 'Kazanan efekti'],
  ];
  const bindings = [];
  for (const [action, text, run, feedback] of actions) {
    const button = doc.createElement('button');
    button.type = 'button'; button.dataset.arenaDemo = action; button.textContent = text;
    const click = () => {run(); status.textContent = 'DENEME · ' + feedback;};
    button.addEventListener('click', click); bindings.push([button, click]); panel.append(button);
  }
  panel.append(status);
  simulation.start();
  return {destroy() {
    simulation.destroy();
    for (const [button, click] of bindings) button.removeEventListener('click', click);
    widget.destroy(); panel.remove(); styles.remove(); doc.body.classList.remove('arena-preview-simulation');
  }};
}
