$ErrorActionPreference='Stop'
# Main opens the private MARKET_QA game with push-to-talk enabled. Never launch here.
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$data=Join-Path $workspace 'outputs/last-call-market-research-20261205/native-qa'
$run='qsm-'+[Guid]::NewGuid().ToString('N').Substring(0,8)
function ReadJson($name){Get-Content -LiteralPath (Join-Path $control $name) -Raw|ConvertFrom-Json}
function Time($value){if($value -is [DateTime]){return $value.ToUniversalTime()};[DateTimeOffset]::Parse([string]$value).UtcDateTime}
function Probe($action,$amount=1,$seconds=0,$sound='',$id=''){
 if(-not $id){$id=$run+'-'+[Guid]::NewGuid().ToString('N').Substring(0,8)}
 $global:LASTEXITCODE=0
 & (Join-Path $PSScriptRoot 'native-probe.ps1') -Action $action -Amount $amount -DurationSeconds $seconds -SoundId $sound -Id $id|Out-Null
 if($LASTEXITCODE -ne 0){throw ('Native probe failed: '+$action)}
}
function Fresh {
 $at=(ReadJson 'diagnostics.json').at;$end=[DateTime]::UtcNow.AddSeconds(6)
 do{$d=ReadJson 'diagnostics.json';if((Time $d.at) -gt (Time $at)){return $d};Start-Sleep -Milliseconds 80}while([DateTime]::UtcNow -lt $end)
 throw 'No fresh QA diagnostics.'
}
function Silent($d){
 $s=ReadJson 'state.json'
 if(-not $d.microphone.pushToTalk -or $d.microphone.gameNoise -gt .001 -or $d.microphone.talking){throw 'QA push-to-talk and no T/microphone input required.'}
 if($s.phase -ne 'ShiftActive' -or $s.dead -or $d.catchRecovery.active -or [Math]::Abs($s.stamina-1) -gt .001){throw 'Living native round with full stamina required.'}
 if($d.patrol.count -ne 5 -or $d.patrol.qaPaused -or @($d.patrol.monsters|Where-Object {$_.paused -or -not $_.onNavMesh -or $_.state -in @('Investigate','Hunt','Tag')}).Count){throw 'Silent movement attracted or stopped native AI.'}
 foreach($field in @('walkSteps','sprintSteps','maxStepLoudness','walkFrames','sprintFrames','peakWalkSpeed','peakSprintSpeed','silentStrideQueries')){if($null -eq $d.movement.$field){throw ('Native movement audit missing: '+$field)}}
 if($d.movement.maxStepLoudness -ne 0 -or $d.movement.aiFootstepLoudness -ne 0){throw 'Actual native footstep/landing event had nonzero AI loudness.'}
 if($baseline -and ($d.patrol.actionSound.pulses -ne $baseline.patrol.actionSound.pulses -or $d.audio.soundStarts -ne $baseline.audio.soundStarts)){throw 'Unrelated action contaminated silent movement.'}
}
$baseline=$null
Probe qa_close_menu;Probe qa_ai_resume
$baseline=Fresh;Silent $baseline;$results=@()
foreach($mode in @(@{amount=1;steps='walkSteps';frames='walkFrames'},@{amount=2;steps='sprintSteps';frames='sprintFrames'})){
 Probe qa_exit_inside 6
 $before=Fresh;Silent $before;$position=(ReadJson 'state.json').player
 Probe qa_move $mode.amount 1
 $after=Fresh;Silent $after;$moved=(ReadJson 'state.json').player
 $distance=[Math]::Sqrt([Math]::Pow($moved[0]-$position[0],2)+[Math]::Pow($moved[2]-$position[2],2))
 if($distance -lt .3 -or $after.movement.($mode.steps) -le $before.movement.($mode.steps) -or $after.movement.($mode.frames) -le $before.movement.($mode.frames) -or $after.movement.silentStrideQueries -le $before.movement.silentStrideQueries){throw 'Actual Fusion gait, movement and native footstep events did not advance.'}
 $results+=@{mode=$mode.amount;distance=$distance;movement=$after.movement}
}
if($after.movement.peakWalkSpeed -lt .5 -or $after.movement.peakSprintSpeed -le $after.movement.peakWalkSpeed+.25){throw 'Native sprint speed did not exceed walk speed.'}
Probe qa_exit_inside 6
$before=Fresh;Silent $before;Probe qa_jump
$end=[DateTime]::UtcNow.AddSeconds(6)
do{$landed=Fresh;Silent $landed;if($landed.jump.landings -gt $before.jump.landings -and -not $landed.jump.inFlight){break}}while([DateTime]::UtcNow -lt $end)
if($landed.jump.landings -ne $before.jump.landings+1 -or $landed.jump.count -ne $before.jump.count+1 -or $landed.movement.sprintSteps -le $before.movement.sprintSteps){throw 'Real native jump/zero-loudness landing event missing.'}
$id=$run+'-gift';Probe noise 1 .1 'memati-elma' $id
$heard=Fresh;$s=ReadJson 'state.json';$pulse=$heard.patrol.actionSound.pulses
if($s.lastNoiseId -ne $id -or $pulse -le $landed.patrol.actionSound.pulses -or $heard.patrol.actionSound.recipients -ne 5 -or $heard.patrol.actionSound.delivered -ne 5 -or @($heard.patrol.monsters|Where-Object {$_.actionHeard -ne $pulse -or $_.actionPending}).Count){throw 'Actual WAV action no longer reaches all five native AI.'}
[IO.File]::WriteAllText((Join-Path $data 'silent-movement-native-result.json'),(@{at=[DateTime]::UtcNow.ToString('o');kind='offline-native-silent-movement';realLiveTest=$false;movement=$results;landing=$landed.jump;maxStepLoudness=$landed.movement.maxStepLoudness;gift=$heard.patrol.actionSound}|ConvertTo-Json -Depth 7))
'Native walk/sprint, full stamina, zero-loudness footsteps/landing, quiet AI and actual action delivery to all five passed. QA left running for Main to close.'
