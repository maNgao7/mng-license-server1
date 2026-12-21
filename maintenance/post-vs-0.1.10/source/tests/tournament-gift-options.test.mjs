import test from 'node:test';
import assert from 'node:assert/strict';
import { describeTournamentGifts, selectTournamentGifts } from '../src/tournament-gift-options.mjs';
import { createTournamentController } from '../src/tournament.mjs';

const catalog = [
  { id: '5655', name: 'Gül', image: '/rose.png', coins: 1 },
  { id: '5269', name: 'TikTok', image: '/tiktok.png', coins: 1 },
  { id: '9991', name: 'Sol 99', image: '/left99.png', coins: 99 },
  { id: '9992', name: 'Sağ 99', image: '/right99.png', coins: 99 },
];
const selection = () => ({ roseGiftIds: ['5655', '9991'], tiktokGiftIds: ['5269', '9992'] });

test('selected gift options retain ordered IDs and catalog coin metadata without trusting edited prices', () => {
  const body = { ...selection(), roseGifts: [{ id: '9991', coins: 9999 }], rosePointsPerGift: 777 };
  const before = structuredClone({ body, catalog });
  const result = selectTournamentGifts(body, catalog);
  for (const [prefix, ids] of Object.entries(selection())) {
    assert.deepEqual(result[prefix], ids);
    const key = prefix.replace('GiftIds', 'Gifts');
    assert.deepEqual(result[key], ids.map(id => ({
      id, name: catalog.find(g => g.id === id).name,
      image: '/api/gift-image?id=' + id, coins: catalog.find(g => g.id === id).coins,
    })));
    assert.equal(result[prefix.replace('GiftIds', 'PointsPerGift')], null);
  }
  assert.deepEqual({ body, catalog }, before, 'selection cannot rewrite caller or catalog');
  assert.deepEqual(describeTournamentGifts(result), result, 'saved metadata survives a catalog-free restore');
  const updated = describeTournamentGifts(result, catalog.map(g => g.id === '9991' ? { ...g, coins: 101 } : g));
  assert.equal(updated.roseGifts[1].coins, 101, 'current catalog wins over stale saved metadata');
  assert.equal(result.roseGifts[1].coins, 99);
});

test('one-or-two choices per side reject empty, duplicate, foreign and third selections', () => {
  const valid = selection();
  assert.deepEqual(selectTournamentGifts({ roseGiftIds: [5655], tiktokGiftIds: [5269] }, catalog).roseGiftIds, ['5655']);
  const invalid = [
    { roseGiftIds: [] }, { tiktokGiftIds: [] }, { roseGiftIds: '5655' },
    { roseGiftIds: ['5655', '9991', '9992'] }, { tiktokGiftIds: ['5269', '9992', '9991'] },
    { roseGiftIds: ['5655', '5655'] }, { tiktokGiftIds: ['5269', '5655'] },
    { roseGiftIds: ['404'] }, { roseGiftIds: ['../5655'] },
  ];
  for (const change of invalid) assert.throws(() => selectTournamentGifts({ ...valid, ...change }, catalog), Error, JSON.stringify(change));
  const defaults = describeTournamentGifts();
  assert.deepEqual(defaults.roseGiftIds, ['5655']);
  assert.deepEqual(defaults.tiktokGiftIds, ['5269']);
  assert.equal(defaults.roseGifts[0].coins, 1);
  assert.equal(defaults.tiktokGifts[0].coins, 1);
});

test('Aşk is a fourth exclusive theme, and a theme change cannot consume entrants or change a fight', t => {
  const game = createTournamentController({ channel: 'ask_fixture', autoStart: false, now: () => 10000, subscribe: () => () => {} });
  t.after(() => game.close());
  for (const username of ['alice', 'bob']) assert.equal(game.addManual({ username }).ok, true);
  assert.equal(game.start().ok, true);
  const plain = snapshot => {
    // Theme publication advances the transport revision, not the match itself.
    const { askMode, loveMode, holidayMode, revision, ...gameplay } = snapshot;
    return gameplay;
  };
  const before = plain(game.snapshot());
  for (const key of ['askMode', 'holidayMode', 'loveMode', 'askMode']) {
    const priorRevision = game.snapshot().revision;
    assert.equal(game.configure({ [key]: true }).ok, true);
    const state = game.snapshot();
    assert.ok(state.revision > priorRevision, 'a theme update must be published');
    assert.deepEqual(['askMode', 'holidayMode', 'loveMode'].map(name => state[name]),
      ['askMode', 'holidayMode', 'loveMode'].map(name => name === key));
    assert.deepEqual(plain(state), before);
  }
  for (const invalid of [{ askMode: 'true' }, { askMode: true, loveMode: true }, { askMode: true, holidayMode: true }]) {
    const beforeInvalid = game.snapshot();
    assert.equal(game.configure(invalid).ok, false);
    assert.deepEqual(game.snapshot(), beforeInvalid);
  }
  assert.equal(game.configure({ askMode: false }).ok, true);
  assert.deepEqual(['askMode', 'holidayMode', 'loveMode'].map(key => game.snapshot()[key]), [false, false, false]);
});
