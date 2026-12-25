import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createLauncherServer} from '../src/server.mjs';

async function fixture(t, options = {}) {
  let receive, time = 1000;
  const live = {status:'connected', username:'host', roomId:'room-a'};
  const cache = new Map(), audience = [];
  const server = await createLauncherServer({port:0, channel:'host', autoSelectOwner:true,
    arenaNow:()=>time, getLiveStatus:()=>live, getParticipants:()=>audience,
    getCachedProfile:username=>cache.get(username) || null,
    subscribeSharedEvents(fn){receive=fn;return()=>{};}, ...options});
  t.after(()=>server.close());
  const key = new URL(server.controlUrl).searchParams.get('key');
  async function request(route, body, status = 200) {
    const response = await fetch(server.baseUrl+'/api/'+route+(route.includes('?')?'&':'?')+'key='+key,
      body === undefined ? {} : {method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body)});
    assert.equal(response.status, status, route);
    return response.json();
  }
  return {server, live, cache, audience, request, setTime(value){time=value;},
    emit(type,event,metadata={}){receive(type,event,{source:'live',channel:'host',roomId:live.roomId,...metadata});}};
}

test('every observed chat including 1/2 and KATIL is listed, without joining or choosing a profile', async t=>{
  const f = await fixture(t);
  assert.equal(f.server.getBroadcastState().owner, null);
  assert.equal(f.server.getBroadcastState().opponent, null);
  const messages = ['katıl','KATIL','KATİL','ＫＡＴＩＬ','merhaba','.','1','2'];
  for (const [i,comment] of messages.entries())
    f.emit(i % 2 ? 'comment' : 'chat', {eventId:'chat-'+i, username:'writer_'+i, comment,
      avatarUrl:'https://images.example/'+i+'.png', avatarWidth:96, avatarIdentity:'photo-'+i});
  f.emit('like', {eventId:'like', username:'liker', likeCount:1});
  f.emit('member', {eventId:'member', userInfo:{user:{unique_id:'new_member'}}});
  f.emit('roomUser', {viewerCount:100000});
  f.emit('chat', {eventId:'synthetic', username:'synthetic', comment:'katıl', test:true});
  f.emit('chat', {eventId:'wrong-channel', username:'wrong_channel', comment:'.'}, {channel:'other'});
  f.emit('chat', {eventId:'old-room', username:'old_room', comment:'.'}, {roomId:'room-old'});
  f.emit('chat', {eventId:'wrong-source', username:'wrong_source', comment:'.'}, {source:'preview'});
  const first = await f.request('participants');
  const names = messages.map((_,i)=>'writer_'+i).concat('liker','new_member');
  assert.deepEqual(first.participants.map(p=>p.username), names);
  assert.deepEqual(first.participants.filter(p=>p.commented).map(p=>p.username), names.slice(0,8));
  assert.equal(first.participants[0].avatarWidth, 96);
  assert.equal(first.participants[0].avatarIdentity, 'photo-0');
  f.emit('comment', {eventId:'later', username:'writer_0', text:'2'});
  assert.deepEqual((await f.request('participants')).participants.map(p=>p.username), names);
  assert.deepEqual((await f.request('queue')).entries, []);
  assert.deepEqual(first.arena.previousParticipants, []);
  const state = f.server.getBroadcastState();
  assert.equal(state.phase, 'idle');
  assert.equal(state.owner, null);
  assert.equal(state.opponent, null);
  assert.deepEqual(state.totalScores, {left:0,right:0});
});

test('manual additions and selections are remembered; queue/random start cannot replace them', async t=>{
  const f = await fixture(t);
  for (const username of ['alice','bob']) await f.request('queue/entrant', {username});
  const before = f.server.getBroadcastState();
  assert.deepEqual((await f.request('participants')).participants, []);
  assert.deepEqual((await f.request('participants')).arena.previousParticipants.map(p=>p.username), ['alice','bob']);
  for (const body of [{selection:'queue'}, {selection:'random'}, {matchMode:'queue'}, {matchMode:'random'}]) {
    await f.request('live/start', {...body, durationSeconds:10}, 400);
    assert.deepEqual(f.server.getBroadcastState(), before);
  }
  await f.request('live/start', {durationSeconds:10}, 409);
  await f.request('live/player', {side:'left', username:'alice'});
  await f.request('live/player', {side:'right', username:'bob'});
  assert.deepEqual((await f.request('queue')).entries, []);
  assert.deepEqual((await f.request('participants')).arena.previousParticipants.map(p=>p.username), ['alice','bob']);
  await f.request('live/start', {selection:'manual', durationSeconds:10});
  f.emit('chat', {eventId:'new-join', username:'another_writer', comment:'KATIL'});
  const running = f.server.getBroadcastState();
  assert.equal(running.owner.username, 'alice');
  assert.equal(running.opponent.username, 'bob');
  assert.equal(running.phase, 'running');
  assert.deepEqual((await f.request('queue')).entries, []);
  assert.deepEqual((await f.request('participants')).arena.previousParticipants.map(p=>p.username), ['alice','bob']);
});

test('observed lists retain source portraits, stable order and same-room identity without waiting for the network', async t=>{
  const f = await fixture(t);
  f.audience.push({username:'host_snapshot', commented:true, avatarUrl:'https://images.example/snapshot.png',
    avatarWidth:1080, avatarIdentity:'source-identity'}, {username:'manual_only', manual:true},
    {username:'unobserved', observed:false});
  let data = await f.request('participants');
  assert.deepEqual(data.participants.map(p=>p.username), ['host_snapshot']);
  const thumb = {avatarUrl:'https://images.example/thumb.png', avatarWidth:96, avatarIdentity:'dot-photo'};
  f.emit('chat', {eventId:'nested-dot', text:'.', user:{uniqueId:'dot_writer', ...thumb}});
  data = await f.request('participants');
  assert.deepEqual(data.participants.map(p=>p.username), ['host_snapshot','dot_writer']);
  assert.deepEqual(Object.fromEntries(Object.keys(thumb).map(k=>[k,data.participants[1][k]])), thumb);
  f.cache.set('dot_writer', {avatarUrl:'/api/portrait?username=dot_writer&v=portrait-ready.png',
    avatarWidth:1024, avatarIdentity:'dot-photo', avatarFallbackUrl:thumb.avatarUrl});
  data = await f.request('participants');
  assert.equal(data.participants[1].avatarWidth, 1024);
  assert.equal(data.participants[1].avatarIdentity, 'dot-photo');
  assert.equal(data.participants[1].avatarFallbackUrl, thumb.avatarUrl);
  f.cache.set('dot_writer', thumb);
  f.audience.unshift({username:'later_snapshot', observed:true});
  data = await f.request('participants');
  assert.deepEqual(data.participants.map(p=>p.username), ['host_snapshot','dot_writer','later_snapshot']);
  assert.equal(data.participants[1].avatarWidth, 1024);
  assert.equal(data.participants[1].commented, true);
  f.live.status = 'connecting';
  assert.deepEqual((await f.request('participants')).participants.map(p=>p.username), data.participants.map(p=>p.username));
  f.live.status = 'connected';
  await f.request('queue/entrant', {username:'saved_manual'});
  f.audience.length = 0;
  f.live.roomId = 'room-b';
  data = await f.request('participants');
  assert.deepEqual(data.participants, []);
  assert.deepEqual(data.arena.previousParticipants.map(p=>p.username), ['saved_manual']);
  assert.deepEqual((await f.request('queue')).entries.map(row=>row.profile.username), ['saved_manual']);
  assert.equal(f.server.getBroadcastState().owner, null);
});

test('gift data stays on the bar; only accepted chat votes trigger anonymous profile motion', async t=>{
  const f = await fixture(t, {giftConfig:{rosePointsPerGift:5}});
  await f.request('live/player', {side:'left',username:'alice'});
  await f.request('live/player', {side:'right',username:'bob'});
  await f.request('live/start', {durationSeconds:10});
  const gift = {eventId:'secret-gift-event', username:'secret_sender', giftId:'5655',
    giftName:'Secret Rose', repeatCount:3, coins:3};
  f.emit('gift', gift);
  f.emit('gift', gift);
  assert.equal(f.server.getBroadcastState().postArena.impact, null);
  f.emit('chat', {eventId:'vote-left', username:'left_voter', comment:'1'});
  f.emit('comment', {eventId:'vote-right', username:'right_voter', comment:'2'});
  const chatImpact = f.server.getBroadcastState().postArena.impact;
  f.emit('gift', {eventId:'other-gift', username:'other_sender', giftId:'99999', giftName:'Unmapped Gift', coins:50});
  assert.deepEqual(f.server.getBroadcastState().postArena.impact, chatImpact);
  assert.deepEqual(f.server.getBroadcastState().totalScores, {left:16,right:1});
  const bar = await f.request('state?view=bar');
  assert.equal(bar.arena.donors.left[0].profile.username, 'secret_sender');
  assert.equal(bar.arena.donors.left[0].coins, 3);
  assert.equal(bar.activity[0].points, 15);
  assert.equal(bar.activity[0].giftName, 'Secret Rose');
  const profiles = await f.request('state?view=profiles');
  assert.equal(profiles.owner.username, 'alice');
  assert.equal(profiles.opponent.username, 'bob');
  assert.deepEqual(Object.keys(profiles.arena), ['streaks']);
  assert.deepEqual(Object.keys(profiles.postArena.impact).sort(), ['at','sequence','side']);
  assert.equal(profiles.postArena.impact.side, 'right');
  assert.doesNotMatch(JSON.stringify(profiles), /secret_sender|other_sender|left_voter|right_voter|Secret Rose|Unmapped Gift|5655|99999|giftId|giftName|coins|points|donors|totalScores/);
  const publicProfiles = await fetch(f.server.baseUrl+'/api/state?view=profiles').then(r=>r.json());
  assert.deepEqual(publicProfiles, profiles);
  assert.equal((await fetch(f.server.baseUrl+'/api/participants')).status, 403);
  assert.equal((await fetch(f.server.baseUrl+'/api/state?view=admin')).status, 403);
  const admin = await f.request('participants');
  assert.deepEqual(admin.arena.giftSenders.map(row=>row.profile.username), ['other_sender','secret_sender']);
  assert.deepEqual((await f.request('queue')).entries, []);
});

// Exercise the real picker handlers without a browser or a LIVE connection.
function pickerHarness(data) {
  class Element {
    constructor(tag){this.tagName=tag;this.children=[];this.dataset={};this.attrs={};this.value='';this.scrollTop=0;this.open=false;}
    append(...nodes){this.children.push(...nodes);}
    replaceChildren(...nodes){this.children=[...nodes];}
    setAttribute(name,value){this.attrs[name]=value;}
    addEventListener(name,handler){this[name]=handler;}
    removeEventListener(name){delete this[name];}
    showModal(){this.open=true;}
    close(){this.open=false;}
    remove(){}
    set innerHTML(html){
      this.elements=new Map(['nav','h2','[data-manual]','[data-search]','[data-close]','[data-confirm]',
        '[data-large-avatar]','[data-detail-name]','[data-detail-handle]','[data-detail-gifts]',
        '.picker-status','.picker-people'].map(selector=>[selector,new Element(selector)]));
      for(const match of html.matchAll(/<button data-group="([^"]+)"[^>]*>([^<]*)<\/button>/g)) {
        const button=new Element('button');button.dataset.group=match[1];button.textContent=match[2];
        this.elements.get('nav').append(button);
      }
    }
    querySelector(selector){return this.elements.get(selector);}
    querySelectorAll(){return this.elements.get('nav').children;}
  }
  const left=new Element('button');left.dataset.pick='left';
  let dialog;
  const doc={body:new Element('body'), createElement(tag){const el=new Element(tag);if(tag==='dialog')dialog=el;return el;},
    querySelectorAll(selector){return selector==='[data-pick]'?[left]:[];},
    defaultView:{CustomEvent:class{constructor(type){this.type=type;}},dispatchEvent(){}}};
  const requests=[],renders=[];
  const context={document:doc,window:{},location:{href:'http://127.0.0.1/control?key=picker-test'}, URL,AbortSignal,
    setInterval(){return 1;},clearInterval(){},setPortrait(img,profile){img.profile={...profile};},
    async fetch(url,options={}){
      requests.push({url,options});
      const body=url.includes('participants')?data:{snapshot:{owner:{username:JSON.parse(options.body||'{}').username}}};
      return {ok:true,json:async()=>structuredClone(body)};
    }};
  const source=readFileSync(new URL('../web/arena-picker.mjs',import.meta.url),'utf8')
    .replace(/^import .*?;\r?\n/, '').replace('export function mountProfilePicker','function mountProfilePicker');
  vm.runInNewContext(source+'\nglobalThis.mount = mountProfilePicker;',context);
  const picker=context.mount({render:s=>renders.push(s)});
  return {picker,requests,renders,left,get dialog(){return dialog;},
    names:()=>dialog.querySelector('.picker-people').children.map(el=>el.dataset.person).filter(Boolean)};
}

test('picker exposes four stable tabs and sends a selection only after explicit confirmation', async t=>{
  const profile=(username,extra={})=>({username,nickname:username,avatarUrl:'https://images.example/'+username+'.png',
    avatarWidth:512,avatarIdentity:'identity-'+username,...extra});
  const data={participants:[profile('observer',{observed:true}),profile('dot_writer',{observed:true,commented:true}),
    profile('vote_writer',{observed:true,commented:true})],arena:{previousParticipants:[profile('saved_manual')],
      giftSenders:[{profile:profile('top_donor'),coins:20,gifts:[{name:'Gül',count:20}]},
        {profile:profile('small_donor'),coins:3,gifts:[{name:'TikTok',count:3}]}]}};
  const h=pickerHarness(data);t.after(()=>h.picker.destroy());
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  h.left.click();await settle();
  const tabs=h.dialog.querySelectorAll('[data-group]');
  assert.deepEqual(Array.from(tabs,tab=>tab.textContent), ['Katılanlar','Daha önce katılanlar','Hediye atanlar','Yazanlar']);
  assert.deepEqual(h.names(), ['observer','dot_writer','vote_writer']);
  tabs.find(tab=>tab.dataset.group==='writers').onclick();
  assert.deepEqual(h.names(), ['dot_writer','vote_writer']);
  const list=h.dialog.querySelector('.picker-people');list.scrollTop=75;
  data.participants[1].nickname='Updated writer';
  h.picker.refreshPortraits();await settle();
  assert.deepEqual(h.names(), ['dot_writer','vote_writer']);
  assert.equal(list.scrollTop,75);
  const face=list.children[0].children[0].children[0];
  assert.equal(face.profile.avatarWidth,512);
  assert.equal(face.profile.avatarIdentity,'identity-dot_writer');
  tabs.find(tab=>tab.dataset.group==='previous').onclick();
  assert.deepEqual(h.names(), ['saved_manual']);
  tabs.find(tab=>tab.dataset.group==='gifts').onclick();
  assert.deepEqual(h.names(), ['top_donor','small_donor']);
  list.children[0].onclick();await settle();
  assert.equal(h.requests.some(r=>r.url.includes('live/player')),false);
  assert.equal(h.requests.some(r=>r.url.includes('live/start')),false);
  h.dialog.querySelector('[data-confirm]').onclick();await settle();
  const selections=h.requests.filter(r=>r.url.includes('live/player'));
  assert.equal(selections.length,1);
  assert.deepEqual(JSON.parse(selections[0].options.body),{side:'left',username:'top_donor'});
  assert.equal(h.renders.length,1);
});
