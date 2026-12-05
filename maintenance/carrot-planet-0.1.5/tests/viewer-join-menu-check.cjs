'use strict';
// Compiles only the assigned production menu with the established native UI
// double. No game build, native actor code, user data or full release gate.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const assert = require('node:assert/strict'), crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const project = path.resolve(__dirname, '..');
const qa = fs.mkdtempSync(path.join(os.tmpdir(), 'carrot-viewer-join-menu-'));
const source = path.join(project, 'NativeMenu.cs');
const digest = () => crypto.createHash('sha256').update(fs.readFileSync(source)).digest('hex');
const before = digest();
try {
  const response = fs.readFileSync(path.resolve(project, '../../outputs/carrot-planet-preview-0.1.0/qa/round-refill/production-compile.rsp'), 'utf8')
    .split(/\r?\n/).filter(line => line.startsWith('/reference:'));
  assert.equal(response.length, 172);
  const fixture = fs.readFileSync(path.join(__dirname, 'menu-input-tests.cs'), 'utf8');
  const doubles = 'using System;\nusing System.Collections.Generic;\n' + fixture.slice(fixture.indexOf('namespace TikMnG.Carrot {'))
    .replace('public static void Click(string text)', 'public static void Click(IntPtr target){callbacks[target]();}\n  public static void Click(string text)');
  fs.writeFileSync(path.join(qa, 'doubles.cs'), doubles);
  const output = path.join(qa, 'viewer-join-menu-tests.dll'), rsp = path.join(qa, 'compile.rsp');
  fs.writeFileSync(rsp, ['/nologo', '/noconfig', '/nostdlib', '/langversion:5', '/target:exe', `/out:"${output}"`,
    ...response, `"${source}"`, `"${path.join(__dirname, 'viewer-join-menu-tests.cs')}"`, `"${path.join(qa, 'doubles.cs')}"`].join('\n'));
  fs.writeFileSync(path.join(qa, 'viewer-join-menu-tests.runtimeconfig.json'), JSON.stringify({ runtimeOptions: { tfm: 'net6.0', framework: { name: 'Microsoft.NETCore.App', version: '6.0.0' } } }));
  function run(exe, args) {
    const result = spawnSync(exe, args, { encoding: 'utf8', windowsHide: true, timeout: 60000 });
    assert.ifError(result.error); assert.equal(result.status, 0, result.stdout + result.stderr); return result.stdout;
  }
  run('C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe', ['/noconfig', '@' + rsp]);
  const result = run('C:/Program Files/dotnet/dotnet.exe', [output, path.join(qa, 'data')]);
  assert.match(result, /VIEWER_JOIN_MENU checks=\d+ failures=0/); assert.equal(digest(), before, 'Concurrent menu source edit');
  console.log(result.trim());
} finally {
  const real = fs.realpathSync(qa); assert.equal(path.dirname(real), fs.realpathSync(os.tmpdir()));
  assert.ok(path.basename(real).startsWith('carrot-viewer-join-menu-')); fs.rmSync(real, { recursive: true });
}
