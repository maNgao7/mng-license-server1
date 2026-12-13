'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { reviewInstalledSteam } = require('./review-installed-steam.cjs');

test('installed demo review checks assets before reporting build-only drift', async t => {
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'demo-review-'));
    t.after(() => fs.rm(directory, { recursive: true, force: true }));
    const demo = { directory, buildId: '2' };
    const api = { findSteamDemo: () => demo, TYPE: 'fixture', APP_ID: '7', REQUIRED_BASE: ['native.dll'] };
    const game = { name: 'fixture', api };
    const manifest = { version: '1.0.0', type: api.TYPE, steam: { appId: api.APP_ID, buildId: '1' },
        nativeCompatibility: { verified: true, steamBuildId: '1' }, baseFiles: [] };
    for (const name of ['native.dll', 'level.dat']) {
        await fs.writeFile(path.join(directory, name), name);
        manifest.baseFiles.push({ path: name, bytes: name.length,
            sha256: crypto.createHash('sha256').update(name).digest('hex') });
    }
    assert.equal((await reviewInstalledSteam(game, manifest)).status, 'build-only-drift');
    await fs.writeFile(path.join(directory, 'level.dat'), 'changed!!');
    const review = await reviewInstalledSteam(game, manifest);
    assert.equal(review.status, 'package-review-required');
    assert.deepEqual(review.changed.map(row => row.file), ['level.dat']);
});
