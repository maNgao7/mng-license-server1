'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { createHash } = require('node:crypto');
const path = require('node:path');

async function main() {
    assert.equal(process.versions.electron, '31.7.7');
    assert.notEqual(process.noAsar, true, 'Use the normal Electron filesystem integration');
    const raw = require('original-fs');
    const [stage, archive, parent] = process.argv.slice(2).map(value => path.resolve(value));
    const root = await raw.promises.mkdtemp(path.join(parent, 'ant-electron-install-'));
    const { createGameLibrary } = require(path.join(stage, 'lib/game-library.cjs'));
    const { extractGameArchive } = require(path.join(stage, 'lib/archive.cjs'));
    const { hashFile } = require(path.join(stage, 'lib/download.cjs'));
    const ant = require(path.join(stage, 'lib/ant-package.cjs'));
    let proof;
    try {
        const pkg = {
            version: '0.1.36',
            url: 'https://github.com/maNgao7/mng-license-server1/releases/download/ant-garden-0.1.36/Ant-Garden-Windows-x64.zip',
            sha256: 'cb68f7dc2e3b9b9b558b276d63ffbcde9b4dc057d033ab10e293f4c428a9a791',
            bytes: 588260231
        };
        const hash = createHash('sha256').update(JSON.stringify([pkg.version, pkg.url, pkg.sha256, pkg.bytes])).digest('hex');
        const downloads = path.join(root, '.game-library/ant-garden/downloads');
        await raw.promises.mkdir(downloads, { recursive: true });
        await raw.promises.copyFile(archive, path.join(downloads, hash + '.zip'));
        const phases = [];
        const library = createGameLibrary({
            root, definitions: { 'ant-garden': { id: 'ant-garden', klasor: 'ant-garden', paketSurumu: pkg.version } },
            validate: ant.validatePackageDirectory, extract: extractGameArchive, getPackage: () => pkg,
            preservePaths: () => ant.PRESERVED_PATHS,
            prepareIncoming: ({candidate, signal}) => ant.verifyPackageDirectory(candidate, {signal}),
            prepareCandidate: ({candidate, signal}) => ant.verifyPackageDirectory(candidate, {signal, allowMutable: true}),
            onProgress: ({phase}) => { if (phases.at(-1) !== phase) phases.push(phase); }
        });
        const installed = await library.install('ant-garden');
        const game = library.pathFor('ant-garden');
        const read = (dir, file) => JSON.parse(raw.readFileSync(path.join(dir, file), 'utf8'));
        const manifest = read(game, 'ant-package.json');
        const innerArchive = manifest.files.find(item => item.path === 'TikMnGLauncher/resources/default_app.asar');
        assert.equal(await hashFile(path.join(game, innerArchive.path)), innerArchive.sha256);
        assert.equal(installed.installedVersion, pkg.version);
        assert.equal(read(game, 'TikMnGLauncher/assets/settings/default-actions-v1.json').rules.length, 14);
        assert.equal(read(game, 'TikMnGLauncher/assets/settings/gifts.json').length, 905);
        const fixture = path.join(game, 'control', 'saved-actions-check.json');
        await fs.promises.mkdir(path.dirname(fixture), {recursive: true});
        await fs.promises.writeFile(fixture, '{"retained":true}');
        await library.install('ant-garden', {repair:true});
        const repaired = library.pathFor('ant-garden');
        assert.notEqual(game, repaired);
        assert.deepEqual(read(repaired, 'control/saved-actions-check.json'), {retained:true});
        assert.equal(await hashFile(path.join(repaired, innerArchive.path)), innerArchive.sha256);
        assert.notEqual(process.noAsar, true);
        proof = { passed: true, electron: process.versions.electron, stage, gameVersion: pkg.version,
            archiveSha256: pkg.sha256, cleanInstall: true, repairPreservedActions: true, rules:14, gifts:905, phases };
    } finally {
        assert.equal(path.dirname(root), parent);
        assert.match(path.basename(root), /^ant-electron-install-/);
        await raw.promises.rm(root, {recursive:true, force:true});
    }
    console.log(JSON.stringify(proof));
}

main().catch(error => { console.error(error); process.exitCode = 1; });
