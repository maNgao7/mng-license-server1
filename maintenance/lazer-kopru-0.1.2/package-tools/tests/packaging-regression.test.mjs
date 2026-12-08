import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import {execFileSync} from 'node:child_process';
import {config, releaseRoot, sourceRoot, sha256, safeChild} from '../package.mjs';
import {archiveNames, strictNames, createGameLibrary, extractGameArchive} from './launcher-tools.mjs';
import {zipFixture} from './zip-fixture.mjs';

const qa = path.join(releaseRoot, 'qa');
fs.mkdirSync(qa, {recursive: true});
const temporary = prefix => fs.mkdtempSync(path.join(qa, prefix));
const zip = (source, destination) => execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(releaseRoot, 'zip.ps1'), '-Source', source, '-Destination', destination], {windowsHide: true, stdio: 'pipe'});

test('Windows PowerShell 5.1 writer emits canonical local/central names and preserves nested Turkish bytes', async () => {
  const root = temporary('zip-regression-'), source = path.join(root, 'source'), destination = path.join(root, 'test.zip');
  fs.mkdirSync(path.join(source, 'locales'), {recursive: true});
  fs.mkdirSync(path.join(source, 'resources/app/Türkçe boşluk'), {recursive: true});
  const input = {'locales/af.pak': Buffer.from([0, 127, 255, 13, 10]), 'resources/app/Türkçe boşluk/kalp.txt': Buffer.from('AYŞE ♡ DENİZ'), '.marker': Buffer.alloc(0)};
  for (const [name, data] of Object.entries(input)) fs.writeFileSync(path.join(source, name), data);
  zip(source, destination);
  const {names, localNames} = await archiveNames(destination);
  assert.deepEqual(localNames, names);
  assert.deepEqual([...names].sort(), Object.keys(input).sort());
  assert(names.every(name => !name.includes('\\')));
  assert.deepEqual(await strictNames(destination), names);
  const extracted = path.join(root, 'extracted');
  await extractGameArchive(destination, extracted);
  for (const [name, bytes] of Object.entries(input)) assert.deepEqual(fs.readFileSync(path.join(extracted, name)), bytes);
  const before = sha256(destination);
  assert.throws(() => zip(source, destination), /ZIP destination exists/);
  assert.equal(sha256(destination), before, 'Existing artifact is preserved');
  assert.throws(() => zip(source, path.join(source, 'recursive.zip')), /outside its source/);
  assert.equal(fs.existsSync(path.join(source, 'recursive.zip')), false);
});

test('writer rejects directory junctions before creating any artifact', () => {
  const root = temporary('zip-link-'), source = path.join(root, 'source'), external = path.join(root, 'external'), destination = path.join(root, 'test.zip');
  fs.mkdirSync(source); fs.mkdirSync(external);
  fs.writeFileSync(path.join(external, 'private.txt'), 'fixture-only');
  const junction = safeChild(source, 'linked');
  fs.symlinkSync(external, junction, 'junction');
  try {
    assert.throws(() => zip(source, destination), /must not contain links/);
    assert.equal(fs.existsSync(destination), false);
  } finally { fs.unlinkSync(junction); }
});

test('0.1.2 changes only gift widget and atmosphere files; preserves other 0.1.0 assets and manual queue', () => {
  const baseline = JSON.parse(fs.readFileSync(path.join(releaseRoot, 'baseline-0.1.0.json')));
  assert.equal(baseline.published.sha256, 'f808c51ae4047a66991a4327d9f1497e97081a99c49200b4cab5dd95e7bf7fb8');
  const added=['src/gifts.mjs','src/widget-links.mjs','src/runtime/game-live-client.cjs','src/runtime/gift-normalizer.cjs'];
  assert.deepEqual([...baseline.sourceFiles.map(row=>row.path),...added].sort(),[...config.appFiles].sort());
  const changed=new Set(['package.json','desktop.cjs','index.html','style.css','src/app.mjs','src/server.mjs','src/scene.mjs','src/settings.mjs']);
  for (const row of baseline.sourceFiles) {
    if (changed.has(row.path)) continue;
    assert.equal(sha256(safeChild(sourceRoot, row.path)), row.sha256, row.path);
  }
});

test('real Launcher strict preflight still rejects traversal, absolute paths, links and aliases without activation', async t => {
  const root = temporary('installer-security-');
  let bytes;
  const server = http.createServer((_req, res) => res.writeHead(200, {'Content-Length': bytes.length}).end(bytes));
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); });
  const cases = [
    [{name: '../escaped.txt'}], [{name: '..\\escaped.txt'}], [{name: '/escaped.txt'}],
    [{name: 'C:/escaped.txt'}], [{name: 'linked', mode: 0o120777}],
    [{name: 'same.txt'}, {name: 'SAME.txt'}], [{name: 'folder'}, {name: 'folder/child'}]
  ];
  for (const [index, files] of cases.entries()) {
    bytes = zipFixture(files);
    const libraryRoot = safeChild(root, 'case-' + index);
    fs.mkdirSync(libraryRoot);
    let extractionCalled = false;
    const library = createGameLibrary({root: libraryRoot, definitions: {fixture: {id: 'fixture'}},
      validate: () => true,
      getPackage: () => ({version: '0.1.1', url: `http://127.0.0.1:${server.address().port}/bad.zip`, bytes: bytes.length, sha256: crypto.createHash('sha256').update(bytes).digest('hex')}),
      extract: async () => { extractionCalled = true; throw Error('Unsafe archive reached extractor'); }});
    await assert.rejects(library.install('fixture'), /invalid characters|invalid relative path|absolute path|Unsafe path|forbidden|Duplicate archive path|Conflicting archive paths/);
    assert.equal(extractionCalled, false);
    assert.equal(library.state('fixture').installed, false);
    assert.equal(fs.existsSync(path.join(libraryRoot, '.game-library/fixture/active.json')), false);
    assert.equal(fs.existsSync(path.join(root, 'escaped.txt')), false);
  }
});
