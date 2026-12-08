import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {parseArgs} from 'node:util';

export const releaseRoot = path.dirname(fileURLToPath(import.meta.url));
const previewSourceRoot = path.resolve(releaseRoot, '../lazer-kopru-onizleme');
export const sourceRoot = fs.existsSync(previewSourceRoot) ? previewSourceRoot : path.resolve(releaseRoot, '../source');
export const config = JSON.parse(fs.readFileSync(path.join(releaseRoot, 'package-config.json'), 'utf8'));
export const sha256 = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const writeJson = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
export function filesUnder(directory, prefix = '') {
  return fs.readdirSync(directory, {withFileTypes: true}).sort((a,b) => a.name.localeCompare(b.name)).flatMap(entry => {
    if (entry.isSymbolicLink()) throw Error('Package inputs must not contain links: ' + entry.name);
    const relative = prefix + entry.name;
    return entry.isDirectory() ? filesUnder(path.join(directory, entry.name), relative + '/') : [relative];
  });
}
export function safeChild(root, relative) {
  const target = path.resolve(root, relative), rel = path.relative(root, target);
  if (!rel || rel === '..' || rel.startsWith('..' + path.sep) || path.isAbsolute(rel)) throw Error('Path outside package workspace: ' + relative);
  return target;
}

export async function buildPackage({electronDist = config.electronDist} = {}) {
  const runtimeExe = path.join(electronDist, 'electron.exe');
  if (fs.readFileSync(path.join(electronDist, 'version'), 'utf8').trim() !== config.electronVersion) throw Error('Use the verified Electron ' + config.electronVersion + ' runtime.');
  const pe = fs.readFileSync(runtimeExe);
  if (pe.readUInt16LE(pe.readUInt32LE(0x3c) + 4) !== 0x8664) throw Error('Windows x64 Electron is required.');
  const packageRoot = safeChild(releaseRoot, 'package'), archive = safeChild(releaseRoot, config.archive);
  if (fs.existsSync(packageRoot) || fs.existsSync(archive)) throw Error('Package output exists. Preserve it; choose a new release workspace for a rebuild.');
  const metadata = JSON.parse(fs.readFileSync(path.join(sourceRoot, 'package.json'), 'utf8'));
  if (metadata.version !== config.version || metadata.main !== 'desktop.cjs') throw Error('Source entry/version differs from package contract.');
  const qa = path.join(releaseRoot, 'qa');
  fs.mkdirSync(qa, {recursive: true});
  const staging = fs.mkdtempSync(path.join(qa, 'build-'));
  try {
    for (const relative of config.appFiles) {
      const from = safeChild(sourceRoot, relative), to = safeChild(staging, relative);
      fs.mkdirSync(path.dirname(to), {recursive: true});
      fs.copyFileSync(from, to);
    }
    fs.mkdirSync(packageRoot);
    for (const entry of fs.readdirSync(electronDist, {withFileTypes: true})) {
      if (entry.name === 'electron.exe' || entry.name === 'resources') continue;
      fs.cpSync(path.join(electronDist, entry.name), path.join(packageRoot, entry.name), {recursive: true, dereference: false});
    }
    fs.copyFileSync(runtimeExe, path.join(packageRoot, config.entryExe));
    fs.mkdirSync(path.join(packageRoot, 'resources'));
    fs.cpSync(staging, path.join(packageRoot, 'resources/app'), {recursive: true});
    fs.copyFileSync(path.join(releaseRoot, 'KULLANIM.txt'), path.join(packageRoot, 'KULLANIM.txt'));
    writeJson(path.join(packageRoot, '.tikmng-package.json'), {schema: 1, game: config.game, version: config.version, entryExe: config.entryExe});
    const sourceFiles = config.appFiles.map(relative => ({path: relative, bytes: fs.statSync(path.join(sourceRoot, relative)).size, sha256: sha256(path.join(sourceRoot, relative))}));
    const files = filesUnder(packageRoot).map(relative => ({path: relative, bytes: fs.statSync(path.join(packageRoot, relative)).size, sha256: sha256(path.join(packageRoot, relative))}));
    writeJson(path.join(releaseRoot, 'package-manifest.json'), {
      schemaVersion: 1, game: config.game, title: config.title, version: config.version,
      platform: config.platform, entryExe: config.entryExe, appEntry: 'resources/app/desktop.cjs', launchArgs: [], workingDirectory: '.',
      readyMarker: 'TIKMNG_GAME_READY lazer-kopru',
      mode: 'manual', liveConnection: 'optional-shared', sessionOwner: 'launcher',
      userData: '%APPDATA%/TikMnG-Lazer-Kopru-Onizleme',
      settings: 'settings/settings-v1.json', settingsSchema: 1, persistentQueue: false,
      runtime: {electron: config.electronVersion, electronExeSha256: sha256(runtimeExe), three: '0.170.0', font: 'Noto Sans Regular'},
      buildTools: {node: process.versions.node, archive: 'System.IO.Compression.ZipArchive; explicit canonical forward-slash entry names'}, sourceFiles, files
    });
    execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(releaseRoot, 'zip.ps1'), '-Source', packageRoot, '-Destination', archive], {stdio: 'inherit', windowsHide: true});
    const descriptor = {version: config.version, asset: config.archive, bytes: fs.statSync(archive).size, sha256: sha256(archive)};
    writeJson(path.join(releaseRoot, 'package-descriptor.json'), descriptor);
    fs.writeFileSync(path.join(releaseRoot, config.archive + '.sha256'), descriptor.sha256 + '  ' + config.archive + '\n');
    console.log(JSON.stringify({result: 'prepared-locally', ...descriptor, entryExe: config.entryExe, files: files.length}));
  } finally {
    const checked = safeChild(qa, path.basename(staging));
    fs.rmSync(checked, {recursive: true, force: true});
  }
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const {values} = parseArgs({options: {'electron-dist': {type: 'string'}}});
  await buildPackage({electronDist: values['electron-dist']});
}
