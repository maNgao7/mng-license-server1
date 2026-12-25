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
    currentMatch: null, phase: 'lobby', giftBar: { left: 0, right: 0, hp: { left: 100, right: 100 } },
  };
  let matchId = 0;
  let impactId = 0;
  let giftActivityId = 0;
  let effectRun = 0;

  function render() {
    state.time = Date.now();
    state.revision++;
    if (state.currentMatch) state.giftBar.hp = { ...state.currentMatch.hp };
    // The widget keeps its previous frame to detect phase and impact changes.
    const frame = { ...state, currentMatch: state.currentMatch && { ...state.currentMatch } };
    tournament.render(frame);
    const match = frame.currentMatch;
    bars.render({
      phase: frame.phase, shieldSide: frame.shield?.side, giftBar: frame.giftBar,
      holidayMode: frame.holidayMode,
      loveMode: frame.loveMode,
      match: match && { hp: match.hp, points: match.points, startsAt: match.startsAt,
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
    state.shield = null;
    state.giftBar = { left: 0, right: 0, hp: { left: 100, right: 100 } };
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

  function vote(side) {
    if (!['fighting', 'shield'].includes(state.phase)) start({ fightImmediately: true });
    if (state.paused || (state.shield && state.shield.side !== side)) return;
    state.currentMatch.points[side]++;
    support(side, 1, 'vote');
  }

  function gift() {
    if (state.paused || !['fighting', 'shield'].includes(state.phase) ||
      (state.shield && state.shield.side !== 'right')) return;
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
    const heal = state.shield?.side === side ? Math.min(amount, 100 - match.hp[side]) : 0;
    match.hp[side] += heal;
    const damage = Math.max(0, Math.min(amount, match.hp[target] - 1));
    match.hp[target] = Math.max(1, match.hp[target] - damage);
    match.impact = { id: ++impactId, source, attacker: side, side: target, amount: damage, kind: 'strike',
      ...(source === 'vote' && { voter: match[side] }), ...(heal && { heal: { side, amount: heal } }) };
    if (match.hp[target] === 1 && state.shield?.side !== target) enterShield(target);
    else render();
  }

  function knockout(style, losingSide = 'right') {
    if (!['fighting', 'shield'].includes(state.phase)) start({ fightImmediately: true });
    clearEffects();
    state.shield = null;
    const match = state.currentMatch;
    const winner = match[losingSide === 'left' ? 'right' : 'left'];
    const loser = match[losingSide];
    const final = ['duel', 'santa'].includes(style);
    match.hp[losingSide] = 1;
    match.winner = winner;
    match.loser = loser;
    state.giftBar = { left: 0, right: 0, hp: { ...match.hp } };
    state.eliminated = [{ profile: loser }];
    if (style === 'santa') { state.holidayMode = true; state.loveMode = false; }
    state.champion = final ? winner : null;
    state.lastKO = { at: effectRun, reason: 'knockout', style, winner, loser,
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

  function shield() {
    start({ fightImmediately: true });
    state.currentMatch.hp.right = 1;
    enterShield('right');
  }

  function enterShield(side) {
    clearEffects();
    state.phase = 'shield';
    for (let seconds = 7; seconds >= 1; seconds--) {
      const update = () => {
        state.shield = { side, remainingMs: seconds * 1000 };
        render();
      };
      if (seconds === 7) update();
      else after((7 - seconds) * 1000, update);
    }
    after(7000, () => {
      if (state.currentMatch.hp[side] <= 1) { knockout('claw', side); return; }
      state.phase = 'fighting';
      state.shield = null;
      render();
    });
  }

  function showLobby() {
    clearEffects();
    state.currentMatch = null;
    state.phase = 'lobby';
    state.champion = null;
    state.lastKO = null;
    state.shield = null;
    state.giftBar = { left: 0, right: 0, hp: { left: 100, right: 100 } };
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
  return { destroy() { clearEffects(); bars.destroy(); sound.destroy(); panel.remove(); } };
}
