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
  'tournament-chat-picker':['tests/tournament-chat-picker.test.mjs','tests/tournament-chat-picker-browser.test.mjs','tests/tournament-match-rules.test.mjs'],
  'post-combined':['tests/post-combined-score.test.mjs','tests/post-combined-browser.test.mjs','tests/join-queue.test.mjs','tests/post-arena-flow.test.mjs'],
  'tournament-hd-refresh':['tests/tournament-hd-refresh.test.mjs','tests/tournament-hd-widget-browser.test.mjs'],
  'tournament-feed-longrun':['tests/tournament-feed-longrun.test.mjs'],
  'tournament-bar-route-brand':['tests/tournament-bar-route-brand.test.mjs'],
  'tournament-finals':['tests/tournament-finale-regression.test.mjs','tests/tournament-sfx.test.mjs'],
  'tournament-match-rules':['tests/tournament-match-rules.test.mjs'],
  'tournament-holiday':['tests/tournament-holiday.test.mjs','tests/tournament-sfx.test.mjs'],
  'tournament-live-recovery':['tests/tournament-engine.test.mjs','tests/tournament-state-recovery.test.mjs','tests/tournament-control.test.mjs'],
  'widget-links':['tests/widget-link-recovery.test.mjs','tests/overlay-bridge.test.mjs'],
  dust:['tests/tournament-dust.test.mjs'],
  'queue-admin':['tests/queue-admin-portraits.test.mjs'],
  participation:['tests/join-queue.test.mjs','tests/post-arena-flow.test.mjs'],
  arena:['tests/post-arena-effects-visual.test.mjs'],
  'result-expiry':['tests/result-expiry.test.mjs'],
  'score-audio':['tests/score-sfx.test.mjs'],
  'portraits-hd':['tests/portrait-handoff.test.mjs','tests/desktop-profile-hydration.test.mjs'],
};
if (!tests[target]) throw Error('Choose an explicit scoped target.');
const result = spawnSync(process.execPath, ['--test', ...tests[target]], {stdio:'inherit'});
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status || 1);
fs.mkdirSync('.checks/results', {recursive:true});
fs.writeFileSync('.checks/results/'+target+'.json', JSON.stringify({target,passed:true,at:new Date().toISOString(),tests:tests[target]},null,2)+'\n');
