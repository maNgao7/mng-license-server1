'use strict';

const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { hashFile, safeRelativePath } = require('../lib/download.cjs');
const carrot = require('../lib/carrot-package.cjs');
const market = require('../lib/market-package.cjs');

const games = [
    { name: 'korku-seansi', api: market },
    { name: 'carrot-planet', api: carrot }
];

function readGit(...args) {
    return execFileSync('git', args, {
        cwd: path.resolve(__dirname, '../../../..'), encoding: 'utf8', maxBuffer: 16 * 1024 * 1024
    }).trim();
}

// Read tracked package manifests even in sparse maintenance checkouts.
function latestManifest(commit, name) {
    const entries = readGit('ls-tree', '--name-only', commit + ':maintenance').split(/\r?\n/);
    const releases = entries.filter(entry => entry.startsWith(name + '-')
        && /^\d+\.\d+\.\d+$/.test(entry.slice(name.length + 1)));
    releases.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    if (!releases.length) throw new Error('Missing maintenance package for ' + name);
    return JSON.parse(readGit('show', commit + ':maintenance/' + releases.at(-1) + '/package-manifest.json'));
}

async function reviewInstalledSteam({ name, api }, manifest) {
    const demo = api.findSteamDemo();
    const proof = manifest.nativeCompatibility;
    if (manifest.type !== api.TYPE || manifest.steam.appId !== api.APP_ID
        || !proof?.verified || proof.steamBuildId !== manifest.steam.buildId) {
        throw new Error('Missing matching package proof for ' + name);
    }
    const summary = { name, version: manifest.version, expectedBuild: manifest.steam.buildId };
    if (!demo) return { ...summary, status: 'demo-unavailable' };
    const critical = new Set(api.REQUIRED_BASE);
    const indexed = new Set(manifest.baseFiles.map(row => row.path));
    for (const file of critical) if (!indexed.has(file)) throw new Error('Missing package index entry: ' + file);
    const changed = [];
    // Report every critical difference first. Large asset files need checking
    // only when all required binaries and metadata still match.
    for (const criticalPass of [true, false]) {
        for (const row of manifest.baseFiles) {
            if (critical.has(row.path) !== criticalPass) continue;
            const file = path.join(demo.directory, safeRelativePath(row.path));
            const actual = await hashFile(file);
            if (actual !== row.sha256) changed.push({ file: row.path, expected: row.sha256, actual });
        }
        if (changed.length) break;
    }
    const status = changed.length ? 'package-review-required'
        : demo.buildId === summary.expectedBuild ? 'index-matches' : 'build-only-drift';
    return { ...summary, installedBuild: demo.buildId, status, changed };
}

if (require.main === module) {
    (async () => {
        const commit = readGit('rev-parse', 'HEAD');
        for (const game of games) {
            try {
                const result = await reviewInstalledSteam(game, latestManifest(commit, game.name));
                console.log(JSON.stringify(result));
                if (result.status !== 'index-matches' && result.status !== 'build-only-drift') process.exitCode = 1;
            } catch (error) {
                console.error(JSON.stringify({ name: game.name, status: 'inspection-failed', error: error.message }));
                process.exitCode = 1;
            }
        }
    })().catch(error => { console.error(error.message); process.exitCode = 1; });
}

module.exports = { reviewInstalledSteam };
