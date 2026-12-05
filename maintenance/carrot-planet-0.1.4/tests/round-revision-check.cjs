'use strict';
// Bounded offline checks. Reuse the existing round-refill reference response file
// and runtimeconfig; never build/stage the mod, use live saves or launch a game.
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const project = path.resolve(__dirname, '..');
const workspace = path.resolve(project, '..', '..');
const qa = path.join(workspace, 'outputs/carrot-planet-preview-0.1.0/qa/round-refill');
const runRoot = path.join(qa, 'revision-' + crypto.randomUUID());
const compiler = 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe';
const dotnet = 'C:/Program Files/dotnet/dotnet.exe';
const specs = {
  persistence: { main: 'RoundPersistenceRegression', sources: ['RoundSettings.cs', 'RoundProgress.cs', 'tests/round-persistence-tests.cs'], pattern: /CARROT_ROUND_PERSISTENCE mode=\S+ checks=(\d+) failures=0/g },
  'native-reset': { main: 'NativeRoundResetRegression', sources: ['NativeRoundReset.cs', 'tests/native-round-reset-tests.cs'], pattern: /CARROT_NATIVE_ROUND_RESET checks=(\d+) failures=0/g },
  refill: { main: 'RoundRefillRegression', sources: ['WorldSetup.cs', 'RoundFinish.cs', 'RoundCountdown.cs', 'tests/round-refill-tests.cs'], pattern: /CARROT_ROUND_REFILL checks=(\d+) failures=0/g }
};
const selected = process.argv.slice(2);
if (!selected.length) selected.push(...Object.keys(specs));
assert.ok(selected.every(name => Object.hasOwn(specs, name)) && new Set(selected).size === selected.length, 'Use unique suite names: persistence native-reset refill');
const hash = file => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const hashes = files => Object.fromEntries(files.map(file => [file, hash(file)]));
const report = { scope: 'real C#5/CoreCLR round persistence; bounded native transport and existing refill harness', startedAt: new Date().toISOString(), steps: [], suites: [],
  unverified: ['Real native ABI/IL2CPP and million-carrot player reset', 'Actual UI/presentation, save/reopen and LIVE', 'Full release gate (Main owns final acceptance)'] };

function run(name, executable, args) {
  const result = spawnSync(executable, args, { cwd: workspace, encoding: 'utf8', windowsHide: true, timeout: 60000, maxBuffer: 2 * 1024 * 1024 });
  const output = (result.stdout || '') + (result.stderr || '');
  const log = path.join(runRoot, name + '.log'); fs.writeFileSync(log, output);
  report.steps.push({ name, exitCode: result.status, log, error: result.error?.message });
  console.log(`${name}: exit=${result.status}`);
  if (result.error || result.status !== 0) throw new Error(`${name} failed: ${result.error?.message || ''}\n${output}`);
  return output;
}

fs.mkdirSync(runRoot, { recursive: true });
let exitCode = 1;
try {
  const helper = path.join(qa, 'production-compile.rsp');
  const runtimeconfig = path.join(qa, 'round-queue-tests.runtimeconfig.json');
  const references = fs.readFileSync(helper, 'utf8').split(/\r?\n/).filter(line => line.startsWith('/reference:'));
  assert.equal(references.length, 172, 'Reuse the installed 172 managed references');
  const referenceFiles = references.map(line => /^\/reference:"(.+)"$/.exec(line)?.[1]);
  assert.ok(referenceFiles.every(file => file && path.isAbsolute(file) && fs.existsSync(file)), 'Existing absolute reference paths required');
  assert.equal(JSON.parse(fs.readFileSync(runtimeconfig, 'utf8')).runtimeOptions.framework.name, 'Microsoft.NETCore.App');
  assert.match(JSON.parse(fs.readFileSync(runtimeconfig, 'utf8')).runtimeOptions.framework.version, /^6\./);
  report.referenceCount = references.length; report.compiler = compiler; report.languageVersion = 5;
  report.helperHashes = hashes([helper, runtimeconfig]);
  report.referenceHashes = hashes(referenceFiles);
  report.runnerHash = hash(__filename);
  const runtimes = run('runtimes', dotnet, ['--list-runtimes']);
  assert.match(runtimes, /Microsoft\.NETCore\.App 6\./, 'Installed .NET 6 required');
  let failed = false;
  for (const name of selected) {
    const spec = specs[name]; const sources = spec.sources.map(file => path.join(project, file));
    const suite = { name, sourceHashes: hashes(sources), status: 'running' }; report.suites.push(suite);
    try {
      const assembly = path.join(runRoot, name + '-tests.dll');
      const response = path.join(runRoot, name + '-compile.rsp');
      fs.writeFileSync(response, ['/nologo', '/utf8output', '/nostdlib', '/langversion:5', '/target:exe', '/platform:x64', `/main:${spec.main}`,
        `/out:"${assembly}"`, ...references, ...sources.map(file => `"${file}"`)].join('\n'));
      fs.copyFileSync(runtimeconfig, path.join(runRoot, name + '-tests.runtimeconfig.json'));
      run(name + '-compile', compiler, ['/noconfig', '@' + response]);
      let output;
      if (name === 'persistence') {
        const fixtures = path.join(runRoot, 'persistence-fixtures');
        output = run('persistence-suite', dotnet, [assembly, 'suite', fixtures]);
        output += run('persistence-seed', dotnet, [assembly, 'seed', fixtures]);
        output += run('persistence-reopen', dotnet, [assembly, 'reopen', fixtures]);
      } else output = run(name + '-tests', dotnet, [assembly, path.join(runRoot, name + '-fixtures')]);
      const matches = [...output.matchAll(spec.pattern)];
      assert.equal(matches.length, name === 'persistence' ? 3 : 1, 'Actual C# result lines required');
      suite.checks = matches.reduce((sum, match) => sum + Number(match[1]), 0);
      assert.deepEqual(hashes(sources), suite.sourceHashes, 'Sources changed during suite; rerun affected suite after edits settle');
      suite.sourcesStable = true; suite.status = 'passed';
      console.log(`${name}: checks=${suite.checks} failures=0`);
    } catch (error) {
      failed = true; suite.status = 'failed'; suite.error = error.stack; console.error(error.stack);
    }
  }
  assert.deepEqual(hashes(Object.keys(report.helperHashes)), report.helperHashes, 'Existing QA helpers changed');
  assert.deepEqual(hashes(referenceFiles), report.referenceHashes, 'Managed references changed');
  assert.equal(hash(__filename), report.runnerHash, 'Runner changed during checks');
  report.totalChecks = report.suites.reduce((sum, suite) => sum + (suite.status === 'passed' ? suite.checks : 0), 0);
  exitCode = failed ? 1 : 0;
} catch (error) { report.error = error.stack; console.error(error.stack); }
finally {
  report.exitCode = exitCode; report.finishedAt = new Date().toISOString();
  const resultFile = path.join(runRoot, 'results.json'); fs.writeFileSync(resultFile, JSON.stringify(report, null, 2));
  console.log(`CARROT_ROUND_REVISION checks=${report.totalChecks || 0} exit=${exitCode} report=${resultFile}`);
  process.exitCode = exitCode;
}
