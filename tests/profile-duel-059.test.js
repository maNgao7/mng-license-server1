import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { upgradedBootstrapState } from '../content-bootstrap.js';

const read = file => JSON.parse(fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8'));
const before = read('content-bootstrap-pre-profile-duel-0.5.9.json');
const after = read('content-bootstrap-pre-profile-contest-0.4.0.json');

test('Profile Duel 0.5.9 publishes the checked portrait fix and retains all other games', () => {
    const game = after.games.find(item => item.id === 'profile-duel');
    assert.equal(game.version, '0.5.9');
    assert.equal(game.url, 'https://github.com/maNgao7/mng-license-server1/releases/download/profile-duel-0.5.9/profile-duel.zip');
    assert.equal(game.sha256, 'ee47318793e3eeb3b77417610edd218df0726580bd7fcdef17946ae46ea5cfb0');
    assert.equal(game.bytes, 124825);
    assert.deepEqual(after, {
        ...before, revision: 2026112904, publishedAt: after.publishedAt,
        games: before.games.map(item => item.id === 'profile-duel'
            ? { ...item, version: game.version, url: game.url, sha256: game.sha256, bytes: game.bytes } : item)
    });
    assert.deepEqual(read('content-bootstrap-pre-widgets-7.0.40.json').games.find(item=>item.id==='profile-duel'), game);
    const contents = read('maintenance/profile-duel-0.5.9/package-contents.json');
    assert.equal(contents.sha256, game.sha256);
    assert.equal(contents.bytes, game.bytes);
    assert.equal(contents.files.length, 23);
    assert.equal(read('maintenance/profile-duel-0.5.9/package.json').version, game.version);
    assert.equal(read('maintenance/profile-duel-0.5.9/launcher-widget.json').version, game.version);
});

test('latest bootstrap migrates either new baseline once and preserves administrator edits', () => {
    for (const baseline of [before, read('content-bootstrap-pre-fetih-0.1.6.json')]) {
        const options = { allowReleasedBaseline: true };
        const state = { draft: structuredClone(baseline), published: structuredClone(baseline) };
        const upgraded = upgradedBootstrapState(state, baseline, after, options);
        assert.deepEqual(upgraded, { draft: after, published: after });
        assert.equal(upgradedBootstrapState(upgraded, baseline, after, options), null);
        state.published.games[0].title = 'Yönetici başlığı';
        assert.equal(upgradedBootstrapState(state, baseline, after, options), null);
    }
});
