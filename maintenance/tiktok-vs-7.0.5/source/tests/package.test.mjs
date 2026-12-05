import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const sourceRoot = fileURLToPath(new URL('../', import.meta.url));
const root = process.env.MNG_TEST_RUNTIME_ROOT ? path.resolve(process.env.MNG_TEST_RUNTIME_ROOT) : sourceRoot;
const payloadRoots = ['.tikmng-package.json', 'package.json', 'server.js', 'gift-runtime.mjs', 'split-bar-runtime.mjs',
    'launcher-live.mjs', 'launcher-live-client.cjs', 'launcher-widget-links.cjs', 'public'];
const sha256 = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
function temporary(t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tikmng-vs-package-'));
    t.after(() => {
        assert.ok(path.resolve(dir).startsWith(path.resolve(os.tmpdir()) + path.sep + 'tikmng-vs-package-'));
        fs.rmSync(dir, { recursive: true, force: true });
    });
    return dir;
}
function payloadFiles() {
    const files = [];
    const visit = relative => {
        const entry = path.join(root, relative);
        if (fs.statSync(entry).isDirectory()) {
            for (const name of fs.readdirSync(entry).sort()) visit(path.join(relative, name));
        } else files.push(relative.split(path.sep).join('/'));
    };
    payloadRoots.forEach(visit);
    return files.sort();
}

// Preview candidates have no published release ZIP. Exercise an actual offline
// ZIP round trip of their complete game payload instead of reading a stale
// 7.0.4 release manifest. Dependencies use the existing shared runtime and are
// resolved below; this test does not produce a Launcher distribution.
test('7.0.5 candidate payload ZIP hash/bytes and every extracted entry match the source manifest', { timeout: 30000 }, t => {
    const marker = JSON.parse(fs.readFileSync(path.join(root, '.tikmng-package.json')));
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json')));
    assert.deepEqual(marker, { id: 'tiktok-vs', version: '7.0.5' });
    assert.equal(pkg.version, '7.0.5');
    assert.equal(pkg.main, 'server.js');
    const require = createRequire(path.join(root, 'package.json'));
    for (const dependency of Object.keys(pkg.dependencies)) assert.ok(fs.existsSync(require.resolve(dependency)), dependency);
    const files = payloadFiles();
    assert.ok(files.includes('split-bar-runtime.mjs'));
    assert.ok(files.includes('public/widget-split.html'));
    assert.ok(files.includes('public/split/control.js'));
    assert.ok(files.includes('public/split/profile-picker.js'));
    for (const relative of files) {
        assert.ok(!relative.split('/').some(segment => ['tests', '.avatar-cache', '.cache', '.git'].includes(segment)), relative);
        assert.ok(!/^\.(?:coin-data|gift-slots|gift-catalog|bar-config)\.json$/.test(relative), relative);
        assert.notEqual(relative, 'euler-api-key.txt');
    }
    const dir = temporary(t);
    const manifest = files.map(relative => {
        const bytes = fs.readFileSync(path.join(root, relative));
        return { path: relative, bytes: bytes.length, sha256: sha256(bytes) };
    });
    const archive = path.join(dir, 'tiktok-vs-7.0.5-preview-payload.zip');
    const extracted = path.join(dir, 'runtime');
    const python = 'D:/TikMnG-GitHub-Araclari/gdtoolkit-runtime-4.5.0/Scripts/python.exe';
    const result = spawnSync(python, ['-c', `
import hashlib, json, pathlib, sys, zipfile
request = json.load(sys.stdin)
source = pathlib.Path(request['root'])
archive = pathlib.Path(request['archive'])
target = pathlib.Path(request['extracted'])
with zipfile.ZipFile(archive, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=1) as output:
    for name in request['files']:
        output.write(source / name, name)
with zipfile.ZipFile(archive) as package:
    assert package.testzip() is None
    assert sorted(package.namelist()) == request['files']
    for name in package.namelist():
        assert (target / name).resolve().is_relative_to(target.resolve())
    package.extractall(target)
with archive.open('rb') as handle:
    digest = hashlib.file_digest(handle, 'sha256').hexdigest()
print(json.dumps({'sha256': digest, 'bytes': archive.stat().st_size, 'entries': len(request['files'])}))
`], { input: JSON.stringify({ root, archive, extracted, files }), encoding: 'utf8', windowsHide: true, timeout: 25000 });
    assert.equal(result.status, 0, result.error?.message || result.stderr);
    const zipped = JSON.parse(result.stdout);
    assert.equal(zipped.entries, manifest.length);
    assert.equal(zipped.bytes, fs.statSync(archive).size);
    assert.equal(zipped.sha256, sha256(fs.readFileSync(archive)));
    for (const item of manifest) {
        const bytes = fs.readFileSync(path.join(extracted, item.path));
        assert.equal(bytes.length, item.bytes, item.path);
        assert.equal(sha256(bytes), item.sha256, item.path);
    }
    assert.deepEqual(JSON.parse(fs.readFileSync(path.join(extracted, '.tikmng-package.json'))), marker);
});

test('candidate HTML scripts parse and every bundled catalog gift has its local image', () => {
    for (const name of ['index.html', 'widget.html', 'widget-vs.html', 'widget-split.html', 'widget-vs-winners.html', 'widget-leaderboard.html']) {
        const html = fs.readFileSync(path.join(root, 'public', name), 'utf8');
        for (const match of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) new vm.Script(match[1], { filename: name });
    }
    const catalog = JSON.parse(fs.readFileSync(path.join(root, 'public/assets/gift-images/katalog_tam.json')));
    assert.equal(catalog.length, 686);
    assert.equal(new Set(catalog.map(gift => String(gift.id))).size, catalog.length);
    for (const item of catalog) {
        assert.ok(item.id && item.name && item.file, JSON.stringify(item));
        assert.ok(fs.statSync(path.join(root, 'public/assets/gift-images', item.file)).size > 0, item.file);
    }
    for (const id of ['5655', '5269', '9101']) assert.ok(catalog.some(gift => String(gift.id) === id), id);
});

test('split widget exactly matches a fresh build of the preserved VS template', t => {
    const dir = temporary(t);
    for (const relative of ['build-split-widget.mjs', 'public/widget-vs.html', 'public/split/preserved-widget.css', 'public/split/preserved-widget.js', 'public/assets/tikmng-logo.png']) {
        const target = path.join(dir, relative);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.copyFileSync(path.join(sourceRoot, relative), target);
    }
    const result = spawnSync(process.execPath, ['build-split-widget.mjs'], { cwd: dir, encoding: 'utf8', windowsHide: true, timeout: 5000 });
    assert.equal(result.status, 0, result.error?.message || result.stderr);
    assert.equal(fs.readFileSync(path.join(dir, 'public/widget-split.html'), 'utf8'), fs.readFileSync(path.join(root, 'public/widget-split.html'), 'utf8'));
});
