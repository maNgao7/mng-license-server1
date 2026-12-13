'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createHash } = require('node:crypto');
const forza = require('../lib/forza-package.cjs');

test('Forza prefers a verified legacy copy and discovers Steam only for repair', async t => {
    const root = await fsp.mkdtemp(path.join(os.tmpdir(), 'tikmng-forza-package-'));
    t.after(() => fsp.rm(root, { recursive: true, force: true }));
    const directory = path.join(root, 'package');
    const userData = path.join(root, 'profile');
    const drive = path.join(root, 'legacy-drive');
    const dataDirectory = path.join(drive, 'TikMnG-GameData', 'forza-preview');
    const steam = { directory: path.join(root, 'steam'), buildId: '123' };
    async function put(target, relative, content = 'verified') {
        const file = path.join(target, relative);
        await fsp.mkdir(path.dirname(file), { recursive: true });
        await fsp.writeFile(file, content);
        return { path: relative, bytes: Buffer.byteLength(content),
            sha256: createHash('sha256').update(content).digest('hex') };
    }
    const files = await Promise.all(forza.REQUIRED.map(file =>
        put(directory, file, file.endsWith('.json') ? '{}' : 'support')));
    const baseFiles = await Promise.all([forza.EXECUTABLE, 'GameAssembly.dll', 'UnityPlayer.dll',
        'iracing-arcade_Data/il2cpp_data/Metadata/global-metadata.dat'].map(file => put(steam.directory, file)));
    await put(directory, 'manifest.json', JSON.stringify({ schemaVersion: 1, type: forza.TYPE, platform: 'win32-x64',
        version: '1.2.3', steam: { appId: forza.APP_ID, buildId: steam.buildId }, files, baseFiles }));
    const seeded = await forza.prepareLaunch({ directory, dataDirectory, steam });
    assert.ok(seeded.copiedBytes > 0);
    await put(dataDirectory, 'control/settings.json', '{"saved":true}');
    const doNotDiscover = () => assert.fail('Healthy copy should skip Steam discovery');
    const options = { directory, userData, driveRoots: [drive], findSteam: doNotDiscover };
    const local = await forza.resolveLaunchLocation(options);
    assert.equal(local.dataDirectory, dataDirectory);
    assert.equal(local.steam, undefined);
    const kept = await forza.prepareLaunch({ directory, ...local, findSteam: doNotDiscover });
    assert.equal(kept.preservedBase, true);
    assert.equal(kept.copiedBytes, 0);

    await put(seeded.game, 'GameAssembly.dll', 'modified');
    const findSteam = t.mock.fn(() => steam);
    assert.deepEqual(await forza.resolveLaunchLocation({ ...options, findSteam }),
        { dataDirectory: forza.defaultDataDirectory(steam, userData), steam });
    assert.equal(findSteam.mock.callCount(), 1);
    await assert.rejects(forza.prepareLaunch({ directory, dataDirectory, steam: null }), /Steam/);
    const repaired = await forza.prepareLaunch({ directory, dataDirectory, findSteam });
    assert.equal(findSteam.mock.callCount(), 2);
    assert.equal(repaired.preservedBase, false);
    assert.equal(repaired.copiedBytes, Buffer.byteLength('verified'));
    assert.equal(await fsp.readFile(path.join(dataDirectory, 'control/settings.json'), 'utf8'), '{"saved":true}');
});
