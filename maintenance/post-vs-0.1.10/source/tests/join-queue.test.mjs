import test from 'node:test';
import assert from 'node:assert/strict';
import { createJoinQueue } from '../src/join-queue.mjs';

const chat = (eventId, username, comment = 'katıl', extra = {}) =>
  ({ eventId, username, comment, ...extra });

test('defaults, configuration validation, and no-op notifications', () => {
  const changes = [];
  const queue = createJoinQueue({ onChange: state => changes.push(state) });
  assert.deepEqual(queue.snapshot(), { enabled: true, capacity: 256, entries: [] });
  for (const options of [{ enabled: 'false' }, { capacity: 0 }, { capacity: 257 },
    { capacity: 1.5 }, { getProfile: null }, { onChange: null }])
    assert.throws(() => createJoinQueue(options), TypeError);
  for (const options of [null, [], { enabled: 0 }, { enabled: undefined }])
    assert.throws(() => queue.configure(options), TypeError);
  assert.equal(queue.configure({}), false);
  assert.equal(queue.configure({ enabled: true }), false);
  assert.equal(queue.remove('missing'), false);
  assert.equal(queue.refreshProfiles(), false);
  assert.equal(changes.length, 0);
  assert.equal(queue.configure({ enabled: false }), true);
  assert.equal(changes.length, 1);
});

test('all six spellings, all four text fields, NFKC and words in sentences join', () => {
  const queue = createJoinQueue();
  let serial = 0;
  for (const field of ['content', 'text', 'comment', 'message']) {
    for (const spelling of ['katıl', 'katil', 'KATİL', 'KATIL', 'Katil', 'Katıl']) {
      const username = 'viewer_' + serial++;
      assert.equal(queue.receive({ eventId: username, username, [field]: `Ben de ${spelling}, lütfen!` }).ok, true);
    }
  }
  assert.equal(queue.receive(chat('nfkc', 'nfkc', 'ＫＡＴＩＬ')).ok, true);
  assert.equal(queue.receive(chat('punctuation', 'punctuation', '(katıl)!')).ok, true);
  assert.equal(queue.snapshot().entries.length, 26);
});

test('wrapped text and eventID join immediately while portrait work is pending', () => {
  const queue = createJoinQueue({ getProfile: () => new Promise(() => {}) });
  assert.equal(queue.receive({ eventID: 'wrapped', data: { value: 'KAT\u200bİL' },
    userInfo: { user: { unique_id: 'wrapped_viewer' } } }).ok, true);
  assert.equal(queue.snapshot().entries[0].profile.username, 'wrapped_viewer');
});

test('only independent join words match; other chat and invalid packets do not reserve receipts', () => {
  const queue = createJoinQueue();
  for (const comment of ['katılım', 'katılmak', 'katılın', 'katılıyorum', 'önkatıl',
    'katil2', '_katıl', 'katıl_', 'katil\u0301', '1', '2', 'merhaba', '']) {
    assert.equal(queue.receive(chat('unused', 'viewer', comment)).ok, false, comment);
  }
  for (const packet of [null, undefined, [], 42, 'katıl', { username: 'viewer', content: 1 }])
    assert.equal(queue.receive(packet).ok, false);
  assert.equal(queue.receive(chat('unused', 'viewer')).ok, true);
  assert.equal(queue.snapshot().entries.length, 1);
});

test('identity is normalized from supported nested and top-level fields', () => {
  const queue = createJoinQueue();
  let serial = 0;
  for (const field of ['userInfo', 'user', 'profile', 'userDetails']) {
    for (const key of ['username', 'uniqueId']) {
      const name = 'person_' + serial++;
      const event = { eventId: name, content: 'katıl', [field]: { [key]: '@' + name.toUpperCase() } };
      assert.equal(queue.receive(event).ok, true);
      assert.equal(queue.snapshot().entries.at(-1).profile.username, name);
    }
  }
  assert.equal(queue.receive({ eventId: 'unique', uniqueId: 'Top.User', text: 'katil' }).ok, true);
  assert.equal(queue.snapshot().entries.at(-1).profile.username, 'top.user');
  assert.equal(queue.receive(chat('max-name', 'a'.repeat(64))).ok, true);
  for (const username of ['', 'a'.repeat(65), 'has space', 'has-dash', 'ı', '<script>', '../bad/path'])
    assert.equal(queue.receive(chat('invalid-' + username, username)).ok, false);
});

test('one person keeps one position; snapshots and onChange values cannot mutate the queue', () => {
  const changes = [];
  const queue = createJoinQueue({ onChange: state => changes.push(state) });
  assert.equal(queue.receive(chat('a', 'Viewer')).ok, true);
  const original = queue.snapshot();
  assert.equal(Number.isFinite(original.entries[0].joinedAt), true);
  assert.equal(queue.receive(chat('b', '@VIEWER')).duplicate, true);
  assert.equal(changes.length, 1);
  changes[0].entries[0].profile.username = 'changed';
  original.entries[0].profile.avatarUrl = 'bad';
  original.entries.length = 0;
  assert.equal(queue.snapshot().entries[0].profile.username, 'viewer');
  assert.notEqual(queue.snapshot().entries[0].profile.avatarUrl, 'bad');
  assert.equal(queue.remove('@VIEWER'), true);
  assert.equal(queue.receive(chat('b', 'viewer')).duplicate, true, 'duplicate-person receipt is retained');
  assert.equal(queue.receive(chat('c', 'viewer')).ok, true);
});

test('receipt IDs and aliases suppress replay after removal', () => {
  const queue = createJoinQueue();
  const first = chat('wrapper', 'first', 'katıl', { msgId: 'original', eventAliases: ['alias'] });
  assert.equal(queue.receive(first).ok, true);
  assert.equal(queue.remove('first'), true);
  for (const extra of [{ eventId: 'wrapper' }, { eventID: 'original' }, { msg_id: 'alias' },
    { common: { msgId: 'original' } }, { common: { msg_id: 'alias' } }]) {
    assert.equal(queue.receive({ username: 'other', content: 'katıl', ...extra }).duplicate, true);
  }
  assert.equal(queue.snapshot().entries.length, 0);
  assert.equal(queue.receive(chat('really-new', 'first')).ok, true);
});

test('disabled joins keep only receipts and toggling preserves the existing order', () => {
  const calls = [];
  const queue = createJoinQueue({ getProfile: (...args) => { calls.push(args); return null; } });
  queue.receive(chat('first', 'first'));
  const before = queue.snapshot().entries;
  queue.configure({ enabled: false });
  assert.equal(queue.receive(chat('blocked', 'second')).reason, 'disabled');
  assert.equal(calls.length, 1);
  assert.deepEqual(queue.snapshot().entries, before);
  queue.configure({ enabled: true });
  assert.equal(queue.receive(chat('blocked', 'second')).duplicate, true);
  assert.equal(queue.receive(chat('new', 'second')).ok, true);
  assert.deepEqual(queue.snapshot().entries.map(entry => entry.profile.username), ['first', 'second']);
});

test('capacity is bounded at 256 and rejected joins never warm portraits', () => {
  let warmed = 0;
  const queue = createJoinQueue({ getProfile: () => { warmed++; return null; } });
  for (let i = 0; i < 256; i++) assert.equal(queue.receive(chat('id-' + i, 'p' + i)).ok, true);
  assert.equal(queue.receive(chat('overflow', 'overflow')).reason, 'capacity');
  assert.equal(warmed, 256);
  assert.equal(queue.snapshot().entries.length, 256);
  assert.equal(queue.remove('p0'), true);
  assert.equal(queue.receive(chat('overflow', 'overflow')).duplicate, true);
  assert.equal(queue.receive(chat('new-overflow', 'overflow')).ok, true);
  assert.equal(queue.snapshot().entries.at(-1).profile.username, 'overflow');
});

test('manual and chat joins share usernames, seats, and the same portrait warmup', () => {
  const warmed = [];
  const queue = createJoinQueue({ capacity: 2, getProfile: (name, options) => warmed.push([name, options]) });
  assert.deepEqual(queue.addManual({ username: '  @FIRST.User  ' }), { ok: true });
  const joinedAt = queue.snapshot().entries[0].joinedAt;
  assert.equal(queue.snapshot().entries[0].manual, true);
  assert.equal(queue.addManual({ username: 'first.user' }).reason, 'already-joined');
  assert.equal(queue.receive(chat('real-first', 'first.user', 'katıl', {
    avatarThumb: { urlList: ['https://example.test/thumb.jpg'], width: 72 },
  })).reason, 'already-joined');
  const first = queue.snapshot().entries[0];
  assert.equal(first.manual, undefined);
  assert.equal(first.joinedAt, joinedAt);
  assert.equal(first.profile.avatarWidth, 72);
  assert.equal(queue.receive(chat('real-second', 'second')).ok, true);
  assert.equal(queue.addManual({ username: '@SECOND' }).reason, 'already-joined');
  assert.equal(queue.addManual({ username: 'overflow' }).reason, 'capacity');
  assert.deepEqual(queue.pickPair(() => 0).map(row => row.username), ['first.user', 'second']);
  queue.configure({ enabled: false });
  assert.equal(queue.addManual({ username: 'third' }).reason, 'disabled');
  assert.equal(queue.snapshot().entries.length, 2);
  queue.configure({ enabled: true });
  assert.equal(queue.remove('first.user'), true);
  assert.equal(queue.receive(chat('real-first', 'first.user')).reason, 'duplicate');
  assert.deepEqual(warmed, ['first.user', 'second'].map(name => [name,
    { forceRefresh: true, visiblePortrait: true, entrantPortrait: true }]));
});

test('normal chat/votes do not fill receipts; 30k join receipts reject new joins without eviction', () => {
  let calls = 0;
  const queue = createJoinQueue({ enabled: false, getProfile: () => { calls++; return null; } });
  for (let i = 0; i < 30_005; i++)
    queue.receive(chat('chat-' + i, 'viewer', i % 2 ? '1' : 'merhaba'));
  for (let i = 0; i < 30_000; i++)
    assert.equal(queue.receive(chat('join-' + i, 'viewer')).reason, 'disabled');
  queue.configure({ enabled: true });
  assert.equal(queue.receive(chat('join-0', 'viewer')).duplicate, true);
  assert.equal(queue.receive(chat('join-29999', 'viewer')).duplicate, true);
  assert.equal(queue.receive(chat('new', 'new_viewer')).reason, 'receipt-capacity');
  assert.equal(queue.receive({ username: 'idless', comment: 'katıl' }).reason, 'receipt-capacity');
  assert.equal(queue.snapshot().entries.length, 0);
  assert.equal(calls, 0);
});

test('accepted joins warm entrant portraits without occupying selected-player priority', () => {
  const calls = [];
  const queue = createJoinQueue({ getProfile: (username, options) => {
    calls.push({ username, options });
    return { username, avatarUrl: '/api/portrait?v=hd', avatarWidth: 1080 };
  } });
  assert.equal(queue.receive(chat('warm', 'viewer')).ok, true);
  assert.deepEqual(calls, [{ username: 'viewer', options:
    { forceRefresh: true, visiblePortrait: true, entrantPortrait: true } }]);
  assert.equal(queue.snapshot().entries[0].profile.avatarWidth, 1080);
  queue.receive(chat('repeat-person', 'viewer'));
  assert.equal(calls.length, 1);
});

test('cache-only refresh upgrades a thumbnail, preserves joinedAt and cannot downgrade HD', () => {
  const calls = [], changes = [];
  let cached = null;
  const queue = createJoinQueue({ getProfile: (username, options) => {
    calls.push({ username, options }); return cached;
  }, onChange: state => changes.push(state) });
  queue.receive({ eventId: 'photo', comment: 'katıl', userInfo: { uniqueId: 'viewer',
    avatarThumb: { urlList: ['https://example.test/thumb.jpg'], width: 72 } } });
  const joinedAt = queue.snapshot().entries[0].joinedAt;
  assert.equal(queue.snapshot().entries[0].profile.avatarUrl, 'https://example.test/thumb.jpg');
  cached = { username: 'viewer', avatarUrl: '/api/portrait?v=hd', avatarWidth: 1080 };
  assert.equal(queue.refreshProfiles('viewer'), true);
  assert.deepEqual(calls.at(-1), { username: 'viewer', options: { cacheOnly: true } });
  assert.equal(queue.snapshot().entries[0].profile.avatarFallbackUrl, 'https://example.test/thumb.jpg');
  assert.equal(queue.snapshot().entries[0].joinedAt, joinedAt);
  assert.equal(queue.refreshProfiles(), false);
  cached = { username: 'viewer', avatarUrl: '/api/portrait?v=small', avatarWidth: 72 };
  queue.refreshProfiles('viewer');
  assert.equal(queue.snapshot().entries[0].profile.avatarUrl, '/api/portrait?v=hd');
  assert.equal(queue.snapshot().entries[0].profile.avatarWidth, 1080);
  const count = changes.length;
  assert.equal(queue.refreshProfiles(), false);
  assert.equal(changes.length, count);
  assert.equal(queue.refreshProfiles('missing'), false);
  assert.equal(queue.refreshProfiles('invalid/name'), false);
});

test('profile refresh is targeted and ignores cache results for another identity', () => {
  const calls = [];
  let cached = null;
  const queue = createJoinQueue({ getProfile: (username, options) => {
    if (options.cacheOnly) calls.push(username);
    return cached;
  } });
  queue.receive(chat('a', 'a'));
  queue.receive(chat('b', 'b'));
  cached = { username: 'wrong', avatarUrl: '/wrong.jpg', avatarWidth: 1080 };
  assert.equal(queue.refreshProfiles('@A'), false);
  assert.deepEqual(calls, ['a']);
  assert.equal(queue.snapshot().entries[0].profile.avatarUrl, '');
});

test('profile failures and pending downloads never block admission', async () => {
  const failures = [() => { throw new Error('cache unavailable'); },
    () => Promise.reject(new Error('download failed')), () => new Promise(() => {})];
  for (const getProfile of failures) {
    const queue = createJoinQueue({ getProfile });
    assert.deepEqual(queue.receive(chat('pending', 'viewer')), { ok: true });
    assert.equal(queue.snapshot().entries.length, 1);
    assert.equal(queue.refreshProfiles(), false);
  }
  await new Promise(resolve => setImmediate(resolve));
});
