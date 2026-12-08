'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DEFAULT_LICENSE_SERVER, resolveLicenseServer } = require('../lib/license-server.cjs');

function fixture(entries = {}, env = {}) {
    const folders = ['resources', 'app', 'cwd', 'userData'].map(name => path.resolve('fixture', name));
    const files = new Map(Object.entries(entries).map(([name, value]) =>
        [path.join(path.resolve('fixture', name), 'license-server.txt'), value]));
    const reads = [];
    const options = { env, resourcesPath: folders[0], appPath: folders[1], cwd: folders[2], userDataPath: folders[3],
        readFile(file) {
            reads.push(file);
            if (!files.has(file)) throw Object.assign(new Error('Missing fixture file'), { code: 'ENOENT' });
            const value = files.get(file);
            if (value instanceof Error) throw value;
            return value;
        } };
    return { resolve: () => resolveLicenseServer(options), reads, files, folders };
}

test('fresh installation with all config files missing uses the trusted production HTTPS origin', () => {
    const f = fixture();
    assert.equal(f.resolve(), 'https://mng-license-server1.onrender.com');
    assert.deepEqual(f.reads, f.folders.map(folder => path.join(folder, 'license-server.txt')));
});

test('explicit environment URL precedes every file and retains local test overrides', () => {
    for (const value of ['http://127.0.0.1:43210', 'http://localhost:4000', 'https://test.example/base']) {
        const f = fixture({ resources: 'https://resources.example' }, { MNG_LICENSE_SERVER: value });
        assert.equal(f.resolve(), value);
        assert.deepEqual(f.reads, []);
    }
});

test('file precedence stays resources, bundled app, working directory, then user data', () => {
    const sources = ['resources', 'app', 'cwd', 'userData'];
    for (let first = 0; first < sources.length; first++) {
        const entries = Object.fromEntries(sources.slice(first).map(name => [name, `https://${name.toLowerCase()}.example/`]));
        const f = fixture(entries);
        assert.equal(f.resolve(), `https://${sources[first].toLowerCase()}.example`);
        assert.equal(f.reads.length, first + 1);
    }
});

test('Windows BOM, whitespace and trailing slashes normalize in environment and file values', () => {
    const value = '\uFEFF \r\n https://mng-license-server1.onrender.com/// \t\r\n';
    assert.equal(fixture({}, { MNG_LICENSE_SERVER: value }).resolve(), DEFAULT_LICENSE_SERVER);
    assert.equal(fixture({ resources: value }).resolve(), DEFAULT_LICENSE_SERVER);
});

test('malformed configuration never invents a localhost fallback', () => {
    for (const invalid of ['', '   ', 'not a URL', '//example.com', 'https://', 'https://bad host',
        'https://example.com:99999', 'ftp://example.com', 'file:///C:/test',
        'https://example.com\nother', 'https://example.com\\path',
        'https://example.com?private=fixture', 'https://example.com#fragment']) {
        const f = fixture({ resources: invalid, app: invalid, cwd: invalid, userData: invalid },
            { MNG_LICENSE_SERVER: invalid });
        assert.equal(f.resolve(), DEFAULT_LICENSE_SERVER);
    }
});

test('credential-bearing URLs are discarded for both environment and files', () => {
    for (const invalid of ['https://user:fixture@example.com', 'https://user@example.com',
        'http://user:fixture@localhost:4000', 'https://user%3Afixture@example.com']) {
        assert.equal(fixture({ resources: invalid }, { MNG_LICENSE_SERVER: invalid }).resolve(), DEFAULT_LICENSE_SERVER);
    }
});

test('invalid high-priority values and unreadable files preserve the next valid source', () => {
    const f = fixture({ resources: new Error('Unreadable fixture'), app: 'invalid', cwd: 'https://cwd.example' },
        { MNG_LICENSE_SERVER: 'https://user:fixture@example.com' });
    assert.equal(f.resolve(), 'https://cwd.example');
    assert.equal(f.reads.length, 3);
});

test('external repair file is reread without restarting or caching an old address', () => {
    const f = fixture();
    assert.equal(f.resolve(), DEFAULT_LICENSE_SERVER);
    f.files.set(path.join(f.folders[0], 'license-server.txt'), 'https://repaired.example');
    assert.equal(f.resolve(), 'https://repaired.example');
});

test('non-Electron callers can omit resources and user-data directories', () => {
    assert.equal(resolveLicenseServer({ env: {}, resourcesPath: undefined, appPath: '', cwd: '',
        readFile() { throw new Error('No configuration'); } }), DEFAULT_LICENSE_SERVER);
});

test('release source supplies the production config and includes config plus resolver in packaging', () => {
    const root = path.resolve(__dirname, '..');
    assert.equal(fs.readFileSync(path.join(root, 'license-server.txt'), 'utf8').trim(), DEFAULT_LICENSE_SERVER);
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    assert.ok(manifest.build.files.includes('license-server.txt'));
    assert.ok(manifest.build.files.includes('lib/**/*'));
    const source = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
    assert.match(source, /require\('\.\/lib\/license-server\.cjs'\)\.resolveLicenseServer/);
    assert.doesNotMatch(source, /return\s+["']http:\/\/localhost:4000["']/);
});
