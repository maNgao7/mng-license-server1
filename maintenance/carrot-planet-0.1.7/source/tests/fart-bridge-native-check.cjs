'use strict';
// C#5 bridge/GameControl integration only. NativeFart is a controllable double;
// this does not verify flight, audio, physics, native ABI or real LIVE.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const project = path.resolve(__dirname, '..');
const workspace = path.resolve(project, '..', '..');
const root = path.join(workspace, 'outputs/carrot-planet-preview-0.1.0/qa');
const qa = path.join(root, 'fart-bridge-' + crypto.randomUUID());
const references = fs.readFileSync(path.join(root, 'round-refill/production-compile.rsp'), 'utf8')
  .split(/\r?\n/).filter(line => line.startsWith('/reference:'));
assert.equal(references.length, 172, 'Use the existing managed runtime references');
const sources = ['GameControl.cs', 'WorkJournal.cs', 'ToolProgression.cs', 'tests/fart-bridge-native-tests.cs'].map(file => path.join(project, file));
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const hashes = () => Object.fromEntries(sources.map(file => [file, hash(file)]));
const before = hashes();
fs.mkdirSync(qa, { recursive: true });
const assembly = path.join(qa, 'fart-bridge-tests.dll');
const response = path.join(qa, 'compile.rsp');
fs.writeFileSync(response, ['/nologo', '/utf8output', '/nostdlib', '/langversion:5', '/target:exe', '/platform:x64',
  `/out:"${assembly}"`, ...references, ...sources.map(file => `"${file}"`)].join('\n'));
fs.writeFileSync(path.join(qa, 'fart-bridge-tests.runtimeconfig.json'), JSON.stringify({ runtimeOptions: {
  tfm: 'net6.0', framework: { name: 'Microsoft.NETCore.App', version: '6.0.0' }
} }));
function run(name, exe, args) {
  const result = spawnSync(exe, args, { encoding: 'utf8', windowsHide: true, timeout: 60000 });
  const output = (result.stdout || '') + (result.stderr || '');
  fs.writeFileSync(path.join(qa, name + '.log'), output);
  console.log(`${name}: exit=${result.status}`);
  assert.ifError(result.error);assert.equal(result.status, 0, output);
  return output;
}
run('compile', 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe', ['/noconfig', '@' + response]);
const output = run('tests', 'C:/Program Files/dotnet/dotnet.exe', [assembly, path.join(qa, 'fixtures')]);
assert.match(output, /CARROT_FART_BRIDGE_NATIVE checks=\d+ failures=0/);
assert.deepEqual(hashes(), before, 'Source changed during this test');
fs.writeFileSync(path.join(qa, 'results.json'), JSON.stringify({ status: 'passed', sourceHashes: before, referenceCount: references.length,
  languageVersion: 5, output, unverified: ['Native flight/audio/physics/UI and real LIVE', 'Full release gate: Main owns acceptance'] }, null, 2));
console.log(output.trim());console.log(`Evidence: ${qa}`);
