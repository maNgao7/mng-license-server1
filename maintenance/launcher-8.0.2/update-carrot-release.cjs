'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const LAUNCHER_VERSION = '8.0.2';
const GAME_VERSION = '0.1.1';
const GAME_ID = 'carrot-planet';
const GAME_URL = 'https://github.com/maNgao7/mng-license-server1/releases/download/carrot-planet-0.1.1/TikMnG-Havuc-Gezegeni-Mod-0.1.1.zip';
const read = file => JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
const write = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
const validIntegrity = (sha256, bytes) => typeof sha256 === 'string' && /^[a-f\d]{64}$/i.test(sha256)
    && Number.isSafeInteger(bytes) && bytes > 0 && bytes <= 100 * 1024 ** 3;

function files(root) {
    return {
        package: path.join(root, 'launcher/package.json'),
        lock: path.join(root, 'launcher/package-lock.json'),
        catalog: path.join(root, 'launcher/lib/catalog-defaults.json'),
        published: path.join(root, 'launcher/lib/published-games.json'),
        contract: path.join(root, 'release-contract.json')
    };
}

function checkRelease(root = __dirname) {
    const locations = files(root);
    const contract = read(locations.contract);
    if (contract.status !== 'metadata-ready' || !validIntegrity(contract.game?.sha256, contract.game?.bytes)) {
        throw Error('Final mod SHA-256 and byte count are pending. Do not build or release this candidate.');
    }
    const pkg = read(locations.package), lock = read(locations.lock);
    if ([pkg.version, lock.version, lock.packages?.['']?.version, contract.launcherVersion]
        .some(version => version !== LAUNCHER_VERSION)) throw Error('Launcher version contract mismatch.');
    for (const file of [locations.catalog, locations.published]) {
        const rows = read(file).games.filter(game => game.id === GAME_ID);
        if (rows.length !== 1) throw Error('Expected exactly one Carrot record in ' + file);
        for (const key of ['id', 'version', 'url', 'sha256', 'bytes']) {
            if (rows[0][key] !== contract.game[key]) throw Error('Carrot contract mismatch: ' + key + ' in ' + file);
        }
        if (rows[0].definition && rows[0].definition.paketSurumu !== GAME_VERSION) throw Error('Carrot definition version mismatch.');
    }
    if (contract.game.id !== GAME_ID || contract.game.version !== GAME_VERSION || contract.game.url !== GAME_URL) {
        throw Error('Unexpected release target.');
    }
    require('./launcher/lib/content-catalog.cjs').validateCatalog(read(locations.catalog), { serverURL: 'https://tikmng.com/' });
    return contract;
}

function updateRelease({ root = __dirname, sha256, bytes, archive, prepare = false } = {}) {
    if (prepare && (sha256 !== undefined || bytes !== undefined || archive)) throw Error('--prepare cannot receive integrity metadata.');
    if (!prepare && !validIntegrity(sha256, bytes)) throw Error('Supply --sha256 (64 hex characters) and --bytes (positive integer).');
    if (archive) {
        const stat = fs.statSync(archive);
        if (!stat.isFile() || stat.size !== bytes) throw Error('Mod ZIP byte count differs from the final metadata.');
        const actual = crypto.createHash('sha256').update(fs.readFileSync(archive)).digest('hex');
        if (actual !== sha256.toLowerCase()) throw Error('Mod ZIP SHA-256 differs from the final metadata.');
    }
    const locations = files(root);
    if (prepare && fs.existsSync(locations.contract)) throw Error('Candidate already prepared; refusing to reset release metadata.');
    const pkg = read(locations.package), lock = read(locations.lock);
    const catalog = read(locations.catalog), published = read(locations.published);
    if (!lock.packages?.['']) throw Error('Missing lockfile root package.');
    const game = { id: GAME_ID, version: GAME_VERSION, url: GAME_URL,
        sha256: prepare ? null : sha256.toLowerCase(), bytes: prepare ? null : bytes };
    for (const value of [catalog, published]) {
        const rows = value.games.filter(row => row.id === GAME_ID);
        if (rows.length !== 1) throw Error('Expected exactly one Carrot record.');
        Object.assign(rows[0], game);
        if (rows[0].definition) rows[0].definition.paketSurumu = GAME_VERSION;
    }
    pkg.version = lock.version = lock.packages[''].version = LAUNCHER_VERSION;
    pkg.build.releaseInfo.releaseNotes = 'Havuç Gezegeni 0.1.1: yeni kullanıcı eylem varsayılanları ve fare tekerleği kamera düzeltmesi. Kayıtlı kullanıcı ayarları korunur. Eski sunucu kataloğu bu mod sürümünü düşüremez.';
    catalog.revision = Math.max(catalog.revision, 2026120402);
    const contract = { schemaVersion: 1, launcherVersion: LAUNCHER_VERSION,
        status: prepare ? 'awaiting-mod-integrity' : 'metadata-ready', game,
        artifacts: ['release/TikMnG-Setup-8.0.2.exe', 'release/TikMnG-8.0.2-Portable.exe', 'release/latest.yml'],
        rollback: { launcherVersion: '8.0.1', gameVersion: '0.1.0', preserveExistingRelease: true },
        publish: false, verification: 'See verification/*.log and verification/build-result.json; metadata-ready does not mean tested or built.' };
    for (const [key, value] of [['package', pkg], ['lock', lock], ['catalog', catalog], ['published', published], ['contract', contract]]) {
        write(locations[key], value);
    }
    return prepare ? contract : checkRelease(root);
}

if (require.main === module) {
    try {
        const args = process.argv.slice(2), options = {};
        let check = false;
        for (let index = 0; index < args.length; index++) {
            const arg = args[index];
            if (arg === '--prepare') options.prepare = true;
            else if (arg === '--check') check = true;
            else if (['--sha256', '--bytes', '--archive'].includes(arg)) {
                const value = args[++index];
                if (!value || value.startsWith('--')) throw Error('Missing value for ' + arg);
                options[arg.slice(2)] = arg === '--bytes' ? Number(value) : value;
            } else throw Error('Unknown argument: ' + arg);
        }
        if (check && Object.keys(options).length) throw Error('--check must be used alone.');
        const contract = check ? checkRelease() : updateRelease(options);
        console.log(JSON.stringify({ status: contract.status, launcherVersion: contract.launcherVersion, game: contract.game }, null, 2));
    } catch (error) { console.error(error.message); process.exitCode = 1; }
}

module.exports = { updateRelease, checkRelease, LAUNCHER_VERSION, GAME_VERSION, GAME_URL };
