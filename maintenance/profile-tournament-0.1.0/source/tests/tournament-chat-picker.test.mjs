import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const pickerRoot = process.env.TURNUVA_PICKER_ROOT || path.resolve(import.meta.dirname, '..');
const { createLauncherServer } = await import(pathToFileURL(path.join(pickerRoot, 'src/server.mjs')));

async function fixture(t, options = {}) {
  let receive;
  const f = { live: { status: 'connected', username: 'host', roomId: 'room-1' }, cached: new Map(), time: 10_000 };
  f.server = await createLauncherServer({
    channel: 'host', desktopMode: 'tournament', autoSelectOwner: false,
    giftConfig: { tournamentSettings: { chatJoinOpen: false } },
    getLiveStatus: () => f.live,
    getCachedProfile: username => f.cached.get(username),
    chatProfilesNow: () => f.time,
    subscribeSharedEvents: listener => { receive = listener; return () => {}; },
    ...options,
  });
  t.after(() => f.server.close());
  const key = new URL(f.server.controlUrl).searchParams.get('key');
  f.request = (route, body) => {
    const url = new URL('/api/' + route, f.server.baseUrl);
    url.searchParams.set('key', key);
    return fetch(url, body === undefined ? {} : {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
  };
  f.get = async route => {
    const response = await f.request(route);
    assert.equal(response.status, 200, route);
    return response.json();
  };
  f.profiles = () => f.get('tournament/chat-profiles');
  f.emit = (type, event, metadata = {}) => receive(type, event, {
    source: 'live', channel: f.live.username || f.server.getChannel(), roomId: f.live.roomId, ...metadata,
  });
  return f;
}

test('private tournament picker records every chat including a dot, never non-chat observers or manual entrants', async t => {
  const f = await fixture(t, {
    getParticipants: () => [
      { username: 'silent', commented: true }, // Even a stale snapshot flag is not chat receipt.
      { username: 'like_only', totalLikes: 100 },
      { username: 'donor', gifted: true },
    ],
  });
  assert.deepEqual(await f.profiles(), { participants: [], liveConnected: true });
  assert.equal((await f.request('tournament/entrant', { username: 'manual_only' })).status, 200);
  for (const type of ['like', 'follow', 'member', 'gift'])
    f.emit(type, { username: type + '_only', giftId: '5655', coins: 1 });
  f.emit('chat', { username: 'foreign', comment: '.' }, { channel: 'other' });
  f.emit('chat', { username: 'stale_room', comment: '.' }, { roomId: 'room-0' });
  f.emit('chat', { username: 'synthetic', comment: '.' }, { source: 'preview' });
  f.emit('chat', { username: 'test_event', comment: '.', test: true });
  f.emit('chat', { username: 'conflict', user: { uniqueId: 'someone_else' }, comment: '.' });
  const before = f.time;
  f.emit('chat', { username: 'dot', user: { nickname: 'Nokta' }, comment: '.', msgId: 'dot-1' });
  f.emit('comment', { user: { displayId: 'second', nickName: 'İkinci' }, comment: 'merhaba' });
  let result = await f.profiles();
  assert.deepEqual(result.participants.map(row => row.username), ['dot', 'second']);
  const dot = result.participants[0];
  assert.equal(dot.nickname, 'Nokta');
  assert.equal(dot.commented, true);
  assert.equal(dot.observed, true);
  assert.equal(dot.lastCommentAt, before);

  f.cached.set('dot', { username: 'dot', nickname: 'Old cache name', avatarUrl: '/dot-hd.png',
    avatarWidth: 1080, avatarIdentity: 'dot-photo-1' });
  f.emit('chat', { user: { uniqueId: '@DOT', nickname: 'Yeni ad' }, comment: '.', msgId: 'dot-2' });
  result = await f.profiles();
  assert.deepEqual(result.participants.map(row => row.username), ['dot', 'second']);
  assert.equal(result.participants[0].nickname, 'Yeni ad');
  assert.equal(result.participants[0].avatarUrl, '/dot-hd.png');
  assert.equal(result.participants[0].avatarWidth, 1080);
  assert.ok(result.participants[0].lastCommentAt >= dot.lastCommentAt);

  f.cached.set('dot', { username: 'dot', avatarUrl: '/dot-new-small.png', avatarWidth: 72, avatarIdentity: 'dot-photo-2' });
  f.emit('chat', { username: 'dot', nickname: 'En yeni ad', comment: 'yeni fotoğraf' });
  result = await f.profiles();
  assert.equal(result.participants.length, 2, 'Repeated users update one candidate');
  assert.equal(result.participants[0].nickname, 'En yeni ad');
  assert.equal(result.participants[0].avatarUrl, '/dot-new-small.png');
  assert.equal(result.participants[0].avatarIdentity, 'dot-photo-2');
  assert.equal(f.server.getBroadcastState().tournament.entrants.length, 1, 'Chat candidates are not automatic entrants');
  assert.equal(f.server.getBroadcastState().tournament.currentMatch, null);
  assert.equal(JSON.stringify(await f.get('state?view=tournament')).includes('lastCommentAt'), false,
    'Private chat activity is not added to public widget state');
});

test('tournament chat candidates have no cutoff, repeat in place and append new writers at the end', async t => {
  const f = await fixture(t);
  for (let index = 0; index < 5005; index++)
    f.emit('chat', { username: 'chatter_' + index, comment: '.', msgId: 'chat-' + index });
  const result = await f.profiles();
  assert.equal(result.participants.length, 5005);
  assert.equal(result.participants[0].username, 'chatter_0');
  assert.equal(result.participants.at(-1).username, 'chatter_5004');
  assert.equal(new Set(result.participants.map(row => row.username)).size, 5005);
  f.emit('chat', { username: 'chatter_2000', nickname: 'Tekrar yazdı', comment: '.' });
  const updated = await f.profiles();
  assert.equal(updated.participants.length, 5005);
  assert.equal(updated.participants[0].username, 'chatter_0');
  assert.equal(updated.participants[2000].username, 'chatter_2000');
  assert.equal(updated.participants[2000].nickname, 'Tekrar yazdı');
  assert.deepEqual(updated.participants.map(row => row.username), result.participants.map(row => row.username));
  f.emit('chat', { username: 'new_writer', comment: '.' });
  assert.equal((await f.profiles()).participants.at(-1).username, 'new_writer');
});

test('two minutes idle removes only picker candidates, a repeat extends activity without moving them', async t => {
  const f = await fixture(t);
  f.emit('chat', { username: 'first', comment: '.' });
  await f.request('tournament/entrant', { username: 'first' });
  f.time = 20_000;
  f.emit('chat', { username: 'second', comment: '.' });
  f.time = 30_000;
  f.emit('chat', { username: 'third', comment: '.' });
  f.time = 70_000;
  f.emit('chat', { username: 'first', comment: 'yine' });
  assert.deepEqual((await f.profiles()).participants.map(row => row.username), ['first', 'second', 'third']);
  f.time = 139_999;
  assert.deepEqual((await f.profiles()).participants.map(row => row.username), ['first', 'second', 'third']);
  f.time = 140_000;
  assert.deepEqual((await f.profiles()).participants.map(row => row.username), ['first', 'third']);
  f.time = 150_000;
  assert.deepEqual((await f.profiles()).participants.map(row => row.username), ['first']);
  f.time = 189_999;
  f.emit('chat', { username: 'fourth', comment: '.' });
  f.time = 190_000;
  assert.deepEqual((await f.profiles()).participants.map(row => row.username), ['fourth']);
  assert.equal(f.server.getBroadcastState().tournament.entrants[0].profile.username, 'first', 'Idle expiry must not remove a selected tournament entrant');
  f.time = 200_000;
  f.emit('chat', { username: 'first', comment: 'geri döndü' });
  assert.deepEqual((await f.profiles()).participants.map(row => row.username), ['fourth', 'first']);
});

test('same-room reconnect and tournament reset retain chatters; a verified new room clears them', async t => {
  const f = await fixture(t, { getParticipants: () => [{ username: 'old_snapshot', commented: true }] });
  f.emit('chat', { username: 'first', comment: '.' });
  assert.equal((await f.request('tournament/reset', {})).status, 200);
  assert.deepEqual((await f.profiles()).participants.map(row => row.username), ['first']);
  f.live = { ...f.live, status: 'disconnected' };
  f.emit('chat', { username: 'disconnected_packet', comment: '.' });
  const disconnected = await f.profiles();
  assert.equal(disconnected.liveConnected, false);
  assert.deepEqual(disconnected.participants.map(row => row.username), ['first']);
  f.live = { ...f.live, status: 'connected' };
  assert.deepEqual((await f.profiles()).participants.map(row => row.username), ['first']);

  f.live = { ...f.live, roomId: 'room-2' };
  assert.deepEqual(await f.profiles(), { participants: [], liveConnected: true }, 'Polling resets a new room before chat');
  f.emit('chat', { username: 'stale_packet', comment: '.' }, { roomId: 'room-1' });
  f.emit('chat', { username: 'new_room', comment: '.' });
  assert.deepEqual((await f.profiles()).participants.map(row => row.username), ['new_room']);

  f.live = { ...f.live, roomId: 'room-3' };
  f.emit('chat', { username: 'first_room_3', comment: '.' });
  assert.deepEqual((await f.profiles()).participants.map(row => row.username), ['first_room_3'],
    'The first event itself can reset the room and is retained');
  f.live = { ...f.live, username: 'other' };
  assert.deepEqual(await f.profiles(), { participants: [], liveConnected: false });
});

test('account changes preserve the first chat received during connect and clear the prior account', async t => {
  let f;
  f = await fixture(t, {
    connectLive: async username => {
      f.live = { status: 'connected', username, roomId: username + '-room' };
      f.emit('chat', { username: 'first_for_' + username, comment: '.' });
      return f.live;
    },
  });
  f.emit('chat', { username: 'previous_account', comment: '.' });
  assert.equal((await f.request('live/connect', { username: 'next_host' })).status, 200);
  assert.deepEqual((await f.profiles()).participants.map(row => row.username), ['first_for_next_host']);
  f.emit('chat', { username: 'late_previous_account', comment: '.' }, { channel: 'host', roomId: 'room-1' });
  assert.deepEqual((await f.profiles()).participants.map(row => row.username), ['first_for_next_host']);
  assert.equal((await f.request('live/connect', { username: 'host' })).status, 200);
  assert.deepEqual((await f.profiles()).participants.map(row => row.username), ['first_for_host']);
});

test('chat picker requires the private tournament key and leaves public participant defaults unchanged', async t => {
  const privateGame = await fixture(t);
  assert.equal((await fetch(privateGame.server.baseUrl + '/api/tournament/chat-profiles')).status, 403);
  assert.equal((await fetch(privateGame.server.baseUrl + '/api/tournament/chat-profiles?key=wrong')).status, 403);
  for (const desktopMode of [null, 'duel']) {
    const f = await fixture(t, { desktopMode, getParticipants: () => [{ username: 'silent', totalLikes: 10 }] });
    f.emit('chat', { username: 'writer', comment: '.' });
    assert.equal((await f.request('tournament/chat-profiles')).status, 404);
    const general = await f.get('participants');
    assert.deepEqual(general.participants.map(row => row.username), ['host', 'silent', 'writer']);
    assert.equal(general.liveConnected, true);
    assert.equal(general.participants.some(row => Object.hasOwn(row, 'lastCommentAt')), false);
  }
});
