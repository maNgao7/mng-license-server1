import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createTournamentController } from '../src/tournament.mjs';
import { createLauncherServer } from '../src/server.mjs';

const require = createRequire(import.meta.url);
const sharp = require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp');
const room = { source: 'live', channel: 'host', roomId: '321' };
const photo = (username, identity, width, version = identity + '-' + width) => ({
  username, avatarIdentity: identity, avatarWidth: width,
  avatarUrl: `/api/portrait?username=${username}&v=${version}`,
});

function fixture(t, getProfile) {
  let receive;
  const game = createTournamentController({ channel: 'host', autoStart: false, capacity: 4,
    now: () => 10_000, getProfile,
    subscribe(listener) { receive = listener; return () => {}; },
  });
  t.after(() => game.close());
  return { game, join: (id, avatarUrl = '/live-small') => receive('chat', {
    eventId: id, username: 'ada', avatarUrl, comment: 'katıl',
  }, room) };
}

function assertAda(state, expected) {
  const profiles = [
    ...state.entrants.map(item => item.profile), ...state.nextEntrants,
    ...state.rounds.flatMap(round => [...round.byes, ...round.matches.flatMap(match => [match.left, match.right])]),
    state.currentMatch?.left, state.currentMatch?.right,
  ].filter(profile => profile?.username === 'ada');
  assert.ok(profiles.length);
  for (const profile of profiles) {
    assert.equal(profile.avatarUrl, expected.avatarUrl);
    assert.equal(profile.avatarWidth, expected.avatarWidth);
  }
}

test('old 512 -> new 72 -> new 1024; retired old 2048 cannot overwrite any match reference', t => {
  let cached = photo('ada', 'old', 512);
  const { game, join } = fixture(t, name => name === 'ada' ? cached : null);
  assert.equal(join('first').ok, true);
  game.addManual({ username: 'bea' });
  game.start();
  const before = game.snapshot();
  cached = photo('ada', 'new', 72);
  assert.equal(game.refreshProfiles('ada'), true);
  assertAda(game.snapshot(), cached);
  assert.equal(game.snapshot().entrants[0].profile.avatarFallbackUrl, undefined,
    'A retired identity must not remain as the new photo fallback.');
  cached = photo('ada', 'new', 1024);
  assert.equal(game.refreshProfiles('ada'), true);
  assertAda(game.snapshot(), cached);
  const latest = cached;
  cached = photo('ada', 'old', 2048);
  assert.equal(game.refreshProfiles('ada'), false);
  assertAda(game.snapshot(), latest);
  cached = photo('ada', 'new', 512);
  game.refreshProfiles('ada');
  assertAda(game.snapshot(), latest);
  const after = game.snapshot();
  for (const key of ['hp', 'points', 'combo', 'startsAt', 'endsAt', 'impact'])
    assert.deepEqual(after.currentMatch[key], before.currentMatch[key]);
  assert.deepEqual(after.giftBar, before.giftBar);
  assert.equal(after.phase, before.phase);
});

for (const initiallyReady of [false, true]) {
  test(`v=0 / missing cache identity cannot retire the next ready HD (${initiallyReady})`, t => {
    let cached = initiallyReady ? photo('ada', 'old', 512) : null;
    const { game, join } = fixture(t, () => cached);
    join('join');
    const previous = game.snapshot().entrants[0].profile;
    cached = { ...photo('ada', 'new', 0, '0') };
    game.refreshProfiles('ada');
    assert.equal(game.snapshot().entrants[0].profile.avatarUrl, previous.avatarUrl);
    assert.notEqual(game.snapshot().entrants[0].profile.avatarIdentity, 'new');
    cached = photo('ada', '', 0, '0');
    game.refreshProfiles('ada');
    cached = photo('ada', 'new', 1024);
    assert.equal(game.refreshProfiles('ada'), true);
    assertAda(game.snapshot(), cached);
  });
}

test('new KATIL refreshes a changed photo without adding a seat or processing a replay again', t => {
  let cached = photo('ada', 'old', 512);
  const calls = [];
  const { game, join } = fixture(t, (name, options) => { calls.push(options); return cached; });
  join('first', '/old-small');
  cached = photo('ada', 'new', 72);
  assert.equal(join('second', '/new-small').duplicate, true);
  assert.equal(game.snapshot().entrants.length, 1);
  assertAda(game.snapshot(), cached);
  assert.equal(calls.filter(options => options.entrantPortrait).length, 2);
  const count = calls.length;
  join('second', '/new-small');
  assert.equal(calls.length, count, 'A replay must not trigger another portrait job.');
});

test('match staging adopts ready current/next HD returned by priority lookup without needing a notification', t => {
  const calls = [];
  const { game } = fixture(t, (name, options) => {
    calls.push([name, options]);
    return photo(name, 'photo-' + name, options.matchPortrait ? 1024 : options.nextMatchPortrait ? 768 : 72);
  });
  for (const username of ['ada', 'bea', 'cem', 'deniz']) game.addManual({ username });
  calls.length = 0;
  assert.equal(game.start().ok, true);
  const state = game.snapshot();
  const [current, following] = state.rounds[0].matches;
  assert.deepEqual([state.currentMatch.left.avatarWidth, state.currentMatch.right.avatarWidth], [1024, 1024]);
  assert.deepEqual([following.left.avatarWidth, following.right.avatarWidth], [768, 768]);
  assert.deepEqual(calls.map(([name]) => name), [current.left.username, current.right.username,
    following.left.username, following.right.username]);
  assert.ok(calls.slice(0, 2).every(([, options]) => options.selectedPortrait && options.matchPortrait));
  assert.ok(calls.slice(2).every(([, options]) => options.nextMatchPortrait && !options.selectedPortrait));
});

async function stream(t, url) {
  const abort = new AbortController();
  const response = await fetch(url, { signal: abort.signal });
  assert.equal(response.status, 200);
  const reader = response.body.getReader();
  t.after(() => { abort.abort(); reader.cancel().catch(() => {}); });
  let pending = '';
  const decoder = new TextDecoder();
  return async function next() {
    for (;;) {
      const end = pending.indexOf('\n\n');
      if (end >= 0) {
        const frame = pending.slice(0, end);
        pending = pending.slice(end + 2);
        const data = frame.split('\n').find(line => line.startsWith('data: '));
        if (data) return JSON.parse(data.slice(6));
      } else {
        const chunk = await reader.read();
        assert.equal(chunk.done, false);
        pending += decoder.decode(chunk.value, { stream: true });
      }
    }
  };
}

test('portrait notifications propagate measured bytes to preview + publication SSE and standings; gifts keep moving',
  { timeout: 10_000 }, async t => {
    const rows = new Map(), files = new Map();
    let notify, receive, time = 10_000, writes = 0;
    async function image(identity, width, height = width) {
      const bytes = await sharp({ create: { width, height, channels: 3,
        background: identity === 'old' ? '#dd3344' : '#33bb88' } }).png().toBuffer();
      const measured = await sharp(bytes).metadata();
      const version = `portrait-${String(files.size + 1).padStart(8, '0')}-0000-4000-8000-000000000000.png`;
      files.set(version, bytes);
      return photo('ada', identity, Math.min(measured.width, measured.height), version);
    }
    const old = await image('old', 512), small = await image('new', 72);
    const hd = await image('new', 1024), stale = await image('old', 2048);
    rows.set('ada', old);
    const host = await createLauncherServer({ channel: 'host', desktopMode: 'tournament', autoSelectOwner: false,
      tournamentNow: () => time, alltimeChampions: [{ username: 'ada', wins: 3 }],
      subscribeSharedEvents(fn) { receive = fn; return () => {}; },
      subscribePortraits(fn) { notify = fn; return () => {}; },
      getCachedProfile: name => rows.get(name), getPortrait: (name, version) => files.get(version),
      getGiftCatalog: () => [{ id: '5655', coins: 1 }, { id: '1001', coins: 99 }],
      onGiftConfig() { writes++; }, saveAlltimeChampions() { writes++; },
    });
    t.after(() => host.close());
    const key = new URL(host.controlUrl).searchParams.get('key');
    const post = async (path, body = {}) => {
      const response = await fetch(`${host.baseUrl}/api/${path}?key=${key}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      assert.equal(response.status, 200);
      return response.json();
    };
    receive('chat', { eventId: 'ada-join', username: 'ada', comment: 'katıl' }, room);
    receive('chat', { eventId: 'bea-join', username: 'bea', comment: 'katıl' }, room);
    await post('tournament/start');
    time += 3001;
    // The real controller tick runs before the first gift on the shared feed.
    receive('gift', { eventId: 'hit-1', giftId: '5655', repeatCount: 1 }, room);
    const preview = await stream(t, `${host.baseUrl}/api/events?view=tournament&key=${key}`);
    const publication = await stream(t, `${host.baseUrl}/widget/state?type=post-vs&view=tournament&transport=events&key=${key}`);
    const initial = await preview();
    await publication();
    const side = initial.currentMatch.left.username === 'ada' ? 'left' : 'right';
    const identityBefore = initial.currentMatch[side].username;
    const gameBefore = initial.currentMatch;
    async function verify(expected) {
      rows.set('ada', expected);
      notify('ada');
      const [local, published] = await Promise.all([preview(), publication()]);
      assert.equal(local.currentMatch[side].username, identityBefore);
      assert.equal(local.currentMatch[side].avatarUrl, expected.avatarUrl);
      assert.equal(local.currentMatch[side].avatarIdentity, expected.avatarIdentity);
      assert.equal(published.currentMatch[side].avatarWidth, expected.avatarWidth);
      for (const url of [local.currentMatch[side].avatarUrl, published.currentMatch[side].avatarUrl]) {
        const address = new URL(url, host.baseUrl);
        address.searchParams.set('key', key);
        const response = await fetch(address);
        assert.equal(response.status, 200);
        const bytes = Buffer.from(await response.arrayBuffer());
        assert.deepEqual(bytes, files.get(new URL(expected.avatarUrl, host.baseUrl).searchParams.get('v')));
        const measured = await sharp(bytes).metadata();
        assert.equal(Math.min(measured.width, measured.height), expected.avatarWidth);
      }
      const standings = host.getBroadcastState().tournament.alltime;
      assert.equal(standings[0].profile.avatarUrl, expected.avatarUrl);
      assert.equal(standings[0].wins, 3);
      for (const field of ['hp', 'points', 'startsAt', 'endsAt'])
        assert.deepEqual(local.currentMatch[field], gameBefore[field]);
      return published;
    }
    const smallState = await verify(small);
    const hdState = await verify(hd);
    assert.equal(hdState.currentMatch[side].username, smallState.currentMatch[side].username);
    rows.set('ada', stale);
    notify('ada');
    const after = host.getBroadcastState().tournament;
    assertAda(after, hd);
    assert.equal(after.alltime[0].profile.avatarUrl, hd.avatarUrl);
    receive('gift', { eventId: 'hit-2', giftId: '5655', repeatCount: 1 }, room);
    const damaged = host.getBroadcastState().tournament.currentMatch.hp.right;
    assert.equal(damaged, gameBefore.hp.right - 1, 'A portrait update must not freeze subsequent gifts.');
    receive('gift', { eventId: 'hit-2', giftId: '5655', repeatCount: 1 }, room);
    assert.equal(host.getBroadcastState().tournament.currentMatch.hp.right, damaged);
    assert.equal(writes, 0, 'Portrait updates must not write settings or champion totals.');
  });
