param([Parameter(Mandatory=$true)][string]$DataDirectory)
$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$data=[IO.Path]::GetFullPath($DataDirectory)
if(-not $data.StartsWith((Join-Path $workspace 'outputs/'),[StringComparison]::OrdinalIgnoreCase)){throw 'Isolated QA data required.'}
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$checks=New-Object Collections.Generic.List[object]
function Read-View {
 for($i=0;$i -lt 30;$i++){try{return [pscustomobject]@{d=(Get-Content -LiteralPath (Join-Path $control 'diagnostics.json') -Raw -ErrorAction Stop|ConvertFrom-Json);s=(Get-Content -LiteralPath (Join-Path $control 'state.json') -Raw -ErrorAction Stop|ConvertFrom-Json)}}catch{Start-Sleep -Milliseconds 30}}
 throw 'Native diagnostics unavailable.'
}
function Wait-View([scriptblock]$Condition,[string]$Label,[int]$Seconds=12){
 $end=[DateTime]::UtcNow.AddSeconds($Seconds)
 do{$view=Read-View;if(& $Condition $view){$checks.Add([pscustomobject]@{check=$Label;state=$view});return $view};Start-Sleep -Milliseconds 60}while([DateTime]::UtcNow -lt $end)
 throw ('Timed out: '+$Label)
}
function Qa([string]$Action,[int]$Amount=1,[float]$Volume=180){
 $global:LASTEXITCODE=0;$result=& (Join-Path $PSScriptRoot 'native-probe.ps1') -Action $Action -Amount $Amount -VolumePercent $Volume -DataDirectory $data
 if($LASTEXITCODE -ne 0 -or ($result|ConvertFrom-Json).status -ne 'accepted'){throw ('Native command failed: '+$Action)}
}
try{
 Qa qa_close_menu;Qa qa_microphone 1;Qa qa_round_settings 600;Qa qa_start_game
 $initial=Wait-View {param($v) $v.d.entrance.entered -and $v.d.survivalTimer.running -and $v.d.patrol.count -eq 5} 'admitted round starts running'
 Qa qa_ai_pause
 $null=Wait-View {param($v) $v.d.creatureAppearance.renderers -eq 5 -and $v.d.creatureAppearance.materials -eq 1 -and -not $v.d.creatureAppearance.error} 'all five bodies use one purple palette'
 Qa qa_move 2
 $null=Wait-View {param($v) $v.d.movement.peakSprintSpeed -ge 6.1 -and $v.d.movement.maxStepLoudness -eq 0} 'faster sprint remains silent to AI'
 Qa qa_look 1;Qa qa_double_jump
 $null=Wait-View {param($v) $v.d.jump.bursts -ge 1 -and $v.d.jump.burstMetres -gt 1.5 -and $v.d.jump.burstMetres -le 2.05 -and $v.d.jump.peakRise -gt 1.5} 'double Space upward look burst keeps short distance'
 Qa qa_look 0
 Qa qa_zoom 1
 $zoom=Wait-View {param($v) $v.d.cameraZoom.active -and $v.d.cameraZoom.fov -lt 80} 'RMB zoom uses native camera FOV' 3
 Qa qa_zoom 1 184
 $null=Wait-View {param($v) $v.d.cameraZoom.active -and $v.d.cameraZoom.fov -lt $zoom.d.cameraZoom.fov-10} 'wheel increases zoom while held' 3
 Qa qa_zoom 0
 $null=Wait-View {param($v) -not $v.d.cameraZoom.active -and $v.d.cameraZoom.fov -gt 90} 'release restores wide view' 3
 Qa qa_round_settings 80;Start-Sleep -Milliseconds 1100;Qa qa_advance 21
 $minute=Wait-View {param($v) $v.d.announcer.minuteStarts -eq 1 -and $v.d.announcer.cue -eq 'one_minute'} 'female minute warning plays once' 4
 if($minute.d.patrol.actionSound.pulses -ne 0){throw 'Presentation speech attracted AI.'}
 Qa qa_round_settings 600;Qa qa_ai_resume;Qa qa_contact_monster
 $caught=Wait-View {param($v) $v.d.catchRecovery.active -and $v.d.catchRecovery.presentations -eq 1} 'one real native contact starts one grab'
 $recovery=Wait-View {param($v) -not $v.d.catchRecovery.active -and $v.d.health.lives -eq 2} 'one grab loses one life'
 if($recovery.d.patrol.recoveryMoved -ne 5 -or $recovery.d.patrol.recoveryMinimumDistance -lt 85 -or $recovery.d.catchRecovery.error){throw 'Post-catch far relocation failed.'}
 Start-Sleep -Milliseconds 3800
 $clear=Read-View
 if($clear.d.catchRecovery.presentations -ne 1 -or $clear.d.health.lives -ne 2){throw 'Distant creature replayed a catch.'}
 Qa health_remove
 $null=Wait-View {param($v) $v.d.health.lives -eq 1} 'gift leaves final life intact'
 Qa qa_contact_monster
 $fatal=Wait-View {param($v) $v.d.catchRecovery.active -and $v.d.health.lives -eq 1 -and $v.d.catchRecovery.presentations -eq 2} 'last life still gets native grab before death'
 $dead=Wait-View {param($v) $v.d.health.lives -eq 0 -and $v.d.catchRecovery.fatalPresentations -eq 1 -and $v.d.catchRecovery.fatalFrames -gt 100 -and $v.s.survival.phase -eq 'failed'} 'completed last-life animation then native death'
 if($dead.s.survival.wins -ne $initial.s.survival.wins-1){throw 'Final death must deduct one WIN.'}
 $restart=Wait-View {param($v) $v.d.health.lives -eq 3 -and $v.s.survival.roundId -ne $dead.s.survival.roundId -and $v.s.survival.phase -eq 'surviving' -and -not $v.d.death.active} 'death countdown opens clean new round' 25
 if(-not $restart.d.survivalTimer.running -or $restart.d.survivalTimer.remaining -ge 600){throw 'Death restart left countdown paused.'}
 Qa qa_ai_pause;Qa qa_round_settings 10;Qa qa_advance 10
 $null=Wait-View {param($v) $v.s.survival.phase -eq 'exit_open'} 'zero opens physical exit'
 Qa qa_exit_inside 2;Qa qa_walk_exit
 $win=Wait-View {param($v) $v.s.survival.wins -eq $restart.s.survival.wins+1 -and $v.d.announcer.escapeStarts -eq 1 -and $v.d.announcer.cue -eq 'escape_win'} 'living exit earns WIN and female congratulations' 4
 if(-not $win.d.survivalTimer.running -or $win.s.survival.roundId -eq $restart.s.survival.roundId -or $win.d.health.lives -ne 3){throw 'Successful exit did not immediately run a clean round.'}
 [pscustomobject]@{passed=$true;scope='Private offline native controls, no real LIVE gifts; input guard remains active';checks=$checks}|ConvertTo-Json -Depth 20|Set-Content -LiteralPath (Join-Path $data 'latest-feedback-native-result.json')
 'Latest feedback native checks passed.'
}catch{
 [pscustomobject]@{passed=$false;error=$_.Exception.Message;checks=$checks}|ConvertTo-Json -Depth 20|Set-Content -LiteralPath (Join-Path $data 'latest-feedback-native-result.json')
 throw
}
