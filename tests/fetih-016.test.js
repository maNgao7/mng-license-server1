import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { upgradedBootstrapState } from '../content-bootstrap.js';

const read = name => JSON.parse(fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8'));
const before = read('content-bootstrap-pre-fetih-0.1.6.json');
const after = read('content-bootstrap-pre-profile-duel-0.5.9.json');

test('Fetih 0.1.6 publishes the verified package and changes no other game or launcher', () => {
    const old = before.games.find(game => game.id === 'fetih');
    const game = after.games.find(game => game.id === 'fetih');
    assert.equal(old.version, '0.1.5');
    assert.equal(game.version, '0.1.6');
    assert.equal(game.url, 'https://github.com/maNgao7/mng-license-server1/releases/download/fetih-0.1.6/Fetih-Windows-x64.zip');
    assert.equal(game.sha256, '443dcf3309b118e4d0fa53c8d362ad27ebdccf466171e8023c939c550ff8a175');
    assert.equal(game.bytes, 178152718);
    assert.deepEqual(after, {
        ...before, revision: 2026112903, publishedAt: after.publishedAt,
        games: before.games.map(item => item.id === 'fetih'
            ? { ...item, version: game.version, url: game.url, sha256: game.sha256, bytes: game.bytes } : item)
    });
    assert.deepEqual(read('content-bootstrap-pre-fetih-0.1.7.json').games.find(item => item.id === 'fetih'), game);
});

test('Fetih catalog migration preserves administrator edits and is idempotent', () => {
    const options = { allowReleasedBaseline: true };
    const state = { draft: structuredClone(before), published: structuredClone(before) };
    const upgraded = upgradedBootstrapState(state, before, after, options);
    assert.deepEqual(upgraded, { draft: after, published: after });
    assert.equal(upgradedBootstrapState(upgraded, before, after, options), null);
    state.draft.games[0].title = 'Yönetici düzenlemesi';
    assert.equal(upgradedBootstrapState(state, before, after, options), null);
});
