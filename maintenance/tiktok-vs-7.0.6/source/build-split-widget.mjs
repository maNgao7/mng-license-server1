import fs from 'node:fs';
const at=name=>new URL('./public/'+name,import.meta.url);
let html=fs.readFileSync(at('widget-vs.html'),'utf8');
const oldFallback=html.split('\n').find(line=>line.startsWith('const fallback=side=>'));
if(!oldFallback)throw Error('Original portrait fallback changed.');
const brandPortrait='data:image/png;base64,'+fs.readFileSync(at('assets/tikmng-logo.png')).toString('base64');
html=html.replace(oldFallback,'const fallback=()=>'+JSON.stringify(brandPortrait)+';');
const portraitCommit='            image.src = probe.src;';
if(!html.includes(portraitCommit))throw Error('Original portrait commit changed.');
html=html.replace(portraitCommit,`            // Retain the best decoded portrait for the same participant.
            if(same&&state.good&&Math.min(probe.naturalWidth,probe.naturalHeight)<Math.min(image.naturalWidth,image.naturalHeight))return;
${portraitCommit}`);
html=html.replace('<title>OBS TikTok VS Widget</title>','<title>TikTok VS · Ayrı yayın kaynağı</title>')
 .replace('function receive(m){','function legacyReceive(m){')
 .replace('function renderBattle(s){','function legacyRenderBattle(s){')
 .replace('function renderTimer(t){','function legacyRenderTimer(t){')
 .replace('<div class="power">','<section class="split-scores"><div class="split-total split-left"><img id="leftBarGift" alt=""><strong id="leftBarCount">0</strong></div><div class="split-total split-right"><strong id="rightBarCount">0</strong><img id="rightBarGift" alt=""></div></section><div class="power">');
html=html.replace('</style></head>',fs.readFileSync(at('split/preserved-widget.css'),'utf8')+'</style></head>');
html=html.replaceAll('.slot img',':is(.slot,.split-total) img');
if(!html.includes('renderSlots({});connect();'))throw Error('Original widget entry changed.');
html=html.replace('renderSlots({});connect();',fs.readFileSync(at('split/preserved-widget.js'),'utf8')+'\nrenderSplit();connect();');
fs.writeFileSync(at('widget-split.html'),html);
console.log('VS split widget built from its preserved original presentation.');
