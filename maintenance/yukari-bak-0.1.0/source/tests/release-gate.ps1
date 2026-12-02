param([switch]$Visual)
$ErrorActionPreference='Stop'
$projectRoot=Split-Path $PSScriptRoot -Parent
$workspaceRoot=Split-Path (Split-Path $projectRoot -Parent) -Parent
$engine='D:\TikMnG-GitHub-Araclari\runtime\godot-4.7.2\Godot_v4.7.2-stable_win64_console.exe'
$checker='D:\TikMnG-GitHub-Araclari\gdtoolkit-runtime-4.5.0\Scripts\python.exe'
$qa=Join-Path $projectRoot 'qa'
New-Item -ItemType Directory -Path $qa -Force | Out-Null
& $checker (Join-Path $workspaceRoot 'tools\quick-code-check.py') --project $projectRoot
if ($LASTEXITCODE -ne 0) { throw 'Static syntax preflight failed.' }
& python (Join-Path $projectRoot 'tools\adapt-selected-mixkit-audio.py') --check *> (Join-Path $qa 'selected-audio-assets-gate.log')
if ($LASTEXITCODE -ne 0) { Get-Content (Join-Path $qa 'selected-audio-assets-gate.log') -Tail 30; throw 'Selected sound assets or provenance failed.' }
& node --test (Join-Path $PSScriptRoot 'bridge.test.cjs') (Join-Path $PSScriptRoot 'helper_actions.test.cjs') (Join-Path $PSScriptRoot 'special_actions.test.cjs') *> (Join-Path $qa 'bridge-gate.log')
if ($LASTEXITCODE -ne 0) { Get-Content (Join-Path $qa 'bridge-gate.log') -Tail 50; throw 'Bridge regression failed.' }
& node (Join-Path $PSScriptRoot 'godot-bridge.cjs') *> (Join-Path $qa 'ui-bridge-gate.log')
if ($LASTEXITCODE -ne 0) { Get-Content (Join-Path $qa 'ui-bridge-gate.log') -Tail 50; throw 'Godot UI/bridge regression failed.' }
& node (Join-Path $PSScriptRoot 'engagement-bridge.cjs') *> (Join-Path $qa 'engagement-bridge-gate.log')
if ($LASTEXITCODE -ne 0) { Get-Content (Join-Path $qa 'engagement-bridge-gate.log') -Tail 50; throw 'Godot engagement/bridge regression failed.' }
foreach ($test in @('rules','application','sound','selected_audio','controls','shooting','penetration','late_round','projectile_flow','aim','preferences','install_win','player_recovery','home','interactions','characters','seven_weapon','paired_weapon','weapon_cache','rocket_pool','rocket_integration','bulk_sync','progression','presentation','notification','notification_chime','world_art','celebration_world','graphics','large_cloud','dense_cloud','cloud_dda','growth_budget','spatial_blast','bindings_persistence','catalog_helpers','loading_wind','action_tester','helpers','action_fx','special_actions','center_growth','regrowth_origin')) {
    $log=Join-Path $qa "$test-gate.log"
    if ($test -eq 'rules') { & $engine --headless --path $projectRoot --script res://tests/game_rules.gd *> $log }
    elseif ($test -eq 'application') { & $engine --headless --path $projectRoot -- --qa-smoke *> $log }
    elseif ($test -eq 'sound') { & $engine --headless --path $projectRoot --script res://tests/sound_check.gd *> $log }
    elseif ($test -eq 'controls') { & $engine --headless --path $projectRoot --script res://tests/controls_check.gd *> $log }
    else { & $engine --headless --path $projectRoot --script "res://tests/${test}_check.gd" *> $log }
    $code=$LASTEXITCODE
    if ($code -ne 0 -or (Select-String -LiteralPath $log -Pattern 'SCRIPT ERROR:|^ERROR:' -Quiet)) { Get-Content $log -Tail 70; throw "$test failed ($code)." }
    Get-Content $log | Where-Object { $_ -match '^BALLOON_' } | ForEach-Object {
        $payload = $_ -replace '^BALLOON_\w+ ', ''
        $result = $payload | ConvertFrom-Json
        $checkCount = if ($null -eq $result.checks) { '-' } elseif ($result.checks -is [ValueType]) { $result.checks } else { @($result.checks).Count }
        Write-Output "$test : passed=$($result.passed), checks=$checkCount"
    }
}
if ($Visual) {
    $flowLog=Join-Path $qa 'projectile-flow-native-gate.log'
    & $engine --path $projectRoot --windowed --script res://tests/projectile_flow_check.gd -- --after *> $flowLog
    if ($LASTEXITCODE -ne 0 -or (Select-String -LiteralPath $flowLog -Pattern 'SCRIPT ERROR:|^ERROR:|ObjectDB instances were leaked' -Quiet)) { Get-Content $flowLog -Tail 15; throw 'Native projectile presentation failed.' }
    $windowLog=Join-Path $qa 'borderless-native-gate.log'
    & $engine --path $projectRoot --script res://tests/borderless_startup_check.gd *> $windowLog
    if ($LASTEXITCODE -ne 0 -or (Select-String -LiteralPath $windowLog -Pattern 'SCRIPT ERROR:|^ERROR:|ObjectDB instances were leaked' -Quiet)) { Get-Content $windowLog -Tail 15; throw 'Borderless startup failed.' }
    $startupLog=Join-Path $qa 'startup-gate.log'
    & $engine --path $projectRoot --position 80,60 --resolution 1280x800 -- --qa-startup *> $startupLog
    if ($LASTEXITCODE -ne 0 -or (Select-String -LiteralPath $startupLog -Pattern 'SCRIPT ERROR:|^ERROR:|ObjectDB instances were leaked' -Quiet)) { Get-Content $startupLog -Tail 30; throw 'Normal startup failed.' }
    $log=Join-Path $qa 'visual-gate.log'
    & $engine --path $projectRoot --position 80,60 --resolution 1280x800 -- --qa-capture *> $log
    if ($LASTEXITCODE -ne 0 -or (Select-String -LiteralPath $log -Pattern 'SCRIPT ERROR:|^ERROR:' -Quiet)) { Get-Content $log -Tail 50; throw 'Rendered preview failed.' }
    if (!(Test-Path -LiteralPath (Join-Path $qa 'preview.png'))) { throw 'Rendered preview was not saved.' }
}
Write-Output 'Balonlu Ev local preview gate passed. Real LIVE gifts are not claimed tested.'
