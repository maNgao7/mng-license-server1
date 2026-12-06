const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const publicDir = path.join(__dirname, '../public');
const read = name => fs.readFileSync(path.join(publicDir, name), 'utf8');
const rulesContext = vm.createContext({});
vm.runInContext(read('manual-rules.js'), rulesContext);
vm.runInContext(read('combat-rules.js'), rulesContext);
const rules = rulesContext.OrbitManualRules;
const combat = rulesContext.OrbitCombatRules;

// Run the actual classic scripts, socket listener, keys, buttons and RAF loop.
// No network, external profiles, LIVE account or production QA mutator is used.
function game({query='?qa=1', saved={}}={}) {
  let clock = 1900000000000, nextTimer = 1, nextEvent = 1, raf;
  const timers = new Map(), elements = new Map(), listeners = new Map(), errors = [];
  const storage = new Map(Object.entries(saved)), requests = [], sent = [],feedingEvents=[];
  let surface;
  class Element {
    constructor(tag='div') {
      this.tagName=tag.toUpperCase();this.hidden=false;this.value='';this.children=[];
      this.dataset={};this.style={setProperty(){}};this.textContent='';this.innerHTML='';
      this.handlers=new Map();this.queries=new Map();
      const classes=new Set();
      this.classList={add:x=>classes.add(x),remove:x=>classes.delete(x),contains:x=>classes.has(x),toggle(x,on){if(on??!classes.has(x))classes.add(x);else classes.delete(x);}};
    }
    addEventListener(type, fn){if(!this.handlers.has(type))this.handlers.set(type,[]);this.handlers.get(type).push(fn);}
    dispatch(type, props={}){const e={target:this,currentTarget:this,preventDefault(){},stopPropagation(){},...props};for(const fn of this.handlers.get(type)||[])fn(e);}
    append(...items){for(const item of items){item.parent=this;this.children.push(item);}}
    appendChild(item){this.append(item);return item;}
    prepend(item){item.parent=this;this.children.unshift(item);}
    replaceChildren(...items){this.children=[];this.append(...items);}
    remove(){if(this.parent)this.parent.children=this.parent.children.filter(item=>item!==this);}
    get lastElementChild(){return this.children.at(-1);}
    querySelector(selector){
      if(selector==='img'&&!this.innerHTML.includes('<img'))return null;
      if(!this.queries.has(selector))this.queries.set(selector,new Element(selector.includes('button')||selector.includes('btn')?'button':selector==='b'?'b':'div'));
      return this.queries.get(selector);
    }
    querySelectorAll(){return [];}
    closest(selector){return selector.split(',').some(s=>s.trim()===this.tagName.toLowerCase())?this:null;}
    setAttribute(){} removeAttribute(){} setPointerCapture(){}
    focus(){document.activeElement=this;}
    play(){return Promise.resolve();} pause(){}
    getBoundingClientRect(){return {left:0,top:0};}
  }
  for(const match of read('index.html').matchAll(/<(\w+)\b([^>]*\bid="([^"]+)"[^>]*)>/g)) {
    const element=new Element(match[1]);element.id=match[3];element.hidden=/\bhidden\b/.test(match[2]);
    element.value=match[2].match(/\bvalue="([^"]*)"/)?.[1]||'';elements.set(element.id,element);
  }
  const context2d = new Proxy({createRadialGradient:()=>({addColorStop(){}})}, {get(target,name){return target[name]??(()=>{});}});
  elements.get('orbitCanvas').getContext=()=>context2d;
  const document={body:new Element('body'),activeElement:null,hidden:false,getElementById:id=>elements.get(id)||null,createElement:tag=>new Element(tag),querySelector:()=>null,querySelectorAll:()=>[],
    elementFromPoint:()=>surface===undefined?elements.get('orbitCanvas'):surface,
    addEventListener(type,fn){const key='document:'+type;if(!listeners.has(key))listeners.set(key,[]);listeners.get(key).push(fn);}};
  class Socket {
    static OPEN=1;
    constructor(url){this.url=url;this.readyState=1;this.handlers=new Map();}
    addEventListener(type,fn){this.handlers.set(type,fn);}
    receive(data){this.handlers.get('message')?.({data:JSON.stringify(data)});}
    send(data){sent.push(JSON.parse(data));}
    close(){}
  }
  class Image {constructor(){this.complete=true;}set src(value){this.url=value;}get src(){return this.url;}}
  const sandbox={document,Image,WebSocket:Socket,URL,URLSearchParams,Map,Set,
    CustomEvent:class {constructor(type,options){this.type=type;this.detail=options.detail;}},
    dispatchEvent(event){if(event.type==='orbit-feeding')feedingEvents.push(JSON.parse(JSON.stringify(event.detail)));for(const fn of listeners.get(event.type)||[])fn(event);return true;},
    console:{error:(...args)=>errors.push(args),warn(){},log(){}},
    location:{search:query,host:'127.0.0.1:3010',protocol:'http:'},
    performance:{now:()=>clock-1900000000000},
    Date:class extends Date {static now(){return clock;}},
    localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,String(value))},
    fetch:async url=>{requests.push(url);return {ok:true,json:async()=>url.startsWith('/api/gifts?')?[{id:'123',name:'MNG Test Gift',coins:999,image:'/local-gift.png'}]:[]};},
    atob:value=>Buffer.from(value,'base64').toString('binary'),navigator:{},
    innerWidth:1280,innerHeight:720,devicePixelRatio:1,
    setTimeout:(fn,delay=0)=>{const id=nextTimer++;timers.set(id,{fn,at:clock+delay});return id;},
    clearTimeout:id=>timers.delete(id),requestAnimationFrame:fn=>{raf=fn;},
    addEventListener(type,fn){if(!listeners.has(type))listeners.set(type,[]);listeners.get(type).push(fn);}
  };
  sandbox.window=sandbox;
  const context=vm.createContext(sandbox);
  const evaluate=source=>vm.runInContext(source,context);
  for(const script of ['manual-rules.js','combat-rules.js','collision.js','app.js'])vm.runInContext(read(script),context,{filename:script});
  assert.deepEqual(errors,[], 'normal app initialization must succeed');
  const socket=evaluate('socket');
  const state=()=>JSON.parse(JSON.stringify(evaluate(`({authority:simulationAuthority,gameStarted,running:combatGate.started,ending:!!roundEnding,roundEndsAt,timerPaused,selectedId,queue:queuedEntries.size,bubbles:bubbles.length,swallows:swallows.length,players:[...world.players.values()].map(p=>({id:p.id,mass:p.mass,hp:p.hp,maxHp:p.maxHp,damage:p.damage,x:p.x,y:p.y,avatar:p.avatar,nickname:p.nickname,split:!!p.split,boost:manualRules.boostMultiplier(p,Date.now()),boostUntil:p.speedBoostUntil||0}))})`)));
  function advance(ms){
    const end=clock+ms;
    while(clock<end){clock=Math.min(end,clock+50);for(const [id,timer] of [...timers])if(timer.at<=clock&&timers.delete(id))timer.fn();const next=raf;raf=null;next?.(clock-1900000000000);}
  }
  return {evaluate,state,advance,socket,requests,sent,storage,elements,feedingEvents,controls:context.OrbitControls,
    over(element){surface=element;},
    signal(type,props={}){for(const fn of listeners.get(type)||[])fn(props);},
    hidden(value){document.hidden=value;for(const fn of listeners.get('document:visibilitychange')||[])fn();},
    now:()=>clock,click:id=>elements.get(id).dispatch('click'),
    key(key,props={}){for(const fn of listeners.get('keydown')||[])fn({key,target:elements.get('orbitCanvas'),preventDefault(){},...props});},
    pointer(type,props={}){
      const event={pointerId:1,button:0,buttons:0,clientX:640,clientY:360,target:elements.get('orbitCanvas'),preventDefault(){},...props};
      if(type==='pointerdown'||type==='contextmenu')elements.get('orbitCanvas').dispatch(type,event);
      else for(const fn of listeners.get(type)||[])fn(event);
    },
    screenPoint(id){return evaluate(`(()=>{const p=world.players.get(${JSON.stringify(id)});return {clientX:(p.x-camera.x)*camera.zoom+innerWidth/2,clientY:(p.y-camera.y)*camera.zoom+innerHeight/2}})()`);},
    send(event,id='alpha',extra={}){socket.receive({type:'orbit-event',event,player:{id,nickname:id},eventId:`event-${nextEvent++}`,...extra});},
    open(){elements.get('startGameButton').dispatch('click');}
  };
}

test('pure rules: exact +50, fixed entry and 5x for exactly 15 seconds',()=>{
  assert.equal(rules.ENTRY_MASS,300);
  let mass=300;for(let i=0;i<25000;i++)mass=rules.growthMass(mass);
  assert.equal(mass,1250300); // Deliberately exceeds the old million-mass cap.
  const item=rules.boost(1000);
  assert.equal(item.speedBoostUntil,16000);
  assert.equal(rules.boostMultiplier(item,15999),5);
  assert.equal(rules.boostMultiplier(item,16000),1);
  assert.equal(rules.likeThreshold(undefined),100);
});
test('pure join normalization accepts standalone Turkish uppercase variants',()=>{
  for(const text of ['katıl','katil','KATIL','KATİL','KATıL','KATiL','  Katıl\n','KATI\u0307L'])assert.equal(rules.isJoinChat(text),true,text);
  for(const text of ['',null,'katılım','katıl lütfen','katil!','foo katıl','katıl katıl'])assert.equal(rules.isJoinChat(text),false,String(text));
});
test('pure manual round never starts from count, including reset',()=>{
  const round=new rules.ManualRound();
  for(const count of [0,1,5,100])assert.equal(round.advance(count,1),false);
  assert.equal(round.start(0),false);assert.equal(round.start(1),true);
  assert.equal(round.start(100),false);assert.equal(round.advance(0),true);
  round.reset();assert.equal(round.advance(100),false);
});

test('Q temporarily hides the HUD without changing preferences, P/H or the running round',()=>{
  const h=game({saved:{mng_orbit_panel_visibility_v1:'{"winners":false,"controls":false}'}});
  h.key('Q');assert.equal(h.evaluate('cleanView'),false,'intro ignores shortcut');
  h.open();h.send('follow','a');h.key('q');assert.equal(h.evaluate('cleanView'),true);
  assert.equal(h.evaluate("document.body.classList.contains('orbit-clean-view')"),true);
  h.key('q',{repeat:true});assert.equal(h.evaluate('cleanView'),true);
  h.key('p');assert.equal(h.state().running,true);const end=h.state().roundEndsAt;
  h.key('h');assert.equal(h.state().players[0].boost,5);
  h.key('Q');assert.equal(h.evaluate('cleanView'),false);assert.equal(h.state().roundEndsAt,end);
  assert.equal(h.storage.get('mng_orbit_panel_visibility_v1'),'{"winners":false,"controls":false}');
  const input=h.elements.get('username');h.key('q',{target:input});assert.equal(h.evaluate('cleanView'),false);
  h.elements.get('orbitGameSettings').hidden=false;h.key('q');assert.equal(h.evaluate('cleanView'),false);
});
test('normal entry is empty and every legacy launch test stays inert',()=>{
  for(const testMode of [0,'gift','shatter','speed']){
    const config=Buffer.from(JSON.stringify({test:testMode,followMass:9999,likeEnterMass:8000,rules:[{id:'5655',growth:999999}]})).toString('base64url');
    const h=game({query:`?qa=1&orbitConfig=${config}`});h.advance(1000);
    assert.equal(h.state().gameStarted,false);assert.equal(h.state().players.length,0);assert.equal(h.state().roundEndsAt,0);
    h.open();h.send('follow');assert.equal(h.state().players[0].mass,300);assert.equal(h.state().running,false);
  }
});
test('follow, first threshold and standalone chat enter at 300; repeated follows and chats do not grow',()=>{
  const h=game({saved:{mng_orbit_game_settings:JSON.stringify({followMass:9000,likeEnterMass:3000,likeReward:888})}});h.open();
  h.send('follow','follow');h.send('like','like',{count:99});assert.equal(h.state().players.length,1);
  h.send('like','like',{count:1});h.send('chat','chat',{text:' KATİL '});h.send('chat','no',{text:'katıl lütfen'});
  for(const id of ['follow','like','chat']){h.send('follow',id);h.send('chat',id,{text:'katıl'});}
  const before=h.state();h.advance(5000);
  assert.equal(h.state().players.length,3);assert.equal(h.state().bubbles,0);assert.equal(h.state().running,false);
  assert.deepEqual(h.state().players,before.players);assert.ok(h.state().players.every(p=>p.mass===300));
});
test('actual socket ignores every gift before profiles, effects, dedup and queues',()=>{
  const h=game();h.open();
  for(const giftId of ['5655','5879','5303','7419','7168'])h.send('gift','gift-user',{giftId,giftName:'money gun',count:999,coins:99999});
  assert.equal(h.state().players.length,0);
  h.evaluate(`queuedEntries.set('legacy-gift',{event:'gift',player:{id:'legacy-gift'},giftId:'7419'})`);
  assert.equal(h.controls.startBattle(),false);assert.equal(h.state().players.length,0);
  h.send('follow');const before=h.state(),requests=h.requests.length;
  for(const giftId of ['5655','5879','5303','7419'])h.send('gift','alpha',{giftId,player:{id:'alpha',nickname:'changed',avatar:'https://external.example/avatar.png'}});
  h.evaluate(`process({event:'gift',get player(){throw new Error('gift identity must never be read')}})`);
  assert.deepEqual(h.state(),before);assert.equal(h.requests.length,requests);
  h.key('P');h.evaluate(`winner(world.players.get('alpha'))`);h.send('gift','queued-gift');
  assert.equal(h.state().queue,0);h.advance(7600);assert.equal(h.state().players.length,0);
});
test('P starts timer and combat once; selected manual API gives exact fifty and G is inert',()=>{
  const h=game();h.open();for(let i=0;i<7;i++)h.send('follow',`p${i}`);
  h.advance(1000);assert.equal(h.state().running,false);assert.equal(h.state().roundEndsAt,0);
  h.evaluate(`focus('p3')`);const startRadius=h.evaluate(`radius(world.players.get('p3').mass)`);
  for(let i=0;i<31;i++)h.controls.growSelected();assert.equal(h.state().bubbles,124);
  h.advance(1500);assert.equal(h.state().players.find(p=>p.id==='p3').mass,1850);
  assert.ok(h.state().players.filter(p=>p.id!=='p3').every(p=>p.mass===300));
  assert.ok(h.evaluate(`radius(world.players.get('p3').mass)`)>startRadius);
  h.key('G',{repeat:true});assert.equal(h.state().bubbles,0);
  h.key('P');assert.equal(h.state().running,true);const deadline=h.state().roundEndsAt;
  assert.equal(deadline,h.now()+300000);h.key('P',{repeat:true});h.key('P');assert.equal(h.state().roundEndsAt,deadline);
  assert.equal(h.state().players.find(p=>p.id==='p3').avatar,null); // P does not censor identity.
});
test('actual growth has no legacy max cap and repeated arrivals do not lose mass',()=>{
  const h=game();h.open();h.send('follow');h.evaluate(`world.players.get('alpha').mass=999990`);
  for(let i=0;i<20;i++)h.controls.growSelected();h.advance(1500);
  assert.equal(h.state().players[0].mass,1000990);
});
test('H boosts selected for 15 seconds; repeat keys do not extend it',()=>{
  const h=game();h.open();h.send('follow');h.send('follow','second');h.key('H');
  assert.equal(h.state().players[0].boost,5);assert.equal(h.state().players[1].boost,1);
  const until=h.state().players[0].boostUntil;h.advance(1000);h.key('H',{repeat:true});
  assert.equal(h.state().players[0].boostUntil,until);h.advance(13950);assert.equal(h.state().players[0].boost,5);
  h.advance(50);assert.equal(h.state().players[0].boost,1);
});
test('typing, menu focus, modifiers and autorepeat never trigger gameplay hotkeys',()=>{
  const h=game();h.open();h.send('follow');
  const before=h.state();
  for(const key of ['P','G','H','Delete'])for(const props of [{target:h.elements.get('username')},{ctrlKey:true},{isComposing:true},{repeat:true}])h.key(key,props);
  h.elements.get('orbitGameSettings').hidden=false;for(const key of ['P','G','H','Delete'])h.key(key);
  assert.deepEqual(h.state(),before);h.elements.get('orbitGameSettings').hidden=true;
  h.elements.get('username').focus();h.key('P');assert.deepEqual(h.state(),before);
});
test('ordinary button focus allows P/H while G has no binding',()=>{
  const h=game();h.open();h.send('follow');h.elements.get('startGameButton').focus();
  h.key('G');assert.equal(h.state().bubbles,0);h.key('H');assert.equal(h.state().players[0].boost,5);
  h.key('P');assert.equal(h.state().running,true);
});
test('Delete removes selected, and no repeat interaction rejoins it during the round',()=>{
  const h=game();h.open();h.send('follow');h.key('Delete');assert.equal(h.state().players.length,0);
  for(const event of ['follow','like','chat'])h.send(event,'alpha',{text:'katıl',count:100000});
  h.advance(2000);assert.equal(h.state().players.length,0);assert.equal(h.controls.growSelected(),false);
  h.controls.resetRound();h.send('chat','alpha',{text:'katil'});assert.equal(h.state().players[0].mass,300);
});
test('event IDs deduplicate likes and survive resets; timestamps reject old deliveries',()=>{
  const h=game();h.open();h.send('like','alpha',{eventId:'same',count:60});h.send('like','alpha',{eventId:'same',count:60});
  assert.equal(h.state().players.length,0);h.send('like','alpha',{count:40});assert.equal(h.state().players.length,1);
  h.advance(1000);h.controls.resetRound();h.send('like','alpha',{eventId:'same',count:100});
  h.send('follow','stale',{timestamp:h.now()-1000});assert.equal(h.state().players.length,0);
  h.send('follow','fresh',{timestamp:h.now()});assert.equal(h.state().players[0].id,'fresh');
  h.send('follow','stale-server',{issuedAtMs:h.now()-1000});assert.equal(h.state().players.length,1);
});
test('timer/WIN/reset opens empty; accepted overlay joins wait for explicit next P',()=>{
  const h=game();h.open();h.send('follow');h.evaluate(`updateDuration(5)`);
  assert.equal(h.state().roundEndsAt,0);h.key('P');h.advance(5100);
  assert.equal(h.state().ending,true);assert.equal(h.elements.get('victoryOverlay').hidden,false);
  h.send('chat','next',{text:'katıl'});h.send('like','next-like',{count:70});h.send('like','next-like',{count:30});
  h.send('gift','gift');assert.equal(h.state().queue,2);h.advance(7500);
  assert.equal(h.state().players.length,0);assert.equal(h.state().running,false);assert.equal(h.state().roundEndsAt,0);
  h.advance(1000);assert.equal(h.state().players.length,0);h.key('P');
  assert.equal(h.state().running,true);assert.deepEqual(h.state().players.map(p=>p.id),['next','next-like']);
  assert.ok(h.state().players.every(p=>p.mass===300));
});
test('legacy gift tests/pickers never create profiles; explicit growth test uses selection or one local fixture',async()=>{
  const h=game();h.open();h.click('testShatterButton');assert.equal(h.state().players.length,0);
  h.evaluate(`testGrowth(4)`);assert.equal(h.state().players.length,1);assert.match(h.state().players[0].avatar,/^data:image\/svg\+xml,/);
  h.advance(1500);assert.equal(h.state().players[0].mass,350);
  h.send('follow','chosen');h.evaluate(`focus('chosen');testGrowth(0)`);h.advance(1500);
  assert.equal(h.state().players.find(p=>p.id==='chosen').mass,350);assert.equal(h.state().players.length,2);
  const before=h.state();await h.evaluate(`openSpecialGiftPicker('superSpeed');renderGiftPickerResults()`);
  h.elements.get('orbitGiftPickerResults').children[0].dispatch('click');
  assert.deepEqual(h.state(),before);assert.equal(h.requests.some(url=>url.includes('highres=1')&&url.includes('data%3A')),false);
});
test('saving arena settings preserves obsolete user values without using coin or auto-growth inputs',()=>{
  const previous={massPerCoin:777,coinMultipliers:{one:9},followMass:9000,likeEnterMass:3000,likeReward:888,rules:[{id:'xyz',growth:800}],custom:'keep'};
  const h=game({saved:{mng_orbit_game_settings:JSON.stringify(previous)}});h.open();
  h.elements.get('gameFollowMass').value='99999';h.elements.get('gameCoinMultiplier').value='99999';h.click('saveGameSettings');
  const saved=JSON.parse(h.storage.get('mng_orbit_game_settings'));
  for(const [key,value] of Object.entries(previous))assert.deepEqual(saved[key],value,key);
  h.send('follow');h.send('like','alpha',{count:99});h.advance(1000);assert.equal(h.state().players[0].mass,300);
  assert.equal(h.controls.getParticipation().likeReward,50,'legacy coin-era reward does not replace the new default');
});
test('server ownership prevents simulation, hotkeys, test fixtures and leaderboard/win mutations',()=>{
  const h=game();assert.match(h.socket.url,/\?role=game$/);h.open();h.send('follow');h.key('P');
  h.socket.receive({type:'simulation-owner',active:false});const before=h.state(),sent=h.sent.length;
  for(const name of ['growSelected','boostSelected','startBattle','removeSelected','resetRound'])assert.equal(h.controls[name](),false,name);
  for(const key of ['P','G','H','Delete'])h.key(key);
  h.send('follow','unauthorized');h.send('gift','gift');h.evaluate(`testGrowth();testSpeedBoost();modifyWinCount('alpha',1);winner(world.players.get('alpha'))`);
  h.advance(10000);assert.deepEqual(h.state(),before);assert.equal(h.sent.length,sent);
  assert.equal(h.elements.get('connectionState').textContent,'Oyun başka bir pencerede açık.');
  h.socket.receive({type:'status',state:'connected',message:'connected'});assert.equal(h.elements.get('introStatus').textContent,'Oyun başka bir pencerede açık.');
  h.socket.receive({type:'simulation-owner',active:true});assert.equal(h.state().running,false);assert.equal(h.state().roundEndsAt,0);
  assert.equal(h.controls.startBattle(),true);
});
test('QA state is query-gated, bounded and detached from live player objects',()=>{
  const h=game();h.open();h.send('follow');const state=h.controls.qaState();state.players[0].mass=99999;
  assert.equal(h.state().players[0].mass,300);assert.equal(typeof game({query:''}).controls.qaState,'undefined');
});
test('an observed owner stops on socket loss and reconnects without automatic combat',()=>{
  const h=game();h.open();h.socket.receive({type:'simulation-owner',active:true});h.send('follow');h.key('P');
  h.socket.handlers.get('close')();assert.equal(h.state().authority,false);assert.equal(h.state().running,false);
  const before=h.state();h.advance(2000);assert.deepEqual(h.state(),before);
  h.evaluate(`socket.receive({type:'simulation-owner',active:true})`);
  assert.equal(h.state().authority,true);assert.equal(h.state().running,false);assert.equal(h.state().roundEndsAt,0);
});
test('right-button-held pan changes camera only and stops on release or cancel',()=>{
  const h=game();h.open();h.send('follow');const before=h.evaluate('({x:camera.x,y:camera.y,zoom:camera.zoom})');
  h.pointer('pointerdown',{button:2,buttons:2});h.pointer('pointermove',{buttons:2,clientX:740,clientY:410});
  assert.equal(h.evaluate('camera.x'),before.x-100/before.zoom);assert.equal(h.evaluate('camera.y'),before.y-50/before.zoom);
  assert.equal(h.state().bubbles,0);assert.equal(h.state().players[0].mass,300);
  h.pointer('pointerup',{button:2});const after=h.evaluate('camera.x');h.pointer('pointermove',{clientX:900});assert.equal(h.evaluate('camera.x'),after);
  h.pointer('pointerdown',{...h.screenPoint('alpha'),buttons:1});h.pointer('pointercancel');
  h.pointer('pointerdown',{...h.screenPoint('alpha'),buttons:1});h.pointer('pointerup');h.advance(1500);
  assert.equal(h.state().players[0].mass,400);
});
test('participation toggles persist versioned defaults and affect only new entry events',()=>{
  const h=game();h.open();assert.equal(h.controls.getParticipation().likeThreshold,100);
  h.controls.updateParticipation({likesEnabled:false,followEnabled:false,chatEnabled:false,likeThreshold:25});
  for(const event of ['like','follow','chat'])h.send(event,event,{count:1000,text:'katıl'});
  assert.equal(h.state().players.length,0);
  const saved=JSON.parse(h.storage.get('mng_orbit_participation_v1'));assert.equal(saved.version,1);
  const reopened=game({saved:{mng_orbit_participation_v1:JSON.stringify(saved)}});assert.equal(reopened.controls.getParticipation().likesEnabled,false);
  h.controls.updateParticipation({likesEnabled:true,followEnabled:true,chatEnabled:true});
  h.send('like','likes',{count:24});assert.equal(h.state().players.length,0);h.send('like','likes',{count:1});
  h.send('follow','follow');h.send('chat','chat',{text:'KATIL'});assert.equal(h.state().players.length,3);assert.ok(h.state().players.every(p=>p.mass===300));
  h.socket.receive({type:'simulation-owner',active:false});assert.equal(h.controls.updateParticipation({likesEnabled:false}),false);
});
test('manual test entry is bounded, synthetic, empty on reset and never starts combat',()=>{
  const h=game();assert.equal(h.controls.joinTest(3),3);assert.equal(h.state().gameStarted,true);
  assert.equal(h.state().players.length,3);assert.equal(h.state().running,false);assert.equal(h.state().roundEndsAt,0);
  assert.ok(h.state().players.every(p=>p.mass===300&&p.avatar.startsWith('data:image/svg+xml,')));
  h.controls.resetRound();h.advance(1000);assert.equal(h.state().players.length,0);assert.equal(h.controls.joinTest(1000),20);
});
test('B menu blocks keys, readState is detached, and connection API keeps game shell open',()=>{
  const h=game();h.open();h.send('follow');h.elements.set('orbitBMenu',{hidden:false});
  const before=h.state();for(const key of ['P','G','H','Delete'])h.key(key);assert.deepEqual(h.state(),before);
  const state=h.controls.readState();state.players[0].mass=9000;assert.equal(h.state().players[0].mass,300);
  assert.equal(h.controls.connect('@mng-test'),true);assert.deepEqual(h.sent.at(-1),{type:'connect',username:'mng-test'});
  assert.equal(h.controls.disconnect(),true);assert.equal(h.state().gameStarted,true);assert.equal(h.elements.get('gameShell').hidden,false);
  assert.equal(h.elements.get('orbitBMenu').hidden,false);assert.equal(h.state().players.length,0);
  h.socket.receive({type:'simulation-owner',active:false});const sent=h.sent.length;
  assert.equal(h.controls.connect('blocked'),false);assert.equal(h.controls.disconnect(),false);assert.equal(h.controls.joinTest(),0);assert.equal(h.sent.length,sent);
});
test('held feeding gives an immediate +50 ball, repeats at 100 ms and stops at window release',()=>{
  const h=game();h.open();h.send('follow');const feedItems=h.elements.get('eventFeed').children.length;
  h.pointer('pointerdown',{...h.screenPoint('alpha'),buttons:1});
  assert.equal(h.state().bubbles,1);assert.equal(h.controls.readState().feeding.count,1);
  h.advance(99);assert.equal(h.controls.readState().feeding.count,1);
  h.advance(1);assert.equal(h.controls.readState().feeding.count,2);
  h.advance(350);assert.equal(h.controls.readState().feeding.count,5);
  assert.equal(h.elements.get('eventFeed').children.length,feedItems);
  h.pointer('pointerup',{target:h.elements.get('username')});assert.equal(h.controls.readState().feeding.active,false);
  h.advance(1600);assert.equal(h.state().players[0].mass,550);assert.equal(h.state().bubbles,0);
  assert.equal(h.controls.readState().feeding.count,0);assert.equal(h.feedingEvents.at(-1).expiresAt,0);
});
test('held pointer redirects balls and resets the streak for the new recipient; empty space never feeds selection',()=>{
  const h=game();h.open();h.send('follow','a');h.send('follow','b');
  h.evaluate(`Object.assign(world.players.get('a'),{x:1000,y:1000});Object.assign(world.players.get('b'),{x:2000,y:1000});Object.assign(camera,{x:1500,y:1000,zoom:.5,targetZoom:.5});cameraFollowId=null`);
  h.pointer('pointerdown',{...h.screenPoint('a'),buttons:1});h.advance(100);
  assert.equal(h.controls.readState().feeding.count,2);
  h.pointer('pointermove',{...h.screenPoint('b'),buttons:1});h.advance(300);
  assert.equal(h.controls.readState().feeding.targetId,'b');assert.equal(h.controls.readState().feeding.count,3);
  assert.equal(h.controls.readState().feeding.mass,150);h.key('H');assert.equal(h.state().players.find(p=>p.id==='b').boost,5);
  h.pointer('pointermove',{clientX:0,clientY:0,buttons:1});h.advance(500);
  assert.equal(h.controls.readState().feeding.active,false);assert.equal(h.state().selectedId,'b');
  h.pointer('pointerup');h.advance(1000);
  assert.equal(h.state().players.find(p=>p.id==='a').mass,400);assert.equal(h.state().players.find(p=>p.id==='b').mass,450);
});
test('captured pointer over UI cannot feed the old selected profile',()=>{
  const h=game();h.open();h.send('follow');const at=h.screenPoint('alpha');
  h.over(h.elements.get('username'));h.pointer('pointerdown',{...at,buttons:1});h.advance(500);
  assert.equal(h.state().bubbles,0);assert.equal(h.state().players[0].mass,300);
  h.over(undefined);h.pointer('pointermove',{...at,buttons:1});assert.equal(h.controls.readState().feeding.count,1);
  h.over(h.elements.get('username'));h.pointer('pointermove',{...at,buttons:1});h.advance(500);
  h.pointer('pointerup',{target:h.elements.get('username')});h.advance(1000);assert.equal(h.state().players[0].mass,350);
});
test('cancel, blur, lost capture, hidden page and opening either menu stop the held stream until a fresh press',()=>{
  for(const stop of ['cancel','blur','capture','hidden','b-menu','gift-menu']){
    const h=game();h.open();h.send('follow');const at=h.screenPoint('alpha');
    h.pointer('pointerdown',{...at,buttons:1});h.advance(200);assert.equal(h.controls.readState().feeding.count,3,stop);
    if(stop==='cancel')h.pointer('pointercancel');
    if(stop==='blur')h.signal('blur');
    if(stop==='capture')h.elements.get('orbitCanvas').dispatch('lostpointercapture',{pointerId:1});
    if(stop==='hidden')h.hidden(true);
    if(stop==='b-menu')h.elements.set('orbitBMenu',{hidden:false});
    if(stop==='gift-menu')h.elements.get('orbitGiftPickerModal').hidden=false;
    h.advance(1);assert.equal(h.controls.readState().feeding.active,false,stop);
    if(stop==='hidden')h.hidden(false);
    if(stop==='b-menu')h.elements.get('orbitBMenu').hidden=true;
    if(stop==='gift-menu')h.elements.get('orbitGiftPickerModal').hidden=true;
    h.pointer('pointermove',{...at,buttons:1});h.advance(1600);
    assert.equal(h.state().players[0].mass,450,stop);assert.equal(h.state().bubbles,0,stop);
  }
});
test('feeding state and HUD event details are detached; G never feeds and non-owner cannot start a stream',()=>{
  const h=game();h.open();h.send('follow');for(const key of ['g','G']){h.key(key);h.key(key,{repeat:true});}
  assert.equal(h.state().bubbles,0);h.pointer('pointerdown',{...h.screenPoint('alpha'),buttons:1});
  const state=h.controls.readState();state.feeding.count=999;state.feeding.mass=999;
  h.feedingEvents.at(-1).count=999;assert.equal(h.controls.readState().feeding.count,1);
  h.socket.receive({type:'simulation-owner',active:false});assert.equal(h.controls.readState().feeding.active,false);
  h.advance(1500);h.pointer('pointerup');h.pointer('pointerdown',{...h.screenPoint('alpha'),buttons:1});
  assert.equal(h.controls.readState().feeding.active,false);assert.equal(h.state().bubbles,1);
});
test('pure combat scales health and attack, preserves damage when growing and never resurrects zero HP',()=>{
  assert.equal(combat.stats(300).maxHp,100);assert.equal(combat.stats(300).damage,10);
  const grown=combat.growHealth({mass:300,maxHp:100,hp:70},350);
  assert.equal(grown.maxHp,117);assert.equal(grown.hp,87);assert.equal(grown.damage,12);
  assert.equal(combat.growHealth({mass:300,maxHp:100,hp:0},350).hp,0);
  const hit=combat.exchange({mass:300,hp:10},{mass:300,hp:10});assert.equal(hit.firstHp,0);assert.equal(hit.secondHp,0);
  for(const mass of [0,NaN,Infinity,-1,1])assert.ok(Number.isFinite(combat.stats(mass).maxHp));
});
test('pure pair cooldown is reciprocal and allows one hit per 650 ms without frame-rate kills',()=>{
  const gate=new combat.PairCooldown();assert.equal(gate.tryHit('a','b',0),true);
  for(const now of [8,16,100,649])assert.equal(gate.tryHit('b','a',now),false);
  assert.equal(gate.tryHit('a','b',650),true);assert.equal(gate.tryHit('a','c',650),true);
  gate.reset();assert.equal(gate.tryHit('b','a',650),true);
});

test('metal rim collision rebounds equal opponents and larger bodies resist recoil',()=>{
  const radius=m=>19+Math.sqrt(m)*5.5;
  const a={id:'a',mass:300,x:0,y:0,vx:100,vy:0},b={id:'b',mass:300,x:250,y:0,vx:-100,vy:0};
  const touch=combat.contact(a,b,radius);assert.ok(touch,'metal contacts before faces overlap');
  combat.separateContact(a,b,touch);combat.rebound(a,b,touch,1000);
  assert.ok(a.vx< -200&&b.vx>200);assert.equal(a.vx,-b.vx);
  assert.ok(b.x-a.x>=2*radius(300)*combat.CONTACT_SCALE);
  assert.equal(a.recoilUntil,1360);
  const small={id:'s',mass:300,x:0,y:0,vx:0,vy:0},large={id:'l',mass:5000,x:200,y:0,vx:0,vy:0};
  const mixed=combat.contact(small,large,radius);combat.rebound(small,large,mixed,0);
  assert.ok(Math.abs(small.vx)>Math.abs(large.vx)*3);
  const same={id:'x',mass:300,x:0,y:0,vx:0,vy:0},same2={id:'y',mass:300,x:0,y:0,vx:0,vy:0};
  const exact=combat.contact(same,same2,radius);combat.separateContact(same,same2,exact);combat.rebound(same,same2,exact,0);
  assert.ok([same.x,same2.x,same.vx,same2.vx].every(Number.isFinite));
});

test('actual hit has visible separation and can reengage without losing mass or frame-rate damage',()=>{
  const h=game();h.open();h.send('follow','a');h.send('follow','b');pinPair(h);h.key('P');h.evaluate('update(0)');
  const before=h.state().players.map(p=>p.x),initialHp=h.state().players.map(p=>p.hp);
  h.advance(250);
  const recoiled=h.state().players;assert.ok(recoiled[0].x<before[0]-25);assert.ok(recoiled[1].x>before[1]+25);
  assert.deepEqual(recoiled.map(p=>p.hp),initialHp,'no touch damage while moving apart');
  assert.ok(recoiled.every(p=>p.mass===300));
  h.advance(6000);assert.ok(h.state().players.some(p=>p.hp<90),'profiles return for another impact');
});
test('battle AI engages similar power, flees much stronger nearby opponents and strongest chases smaller',()=>{
  const a={mass:300,x:0,y:0,hp:100},equal={mass:300,x:100,y:0,hp:100},large={mass:600,x:200,y:0,hp:200};
  assert.equal(combat.opponents(a,[a,equal]).target,equal);assert.equal(combat.opponents(a,[a,equal]).threat,null);
  assert.equal(combat.opponents(a,[a,equal,large]).threat,large);
  assert.equal(combat.opponents(large,[a,equal,large]).target,equal);assert.equal(combat.opponents(large,[a,equal,large]).threat,null);
});
function pinPair(h){h.evaluate(`Object.assign(world.players.get('a'),{x:1000,y:1000,vx:0,vy:0,spawnProtectedUntil:0});Object.assign(world.players.get('b'),{x:1100,y:1000,vx:0,vy:0,spawnProtectedUntil:0})`);}
function parkPair(h){h.evaluate(`world.players.get('a').x=1000;world.players.get('b').x=4000`);}
test('actual combat waits for P, deals reciprocal repeated HP damage and keeps mass unchanged without splitting',()=>{
  const h=game();h.open();h.send('follow','a');h.send('follow','b');pinPair(h);h.evaluate('update(0)');
  assert.ok(h.state().players.every(p=>p.hp===100&&p.maxHp===100&&p.damage===10&&p.mass===300));
  h.key('P');h.evaluate('update(0)');assert.ok(h.state().players.every(p=>p.hp===90&&p.mass===300&&!p.split));
  assert.equal(h.controls.readState().clashCount,1);assert.ok(h.controls.readState().players.every(p=>p.hitUntil===h.now()+180));
  parkPair(h);h.advance(8);pinPair(h);h.evaluate('update(0)');assert.ok(h.state().players.every(p=>p.hp===90));
  parkPair(h);h.advance(641);pinPair(h);h.evaluate('update(0)');assert.ok(h.state().players.every(p=>p.hp===90));
  parkPair(h);h.advance(1);pinPair(h);h.evaluate('update(0)');assert.ok(h.state().players.every(p=>p.hp===80&&p.mass===300));
});
test('health damage survives feeding arrivals; retired absorption buffers cannot grant mass or healing',()=>{
  const h=game();h.open();h.send('follow');h.evaluate(`world.players.get('alpha').hp=70`);
  h.pointer('pointerdown',{...h.screenPoint('alpha'),buttons:1});h.pointer('pointerup');h.advance(1500);
  const player=h.controls.readState().players[0];assert.equal(player.mass,350);assert.equal(player.maxHp,117);assert.equal(player.hp,87);assert.equal(player.damage,12);
  h.evaluate(`swallows.push({eaterId:'alpha',amount:10000,started:0,duration:0});update(0)`);
  assert.equal(h.controls.readState().players[0].mass,350);assert.equal(h.controls.readState().players[0].hp,87);assert.equal(h.state().swallows,0);
});
test('a lethal reciprocal pair removes both simultaneously and opens an empty round without a winner',()=>{
  const h=game();h.open();h.send('follow','a');h.send('follow','b');pinPair(h);
  h.evaluate(`world.players.get('a').hp=10;world.players.get('b').hp=10`);h.key('P');h.evaluate('update(0)');
  assert.equal(h.state().players.length,0);assert.equal(h.state().running,false);assert.equal(h.state().roundEndsAt,0);assert.equal(h.evaluate('wins.size'),0);
  h.advance(1000);assert.equal(h.state().players.length,0);assert.equal(h.controls.startBattle(),false);
});
test('last surviving profile wins without absorbing defeated mass and cannot be rejoined before reset',()=>{
  const h=game();h.open();h.send('follow','a');h.send('follow','b');pinPair(h);
  h.evaluate(`Object.assign(world.players.get('a'),{mass:900,hp:300,maxHp:300,damage:30});world.players.get('b').hp=10`);
  h.key('P');h.evaluate('update(0)');assert.equal(h.state().players.length,1);assert.equal(h.state().ending,true);
  assert.equal(h.state().players[0].mass,900);assert.equal(h.state().players[0].hp,290);assert.equal(h.evaluate("wins.get('a').count"),1);
  h.advance(7600);assert.equal(h.state().players.length,0);assert.equal(h.state().running,false);
});
test('spawn protection suppresses real hits and clash history is capped and expires after 450 ms',()=>{
  const h=game();h.open();h.send('follow','a');h.send('follow','b');pinPair(h);
  h.evaluate(`world.players.get('a').spawnProtectedUntil=Date.now()+1000`);h.key('P');h.evaluate('update(0)');
  assert.ok(h.state().players.every(p=>p.hp===100));assert.equal(h.controls.readState().clashCount,0);
  h.evaluate(`world.players.get('a').spawnProtectedUntil=0`);pinPair(h);h.evaluate('update(0)');
  assert.equal(h.controls.readState().clashCount,1);parkPair(h);h.advance(450);assert.equal(h.controls.readState().clashCount,0);
  h.controls.resetRound();h.controls.joinTest(10);
  h.evaluate(`for(const p of world.players.values())Object.assign(p,{x:1000,y:1000,hp:100000,maxHp:100000,spawnProtectedUntil:0})`);
  h.controls.startBattle();h.evaluate('update(0)');assert.equal(h.controls.readState().clashCount,32);
  assert.ok(h.evaluate(`world.clashes.every(c=>Number.isFinite(c.x)&&Number.isFinite(c.y)&&Number.isFinite(c.size))`));
});

test('rim rotation stays slow in staging and accelerates only after explicit P',()=>{
  const h=game();h.open();h.send('follow');h.advance(1000);
  const slow=h.evaluate('rimClock');assert.ok(Math.abs(slow-.22)<.001);
  h.key('P');h.advance(1000);const fast=h.evaluate('rimClock')-slow;
  assert.ok(Math.abs(fast-2.6)<.001);assert.ok(fast>slow*10);
});

test('all rims render before every portrait and vitality remains a separate pass',()=>{
  const h=game();h.open();h.send('follow','a');h.send('follow','b');
  const order=h.evaluate(`(()=>{const calls=[];const originals=[drawPlayerRims,drawPlayer,drawVitality];drawPlayerRims=p=>calls.push('rim:'+p.id);drawPlayer=p=>calls.push('face:'+p.id);drawVitality=p=>calls.push('hp:'+p.id);draw();[drawPlayerRims,drawPlayer,drawVitality]=originals;return calls;})()`);
  assert.deepEqual(Array.from(order),['rim:a','rim:b','face:a','face:b','hp:a','hp:b']);
});

test('each new per-viewer like threshold grows that viewer only; replayed IDs do not grow twice',()=>{
  const h=game();h.open();h.send('chat','a',{text:'katıl'});h.send('follow','b');
  h.send('like','a',{count:100,eventId:'a-first'});h.advance(1000);
  assert.equal(h.state().players.find(p=>p.id==='a').mass,350);
  h.send('like','a',{count:100,eventId:'a-first'});h.send('like','a',{count:100,eventId:'a-second'});h.advance(1000);
  assert.equal(h.state().players.find(p=>p.id==='a').mass,400);
  assert.equal(h.state().players.find(p=>p.id==='b').mass,300);
  h.send('like','a',{count:250});h.advance(1000);assert.equal(h.state().players.find(p=>p.id==='a').mass,500);
  h.send('like','a',{count:50});h.advance(1000);assert.equal(h.state().players.find(p=>p.id==='a').mass,550);
});

test('initial threshold creates 300, keeps leftover likes and awards subsequent thresholds in a large batch',()=>{
  const h=game();h.open();h.send('like','a',{count:350});h.advance(1000);
  assert.equal(h.state().players[0].mass,400);h.send('like','a',{count:50});h.advance(1000);
  assert.equal(h.state().players[0].mass,450);
  h.controls.removeSelected();h.send('like','a',{count:1000});h.advance(1000);assert.equal(h.state().players.length,0);
});

test('B participation threshold and reward persist, support every-like growth and never affect gift routing',()=>{
  const h=game();h.open();h.controls.updateParticipation({likeThreshold:1,likeReward:17});
  const saved=h.storage.get('mng_orbit_participation_v1');const reopened=game({saved:{mng_orbit_participation_v1:saved}});
  assert.equal(reopened.controls.getParticipation().likeThreshold,1);assert.equal(reopened.controls.getParticipation().likeReward,17);
  h.send('follow','a');h.send('like','a',{count:3});h.send('gift','a',{count:999});h.advance(1000);
  assert.equal(h.state().players[0].mass,351);assert.equal(h.state().players[0].maxHp,117);
  h.controls.updateParticipation({likesEnabled:false});h.send('like','a',{count:100});h.advance(1000);assert.equal(h.state().players[0].mass,351);
});

test('mixed WIN-overlay chat/follow and likes retain rewards for the next explicit P',()=>{
  const h=game();h.open();h.send('follow','winner');h.evaluate('updateDuration(5)');h.key('P');h.advance(5100);
  h.send('like','new',{count:150});h.send('chat','new',{text:'katıl'});h.send('like','new',{count:100});
  h.advance(7600);assert.equal(h.state().players.length,0);h.key('P');h.advance(1000);
  assert.equal(h.state().players[0].id,'new');assert.equal(h.state().players[0].mass,400);
});

test('custom mass preview creates a fresh fixture with matching health and power without changing saved rules',()=>{
  const h=game(),before=Object.fromEntries(h.storage);h.open();
  for(const mass of [300,500,1000,2500,5000]){
    const created=h.controls.previewMass(mass),profile=h.state().players.find(p=>p.id===created.id);
    assert.equal(profile.mass,mass);assert.equal(profile.hp,Math.round(mass/3));assert.equal(profile.maxHp,profile.hp);assert.equal(profile.damage,Math.round(mass/30));
  }
  assert.equal(h.state().running,false);assert.deepEqual(Object.fromEntries(h.storage),before);
  for(const value of [-1,0,299,Infinity,NaN,1000001,300.5])assert.equal(h.controls.previewMass(value),false);
  h.socket.receive({type:'simulation-owner',active:false});assert.equal(h.controls.previewMass(5000),false);
});
