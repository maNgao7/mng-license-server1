'use strict';
// Compile real production sources; call only the status reader against temp
// files. This does not load a game, native hooks, account, token or save.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { spawnSync } = require('node:child_process');
test('native B status expires stale LIVE without treating a fresh IPC heartbeat as LIVE', t => {
  const project = path.resolve(__dirname, '..');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'carrot-native-live-status-'));
  t.after(() => {
    const real = fs.realpathSync(root); assert.equal(path.dirname(real), fs.realpathSync(os.tmpdir()));
    assert.ok(path.basename(real).startsWith('carrot-native-live-status-')); fs.rmSync(real, { recursive: true });
  });
  const references = fs.readFileSync(path.resolve(project, '../../outputs/carrot-planet-preview-0.1.0/qa/round-refill/production-compile.rsp'), 'utf8')
    .split(/\r?\n/).filter(line => line.startsWith('/reference:'));
  assert.equal(references.length, 172);
  const sources = fs.readdirSync(project).filter(file => file.endsWith('.cs')).map(file => path.join(project, file));
  const output = path.join(root, 'native-live-status.dll'), rsp = path.join(root, 'compile.rsp');
  fs.writeFileSync(rsp, ['/nologo', '/utf8output', '/nostdlib', '/target:exe', '/platform:x64', '/main:NativeLiveStatusTests',
    `/out:"${output}"`, ...references, ...sources.map(file => `"${file}"`), `"${path.join(__dirname, 'native-live-status-tests.cs')}"`].join('\n'));
  fs.writeFileSync(path.join(root, 'native-live-status.runtimeconfig.json'), JSON.stringify({ runtimeOptions: {
    tfm: 'net6.0', framework: { name: 'Microsoft.NETCore.App', version: '6.0.0' }
  } }));
  const run = (exe, args) => {
    const result = spawnSync(exe, args, { encoding: 'utf8', windowsHide: true, timeout: 60000 });
    assert.ifError(result.error); assert.equal(result.status, 0, result.stdout + result.stderr); return result.stdout;
  };
  run('C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe', ['/noconfig', '@' + rsp]);
  const result = run('C:/Program Files/dotnet/dotnet.exe', [output, path.join(root, 'control')]);
  assert.match(result, /NATIVE_LIVE_STATUS checks=23 failures=0/); t.diagnostic(result.trim());
});
