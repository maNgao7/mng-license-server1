'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createMediaDownloads } = require('../lib/media-downloads.cjs');

const setting = 'media_background_enabled_v1';
const media = {
    title: 'Test media',
    url: 'https://example.test/media.mp3',
    sha256: 'a'.repeat(64),
    bytes: 1
};

test('background media starts only after opt-in and keeps saved preferences on restart', async t => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tikmng-media-downloads-'));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const saved = new Map();
    const store = {
        get: (key, fallback) => saved.has(key) ? saved.get(key) : fallback,
        set: (key, value) => saved.set(key, value)
    };
    const transfers = [];
    const studio = { listAssets: () => [], importFiles: async () => [{ id: 'asset.mp3' }] };
    function start() {
        const queue = createMediaDownloads({
            store,
            getRoot: () => root,
            getStudio: () => studio,
            transfer: async url => { transfers.push(url); }
        });
        t.after(() => queue.close());
        queue.start([media]);
        return queue;
    }

    const fresh = start();
    await fresh.idle();
    assert.equal(fresh.snapshot().enabled, false);
    assert.equal(fresh.snapshot().total, 1);
    assert.deepEqual(transfers, []);
    assert.equal(saved.has(setting), false);

    await fresh.setEnabled(true);
    await fresh.idle();
    assert.equal(saved.get(setting), true);
    assert.equal(fresh.snapshot().completed, 1);
    assert.deepEqual(transfers, [media.url]);
    fresh.close();

    const enabled = start();
    await enabled.idle();
    assert.equal(enabled.snapshot().enabled, true);
    assert.deepEqual(transfers, [media.url, media.url]);
    await enabled.setEnabled(false);
    assert.equal(saved.get(setting), false);
    enabled.close();

    const disabled = start();
    await disabled.idle();
    assert.equal(disabled.snapshot().enabled, false);
    assert.equal(disabled.snapshot().completed, 0);
    assert.deepEqual(transfers, [media.url, media.url]);
});
