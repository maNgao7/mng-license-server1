'use strict';
// Production menu behavior with an in-memory UI. Native/UI/LIVE need in-game QA.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const project = path.resolve(__dirname, '..');
const game = path.resolve(project, '../../outputs/carrot-planet-preview-0.1.0/game');
const qa = path.resolve(game, '../qa/menu-input');
fs.mkdirSync(qa, { recursive: true });
const output = path.join(qa, 'menu-input-tests.dll');
// Reuse the references already verified by the full managed build.
const response = fs.readFileSync(path.resolve(game, '../qa/round-refill/production-compile.rsp'), 'utf8')
  .split(/\r?\n/).filter(line => line.startsWith('/reference:'));
assert.equal(response.length, 172);
const source = path.join(project, 'NativeMenu.cs');
const hash = () => crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex');
const before = hash();
const rsp = path.join(qa, 'compile.rsp');
fs.writeFileSync(rsp, ['/nologo', '/noconfig', '/nostdlib', '/langversion:5', '/target:exe',
  `/out:"${output}"`, ...response, `"${source}"`, `"${path.join(__dirname, 'menu-input-tests.cs')}"`].join('\n'));
fs.writeFileSync(path.join(qa, 'menu-input-tests.runtimeconfig.json'), JSON.stringify({
  runtimeOptions: { tfm: 'net6.0', framework: { name: 'Microsoft.NETCore.App', version: '6.0.0' } }
}));
function run(exe, args) {
  const result = spawnSync(exe, args, { encoding: 'utf8', windowsHide: true, timeout: 60000 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return result.stdout;
}
run('C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe', ['/noconfig', '@' + rsp]);
const fixture = path.join(qa, 'fixture-' + crypto.randomUUID());
const result = run('C:/Program Files/dotnet/dotnet.exe', [output, fixture]);
assert.match(result, /MENU_INPUT checks=\d+ failures=0/);
assert.equal(hash(), before, 'Menu source changed during regression');
fs.writeFileSync(path.join(qa, 'results.json'), JSON.stringify({ status: 'passed', sourceHash: before, result }));
console.log(result.trim());
