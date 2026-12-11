import { mountTournamentSound } from './tournament-sfx.mjs';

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
    roundTitle: 'SON 16', giftsEnabled: true, eliminated: [],
    giftConfig: { roseGiftImage: './gifts/5655.png', tiktokGiftImage: './gifts/5269.png' },
    currentMatch: null, phase: 'lobby',
  };
  let matchId = 0;
  let impactId = 0;
  let effectRun = 0;

  function render() {
    state.time = Date.now();
    state.revision++;
    // The widget keeps its previous frame to detect phase and impact changes.
    const frame = { ...state, currentMatch: state.currentMatch && { ...state.currentMatch } };
    tournament.render(frame);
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
    state.shield = null;
    state.currentMatch = {
      id: ++matchId, left, right, startsAt: Date.now() + 3000, countdownRemainingMs: 3000, remainingMs: 15_000,
      points: { left: 0, right: 0 }, hp: { left: 100, right: 100 },
    };
    state.phase = fightImmediately ? 'fighting' : 'countdown';
    render();
    if (fightImmediately) return;
    after(1000, () => { state.currentMatch.countdownRemainingMs = 2000; render(); });
    after(2000, () => { state.currentMatch.countdownRemainingMs = 1000; render(); });
    after(3000, () => { state.phase = 'fighting'; render(); });
  }

  function support(side, source) {
    if (!['fighting', 'shield'].includes(state.phase)) start({ fightImmediately: true });
    const match = state.currentMatch;
    const target = side === 'left' ? 'right' : 'left';
    const units = source === 'gift' ? 3 : 1;
    const blocked = state.shield?.side === target;
    if (blocked && source === 'vote') return;
    match.points[side] += units;
    const damage = blocked ? 0 : Math.min(units, match.hp[target] - 1);
    match.hp[target] -= damage;
    const restored = source === 'gift' ? Math.min(units, 100 - match.hp[side]) : 0;
    match.hp[side] += restored;
    match.impact = { id: ++impactId, source, attacker: side, side: target, amount: damage,
      kind: blocked ? 'blocked' : source === 'gift' ? 'bomb' : 'strike',
      ...(source === 'gift' ? { giftPoints: units } : { voter: match[target] }),
      ...(restored > 0 && { heal: { side, amount: restored } }) };
    render();
  }

  function knockout(style) {
    if (!['fighting', 'shield'].includes(state.phase)) start({ fightImmediately: true });
    clearEffects();
    state.shield = null;
    const match = state.currentMatch;
    match.hp.right = 0;
    match.winner = left;
    match.loser = right;
    state.eliminated = [{ profile: right }];
    state.lastKO = { reason: 'knockout', style, ...(style === 'duel' && { final: true, champion: left }) };
    state.phase = 'ko';
    render();
    after(3000, () => start({ fightImmediately: true }));
  }

  function shield() {
    start({ fightImmediately: true });
    state.currentMatch.hp.right = 1;
    state.phase = 'shield';
    for (let seconds = 8; seconds >= 1; seconds--) {
      const update = () => {
        state.shield = { side: 'right', remainingMs: seconds * 1000 };
        render();
      };
      if (seconds === 8) update();
      else after((8 - seconds) * 1000, update);
    }
    after(8000, () => knockout('claw'));
  }

  function showLobby() {
    clearEffects();
    state.currentMatch = null;
    state.phase = 'lobby';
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
    ['Oy 1', () => support('left', 'vote')],
    ['Oy 2', () => support('right', 'vote')],
    ['P2 hediyesi (+3)', () => support('right', 'gift')],
    ['Kalkan', shield],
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
  return { destroy() { clearEffects(); sound.destroy(); panel.remove(); } };
}
