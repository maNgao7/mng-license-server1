import { mountTournamentSound } from './tournament-sfx.mjs';
import { mountTournamentGifts } from './tournament-gifts.mjs';

function sampleCard(doc, numeral, accent, base) {
  const canvas = doc.createElement('canvas');
  canvas.width = canvas.height = 640;
  const ctx = canvas.getContext('2d');
  const ink = ctx.createLinearGradient(0, 48, 640, 620);
  ink.addColorStop(0, '#0b142d');
  ink.addColorStop(1, base);
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, 640, 640);
  ctx.strokeStyle = accent;
  ctx.globalAlpha = .28;
  ctx.lineWidth = 3;
  for (const radius of [170, 215, 258, 302]) {
    ctx.beginPath();
    ctx.arc(320, 320, radius, 0, 2 * Math.PI);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = accent;
  ctx.font = '900 310px system-ui';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(numeral, 320, 321);
  return { username: 'prova-' + numeral, avatarUrl: canvas.toDataURL(), avatarWidth: 640 };
}

export function mountTournamentRehearsal(doc, tournament) {
  const stage = doc.getElementById('tournament-stage');
  const panel = doc.createElement('nav');
  panel.className = 'arena-rehearsal';
  panel.setAttribute('aria-label', 'Turnuva animasyon provası');
  const area = doc.createElement('div');
  area.className = 'arena-rehearsal-stage';
  doc.body.classList.add('tournament-rehearsal-view');
  stage.before(panel, area);
  area.append(stage);
  const bars = mountTournamentGifts(doc, { connect: false, container: stage });
  const volumeLabel = doc.createElement('label');
  volumeLabel.textContent = 'Ses';
  const volume = doc.createElement('input');
  Object.assign(volume, { type: 'range', min: '0', max: '100', step: '1', value: '100' });
  volumeLabel.append(volume);
  const sound = mountTournamentSound({ volume, autoplay: true });
  const left = sampleCard(doc, '1', '#63eaff', '#13486a');
  const right = sampleCard(doc, '2', '#ffa6c5', '#652a4f');
  const timers = new Set();
  const state = {
    owner: 'rehearsal', revision: 0, capacity: 16, roundIndex: 0, matchIndex: 0, matchesLeft: 15,
    roundTitle: 'SON 16', eliminated: [],
    currentMatch: null, phase: 'lobby', giftBar: { left: 0, right: 0 },
  };
  let matchId = 0;
  let impactId = 0;
  let giftActivityId = 0;
  let effectRun = 0;

  function render() {
    state.time = Date.now();
    state.revision++;
    // The widget keeps its previous frame to detect phase and impact changes.
    const frame = { ...state, currentMatch: state.currentMatch && { ...state.currentMatch } };
    tournament.render(frame);
    const match = frame.currentMatch;
    bars.render({
      phase: frame.phase, giftBar: frame.giftBar,
      holidayMode: frame.holidayMode,
      loveMode: frame.loveMode,
      match: match && { points: match.points, startsAt: match.startsAt,
        remainingMs: match.remainingMs, clockSeconds: match.clockSeconds },
    });
    sound.render(frame);
  }

  function after(delay, run) {
    const timer = setTimeout(() => { timers.delete(timer); run(); }, delay);
    timers.add(timer);
  }

  function clearEffects() {
    for (const timer of timers) clearTimeout(timer);
    timers.clear();
    effectRun++;
  }

  function start({ fightImmediately = false, final = false } = {}) {
    clearEffects();
    state.roundTitle = final ? 'BÜYÜK FİNAL' : 'SON 16';
    state.bracketCount = final ? 2 : 16;
    state.matchesLeft = state.bracketCount - 1;
    state.eliminated = [];
    state.lastKO = null;
    state.champion = null;
    state.giftBar = { left: 0, right: 0 };
    state.currentMatch = {
      id: ++matchId, left, right, startsAt: Date.now() + 3000, countdownRemainingMs: 3000, remainingMs: 15_000,
      points: { left: 0, right: 0 },
    };
    state.phase = fightImmediately ? 'fighting' : 'countdown';
    render();
    if (fightImmediately) return;
    after(1000, () => { state.currentMatch.countdownRemainingMs = 2000; render(); });
    after(2000, () => { state.currentMatch.countdownRemainingMs = 1000; render(); });
    after(3000, () => { state.phase = 'fighting'; render(); });
  }

  function vote(side) {
    if (state.phase !== 'fighting') start({ fightImmediately: true });
    if (state.paused) return;
    support(side, 1, 'vote');
  }

  function gift() {
    if (state.paused || state.phase !== 'fighting') return;
    const amount = 3;
    state.giftBar = {
      ...state.giftBar,
      right: (state.giftBar.right ?? 0) + amount,
      activity: { id: ++giftActivityId, side: 'right', giftId: '5269', amount, units: amount, coins: 1, rainUnits: 0 },
    };
    support('right', amount, 'bar');
  }

  function support(side, amount, source) {
    const match = state.currentMatch;
    const target = side === 'left' ? 'right' : 'left';
    match.points[side] += amount;
    match.impact = { id: ++impactId, source, attacker: side, side: target, amount, kind: 'strike',
      ...(source === 'vote' && { voter: match[side] }) };
    render();
  }

  function knockout(style, losingSide = 'right') {
    if (state.phase !== 'fighting') start({ fightImmediately: true });
    clearEffects();
    const match = state.currentMatch;
    const winner = match[losingSide === 'left' ? 'right' : 'left'];
    const loser = match[losingSide];
    const final = ['duel', 'santa'].includes(style);
    const winningSide = losingSide === 'left' ? 'right' : 'left';
    match.points[winningSide] = Math.max(match.points[winningSide], match.points[losingSide] + 1);
    match.remainingMs = 0;
    match.winner = winner;
    match.loser = loser;
    state.eliminated = [{ profile: loser }];
    if (style === 'santa') { state.holidayMode = true; state.loveMode = false; }
    state.champion = final ? winner : null;
    state.lastKO = { at: effectRun, reason: 'timeout', style, winner, loser,
      ...(final && { final: true, champion: winner }) };
    state.phase = 'ko';
    render();
    after(3000, () => {
      if (!final) { start({ fightImmediately: true }); return; }
      state.phase = 'champion';
      state.currentMatch = null;
      state.lastKO = null;
      render();
    });
  }

  function showLobby() {
    clearEffects();
    state.currentMatch = null;
    state.phase = 'lobby';
    state.champion = null;
    state.lastKO = null;
    state.giftBar = { left: 0, right: 0 };
    state.entrants = [];
    render();
    after(110, () => {
      state.entrants = [{ profile: left }, { profile: right }];
      render();
    });
  }

  const effects = [
    ['Katılım sesi', showLobby],
    ['Yeni eşleşme', () => start()],
    ['Final kapışması', () => start({ final: true })],
    ['Kovboy finali', () => knockout('duel')],
    ['Yılbaşı teması', () => { state.holidayMode = !state.holidayMode; state.loveMode = false; render(); }],
    ['Love teması', () => { state.loveMode = !state.loveMode; state.holidayMode = false; render(); }],
    ['Noel Baba finali', () => knockout('santa')],
    ['Oy 1', () => vote('left')],
    ['Oy 2', () => vote('right')],
    ['P2 hediyesi (+3)', gift],
    ['Pençe', () => knockout('claw')],
    ['Yaratık', () => knockout('mouth')],
    ['Ağır darbeler', () => knockout('shatter')],
    ['Yumurta yağmuru', () => knockout('eggs')],
  ];
  for (const [label, effect] of effects) {
    const button = doc.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => {
      if (sound.ready) effect();
      else {
        const pending = ++effectRun;
        void sound.unlock().then(() => { if (pending === effectRun) effect(); });
      }
    });
    panel.append(button);
  }
  panel.append(volumeLabel);
  start({ fightImmediately: true });
  return { destroy() { clearEffects(); bars.destroy(); sound.destroy(); panel.remove(); } };
}
