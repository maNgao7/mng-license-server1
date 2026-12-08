import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {config, releaseRoot, sourceRoot, sha256, filesUnder, safeChild} from '../package.mjs';
const packageRoot = process.env.LASER_PACKAGE_ROOT || path.join(releaseRoot, 'package');
const readJson = file => JSON.parse(fs.readFileSync(path.join(releaseRoot, file), 'utf8'));

test('portable payload matches manifest and source; entry works without source machine paths', () => {
  const manifest = readJson('package-manifest.json'), descriptor = readJson('package-descriptor.json');
  assert.equal(manifest.entryExe, config.entryExe);
  assert.equal(manifest.liveConnection, 'optional-shared');assert.equal(manifest.sessionOwner,'launcher');
  assert.equal(manifest.persistentQueue, false);
  assert.equal(manifest.runtime.electron, '31.7.7');
  assert.equal(manifest.runtime.electronExeSha256, sha256(path.join(packageRoot, config.entryExe)));
  assert.deepEqual(filesUnder(packageRoot).sort(), manifest.files.map(row => row.path).sort());
  for (const row of manifest.files) {
    const file = safeChild(packageRoot, row.path);
    assert.equal(fs.statSync(file).size, row.bytes, row.path);
    assert.equal(sha256(file), row.sha256, row.path);
  }
  const archive = path.join(releaseRoot, descriptor.asset);
  assert.equal(fs.statSync(archive).size, descriptor.bytes);
  assert.equal(sha256(archive), descriptor.sha256);
  const appRoot = path.join(packageRoot, 'resources/app');
  const entries = filesUnder(appRoot).sort();
  assert.deepEqual(entries, [...config.appFiles].sort());
  const metadata = JSON.parse(fs.readFileSync(path.join(appRoot, 'package.json')));
  assert.equal(metadata.main, 'desktop.cjs');
  assert.equal(metadata.version, manifest.version);
  assert.deepEqual(metadata.dependencies || {}, {});
  for (const row of manifest.sourceFiles) {
    const packed = fs.readFileSync(path.join(appRoot,row.path)), source = fs.readFileSync(path.join(sourceRoot,row.path));
    assert.deepEqual(packed, source, row.path + ' must be byte-identical to reviewed source');
    assert.equal(sha256(path.join(sourceRoot,row.path)), row.sha256);
  }
  const desktop = fs.readFileSync(path.join(appRoot, 'desktop.cjs'), 'utf8');
  assert(!desktop.includes("path.join(__dirname,'qa')"));
  assert(!/[CD]:[\\/]/.test(desktop));
  assert.equal(JSON.parse(fs.readFileSync(path.join(packageRoot,'.tikmng-package.json'))).game, 'lazer-kopru');
});

test('package helper refuses paths outside its owned tree', () => {
  for (const relative of ['..', '../launcher', path.resolve(releaseRoot,'../outside'), '.']) assert.throws(() => safeChild(releaseRoot,relative));
  assert.equal(safeChild(releaseRoot,'package/resources/app/desktop.cjs'), path.join(releaseRoot,'package/resources/app/desktop.cjs'));
});
