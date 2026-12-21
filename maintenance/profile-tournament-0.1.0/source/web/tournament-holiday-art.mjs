import { winterLandscape } from './tournament-holiday-landscape.mjs';
// One persistent winter backdrop, snow layer and one finale; no timers,
// canvas or per-frame JS. Both landscape and flakes are BEHIND the portraits.
const sleighSvg = `<svg class="holiday-sleigh-art" viewBox="0 0 640 280" aria-hidden="true" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="holiday-red" x2="0" y2="1"><stop stop-color="#ff5360"/><stop offset=".55" stop-color="#c52539"/><stop offset="1" stop-color="#7f122e"/></linearGradient>
    <linearGradient id="holiday-gold" x2="0" y2="1"><stop stop-color="#fff4bf"/><stop offset=".5" stop-color="#ffca69"/><stop offset="1" stop-color="#a86220"/></linearGradient>
    <linearGradient id="holiday-fur" x2=".3" y2="1"><stop stop-color="#f4b97f"/><stop offset="1" stop-color="#844834"/></linearGradient>
    <linearGradient id="holiday-white" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#c5e5eb"/></linearGradient>
    <radialGradient id="holiday-glow"><stop stop-color="#fff5be" stop-opacity=".48"/><stop offset="1" stop-color="#fff5be" stop-opacity="0"/></radialGradient>
  </defs>
  <ellipse cx="317" cy="251" rx="287" ry="24" fill="url(#holiday-glow)"/>
  <g fill="none" stroke="#e5b86a" stroke-width="3" stroke-linecap="round"><path d="M277 156Q346 175 400 116T550 103"/><path d="M276 163Q360 196 404 127T554 112"/></g>
  <!-- Original miniature two-reindeer team; each pair of hooves is animated together. -->
  ${[0,1].map((i)=>`<g class="holiday-deer" transform="translate(${i*111+337} ${i===0?15:0}) scale(${i===0?.86:.96})">
    <path d="M11 130Q-9 119 0 102Q19 106 26 117" fill="#f5d1aa" stroke="#633d32" stroke-width="4"/>
    <path d="M19 109Q45 95 80 111L98 69 124 75 113 136Q86 169 43 151L19 139Z" fill="url(#holiday-fur)" stroke="#643929" stroke-width="4"/>
    <ellipse cx="103" cy="76" rx="21" ry="31" transform="rotate(-28 103 76)" fill="#b6754e"/>
    <g class="holiday-deer-legs" fill="none" stroke="#71412e" stroke-width="9" stroke-linecap="round">
      <path d="M39 144 29 171 15 191"/><path d="M58 150 70 179 90 188"/>
      <path d="M91 144 112 166 126 168"/><path d="M106 141 108 179 95 199"/>
    </g>
    <g fill="#302a2a"><ellipse cx="15" cy="193" rx="9" ry="5"/><ellipse cx="92" cy="188" rx="9" ry="5"/><ellipse cx="128" cy="168" rx="9" ry="5"/><ellipse cx="95" cy="199" rx="9" ry="5"/></g>
    <path d="M99 64Q81 52 72 40L83 31Q97 36 106 48M119 54Q122 28 139 23Q146 45 132 63" fill="url(#holiday-fur)" stroke="#643929" stroke-width="4"/>
    <path d="M102 50 96 28 85 20M95 29 99 9M119 49 128 24 141 10M128 26 122 9" fill="none" stroke="#6b442e" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M95 57Q111 45 127 57Q137 64 138 82L153 89Q157 105 140 110L115 106Q90 94 95 57Z" fill="url(#holiday-fur)" stroke="#643929" stroke-width="4"/>
    <ellipse cx="137" cy="97" rx="12" ry="9" fill="#efd0ae"/><circle cx="151" cy="92" r="6" fill="${i?'#e52536':'#734138'}"/><circle cx="119" cy="72" r="4" fill="#211e24"/><circle cx="120" cy="71" r="1.2" fill="white"/>
    <path d="M88 110Q103 118 116 108" fill="none" stroke="#bb1e3e" stroke-width="9"/><circle cx="106" cy="119" r="6" fill="url(#holiday-gold)"/><path d="M103 121h6" stroke="#77501e" stroke-width="1.6"/>
  </g>`).join('')}
  <!-- Presents and a felt-clad, smiling Santa. -->
  <path d="M43 186Q-6 159 19 113Q27 99 42 110Q80 91 111 151L98 203Z" fill="#417c5a" stroke="#233c3c" stroke-width="4"/>
  <g stroke="#6b3325" stroke-width="3"><rect x="44" y="139" width="41" height="39" rx="4" fill="#edb857"/><path d="M65 139V178M44 154h41" stroke="#b02c45" stroke-width="6"/><rect x="76" y="125" width="40" height="48" rx="4" fill="#bc5360"/><path d="M96 125v48M76 142h40" stroke="#ffeab4" stroke-width="5"/></g>
  <path d="M170 158Q162 101 191 83Q221 67 248 100L267 162Z" fill="url(#holiday-red)" stroke="#702337" stroke-width="5"/>
  <path d="M177 118Q164 135 151 130M249 116Q267 114 281 95" stroke="#d43749" stroke-width="20" stroke-linecap="round"/><path d="M148 130l-9-1M281 95l8-7" stroke="#f5f8f3" stroke-width="12" stroke-linecap="round"/><circle cx="294" cy="84" r="8" fill="#f2c9a4" stroke="#8f4b3b" stroke-width="2"/>
  <path d="M183 147h71" stroke="#352b32" stroke-width="12" stroke-linecap="round"/><rect x="211" y="140" width="18" height="15" rx="3" stroke="#ffc962" stroke-width="4" fill="#58352b"/>
  <circle cx="219" cy="66" r="35" fill="#f1bd9b" stroke="#733939" stroke-width="4"/>
  <path d="M186 72Q187 107 214 111Q224 128 238 109Q256 100 252 72L242 74Q227 87 219 77Q208 85 197 73Z" fill="url(#holiday-white)" stroke="#a2bec4" stroke-width="2"/>
  <ellipse cx="211" cy="68" rx="6" ry="8" fill="#ed9b82"/><circle cx="202" cy="59" r="3.5" fill="#352c37"/><circle cx="235" cy="59" r="3.5" fill="#352c37"/>
  <path d="M207 83Q218 91 230 81" stroke="#903e3d" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M194 51q9-7 17-2m18 0q9-6 16 0" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>
  <path d="M182 46Q182 13 213 6Q245 3 256 30L274 36 267 47Q241 26 219 40Z" fill="url(#holiday-red)" stroke="#80243c" stroke-width="4"/>
  <path d="M185 43q39-15 66 5" stroke="#f6fcf8" stroke-width="13" fill="none" stroke-linecap="round"/><circle cx="275" cy="43" r="10" fill="#f7faf6" stroke="#c6dddd" stroke-width="2"/>
  <!-- Raised sides, gilded runners and engraved star. -->
  <path d="M16 168Q73 204 143 188L263 156Q288 148 303 130Q313 157 293 195Q278 221 223 231H65Q31 228 16 168Z" fill="url(#holiday-red)" stroke="#3d1d32" stroke-width="5"/>
  <path d="M22 172Q78 201 146 187L263 156Q289 148 303 132" fill="none" stroke="url(#holiday-gold)" stroke-width="8" stroke-linecap="round"/>
  <path d="M57 211Q139 211 262 183M77 228l-13 18m153-17 11 16M28 237Q20 255 49 256H244Q281 256 296 241T291 220" fill="none" stroke="#5a3628" stroke-width="13" stroke-linecap="round"/>
  <path d="M57 211Q139 211 262 183M77 228l-13 18m153-17 11 16M28 237Q20 255 49 256H244Q281 256 296 241T291 220" fill="none" stroke="url(#holiday-gold)" stroke-width="7" stroke-linecap="round"/>
  <path d="m167 193 7 13 15 2-11 10 3 14-14-7-14 7 3-14-11-10 15-2Z" fill="#f9d784" opacity=".85"/>
</svg>`;

function createSnow(doc) {
  const layer = doc.createElement('div');
  layer.className = 'holiday-snow';
  layer.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 36; i++) {
    const flake = doc.createElement('i');
    flake.style.setProperty('--x', ((i * 37 + 11) % 100) + '%');
    flake.style.setProperty('--duration', (7 + i % 6 * 1.45) + 's');
    flake.style.setProperty('--delay', -(i * 1.27) + 's');
    flake.style.setProperty('--size', (.27 + i % 5 * .11) + 'cqw');
    flake.style.setProperty('--flake-opacity', (.53 + i % 4 * .12).toString());
    flake.style.setProperty('--drift', (i % 2 ? -2 : 2) + 'cqw');
    if (i % 6 === 0) flake.className = 'holiday-snowflake';
    layer.append(flake);
  }
  return layer;
}

export function mountHolidayArt(stage) {
  const doc = stage.ownerDocument;
  const snow = createSnow(doc);
  const landscape = doc.createElement('div');
  landscape.className = 'holiday-landscape';
  landscape.setAttribute('aria-hidden', 'true');
  landscape.innerHTML = winterLandscape;
  const finale = doc.createElement('div');
  finale.className = 'holiday-finale';
  finale.hidden = true;
  finale.setAttribute('aria-hidden', 'true');
  finale.innerHTML = `<div class="holiday-final-sky"><i></i><i></i><i></i></div>
    <div class="holiday-final-title"><small>BÜYÜK FİNAL</small><strong>YILBAŞI ŞAMPİYONU</strong><span>MUTLU YILLAR!</span></div>
    <div class="holiday-sleigh"><div class="holiday-sleigh-flip">${sleighSvg}</div>
      <div class="holiday-sleigh-winner"><span>★</span><img alt="" hidden></div>
    </div><div class="holiday-paper" aria-hidden="true"></div><div class="holiday-impact" aria-hidden="true">✦</div>`;
  const img = finale.querySelector('.holiday-sleigh-winner img');
  const paper = finale.querySelector('.holiday-paper');
  for (let i = 0; i < 20; i++) {
    const piece = doc.createElement('i');
    piece.style.setProperty('--x', ((i * 29 + 7) % 98) + '%');
    piece.style.setProperty('--angle', (i * 97 % 360) + 'deg');
    piece.style.setProperty('--delay', (1.05 + (i % 6) * .085) + 's');
    piece.style.setProperty('--paper-color', ['#ffd87b','#c9fff5','#ee5f68','#71dfd0','#fff'][i % 5]);
    paper.append(piece);
  }
  let avatar = '', requestId = 0;
  function updateWinner(source) {
    if (!source || source === avatar) return;
    avatar = source;
    const id = ++requestId;
    const candidate = new doc.defaultView.Image();
    candidate.onload = () => {
      if (id !== requestId || finale.hidden) return;
      img.src = source;
      img.hidden = false;
    };
    candidate.onerror = () => { if (id === requestId) avatar = ''; };
    candidate.src = source;
  }
  function resetFinal() {
    finale.hidden = true;
    requestId++;
    finale.removeAttribute('data-loser');
    avatar = ''; img.hidden = true; img.removeAttribute('src');
    img.onload = img.onerror = null;
  }
  return {
    setEnabled(enabled, panel) {
      stage.classList.toggle('holiday-mode', enabled === true);
      if (enabled && panel && snow.parentElement !== panel) {
        panel.prepend(landscape, snow);
      } else if (!enabled) {
        snow.remove();
        landscape.remove();
      }
    },
    playFinal({ winnerAvatar, winnerSide }) {
      resetFinal();
      finale.dataset.loser = winnerSide === 'left' ? 'right' : 'left';
      const fight = stage.querySelector('#tournament-fight');
      fight.append(finale);
      finale.hidden = false;
      updateWinner(winnerAvatar);
    },
    updateWinner,
    resetFinal,
    destroy() { resetFinal(); finale.remove(); snow.remove(); landscape.remove(); stage.classList.remove('holiday-mode'); },
  };
}
