'use strict';
// Orchestrates the REAL C# fingerprint under installed CoreCLR. No JS hash-policy
// mirror, native pointer bridge, game process, SDK installation or live save writes.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const project = path.resolve(__dirname, '..');
const workspace = path.resolve(project, '..', '..');
const qaBase = path.join(workspace, 'outputs', 'carrot-planet-preview-0.1.0', 'qa');
const qa = path.join(qaBase, 'checkpoint-fingerprint');
const references = path.join(qaBase, 'native-game', 'dotnet');
const compiler = 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe';
const dotnet = 'C:/Program Files/dotnet/dotnet.exe';
const powershell = 'C:/Windows/System32/WindowsPowerShell/v1.0/powershell.exe';
const planet = path.resolve(process.argv[2] || path.join(qaBase, 'native-features-v9-data', 'slot1', 'planet.json'));
const backup = path.resolve(process.argv[3] || planet + '.bak');
const sources = [path.join(project, 'CheckpointFingerprint.cs'), path.join(__dirname, 'native-checkpoint-fingerprint-tests.cs')];
const fixtures = path.join(qa, 'fixtures-' + crypto.randomUUID());
const report = { scope: 'real CoreCLR C# fingerprint on complete native v9 JSON snapshots and mutations', steps: [], unverified: ['Native final close/reopen', 'Native pointer/ABI bridge', 'Actual NativeHelpers, profile and real LIVE'] };
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const hashes = files => Object.fromEntries(files.map(file => [file, hash(file)]));
const psQuote = value => "'" + value.replace(/'/g, "''") + "'";

function run(name, executable, args) {
  const result = spawnSync(executable, args, { cwd: workspace, encoding: 'utf8', windowsHide: true, timeout: 60000, maxBuffer: 4 * 1024 * 1024 });
  const output = (result.stdout || '') + (result.stderr || '');
  const log = path.join(qa, name + '.log');
  fs.writeFileSync(log, output);
  report.steps.push({ name, exitCode: result.status, log, error: result.error?.message });
  console.log(`${name}: exit=${result.status}`);
  if (result.error || result.status !== 0) throw new Error(`${name} failed: ${result.error?.message || ''}\n${output}`);
  return output;
}

fs.mkdirSync(qa, { recursive: true });
let exitCode = 1;
try {
  report.sourceHashes = hashes([...sources, __filename]);
  report.snapshotHashes = hashes([planet, backup]);
  const runtimes = run('runtimes', dotnet, ['--list-runtimes']);
  assert.match(runtimes, /Microsoft\.NETCore\.App 6\./, 'Installed .NET 6 runtime required');
  const command = `$ErrorActionPreference='Stop'; $files=@(Get-ChildItem -LiteralPath ${psQuote(references)} -Filter '*.dll' -File | Where-Object { try { [Reflection.AssemblyName]::GetAssemblyName($_.FullName) | Out-Null; $true } catch { $false } }); ConvertTo-Json -InputObject @($files.FullName) -Compress`;
  const refs = JSON.parse(run('references', powershell, ['-NoProfile', '-Command', command]).replace(/^\uFEFF/, ''));
  assert.ok(refs.length > 100 && refs.every(file => path.isAbsolute(file)), 'Existing absolute managed runtime references required');
  report.referenceCount = refs.length;
  report.jsonReference = { file: path.join(references, 'System.Text.Json.dll'), sha256: hash(path.join(references, 'System.Text.Json.dll')) };
  const assembly = path.join(qa, 'checkpoint-fingerprint-tests.dll');
  const response = path.join(qa, 'compile.rsp');
  fs.writeFileSync(response, ['/nologo', '/utf8output', '/nostdlib', '/target:exe', '/platform:x64', '/main:NativeCheckpointFingerprintRegression',
    `/out:"${assembly}"`, ...refs.map(file => `/reference:"${file}"`), ...sources.map(file => `"${file}"`)].join('\n'));
  fs.writeFileSync(path.join(qa, 'checkpoint-fingerprint-tests.runtimeconfig.json'), JSON.stringify({ runtimeOptions: { tfm: 'net6.0', framework: { name: 'Microsoft.NETCore.App', version: '6.0.0' } } }, null, 2));
  run('compile', compiler, ['/noconfig', '@' + response]);
  const output = run('fingerprint-tests', dotnet, [assembly, planet, backup, fixtures]);
  const line = output.split(/\r?\n/).find(value => value.startsWith('FINGERPRINT_RESULT '));
  assert.ok(line, 'Actual C# result missing');
  report.result = JSON.parse(line.slice('FINGERPRINT_RESULT '.length));
  assert.equal(report.result.failures, 0);
  assert.deepEqual(hashes([...sources, __filename]), report.sourceHashes, 'Sources changed during check');
  assert.deepEqual(hashes([planet, backup]), report.snapshotHashes, 'Original v9 snapshots changed during check');
  report.sourcesStable = report.snapshotsUnchanged = true;
  console.log(`CARROT_CHECKPOINT_FINGERPRINT checks=${report.result.checks} failures=0; references=${refs.length}; ${report.result.runtime}`);
  exitCode = 0;
} catch (error) {
  report.error = error.stack;
  console.error(error.stack);
} finally {
  if (fs.existsSync(fixtures)) {
    assert.equal(path.dirname(path.resolve(fixtures)), path.resolve(qa));
    assert.ok(path.basename(fixtures).startsWith('fixtures-'));
    fs.rmSync(fixtures, { recursive: true });
  }
  report.exitCode = exitCode;
  fs.writeFileSync(path.join(qa, 'results.json'), JSON.stringify(report, null, 2));
  process.exitCode = exitCode;
}
