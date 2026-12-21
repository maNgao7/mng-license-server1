import test from 'node:test';
import assert from 'node:assert/strict';
import { createTournamentController, tournamentRules } from '../src/tournament.mjs';

// This controller was byte-identical to the installed desktop engine before
// this change: SHA256 0d2f0f15c3add65121b38ece22791870544091a60ff3a2836ad212f65a2966d2.
function fixture(options = {}) {
  let time = 10_000;
  let receive;
  let serial = 0;
  const changes = [], lookups = [];
  const prices = new Map([['5655', 1], ['5269', 1], ['9001', 99], ['9002', 150]]);
  const game = createTournamentController({
    channel: 'host', capacity: 4, autoStart: false, matchSeconds: 5, now: () => time,
    subscribe(listener) { receive = listener; return () => { receive = null; }; },
    getGiftCoins: id => prices.get(id) ?? 0,
    getProfile(name, settings) { lookups.push([name, settings]); return null; },
    onChange(snapshot, metadata) { changes.push({ snapshot, metadata }); },
    ...options,
  });
  const room = { channel: 'host', roomId: '321' };
  const send = (type, event, metadata = room) => receive(type, event, metadata);
  const state = game.snapshot;
  const advance = (ms, tick = true) => { time += ms; if (tick) game.tick(); };
  const start = (count = 2) => {
    for (let i = 0; i < count; i++) assert.equal(game.addManual({ username: `player_${i}`,
      nickname: `Player ${i}`, avatarUrl: `/portrait-${i}.png`, avatarWidth: 512 }).ok, true);
    assert.equal(game.start().ok, true);
  };
  const vote = (side, username = `viewer_${++serial}`, id = `vote-${serial}`) => send('chat', {
    eventId: id, user: { uniqueId: username }, comment: side === 'left' ? '1' : '2',
  });
  const gift = (eventId, giftId = '5655', repeatCount = 1, extra = {}, metadata = room) => send('gift', {
    eventId, giftId, repeatCount, ...extra,
  }, metadata);
  return { game, state, send, start, advance, vote, gift, changes, lookups, prices,
    finish() { advance(state().currentMatch.countdownRemainingMs + state().currentMatch.remainingMs); } };
}

const withoutBar = snapshot => {
  const { giftBar, giftImpact, ...matchState } = snapshot;
  return matchState;
};
const emptyBar = () => ({ left: 0, right: 0, hp: { left: 100, right: 100 } });

test('normal and grand-final clocks run every second and end exactly at the configured deadline', t => {
  for (const players of [2, 4]) {
    const f = fixture(); t.after(() => f.game.close()); f.start(players);
    const match = f.state().currentMatch;
    assert.equal(match.endsAt - match.startsAt, 5000);
    assert.equal(match.remainingMs, 5000); assert.equal(match.clockSeconds, 5);
    assert.equal(match.countdownRemainingMs, 3000);
    f.advance(2999); assert.equal(f.state().phase, 'countdown');
    f.advance(1); assert.equal(f.state().phase, 'fighting');
    f.vote('left');
    for (const seconds of [4, 3, 2, 1]) {
      f.advance(999); assert.equal(f.state().currentMatch.clockSeconds, seconds + 1);
      f.advance(1); assert.equal(f.state().currentMatch.clockSeconds, seconds);
    }
    f.advance(999); assert.equal(f.state().phase, 'fighting');
    f.advance(1); const ended = f.state();
    assert.equal(ended.currentMatch.clockSeconds, 0); assert.equal(ended.phase, 'ko');
    assert.equal(ended.lastKO.at, match.endsAt); assert.equal(ended.lastKO.reason, 'timeout');
    assert.equal(ended.lastKO.winner.username, match.left.username);
    assert.equal(ended.lastKO.until - ended.lastKO.at, 3000);
  }
});

test('pause freezes the ordinary clock and result hold without adding a slow final segment', t => {
  const f = fixture(); t.after(() => f.game.close()); f.start();
  f.advance(1000); f.game.pause();
  f.advance(20_000); assert.equal(f.state().currentMatch.countdownRemainingMs, 2000);
  f.game.resume(); f.advance(2000); f.vote('left');
  f.advance(2000); assert.equal(f.state().currentMatch.clockSeconds, 3);
  f.game.pause(); f.advance(20_000);
  assert.equal(f.state().currentMatch.remainingMs, 3000);
  f.game.resume(); f.advance(2999); assert.equal(f.state().phase, 'fighting');
  f.advance(1); assert.equal(f.state().phase, 'ko');
  f.game.pause(); f.advance(20_000); assert.equal(f.state().phase, 'ko');
  f.game.resume(); f.advance(2999); assert.equal(f.state().phase, 'ko');
  f.advance(1); assert.equal(f.state().phase, 'champion');
});

test('duration settings affect the next match and preserve an already-running clock', t => {
  const f = fixture({ matchSeconds: 15 }); t.after(() => f.game.close()); f.start(4);
  const endsAt = f.state().currentMatch.endsAt;
  f.game.configure({ matchSeconds: 180 });
  assert.equal(f.state().currentMatch.endsAt, endsAt);
  f.advance(3000); f.vote('left'); f.finish(); f.advance(3000);
  assert.equal(f.state().currentMatch.remainingMs, 180_000);
  assert.equal(f.state().currentMatch.clockSeconds, 180);
});

test('both configured IDs per side route their own coin prices; gifts change only cloned anonymous bar state', t => {
  const config = { roseGiftIds: ['5655', '9001'], tiktokGiftIds: ['5269', '9002'], giftPoints: 777,
    roseGifts: [{ id: '5655', coins: 1 }, { id: '9001', coins: 99 }],
    tiktokGifts: [{ id: '5269', coins: 1 }, { id: '9002', coins: 150 }] };
  const f = fixture({ getGiftConfig: () => config }); t.after(() => f.game.close());
  f.start(); f.advance(3000); f.vote('left');
  const before = f.state(); f.changes.length = 0; f.lookups.length = 0;
  const cases = [['5655', 2, 'left', 2, 1], ['9001', 2, 'left', 198, 99],
    ['5269', 3, 'right', 3, 1], ['9002', 1, 'right', 150, 150]];
  for (const [id, units, side, amount, coins] of cases) {
    const result = f.gift(`multi-${id}`, id, units, {
      user: { uniqueId: before.currentMatch.left.username, nickname: 'Replacement', avatarLarge: '/forged.png' },
      profile: { username: 'new_entrant' }, comment: 'katıl', giftPoints: 9999, coinValue: 9999,
    });
    assert.deepEqual(result, { ok: true, side, amount, units, coins });
    assert.deepEqual(withoutBar(f.state()), withoutBar(before));
  }
  assert.deepEqual(f.lookups, []); assert.equal(f.changes.length, 4);
  assert.ok(f.changes.every(change => change.metadata.giftOnly === true));
  assert.equal(f.state().giftBar.left, 200); assert.equal(f.state().giftBar.right, 153);
  assert.deepEqual(f.state().giftBar.hp, { left: 0, right: 0 });
  assert.deepEqual(f.state().giftBar.activity, { id: 4, side: 'right', giftId: '9002',
    amount: 150, units: 1, coins: 150, rainUnits: 1 });
  const copy = f.state(); copy.giftBar.hp.left = 99; copy.giftBar.activity.amount = 99;
  assert.equal(f.state().giftBar.hp.left, 0); assert.equal(f.state().giftBar.activity.amount, 150);
});

test('coin fallback uses verified selected metadata or SDK unit price and never multiplies packet totals twice', t => {
  const f = fixture({ getGiftCoins: () => 0,
    getGiftConfig: () => ({ roseGiftIds: ['9001'], tiktokGiftIds: ['9002'], giftPoints: 777,
      roseGifts: [{ id: '9001', name: 'A', image: '/a', coins: 99 }] }) });
  t.after(() => f.game.close());
  assert.equal(f.gift('selected', '9001', 2, { coins: 10000 }).amount, 198);
  assert.equal(f.gift('sdk-unit', '9002', 3, { gift: { diamond_count: '7' } }).amount, 21);
  assert.equal(f.gift('sdk-details', '9002', 2, { giftDetails: { diamondCount: 11 } }).amount, 22);
  assert.equal(f.gift('packet-total', '9002', 3, { coins: 21 }).amount, 21);
  assert.equal(f.gift('unknown-price', '9002', 3).ok, false);
  assert.equal(f.gift('unknown-price', '9002', 3, { diamondCount: 9 }).amount, 27);
  assert.equal(f.gift('unmapped', '9003', 1, { diamondCount: 99 }).ok, false);
  assert.deepEqual(f.state().entrants, []);
  assert.equal(f.state().revision, 0); assert.deepEqual(f.lookups, []);
});

test('cumulative combos and closing packets score only new quantities at the actual coin price', t => {
  const f = fixture({ getGiftConfig: () => ({ roseGiftIds: ['9002'] }) }); t.after(() => f.game.close());
  f.start(); f.advance(3000); const before = f.state();
  const stream = count => f.gift('same-message', '9002', count, {
    giftType: 1, groupId: 'series', userId: '111', user: { uniqueId: 'donor' },
  });
  assert.equal(stream(1).amount, 150); assert.equal(stream(3).amount, 300);
  assert.equal(stream(3).duplicate, true); assert.equal(stream(2).duplicate, true);
  assert.equal(stream(5).amount, 300);
  assert.equal(f.gift('final-new-id', '9002', 5, {giftType:1, groupId:'series', userId:'111', repeatEnd:true}).duplicate, true);
  assert.equal(f.state().giftBar.left, 750);
  assert.equal(f.state().giftBar.activity.units, 2); assert.equal(f.state().giftBar.activity.rainUnits, 2);
  assert.deepEqual(withoutBar(f.state()), withoutBar(before));
});

test('transport aliases, protobuf Long IDs and independent owner delta IDs stay idempotent', t => {
  const f = fixture({ getGiftConfig: () => ({ roseGiftIds: ['9001'] }) }); t.after(() => f.game.close());
  const long = value => ({low:Number(BigInt(value)&0xffffffffn)|0,high:Number(BigInt(value)>>32n)|0,unsigned:true});
  assert.equal(f.gift('outer-a', long(9001), long(2), {common:{msgId:long('7700000000000000001')}}).amount,198);
  assert.equal(f.gift('outer-b','9001',2,{common:{msgId:'7700000000000000001'}}).duplicate,true);
  assert.equal(f.gift('outer-b','9001',2).duplicate,true);
  for (const eventId of ['owner-a','owner-b']) {
    assert.equal(f.gift(eventId,'9001',2,{msgId:'shared-message',groupId:'shared',giftType:1},
      {channel:'host',roomId:'321',isDelta:true}).amount,198);
  }
  assert.equal(f.gift('owner-b','9001',2,{isDelta:true,msgId:'different-wrapper'}).duplicate,true);
  assert.equal(f.state().giftBar.left,594);
  assert.equal(f.gift('wrong-room','9001',2,{}, {channel:'host',roomId:'other'}).ok,false);
  assert.equal(f.gift('wrong-channel','9001',2,{}, {channel:'someone_else',roomId:'321'}).ok,false);
  assert.equal(f.state().giftBar.left,594);
});

test('match/reset clears only the visual bar and preserves room receipts, aliases and combo progress', t => {
  const f=fixture();t.after(()=>f.game.close());f.start(4);f.advance(3000);f.vote('left');
  const streak=n=>f.gift(`series-${n}`,'5655',n,{giftType:1,groupId:'across-matches',userId:'111'});
  assert.equal(streak(3).amount,3);assert.equal(f.gift('first-single','5269',2).amount,2);
  const sequence=f.state().giftBar.activity.id;
  f.finish();f.advance(3000);assert.deepEqual(f.state().giftBar,emptyBar());
  assert.equal(streak(3).duplicate,true);assert.equal(f.gift('first-single','5269',2).duplicate,true);
  assert.equal(streak(5).amount,2);assert.ok(f.state().giftBar.activity.id>sequence);
  assert.deepEqual(f.state().currentMatch.hp,{left:100,right:100});
  f.game.reset();assert.deepEqual(f.state().giftBar,emptyBar());
  assert.equal(streak(5).duplicate,true);assert.equal(f.gift('first-single','5269',2).duplicate,true);
  assert.equal(streak(6).amount,1);assert.equal(f.state().giftBar.left,1);
});

test('gifts in lobby, countdown, fighting, pause, shield, KO and champion never change profile state', t => {
  const f=fixture({matchSeconds:20});t.after(()=>f.game.close());let serial=0;
  const check=()=>{
    const before=f.state();f.lookups.length=0;
    assert.equal(f.gift(`phase-${++serial}`,'5269',10000,{user:{uniqueId:'player_0',avatarUrl:'/replace'},comment:'katıl'}).ok,true);
    assert.deepEqual(withoutBar(f.state()),withoutBar(before));assert.deepEqual(f.lookups,[]);
  };
  check();f.start();check();f.advance(3000);check();
  f.game.pause();check();f.advance(10000);check();f.game.resume();
  for(let i=0;i<23;i++)assert.equal(f.vote('left').ok,true);
  assert.equal(f.state().phase,'shield');assert.deepEqual(f.state().currentMatch.hp,{left:100,right:1});
  check();assert.equal(f.state().shield.side,'right');
  f.advance(8000);assert.equal(f.state().phase,'ko');check();
  f.advance(3000);assert.equal(f.state().phase,'champion');check();
});

test('gift delivery cannot tick a deadline, advance a bracket, choose a portrait or create a winner', t => {
  const f=fixture();t.after(()=>f.game.close());f.start(4);f.advance(3000);f.vote('left');
  f.advance(f.state().currentMatch.remainingMs,false);
  const before=f.state();assert.equal(before.phase,'fighting');f.lookups.length=0;
  f.gift('at-deadline','5269',10000);
  assert.deepEqual(withoutBar(f.state()),withoutBar(before));assert.deepEqual(f.lookups,[]);
  f.game.tick();assert.equal(f.state().phase,'ko');
  f.advance(3000,false);const ko=f.state();f.lookups.length=0;
  f.gift('at-ko-end','5269',10000);
  assert.deepEqual(withoutBar(f.state()),withoutBar(ko));assert.deepEqual(f.lookups,[]);
  f.game.tick();assert.equal(f.state().phase,'countdown');assert.equal(f.state().matchIndex,1);
  assert.deepEqual(f.state().giftBar,emptyBar());
});

test('chat votes still own combos, shields and champion; arbitrarily large opposing gifts cannot alter the outcome', t => {
  t.mock.method(Math,'random',()=>0.7);
  const plain=fixture(), gifted=fixture();t.after(()=>{plain.game.close();gifted.game.close();});
  for(const f of [plain,gifted]){f.start();f.advance(3000);}
  gifted.gift('huge-opposition','5269',1000000);
  for(let i=0;i<4;i++)for(const f of [plain,gifted])assert.equal(f.vote('left',`v_${i}`,`vote-${i}`).amount,1);
  for(const f of [plain,gifted]){
    assert.equal(f.vote('left','v_0','repeat-voter').duplicate,true);
    assert.equal(f.vote('left','v_4','fifth-vote').amount,5);
  }
  assert.deepEqual(withoutBar(gifted.state()),withoutBar(plain.state()));
  for(const f of [plain,gifted])f.finish();
  assert.deepEqual(withoutBar(gifted.state()),withoutBar(plain.state()));
  assert.equal(gifted.state().lastKO.reason,'timeout');
  assert.equal(gifted.state().champion.username,gifted.state().currentMatch.left.username);
  for(const f of [plain,gifted])f.advance(3000);
  assert.equal(gifted.state().phase,'champion');assert.deepEqual(gifted.state().champion,plain.state().champion);
});

test('gift-only support leaves an idle match a championless double elimination', t => {
  const f=fixture();t.after(()=>f.game.close());f.start();f.advance(3000);
  f.gift('no-chat-left','5655',1000000);f.gift('no-chat-right','5269',10000);f.finish();
  assert.deepEqual(f.state().currentMatch.hp,{left:100,right:100});
  assert.deepEqual(f.state().currentMatch.points,{left:0,right:0});
  assert.equal(f.state().lastKO.reason,'inactive-draw');assert.equal(f.state().champion,null);
  assert.equal(f.state().lastKO.winner,null);assert.equal(f.state().eliminated.length,2);
});

test('invalid coin arithmetic leaves receipts usable; accepted replays learn aliases even when totals are full', t => {
  const f=fixture({getGiftCoins:()=>0});t.after(()=>f.game.close());
  for(const coins of [-1,1.5,Infinity,Number.MAX_SAFE_INTEGER+1]){
    assert.equal(f.gift('invalid-price','5655',1,{diamondCount:coins}).ok,false);
  }
  assert.equal(f.gift('invalid-price','5655',1,{diamondCount:1}).amount,1);
  assert.equal(f.gift('overflow','5655',2,{diamondCount:Number.MAX_SAFE_INTEGER}).ok,false);
  assert.equal(f.gift('overflow','5655',1,{diamondCount:Number.MAX_SAFE_INTEGER-1}).amount,Number.MAX_SAFE_INTEGER-1);
  assert.equal(f.gift('wrapper-a','5655',1,{msgId:'invalid-price',diamondCount:1}).duplicate,true);
  f.game.reset();
  assert.equal(f.gift('wrapper-a','5655',1,{diamondCount:1}).duplicate,true);
  assert.deepEqual(f.state().giftBar,emptyBar());
  assert.equal(f.gift('new-after-overflow','5655',1,{diamondCount:2}).amount,2);
});

const themes=snapshot=>({holidayMode:snapshot.holidayMode,loveMode:snapshot.loveMode,askMode:snapshot.askMode});

test('Normal, Yılbaşı, Love and Aşk are mutually exclusive constructor/configure modes', t => {
  const f=fixture();t.after(()=>f.game.close());
  assert.deepEqual(themes(f.state()),{holidayMode:false,loveMode:false,askMode:false});
  for(const name of ['holidayMode','loveMode','askMode','loveMode','holidayMode','askMode']){
    assert.equal(f.game.configure({[name]:true}).ok,true);
    const expected={holidayMode:false,loveMode:false,askMode:false,[name]:true};
    assert.deepEqual(themes(f.state()),expected);
    const restored=fixture(themes(f.state()));restored.game.close();assert.deepEqual(themes(restored.state()),expected);
  }
  const prior=f.state();
  for(const settings of [{askMode:'true'},{askMode:null},{askMode:1},{askMode:true,loveMode:true},
    {askMode:true,holidayMode:true},{holidayMode:true,loveMode:true}]){
    assert.equal(f.game.configure(settings).ok,false);assert.deepEqual(f.state(),prior);
  }
  assert.equal(f.game.configure({askMode:false}).ok,true);
  assert.deepEqual(themes(f.state()),{holidayMode:false,loveMode:false,askMode:false});
  for(const settings of [{askMode:1},{askMode:true,loveMode:true},{askMode:true,holidayMode:true}])
    assert.throws(()=>fixture(settings),/Turnuva ayarı geçersiz/);
});

test('unrelated settings/reset preserve Aşk; the existing Love and holiday final styles remain unchanged', t => {
  for(const mode of ['askMode','loveMode','holidayMode']){
    const f=fixture({[mode]:true});t.after(()=>f.game.close());
    assert.equal(f.game.configure({matchSeconds:6,chatJoinOpen:false}).ok,true);
    assert.equal(f.state()[mode],true);f.start();f.advance(3000);f.vote('left');f.finish();
    assert.equal(f.state()[mode],true);
    if(mode==='loveMode')assert.equal(f.state().lastKO.style,'heart');
    if(mode==='holidayMode')assert.equal(f.state().lastKO.style,'santa');
    f.game.reset();assert.equal(f.state()[mode],true);
  }
  assert.doesNotMatch(tournamentRules.shield,/hediyeler hasar/);
  assert.match(tournamentRules.gifts,/coin/);
});
