import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import {config, releaseRoot, sha256, safeChild, filesUnder} from '../package.mjs';
import {launcherRoot, requireLauncher, createGameLibrary, extractGameArchive, archiveNames, strictNames} from './launcher-tools.mjs';

const qa = path.join(releaseRoot, 'qa');
fs.mkdirSync(qa, {recursive: true});
const descriptor = JSON.parse(fs.readFileSync(path.join(releaseRoot, 'package-descriptor.json')));
const manifest = JSON.parse(fs.readFileSync(path.join(releaseRoot, 'package-manifest.json')));
const archive = safeChild(releaseRoot, descriptor.asset);
assert.equal(fs.statSync(archive).size, descriptor.bytes);
assert.equal(sha256(archive), descriptor.sha256);
const {names, localNames} = await archiveNames(archive);
assert.deepEqual(localNames, names);
assert(names.every(name => !name.includes('\\') && !name.startsWith('/') && !name.split('/').includes('..')));
assert.deepEqual([...names].sort(), manifest.files.map(row => row.path).sort());
assert.deepEqual(await strictNames(archive), names);
const strictExtractPath = fs.mkdtempSync(path.join(qa, 'strict-extract-'));
await extractGameArchive(archive, strictExtractPath);
const requests = [];
const server = http.createServer((req, res) => {
  requests.push({method: req.method, url: req.url});
  if (req.url !== '/' + descriptor.asset) return res.writeHead(404).end();
  res.writeHead(200, {'Content-Length': descriptor.bytes, 'Content-Type': 'application/zip', ETag: '"' + descriptor.sha256 + '"'});
  fs.createReadStream(archive).pipe(res);
});
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
try {
  const root = fs.mkdtempSync(path.join(qa, 'Kurulum Türkçe boşluk '));
  const pkg = {...descriptor, url: `http://127.0.0.1:${server.address().port}/${descriptor.asset}`};
  const progress = [];
  const options = {root, definitions: {'lazer-kopru': {id: 'lazer-kopru', klasor: 'lazer-kopru'}},
    validate: dir => requireLauncher('./lib/two-new-games.cjs').validatePackageDirectory(dir, config.game),
    extract: extractGameArchive,
    getPackage: () => pkg,
    onProgress: event => { if (progress.at(-1)?.phase !== event.phase) progress.push({phase: event.phase, message: event.message}); }
  };
  // Same validator and guarded extractor as Launcher main.js: real download,
  // SHA/size validation, strict preflight, extract-zip and atomic activation.
  const library = createGameLibrary(options);
  const installed = await library.install('lazer-kopru');
  assert.equal(installed.installed, true);
  assert.equal(installed.installedVersion, config.version);
  const installedPath = installed.path;
  assert.deepEqual(filesUnder(installedPath).sort(), manifest.files.map(row => row.path).sort());
  for (const row of manifest.files) {
    if (row.path === '.tikmng-package.json') continue; // Launcher owns its install receipt.
    const file = safeChild(installedPath, row.path);
    assert.equal(fs.statSync(file).size, row.bytes, row.path);
    assert.equal(sha256(file), row.sha256, row.path);
  }
  const receipt = JSON.parse(fs.readFileSync(path.join(installedPath, '.tikmng-package.json')));
  assert.equal(receipt.game, config.game);
  assert.equal(receipt.version, config.version);
  const reopened = createGameLibrary(options);
  assert.equal(reopened.state(config.game).installedVersion, config.version);
  assert.equal(reopened.pathFor(config.game), installedPath);
  const requestCount = requests.length;
  await reopened.install(config.game);
  assert.equal(requests.length, requestCount, 'Already installed version is not downloaded twice');
  assert(requests.some(req => req.method === 'GET'));
  assert.equal(fs.readdirSync(path.join(root, '.game-library/lazer-kopru/staging')).length, 0);
  const report = {result: 'passed', archive: descriptor, launcherVersion: '8.0.2', launcherRoot,
    dependencies: {extractZip: requireLauncher('extract-zip/package.json').version, yauzl: requireLauncher('yauzl/package.json').version},
    delivery: 'real Launcher installer over loopback HTTP; final asset is not published yet',
    rawCentralNames: names.length, rawLocalNames: localNames.length, backslashNames: 0,
    strictExtractPath, installedPath, root, progress, requests,
    checks: ['raw local and central entry names agree', 'all names canonical', 'strict yauzl accepts all entries',
      'guarded extract-zip extraction', 'real download/hash/extract/activate path', 'all installed payload hashes match',
      'library restart resolves installed version', 'repeat install performs no second download', 'staging cleared']};
  fs.writeFileSync(path.join(qa, 'installer-report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({result: report.result, installedPath, entries: names.length, backslashNames: 0, requests: requests.length}));
} finally {
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
}
