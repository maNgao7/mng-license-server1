import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {gameAccess} from '../tools/game-access.cjs';
import {createDesktopLive} from '../tools/desktop-live.cjs';
import {claimDesktopLive} from '../tools/desktop.cjs';
import {createLauncherServer} from '../src/server.mjs';

test('clean install activates locally and can reopen its own credential store', async t=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'post-vs-access-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  const opts={root,appData:root,safeStorage:{isEncryptionAvailable:()=>true,encryptString:s=>Buffer.from(s),decryptString:b=>b.toString()},
    fetchImpl:async(url,req)=>{assert.equal(new URL(url).pathname,'/api/license/verify');assert.equal(JSON.parse(req.body).code,'FIXTURE');
      return {ok:true,json:async()=>({valid:true,activationToken:'fixture-token'})};}};
  const access=gameAccess(opts);
  await access.activate('fixture');
  assert.equal(gameAccess(opts).credentials().activationToken,'fixture-token');
});

test('standalone opens idle and manually connects despite unavailable Launcher discovery', async t=>{
  let options;
  const live=createDesktopLive({desktopIndependent:true,appData:null,env:{MNG_SHARED_LIVE_URL:'invalid',MNG_TIKTOK_USER:'old'},
    liveOptions:{ownerGuard:()=>assert.fail('legacy launcher check')},createPortraits:()=>({close(){}}),
    createLive: opts=>{options=opts;return {start:async()=>{},status:()=>({status:'connected',username:'chosen',roomId:'555'}),close(){}};}});
  t.after(()=>live.close());
  assert.equal(await live.getInheritedUsername(),'');
  assert.equal((await live.connectLive('chosen')).roomId,'555');
  assert.deepEqual(await options.ownerGuard(),[]);
  assert.equal(options.env.MNG_SHARED_LIVE_URL,undefined);
});

test('the two game hosts have independent modes, accounts, widgets and scoring', async t => {
  const hdFile = 'portrait-12345678-1234-4234-8234-123456789abc.png';
  const hdImage = Buffer.from([255,216,255,224,0,0]);
  async function open(desktopMode) {
    let receive, live = {status:'disconnected'}, now = 1000;
    const server = await createLauncherServer({
      desktopMode, standaloneDesktop:true, channel:'tikmng_preview', autoSelectOwner:false,
      getLiveStatus:() => live, tournamentNow:() => now,
      connectLive:async username => (live={status:'connected',username,roomId:desktopMode === 'duel' ? '123' : '456'}),
      disconnectLive:() => {live={status:'disconnected'};},
      subscribeSharedEvents:fn=>{receive=fn;return()=>{};},
      getCachedProfile:username=>({username,avatarWidth:1024,avatarUrl:'/api/portrait?username='+username+'&v='+hdFile}),
      getPortrait:(_,version)=>version === hdFile ? hdImage : undefined,
    });
    t.after(()=>server.close());
    const auth = new URL(server.controlUrl).search;
    return {
      server, auth, advance:ms=>{now+=ms;},
      get:route=>fetch(server.baseUrl+route),
      post:(route,body={})=>fetch(server.baseUrl+'/api/'+route+auth,{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
      }),
      live:()=>fetch(server.baseUrl+'/api/meta'+auth).then(res=>res.json()).then(meta=>meta.live),
      send:(type,event)=>receive(type,event,{source:'live',channel:live.username,roomId:live.roomId}),
      state:()=>server.getBroadcastState(),
    };
  }
  const [duel,tournament] = await Promise.all([open('duel'),open('tournament')]);
  assert.equal(new URL(duel.server.controlUrl).pathname,'/control');
  assert.equal(new URL(tournament.server.controlUrl).pathname,'/tournament');
  assert.notEqual(duel.server.baseUrl,tournament.server.baseUrl);
  assert.equal((await duel.get('/tournament')).status,404);
  assert.equal((await tournament.get('/control')).status,404);
  assert.equal((await duel.get('/widget?view=tournament')).status,404);
  assert.equal((await duel.get('/widget?view=tournament-gifts')).status,404);
  assert.equal((await tournament.get('/widget?view=tournament-gifts')).status,200);
  assert.equal((await tournament.get('/widget?view=bar')).status,404);
  assert.equal(new URL((await tournament.get('/widget')).url).searchParams.get('view'),'tournament');
  assert.equal((await duel.post('play-mode',{mode:'tournament'})).status,409);
  assert.equal((await tournament.post('play-mode',{mode:'duel'})).status,409);
  await Promise.all([duel.post('live/connect',{username:'duel_host'}),tournament.post('live/connect',{username:'arena_host'})]);
  assert.equal((await duel.live()).username,'duel_host');
  assert.equal((await tournament.live()).username,'arena_host');

  for (const [index,username] of ['fighter_one','fighter_two'].entries())
    tournament.send('chat',{eventId:'join'+index,username,comment:'katıl'});
  assert.equal((await tournament.post('tournament/start')).status,200);
  const match = tournament.state().tournament.currentMatch;
  assert.equal(match.left.avatarWidth,1024);
  assert.deepEqual(Buffer.from(await (await tournament.get(match.left.avatarUrl)).arrayBuffer()),hdImage);
  tournament.advance(3100);
  tournament.send('chat',{eventId:'tick-after-countdown',username:'fighter_one',comment:'merhaba'});
  tournament.send('gift',{eventId:'gift1',username:match.right.username,giftId:'5655',repeatCount:2});
  const arena = tournament.state().tournament;
  assert.deepEqual(arena.currentMatch.points,{left:0,right:0});
  assert.deepEqual(arena.currentMatch.hp,{left:100,right:98});
  assert.equal(arena.currentMatch.impact,null);
  assert.equal(arena.giftBar.left,2);
  assert.equal(duel.state().tournament,null);
  assert.deepEqual(duel.state().scores,{left:0,right:0});

  await tournament.post('live/disconnect');
  assert.equal((await duel.live()).status,'connected');
  assert.equal((await tournament.live()).status,'disconnected');
});

test('desktop games hold one independent connection per account and release it on disconnect',
  {skip:process.platform !== 'win32'}, async t=>{
    const scope = fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-live-owner-'));
    t.after(()=>fs.rmdirSync(scope));
    const open = () => createDesktopLive({desktopIndependent:true,appData:null,
      claimStandalone:username=>claimDesktopLive(username,scope),
      createPortraits:()=>({close(){}}),
      createLive:()=>{let username;return {start:async name=>{username=name;},status:()=>({status:'connected',username,roomId:'555'}),close(){}};},
    });
    const first = open(), second = open();
    t.after(()=>{first.close();second.close();});
    assert.equal((await first.connectLive('shared_account')).status,'connected');
    assert.equal((await second.connectLive('shared_account')).reason,'account-in-use');
    assert.equal((await second.connectLive('another_account')).status,'connected');
    first.disconnectLive();
    assert.equal((await second.connectLive('shared_account')).status,'connected');
});

test('Turnuva reuses an existing checksummed portrait without writing to its source cache', async t=>{
  const folder = fs.mkdtempSync(path.join(os.tmpdir(),'tikmng-sibling-portrait-'));
  t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
  const id = '12345678-1234-4234-8234-123456789abc';
  const bytes = Buffer.from('cached portrait fixture');
  fs.writeFileSync(path.join(folder,id+'.jpg'),bytes);
  const index = JSON.stringify({schemaVersion:1,people:[{username:'test_viewer',image:'/widget/gift-assets/portrait-'+id+'.png',width:1080}]});
  fs.writeFileSync(path.join(folder,'people-v1.json'),index);
  const live = createDesktopLive({siblingPortraitFolder:folder,createPortraits:()=>({lookup:()=>null,close(){}})});
  t.after(()=>live.close());
  const profile = live.getCachedProfile('test_viewer',{cacheOnly:true});
  assert.equal(profile.avatarWidth,1080);
  assert.deepEqual(await live.getPortrait('test_viewer',new URL(profile.avatarUrl,'http://localhost').searchParams.get('v')),bytes);
  assert.equal(fs.readFileSync(path.join(folder,'people-v1.json'),'utf8'),index);
});
