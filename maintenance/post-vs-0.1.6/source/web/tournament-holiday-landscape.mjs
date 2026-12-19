// Original, static vector artwork. All gradients and reusable shapes are local.
export const winterLandscape = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 620" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="twl-sky" x2="0" y2="1">
      <stop stop-color="#080f22"/><stop offset=".57" stop-color="#14273a"/><stop offset="1" stop-color="#354c60"/>
    </linearGradient>
    <radialGradient id="twl-dusk" cx="50%" cy="100%" r="83%" gradientTransform="translate(0 .33) scale(1 .67)">
      <stop stop-color="#71879a" stop-opacity=".39"/><stop offset=".48" stop-color="#3c5877" stop-opacity=".17"/><stop offset="1" stop-color="#10192e" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="twl-center" cx="50%" cy="44%" r="51%">
      <stop stop-color="#080e1d" stop-opacity=".80"/><stop offset=".60" stop-color="#0a1427" stop-opacity=".51"/><stop offset="1" stop-color="#0a1427" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="twl-fir" x1="0" y1="0" x2="1" y2=".85">
      <stop stop-color="#416e70"/><stop offset=".38" stop-color="#224e50"/><stop offset=".75" stop-color="#123536"/><stop offset="1" stop-color="#081f2a"/>
    </linearGradient>
    <linearGradient id="twl-frost" x1="0" y1="0" x2=".72" y2="1">
      <stop stop-color="#f0f3ee"/><stop offset=".35" stop-color="#c1d6dc"/><stop offset="1" stop-color="#6f98aa"/>
    </linearGradient>
    <linearGradient id="twl-snow-back" x2="0" y2="1">
      <stop stop-color="#8caab9"/><stop offset=".45" stop-color="#4c748a"/><stop offset="1" stop-color="#31485c"/>
    </linearGradient>
    <linearGradient id="twl-snow-front" x1="0" y1="0" x2=".55" y2="1">
      <stop stop-color="#dbe7ea"/><stop offset=".40" stop-color="#91afc3"/><stop offset="1" stop-color="#46677d"/>
    </linearGradient>
    <linearGradient id="twl-snow-shade" x1="0" y1="0" x2="1" y2="0">
      <stop stop-color="#142e43" stop-opacity="0"/><stop offset=".36" stop-color="#142e43" stop-opacity=".42"/><stop offset=".64" stop-color="#142e43" stop-opacity=".42"/><stop offset="1" stop-color="#142e43" stop-opacity="0"/>
    </linearGradient>
    <radialGradient id="twl-amber-halo">
      <stop stop-color="#ffdf94" stop-opacity=".7"/><stop offset=".26" stop-color="#ffc46b" stop-opacity=".31"/><stop offset="1" stop-color="#ffad56" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="twl-bokeh">
      <stop stop-color="#ffe7ae" stop-opacity=".56"/><stop offset=".69" stop-color="#f3bd71" stop-opacity=".37"/><stop offset="1" stop-color="#eead68" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="twl-ruby" cx="30%" cy="25%" r="75%">
      <stop stop-color="#f8a49a"/><stop offset=".35" stop-color="#b84a56"/><stop offset="1" stop-color="#5c273f"/>
    </radialGradient>
    <radialGradient id="twl-brass" cx="30%" cy="23%" r="76%">
      <stop stop-color="#ffefbd"/><stop offset=".45" stop-color="#d7a15d"/><stop offset="1" stop-color="#86512d"/>
    </radialGradient>
    <g id="twl-lamp">
      <circle r="14" fill="url(#twl-amber-halo)"/><circle r="3.1" fill="#ffd78d"/><circle cx="-.6" cy="-.6" r="1.55" fill="#fff5d7"/>
    </g>
    <g id="twl-ornament-red">
      <path d="M0-11V-6" fill="none" stroke="#c5ab80" stroke-width=".9"/><rect x="-2.2" y="-7" width="4.4" height="3" rx=".8" fill="#e1ba82"/>
      <circle r="6.4" fill="url(#twl-ruby)"/><path d="M-3.7-2.3Q-4.3-3.8-2-4.6" fill="none" stroke="#ffd9c6" stroke-opacity=".75" stroke-linecap="round"/>
    </g>
    <g id="twl-ornament-gold">
      <path d="M0-12V-6" fill="none" stroke="#d3b680" stroke-width=".9"/><rect x="-2.1" y="-7" width="4.2" height="3" rx=".8" fill="#f4d89b"/>
      <circle r="6.1" fill="url(#twl-brass)"/><path d="M-4 1Q0 3.8 4-1" fill="none" stroke="#fff2c9" stroke-opacity=".65" stroke-width=".8"/>
    </g>
    <g id="twl-star">
      <circle r="34" fill="url(#twl-amber-halo)"/>
      <path d="M0-15 4-4 15 0 4 4 0 15-4 4-15 0-4-4Z" fill="#f6d18a"/>
      <path d="M0-17 2-2 17 0 2 2 0 17-2 2-17 0-2-2Z" fill="#fff4c8"/>
    </g>
    <!-- A distant spruce silhouette, used sparingly around the perimeter. -->
    <path id="twl-distant-fir" d="M0 0Q-16 43-40 62L-23 60Q-37 85-57 100L-35 96Q-52 125-77 141L-46 135Q-68 169-95 184Q-47 179-7 164L-6 199H6L7 164Q50 182 95 184Q66 165 46 135L77 141Q51 120 35 96L57 100Q36 84 23 60L40 62Q14 39 0 0Z"/>
    <!-- The evergreen has hand-shaped overlapping boughs rather than stacked triangles. -->
    <g id="twl-evergreen">
      <path d="M-9 367 10 364 13 444-12 444Z" fill="#493c38"/>
      <path fill="url(#twl-fir)" d="M0 0Q-10 41-38 72L-27 70Q-38 96-61 114L-45 113Q-58 143-83 158L-62 157Q-82 195-107 214L-81 212Q-96 245-125 266L-96 262Q-115 299-143 321L-111 317Q-129 351-161 378Q-125 381-106 370L-115 391Q-86 397-60 382L-62 405Q-29 400-6 384L0 399 12 382Q37 404 64 398L60 379Q87 398 116 389L105 368Q135 387 160 375Q130 350 111 317L141 322Q115 296 96 262L125 266Q97 246 81 212L107 215Q78 190 62 157L83 159Q57 138 45 113L61 114Q36 94 27 70L38 72Q10 41 0 0Z"/>
      <!-- Alternating darker needles create depth between snow-heavy layers. -->
      <g fill="#0a2932" opacity=".66">
        <path d="M0 58Q-11 101-59 111Q-24 118 0 94Q29 116 59 111Q21 96 0 58Z"/>
        <path d="M-1 121Q-22 153-80 158Q-38 174-3 151Q31 174 82 158Q28 153-1 121Z"/>
        <path d="M-2 180Q-37 212-105 214Q-59 234-3 207Q50 235 105 214Q35 209-2 180Z"/>
        <path d="M-5 238Q-50 267-124 265Q-76 286-5 264Q63 289 124 266Q45 267-5 238Z"/>
        <path d="M-2 292Q-58 324-142 321Q-79 347-2 318Q78 349 140 322Q49 319-2 292Z"/>
        <path d="M-5 348Q-70 379-157 377Q-116 402-61 384Q-32 409-5 383Q22 406 59 383Q113 404 157 376Q77 378-5 348Z"/>
      </g>
      <g fill="url(#twl-frost)">
        <path d="M0 5Q-11 46-36 72Q-20 73-10 65Q-1 59 4 67Q14 77 36 72Q11 48 0 5Z"/>
        <path d="M-19 87Q-28 99-51 108Q-46 114-34 113Q-15 111-3 103Q4 99 15 106Q35 118 52 108Q33 101 23 88Q12 104-1 95Q-8 91-19 87Z"/>
        <path d="M-35 137Q-53 152-77 157Q-69 165-54 161Q-38 158-25 153Q-16 149-7 155Q5 161 18 155Q31 150 45 157Q66 167 77 157Q51 149 37 136Q26 149 10 143Q1 139-9 145Q-25 153-35 137Z"/>
        <path d="M-50 188Q-70 207-99 213Q-95 221-79 219Q-53 216-37 207Q-30 204-21 211Q-10 217 7 211Q20 205 34 211Q67 224 98 214Q71 207 51 187Q40 201 21 197Q8 193-3 199Q-18 203-30 199Z"/>
        <path d="M-62 242Q-86 258-116 265Q-105 275-86 270Q-66 266-45 257Q-33 252-22 262Q-9 271 7 261Q18 255 32 262Q78 281 117 266Q83 257 63 239Q52 254 34 250Q21 247 6 252Q-11 258-26 250Z"/>
        <path d="M-80 296Q-102 315-136 322Q-118 333-100 326Q-83 322-64 315Q-46 309-33 319Q-18 329-1 319Q14 311 30 319Q83 339 133 321Q97 313 78 295Q62 306 44 306Q31 305 16 310Q-4 318-20 309Q-40 296-60 310Z"/>
        <path d="M-91 351Q-119 371-151 377Q-137 386-113 379Q-95 374-76 366Q-63 361-49 369Q-32 381-12 371Q4 364 18 370Q58 389 82 373Q96 366 111 374Q133 385 151 376Q119 365 96 350Q81 367 52 360Q30 353 10 359Q-10 371-29 360Q-45 349-65 360Z"/>
      </g>
      <g fill="none" stroke="#a1c4c3" stroke-width="1.2" stroke-linecap="round" opacity=".42">
        <path d="M-4 36-16 51M7 51 17 61M-18 119-29 131M16 123 30 135M-44 172-59 183M-18 175-28 189M37 172 51 185M-74 225-91 241M-34 224-49 241M35 224 43 236M69 226 88 241M-95 280-110 293M-51 278-64 289M-8 281-16 295M57 280 73 295M92 287 108 300M-107 335-124 349M-52 336-63 350M43 340 53 355M87 337 106 351"/>
      </g>
    </g>
    <g id="twl-festive-fir">
      <use href="#twl-evergreen"/>
      <g fill="none" stroke-linecap="round">
        <path d="M-18 100Q0 115 34 112M-55 155Q-6 186 62 177M-79 212Q-7 248 87 224M-105 267Q-12 315 111 275M-135 333Q-19 389 137 339" stroke="#172c28" stroke-width="3"/>
        <path d="M-18 100Q0 115 34 112M-55 155Q-6 186 62 177M-79 212Q-7 248 87 224M-105 267Q-12 315 111 275M-135 333Q-19 389 137 339" stroke="#d8ae68" stroke-width="1.1" opacity=".84"/>
      </g>
      <g>
        <use href="#twl-lamp" x="-15" y="102"/><use href="#twl-lamp" x="7" y="110"/><use href="#twl-lamp" x="31" y="112"/>
        <use href="#twl-lamp" x="-52" y="158"/><use href="#twl-lamp" x="-27" y="170"/><use href="#twl-lamp" x="3" y="180"/><use href="#twl-lamp" x="36" y="181"/><use href="#twl-lamp" x="58" y="177"/>
        <use href="#twl-lamp" x="-75" y="214"/><use href="#twl-lamp" x="-47" y="226"/><use href="#twl-lamp" x="-13" y="235"/><use href="#twl-lamp" x="20" y="237"/><use href="#twl-lamp" x="53" y="232"/><use href="#twl-lamp" x="84" y="225"/>
        <use href="#twl-lamp" x="-100" y="270"/><use href="#twl-lamp" x="-64" y="284"/><use href="#twl-lamp" x="-28" y="292"/><use href="#twl-lamp" x="9" y="295"/><use href="#twl-lamp" x="44" y="292"/><use href="#twl-lamp" x="77" y="285"/><use href="#twl-lamp" x="108" y="275"/>
        <use href="#twl-lamp" x="-130" y="335"/><use href="#twl-lamp" x="-97" y="349"/><use href="#twl-lamp" x="-61" y="360"/><use href="#twl-lamp" x="-25" y="365"/><use href="#twl-lamp" x="12" y="366"/><use href="#twl-lamp" x="51" y="361"/><use href="#twl-lamp" x="87" y="352"/><use href="#twl-lamp" x="134" y="340"/>
      </g>
      <g>
        <use href="#twl-ornament-red" x="-20" y="136"/><use href="#twl-ornament-gold" x="35" y="146"/>
        <use href="#twl-ornament-red" x="47" y="201"/><use href="#twl-ornament-gold" x="-46" y="199"/>
        <use href="#twl-ornament-red" x="-67" y="254"/><use href="#twl-ornament-gold" x="14" y="262"/><use href="#twl-ornament-red" x="78" y="255"/>
        <use href="#twl-ornament-gold" x="-94" y="310"/><use href="#twl-ornament-red" x="-14" y="322"/><use href="#twl-ornament-gold" x="88" y="312"/>
        <use href="#twl-ornament-red" x="-99" y="374"/><use href="#twl-ornament-gold" x="-46" y="388"/><use href="#twl-ornament-red" x="55" y="383"/><use href="#twl-ornament-gold" x="112" y="372"/>
      </g>
      <use href="#twl-star" y="-5"/>
    </g>
  </defs>

  <!-- Deep blue hour, with soft side glows and a low-contrast center. -->
  <rect width="1200" height="620" fill="url(#twl-sky)"/><rect width="1200" height="620" fill="url(#twl-dusk)"/>
  <ellipse cx="47" cy="305" rx="255" ry="344" fill="url(#twl-amber-halo)" opacity=".12"/>
  <ellipse cx="1165" cy="263" rx="270" ry="345" fill="url(#twl-amber-halo)" opacity=".10"/>
  <rect width="1200" height="620" fill="url(#twl-center)"/>
  <g fill="#d6e5ee" opacity=".45">
    <circle cx="35" cy="45" r="1.5"/><circle cx="166" cy="36" r="1"/><circle cx="253" cy="95" r="1.3"/><circle cx="301" cy="47" r=".8"/><circle cx="355" cy="120" r="1"/>
    <circle cx="460" cy="36" r=".9"/><circle cx="557" cy="75" r=".8"/><circle cx="692" cy="37" r=".9"/><circle cx="812" cy="91" r="1"/>
    <circle cx="878" cy="44" r=".9"/><circle cx="937" cy="109" r="1.2"/><circle cx="1024" cy="27" r="1.2"/><circle cx="1161" cy="51" r="1.4"/>
  </g>
  <g fill="#d3dee3" opacity=".22">
    <circle cx="42" cy="188" r="2"/><circle cx="284" cy="212" r="2.3"/><circle cx="316" cy="328" r="1.9"/><circle cx="204" cy="153" r="2.7"/><circle cx="73" cy="316" r="2.3"/>
    <circle cx="903" cy="254" r="2"/><circle cx="1027" cy="166" r="2"/><circle cx="1140" cy="231" r="2.2"/><circle cx="949" cy="386" r="2.6"/><circle cx="1183" cy="119" r="2.5"/>
  </g>

  <!-- Cold silhouettes sit behind the snow and illuminate neither cards nor text. -->
  <g fill="#294453" opacity=".55">
    <use href="#twl-distant-fir" transform="translate(32 289) scale(1.16)"/><use href="#twl-distant-fir" transform="translate(186 321) scale(.93)"/><use href="#twl-distant-fir" transform="translate(288 386) scale(.60)"/>
    <use href="#twl-distant-fir" transform="translate(923 372) scale(.69)"/><use href="#twl-distant-fir" transform="translate(1031 309) scale(.98)"/><use href="#twl-distant-fir" transform="translate(1194 277) scale(1.23)"/>
  </g>
  <path d="M0 476Q100 435 198 468T395 494Q600 535 790 494T1014 466Q1117 445 1200 480V620H0Z" fill="#3b566a"/>
  <path d="M0 497Q104 460 220 505Q373 549 600 537Q840 543 982 496Q1090 463 1200 493V620H0Z" fill="url(#twl-snow-back)"/>
  <path d="M0 500Q121 468 240 512M963 508Q1086 466 1200 498" fill="none" stroke="#c4dae2" stroke-width="2.1" opacity=".50"/>

  <!-- A layered grove, framed off-center to leave the tournament cards unobstructed. -->
  <g opacity=".69">
    <use href="#twl-evergreen" transform="translate(245 302) scale(.51)"/>
    <use href="#twl-evergreen" transform="translate(965 285) scale(.56)"/>
  </g>
  <g opacity=".88">
    <use href="#twl-festive-fir" transform="translate(215 245) scale(.66)"/>
    <use href="#twl-festive-fir" transform="translate(1003 232) scale(.64)"/>
  </g>
  <ellipse cx="117" cy="529" rx="129" ry="15" fill="#1e3949" opacity=".47"/>
  <ellipse cx="1094" cy="534" rx="132" ry="15" fill="#1e3949" opacity=".47"/>
  <use href="#twl-festive-fir" transform="translate(83 76) scale(1.06)"/>
  <use href="#twl-festive-fir" transform="translate(1130 59) scale(-1.08 1.08)"/>

  <!-- Sculpted foreground drifts: moonlit crests, blue shadows, no busy center. -->
  <path d="M0 526Q48 501 115 519Q194 542 272 550Q397 574 600 565Q800 573 939 549Q1029 538 1084 519Q1152 502 1200 528V620H0Z" fill="url(#twl-snow-front)"/>
  <path d="M0 526Q47 505 112 520Q191 542 271 550M937 550Q1030 537 1084 519Q1152 506 1200 528" fill="none" stroke="#edf3f0" stroke-width="2.8" stroke-linecap="round" opacity=".76"/>
  <path d="M0 584Q145 546 284 588Q454 630 607 592Q797 572 918 590Q1070 548 1200 579V620H0Z" fill="#567b91" opacity=".54"/>
  <path d="M0 589Q146 552 291 594M948 591Q1076 555 1200 582" fill="none" stroke="#d6e6e8" stroke-opacity=".40" stroke-width="2"/>
  <rect y="536" width="1200" height="84" fill="url(#twl-snow-shade)"/>
  <g fill="none" stroke="#f0f5ef" stroke-linecap="round" opacity=".51">
    <path d="M22 552q27-8 53-4M165 565q25 1 50 7M54 607q39-7 78-5M994 568q34-5 54-10M1101 551q31-10 60-5M1082 608q43-9 90-5" stroke-width="1.5"/>
    <path d="M96 550h3M226 583h3M35 575h2M1118 568h3M1039 599h3M1169 611h3" stroke-width="2.5"/>
  </g>

  <!-- Soft optical bokeh, concentrated at the outer margins. -->
  <g fill="url(#twl-bokeh)">
    <circle cx="18" cy="98" r="14" opacity=".67"/><circle cx="151" cy="67" r="9" opacity=".53"/><circle cx="205" cy="174" r="18" opacity=".36"/><circle cx="274" cy="125" r="7" opacity=".51"/>
    <circle cx="31" cy="274" r="23" opacity=".4"/><circle cx="179" cy="368" r="13" opacity=".37"/><circle cx="284" cy="431" r="10" opacity=".55"/><circle cx="20" cy="480" r="28" opacity=".40"/>
    <circle cx="1180" cy="85" r="19" opacity=".55"/><circle cx="1057" cy="118" r="8" opacity=".52"/><circle cx="991" cy="163" r="14" opacity=".44"/><circle cx="1156" cy="367" r="26" opacity=".38"/>
    <circle cx="928" cy="311" r="8" opacity=".5"/><circle cx="1190" cy="478" r="26" opacity=".38"/><circle cx="1012" cy="518" r="11" opacity=".42"/>
  </g>
  <g opacity=".61" fill="#fff0c4">
    <path d="M181 118l1.5 5.5 5.5 1.5-5.5 1.5-1.5 5.5-1.5-5.5-5.5-1.5 5.5-1.5Z"/>
    <path d="M1009 90l1.2 4.8 4.8 1.2-4.8 1.2-1.2 4.8-1.2-4.8-4.8-1.2 4.8-1.2Z"/>
    <path d="M260 379l1.2 4.8 4.8 1.2-4.8 1.2-1.2 4.8-1.2-4.8-4.8-1.2 4.8-1.2Z"/>
  </g>
</svg>`;
