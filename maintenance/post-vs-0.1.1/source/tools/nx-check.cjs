const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const target = process.argv[2];
if (target === 'environment') {
  console.log(JSON.stringify({node:process.version,platform:process.platform,arch:process.arch}));
  process.exit(0);
}
if (target === 'portrait-environment') {
  console.log(JSON.stringify(require('D:/TikMnG-GitHub-Araclari/runtime/npm-tools/node_modules/sharp').versions));
  process.exit(0);
}
const tests = {
  dust:['tests/tournament-dust.test.mjs'],
  'queue-admin':['tests/queue-admin-portraits.test.mjs'],
  participation:['tests/join-queue.test.mjs','tests/post-arena-flow.test.mjs'],
  arena:['tests/post-arena-browser.test.mjs'],
  'result-expiry':['tests/result-expiry.test.mjs'],
  'portraits-hd':['tests/portrait-handoff.test.mjs'],
};
if (!tests[target]) throw Error('Choose an explicit scoped target.');
const result = spawnSync(process.execPath, ['--test', ...tests[target]], {stdio:'inherit'});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status || 1);
fs.mkdirSync('.checks/results', {recursive:true});
fs.writeFileSync('.checks/results/'+target+'.json', JSON.stringify({target,passed:true,at:new Date().toISOString(),tests:tests[target]},null,2)+'\n');
