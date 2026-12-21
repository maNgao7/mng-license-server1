param([ValidateSet('all','post-vs','tournament-picker','tournament-hd')][string]$Product='all')
$ErrorActionPreference='Stop'
$root=Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $root
try {
 foreach($file in Get-ChildItem -LiteralPath src,web,tools -File -Recurse | Where-Object {$_.Extension -in '.mjs','.cjs'}) {
  & node --check $file.FullName
  if($LASTEXITCODE -ne 0){throw ('Syntax check failed: '+$file.Name)}
 }
 if($Product -eq 'tournament-hd'){
  & node --test --test-concurrency=2 tests/portrait-handoff.test.mjs tests/desktop-profile-hydration.test.mjs tests/desktop-live.test.mjs tests/tournament-hd-refresh.test.mjs tests/tournament-hd-widget-browser.test.mjs tests/tournament-match-rules.test.mjs
 }elseif($Product -eq 'tournament-picker'){
  & node --test --test-concurrency=2 tests/tournament-chat-picker.test.mjs tests/tournament-chat-picker-browser.test.mjs tests/tournament-match-rules.test.mjs tests/tournament-hd-refresh.test.mjs
 }elseif($Product -eq 'post-vs'){
  & node --test --test-concurrency=2 tests/post-combined-score.test.mjs tests/post-combined-browser.test.mjs tests/join-queue.test.mjs tests/post-arena-flow.test.mjs tests/chat-votes.test.mjs tests/desktop-live.test.mjs tests/portrait-handoff.test.mjs tests/scoring-order.test.mjs tests/scoring-replay.test.mjs tests/score-sfx.test.mjs tests/post-arena-effects-visual.test.mjs tests/widget-link-recovery.test.mjs tests/overlay-bridge.test.mjs
 }else{ & npm test }
 if($LASTEXITCODE -ne 0){throw 'Gonderi VS release gate failed.'}
 Write-Output 'Gonderi VS release gate passed.'
} finally {Pop-Location}
