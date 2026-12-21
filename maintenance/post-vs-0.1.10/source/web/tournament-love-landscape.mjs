/** Photorealistic LOVE environment, with a bounded vector motion layer. */
const routes=[
  'M132 197Q110 229 139 256T135 299Q151 322 186 337T221 374Q249 397 247 429T217 478Q188 499 209 525T232 574Q247 605 182 626T169 660Q202 700 277 714',
  'M1660 228Q1672 252 1683 297T1675 351Q1647 371 1659 397T1664 437Q1644 472 1572 490T1578 539Q1594 561 1635 581T1597 617Q1580 655 1646 670',
  'M141 653Q188 666 266 696T386 743Q477 775 606 779T779 792',
  'M1636 677Q1554 696 1489 721T1389 745Q1318 775 1395 799T1504 827'
];
const smallStreams=[
  'M128 208Q85 228 96 263T116 298Q143 326 178 340',
  'M1704 233Q1694 265 1714 289T1745 333Q1720 357 1694 373',
  'M236 401Q256 429 238 452T215 477',
  'M1665 399Q1622 431 1597 459T1574 485'
];
export const loveLandscape=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1774 887" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
<defs>
  <radialGradient id="love-vent-halo"><stop stop-color="#ffb558" stop-opacity=".46"/><stop offset=".29" stop-color="#ff7045" stop-opacity=".23"/><stop offset="1" stop-color="#ff4a44" stop-opacity="0"/></radialGradient>
  <linearGradient id="love-stream" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff6bb"/><stop offset=".38" stop-color="#ffbb68"/><stop offset="1" stop-color="#ffc35b"/></linearGradient>
</defs>
<image href="./art/love-volcanic.webp" width="1774" height="887" preserveAspectRatio="xMidYMid slice"/>
<g class="love-eruption" pointer-events="none">
  <ellipse cx="131" cy="201" rx="102" ry="107" fill="url(#love-vent-halo)"/>
  <ellipse cx="1660" cy="231" rx="112" ry="107" fill="url(#love-vent-halo)"/>
  <g fill="#ffca87">
    <circle cx="126" cy="148" r="2.6"/><circle cx="102" cy="124" r="1.5"/><circle cx="155" cy="151" r="2"/><circle cx="83" cy="176" r="1.3"/><circle cx="147" cy="105" r="1.6"/>
    <circle cx="1652" cy="162" r="2.6"/><circle cx="1678" cy="143" r="2"/><circle cx="1623" cy="188" r="1.4"/><circle cx="1702" cy="199" r="1.8"/>
  </g>
</g>
<g fill="none" stroke-linecap="round" stroke-linejoin="round" stroke="url(#love-stream)">
  ${routes.map((d,i)=>`<path class="love-flow love-flow-${i}" d="${d}" stroke-width="${i<2?4:5}" opacity=".75"/>`).join('')}
  ${smallStreams.map((d,i)=>`<path class="love-flow love-flow-small love-flow-${i}" d="${d}" stroke-width="2.1" opacity=".64"/>`).join('')}
</g>
</svg>`;
