param([Parameter(Mandatory=$true)][string]$DataDirectory)
$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$data=[IO.Path]::GetFullPath($DataDirectory)
if(-not $data.StartsWith((Join-Path $workspace 'outputs/'),[StringComparison]::OrdinalIgnoreCase)){throw 'Native regression requires isolated outputs data.'}
$gameProcess=@(Get-Process -Name LastCallMarket -ErrorAction Stop)
if($gameProcess.Count -ne 1){throw 'Exactly one owned preview process is required.'}
$processStarted=$gameProcess[0].StartTime.ToUniversalTime()
$evidence=New-Object Collections.Generic.List[object]
function Read-Diagnostics {
 for($attempt=0;$attempt -lt 30;$attempt++){
  try{return Get-Content -LiteralPath (Join-Path $control 'diagnostics.json') -Raw -ErrorAction Stop|ConvertFrom-Json}catch{Start-Sleep -Milliseconds 30}
 }
 throw 'Diagnostics could not be read.'
}
function Wait-Diagnostics([scriptblock]$Condition,[string]$Label,[int]$Seconds=15){
 $until=[DateTime]::UtcNow.AddSeconds($Seconds)
 do{$current=Read-Diagnostics;if(& $Condition $current){$evidence.Add([pscustomobject]@{check=$Label;state=$current});return $current};Start-Sleep -Milliseconds 70}while([DateTime]::UtcNow -lt $until)
 throw ('Native regression timed out: '+$Label)
}
function Invoke-Probe([string]$Action,[int]$Amount=1,[string]$Id=('qa-entrance-'+[Guid]::NewGuid().ToString('N'))){
 $global:LASTEXITCODE=0
 $result=& (Join-Path $PSScriptRoot 'native-probe.ps1') -Action $Action -Amount $Amount -Id $Id -DataDirectory $data
 if($LASTEXITCODE -ne 0){throw ('Native action failed: '+$Action)}
 $receipt=$result|ConvertFrom-Json;if($receipt.status -ne 'accepted'){throw ('Native action not accepted: '+$Action)}
}
try {
 $boot=Wait-Diagnostics {param($d) (([DateTime]$d.at).ToUniversalTime() -ge $processStarted) -and $d.entrance.ready -and $d.announcer.preparedClips -ge 2} 'ready menu'
 if(-not $boot.entrance.active -or $boot.automaticStartRequests -ne 0 -or $boot.survivalTimer.running -or $boot.health.lives -ne 3){throw 'Fresh entrance must wait for the Start button.'}
 Invoke-Probe qa_microphone 1
 Start-Sleep -Milliseconds 700
 $waiting=Read-Diagnostics
 if($waiting.automaticStartRequests -ne 0 -or $waiting.survivalTimer.remaining -ne $waiting.survivalTimer.limit){throw 'Menu waiting advanced the round.'}
 for($i=0;$i -lt 2;$i++){
  Invoke-Probe qa_entrance_settings 1
  $null=Wait-Diagnostics {param($d) $d.entrance.settingsOpen -and $d.entrance.nativeSettingsVisible} 'native settings stays visible'
  Invoke-Probe qa_entrance_settings 0
  $null=Wait-Diagnostics {param($d) $d.entrance.active -and -not $d.entrance.settingsOpen -and -not $d.entrance.nativeSettingsVisible} 'settings returns to entrance'
 }
 $startId='qa-entrance-start-'+[Guid]::NewGuid().ToString('N')
 Invoke-Probe qa_start_game 1 $startId
 $started=Wait-Diagnostics {param($d) $d.entrance.entered -and $d.survivalTimer.running -and $d.patrol.count -eq 5} 'Start enters game and runs timer'
 if($started.automaticStartRequests -ne 1 -or $started.announcer.starts -ne 2 -or $started.health.lives -ne 3){throw 'Start duplicated a run or missed good-luck audio.'}
 Invoke-Probe qa_ai_pause
 Invoke-Probe qa_start_game 1 $startId
 if((Read-Diagnostics).automaticStartRequests -ne 1){throw 'Duplicate command started another game.'}
 Invoke-Probe qa_toggle_timer
 $paused=Wait-Diagnostics {param($d) -not $d.survivalTimer.running} 'timer pauses'
 Start-Sleep -Milliseconds 600
 if([Math]::Abs((Read-Diagnostics).survivalTimer.remaining-$paused.survivalTimer.remaining) -gt .05){throw 'Paused timer advanced.'}
 Invoke-Probe qa_toggle_timer
 $null=Wait-Diagnostics {param($d) $d.survivalTimer.running} 'timer resumes'
 Invoke-Probe qa_ai_resume
 $before=Read-Diagnostics
 Invoke-Probe qa_contact_monster
 $first=Wait-Diagnostics {param($d) $d.catchRecovery.active -and $d.storyVoice.firstCatchStarts -eq 1 -and $d.storyVoice.currentCue -eq 'first_catch'} 'first catch shouts during native animation' 6
 $recovered=Wait-Diagnostics {param($d) -not $d.catchRecovery.active -and $d.health.lives -eq 2} 'native catch recovers once' 12
 if($recovered.catchRecovery.error -or $recovered.patrol.relocations -lt 1){throw 'Native catch did not relocate its creature safely.'}
 if($recovered.patrol.actionSound.pulses -ne $before.patrol.actionSound.pulses){throw 'Character shout attracted the creatures.'}
 Start-Sleep -Milliseconds 3700
 Invoke-Probe qa_contact_monster
 $second=Wait-Diagnostics {param($d) $d.catchRecovery.active -and $d.catchRecovery.presentations -eq 2} 'second native catch' 6
 if($second.storyVoice.firstCatchStarts -ne 1){throw 'First-catch shout repeated on second catch.'}
 $recoveredAgain=Wait-Diagnostics {param($d) -not $d.catchRecovery.active -and $d.health.lives -eq 1} 'second recovery keeps one life' 12
 if($recoveredAgain.catchRecovery.error -or $recoveredAgain.patrol.relocations -lt 2){throw 'Second native catch did not relocate its creature safely.'}
 Invoke-Probe qa_ai_pause
 $wounded=Wait-Diagnostics {param($d) $d.healthEffects.visible -and $d.healthEffects.bloodStrength -gt .6} 'one life shows subtle edge blood'
 Invoke-Probe health_add
 # Normal diagnostics stay at 1 Hz; retain rendered-frame evidence for a 650ms
 # pulse rather than increasing production polling or lengthening the effect.
 $healing=Wait-Diagnostics {param($d) $d.health.lives -eq 2 -and $d.healthEffects.healStarts -eq 1 -and $d.healthEffects.healingFrames -gt 0 -and $d.healthEffects.healingPeakAlpha -gt 0} 'added life briefly glows green' 3
 if($healing.healthEffects.bloodStrength -ge $wounded.healthEffects.bloodStrength){throw 'Healing did not reduce screen blood.'}
 $null=Wait-Diagnostics {param($d) $d.healthEffects.healingAlpha -eq 0 -and $d.healthEffects.healStarts -eq 1} 'healing glow fades without repeating' 3
 $result=[pscustomobject]@{passed=$true;scope='Isolated offline native QA; UI click evidence recorded separately, no LIVE';checks=$evidence}
 $result|ConvertTo-Json -Depth 18|Set-Content -LiteralPath (Join-Path $data 'entrance-native-result.json') -Encoding UTF8
 'Native entrance/settings/countdown/announcer/first-catch checks passed.'
} catch {
 [pscustomobject]@{passed=$false;error=$_.Exception.Message;checks=$evidence}|ConvertTo-Json -Depth 18|Set-Content -LiteralPath (Join-Path $data 'entrance-native-result.json') -Encoding UTF8
 throw
}
