const byId = id => document.getElementById(id);
const canvas = byId("orbitCanvas"), ctx = canvas.getContext("2d");
const manualRules = OrbitManualRules;
const combatRules = OrbitCombatRules, contactCooldown=new OrbitCombatRules.PairCooldown();
const settings = { massPerCoin:20, coinMultipliers:{one:.8, fifty:1.5, hundred:1.7, fiveHundred:2, thousand:2.5}, followMass:250, giftMass:200, likeEnterThreshold:100, likeEnterMass:200, likeThreshold:100, likeReward:150, giftMultiplier:20, giftRules:{}, shatterId:"11879", maxMass:1000000, consumeRatio:1.2, roundDuration:300, arenaWidth:5200, protectionSeconds:8, minPlayersToConsume:5 };
const combatGate = new OrbitCollision.RoundGate();
let simulationAuthority = true, ownershipObserved = false, liveState = "idle";
function combatStatus() {
  const label=byId('combatStatus');
  if(label)label.textContent=!simulationAuthority?'Oyun başka bir pencerede açık.':combatGate.started?'Karşılaşma başladı':`P ile başlat · ${world.players.size} oyuncu bekliyor`;
}
function setArenaSize(w){const width=Math.max(2000,Math.min(25000,Number(w)||5200));world.width=width;world.height=Math.round(width*(3400/5200));}
let launchConfig = {};
try {
  const raw = new URLSearchParams(location.search).get("orbitConfig");
  if (raw) {
    const normalized = raw.replace(/-/g,"+").replace(/_/g,"/");
    launchConfig = JSON.parse(atob(normalized + "=".repeat((4-normalized.length%4)%4)));
  }
} catch {}
// Legacy launchConfig.test/gift rules never create or modify players.

const world = { width:5200, height:3400, players:new Map(), stars:[], dust:[], clashes:[] };
const camera = { x:2600, y:1700, zoom:.48, targetZoom:.48 };
const bubbles = [], swallows=[];
const FEED_INTERVAL_MS=100, FEED_STATUS_MS=1000;
const feeding={targetId:null,count:0,mass:0,active:false,expiresAt:0};
let heldFeeding=null;
let socket, lastTime = performance.now(), selectedId, cameraFollowId, dragging, dragPoint, pointerMoved, roundHadContest, roundEnding, gameStarted=false, roundEndsAt=0, timerPaused=false, pausedRemaining=0;
let audioCtx = null;
let growthAudioBuffer = null, swallowAudioBuffer = null, winnerAudioBuffer = null;
let lastGrowthSound = 0, lastSwallowSound = 0;
function initWebAudio() {
  if (!audioCtx) {
    const AudioCtxClass = window.AudioContext || window.webkitAudioContext;
    if (AudioCtxClass) audioCtx = new AudioCtxClass();
  }
  if (audioCtx && audioCtx.state === "suspended") {
    audioCtx.resume().catch(() => {});
  }
  if (audioCtx) {
    if (!growthAudioBuffer) {
      fetch("assets/audio/growth.mp3")
        .then(res => res.arrayBuffer())
        .then(buf => audioCtx.decodeAudioData(buf))
        .then(decoded => { growthAudioBuffer = decoded; })
        .catch(() => {});
    }
    if (!swallowAudioBuffer) {
      fetch("assets/audio/swallow.mp3")
        .then(res => res.arrayBuffer())
        .then(buf => audioCtx.decodeAudioData(buf))
        .then(decoded => { swallowAudioBuffer = decoded; })
        .catch(() => {});
    }
    if (!winnerAudioBuffer) {
      fetch("assets/audio/winner.mp3")
        .then(res => res.arrayBuffer())
        .then(buf => audioCtx.decodeAudioData(buf))
        .then(decoded => { winnerAudioBuffer = decoded; })
        .catch(() => {});
    }
  }
}
window.addEventListener("pointerdown", initWebAudio);
window.addEventListener("keydown", initWebAudio);
initWebAudio();

function playGrowthSound() {
  const now = performance.now();
  if (now - lastGrowthSound < 30) return;
  lastGrowthSound = now;
  if (audioCtx) {
    try {
      if (audioCtx.state === "suspended") audioCtx.resume();
      // Anında 0 ms kristal büyüme tınısı
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(560, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1100, audioCtx.currentTime + 0.055);
      gain.gain.setValueAtTime(0.22, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.055);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.06);

      if (growthAudioBuffer) {
        const src = audioCtx.createBufferSource();
        const bGain = audioCtx.createGain();
        bGain.gain.value = 0.45;
        src.buffer = growthAudioBuffer;
        src.connect(bGain);
        bGain.connect(audioCtx.destination);
        src.start(0);
      }
      return;
    } catch {}
  }
  try {
    const sound = byId("growthAudio");
    if (sound) { sound.volume = 0.4; sound.currentTime = 0; sound.play().catch(() => {}); }
  } catch {}
}

function playSwallowSound() {
  const now = performance.now();
  if (now - lastSwallowSound < 25) return;
  lastSwallowSound = now;
  if (audioCtx) {
    try {
      if (audioCtx.state === "suspended") audioCtx.resume();
      // Anında 0 ms tok yutma darbesi
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(340, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(65, audioCtx.currentTime + 0.07);
      gain.gain.setValueAtTime(0.45, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.07);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.075);

      if (swallowAudioBuffer) {
        const src = audioCtx.createBufferSource();
        const bGain = audioCtx.createGain();
        bGain.gain.value = 0.8;
        src.buffer = swallowAudioBuffer;
        src.connect(bGain);
        bGain.connect(audioCtx.destination);
        src.start(0);
      }
      return;
    } catch {}
  }
  try {
    const sound = byId("swallowAudio");
    if (sound) { sound.volume = 0.75; sound.currentTime = 0; sound.play().catch(() => {}); }
  } catch {}
}

function playShatterSound() {
  if (audioCtx) {
    try {
      if (audioCtx.state === "suspended") audioCtx.resume();
      // 1. Patlama / Çarpma gürültüsü
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(600, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(40, audioCtx.currentTime + 0.35);
      gain.gain.setValueAtTime(0.7, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.35);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.36);

      // 2. Yüksek frekans kırılma tınısı
      const osc2 = audioCtx.createOscillator();
      const gain2 = audioCtx.createGain();
      osc2.type = "triangle";
      osc2.frequency.setValueAtTime(1400, audioCtx.currentTime);
      osc2.frequency.exponentialRampToValueAtTime(180, audioCtx.currentTime + 0.25);
      gain2.gain.setValueAtTime(0.5, audioCtx.currentTime);
      gain2.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.25);
      osc2.connect(gain2);
      gain2.connect(audioCtx.destination);
      osc2.start();
      osc2.stop(audioCtx.currentTime + 0.26);
    } catch {}
  }
}

function playWinnerSound() {
  if (audioCtx && winnerAudioBuffer) {
    try {
      if (audioCtx.state === "suspended") audioCtx.resume();
      const src = audioCtx.createBufferSource();
      const gain = audioCtx.createGain();
      gain.gain.value = 0.72;
      src.buffer = winnerAudioBuffer;
      src.connect(gain);
      gain.connect(audioCtx.destination);
      src.start(0);
      return;
    } catch {}
  }
  try {
    const sound = byId("winnerAudio");
    if (sound) { sound.volume = 0.72; sound.currentTime = 0; sound.play().catch(() => {}); }
  } catch {}
}

const wins = new Map();
const PRESET_GIFT_MASS = {
  "5655": 150,  // Rose / Gül
  "5487": 300,  // Finger Heart / Parmak Kalp
  "17473": 500, // Bouquet / Buket
  "5303": 1100, // Tea / Çay
  "6427": 1600  // Hat and Mustache / Şapka & Bıyık
};
const DEFAULT_RULES = [
  { id: "5655", growth: 150 },
  { id: "5487", growth: 300 },
  { id: "17473", growth: 500 },
  { id: "5303", growth: 1100 },
  { id: "6427", growth: 1600 }
];
let giftCatalog = [], gameRules = DEFAULT_RULES.map(rule => ({ ...rule })), gameShatterId = "11879";

let speedGift = { id: "5879", name: "DONUT", image: "/catalog-assets/gift-images/Doughnut.png" };
let superSpeedGift = { id: "5303", name: "ÇAY", image: "/catalog-assets/gift-images/Tea.png" };
let shatterGift = { id: "7419", name: "MONEY GUN", image: "/catalog-assets/gift-images/Money_Gun.png" };

try {
  const giftDefaultsVersion = localStorage.getItem("mng_orbit_speed_defaults_version");
  if (giftDefaultsVersion !== "2") {
    localStorage.setItem("mng_orbit_speed_gift", JSON.stringify(speedGift));
    localStorage.setItem("mng_orbit_super_speed_gift", JSON.stringify(superSpeedGift));
    localStorage.setItem("mng_orbit_speed_defaults_version", "2");
  } else {
    const savedSpeed = JSON.parse(localStorage.getItem("mng_orbit_speed_gift"));
    if (savedSpeed && savedSpeed.name) speedGift = savedSpeed;
    const savedSuper = JSON.parse(localStorage.getItem("mng_orbit_super_speed_gift"));
    if (savedSuper && savedSuper.name) superSpeedGift = savedSuper;
  }
  const savedShatter = JSON.parse(localStorage.getItem("mng_orbit_shatter_gift"));
  if (savedShatter && savedShatter.name) shatterGift = savedShatter;
} catch {}

function renderSpecialGiftsUI() {
  const speedImg = byId("speedGiftImg");
  const speedTitle = byId("speedGiftTitle");
  if (speedImg) {
    speedImg.src = speedGift.image;
    speedImg.alt = speedGift.name;
  }
  if (speedTitle) speedTitle.textContent = speedGift.name;

  const superImg = byId("superSpeedGiftImg");
  const superTitle = byId("superSpeedGiftTitle");
  if (superImg) {
    superImg.src = superSpeedGift.image;
    superImg.alt = superSpeedGift.name;
  }
  if (superTitle) superTitle.textContent = superSpeedGift.name;

  const shatterImg = byId("shatterGiftImg");
  const shatterTitle = byId("shatterGiftTitle");
  if (shatterImg) {
    shatterImg.src = shatterGift.image;
    shatterImg.alt = shatterGift.name;
  }
  if (shatterTitle) shatterTitle.textContent = shatterGift.name;
}

try {
  const saved = JSON.parse(localStorage.getItem("mng_orbit_game_settings"));
  if (saved) {
    if (Array.isArray(saved.rules) && saved.rules.length >= 4) gameRules = saved.rules;
    if (saved.shatterId) gameShatterId = String(saved.shatterId);
    if (saved.followMass !== undefined) settings.followMass = Math.max(1, Number(saved.followMass));
    if (saved.likeEnterThreshold !== undefined) settings.likeEnterThreshold = manualRules.likeThreshold(saved.likeEnterThreshold);
    if (saved.likeEnterMass !== undefined) settings.likeEnterMass = Math.max(1, Number(saved.likeEnterMass));
    if (saved.likeThreshold !== undefined) settings.likeThreshold = Math.max(1, Number(saved.likeThreshold));
    if (saved.likeReward !== undefined) settings.likeReward = Math.max(1, Number(saved.likeReward));
  }
} catch {}
const participation = {likesEnabled:true,followEnabled:true,chatEnabled:true};
let participationLikeReward=50;
const validLikeReward=value=>Math.max(1,Math.min(100000,Math.floor(Number(value)||50)));
try {
  const saved = JSON.parse(localStorage.getItem("mng_orbit_participation_v1"));
  if(saved){
    for(const key of Object.keys(participation))if(typeof saved[key]==="boolean")participation[key]=saved[key];
    if(saved.likeThreshold!==undefined)settings.likeEnterThreshold=manualRules.likeThreshold(saved.likeThreshold);
    if(saved.likeReward!==undefined)participationLikeReward=validLikeReward(saved.likeReward);
  }
} catch {}
function getParticipation(){return {...participation,likeThreshold:manualRules.likeThreshold(settings.likeEnterThreshold),likeReward:participationLikeReward};}
function updateParticipation(next={}){
  if(!simulationAuthority || !next || typeof next!=="object")return false;
  for(const key of Object.keys(participation))if(typeof next[key]==="boolean")participation[key]=next[key];
  if(next.likeThreshold!==undefined)settings.likeEnterThreshold=manualRules.likeThreshold(next.likeThreshold);
  if(next.likeReward!==undefined)participationLikeReward=validLikeReward(next.likeReward);
  try {localStorage.setItem("mng_orbit_participation_v1",JSON.stringify({version:1,...getParticipation()}));persistGameSettings();} catch {}
  renderGameSettings();
  return getParticipation();
}
function participationAllows(kind){return kind==="like"?participation.likesEnabled:kind==="follow"?participation.followEnabled:kind==="chat"&&participation.chatEnabled;}
function coinMultiplierFor(coins){
  const value=Math.max(1,Number(coins)||1), multipliers=settings.coinMultipliers;
  if(value>=1000)return multipliers.thousand;
  if(value>=500)return multipliers.fiveHundred;
  if(value>=100)return multipliers.hundred;
  if(value>=50)return multipliers.fifty;
  return multipliers.one;
}
function massForCoins(coins){
  const value=Math.max(1,Number(coins)||1);
  return Math.round(value*Math.max(1,Number(settings.massPerCoin)||50)*Math.max(.1,Number(coinMultiplierFor(value))||1));
}
function growthForGift(gift){return massForCoins(gift?.coins);}
function suggestedGrowthForGift(gift) { return growthForGift(gift); }
function applyGameRules(){
  settings.giftRules = {};
  for(const rule of gameRules){
    const gift = giftById(rule.id);
    const growth = suggestedGrowthForGift(gift);
    rule.growth = growth;
    settings.giftRules[String(rule.id)] = { growth: growth, name: gift.name };
  }
  settings.shatterId = gameShatterId;
}
applyGameRules();
const escapeHtml = value => String(value || "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[c]));
const TEST_AVATAR = "data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" rx="64" fill="#101d3a"/><circle cx="64" cy="64" r="52" fill="none" stroke="#25f4ee" stroke-width="5"/><ellipse cx="64" cy="64" rx="59" ry="25" fill="none" stroke="#fe2c55" stroke-width="4" transform="rotate(-30 64 64)"/><text x="64" y="73" fill="white" font-family="sans-serif" font-weight="bold" font-size="26" text-anchor="middle">MNG</text></svg>');
const proxy = (url,user) => url ? (url.startsWith("/") || url === TEST_AVATAR ? url : "/api/avatar?user="+encodeURIComponent(user||"")+"&url=" + encodeURIComponent(url)) : "";
const radius = mass => 19 + Math.sqrt(Math.max(0, mass)) * 5.5;
const random = index => { const v = Math.sin(index * 999.1) * 10000; return v - Math.floor(v); };
for (let i=0;i<560;i++) world.stars.push({x:random(i)*world.width,y:random(i+1)*world.height,size:1+random(i+2)*2,alpha:.16+random(i+3)*.62});
for (let i=0;i<80;i++) world.dust.push({x:random(i+500)*world.width,y:random(i+600)*world.height,radius:22+random(i+700)*70,hue:165+random(i+800)*150});

function resize() { const ratio = Math.min(devicePixelRatio || 1,2); canvas.width = innerWidth*ratio; canvas.height = innerHeight*ratio; canvas.style.width=innerWidth+"px"; canvas.style.height=innerHeight+"px"; ctx.setTransform(ratio,0,0,ratio,0,0); ctx.imageSmoothingEnabled=true; ctx.imageSmoothingQuality="high"; }
function color(id) { let total=0; for (const char of id) total=(total*31+char.charCodeAt(0))>>>0; return 135+total%185; }
function spawn() { const newcomerRadius=radius(manualRules.ENTRY_MASS),padding=310;for(let attempt=0;attempt<80;attempt++){const point={x:180+Math.random()*(world.width-360),y:180+Math.random()*(world.height-360)};const clear=[...world.players.values()].every(item=>Math.hypot(point.x-item.x,point.y-item.y)>radius(item.mass)+newcomerRadius+padding);if(clear)return point;}return{x:world.width*.5+(Math.random()-.5)*world.width*.55,y:world.height*.5+(Math.random()-.5)*world.height*.55};}
function avatar(player) {
  const list=[player.avatar,player.avatarFallback,player.avatarLastResort].filter((url,index,all)=>url&&all.indexOf(url)===index), source=list[player.avatarAttempt||0];
  if (!source || player.imageUrl===source) return;
  const image=new Image(); image.onload=()=>{if(!player.hdReady)player.image=image;player.imageUrl=source;byId("leaderboardList").dataset.signature="";};
  image.onerror=()=>{player.avatarAttempt=(player.avatarAttempt||0)+1;player.imageUrl="";avatar(player);}; image.src=proxy(source,player.id); player.imageUrl=source;
}
function player(data, source, initialMass) {
  if (!simulationAuthority || source === "gift") return null;
  let item=world.players.get(data.id);
  if (item) { item.nickname=data.nickname||item.nickname; if (data.avatar&&data.avatar!==item.avatar) { item.avatar=data.avatar;item.avatarFallback=data.avatarFallback||item.avatarFallback;item.avatarLastResort=data.avatarLastResort||item.avatarLastResort;item.avatarAttempt=0;avatar(item); } return item; }
  const position=spawn();
  const startMass = manualRules.ENTRY_MASS;
  item={id:data.id,nickname:data.nickname||data.id,avatar:data.avatar||null,avatarFallback:data.avatarFallback||null,avatarLastResort:data.avatarLastResort||null,image:null,imageUrl:"",avatarAttempt:0,mass:startMass,likes:0,nextLikeReward:settings.likeThreshold,x:position.x,y:position.y,vx:(Math.random()-.5)*24,vy:(Math.random()-.5)*24,hue:color(data.id),pulse:1.5,spawnProtectedUntil:Date.now()+(settings.protectionSeconds!==undefined?settings.protectionSeconds:8)*1000};
  Object.assign(item,combatRules.stats(startMass));item.hp=item.maxHp;item.hitUntil=0;
  world.players.set(item.id,item); joinedThisRound.add(item.id); if(world.players.size>1) roundHadContest=true;
  if(world.players.size===1){selectedId=item.id;cameraFollowId=item.id;camera.x=item.x;camera.y=item.y;camera.zoom=.58;camera.targetZoom=.58;} avatar(item);requestHdAvatar(item); return item;
}
function requestHdAvatar(item){if(item.hdRequested||!item.avatar||item.avatar===TEST_AVATAR)return;item.hdRequested=true;const image=new Image();image.onload=()=>{item.image=image;item.hdReady=true;byId("leaderboardList").dataset.signature="";};image.src="/api/avatar?highres=1&user="+encodeURIComponent(item.id)+"&url="+encodeURIComponent(item.avatar);}
function addMass(item, amount) {
  if(!simulationAuthority||!Number.isFinite(amount)||amount<=0||item.hp<=0)return;
  const nextMass=item.mass+amount;
  Object.assign(item,combatRules.growHealth(item,nextMass));item.mass=nextMass;
  item.pulse=Math.min(4,item.pulse+.85);if(item.mass>=220)requestHdAvatar(item);
}
function event(text) { const item=document.createElement("div");item.className="event-item";item.textContent=text;byId("eventFeed").prepend(item);while(byId("eventFeed").children.length>4)byId("eventFeed").lastElementChild.remove();setTimeout(()=>item.remove(),6000); }
function giftById(id){return giftCatalog.find(gift=>String(gift.id)===String(id))||{id,name:"Hediye",coins:0,image:null};}
const FALLBACK_GIFT_IMAGE="/catalog-assets/gift-catalog/balon-hediyesi.png";
async function getGiftChoices(query="", selectedIds=[]){
  const params=new URLSearchParams({limit:"650"});
  if(query.trim())params.set("query",query.trim());
  if(selectedIds.length)params.set("ids",selectedIds.join(","));
  try {
    const response=await fetch("/api/gifts?"+params);
    if(!response.ok) return [];
    return await response.json();
  } catch(e) {
    console.warn("getGiftChoices err:", e);
    return [];
  }
}
function setGiftImage(image,gift){
  image.onerror=()=>{image.onerror=null;image.src=FALLBACK_GIFT_IMAGE;};
  image.decoding="async";
  image.src=gift.image||FALLBACK_GIFT_IMAGE;
  image.alt=gift.name;
}
let giftPickerTarget=null,giftPickerRequest=0,giftPickerSearchTimer=null;
function closeGiftPicker(){
  giftPickerTarget=null;
  giftPickerRequest++;
  const modal=byId("orbitGiftPickerModal");
  if(modal){modal.hidden=true;modal.setAttribute("aria-hidden","true");}
}
async function renderGiftPickerResults(query=""){
  const list=byId("orbitGiftPickerResults");
  if(!list||!giftPickerTarget)return;
  const requestId=++giftPickerRequest;
  list.replaceChildren();
  const loading=document.createElement("p");
  loading.className="orbit-gift-picker-status";
  loading.textContent="Hediyeler yükleniyor...";
  list.appendChild(loading);
  try{
    const choices=await getGiftChoices(query,[giftPickerTarget.selectedId]);
    if(requestId!==giftPickerRequest||!giftPickerTarget)return;
    list.replaceChildren();
    if(!choices.length){
      const empty=document.createElement("p");
      empty.className="orbit-gift-picker-status";
      empty.textContent="Bu aramayla eşleşen hediye bulunamadı.";
      list.appendChild(empty);
      return;
    }
    choices.forEach(choice=>{
      const button=document.createElement("button"),thumb=document.createElement("img"),name=document.createElement("span"),coins=document.createElement("small");
      button.type="button";
      button.className="orbit-gift-choice"+(String(choice.id)===giftPickerTarget.selectedId?" selected":"");
      button.title=`${choice.name} - ${choice.coins} coin`;
      setGiftImage(thumb,choice);
      name.textContent=choice.name;
      coins.textContent=`${choice.coins} coin`;
      button.append(thumb,name,coins);
      button.addEventListener("click",()=>{
        if(!giftPickerTarget)return;
        if(giftPickerTarget.special === "speed"){
          speedGift = {
            id: String(choice.id),
            name: choice.name.toUpperCase(),
            image: choice.image || FALLBACK_GIFT_IMAGE
          };
          try { localStorage.setItem("mng_orbit_speed_gift", JSON.stringify(speedGift)); } catch {}
          renderSpecialGiftsUI();
          event(`⚡ 2x Hızlanma hediyesi "${choice.name}" olarak ayarlandı!`);
        } else if(giftPickerTarget.special === "superSpeed"){
          superSpeedGift = {
            id: String(choice.id),
            name: choice.name.toUpperCase(),
            image: choice.image || FALLBACK_GIFT_IMAGE
          };
          try { localStorage.setItem("mng_orbit_super_speed_gift", JSON.stringify(superSpeedGift)); } catch {}
          renderSpecialGiftsUI();
          event(`🚀 5x Süper Hızlanma hediyesi "${choice.name}" olarak ayarlandı!`);
        } else if(giftPickerTarget.special === "shatter"){
          shatterGift = {
            id: String(choice.id),
            name: choice.name.toUpperCase(),
            image: choice.image || FALLBACK_GIFT_IMAGE
          };
          try { localStorage.setItem("mng_orbit_shatter_gift", JSON.stringify(shatterGift)); } catch {}
          renderSpecialGiftsUI();
          event(`💥 Herkesi Parçala hediyesi "${choice.name}" olarak ayarlandı!`);
        } else if(giftPickerTarget.shatter){
          gameShatterId=String(choice.id);
          applyGameRules();
          persistGameSettings();
          renderGameSettings();
          event(`${choice.name} hediyesi seçildi`);
        } else {
          const rule=gameRules[giftPickerTarget.index];
          if(rule){
            rule.id=String(choice.id);
            rule.growth=suggestedGrowthForGift(choice);
          }
          applyGameRules();
          persistGameSettings();
          renderGameSettings();
          event(`${choice.name} hediyesi seçildi`);
        }
        if(!giftCatalog.some(entry=>String(entry.id)===String(choice.id)))giftCatalog.push(choice);
        closeGiftPicker();
      });
      list.appendChild(button);
    });
  }catch{
    if(requestId!==giftPickerRequest)return;
    list.replaceChildren();
    const error=document.createElement("p");
    error.className="orbit-gift-picker-status";
    error.textContent="Hediyeler yüklenemedi. Lütfen tekrar deneyin.";
    list.appendChild(error);
  }
}
function openGiftPicker(index,shatter=false){
  const selectedId=String(shatter?gameShatterId:gameRules[index]?.id||"");
  giftPickerTarget={index,shatter,selectedId};
  const modal=byId("orbitGiftPickerModal"),title=byId("orbitGiftPickerTitle"),search=byId("orbitGiftPickerSearch");
  if(!modal||!title||!search)return;
  title.textContent=shatter?"Haritayı parçala hediyesini seç":"Hediye "+(index+1)+" seç";
  modal.hidden=false;
  modal.setAttribute("aria-hidden","false");
  search.value="";
  renderGiftPickerResults();
  setTimeout(()=>search.focus(),0);
}
function openSpecialGiftPicker(specialType){
  const isSpeed = specialType === "speed";
  const isSuper = specialType === "superSpeed";
  const currentGift = isSpeed ? speedGift : (isSuper ? superSpeedGift : shatterGift);
  giftPickerTarget = { special: specialType, selectedId: String(currentGift.id) };
  const modal=byId("orbitGiftPickerModal"),title=byId("orbitGiftPickerTitle"),search=byId("orbitGiftPickerSearch");
  if(!modal||!title||!search)return;
  title.textContent = isSpeed
    ? "⚡ 2x Hızlanma Hediyesini Değiştir (600+ Hediye)"
    : (isSuper ? "🚀 5x Süper Hızlanma Hediyesini Değiştir (600+ Hediye)" : "💥 Herkesi Parçala Hediyesini Değiştir (600+ Hediye)");
  modal.hidden=false;
  modal.setAttribute("aria-hidden","false");
  search.value="";
  renderGiftPickerResults();
  setTimeout(()=>search.focus(),0);
}
function ruleCard(rule,index,shatter=false){
  const selectedId=String(shatter?gameShatterId:rule.id),gift=giftById(selectedId),card=document.createElement("article");
  card.className="game-gift-rule"+(shatter?" shatter":"");
  const currentGrowth = shatter ? 0 : suggestedGrowthForGift(gift);
  const growthSection = shatter
    ? '<small>Bu hediye gelince gerçek oyuncuların tamamı 10 saniyeliğine parçalanır.</small>'
    : `<div class="growth-edit-wrap"><strong>${Number(gift.coins)||1} coin = +${currentGrowth.toLocaleString("tr-TR")} kütle</strong><small>Hesap, üstteki coin-kütle ayarlarını kullanır.</small></div>`;
  card.innerHTML=`<img class="rule-gift-image" alt="Hediye görseli"><div><p>${shatter?"HARİTAYI PARÇALA":"HEDİYE "+(index+1)}</p><strong>${escapeHtml(gift.name)}</strong>${growthSection}<div class="gift-rule-actions"><button class="gift-picker-toggle" type="button">Değiştir</button><button class="gift-test" type="button">Test et</button></div></div>`;
  const image=card.querySelector(".rule-gift-image");
  setGiftImage(image,gift);
  card.querySelector(".gift-picker-toggle").addEventListener("click",()=>openGiftPicker(index,shatter));
  card.querySelector(".gift-test").addEventListener("click",()=>event("Hediye yalnızca gösterimde kullanılır; oyunu etkilemez."));
  return card;
}
function renderGameSettings(){
  const box=byId("gameGiftRules");
  // Legacy gift/coin controls retain their IDs and storage, but no longer drive gameplay.
  if(box)box.replaceChildren();
  if(byId("gameLikeEnterThreshold")) byId("gameLikeEnterThreshold").value=settings.likeEnterThreshold;
  if(byId("gameArenaWidth")) byId("gameArenaWidth").value=settings.arenaWidth||world.width||5200;
  if(byId("gameProtectionSeconds")) byId("gameProtectionSeconds").value=settings.protectionSeconds!==undefined?settings.protectionSeconds:8;
  if(byId("gameMinPlayers")) byId("gameMinPlayers").value=settings.minPlayersToConsume||5;
}
async function loadGameSettings(){try{
  const saved=JSON.parse(localStorage.getItem("mng_orbit_game_settings"));
  if(saved){
    if(saved.arenaWidth!==undefined){settings.arenaWidth=Math.max(2000,Number(saved.arenaWidth));setArenaSize(settings.arenaWidth);}
    if(saved.protectionSeconds!==undefined)settings.protectionSeconds=Math.max(0,Number(saved.protectionSeconds));
    if(saved.roundGateVersion===1&&saved.minPlayersToConsume!==undefined)settings.minPlayersToConsume=Math.max(2,Math.min(100,Math.floor(Number(saved.minPlayersToConsume)||5)));
  }
  renderGameSettings();
}catch{}}
function persistGameSettings(){
  let previous = {};
  try { previous = JSON.parse(localStorage.getItem("mng_orbit_game_settings")) || {}; } catch {}
  localStorage.setItem("mng_orbit_game_settings",JSON.stringify({
    ...previous,
    likeEnterThreshold:settings.likeEnterThreshold,
    arenaWidth:settings.arenaWidth||world.width||5200,
    protectionSeconds:settings.protectionSeconds!==undefined?settings.protectionSeconds:8,
    minPlayersToConsume:settings.minPlayersToConsume||5,
    roundGateVersion:1
  }));
}
function saveGameSettings(){
  settings.likeEnterThreshold=manualRules.likeThreshold(byId("gameLikeEnterThreshold")?.value || settings.likeEnterThreshold);
  settings.arenaWidth=Math.max(2000,Number(byId("gameArenaWidth")?.value)||5200);
  setArenaSize(settings.arenaWidth);
  settings.protectionSeconds=Math.max(0,Number(byId("gameProtectionSeconds")?.value)||0);
  settings.minPlayersToConsume=Math.max(2,Math.min(100,Math.floor(Number(byId("gameMinPlayers")?.value)||5)));
  persistGameSettings();
  event("Orbit ayarları kaydedildi (Alan: " + world.width + "x" + world.height + ", Koruma: " + settings.protectionSeconds + "sn)");
}
function testPlayer() {
  if (!simulationAuthority || roundEnding || !gameStarted) return null;
  const selected = world.players.get(selectedId);
  if (selected) return selected;
  const id = "orbit-test-manual";
  if (joinedThisRound.has(id) && !world.players.has(id)) return null;
  const fixture = player({id, nickname:"MNG Test", avatar:TEST_AVATAR}, "test");
  if (fixture) focus(fixture.id);
  return fixture;
}
let testFixtureCounter=0;
function joinTest(count=1){
  if(!simulationAuthority || roundEnding)return 0;
  if(!gameStarted)start();
  const amount=Math.max(1,Math.min(20,Math.floor(Number(count)||1)));
  let created=0;
  while(created<amount&&testFixtureCounter<200){
    const index=testFixtureCounter++,id=index===0?"orbit-test-manual":`orbit-test-manual-${index}`;
    if(joinedThisRound.has(id))continue;
    const fixture=player({id,nickname:index===0?"MNG Test":`MNG Test ${index+1}`,avatar:TEST_AVATAR},"test");
    if(fixture){created++;if(created===1)focus(fixture.id);}
  }
  return created;
}
function testGrowth() {
  if (!testPlayer()) return false;
  return growSelected();
}
function previewMass(value){
  const mass=Number(value);
  if(!Number.isSafeInteger(mass)||mass<300||mass>1000000||!simulationAuthority||roundEnding)return false;
  if(joinTest(1)!==1)return false;
  const fixture=world.players.get(selectedId);
  if(mass>fixture.mass)addMass(fixture,mass-fixture.mass);
  focus(fixture.id);
  camera.targetZoom=Math.max(.025,Math.min(camera.targetZoom,(Math.min(innerWidth,innerHeight)-160)/(rimExtent(radius(fixture.mass))*2)));
  return {id:fixture.id,mass:fixture.mass};
}
function testShatter() {
  // Former gift test buttons are display-only, including an empty arena.
  event("Hediye gösterimi oyuncu oluşturmaz veya parçalamaz.");
}
function testLikeGrowth() {
  if (!simulationAuthority || !gameStarted || roundEnding) return;
  process({event:"like", player:{id:"orbit-test-like", nickname:"MNG Beğeni Testi", avatar:TEST_AVATAR}, count:settings.likeEnterThreshold});
}
function testSwallowSound(){
  playSwallowSound();
  event("Yutma sesi testi (0 ms gecikmesiz)");
}
function growth(item, amount, singleBall=false) {
  if (!simulationAuthority || !item || roundEnding || !Number.isFinite(amount) || amount <= 0) return;
  playGrowthSound();
  const count=singleBall?1:Math.max(4,Math.min(14,Math.ceil(Math.sqrt(amount)/2.8)));
  for(let i=0;i<count;i++){
    const angle=Math.random()*Math.PI*2,distance=150+Math.random()*240;
    bubbles.push({playerId:item.id,startX:item.x+Math.cos(angle)*distance,startY:item.y+Math.sin(angle)*distance,delay:i*.055,progress:0,duration:.48+Math.random()*.22,gain:amount/count,hue:item.hue,size:15+Math.random()*9});
  }
}
const pendingLikes = new Map(), joinedThisRound = new Set(), seenEvents = new Map();
const queuedEntries = new Map();
let roundOpenedAt = Date.now(), winnerResetTimeout = null;
function rememberEvent(message) {
  const key = manualRules.eventKey(message);
  if (!key) return true;
  if (seenEvents.has(key)) return false;
  seenEvents.set(key, true);
  if (seenEvents.size > 10000) seenEvents.delete(seenEvents.keys().next().value);
  return true;
}
function acceptEntry(message) {
  if (!simulationAuthority || !message || message.event === "gift" || !message.player?.id) return false;
  if (!["follow", "like", "chat"].includes(message.event)) return false;
  if (message.event === "chat" && !manualRules.isJoinChat(message.text)) return false;
  const pId = String(message.player.id),existing=world.players.get(pId);
  if (joinedThisRound.has(pId) && !existing) return false;
  let remainingRewards=0;
  if (message.event === "like") {
    const batch = Number(message.count ?? 1);
    if (!Number.isFinite(batch) || batch <= 0) return false;
    const count = (pendingLikes.get(pId) || 0) + Math.floor(batch);
    const threshold=manualRules.likeThreshold(settings.likeEnterThreshold),rewards=Math.floor(count/threshold);
    pendingLikes.set(pId,count%threshold);
    if(rewards<1)return false;
    if(existing){growth(existing,rewards*participationLikeReward,true);return true;}
    remainingRewards=rewards-1; // The first threshold creates the fixed 300-mass entry.
  }
  if(existing)return false;
  const item = player({...message.player, id:pId}, message.event);
  if (!item) return false;
  if(remainingRewards>0)growth(item,remainingRewards*participationLikeReward,true);
  event(`${item.nickname} oyuna katıldı (${manualRules.ENTRY_MASS} kütle)`);
  return true;
}
function process(message) {
  // Gift must return before identity, dedup, queues, profile downloads or effects.
  if (!message || message.event === "gift" || !simulationAuthority || !message.player?.id) return false;
  if (!["follow", "like", "chat"].includes(message.event)) return false;
  if (message.event === "chat" && !manualRules.isJoinChat(message.text)) return false;
  if (!participationAllows(message.event)) return false;
  const timestamp = manualRules.eventTimestamp(message);
  if (timestamp !== null && timestamp < roundOpenedAt) return false;
  if (!rememberEvent(message)) return false;
  if (roundEnding) {
    const id = String(message.player.id), queued = queuedEntries.get(id);
    if (message.event === "like") {
      const batch = Number(message.count ?? 1);
      if (!Number.isFinite(batch) || batch <= 0) return false;
      if (!queued || queued.event === "like") queuedEntries.set(id, {...message, count:(queued?.count || 0)+Math.floor(batch)});
      else queuedEntries.set(id,{...queued,queuedLikes:(queued.queuedLikes||0)+Math.floor(batch)});
    } else queuedEntries.set(id,{...message,queuedLikes:(queued?.event==='like'?queued.count:queued?.queuedLikes)||0});
    return true;
  }
  return acceptEntry(message);
}
function growSelected() {
  if (!simulationAuthority || !gameStarted || roundEnding) return false;
  const item = world.players.get(selectedId);
  if (!item) return false;
  growth(item, manualRules.growthMass(item.mass) - item.mass);
  event(`${item.nickname} +${manualRules.GROWTH_STEP} kütle`);
  return true;
}
function boostSelected() {
  if (!simulationAuthority || !gameStarted || roundEnding) return false;
  const item = world.players.get(selectedId);
  if (!item) return false;
  Object.assign(item, manualRules.boost(Date.now()));
  item.pulse = 6;
  event(`${item.nickname} 5x hızlandı! (15 saniye)`);
  return true;
}
function startBattle() {
  if (!simulationAuthority || !gameStarted || roundEnding || combatGate.started) return false;
  // Accepted WIN-overlay events wait here, so reset itself always stays empty.
  for (const entry of queuedEntries.values()) {
    acceptEntry(entry);
    if(entry.event!=='like'&&entry.queuedLikes>0)acceptEntry({...entry,event:'like',count:entry.queuedLikes});
  }
  queuedEntries.clear();
  if (!combatGate.start(world.players.size)) return false;
  startTimer();
  combatStatus();
  event(`Karşılaşma başladı: ${world.players.size} oyuncu`);
  return true;
}
function removeSelected() {
  if (!simulationAuthority || !gameStarted || roundEnding) return false;
  const item = world.players.get(selectedId);
  if (!item) return false;
  world.players.delete(item.id);
  contactCooldown.forget(item.id);
  pendingLikes.delete(item.id);
  selectedId = null;
  if (cameraFollowId === item.id) cameraFollowId = null;
  event(`${item.nickname} arenadan çıkarıldı`);
  return true;
}
function feedingState(){
  return feeding.expiresAt&&feeding.expiresAt<=Date.now()
    ?{targetId:null,count:0,mass:0,active:false,expiresAt:0}:{...feeding};
}
function publishFeeding(){window.dispatchEvent(new CustomEvent("orbit-feeding",{detail:{...feeding}}));}
function stopFeeding(clear=false){
  heldFeeding=null;
  const changed=feeding.active || (clear&&feeding.expiresAt!==0);
  feeding.active=false;
  if(clear)Object.assign(feeding,{targetId:null,count:0,mass:0,expiresAt:0});
  if(changed)publishFeeding();
}
function feedingTarget(x,y){
  if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||x>=innerWidth||y>=innerHeight)return null;
  // Pointer capture keeps delivering canvas events over UI; hit-test the actual surface.
  if(document.elementFromPoint(x,y)!==canvas)return null;
  const at=point(x,y);
  return [...world.players.values()].sort((a,b)=>b.mass-a.mass).find(item=>{
    const pieces=item.split?item.split.pieces:[item];
    return pieces.some(piece=>Math.hypot(at.x-piece.x,at.y-piece.y)<radius(piece.mass));
  })||null;
}
function updateFeeding(){
  if(feeding.expiresAt&&feeding.expiresAt<=Date.now()){
    Object.assign(feeding,{targetId:null,count:0,mass:0,active:false,expiresAt:0});publishFeeding();
  }
  if(!heldFeeding)return;
  if(!simulationAuthority||!gameStarted||roundEnding||hotkeysBlocked({target:canvas})){stopFeeding();return;}
  const item=feedingTarget(heldFeeding.x,heldFeeding.y);
  if(!item){
    heldFeeding.targetId=null;
    if(feeding.active){feeding.active=false;publishFeeding();}
    return;
  }
  if(heldFeeding.targetId!==item.id){
    heldFeeding.targetId=item.id;
    Object.assign(feeding,{targetId:item.id,count:0,mass:0,active:false,expiresAt:Date.now()+FEED_STATUS_MS});
    publishFeeding();
  }
  if(performance.now()<heldFeeding.nextAt)return;
  // One +50 ball per cadence; never catch up with a burst after a delayed frame.
  heldFeeding.nextAt=performance.now()+FEED_INTERVAL_MS;
  selectedId=item.id;cameraFollowId=null;
  growth(item,manualRules.GROWTH_STEP,true);
  feeding.count++;feeding.mass=feeding.count*manualRules.GROWTH_STEP;
  feeding.active=true;feeding.expiresAt=Date.now()+FEED_STATUS_MS;publishFeeding();
}
function update(delta) {
  updateFeeding();
  const all=[...world.players.values()];
  if (!simulationAuthority) { combatStatus(); return; }
  const combatRunning=gameStarted&&!roundEnding&&combatGate.advance();
  combatStatus();
  world.clashes=world.clashes.filter(clash=>performance.now()-clash.started<450);
  if(combatRunning) for(const item of all){const {target,threat}=combatRules.opponents(item,all),targetDistance=target?Math.hypot(target.x-item.x,target.y-item.y):Infinity,threatDistance=threat?Math.hypot(threat.x-item.x,threat.y-item.y):Infinity;
    let ax=Math.sin(performance.now()/1000+item.hue)*3,ay=Math.cos(performance.now()/1200+item.hue)*3;
    if(threat&&threatDistance<900){ax+=(item.x-threat.x)/Math.max(1,threatDistance)*135;ay+=(item.y-threat.y)/Math.max(1,threatDistance)*135;}else if(target){ax+=(target.x-item.x)/Math.max(1,targetDistance)*300;ay+=(target.y-item.y)/Math.max(1,targetDistance)*300;}
    const speedMult = manualRules.boostMultiplier(item, Date.now());
    ax *= speedMult; ay *= speedMult;
    item.vx+=ax*delta;item.vy+=ay*delta;const speed=Math.hypot(item.vx,item.vy),limit=Math.max(40,140-Math.sqrt(item.mass)*1.05)*speedMult;if(speed>limit){item.vx=item.vx/speed*limit;item.vy=item.vy/speed*limit;}const outside=radius(item.mass)*.5,minX=-outside,maxX=world.width+outside,minY=-outside,maxY=world.height+outside;item.x=Math.max(minX,Math.min(maxX,item.x+item.vx*delta));item.y=Math.max(minY,Math.min(maxY,item.y+item.vy*delta));if(item.x===minX||item.x===maxX)item.vx*=-.32;if(item.y===minY||item.y===maxY)item.vy*=-.32;item.pulse=Math.max(0,item.pulse-delta*2);}
  if(combatRunning){
    const dead=new Set(),now=Date.now();
    for(let i=0;i<all.length;i++)for(let j=i+1;j<all.length;j++){
      const first=all[i],second=all[j];
      if(first.hp<=0||second.hp<=0)continue;
      if(Math.hypot(first.x-second.x,first.y-second.y)>radius(first.mass)+radius(second.mass))continue;
      OrbitCollision.separate(first,second,radius);
      if(now<first.spawnProtectedUntil||now<second.spawnProtectedUntil)continue;
      if(!contactCooldown.tryHit(first.id,second.id,now))continue;
      const hit=combatRules.exchange(first,second);
      if(!hit)continue;
      first.hp=hit.firstHp;second.hp=hit.secondHp;
      first.hitUntil=second.hitUntil=now+combatRules.HIT_FLASH_MS;
      const contactT=radius(first.mass)/(radius(first.mass)+radius(second.mass));
      world.clashes.push({x:first.x+(second.x-first.x)*contactT,y:first.y+(second.y-first.y)*contactT,started:performance.now(),size:Math.max(14,Math.min(55,(radius(first.mass)+radius(second.mass))*.16))});
      if(world.clashes.length>32)world.clashes.splice(0,world.clashes.length-32);
      if(first.hp===0)dead.add(first.id);
      if(second.hp===0)dead.add(second.id);
    }
    for(const id of dead){
      const defeated=world.players.get(id);world.players.delete(id);contactCooldown.forget(id);
      if(selectedId===id)selectedId=null;if(cameraFollowId===id)cameraFollowId=null;
      event(`${defeated.nickname} elendi`);
    }
  }
  for(let i=bubbles.length-1;i>=0;i--){const bubble=bubbles[i],item=world.players.get(bubble.playerId);if(!item){bubbles.splice(i,1);continue;}bubble.delay-=delta;if(bubble.delay>0)continue;bubble.progress+=delta/bubble.duration;if(bubble.progress>=1){addMass(item,bubble.gain);playGrowthSound();bubbles.splice(i,1);}}
  // Retired absorption buffers cannot add mass or restore health.
  swallows.length=0;
  if(cameraFollowId&&!dragging){const item=world.players.get(cameraFollowId);if(item){camera.x+=(item.x-camera.x)*Math.min(1,delta*3);camera.y+=(item.y-camera.y)*Math.min(1,delta*3);}}
  if(combatGate.started&&roundHadContest&&!roundEnding){
    if(world.players.size===1)winner([...world.players.values()][0]);
    else if(world.players.size===0){reset();event("Beraberlik · Yeni tur boş, P ile başlat");}
  }
  updateTimer();leaders();selection();
}
function drawBubble(bubble) { if(bubble.delay>0)return;const item=world.players.get(bubble.playerId);if(!item)return;const eased=1-Math.pow(1-Math.min(1,bubble.progress),3),x=bubble.startX+(item.x-bubble.startX)*eased,y=bubble.startY+(item.y-bubble.startY)*eased,size=bubble.size*(1-eased*.35);ctx.save();ctx.beginPath();ctx.fillStyle="hsla("+bubble.hue+",96%,72%,.9)";ctx.shadowBlur=18;ctx.shadowColor="hsla("+bubble.hue+",96%,66%,.9)";ctx.arc(x,y,size+3,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2);ctx.clip();if(item.image&&item.image.complete)ctx.drawImage(item.image,x-size,y-size,size*2,size*2);else{ctx.fillStyle="hsl("+bubble.hue+",78%,45%)";ctx.fillRect(x-size,y-size,size*2,size*2);ctx.fillStyle="#fff";ctx.font="700 "+Math.max(10,size)+"px Segoe UI";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(item.nickname.slice(0,1).toUpperCase(),x,y);}ctx.restore(); }
function rimExtent(size){return size*(globalThis.OrbitRimEffects?.outerScale||1.85);}
function visibleAt(x,y,size){const extent=rimExtent(size)+75;return Math.abs(x-camera.x)<innerWidth/(2*camera.zoom)+extent&&Math.abs(y-camera.y)<innerHeight/(2*camera.zoom)+extent;}
let rimClock=0;
function drawRim(item,x,y,size){
  if(!globalThis.OrbitRimEffects||!visibleAt(x,y,size))return;
  OrbitRimEffects.draw(ctx,{x,y,radius:size,mass:item.mass,hue:item.hue,time:rimClock,selected:selectedId===item.id,boosted:manualRules.boostMultiplier(item,Date.now())>1,quality:world.players.size>30||size*camera.zoom<70?'low':'high'});
}
function drawPlayerRims(item){
  if(item.split){for(const piece of item.split.pieces)drawRim(item,piece.x,piece.y,radius(piece.mass));}
  else drawRim(item,item.x,item.y,radius(item.mass));
}
function drawVitality(item){
  const size=radius(item.mass);if(!visibleAt(item.x,item.y,size))return;
  const w=Math.max(90,Math.min(210,size*1.85)),x=item.x-w/2,y=item.y+size+18,ratio=Math.max(0,Math.min(1,item.hp/item.maxHp));
  ctx.save();ctx.fillStyle='rgba(3,12,27,.94)';ctx.fillRect(x-7,y-12,w+14,43);
  ctx.fillStyle='#25324a';ctx.fillRect(x,y+8,w,7);ctx.fillStyle='hsl('+Math.round(ratio*130)+',85%,61%)';ctx.fillRect(x,y+8,w*ratio,7);
  ctx.font='800 10px Segoe UI';ctx.textBaseline='top';ctx.textAlign='left';ctx.fillStyle='#e5f5ff';ctx.fillText('CAN '+Math.ceil(item.hp)+' / '+item.maxHp,x,y-5);ctx.textAlign='right';ctx.fillStyle='#ffd184';ctx.fillText('GÜÇ '+item.damage,x+w,y-5);
  if(item.hitUntil>Date.now()){ctx.strokeStyle='#ff9c59';ctx.lineWidth=3;ctx.shadowColor='#ff6a36';ctx.shadowBlur=9;ctx.beginPath();ctx.arc(item.x,item.y,size+3,0,Math.PI*2);ctx.stroke();}
  ctx.restore();
}
function drawClashes(){
  const now=performance.now();for(const clash of world.clashes){
    const t=Math.max(0,Math.min(1,(now-clash.started)/450));if(t>=1)continue;
    ctx.save();ctx.globalAlpha=(1-t)*.9;ctx.lineWidth=2.5*(1-t)+.5;ctx.strokeStyle=t<.3?'#fff3cf':'#ffad54';ctx.beginPath();ctx.arc(clash.x,clash.y,clash.size*(.2+t*1.4),0,Math.PI*2);ctx.stroke();
    for(let i=0;i<7;i++){const a=i*2.39996+clash.started*.001,d=clash.size*(.3+t*2),tail=Math.max(2,clash.size*.25*(1-t));ctx.beginPath();ctx.moveTo(clash.x+Math.cos(a)*d,clash.y+Math.sin(a)*d);ctx.lineTo(clash.x+Math.cos(a)*(d+tail),clash.y+Math.sin(a)*(d+tail));ctx.stroke();}
    ctx.restore();
  }
}
function drawPlayer(item) { if(item.split){drawSplitPlayer(item);return;}const size=radius(item.mass);if(!visibleAt(item.x,item.y,size))return;ctx.beginPath();ctx.fillStyle="hsla("+item.hue+",88%,64%,.15)";ctx.arc(item.x,item.y,size+item.pulse*8,0,Math.PI*2);ctx.fill();ctx.save();ctx.beginPath();ctx.arc(item.x,item.y,size,0,Math.PI*2);ctx.clip();const gradient=ctx.createRadialGradient(item.x-size*.35,item.y-size*.4,2,item.x,item.y,size);gradient.addColorStop(0,"hsl("+item.hue+",96%,75%)");gradient.addColorStop(1,"hsl("+item.hue+",72%,34%)");ctx.fillStyle=gradient;ctx.fillRect(item.x-size,item.y-size,size*2,size*2);if(item.image&&item.image.complete){ctx.drawImage(item.image,item.x-size,item.y-size,size*2,size*2);ctx.fillStyle="rgba(7,12,28,.18)";ctx.fillRect(item.x-size,item.y-size,size*2,size*2);}else{ctx.fillStyle="#f5fbff";ctx.font=Math.max(14,size*.65)+"px Segoe UI";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(item.nickname.slice(0,1).toUpperCase(),item.x,item.y);}ctx.restore();if (item.speedBoostUntil && item.speedBoostUntil > Date.now()) {
    ctx.save();
    ctx.strokeStyle = "#25f4ee";
    ctx.lineWidth = 4;
    ctx.setLineDash([10, 6]);
    ctx.beginPath();
    ctx.arc(item.x, item.y, size + 8, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (item.spawnProtectedUntil && item.spawnProtectedUntil > Date.now()) {
    ctx.save();
    ctx.strokeStyle = "rgba(37, 244, 238, 0.95)";
    ctx.lineWidth = 4;
    ctx.shadowBlur = 16;
    ctx.shadowColor = "#25f4ee";
    ctx.beginPath();
    ctx.arc(item.x, item.y, size + 11, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255, 215, 0, 0.85)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(item.x, item.y, size + 6 + Math.sin(Date.now() / 140) * 3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();ctx.lineWidth=selectedId===item.id?5:2.5;ctx.strokeStyle=selectedId===item.id?"#fff2ad":"hsla("+item.hue+",90%,80%,.95)";ctx.arc(item.x,item.y,size,0,Math.PI*2);ctx.stroke();if(size>25){ctx.textAlign="center";ctx.textBaseline="top";ctx.font="800 "+Math.max(11,Math.min(18,size*.24))+"px Segoe UI";ctx.fillStyle="#ffef9e";ctx.fillText(Math.round(item.mass)+" KÜTLE",item.x,item.y+size+53);ctx.font="700 "+Math.max(12,Math.min(20,size*.28))+"px Segoe UI";ctx.fillStyle="#f8fbff";ctx.fillText(item.nickname.slice(0,16),item.x,item.y+size+75);}}
function drawSplitPlayer(item){const pieces=item.split.pieces,core=pieces[0],totalSize=radius(item.mass);for(const piece of pieces){const size=radius(piece.mass);if(!visibleAt(piece.x,piece.y,size))continue;ctx.save();ctx.beginPath();ctx.fillStyle="hsla("+item.hue+",90%,62%,.82)";ctx.shadowBlur=15;ctx.shadowColor="hsla("+item.hue+",90%,62%,.8)";ctx.arc(piece.x,piece.y,size+2,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.beginPath();ctx.arc(piece.x,piece.y,size,0,Math.PI*2);ctx.clip();if(item.image&&item.image.complete)ctx.drawImage(item.image,piece.x-size,piece.y-size,size*2,size*2);else{ctx.fillStyle="hsl("+item.hue+",72%,40%)";ctx.fillRect(piece.x-size,piece.y-size,size*2,size*2);ctx.fillStyle="#fff";ctx.font="700 "+Math.max(12,size*.7)+"px Segoe UI";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(item.nickname.slice(0,1).toUpperCase(),piece.x,piece.y);}ctx.restore();ctx.beginPath();ctx.lineWidth=piece===core?4:2;ctx.strokeStyle=piece===core?"#fff2ad":"hsla("+item.hue+",90%,80%,.9)";ctx.arc(piece.x,piece.y,size,0,Math.PI*2);ctx.stroke();}ctx.textAlign="center";ctx.textBaseline="top";ctx.font="800 "+Math.max(11,Math.min(18,totalSize*.24))+"px Segoe UI";ctx.fillStyle="#ffef9e";ctx.fillText(Math.round(item.mass)+" KÜTLE",core.x,core.y+radius(core.mass)+53);ctx.font="700 "+Math.max(12,Math.min(20,totalSize*.28))+"px Segoe UI";ctx.fillStyle="#f8fbff";ctx.fillText(item.nickname.slice(0,16),core.x,core.y+radius(core.mass)+75);}
function drawSwallow(swallow){const eater=world.players.get(swallow.eaterId);if(!eater)return;const progress=Math.min(1,swallow.progress||0),ease=1-Math.pow(1-progress,3),x=swallow.startX+(eater.x-swallow.startX)*ease,y=swallow.startY+(eater.y-swallow.startY)*ease,size=Math.max(3,radius(swallow.amount/.8)*(1-ease*.82));ctx.save();ctx.globalAlpha=Math.max(.15,1-ease*.45);ctx.beginPath();ctx.fillStyle="hsla("+swallow.hue+",90%,65%,.85)";ctx.shadowBlur=18;ctx.shadowColor="hsla("+swallow.hue+",90%,62%,.9)";ctx.arc(x,y,size+3,0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;ctx.beginPath();ctx.arc(x,y,size,0,Math.PI*2);ctx.clip();if(swallow.image&&swallow.image.complete)ctx.drawImage(swallow.image,x-size,y-size,size*2,size*2);else{ctx.fillStyle="hsl("+swallow.hue+",70%,42%)";ctx.fillRect(x-size,y-size,size*2,size*2);ctx.fillStyle="#fff";ctx.font="700 "+Math.max(10,size)+"px Segoe UI";ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText((swallow.nickname||"?").slice(0,1).toUpperCase(),x,y);}ctx.restore();}
function draw() { ctx.clearRect(0,0,innerWidth,innerHeight);ctx.fillStyle="rgba(3,8,24,.42)";ctx.fillRect(0,0,innerWidth,innerHeight);camera.zoom+=(camera.targetZoom-camera.zoom)*.13;ctx.save();ctx.translate(innerWidth/2,innerHeight/2);ctx.scale(camera.zoom,camera.zoom);ctx.translate(-camera.x,-camera.y);ctx.fillStyle="rgba(7,25,63,.64)";ctx.fillRect(0,0,world.width,world.height);ctx.strokeStyle="rgba(113,224,219,.14)";ctx.lineWidth=2;for(let x=0;x<=world.width;x+=250){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,world.height);ctx.stroke();}for(let y=0;y<=world.height;y+=250){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(world.width,y);ctx.stroke();}ctx.strokeStyle="rgba(105,233,221,.8)";ctx.lineWidth=10;ctx.strokeRect(0,0,world.width,world.height);ctx.strokeStyle="rgba(255,237,166,.6)";ctx.lineWidth=2;ctx.strokeRect(16,16,world.width-32,world.height-32);for(const cloud of world.dust){ctx.beginPath();ctx.fillStyle="hsla("+cloud.hue+",82%,63%,.07)";ctx.arc(cloud.x,cloud.y,cloud.radius,0,Math.PI*2);ctx.fill();}for(const star of world.stars){ctx.fillStyle="rgba(221,239,255,"+star.alpha+")";ctx.fillRect(star.x,star.y,star.size,star.size);}const drawable=[...world.players.values()].sort((a,b)=>a.mass-b.mass);drawable.forEach(drawPlayerRims);drawClashes();drawable.forEach(drawPlayer);drawable.forEach(drawVitality);bubbles.forEach(drawBubble);swallows.forEach(drawSwallow);ctx.restore(); }
function leaders() { const list=[...world.players.values()].sort((a,b)=>b.mass-a.mass).slice(0,7),box=byId("leaderboardList"),signature=list.map(item=>item.id+":"+Math.round(item.mass)+":"+item.imageUrl).join("|");if(box.dataset.signature===signature)return;box.dataset.signature=signature;if(socket&&socket.readyState===WebSocket.OPEN)socket.send(JSON.stringify({type:"leaderboard",entries:list.map(item=>({id:item.id,nickname:item.nickname,avatar:item.imageUrl||item.avatar||item.avatarFallback,mass:item.mass}))}));box.replaceChildren(...list.map((item,index)=>{const row=document.createElement("li"),source=item.imageUrl||item.avatar||item.avatarFallback||item.avatarLastResort;row.innerHTML="<b>"+(index+1)+"</b>"+(source?'<img src="'+proxy(source,item.id)+'" alt="'+escapeHtml(item.nickname)+'">':"")+'<span class="rank-name">'+escapeHtml(item.nickname)+'</span><span class="rank-mass">'+Math.round(item.mass)+"</span>";row.querySelector("img")?.addEventListener("error",e=>{const fall=document.createElement("span");fall.className="rank-avatar";fall.textContent=item.nickname.slice(0,1).toUpperCase();e.currentTarget.replaceWith(fall);});row.addEventListener("click",()=>focus(item.id));return row;})); }

function focus(id){const item=world.players.get(id);if(!item)return;selectedId=id;cameraFollowId=id;camera.x=item.x;camera.y=item.y;camera.targetZoom=Math.max(.42,Math.min(2.4,105/radius(item.mass)));}
function selection(){}
function clamp(){const marginX=world.width*.65,marginY=world.height*.65;camera.x=Math.max(-marginX,Math.min(world.width+marginX,camera.x));camera.y=Math.max(-marginY,Math.min(world.height+marginY,camera.y));}
function point(x,y){return{x:(x-innerWidth/2)/camera.zoom+camera.x,y:(y-innerHeight/2)/camera.zoom+camera.y};}
function renderTimer(seconds){const safe=Math.max(0,Math.ceil(seconds)),minutes=Math.floor(safe/60),remainder=String(safe%60).padStart(2,"0");byId("roundTimer").querySelector("b").textContent=String(minutes).padStart(2,"0")+":"+remainder;}
function updateTimer(){if(!simulationAuthority||!gameStarted||!combatGate.started||!roundEndsAt||roundEnding||timerPaused)return;const remaining=(roundEndsAt-Date.now())/1000;renderTimer(remaining);if(remaining<=0){const leader=[...world.players.values()].sort((a,b)=>b.mass-a.mass)[0];if(leader)winner(leader);else reset();}}
function updateTimerBtnLabels() {
  const toggleBtn = byId("timerToggleBtn") || byId("timerPauseButton");
  if (toggleBtn) {
    toggleBtn.textContent = timerPaused ? "▶ Devam Et" : "⏸ Duraklat";
  }
}
function startTimer(){
  if (!simulationAuthority || !gameStarted || !combatGate.started || roundEnding) return false;
  timerPaused=false;
  pausedRemaining=0;
  roundEnding=false;
  roundEndsAt=Date.now()+settings.roundDuration*1000;
  renderTimer(settings.roundDuration);
  updateTimerBtnLabels();
}
function toggleTimer(){
  if(!simulationAuthority || !gameStarted || !combatGate.started || roundEnding) return;
  if(timerPaused){
    timerPaused=false;
    roundEndsAt=Date.now()+pausedRemaining*1000;
  }else{
    pausedRemaining=Math.max(0,(roundEndsAt-Date.now())/1000);
    timerPaused=true;
  }
  updateTimerBtnLabels();
}
function finishRound(){
  if(!simulationAuthority || !gameStarted || !combatGate.started || roundEnding) return;
  const players = [...world.players.values()].sort((a,b) => b.mass - a.mass);
  if(players.length > 0){
    winner(players[0]);
    event("🏆 Tur bitirildi! Kazanan: " + players[0].nickname);
  } else {
    event("Henüz oyunda lider oyuncu bulunmuyor!");
  }
}
function makeElementDraggable(element, storageKey) {
  if (!element) return;
  const savedPos = localStorage.getItem(storageKey);
  if (savedPos) {
    try {
      const pos = JSON.parse(savedPos);
      if (pos.left !== undefined && pos.top !== undefined) {
        element.style.left = pos.left + "px";
        element.style.top = pos.top + "px";
        element.style.right = "auto";
        element.style.bottom = "auto";
      }
    } catch {}
  }

  let isDragging = false, startX, startY, initialLeft, initialTop;
  const header = element.querySelector("h2") || element;
  header.style.cursor = "grab";

  header.addEventListener("mousedown", (e) => {
    if (e.target.tagName === "BUTTON" || e.target.closest("button")) return;
    isDragging = true;
    startX = e.clientX;
    startY = e.clientY;
    const rect = element.getBoundingClientRect();
    initialLeft = rect.left;
    initialTop = rect.top;
    header.style.cursor = "grabbing";
    element.style.right = "auto";
    element.style.bottom = "auto";
    element.style.left = initialLeft + "px";
    element.style.top = initialTop + "px";
    e.preventDefault();
  });

  window.addEventListener("mousemove", (e) => {
    if (!isDragging) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    const nextLeft = Math.max(0, Math.min(window.innerWidth - element.offsetWidth, initialLeft + dx));
    const nextTop = Math.max(0, Math.min(window.innerHeight - element.offsetHeight, initialTop + dy));
    element.style.left = nextLeft + "px";
    element.style.top = nextTop + "px";
  });

  window.addEventListener("mouseup", () => {
    if (!isDragging) return;
    isDragging = false;
    header.style.cursor = "grab";
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        left: parseInt(element.style.left),
        top: parseInt(element.style.top)
      }));
    } catch {}
  });
}

function modifyWinCount(id, delta) {
  if (!simulationAuthority) return;
  const current = wins.get(id);
  if (!current) return;
  current.count = Math.max(0, (current.count || 0) + delta);
  if (current.count <= 0) {
    wins.delete(id);
  } else {
    wins.set(id, current);
  }
  renderWins();
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({
      type: "winner-update",
      winnersList: [...wins.values()].sort((a,b) => b.count - a.count)
    }));
  }
}

function renderWins(){
  const box=byId("winsList");
  if (!box) return;
  const sorted = [...wins.values()].sort((a,b)=>b.count-a.count).slice(0,12);
  box.replaceChildren(...sorted.map((entry, index)=>{
    const row=document.createElement("li");
    const rankClass = index === 0 ? "rank-1" : (index === 1 ? "rank-2" : (index === 2 ? "rank-3" : ""));
    if (rankClass) row.classList.add(rankClass);

    const crownHtml = index === 0 ? '<span class="win-crown" title="Lider Şampiyon">👑</span>' : (index === 1 ? '<span class="win-crown" style="font-size:12px;">🥈</span>' : (index === 2 ? '<span class="win-crown" style="font-size:12px;">🥉</span>' : ''));

    row.innerHTML = `
      <div class="win-avatar-wrap">
        ${crownHtml}
        <img src="${proxy(entry.avatar,entry.id)}" alt="">
      </div>
      <div class="win-user-info">
        <span>${escapeHtml(entry.nickname)}</span>
      </div>
      <div class="win-controls">
        <button class="win-btn minus" type="button" title="Azalt">-</button>
        <b class="win-count-badge">${entry.count}X</b>
        <button class="win-btn plus" type="button" title="Arttır">+</button>
      </div>
    `;

    row.querySelector(".win-btn.minus")?.addEventListener("click", (e) => {
      e.stopPropagation();
      modifyWinCount(entry.id, -1);
    });
    row.querySelector(".win-btn.plus")?.addEventListener("click", (e) => {
      e.stopPropagation();
      modifyWinCount(entry.id, 1);
    });

    return row;
  }));
}
function reset(){
  if (!simulationAuthority) return false;
  stopFeeding(true);
  clearTimeout(winnerResetTimeout);winnerResetTimeout=null;
  world.players.clear();bubbles.length=0;swallows.length=0;world.clashes.length=0;pendingLikes.clear();joinedThisRound.clear();testFixtureCounter=0;contactCooldown.reset();
  roundOpenedAt=Date.now();combatGate.reset();selectedId=null;cameraFollowId=null;
  roundHadContest=false;roundEnding=false;roundEndsAt=0;timerPaused=false;pausedRemaining=0;
  renderTimer(settings.roundDuration);updateTimerBtnLabels();combatStatus();
  camera.x=world.width/2;camera.y=world.height/2;camera.zoom=.48;camera.targetZoom=.48;
  byId("victoryOverlay").hidden=true;event("Yeni tur boş: katılım bekleniyor · P ile başlat");
  return true;
}
function celebrateGifts(){const box=byId("giftFireworks");box.replaceChildren();for(let index=0;index<24;index++){const spark=document.createElement('i'),angle=index*Math.PI/12,distance=180+Math.random()*280;spark.className='gift-firework orbit-victory-spark';spark.style.setProperty('--x',`${Math.cos(angle)*distance}px`);spark.style.setProperty('--y',`${Math.sin(angle)*distance}px`);spark.style.setProperty('--delay',`${Math.random()*.45}s`);box.append(spark);}}
function winner(item){
  if (!simulationAuthority || roundEnding || !combatGate.started) return;
  stopFeeding();
  roundEnding=true;
  const avatar=item.imageUrl||item.avatar||item.avatarFallback||item.avatarLastResort;
  const current=wins.get(item.id)||{id:item.id,nickname:item.nickname,avatar,count:0};
  current.count++;
  current.avatar=avatar;
  wins.set(item.id,current);
  renderWins();
  if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify({type:"winner",winner:current,winnersList:[...wins.values()].sort((a,b)=>b.count-a.count)}));

  const highResUrl = item.avatar && item.avatar!==TEST_AVATAR ? `/api/avatar?highres=1&user=${encodeURIComponent(item.id)}&url=${encodeURIComponent(item.avatar)}` : proxy(avatar,item.id);
  const winImg = byId("winnerAvatar");
  winImg.onerror = () => { winImg.src = proxy(avatar,item.id); };
  winImg.src = highResUrl;

  byId("winnerName").textContent=item.nickname;
  byId("winnerScore").textContent=Math.round(item.mass)+" kütle ile turu kazandı";
  celebrateGifts();
  byId("victoryOverlay").hidden=false;

  setTimeout(() => { playWinnerSound(); }, 90);
  winnerResetTimeout=setTimeout(reset,7500);
}
function start(){gameStarted=true;byId("gameShell").hidden=false;byId("introScreen").classList.add("hidden");combatStatus();}
function background(index){
 const videos=[...document.querySelectorAll('.background-video[data-background]')];
 if(!videos.some(v=>Number(v.dataset.background)===index))index=0;
 const custom=byId('customBgVideo'); if(custom){custom.pause();custom.style.display='none'}
 videos.forEach(video=>{const active=Number(video.dataset.background)===index;video.classList.toggle('active',active);if(active){video.muted=true;video.play().catch(()=>video.addEventListener('canplay',()=>video.play().catch(()=>{}),{once:true}));}else video.pause()});
 document.querySelectorAll('.background-option').forEach(button=>button.classList.toggle('selected',Number(button.dataset.background)===index));
 byId('backgroundMenu').hidden=true;try{localStorage.setItem('mng_orbit_selected_background',String(index))}catch{}
}
async function sharedBackgrounds(){
  try{
    let backgrounds = [];
    try {
      const res = await fetch("/api/backgrounds");
      if (res.ok) backgrounds = await res.json();
    } catch {}

    if (!Array.isArray(backgrounds)) backgrounds = [];

    const stage = document.querySelector(".background-stage");
    const options = document.querySelector(".background-options");
    if (!stage || !options) return;
    const start = 4;
    for (const button of options.querySelectorAll('[data-background]')) {
      const original = document.querySelector('.background-stage video[data-background="' + button.dataset.background + '"]');
      if (original && !button.querySelector('video')) {
        const preview = original.cloneNode(); preview.removeAttribute('autoplay'); preview.className = ''; preview.removeAttribute('data-background'); preview.preload = 'metadata'; preview.muted = true;
        button.prepend(preview);
        button.onmouseenter = () => preview.play().catch(()=>{});
        button.onmouseleave = () => preview.pause();
      }
    }

    backgrounds.forEach((item, offset) => {
      const index = start + offset;
      const video = document.createElement("video");
      const button = document.createElement("button");
      video.className = "background-video";
      video.dataset.background = index;
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
      video.preload = "none";
      video.src = item.src;
      stage.append(video);

      button.className = "background-option";
      button.dataset.background = index;
      button.type = "button";
      button.innerHTML = `<video muted loop playsinline preload="metadata" src="${item.src}"></video><span>${String(index + 1).padStart(2, "0")}</span><b>${item.name}</b>`;
      button.addEventListener("mouseenter", () => button.querySelector("video")?.play().catch(()=>{}));
      button.addEventListener("mouseleave", () => { const preview=button.querySelector("video"); if(preview){preview.pause();preview.currentTime=0;} });
      button.addEventListener("click", () => background(index));
      options.append(button);
    });

    const savedBg = localStorage.getItem("mng_orbit_selected_background");
    background(savedBg === null ? 0 : Number(savedBg));
  } catch(e) {
    console.warn("sharedBackgrounds error:", e);
  }
}

// =====================================================================
// USERNAME HAFIZASI — Son kullanıcı adını localStorage'a kaydet
// =====================================================================
const usernameInput = byId("username");
const savedUsername = localStorage.getItem("mng_orbit_last_username");
if (savedUsername) usernameInput.value = savedUsername;

function connectLive(value){
  const username=String(value||"").replace(/^@/,"").trim();
  if(!simulationAuthority||!username||!socket||socket.readyState!==WebSocket.OPEN)return false;
  byId("username").value=username;
  try{localStorage.setItem("mng_orbit_last_username",username);}catch{}
  byId("connectButton").disabled=true;
  byId("introStatus").textContent="TikTok yayınına bağlanılıyor...";
  liveState="connecting";
  socket.send(JSON.stringify({type:"connect",username}));
  return true;
}
function disconnectLive(){
  if(!simulationAuthority)return false;
  if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify({type:"disconnect"}));
  liveState="idle";
  queuedEntries.clear();reset();
  byId("connectionState").textContent="Bağlantı kapatıldı.";
  return true;
}
function openSettings(){
  const panel=byId("orbitGameSettings");
  if(!panel)return false;
  panel.hidden=false;renderGameSettings();return true;
}
function openSocket(){
  socket=new WebSocket((location.protocol==="https:"?"wss://":"ws://")+location.host+"?role=game");
  socket.addEventListener("open",()=>{const autoUser=new URLSearchParams(location.search).get("autoUser");if(autoUser)connectLive(autoUser);});
  socket.addEventListener("message",e=>{
    let msg;
    try { msg=JSON.parse(e.data); } catch { return; }
    if(msg.type==="simulation-owner"){
      ownershipObserved=true;
      simulationAuthority=msg.active===true;
      if(!simulationAuthority){
        stopFeeding();
        combatGate.reset();roundEndsAt=0;timerPaused=false;pausedRemaining=0;
        byId("introStatus").textContent="Oyun başka bir pencerede açık.";
        byId("connectionState").textContent="Oyun başka bir pencerede açık.";
      }
      combatStatus();
      return;
    }
    if(msg.type==="status"){
      liveState=msg.state;
      byId("introStatus").textContent=msg.message;
      byId("connectionState").textContent=!simulationAuthority?"Oyun başka bir pencerede açık.":msg.state==="connected"?msg.message:msg.state==="connecting"?"Bağlanıyor...":"Bağlantı bekleniyor";
      if(!simulationAuthority)byId("introStatus").textContent="Oyun başka bir pencerede açık.";
      if(msg.state==="connected"){byId("connectButton").textContent="Bağlandı";byId("connectButton").disabled=true;}
      if(msg.state==="idle"||msg.state==="error"){byId("connectButton").textContent="Bağlan";byId("connectButton").disabled=false;}
    }
    if(msg.type==="orbit-event"&&gameStarted)process(msg);
  });
  socket.addEventListener("close",()=>{
    // An acknowledged owner must not keep simulating while another tab takes over.
    if(ownershipObserved){simulationAuthority=false;stopFeeding();combatGate.reset();roundEndsAt=0;timerPaused=false;pausedRemaining=0;combatStatus();}
    byId("connectionState").textContent="Bağlantı yeniden kuruluyor";
    setTimeout(openSocket,1500);
  });
  socket.addEventListener("error",()=>{ try{socket.close();}catch{} });
}
byId("connectForm").addEventListener("submit",e=>{
  e.preventDefault();
  connectLive(byId("username").value);
});
byId("startGameButton").addEventListener("click",start);
byId("offlineStartButton")?.addEventListener("click",()=>{
  start();
  if(!simulationAuthority || roundEnding)return;
  const demo=["Ahmet_TR","Selin_06","Mehmet_VIP","Ayse_Yildiz","Deniz_34"];
  demo.forEach((name,idx)=>{
    player({id:"demo-"+idx,nickname:name,mass:200+idx*80},"follow");
  });
});
byId("disconnectButton")?.addEventListener("click",()=>{if(!disconnectLive())return;gameStarted=false;byId("gameShell").hidden=true;byId("introScreen").classList.remove("hidden");byId("username")?.focus();});
byId("backgroundButton")?.addEventListener("click",()=>byId("backgroundMenu").hidden=!byId("backgroundMenu").hidden);
byId("fullscreenButton")?.addEventListener("click",()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().catch(()=>{}));
document.querySelectorAll(".background-option").forEach(button=>button.addEventListener("click",()=>background(Number(button.dataset.background))));

byId("gameSettingsButton")?.addEventListener("click",openSettings);
byId("closeGameSettings")?.addEventListener("click",()=>{closeGiftPicker();byId("orbitGameSettings").hidden=true;});
byId("saveGameSettings")?.addEventListener("click",saveGameSettings);
byId("testShatterButton")?.addEventListener("click",testShatter);
byId("testLikeButton")?.addEventListener("click",testLikeGrowth);
byId("testSwallowButton")?.addEventListener("click",testSwallowSound);

function testSpeedBoost(multiplier = 2.0, label = "2x") {
  if (!testPlayer()) return false;
  return boostSelected();
}

byId("testSpeedButton")?.addEventListener("click", () => testSpeedBoost(2.0, "2x"));
byId("testSuperSpeedButton")?.addEventListener("click", () => testSpeedBoost(5.0, "5x Süper"));

byId("changeSpeedGiftBtn")?.addEventListener("click", () => openSpecialGiftPicker("speed"));
byId("changeSuperSpeedGiftBtn")?.addEventListener("click", () => openSpecialGiftPicker("superSpeed"));
byId("changeShatterGiftBtn")?.addEventListener("click", () => openSpecialGiftPicker("shatter"));

function hotkeysBlocked(e) {
  const editing = node => node?.isContentEditable || node?.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="dialog"],[role="menu"],[data-orbit-hotkeys-block]');
  if (e.isComposing || e.ctrlKey || e.altKey || e.metaKey || editing(e.target) || editing(document.activeElement)) return true;
  return ["orbitBMenu","orbitGameSettings","orbitGiftPickerModal","backgroundMenu","panelVisibilityMenu"].some(id => {
    const panel=byId(id);return panel && !panel.hidden;
  }) || [...document.querySelectorAll('[data-orbit-hotkeys-block]')].some(panel=>!panel.hidden&&!panel.closest('[hidden]'));
}
window.addEventListener("keydown", (e) => {
  if (hotkeysBlocked(e)) {stopFeeding();return;}
  if (e.repeat) return;
  const action = {p:startBattle,h:boostSelected,delete:removeSelected}[String(e.key).toLowerCase()];
  if(action && action())e.preventDefault();
});
function readState(){return {
  authority:simulationAuthority, gameStarted, running:combatGate.started, ending:!!roundEnding,
  roundEndsAt, timerPaused, selectedId, queuedEntries:queuedEntries.size,
  playerCount:world.players.size,participation:getParticipation(),connectionState:liveState,username:byId("username")?.value||"",
  feeding:feedingState(),
  clashCount:world.clashes.length,
  selected:world.players.has(selectedId)?{id:selectedId,nickname:world.players.get(selectedId).nickname,mass:world.players.get(selectedId).mass,
    hp:world.players.get(selectedId).hp,maxHp:world.players.get(selectedId).maxHp,damage:world.players.get(selectedId).damage}:null,
  bubbles:bubbles.length, swallows:swallows.length,
  players:[...world.players.values()].slice(0,200).map(item=>({id:item.id,nickname:item.nickname,mass:item.mass,x:item.x,y:item.y,
    hp:item.hp,maxHp:item.maxHp,damage:item.damage,hitUntil:item.hitUntil,
    boost:manualRules.boostMultiplier(item,Date.now()),speedBoostUntil:item.speedBoostUntil||0,split:!!item.split}))
};}
const orbitControls = {growSelected,boostSelected,startBattle,removeSelected,resetRound:reset,
  readState,joinTest,previewMass,getParticipation,updateParticipation,connect:connectLive,disconnect:disconnectLive,openSettings};
if(new URLSearchParams(location.search).get("qa")==="1")orbitControls.qaState=readState;
window.OrbitControls=Object.freeze(orbitControls);

// Draggable Paneller
try {
  makeElementDraggable(document.querySelector(".leaderboard"), "mng_orbit_pos_leaderboard");
  makeElementDraggable(document.querySelector(".wins-panel"), "mng_orbit_pos_wins");
} catch {}

byId("closeGiftPicker")?.addEventListener("click",closeGiftPicker);
byId("orbitGiftPickerSearch")?.addEventListener("input",event=>{clearTimeout(giftPickerSearchTimer);giftPickerSearchTimer=setTimeout(()=>renderGiftPickerResults(event.target.value),180);});
byId("orbitGiftPickerModal")?.addEventListener("click",event=>{if(event.target===event.currentTarget)closeGiftPicker();});
window.addEventListener("keydown",event=>{if(event.key==="Escape"&&!byId("orbitGiftPickerModal")?.hidden)closeGiftPicker();});

const settingsPanel = byId("orbitGameSettings");
if (settingsPanel) {
  const stopEvt = e => e.stopPropagation();
  settingsPanel.addEventListener("pointerdown", stopEvt);
  settingsPanel.addEventListener("pointermove", stopEvt);
  settingsPanel.addEventListener("pointerup", stopEvt);
  settingsPanel.addEventListener("wheel", stopEvt, { passive: false });
  settingsPanel.addEventListener("mousedown", stopEvt);
}
function updateDuration(value){settings.roundDuration=Math.max(5,Number(value)||5);if(gameStarted&&combatGate.started&&!roundEnding)startTimer();else renderTimer(settings.roundDuration);}
byId("roundDuration")?.addEventListener("change",event=>{const custom=event.target.value==="custom",input=byId("customDuration");if(input)input.hidden=!custom;updateDuration(custom?input?.value:event.target.value);});
byId("customDuration")?.addEventListener("input",event=>{if(byId("roundDuration")?.value==="custom")updateDuration(event.target.value);});
byId("timerStartButton")?.addEventListener("click",startTimer);
byId("timerPauseButton")?.addEventListener("click",toggleTimer);
byId("timerToggleBtn")?.addEventListener("click",toggleTimer);
byId("timerFinishButton")?.addEventListener("click",finishRound);

async function copyWidget(mode,label){
  try {
    const response = await fetch("/api/launcher-widget-links", { cache: "no-store" });
    const data = await response.json();
    const url = data.links?.[mode];
    if (!response.ok || !data.ready || typeof url !== "string" || new URL(url).protocol !== "https:") throw new Error(data.message || "HTTPS yayın bağlantısı hazır değil. Launcher içinden yayın bağlantısını hazırlayın.");
    try { await navigator.clipboard.writeText(url); event(label+" bağlantısı kopyalandı"); }
    catch { prompt(label+" bağlantısı:",url); }
  } catch (error) {
    const file={winners:'winner-widget.html',ranking:'widget.html',largest:'widget.html?limit=1'}[mode];
    if(file){
      const url=new URL(file,location.href).href;
      try{await navigator.clipboard.writeText(url);event(label+' yerel önizleme bağlantısı kopyalandı.');}
      catch{prompt(label+' · bu bilgisayarda:',url);}
    }else event(error.message || "HTTPS yayın bağlantısı kullanılamıyor.");
  }
}
byId("winnerWidgetButton")?.addEventListener("click",()=>copyWidget("winners","Kazanan widget'ı"));
byId("leaderboardWidgetButton")?.addEventListener("click",()=>copyWidget("ranking","Sıralama widget'ı"));
byId("largestWidgetButton")?.addEventListener("click",()=>copyWidget("largest","En büyük kütle widget'ı"));

canvas.addEventListener("wheel",e=>{e.preventDefault();const at=point(e.clientX,e.clientY),before=camera.zoom,next=Math.max(.18,Math.min(3.2,before*(e.deltaY>0?.82:1.24))),scale=before/next;camera.x=at.x-(at.x-camera.x)*scale;camera.y=at.y-(at.y-camera.y)*scale;camera.zoom=next;camera.targetZoom=next;clamp();},{passive:false});
canvas.addEventListener("contextmenu",e=>e.preventDefault());
canvas.addEventListener("pointerdown",e=>{
  if(e.button===2){
    e.preventDefault();dragging=true;pointerMoved=false;
    dragPoint={x:e.clientX,y:e.clientY,cameraX:camera.x,cameraY:camera.y};
    canvas.setPointerCapture(e.pointerId);return;
  }
  if(e.button!==0||heldFeeding)return;
  heldFeeding={pointerId:e.pointerId,x:e.clientX,y:e.clientY,targetId:null,nextAt:performance.now()};
  canvas.setPointerCapture(e.pointerId);updateFeeding();
});
window.addEventListener("pointermove",e=>{
  if(heldFeeding&&e.pointerId===heldFeeding.pointerId){
    if(e.buttons!==undefined&&!(e.buttons&1))stopFeeding();
    else {heldFeeding.x=e.clientX;heldFeeding.y=e.clientY;updateFeeding();}
  }
  if(!dragging||!dragPoint)return;
  if(e.buttons!==undefined&&!(e.buttons&2)){dragging=false;dragPoint=null;return;}
  if(Math.hypot(e.clientX-dragPoint.x,e.clientY-dragPoint.y)>4)pointerMoved=true;
  if(pointerMoved)cameraFollowId=null;
  camera.x=dragPoint.cameraX-(e.clientX-dragPoint.x)/camera.zoom;
  camera.y=dragPoint.cameraY-(e.clientY-dragPoint.y)/camera.zoom;clamp();
},true);
window.addEventListener("pointerup",e=>{
  if(heldFeeding&&e.pointerId===heldFeeding.pointerId&&(e.button===0||!(e.buttons&1)))stopFeeding();
  if(e.button===2||e.buttons===0){dragging=false;dragPoint=null;}
},true);
window.addEventListener("pointercancel",()=>{stopFeeding();dragging=false;dragPoint=null;},true);
canvas.addEventListener("lostpointercapture",e=>{if(heldFeeding&&e.pointerId===heldFeeding.pointerId)stopFeeding();});
window.addEventListener("blur",()=>{stopFeeding();dragging=false;dragPoint=null;});
document.addEventListener("visibilitychange",()=>{if(document.hidden)stopFeeding();});

function loop(now){const delta=Math.min(.05,(now-lastTime)/1000);lastTime=now;rimClock+=delta*(combatGate.started?2.6:.22);update(delta);clamp();draw();requestAnimationFrame(loop);}

try { resize(); } catch(e){ console.error("resize err:", e); }
try { renderTimer(settings.roundDuration); } catch {}
// Display-only gift controls live in display-gifts.js; obsolete special cards stay inactive.
window.addEventListener("resize",resize);
try { openSocket(); } catch(e){ console.error("socket err:", e); }
try { loadGameSettings(); } catch(e){ console.error("loadSettings err:", e); }
try { sharedBackgrounds(); } catch(e){ console.error("sharedBackgrounds err:", e); }
requestAnimationFrame(loop);


// =====================================================================
// ÖZEL ARKA PLAN (KENDİ GÖRSELİNİ / VİDEONU EKLE)
// =====================================================================
const customBgInput = byId("customBgFileInput");
const customBgBtn = byId("customBgBtn");
const resetBgBtn = byId("resetBgBtn");
const customBgVideo = byId("customBgVideo");
const customBgImg = byId("customBgImg");

if (customBgBtn && customBgInput) {
  customBgBtn.addEventListener("click", () => customBgInput.click());
  customBgInput.addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    const isVideo = file.type.startsWith("video/");
    document.querySelectorAll(".background-video").forEach(v => { v.classList.remove("active"); v.pause(); });
    if (isVideo) {
      if (customBgImg) customBgImg.style.display = "none";
      customBgVideo.style.display = "block";
      customBgVideo.loop = true;
      customBgVideo.src = url;
      customBgVideo.onended = () => { customBgVideo.currentTime = 0; customBgVideo.play().catch(() => {}); };
      customBgVideo.play().catch(() => {});
      customBgVideo.classList.add("active");
    } else {
      customBgVideo.style.display = "none";
      if (customBgImg) {
        customBgImg.style.display = "block";
        customBgImg.src = url;
      }
    }
    if (resetBgBtn) resetBgBtn.style.display = "block";

    // Menünün en üstüne Özel Arka Plan butonu ekle
    const optionsList = document.querySelector(".background-options");
    if (optionsList) {
      document.querySelectorAll(".background-option").forEach(b => b.classList.remove("selected"));
      let customOpt = optionsList.querySelector(".custom-bg-opt");
      if (!customOpt) {
        customOpt = document.createElement("button");
        customOpt.className = "background-option custom-bg-opt selected";
        customOpt.style.border = "1.5px solid #25f4ee";
        customOpt.innerHTML = `<span>⭐</span><b>${escapeHtml(file.name.slice(0, 14))}</b>`;
        optionsList.prepend(customOpt);
      } else {
        customOpt.classList.add("selected");
        customOpt.querySelector("b").textContent = file.name.slice(0, 14);
      }
    }

    event("Özel arka plan uygulandı: " + file.name);
  });
}
if (resetBgBtn) {
  resetBgBtn.addEventListener("click", () => {
    if (customBgVideo) { customBgVideo.pause(); customBgVideo.style.display = "none"; }
    if (customBgImg) customBgImg.style.display = "none";
    resetBgBtn.style.display = "none";
    const customOpt = document.querySelector(".custom-bg-opt");
    if (customOpt) customOpt.remove();
    const firstVid = document.querySelector(".background-video[data-background='0']");
    if (firstVid) { firstVid.classList.add("active"); firstVid.play().catch(() => {}); }
    document.querySelectorAll(".background-option").forEach(b => b.classList.remove("selected"));
    document.querySelector(".background-option[data-background='0']")?.classList.add("selected");
    event("Varsayılan arka plana dönüldü");
  });
}
