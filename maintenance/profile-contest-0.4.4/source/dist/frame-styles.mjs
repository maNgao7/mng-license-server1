export const classicFrameStyles=[
  {id:'royal',name:'Altın Saray',group:'men',color:'#edc36f',pattern:'palace'},
  {id:'pearl',name:'İnci Zarafeti',group:'women',color:'#f6cfdc',pattern:'pearls'},
  {id:'rose',name:'Gül Bahçesi',group:'women',color:'#ee8ca8',pattern:'roses'},
  {id:'diamond',name:'Kristal Işıltı',group:'women',color:'#b7e2ff',pattern:'crystals'},
  {id:'butterfly',name:'Kelebek',group:'women',color:'#c4a1f7',pattern:'wings'},
  {id:'sakura',name:'Kiraz Çiçeği',group:'women',color:'#f3a7bd',pattern:'blossom'},
  {id:'carbon',name:'Karbon Zırh',group:'men',color:'#a6b7c9',pattern:'carbon'},
  {id:'cyber',name:'Siber Mavi',group:'men',color:'#54c8ff',pattern:'circuit'},
  {id:'emerald',name:'Zümrüt',group:'men',color:'#62d6ad',pattern:'jade'},
  {id:'titan',name:'Kızıl Titan',group:'men',color:'#ff6879',pattern:'titan'},
  {id:'deco',name:'Altın Art Deco',group:'all',color:'#f0d58c',pattern:'deco'},
  {id:'aurora',name:'Kutup Işıkları',group:'all',color:'#7fe2d9',pattern:'waves'},
  {id:'galaxy',name:'Yıldız Tozu',group:'all',color:'#c2bbff',pattern:'stars'},
  {id:'mosaic',name:'Renkli Mozaik',group:'all',color:'#f3b861',pattern:'mosaic'},
  {id:'tikmng',name:'TikMnG İmza',group:'all',color:'#419eff',pattern:'signature'},
];
export const animatedFrameStyles=[
  {id:'cloud-drift',name:'Sultan Sarayı',group:'women',color:'#edc36f',pattern:'ottoman',motion:'clouds',sculpture:'sultan',source:'sultan-sarayi.png',aperture:[19.2,22.6,61.6,58.9]},
  {id:'heart-beat',name:'Yakut Köşkü',group:'women',color:'#efb56d',pattern:'ruby-palace',motion:'hearts',sculpture:'ruby',source:'yakut-kosku.png',aperture:[16.7,16.9,66.6,64.1]},
  {id:'flower-waltz',name:'Lale Devri',group:'women',color:'#eac77a',pattern:'iznik',motion:'flowers',sculpture:'tulip',source:'lale-devri.png',aperture:[20.8,20.3,58.4,57.7]},
  {id:'fairy-wings',name:'Zümrüt Divan',group:'women',color:'#a3d6aa',pattern:'emerald-divan',motion:'wings',sculpture:'emerald',source:'zumrut-divan.png',aperture:[22.6,26.3,54.8,51.8]},
  {id:'pearl-ripple',name:'İmparatorluk Mührü',group:'women',color:'#f1d293',pattern:'imperial',motion:'pearls',sculpture:'imperial',source:'imparatorluk-muhru.png',aperture:[22.3,22,55.4,54]},
  {id:'meteor-trail',name:'Olimpos',group:'men',color:'#f4d18a',pattern:'olympus',motion:'meteor',sculpture:'olympus',source:'olimpos.png',aperture:[22.5,18.6,55,53.7]},
  {id:'cosmic-orbit',name:'Kozmik Yörünge',group:'men',color:'#a0d7ee',pattern:'orbitals',motion:'orbit'},
  {id:'electric-pulse',name:'Elektrik Nabzı',group:'men',color:'#a5d8ff',pattern:'bolts',motion:'electric'},
  {id:'neon-circuit',name:'Neon Akış',group:'men',color:'#7ce6c3',pattern:'neon',motion:'runner'},
  {id:'golden-laurel',name:'Altın Zafer',group:'men',color:'#edce83',pattern:'laurels',motion:'laurel'},
  {id:'silk-ribbon',name:'İpek Kurdele',group:'all',color:'#96e2d6',pattern:'ribbons',motion:'silk'},
  {id:'firefly-garden',name:'Işık Bahçesi',group:'all',color:'#e0eaa6',pattern:'garden',motion:'fireflies'},
  {id:'ocean-foam',name:'Deniz Köpüğü',group:'all',color:'#8bdedc',pattern:'ocean',motion:'bubbles'},
  {id:'candy-twist',name:'Şeker Rüyası',group:'all',color:'#f2bad1',pattern:'candy',motion:'candy'},
  {id:'confetti-party',name:'Konfeti Şöleni',group:'all',color:'#f2c86e',pattern:'confetti',motion:'confetti'},
];
export const frameStyles=[...classicFrameStyles,...animatedFrameStyles];
export const defaultFrame='royal';
export const frameStyle=id=>frameStyles.find(frame=>frame.id===id)||frameStyles[0];
export const frameAssetId=id=>'a48f'+String(frameStyles.indexOf(frameStyle(id))+1).padStart(4,'0')+'-bf12-4bb5-8a15-10de9c76fd42';
export const awardAssetId='e75d8f6b-1f11-4a2e-b155-6c5ef3939314';
export const artURL=id=>'./tikmng/media/file/'+id;
export const frameURL=id=>artURL(frameAssetId(id))+(frameStyle(id).sculpture?'?v=sculpture-1':'');
const cssFrameURL=id=>typeof document==='undefined'?frameURL(id):new URL(frameURL(id),document.baseURI).href;
export function frameVariables(id){
  const frame=frameStyle(id),[x,y,width,height]=frame.aperture||[8.79,8.79,82.42,82.42];
  return `--frame-image:url('${cssFrameURL(id)}');--aperture-x:${x}%;--aperture-y:${y}%;--aperture-width:${width}%;--aperture-height:${height}%`;
}
export function applyFrame(root,id){
  const frame=frameStyle(id);root.dataset.frameStyle=frame.id;root.style.setProperty('--frame-accent',frame.color);
  root.dataset.frameMaterial=frame.sculpture?'sculpture':'flat';
  const [x,y,width,height]=frame.aperture||[8.79,8.79,82.42,82.42];
  for(const [name,value] of Object.entries({'--frame-image':`url('${cssFrameURL(id)}')`,'--aperture-x':x+'%','--aperture-y':y+'%','--aperture-width':width+'%','--aperture-height':height+'%'}))root.style.setProperty(name,value);
  for(const layer of root.querySelectorAll('.frame-motion')){layer.dataset.motion=frame.motion||'none';layer.dataset.sculpture=frame.sculpture||'';layer.style.setProperty('--motion-color',frame.color);layer.style.setProperty('--frame-image',`url('${cssFrameURL(id)}')`);}
  for(const image of root.querySelectorAll('.frame-art'))if(image.getAttribute('src')!==frameURL(frame.id))image.src=frameURL(frame.id);
}
const positions=[[4,17],[35,4],[70,4],[96,33],[96,69],[65,96],[30,96],[4,65]];
export function motionMarkup(id){
  const frame=frameStyle(id);
  return `<span class="frame-motion" data-motion="${frame.motion||'none'}" data-sculpture="${frame.sculpture||''}" style="--motion-color:${frame.color};--frame-image:url('${cssFrameURL(id)}')" aria-hidden="true"><span class="motion-trail"></span><span class="sculpture-sheen"></span><span class="sculpture-jewels"></span>${positions.map(([x,y],index)=>`<span class="motion-piece" style="--piece:${index};--x:${x}%;--y:${y}%;--direction:${index%2?1:-1}"></span>`).join('')}</span>`;
}
export function motionVisibility(){
  const sync=()=>document.documentElement.classList.toggle('motion-suspended',document.hidden);
  sync();document.addEventListener('visibilitychange',sync);
  return ()=>document.removeEventListener('visibilitychange',sync);
}
