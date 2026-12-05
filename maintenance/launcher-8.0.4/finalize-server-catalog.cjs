'use strict';
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const ROOT = path.resolve(__dirname, '../..');
const read = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
const digest = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const integrity = value => /^[a-f0-9]{64}$/.test(value?.sha256 || '') && Number.isSafeInteger(value.bytes) && value.bytes > 0;
const CHANGELOG = 'Havuç Gezegeni 0.1.4: sayaç altında katılım yazısı ve iki saniyelik bildirimler. Mevcut oyun, ilerleme ve hediye ayarları korunur.';

function planCatalog(baseline, { game, launcher, publishedAt = new Date().toISOString() }) {
    if (game?.id !== 'carrot-planet' || game.version !== '0.1.4' || !integrity(game)
        || game.url !== 'https://github.com/maNgao7/mng-license-server1/releases/download/carrot-planet-0.1.4/TikMnG-Havuc-Gezegeni-Mod-0.1.4.zip')
        throw Error('Final Carrot 0.1.4 integrity descriptor required.');
    if (launcher?.version !== '8.0.4' || !integrity(launcher)
        || launcher.downloadUrl !== 'https://github.com/maNgao7/mng-license-server1/releases/download/v8.0.4/TikMnG-Setup-8.0.4.exe')
        throw Error('Final Launcher 8.0.4 installer descriptor required.');
    if (baseline.games.filter(g => g.id === game.id).length !== 1) throw Error('Expected exactly one baseline Carrot.');
    return { ...baseline, revision: Math.max(baseline.revision + 1, 2026120503), publishedAt,
        launcher: { ...baseline.launcher, ...launcher }, games: baseline.games.map(g => g.id === game.id
            ? { ...g, ...game, requirements: g.requirements.replace(/build \d+/, 'build 27155743') } : g) };
}

async function finalize({ candidate, packageRoot, archive, setup, repo = ROOT }) {
    if (![candidate, packageRoot, archive, setup].every(v => typeof v === 'string' && v))
        throw Error('--candidate, --package-root, --archive and --setup are required.');
    candidate = path.resolve(candidate); packageRoot = path.resolve(packageRoot);
    const updater = require(path.join(candidate, 'update-carrot-release.cjs'));
    const contract = updater.checkRelease(candidate);
    if (digest(archive) !== contract.game.sha256 || fs.statSync(archive).size !== contract.game.bytes) throw Error('Final ZIP differs from candidate contract.');
    const carrot = require(path.join(candidate, 'launcher/lib/carrot-package.cjs'));
    const manifest = await carrot.verifyPackageDirectory(packageRoot);
    assert.equal(manifest.version, contract.game.version);
    assert.equal(manifest.steam.appId, '5533940');
    assert.equal(manifest.steam.buildId, updater.NATIVE.steamBuildId);
    for (const [relative, expected] of [['GameAssembly.dll', updater.NATIVE.gameAssemblySha256],
        ['Game_Data/il2cpp_data/Metadata/global-metadata.dat', updater.NATIVE.metadataSha256]])
        assert.equal(manifest.baseFiles.find(f => f.path === relative)?.sha256, expected, relative);
    const provenance = read(path.join(packageRoot, 'provenance/source-hashes.json'));
    assert.equal(provenance.originalSteamFilesIncluded, false);
    assert.equal(provenance.version, contract.game.version);
    assert.equal(provenance.steamBuild, updater.NATIVE.steamBuildId);
    const setupStat = fs.statSync(setup);
    if (!setupStat.isFile() || !setupStat.size) throw Error('Final installer is missing.');
    const launcher = { version: '8.0.4', downloadUrl: 'https://github.com/maNgao7/mng-license-server1/releases/download/v8.0.4/TikMnG-Setup-8.0.4.exe',
        sha256: digest(setup), bytes: setupStat.size, changelog: CHANGELOG };
    const artifacts = read(path.join(candidate, 'verification/artifacts.json'));
    const built = artifacts.artifacts.find(a => a.file === 'TikMnG-Setup-8.0.4.exe');
    assert.equal(artifacts.asarVerified, true);
    assert.deepEqual(artifacts.game, contract.game);
    assert.equal(built?.sha256, launcher.sha256); assert.equal(built?.bytes, launcher.bytes);
    const baseline = read(path.join(repo, 'content-bootstrap-pre-carrot-0.1.4.json'));
    const current = read(path.join(repo, 'content-defaults.json'));
    const already = current.games.find(g => g.id === 'carrot-planet');
    let catalog;
    if (already?.version === '0.1.4') {
        const expected = planCatalog(baseline, { game: contract.game, launcher, publishedAt: current.publishedAt });
        assert.deepEqual(current, expected, 'Refusing to overwrite another catalog edit.');
        catalog = current;
    } else {
        assert.deepEqual(current, baseline, 'Catalog changed after baseline capture; review before finalizing.');
        catalog = planCatalog(baseline, { game: contract.game, launcher });
    }
    require(path.join(candidate, 'launcher/lib/content-catalog.cjs')).validateCatalog(catalog, { serverURL: 'https://tikmng.com/' });
    const modRoot = path.join(repo, 'maintenance/carrot-planet-0.1.4');
    fs.mkdirSync(modRoot, { recursive: true });
    write(path.join(modRoot, 'package-descriptor.json'), contract.game);
    write(path.join(modRoot, 'package-manifest.json'), manifest);
    write(path.join(modRoot, 'package-source-hashes.json'), provenance);
    write(path.join(modRoot, 'release-plan.json'), contract);
    write(path.join(repo, 'content-defaults.json'), catalog);
    write(path.join(repo, 'web/content-catalog-7.0.0.json'), catalog);
    for (const name of ['package.json', 'package-lock.json']) {
        const file = path.join(repo, name), data = read(file);
        data.version = '8.0.4';
        if (data.packages?.['']) data.packages[''].version = '8.0.4';
        write(file, data);
    }
    return { revision: catalog.revision, launcher, game: contract.game, published: false };
}
if (require.main === module) {
    const options = {}, args = process.argv.slice(2);
    try {
        for (let i = 0; i < args.length; i++) {
            if (!['--candidate', '--package-root', '--archive', '--setup'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw Error('Invalid finalization argument.');
            const key = args[i].slice(2).replace('-root', 'Root'); options[key] = args[++i];
        }
        finalize(options).then(result => console.log(JSON.stringify(result, null, 2))).catch(error => { console.error(error); process.exitCode = 1; });
    } catch (error) { console.error(error.message); process.exitCode = 1; }
}
module.exports = { planCatalog, finalize };
