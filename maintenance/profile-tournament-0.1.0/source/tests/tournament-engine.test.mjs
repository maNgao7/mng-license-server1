import test from 'node:test';
import assert from 'node:assert/strict';
import { createLauncherServer } from '../src/server.mjs';
import { createTournamentController, joinProfileFor } from '../src/tournament.mjs';

function fixture(options = {}) {
  let time = 10_000;
  let receive;
  const game = createTournamentController({
    channel: 'host', now: () => time,
    subscribe(listener) { receive = listener; return () => { receive = null; }; },
    getGiftCoins: id => ['5655', '5269'].includes(id) ? 1 : 0,
    ...options,
  });
  const room = { source: 'live', channel: 'host', roomId: '321' };
  const send = (type, event, metadata = room) => receive(type, event, metadata);
  const fill = () => {
    for (let i = game.snapshot().entrants.length; i < game.snapshot().capacity; i++)
      assert.equal(game.addManual({ username: 'entrant_' + i }).ok, true);
    assert.equal(game.snapshot().phase, game.snapshot().autoStart ? 'countdown' : 'lobby');
  };
  const advance = (ms, tick = true) => { time += ms; if (tick) game.tick(); };
  const finish = (tick = true) => advance(game.snapshot().currentMatch.countdownRemainingMs + game.snapshot().currentMatch.remainingMs, tick);
  const chat = (msgId, username, comment) => send('chat', { common: { msgId }, user: { uniqueId: username }, comment });
  function voteMany(side, count, prefix = side) {
    let result;
    for (let index = 0; index < count; index++) {
      const id = `${prefix}-${index}`;
      result = chat(id, id.replaceAll('-', '_'), side === 'left' ? '1' : '2');
      assert.equal(result.ok, true);
    }
    return result;
  }
  return {
    game, send, fill, advance, finish, state: game.snapshot,
    start() { fill(); advance(3000); },
    chat, voteMany,
    gift: (eventId, giftId, repeatCount) => send('gift', { eventId, giftId, repeatCount }),
  };
}

const emptyGiftBar = () => ({ left: 0, right: 0, hp: { left: 100, right: 100 } });

test('join parser and subscription agree on chat variants; accepted entrants warm HD once', () => {
  const calls = [];
  let hd = false;
  const f = fixture({ getProfile(name, options) {
    calls.push([name, options]);
    if (hd) return { username: name, avatarUrl: '/hd', avatarWidth: 1024 };
  } });
  for (const comment of ['katıl', 'KATIL', 'ＫＡＴＩＬ', 'Katİl!', 'ben de katılıyorum 💛', 'katilin']) {
    const event = { comment, user: { unique_id: '@Ada', nickname: 'Ada', avatarUrl: '/first' } };
    assert.equal(joinProfileFor(event).username, 'ada');
    assert.equal(f.send('comment', event).ok, true);
  }
  for (const comment of ['katılmıyorum', 'katılmadım', 'dikkatil', '1'])
    assert.equal(joinProfileFor({ username: 'ada', comment }), null);
  assert.equal(f.state().entrants.length, 1);
  assert.equal(f.state().entrants[0].profile.avatarUrl, '/first');
  assert.deepEqual(calls, [['ada', { forceRefresh: true, visiblePortrait: true, entrantPortrait: true }]]);
  hd = true;
  assert.equal(f.game.refreshProfiles(), true);
  assert.equal(f.state().entrants[0].profile.avatarWidth, 1024);
  assert.equal(f.state().entrants[0].profile.nickname, 'Ada');
  for (let i = 1; i < 16; i++) assert.equal(f.chat('join-' + i, 'p' + i, 'katıl').ok, true);
  assert.equal(f.state().phase, 'countdown');
  assert.equal(new Set(f.state().rounds[0].matches.flatMap(m => [m.left.username, m.right.username])).size, 16);
});

test('LIVE avatar variants outrank thumbnails while a ready cache original can replace them', () => {
  const originals = new Map();
  const f = fixture({ getProfile: name => originals.get(name) });
  const event = {
    comment: 'katıl', user: { uniqueId: 'ada', avatarUrl: '/thumb', avatarWidth: 100 },
    avatar_larger: { url_list: ['invalid', '/live-large'] }, avatarMedium: '/medium',
  };
  assert.deepEqual(joinProfileFor(event), {
    username: 'ada', nickname: 'ada', avatarUrl: '/live-large', avatarWidth: 0,
  });
  const medium = { ...event, avatar_larger: null, avatarMedium: { urlList: ['/medium'], width: 300 } };
  assert.equal(joinProfileFor(medium).avatarUrl, '/medium');
  assert.equal(joinProfileFor(medium).avatarWidth, 300);
  originals.set('ada', { avatarUrl: '/cache-thumb', avatarWidth: 150 });
  assert.equal(f.send('chat', event).ok, true);
  assert.equal(f.state().entrants[0].profile.avatarUrl, '/live-large');
  assert.equal(f.game.refreshProfiles(), false);
  originals.set('ada', { avatarUrl: '/api/portrait?username=ada&v=0', avatarWidth: 0 });
  assert.equal(f.game.refreshProfiles(), false);
  originals.set('ada', { avatarUrl: '/cache-hd', avatarWidth: 1080 });
  originals.set('bea', { avatarUrl: '/ready-original', avatarWidth: 512 });
  assert.equal(f.game.refreshProfiles(), true);
  assert.equal(f.state().entrants[0].profile.avatarUrl, '/cache-hd');
  originals.set('ada', { avatarUrl: '/another-thumb', avatarWidth: 100 });
  assert.equal(f.game.refreshProfiles(), true);
  assert.equal(f.state().entrants[0].profile.avatarUrl, '/cache-hd');
  assert.equal(f.state().entrants[0].profile.avatarFallbackUrl, '/another-thumb');
  assert.equal(f.send('chat', { ...event, user: { uniqueId: 'bea' } }).ok, true);
  assert.equal(f.state().entrants[1].profile.avatarUrl, '/ready-original');
});

test('KATIL works with nested SDK text and userInfo even when legacy fields are empty', () => {
  const f = fixture();
  const event = { content: '', comment: { text: 'KAT\u200bİL' }, user: {},
    userInfo: { user: { uniqueId: 'nested', nickname: 'Nested', avatarUrl: '/portrait' } }, id: 'viewer-id' };
  assert.equal(f.send('chat', event).ok, true);
  assert.equal(f.state().entrants[0].profile.username, 'nested');
  assert.equal(f.state().entrants[0].profile.avatarUrl, '/portrait');
  assert.equal(f.send('chat', { ...event, userInfo: { user: { uniqueId: 'second' } } }).ok, true);
  assert.equal(f.state().entrants.length, 2);
  assert.equal(f.send('chat', { ...event, user: { uniqueId: 'conflicting' } }).ok, false);
  const packet = { comment:'Katıl', user:{uniqueId:'third'}, msgId:'stable-message' };
  assert.equal(f.send('chat', packet).ok, true);
  assert.equal(f.send('chat', packet).duplicate, true);
});

test('join accepts wrapped LIVE text and message aliases without waiting for a portrait', () => {
  let portraitCalls = 0;
  const f = fixture({ getProfile: () => {
    portraitCalls++;
    return new Promise(() => {});
  } });
  const event = {
    eventID: 'wrapped-join',
    data: { comment: { value: 'KAT\u200bİL' } },
    userInfo: { user: { unique_id: 'wrapped_viewer', nickname: 'Wrapped' } },
  };
  assert.equal(f.send('chat', event).ok, true);
  assert.equal(f.state().entrants[0].profile.username, 'wrapped_viewer');
  assert.equal(portraitCalls, 1);
});

test('portrait warming reserves selection priority for the active pair and visible priority for the following pair', () => {
  const calls = [];
  const f = fixture({ capacity: 8, getProfile: (name, options) => { calls.push([name, options]); } });
  const active = { forceRefresh: true, selectedPortrait: true, visiblePortrait: true, matchPortrait: true };
  const waiting = { forceRefresh: true, visiblePortrait: true, nextMatchPortrait: true };
  function assertWarmed(index) {
    const round = f.state().rounds[0];
    const names = ({ left, right }) => [left.username, right.username];
    assert.deepEqual(calls.splice(0), [
      ...names(round.matches[index]).map(name => [name, active]),
      ...names(round.matches[index + 1]).map(name => [name, waiting]),
    ]);
  }
  f.fill();
  assert.deepEqual(calls.splice(0, 8).map(([, options]) => options),
    Array(8).fill({ forceRefresh: true, visiblePortrait: true, entrantPortrait: true }));
  assertWarmed(0);
  f.finish();
  f.advance(3000);
  assertWarmed(1);
});

test('gifts affect only independent bars, never tick match boundaries, and each match starts at 100 HP', () => {
  const f = fixture();
  f.fill();
  for (let second = 3; second >= 1; second--) {
    assert.equal(f.state().currentMatch.countdownRemainingMs, second * 1000);
    assert.equal(f.state().currentMatch.remainingMs, 15_000);
    assert.equal(f.chat('early-' + second, 'viewer', '1').ok, false);
    assert.equal(f.gift('early-gift-' + second, '5655', 1).ok, true);
    assert.deepEqual(f.state().currentMatch.hp, { left: 100, right: 100 });
    assert.deepEqual(f.state().giftBar.hp, { left: 100, right: 100 });
    f.advance(1000, false);
  }
  assert.equal(f.gift('at-opening', '5269', 10).ok, true);
  assert.equal(f.state().phase, 'countdown');
  assert.deepEqual(f.state().giftBar.hp, { left: 100, right: 100 });
  f.advance(0);
  assert.equal(f.state().phase, 'fighting');
  assert.deepEqual(f.state().currentMatch.hp, { left: 100, right: 100 });
  assert.deepEqual(f.state().giftBar.hp, { left: 90, right: 97 });
  assert.equal(f.chat('early-1', 'viewer', '1').duplicate, true);
  assert.equal(f.gift('early-gift-1', '5655', 1).duplicate, true);
  assert.equal(f.chat('vote', '@Viewer', ' 1 ').amount, 1);
  assert.equal(f.chat('switch', 'VIEWER', '2').duplicate, true);
  assert.equal(f.gift('gift', '5269', 4).ok, true);
  assert.deepEqual(f.state().currentMatch.hp, { left: 100, right: 99 });
  assert.deepEqual(f.state().giftBar.hp, { left: 86, right: 97 });
  assert.deepEqual(f.state().currentMatch.points, { left: 1, right: 0 });
  f.finish(false);
  assert.equal(f.gift('at-timeout', '5269', 100).ok, true);
  assert.equal(f.state().phase, 'fighting');
  assert.equal(f.state().currentMatch.winner, null);
  f.advance(0);
  assert.equal(f.state().phase, 'ko');
  assert.equal(f.state().lastKO.reason, 'timeout');
  assert.deepEqual(f.state().lastKO.winner, f.state().currentMatch.left);
  assert.deepEqual(f.state().currentMatch.hp, { left: 100, right: 99 });
  assert.deepEqual(f.state().giftBar.hp, { left: 0, right: 97 });
  assert.equal(f.state().lastKO.until - f.state().lastKO.at, 3000);
  f.advance(3000, false);
  assert.equal(f.gift('at-ko-end', '5655', 5).ok, true);
  assert.equal(f.state().phase, 'ko');
  assert.equal(f.state().matchIndex, 0);
  f.advance(0);
  assert.equal(f.state().matchIndex, 1);
  assert.equal(f.state().currentMatch.countdownRemainingMs, 3000);
  assert.equal(f.state().currentMatch.remainingMs, 15_000);
  assert.deepEqual(f.state().currentMatch.hp, { left: 100, right: 100 });
  assert.deepEqual(f.state().currentMatch.points, { left: 0, right: 0 });
  assert.deepEqual(f.state().giftBar, emptyGiftBar());
  f.advance(3000);
  assert.equal(f.gift('at-timeout', '5269', 100).duplicate, true);
  assert.deepEqual(f.state().currentMatch.hp, { left: 100, right: 100 });
  assert.equal(f.chat('vote', 'viewer', '1').duplicate, true);
  assert.equal(f.chat('switch', 'viewer', '2').duplicate, true);
  assert.equal(f.chat('next-vote', 'viewer', '2').ok, true);
  assert.deepEqual(f.state().currentMatch.points, { left: 0, right: 1 });
  assert.deepEqual(f.state().giftBar, emptyGiftBar());
});

test('configured gift IDs credit coins and independent opposing HP through gift-only rain updates', () => {
  const changes = [];
  const f = fixture({ getGiftConfig: () => ({ roseGiftIds: ['5269'], tiktokGiftIds: ['5655'] }),
    getGiftCoins: id => id === '5655' ? 150 : 1,
    onChange: (snapshot, metadata) => changes.push({ snapshot, metadata }),
  });
  assert.deepEqual(f.state().giftBar, emptyGiftBar());
  assert.equal(f.gift('unsupported', '9999', 100).ok, false);
  assert.deepEqual(f.gift('below', '5269', 49), { ok: true, side: 'left', amount: 49, units: 49, coins: 1 });
  assert.deepEqual(changes.shift(), { snapshot: f.state(), metadata: { giftOnly: true } });
  assert.equal(f.state().revision, 0);
  assert.equal(f.state().giftBar.activity.rainUnits, 0);
  f.start();
  const before = f.state();
  assert.deepEqual(changes.at(-1).metadata, { giftOnly: false });
  changes.length = 0;
  assert.equal(f.gift('batch', '5269', 50).ok, true);
  const batch = f.state().giftBar.activity;
  assert.deepEqual(batch, { id: 2, giftId: '5269', side: 'left', amount: 50, units: 50, coins: 1, rainUnits: 50 });
  assert.equal(f.gift('batch', '5269', 50).duplicate, true);
  assert.equal(changes.length, 1);
  assert.deepEqual(changes[0].metadata, { giftOnly: true });
  assert.deepEqual(changes[0].snapshot.currentMatch.hp, { left: 100, right: 100 });
  assert.deepEqual(changes[0].snapshot.giftBar.hp, { left: 100, right: 50 });
  assert.deepEqual(f.state().giftBar.activity, batch);
  assert.equal(f.gift('valuable', '5655', 1).ok, true);
  const after = f.state();
  assert.deepEqual(after.giftBar, { left: 50, right: 150, hp: { left: 0, right: 50 },
    activity: { id: 3, giftId: '5655', side: 'right', amount: 150, units: 1, coins: 150, rainUnits: 1 } });
  assert.deepEqual(after, { ...before, giftBar: after.giftBar, giftImpact: after.giftImpact });
  after.giftBar.left = 999;
  after.giftBar.activity.amount = 999;
  after.giftBar.hp.left = 99;
  assert.equal(f.state().giftBar.left, 50);
  assert.equal(f.state().giftBar.activity.amount, 150);
  assert.equal(f.state().giftBar.hp.left, 0);
  f.game.close();
});

test('a streak started during countdown queues bar damage until fight starts and never damages profiles', () => {
  const f = fixture();
  const streak = (repeatCount, repeatEnd = false) => f.send('gift', {
    eventId: repeatEnd ? 'series-end' : 'series-' + repeatCount, streakId: 'series',
    username: 'viewer', giftId: '5655', giftType: 1, repeatCount, repeatEnd,
  });
  f.fill();
  assert.equal(streak(49).amount, 49);
  assert.deepEqual(f.state().currentMatch.hp, { left: 100, right: 100 });
  assert.deepEqual(f.state().giftBar.hp, { left: 100, right: 100 });
  f.advance(3000);
  assert.equal(f.state().phase, 'fighting');
  assert.deepEqual(f.state().giftBar.hp, { left: 100, right: 51 });
  assert.equal(streak(49).duplicate, true);
  assert.equal(streak(50).amount, 1);
  assert.equal(f.state().giftBar.activity.rainUnits, 50);
  assert.deepEqual(f.state().currentMatch.hp, { left: 100, right: 100 });
  assert.deepEqual(f.state().giftBar.hp, { left: 100, right: 50 });
  streak(51);
  assert.equal(f.state().giftBar.activity.rainUnits, 0);
  streak(100);
  assert.equal(f.state().giftBar.activity.rainUnits, 100);
  assert.equal(f.state().giftBar.left, 100);
  assert.equal(streak(100, true).duplicate, true);
  assert.deepEqual(f.state().currentMatch.hp, { left: 100, right: 100 });
  assert.deepEqual(f.state().giftBar.hp, { left: 100, right: 0 });
  assert.deepEqual(f.state().currentMatch.points, { left: 0, right: 0 });
  f.game.close();
});

test('gifts route by ID with anonymous side contacts and no profile lookups, healing or vote changes', () => {
  const lookups = [];
  const f = fixture({ getProfile: name => { lookups.push(name); } });
  f.start();
  f.chat('prior-vote', 'spectator', '2');
  const before = f.state();
  const { left, right } = before.currentMatch;
  lookups.length = 0;
  for (const [index, username] of [left.username, right.username, 'spectator', undefined].entries()) {
    assert.equal(f.send('gift', {
      eventId: 'side-gift-' + index, giftId: '5655', repeatCount: 1,
      user: { uniqueId: username, avatarUrl: '/gift-avatar.png' }, comment: 'katıl',
    }).ok, true);
    assert.deepEqual(f.state().giftBar.activity, { id: index + 1, side: 'left', giftId: '5655', amount: 1, units: 1, coins: 1, rainUnits: 0 });
  }
  assert.deepEqual(lookups, []);
  const after = f.state();
  assert.equal(after.giftBar.left, 4);
  assert.deepEqual(after, { ...before, giftBar: after.giftBar, giftImpact: after.giftImpact });
  assert.deepEqual(after.giftBar.hp, { left: 100, right: 96 });
});

test('protobuf Long gift and message IDs, fallback details and shared deltas credit independent bars once', () => {
  const f = fixture();
  f.start();
  const long = value => ({ low: Number(BigInt(value) & 0xffffffffn) | 0, high: Number(BigInt(value) >> 32n) | 0, unsigned: true });
  const event = { msgId: long('7700000000000000001'), giftId: long(5655), repeatCount: long(3) };
  assert.equal(f.send('gift', event).ok, true);
  assert.equal(f.send('gift', { msgId: '7700000000000000001', giftId: '5655', repeatCount: 3 }).duplicate, true);
  assert.deepEqual(f.state().currentMatch.hp, { left: 100, right: 100 });
  assert.deepEqual(f.state().giftBar.hp, { left: 100, right: 97 });
  assert.equal(f.send('gift', { eventId: 'fallback', giftId: {}, giftDetails: { id: 5269 }, repeatCount: 2 }).ok, true);
  for (let i = 0; i < 2; i++) assert.equal(f.send('gift', {
    eventId: 'delta-' + i, giftId: '5655', giftType: 1, repeatCount: 1,
  }, { isDelta: true }).ok, true);
  assert.deepEqual(f.state().currentMatch.hp, { left: 100, right: 100 });
  assert.deepEqual(f.state().giftBar.hp, { left: 98, right: 95 });
  assert.deepEqual(f.state().giftBar.left, 5);
  assert.deepEqual(f.state().currentMatch.points, { left: 0, right: 0 });
});

test('only a join message or manual selection creates a seat', () => {
  const f = fixture({autoStart:false});
  for (const [type,event] of [
    ['gift',{eventId:'gift-before-start',giftId:'5269',username:'gifter',repeatCount:35}],
    ['like',{username:'liker'}], ['follow',{username:'follower'}],
    ['chat',{username:'voter',comment:'2',eventId:'vote-before-start'}],
  ]) f.send(type,event);
  assert.deepEqual(f.state().entrants,[]);
  assert.equal(f.state().giftBar.right, 35);
  assert.equal(f.chat('join-explicit','first_player','katıl').ok,true);
  assert.equal(f.game.addManual({username:'second_player'}).ok,true);
  assert.deepEqual(f.state().entrants.map(row=>row.profile.username),['first_player','second_player']);
});

test('a vote at the opening boundary publishes the fight and first impact in order', () => {
  const changes = [];
  const f = fixture({ capacity: 4, onChange: state => changes.push(state) });
  f.fill();
  changes.length = 0;
  f.advance(3000, false);
  assert.equal(f.chat('opening', 'opening_voter', '1').kind, 'damage');
  assert.deepEqual(changes.map(state => state.phase), ['fighting', 'fighting']);
  assert.equal(changes[0].currentMatch.impact, null);
  assert.deepEqual(changes[0].currentMatch.points, { left: 0, right: 0 });
  const hit = changes[1];
  assert.equal(hit.currentMatch.impact.id, hit.revision);
  assert.equal(hit.currentMatch.impact.amount, 1);
  assert.deepEqual(hit.currentMatch.hp, { left: 100, right: 99 });
  assert.deepEqual(hit.currentMatch.points, { left: 1, right: 0 });
});

test('the fifth consecutive unique chat vote and every continuing vote deal five damage without a timeout', () => {
  const f = fixture();
  f.start();
  for (let index = 1; index <= 4; index++) {
    assert.equal(f.chat(`series-${index}`, `viewer_${index}`, '1').amount, 1);
  }
  f.advance(3500);
  assert.equal(f.gift('left-before-combo', '5655', 3).amount, 3);
  assert.equal(f.gift('right-before-combo', '5269', 2).amount, 2);
  assert.equal(f.state().currentMatch.combo.left.count, 4);
  assert.equal(f.state().currentMatch.combo.left.active, false);
  assert.equal(f.state().currentMatch.combo.right.count, 0);
  assert.equal(f.chat('series-5', 'viewer_5', '1').amount, 5);
  assert.equal(f.state().currentMatch.impact.kind, 'combo');
  assert.equal(f.state().currentMatch.impact.bonusDamage, 4);
  assert.deepEqual(f.state().currentMatch.combo.left, { count: 5, active: true, remainingMs: 0, bonus: 5, damage: 5 });
  assert.equal(f.chat('series-repeat', 'viewer_1', '2').duplicate, true);

  f.advance(4000);
  assert.equal(f.gift('left-during-combo', '5655', 1).amount, 1);
  assert.equal(f.gift('right-during-combo', '5269', 1).amount, 1);
  assert.equal(f.state().currentMatch.combo.left.count, 5);
  assert.equal(f.chat('series-6', 'viewer_6', '1').amount, 5);
  assert.equal(f.state().currentMatch.combo.left.count, 6);
  assert.deepEqual(f.state().currentMatch.points, { left: 6, right: 0 });
  assert.deepEqual(f.state().currentMatch.hp, { left: 100, right: 86 });
  assert.deepEqual(f.state().giftBar.hp, { left: 97, right: 96 });

  assert.equal(f.chat('opposing-vote', 'viewer_7', '2').amount, 1);
  assert.equal(f.state().currentMatch.combo.left.count, 0);
  assert.equal(f.state().currentMatch.combo.left.active, false);
  assert.equal(f.state().currentMatch.combo.right.count, 1);
  assert.equal(f.chat('new-series', 'viewer_8', '1').amount, 1);
  assert.equal(f.state().currentMatch.combo.right.count, 0);
  assert.equal(f.state().currentMatch.combo.left.count, 1);
  f.finish();
  f.advance(3000);
  assert.equal(f.state().phase, 'countdown');
  assert.equal(f.state().currentMatch.combo.left.count, 0);
  assert.equal(f.state().currentMatch.combo.right.count, 0);
});

test('SDK cumulative groups, legacy fields, owner deltas and wrapper aliases count new units once', () => {
  const f = fixture();
  f.start();
  const sdk = (id, count, overrides = {}) => f.send('gift', {
    common: { msgId: id, roomId: '321' }, giftId: 5655, user: { id: '1111', uniqueId: 'donor' },
    giftDetails: { giftType: 1 }, groupId: 'combo', repeatCount: count, repeatEnd: false, ...overrides,
  });
  assert.equal(sdk('a', 2).amount, 2);
  assert.equal(sdk('a', 5).amount, 3);
  assert.equal(sdk('new-final', 5, { repeatEnd: true, user: { id: '1111', uniqueId: 'changed_name' } }).duplicate, true);
  assert.equal(sdk('older', 3).duplicate, true);
  assert.equal(sdk('other', 3, { user: { id: '2222', uniqueId: 'donor' } }).amount, 3);
  assert.equal(f.send('gift', { group_id: 'legacy', gift: { gift_id: 5655, gift_type: 1, repeat_count: 2, repeat_end: 1 } }).amount, 2);
  for (const id of ['noncombo1', 'noncombo2'])
    assert.equal(sdk(id, 1, { giftDetails: { giftType: 0 } }).ok, true);
  for (const eventId of ['delta1', 'delta2', 'delta2']) {
    const result = sdk('shared-original', 2, { eventId, isDelta: true });
    assert.ok(result.ok || result.duplicate);
  }
  const packet = { gift_id: '5269', common: { msg_id: 'original' }, eventId: 'wrapper', repeat_count: 2 };
  assert.equal(f.send('gift', packet).ok, true);
  assert.equal(f.send('gift', { ...packet, eventId: 'replacement' }).duplicate, true);
  assert.equal(f.gift('replacement', '5269', 2).duplicate, true);
  assert.equal(f.gift(undefined, '5655', 3).ok, false);
  assert.equal(f.state().giftBar.left, 16);
  assert.equal(f.state().giftBar.right, 2);
  assert.deepEqual(f.state().currentMatch.hp, { left: 100, right: 100 });
  assert.deepEqual(f.state().giftBar.hp, { left: 98, right: 84 });
  f.finish();
  f.advance(3000);
  f.advance(3000);
  assert.deepEqual(f.state().giftBar, emptyGiftBar());
  assert.equal(sdk('belated', 8).amount, 3);
  assert.equal(f.state().giftBar.left, 3);
  assert.deepEqual(f.state().currentMatch.hp, { left: 100, right: 100 });
  assert.deepEqual(f.state().giftBar.hp, { left: 100, right: 97 });
  assert.deepEqual(f.state().currentMatch.points, { left: 0, right: 0 });
});

test('the shield gates chat damage while both gift sides remain independent until the chat-only knockout', () => {
  const f = fixture({ matchSeconds: 30 });
  f.start();
  assert.equal(f.voteMany('left', 23).kind, 'shield');
  assert.equal(f.chat('blocked', 'alice', '1').ok, false);
  assert.equal(f.chat('allowed', 'alice', '2').kind, 'damage');
  assert.equal(f.chat('again', 'alice', '2').duplicate, true);
  const before = f.state();
  assert.deepEqual(before.currentMatch.hp, { left: 99, right: 1 });
  assert.deepEqual(before.currentMatch.points, { left: 23, right: 1 });
  assert.equal(before.currentMatch.combo.right.count, 1);
  assert.equal(before.shield.remainingMs, 8000);
  assert.equal(f.gift('gift-into-shield', '5655', 100).amount, 100);
  assert.deepEqual(f.state(), { ...before, giftBar: f.state().giftBar, giftImpact: f.state().giftImpact });
  assert.equal(f.gift('gift-to-shielded-side', '5269', 100).amount, 100);
  const counter = f.state();
  assert.deepEqual(counter, { ...before, giftBar: counter.giftBar, giftImpact: counter.giftImpact });
  assert.equal(counter.giftBar.left, 100); assert.equal(counter.giftBar.right, 100);
  assert.deepEqual(counter.giftBar.hp, { left: 0, right: 0 });

  f.advance(8000, false);
  assert.equal(f.gift('at-shield-expiry', '5269', 1).ok, true);
  assert.equal(f.state().phase, 'shield');
  assert.deepEqual(f.state().currentMatch.hp, before.currentMatch.hp);
  f.advance(0);
  const result = f.state();
  assert.equal(result.phase, 'ko');
  assert.equal(result.lastKO.reason, 'knockout');
  assert.deepEqual(result.currentMatch.hp, { left: 99, right: 0 });
  assert.deepEqual(result.currentMatch.points, before.currentMatch.points);
  assert.equal(result.currentMatch.impact, null);
  assert.deepEqual(result.lastKO.winner, result.currentMatch.left);
});

test('each profile can still raise its own shield while the opposite shield is active', t => {
  const f = fixture({ matchSeconds: 30 });
  t.after(() => f.game.close());
  f.start();
  f.voteMany('right', 23);
  assert.equal(f.state().phase, 'shield');
  assert.equal(f.state().shield.side, 'left');
  assert.deepEqual(f.state().currentMatch.hp, { left: 1, right: 100 });

  const result = f.voteMany('left', 23);
  assert.equal(result.kind, 'shield');
  assert.equal(f.state().phase, 'shield');
  assert.equal(f.state().shield.side, 'right');
  assert.deepEqual(f.state().currentMatch.hp, { left: 1, right: 1 });
});

test('the shield starts at exactly one HP and vote portraits leave both entrants in place', () => {
  const f = fixture({ capacity: 4 });
  f.start();
  const { left, right } = f.state().currentMatch;
  f.send('chat', { eventId: 'vote', username: 'viewer', avatarUrl: '/viewer.png', comment: '2' });
  const vote = f.state().currentMatch.impact;
  assert.equal(vote.attacker, 'right');
  assert.equal(vote.voter.avatarUrl, '/viewer.png');
  assert.deepEqual([f.state().currentMatch.left, f.state().currentMatch.right], [left, right]);
  assert.deepEqual(f.voteMany('left', 23), { ok: true, kind: 'shield', side: 'right', amount: 5 });
  assert.equal(f.state().currentMatch.hp.right, 1);
  assert.equal(f.state().shield.remainingMs, 8000);
  assert.deepEqual(f.state().currentMatch.points, { left: 23, right: 1 });
});

test('the match deadline ends a one-HP shield and decides from final HP', () => {
  const f = fixture({ matchSeconds: 5 });
  f.start();
  f.advance(4500);
  assert.equal(f.voteMany('right', 23).kind, 'shield');
  assert.equal(f.state().shield.until, f.state().currentMatch.endsAt);
  assert.equal(f.state().shield.remainingMs, 500);
  f.advance(499);
  assert.equal(f.state().shield.remainingMs, 1);
  assert.equal(f.chat('blocked', 'opposition', '2').ok, false);
  assert.equal(f.gift('gift', '5269', 100).ok, true);
  f.advance(1);
  const state = f.state();
  assert.equal(state.phase, 'ko');
  assert.equal(state.shield, null);
  assert.equal(state.currentMatch.remainingMs, 0);
  assert.equal(state.lastKO.reason, 'timeout');
  assert.equal(state.lastKO.at, state.currentMatch.endsAt);
  assert.deepEqual(state.currentMatch.hp, { left: 1, right: 100 });
  assert.deepEqual(state.currentMatch.points, { left: 0, right: 23 });
  assert.deepEqual(state.lastKO.winner, state.currentMatch.right);
  assert.equal(state.eliminated.length, 1);
  assert.deepEqual(state.giftBar.hp, { left: 0, right: 100 });
  assert.equal(state.giftBar.right, 100);
});

test('a late tick applies an earlier shield knockout but gives a simultaneous deadline to the match clock', () => {
  for (const matchSeconds of [8, 9]) {
    const f = fixture({ matchSeconds });
    f.start();
    assert.equal(f.voteMany('right', 23).kind, 'shield');
    f.advance(16_000);
    assert.equal(f.state().phase, 'ko');
    assert.equal(f.state().lastKO.reason, matchSeconds === 8 ? 'timeout' : 'knockout');
    assert.equal(f.state().currentMatch.hp.left, matchSeconds === 8 ? 1 : 0);
  }
});

test('HP leads the decision and equal HP uses points before a draw tiebreak', () => {
  for (const leftStreak of [6, 5]) {
    const f = fixture();
    f.start();
    f.voteMany('right', 4, 'right-first');
    f.voteMany('left', 1, 'left-first');
    f.voteMany('right', 3, 'right-second');
    f.voteMany('left', leftStreak, 'left-streak');
    f.voteMany('right', 3, 'right-last');
    f.finish();
    const hpLead = leftStreak === 6;
    assert.deepEqual(f.state().currentMatch.hp, { left: 90, right: hpLead ? 85 : 90 });
    assert.deepEqual(f.state().currentMatch.points, { left: leftStreak + 1, right: 10 });
    assert.equal(f.state().lastKO.reason, 'timeout');
    assert.equal(f.state().lastKO.label, hpLead ? 'Can üstünlüğü' : 'Puan üstünlüğü');
    assert.deepEqual(f.state().lastKO.winner, f.state().currentMatch[hpLead ? 'left' : 'right']);
  }
});

test('an idle bracket eliminates both sides in each match and sends one championless completion', () => {
  const terminal = [];
  const f = fixture({ onChange: state => { if (state.phase === 'champion') terminal.push(state); } });
  f.fill();
  for (let i = 0; i < 8; i++) {
    assert.equal(f.state().phase, 'countdown');
    assert.equal(f.gift('idle-gift-' + i, '5269', 100).ok, true);
    f.finish();
    const result = f.state();
    assert.deepEqual(result.currentMatch.hp, { left: 100, right: 100 });
    assert.deepEqual(result.currentMatch.points, { left: 0, right: 0 });
    assert.equal(result.lastKO.reason, 'inactive-draw');
    assert.equal(result.lastKO.winner, null);
    assert.equal(result.lastKO.loser, null);
    assert.equal(result.lastKO.final, i === 7);
    assert.equal(result.lastKO.champion, null);
    assert.equal(result.champion, null);
    assert.deepEqual(result.eliminated.slice(0, 2).map(item => item.profile), [result.currentMatch.left, result.currentMatch.right]);
    assert.deepEqual(result.eliminated.slice(0, 2).map(item => item.place), [15 - i * 2, 15 - i * 2]);
    assert.equal(result.eliminated.length, (i + 1) * 2);
    assert.equal(result.matchesLeft, Math.max(0, 13 - i * 2));
    f.advance(2999);
    assert.equal(f.state().phase, 'ko');
    f.advance(1);
  }
  assert.equal(f.state().phase, 'champion');
  assert.equal(f.state().currentMatch, null);
  assert.equal(f.state().matchesLeft, 0);
  assert.deepEqual(f.state().rounds.map(r => r.matches.length), [8]);
  assert.equal(new Set(f.state().eliminated.map(item => item.profile.username)).size, 16);
  f.advance(100_000);
  assert.equal(terminal.length, 1);
});

test('equal damaged HP and equal points retain the draw fallback', () => {
  const f = fixture({ capacity: 4, matchSeconds: 5 });
  f.start();
  f.chat('left-vote', 'a', '1');
  f.chat('right-vote', 'b', '2');
  f.finish();
  const state = f.state();
  assert.deepEqual(state.currentMatch.hp, { left: 99, right: 99 });
  assert.deepEqual(state.currentMatch.points, { left: 1, right: 1 });
  assert.equal(state.lastKO.reason, 'draw-tiebreak');
  assert.equal(state.lastKO.label, 'Beraberlik kurası');
  assert.ok(state.currentMatch.winner);
  assert.equal(state.eliminated.length, 1);
});

test('a fresh round shuffles the three survivors, gives a bye, and crowns that bye after an idle match', t => {
  let random = 1 - Number.EPSILON;
  t.mock.method(Math, 'random', () => random);
  const f = fixture({ capacity: 8, matchSeconds: 5 });
  f.start();
  assert.equal(f.state().matchesLeft, 7);
  f.finish();
  assert.equal(f.state().matchesLeft, 5);
  const winners = [];
  for (let index = 1; index <= 3; index++) {
    f.advance(3000);
    assert.equal(f.state().matchIndex, index);
    f.advance(3000);
    assert.equal(f.state().phase, 'fighting');
    f.chat(`vote-${index}`, 'viewer', '1');
    f.finish();
    assert.equal(f.state().matchesLeft, 5 - index);
    winners.push(f.state().currentMatch.winner);
  }
  random = 0;
  f.advance(3000);
  const selected = f.state();
  assert.equal(selected.roundTitle, 'SON 3');
  assert.deepEqual([selected.currentMatch.left, selected.currentMatch.right], winners.slice(1));
  assert.deepEqual(selected.rounds[1].byes, winners.slice(0, 1));
  assert.equal(selected.matchesLeft, 2);
  f.finish();
  const final = f.state();
  assert.equal(final.lastKO.reason, 'inactive-draw');
  assert.equal(final.lastKO.final, true);
  assert.equal(final.currentMatch.winner, null);
  assert.deepEqual(final.champion, winners[0]);
  assert.deepEqual(final.lastKO.champion, winners[0]);
  assert.equal(final.matchesLeft, 0);
  f.advance(3000);
  assert.equal(f.state().phase, 'champion');
  assert.deepEqual(f.state().champion, winners[0]);
});

test('one room keeps receipts through reset; an independent room can reuse transport IDs', () => {
  const f = fixture();
  f.start();
  const packet = { common: { msgId: 'same', roomId: '321' }, giftId: 5655 };
  const streak = { giftId: 5269, groupId: 'across-reset', giftType: 1, repeatCount: 3 };
  assert.equal(f.send('gift', packet).ok, true);
  assert.equal(f.send('gift', streak).amount, 3);
  const lastActivityId = f.state().giftBar.activity.id;
  assert.equal(f.send('gift', { ...packet, eventId: 'alien' }, { channel: 'stranger', roomId: '321' }).ok, false);
  assert.equal(f.send('gift', packet, { channel: 'host', roomId: '777' }).ok, false);
  f.game.reset();
  assert.deepEqual(f.state().giftBar, emptyGiftBar());
  assert.equal(f.send('gift', packet).duplicate, true);
  assert.equal(f.send('gift', streak).duplicate, true);
  assert.equal(f.send('gift', { ...streak, repeatCount: 5 }).amount, 2);
  assert.deepEqual(f.state().giftBar, {
    left: 0, right: 2, hp: { left: 98, right: 100 },
    activity: { id: lastActivityId + 1, side: 'right', giftId: '5269', amount: 2, units: 2, coins: 1, rainUnits: 0 },
  });
  f.start();
  assert.deepEqual(f.state().currentMatch.points, { left: 0, right: 0 });
  const other = fixture();
  other.start();
  assert.equal(other.send('gift', { ...packet, common: { msgId: 'same', roomId: '777' } },
    { channel: 'host', roomId: '777' }).ok, true);
});

for (const capacity of [4, 8, 16, 32]) {
  test(`${capacity} players produce a complete dynamic bracket and every place exactly once`, () => {
    const f = fixture({ capacity });
    f.fill();
    assert.equal(f.state().rounds[0].matches.length, capacity / 2);
    if (capacity === 32) assert.equal(f.state().roundTitle, 'SON 32');
    for (let index = 0; index < capacity - 1; index++) {
      f.advance(3000);
      assert.equal(f.chat(`match-${index}`, 'viewer', '1').ok, true);
      f.finish();
      assert.equal(f.state().eliminated[0].place, capacity - index);
      assert.equal(f.state().matchesLeft, capacity - index - 2);
      f.advance(3000);
    }
    assert.equal(f.state().phase, 'champion');
    assert.equal(f.state().rounds.length, Math.log2(capacity));
    assert.deepEqual(f.state().rounds.map(r => r.matches.length), Array.from({ length: Math.log2(capacity) }, (_, index) => capacity / 2 ** (index + 1)));
    assert.equal(new Set([...f.state().eliminated.map(e => e.profile.username), f.state().champion.username]).size, capacity);
    assert.equal(f.game.configure({ capacity: 4 }).ok, capacity === 4);
    f.game.close();
  });
}

test('autoStart false holds a full manual/chat roster indefinitely until explicit start, including after reset', () => {
  const f = fixture({ capacity: 4, autoStart: false });
  assert.equal(f.game.start().ok, false);
  f.game.addManual({ username: 'manual' });
  for (let i = 0; i < 3; i++) assert.equal(f.chat('join-' + i, 'viewer_' + i, 'katıl').ok, true);
  f.advance(120_000);
  assert.equal(f.state().phase, 'lobby');
  assert.equal(f.state().currentMatch, null);
  assert.equal(f.chat('overflow', 'overflow', 'katıl').ok, false);
  assert.equal(f.game.start().ok, true);
  assert.equal(f.state().currentMatch.countdownRemainingMs, 3000);
  assert.equal(f.game.start().ok, false);
  f.game.reset(); f.fill(); f.advance(120_000);
  assert.equal(f.state().phase, 'lobby');
  assert.equal(f.state().autoStart, false);
  f.game.close();
});

test('two entrants can start a final manually while auto-start still waits for capacity', () => {
  const terminal = [];
  const f = fixture({ capacity: 8, onChange: state => { if (state.phase === 'champion') terminal.push(state); } });
  f.game.addManual({ username: 'first' });
  assert.equal(f.game.start().ok, false);
  f.game.addManual({ username: 'second' });
  assert.equal(f.game.configure({ matchSeconds: 5 }).ok, true);
  assert.equal(f.state().phase, 'lobby');
  assert.equal(f.game.start().ok, true);
  assert.equal(f.state().bracketCount, 2);
  assert.equal(f.state().capacity, 8);
  assert.equal(f.state().roundTitle, 'BÜYÜK FİNAL');
  assert.equal(f.state().matchesLeft, 1);
  f.advance(3000);
  f.chat('final-vote', 'viewer', '1');
  f.finish();
  const ko = f.state();
  assert.equal(f.state().eliminated[0].place, 2);
  assert.deepEqual(f.state().advancing, []);
  assert.equal(ko.phase, 'ko');
  assert.equal(ko.matchesLeft, 0);
  assert.equal(ko.lastKO.final, true);
  assert.deepEqual(ko.lastKO.champion, ko.currentMatch.left);
  assert.deepEqual(ko.champion, ko.currentMatch.winner);
  assert.equal(ko.lastKO.until - ko.lastKO.at, 3000);
  f.advance(2999);
  assert.equal(f.state().phase, 'ko');
  assert.equal(terminal.length, 0);
  f.advance(1);
  assert.equal(f.state().phase, 'champion');
  assert.equal(terminal.length, 1);
  assert.deepEqual(terminal[0].champion, ko.champion);
  assert.equal(terminal[0].currentMatch, null);
});

test('manual partial brackets use the actual roster, including byes and waiting match winners', () => {
  const f = fixture({ capacity: 16, autoStart: false, matchSeconds: 5 });
  for (let i = 0; i < 5; i++) f.game.addManual({ username: 'p' + i });
  assert.equal(f.game.start().ok, true);
  assert.equal(f.state().bracketCount, 5);
  assert.equal(f.state().roundTitle, 'SON 5');
  assert.deepEqual(f.state().rounds.map(r => [r.matches.length, r.byes.length]), [[1, 3]]);
  function play() {
    f.advance(3000);
    const { roundIndex, matchIndex } = f.state();
    assert.equal(f.chat(`vote-${roundIndex}-${matchIndex}`, 'viewer', '1').ok, true);
    f.finish();
  }
  const nextMatch = () => f.advance(3000);
  play();
  const firstWinner = f.state().currentMatch.winner;
  assert.deepEqual(f.state().advancing, [firstWinner]);
  const advancing = f.state().advancing;
  advancing[0].username = 'changed';
  assert.deepEqual(f.state().advancing, [firstWinner]);
  assert.equal(f.state().eliminated[0].place, 5);
  nextMatch();
  assert.equal(f.state().roundTitle, 'YARI FİNAL');
  assert.deepEqual(new Set(f.state().rounds[1].matches.flatMap(match => [match.left, match.right])),
    new Set([firstWinner, ...f.state().rounds[0].byes]));
  assert.deepEqual(f.state().advancing, []);
  play();
  const semifinalWinner = f.state().currentMatch.winner;
  nextMatch();
  assert.deepEqual(f.state().advancing, [semifinalWinner]);
  play();
  assert.deepEqual(f.state().advancing, [semifinalWinner, f.state().currentMatch.winner]);
  nextMatch();
  assert.deepEqual(f.state().advancing, []);
  play();
  nextMatch();
  assert.equal(f.state().phase, 'champion');
  assert.deepEqual(f.state().eliminated.map(item => item.place), [2, 3, 4, 5]);
  assert.equal(new Set([...f.state().eliminated.map(item => item.profile.username), f.state().champion.username]).size, 5);
  f.game.reset();
  assert.equal(f.state().bracketCount, 0);
  assert.deepEqual(f.state().advancing, []);
});

test('configured duration is validated and affects subsequent matches without changing an active clock', () => {
  const f = fixture({ matchSeconds: 180 });
  f.fill();
  assert.equal(f.state().currentMatch.remainingMs, 180_000);
  assert.equal(f.game.configure({ matchSeconds: 4 }).ok, false);
  assert.equal(f.game.configure({ matchSeconds: 181 }).ok, false);
  assert.equal(f.game.configure({ matchSeconds: 15.5 }).ok, false);
  assert.equal(f.state().matchSeconds, 180);
  f.advance(3000);
  assert.equal(f.game.configure({ matchSeconds: 5 }).ok, true);
  assert.equal(f.state().matchSeconds, 5);
  assert.equal(f.state().currentMatch.remainingMs, 180_000);
  f.advance(179_999);
  assert.equal(f.state().phase, 'fighting');
  assert.equal(f.state().currentMatch.remainingMs, 1);
  f.advance(1);
  assert.equal(f.state().phase, 'ko');
  f.advance(3000);
  assert.equal(f.state().currentMatch.remainingMs, 5000);
  f.game.reset();
  assert.equal(f.state().matchSeconds, 5);
});

test('the final three digits run at normal speed in both normal matches and the grand final', () => {
  for (const final of [false, true]) {
    const f = fixture({ capacity: 4, matchSeconds: 5, autoStart: !final });
    if (final) {
      f.game.addManual({ username: 'first' });
      f.game.addManual({ username: 'second' });
      f.game.start();
      f.advance(3000);
    } else f.start();
    const length = 1000;
    assert.equal(f.state().currentMatch.clockSeconds, 5);
    f.advance(1999);
    assert.equal(f.state().currentMatch.clockSeconds, 4);
    f.advance(1);
    assert.equal(f.state().currentMatch.clockSeconds, 3);
    assert.equal(f.chat('deciding-vote', 'clock_voter', '1').ok, true);
    f.advance(length - 1);
    assert.equal(f.state().currentMatch.clockSeconds, 3);
    f.game.pause();
    f.advance(10_000);
    assert.equal(f.state().currentMatch.clockSeconds, 3);
    f.game.resume();
    f.advance(1);
    assert.equal(f.state().currentMatch.clockSeconds, 2);
    f.advance(length);
    assert.equal(f.state().currentMatch.clockSeconds, 1);
    assert.equal(f.gift('late-valid', '5655', 1).ok, true);
    assert.deepEqual(f.state().currentMatch.hp, { left: 100, right: 99 });
    assert.deepEqual(f.state().giftBar.hp, { left: 100, right: 99 });
    f.advance(length);
    assert.equal(f.state().phase, 'ko');
    assert.equal(f.state().lastKO.reason, 'timeout');
    assert.equal(f.state().currentMatch.clockSeconds, 0);
  }
});

test('pause freezes countdown, match, combo, shield and KO while gifts still credit the bar', () => {
  const f = fixture({ capacity: 4 });
  const freeze = () => {
    assert.equal(f.game.pause().ok, true);
    const before = f.state();
    assert.equal(before.paused, true);
    f.advance(60_000);
    assert.deepEqual(f.state(), before);
    assert.equal(f.game.resume().ok, true);
    assert.equal(f.state().time, before.time);
    assert.equal(f.state().paused, false);
  };
  f.fill(); f.advance(1000); freeze();
  assert.equal(f.state().currentMatch.countdownRemainingMs, 2000);
  f.advance(2000);
  for (let i = 0; i < 5; i++) f.chat(`pause-vote-${i}`, `viewer_${i}`, '1');
  f.advance(1000); freeze();
  assert.equal(f.state().currentMatch.remainingMs, 14_000);
  assert.equal(f.state().currentMatch.combo.left.count, 5);
  assert.equal(f.game.pause().ok, true);
  const paused = f.state();
  assert.equal(f.gift('while-paused', '5655', 1).ok, true);
  assert.deepEqual(f.state(), { ...paused, giftBar: f.state().giftBar, giftImpact: f.state().giftImpact });
  f.advance(9000); f.game.resume();
  assert.equal(f.gift('while-paused', '5655', 1).duplicate, true);
  assert.equal(f.gift('fresh', '5655', 2).amount, 2);
  assert.equal(f.voteMany('left', 18, 'lethal-vote').kind, 'shield');
  f.advance(2000); freeze();
  assert.equal(f.state().shield.remainingMs, 6000);
  f.advance(6000); assert.equal(f.state().phase, 'ko');
  f.advance(1000); freeze();
  assert.equal(f.state().lastKO.until - f.state().time, 2000);
  f.advance(1999); assert.equal(f.state().phase, 'ko');
  f.advance(1); assert.equal(f.state().phase, 'countdown');
  assert.equal(f.state().matchIndex, 1);
  f.game.close();
});

test('capacity changes reject overflow and invalid settings without truncating accepted entrants', () => {
  const f = fixture({ autoStart: false });
  for (let i = 0; i < 5; i++) f.game.addManual({ username: 'p' + i });
  assert.equal(f.game.configure({ capacity: 4 }).ok, false);
  assert.equal(f.game.configure({ capacity: 257 }).ok, false);
  assert.equal(f.game.configure({ capacity: 12 }).ok, true);
  assert.equal(f.state().capacity, 12);
  assert.equal(f.state().entrants.length, 5);
  f.game.close();
});

test('the launcher tournament API persists match seconds and projects the partial bracket and winners', async t => {
  let time = 10_000, receive, saved, subscriptions = 0;
  const server = await createLauncherServer({
    channel: 'host',
    tournamentNow: () => time,
    subscribeSharedEvents(listener) { receive = listener; subscriptions++; },
    onGiftConfig(config) { saved = config; },
  });
  t.after(() => server.close());
  const key = new URL(server.controlUrl).searchParams.get('key');
  async function request(route, body) {
    const url = new URL('/api/' + route, server.baseUrl);
    url.searchParams.set('key', key);
    const response = await fetch(url, body === undefined ? undefined : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }
  function advance(ms) {
    time += ms;
    receive('chat', { comment: 'tick', username: 'viewer' }, { source: 'live', channel: 'host', roomId: '321' });
  }
  const vote = id => receive('chat', { eventId: id, comment: '1', username: 'viewer' },
    { source: 'live', channel: 'host', roomId: '321' });

  assert.equal((await request('tournament')).body.matchSeconds, 15);
  assert.equal((await request('play-mode', { mode: 'tournament' })).status, 200);
  assert.equal((await request('tournament/settings', { matchSeconds: 181 })).status, 400);
  assert.equal(saved, undefined);
  assert.equal((await request('tournament/settings', { matchSeconds: 5, autoStart: false })).status, 200);
  assert.equal((await request('meta')).body.tournamentSettings.matchSeconds, 5);
  assert.equal(saved.tournamentSettings.matchSeconds, 5);
  for (let i = 0; i < 4; i++) assert.equal((await request('tournament/entrant', { username: 'p' + i })).status, 200);
  const start = await request('tournament/start', {});
  assert.equal(start.status, 200);
  assert.equal(start.body.tournament.capacity, 16);
  assert.equal(start.body.tournament.bracketCount, 4);
  assert.equal(start.body.tournament.matchesLeft, 3);
  assert.equal(start.body.tournament.currentMatch.remainingMs, 5000);
  assert.equal((await request('tournament/entrant', { username: 'next' })).body.queued, true);
  assert.equal(subscriptions, 1);

  advance(3000); vote('upper-1'); advance(8000);
  const firstKO = (await request('tournament')).body;
  assert.equal(firstKO.matchesLeft, 2);
  assert.deepEqual(firstKO.advancing, [firstKO.currentMatch.winner]);
  const projection = () => request('state?view=tournament-winners');
  assert.deepEqual((await projection()).body, {
    winners: [{ profile: firstKO.currentMatch.winner, wins: 1 }],
    advancing: firstKO.advancing,
    phase: 'ko',
    champion: null,
  });

  advance(15_000);
  advance(3000); vote('upper-2'); advance(8000);
  advance(15_000);
  assert.deepEqual((await projection()).body.advancing, []);
  advance(3000); vote('upper-3'); advance(11000);
  const result = (await projection()).body;
  assert.equal(result.phase, 'ko');
  assert.ok(result.champion);
  assert.equal(result.winners.reduce((sum, entry) => sum + entry.wins, 0), 3);
  assert.deepEqual(result.advancing, []);

  advance(3000);
  let reset = (await request('tournament')).body;
  for (let attempt = 0; reset.phase !== 'lobby' && attempt < 30; attempt++) {
    await new Promise(resolve => setTimeout(resolve, 10));
    reset = (await request('tournament')).body;
  }
  assert.equal(reset.phase, 'lobby');
  assert.equal(reset.matchesLeft, 0);
  assert.deepEqual(reset.nextEntrants, []);
  assert.deepEqual(reset.entrants.map(({ profile }) => profile.username), ['next']);
  assert.deepEqual(reset.winners, result.winners);

  const restored = await createLauncherServer({
    channel: 'host',
    giftConfig: saved,
    subscribeSharedEvents: () => () => {},
  });
  t.after(() => restored.close());
  assert.equal(restored.getBroadcastState().tournament.matchSeconds, 5);
});
