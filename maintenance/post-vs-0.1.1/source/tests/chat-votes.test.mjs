import test from 'node:test';
import assert from 'node:assert/strict';
import { createChatVotes } from '../src/chat-votes.mjs';

const running = { phase: 'running', roundId: 1 };
const chat = (eventId, username = 'viewer', text = '1') => ({
  type: 'chat', eventId, username, text,
});

test('defaults and exact votes expose independent counts and points', () => {
  const votes = createChatVotes();
  assert.deepEqual(votes.snapshot(), {
    config: { enabled: true, leftKeyword: '1', rightKeyword: '2', pointsPerVote: 1 },
    counts: { left: 0, right: 0 }, points: { left: 0, right: 0 }, roundId: null, totalVoters: 0,
  });
  assert.deepEqual(votes.receive(chat('left', '@Viewer', ' 1 '), running), {
    ok: true, side: 'left', points: 1, username: 'viewer',
  });
  assert.deepEqual(votes.receive({ type: 'chat', msgId: 'right', user: { uniqueId: 'Other' }, comment: '2' }, running), {
    ok: true, side: 'right', points: 1, username: 'other',
  });
  assert.deepEqual(votes.snapshot().counts, { left: 1, right: 1 });
  assert.deepEqual(votes.snapshot().points, { left: 1, right: 1 });
  assert.equal(votes.snapshot().totalVoters, 2);
});

test('each viewer gets one vote despite different IDs, aliases or a changed side', () => {
  const votes = createChatVotes({ pointsPerVote: 7 });
  assert.equal(votes.receive(chat('first', '@Viewer'), running).ok, true);
  for (const [index, actor] of [
    { username: 'VIEWER' }, { uniqueId: 'viewer' }, { user: { username: '@Viewer' } },
    { user: { uniqueId: 'viewer' } }, { profile: { displayId: 'viewer' } },
  ].entries()) {
    assert.deepEqual(votes.receive({ ...actor, eventId: `again-${index}`, comment: '2' }, running), {
      ok: false, reason: 'already-voted', duplicate: true,
    });
  }
  assert.deepEqual(votes.snapshot().counts, { left: 1, right: 0 });
  assert.deepEqual(votes.snapshot().points, { left: 7, right: 0 });
});

test('non-vote text, malformed actors and non-chat events do not consume a vote', () => {
  const votes = createChatVotes();
  for (const [index, text] of ['12', 'vote 1', '1 please', '21', '1!', '', '   '].entries()) {
    assert.equal(votes.receive(chat(`bad-text-${index}`, 'viewer', text), running).reason, 'unrecognized-vote');
  }
  for (const [index, actor] of [
    {}, { nickname: 'viewer' }, { username: {} }, { username: '@' },
    { username: 'a'.repeat(65) }, { user: { id: 'viewer', nickname: 'viewer' } },
    { username: 'some viewer' },
  ].entries()) {
    assert.equal(votes.receive({ ...actor, eventId: `unknown-${index}`, text: '1' }, running).reason, 'unknown-actor');
  }
  assert.equal(votes.receive(chat('bad-value', 'viewer', 1), running).reason, 'invalid-text');
  for (const type of ['gift', 'like', 'follow', 'member']) {
    assert.equal(votes.receive({ ...chat(`not-chat-${type}`), type }, running).reason, 'not-chat');
  }
  assert.equal(votes.receive(null, running).reason, 'invalid-event');
  assert.equal(votes.snapshot().totalVoters, 0);
  assert.equal(votes.receive(chat('valid-after-invalid'), running).ok, true);
});

test('Turkish case and canonical Unicode normalize whole keywords without transliteration', () => {
  const votes = createChatVotes({ leftKeyword: ' İYİ ', rightKeyword: ' IŞIK ', pointsPerVote: 3 });
  assert.equal(votes.snapshot().config.leftKeyword, 'iyi');
  assert.equal(votes.snapshot().config.rightKeyword, 'ışık');
  assert.equal(votes.receive(chat('wrong', 'viewer', 'isik'), running).reason, 'unrecognized-vote');
  assert.equal(votes.receive(chat('left', 'viewer', 'I\u0307YI\u0307'), running).side, 'left');
  assert.equal(votes.receive(chat('right', 'other', ' ışık '), running).side, 'right');
  const composed = createChatVotes({ leftKeyword: 'GÜL', rightKeyword: 'ÖTE' });
  assert.equal(composed.receive(chat('decomposed', 'viewer', 'gu\u0308l'), running).side, 'left');
});

test('all non-running phases reject without consuming the viewer; paused replay stays rejected', () => {
  const votes = createChatVotes();
  for (const phase of ['idle', 'paused', 'finished', 'staging', undefined]) {
    assert.equal(votes.receive(chat(`phase-${phase}`), { phase, roundId: 1 }).reason, 'not-running');
    assert.equal(votes.snapshot().totalVoters, 0);
  }
  assert.deepEqual(votes.receive(chat('phase-paused'), running), {
    ok: false, reason: 'duplicate-event', duplicate: true,
  });
  assert.equal(votes.receive(chat('after-resume'), running).ok, true);
  assert.equal(votes.receive(chat('other-paused', 'other'), { phase: 'paused', roundId: 1 }).ok, false);
  assert.deepEqual(votes.snapshot().counts, { left: 1, right: 0 });
});

test('off/on changes only enabled; totals and the used-voter set survive', () => {
  const votes = createChatVotes({ pointsPerVote: 4 });
  assert.equal(votes.receive(chat('before-off', 'first'), running).ok, true);
  const before = votes.snapshot();
  assert.equal(votes.configure({ enabled: false }).enabled, false);
  assert.equal(votes.receive(chat('while-off', 'second', '2'), running).reason, 'disabled');
  assert.deepEqual(votes.snapshot(), { ...before, config: { ...before.config, enabled: false } });
  votes.configure({ enabled: true });
  assert.deepEqual(votes.snapshot(), before);
  assert.equal(votes.receive(chat('while-off', 'second', '2'), running).duplicate, true);
  assert.equal(votes.receive(chat('new-after-on', 'second', '2'), running).ok, true);
  assert.equal(votes.receive(chat('first-again', 'first', '2'), running).reason, 'already-voted');
  assert.deepEqual(votes.snapshot().points, { left: 4, right: 4 });
});

test('receipts survive round reset and reconnect aliases, while fresh round votes count', () => {
  const votes = createChatVotes();
  assert.equal(votes.resetRound(1).ok, true);
  assert.equal(votes.receive({ ...chat('envelope'), msgId: 'message' }, running).ok, true);
  assert.deepEqual(votes.receive({ ...chat('new-envelope'), msgId: 'message' }, running), {
    ok: false, reason: 'duplicate-event', duplicate: true,
  });
  assert.equal(votes.resetRound(2).ok, true);
  assert.deepEqual(votes.snapshot().counts, { left: 0, right: 0 });
  assert.deepEqual(votes.snapshot().points, { left: 0, right: 0 });
  assert.equal(votes.snapshot().totalVoters, 0);
  const next = { phase: 'running', roundId: 2 };
  for (const eventId of ['envelope', 'message', 'new-envelope']) {
    assert.equal(votes.receive(chat(eventId), next).reason, 'duplicate-event');
  }
  assert.equal(votes.receive(chat('genuinely-new', 'viewer', '2'), next).side, 'right');
  assert.equal(votes.resetRound(2).ok, true);
  assert.equal(votes.receive(chat('same-round-reset'), next).reason, 'already-voted');
  assert.deepEqual(votes.snapshot().counts, { left: 0, right: 1 });
});

test('messages rejected for an already used voter or unmatched text cannot vote in a later round', () => {
  const votes = createChatVotes();
  votes.receive(chat('first'), running);
  assert.equal(votes.receive(chat('second', 'viewer', '2'), running).reason, 'already-voted');
  assert.equal(votes.receive(chat('unmatched', 'other', '3'), running).reason, 'unrecognized-vote');
  votes.configure({ rightKeyword: '3' });
  votes.resetRound(2);
  const next = { phase: 'running', roundId: 2 };
  assert.equal(votes.receive(chat('second', 'viewer', '2'), next).duplicate, true);
  assert.equal(votes.receive(chat('unmatched', 'other', '3'), next).duplicate, true);
  assert.equal(votes.receive(chat('new-third', 'other', '3'), next).side, 'right');
});

test('round IDs are required safe integers and monotonic; receiving a newer round clears round state', () => {
  const votes = createChatVotes();
  for (const roundId of [undefined, null, '1', -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(votes.receive(chat('invalid-round'), { phase: 'running', roundId }).reason, 'invalid-round-id');
    assert.equal(votes.resetRound(roundId).reason, 'invalid-round-id');
  }
  assert.equal(votes.receive(chat('invalid-round'), running).ok, true);
  assert.equal(votes.receive(chat('next', 'viewer', '2'), { phase: 'running', roundId: 3 }).ok, true);
  const before = votes.snapshot();
  assert.equal(votes.resetRound(2).reason, 'stale-round');
  assert.equal(votes.receive(chat('stale'), { phase: 'running', roundId: 2 }).reason, 'stale-round');
  assert.deepEqual(votes.snapshot(), before);
  assert.equal(votes.receive(chat('no-context')).reason, 'invalid-round-id');
  assert.equal(votes.receive(chat('null-context'), null).reason, 'invalid-round-id');
  assert.equal(votes.resetRound(0).reason, 'stale-round');
  assert.equal(createChatVotes().resetRound(0).ok, true);
});

test('config validates defaults and patches atomically without resetting totals or receipts', () => {
  const votes = createChatVotes();
  votes.receive(chat('existing'), running);
  const before = votes.snapshot();
  const invalid = [
    null, [], false, 'config',
    { enabled: 0 }, { enabled: 'false' }, { enabled: undefined },
    { leftKeyword: '' }, { leftKeyword: '   ' }, { rightKeyword: 2 },
    { leftKeyword: 'a'.repeat(25) }, { rightKeyword: '1' },
    { leftKeyword: ' İ ', rightKeyword: 'i' }, { leftKeyword: 'I', rightKeyword: 'ı' },
    { leftKeyword: 'GÜL', rightKeyword: 'GU\u0308L' },
    ...[0, -1, 0.5, 1001, Number.MAX_SAFE_INTEGER + 1, Infinity, NaN, '2', null]
      .map(pointsPerVote => ({ pointsPerVote })),
  ];
  for (const config of invalid) {
    assert.throws(() => createChatVotes(config), TypeError);
    assert.throws(() => votes.configure(config), TypeError);
    assert.deepEqual(votes.snapshot(), before);
  }
  const configured = votes.configure({ leftKeyword: ' A ', pointsPerVote: 1000 });
  assert.deepEqual(configured, { enabled: true, leftKeyword: 'a', rightKeyword: '2', pointsPerVote: 1000 });
  configured.leftKeyword = 'changed';
  assert.equal(votes.snapshot().config.leftKeyword, 'a');
  assert.equal(votes.receive(chat('existing', 'someone-else', 'a'), running).duplicate, true);
  assert.equal(votes.receive(chat('after-config', 'other', 'A'), running).points, 1000);
  assert.deepEqual(votes.snapshot().points, { left: 1001, right: 0 });
  assert.equal(createChatVotes({ leftKeyword: 'a'.repeat(24) }).snapshot().config.leftKeyword.length, 24);
});

test('snapshots are detached aggregates and never disclose viewer names or receipt IDs', () => {
  const config = { pointsPerVote: 3 };
  const votes = createChatVotes(config);
  votes.receive(chat('private-event-id', 'private-viewer-name'), running);
  config.pointsPerVote = 999;
  const snapshot = votes.snapshot();
  assert.deepEqual(Object.keys(snapshot).sort(), ['config', 'counts', 'points', 'roundId', 'totalVoters']);
  const serialized = JSON.stringify(snapshot);
  assert.equal(serialized.includes('private-viewer-name'), false);
  assert.equal(serialized.includes('private-event-id'), false);
  snapshot.config.enabled = false;
  snapshot.counts.left = 200;
  snapshot.points.right = 200;
  snapshot.roundId = 100;
  snapshot.totalVoters = 200;
  assert.equal(votes.snapshot().config.enabled, true);
  assert.deepEqual(votes.snapshot().counts, { left: 1, right: 0 });
  assert.deepEqual(votes.snapshot().points, { left: 3, right: 0 });
  assert.equal(votes.snapshot().roundId, 1);
  assert.equal(votes.snapshot().totalVoters, 1);
});

test('event IDs validate without coercion/truncation and support existing packet aliases', () => {
  const votes = createChatVotes();
  for (const [index, eventId] of [undefined, '', '   ', {}, true, 'x'.repeat(201), Number.MAX_SAFE_INTEGER + 1].entries()) {
    assert.equal(votes.receive(chat(eventId, `viewer-${index}`), running).ok, false);
  }
  for (const [index, identity] of [
    { id: 'id' }, { msgId: 'msg' }, { common: { msgId: 'common' } }, { eventId: 0 },
  ].entries()) {
    assert.equal(votes.receive({ ...identity, uniqueId: `alias-${index}`, comment: '2' }, running).ok, true);
  }
  assert.equal(votes.receive(chat('0', 'new-viewer'), running).duplicate, true);
  assert.equal(votes.receive(chat(' id ', 'another-viewer'), running).duplicate, true);
  assert.equal(votes.receive(chat('x'.repeat(200), 'bounded'), running).ok, true);
});

test('50k receipt cap rejects new events explicitly without eviction, including after reset', () => {
  const votes = createChatVotes({ pointsPerVote: 1000 });
  // Exercise the real production bound rather than a special test-only limit.
  for (let i = 0; i < 49_999; i++) {
    const result = votes.receive(chat(`receipt-${i}`, `viewer-${i}`, i % 2 ? '2' : '1'), running);
    assert.equal(result.ok, true, `receipt ${i}`);
  }
  const almostFull = votes.snapshot();
  assert.equal(votes.receive({ ...chat('last-slot', 'last-viewer', '2'), msgId: 'extra-alias' }, running).reason,
    'receipt-capacity');
  assert.deepEqual(votes.snapshot(), almostFull);
  // The failed multi-ID delivery must not partially reserve the remaining slot
  // or consume the viewer. A single-ID delivery can still use that slot.
  assert.equal(votes.receive(chat('last-slot', 'last-viewer', '2'), running).ok, true);
  assert.deepEqual(votes.snapshot().counts, { left: 25_000, right: 25_000 });
  assert.deepEqual(votes.snapshot().points, { left: 25_000_000, right: 25_000_000 });
  const before = votes.snapshot();
  assert.deepEqual(votes.receive(chat('overflow', 'new-viewer'), running), {
    ok: false, reason: 'receipt-capacity',
  });
  assert.deepEqual(votes.snapshot(), before);
  assert.equal(votes.receive(chat('receipt-0', 'replayed-viewer'), running).duplicate, true);
  votes.configure({ enabled: false });
  votes.configure({ enabled: true });
  votes.resetRound(2);
  const next = { phase: 'running', roundId: 2 };
  for (const eventId of ['receipt-0', 'last-slot']) {
    assert.equal(votes.receive(chat(eventId), next).reason, 'duplicate-event');
  }
  assert.equal(votes.receive(chat('overflow', 'new-viewer'), next).reason, 'receipt-capacity');
  assert.equal(votes.snapshot().totalVoters, 0);
});
