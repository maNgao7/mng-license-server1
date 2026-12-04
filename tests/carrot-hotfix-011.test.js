import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const read = name => JSON.parse(fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8'));

test('Carrot 0.1.1 catalogs retain unrelated games and media from the 8.0.1 release', () => {
    const previous = read('content-bootstrap-pre-carrot-0.1.1.json');
    for (const name of ['content-defaults.json', 'web/content-catalog-7.0.0.json']) {
        const current = read(name);
        assert.equal(current.revision, 2026120402);
        assert.deepEqual(current.media, previous.media);
        assert.deepEqual(current.games.filter(game => game.id !== 'carrot-planet'), previous.games.filter(game => game.id !== 'carrot-planet'));
        const game = current.games.find(game => game.id === 'carrot-planet');
        assert.equal(game.version, '0.1.1');
        assert.equal(game.url, 'https://github.com/maNgao7/mng-license-server1/releases/download/carrot-planet-0.1.1/TikMnG-Havuc-Gezegeni-Mod-0.1.1.zip');
        assert.equal(game.bytes, 52076747);
        assert.equal(game.sha256, '3c2ac609beee68ffcf35e0ff5ef9c7aa511a60bf83af53fc5071873624b6b3d3');
        assert.deepEqual(game.resources, previous.games.find(game => game.id === 'carrot-planet').resources);
    }
});

test('Published source includes the approved public gift configuration, without account state', () => {
    const settings = read('maintenance/carrot-planet-0.1.1/assets/settings/default-actions-v1.json');
    assert.deepEqual(Object.keys(settings).sort(), ['interactions', 'rules', 'schema']);
    assert.equal(settings.schema, 1);
    assert.equal(settings.rules.length, 13);
    assert.equal(new Set(settings.rules.map(rule => rule.giftId)).size, 13);
    assert.ok(settings.rules.some(rule => rule.action === 'collect' && rule.amount === 500000));
    assert.ok(settings.rules.some(rule => rule.action === 'plant' && rule.amount === 500000));
    assert.ok(settings.rules.some(rule => rule.action === 'giant_helper_timed' && rule.amount === 30));
    assert.equal(settings.interactions.like.enabled, true);
    assert.equal(settings.interactions.like.threshold, 100);
    assert.equal(settings.interactions.follow.enabled, true);
});
