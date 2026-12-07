$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$data=Join-Path $workspace 'outputs/last-call-market-research-20261205/native-qa'
function ReadJson([string]$name){for($i=0;$i -lt 30;$i++){try{return (Get-Content -LiteralPath (Join-Path $control $name) -Raw|ConvertFrom-Json)}catch{Start-Sleep -Milliseconds 20}};throw ('Cannot read '+$name)}
function Until([scriptblock]$test,[string]$message,[int]$seconds=12){$end=[DateTime]::UtcNow.AddSeconds($seconds);do{if(& $test){return};Start-Sleep -Milliseconds 100}while([DateTime]::UtcNow -lt $end);throw $message}
function Probe([string]$action){$global:LASTEXITCODE=0;& (Join-Path $PSScriptRoot 'native-probe.ps1') -Action $action;if($LASTEXITCODE -ne 0){throw ('Probe failed: '+$action)}}
function CheckDifficulty($diagnostics){
 $patrol=$diagnostics.patrol
 if($patrol.target -ne 5 -or $patrol.count -ne 5 -or $patrol.patrolColumns -ne 3 -or $patrol.patrolRows -ne 2 -or [math]::Abs($patrol.speedMultiplier-1.725) -gt .0001){throw 'Five-monster/3x2/1.725 native speed difficulty mismatch.'}
 if($patrol.nightSpeedMultiplier -le 0 -or $patrol.baseHuntSpeed -le 0){throw 'Native night/shift speed missing.'}
 $origin=@($patrol.monsters|Where-Object {$_.slot -eq 0})
 if($origin.Count -ne 1 -or @($patrol.monsters|Select-Object -ExpandProperty slot -Unique).Count -ne 5){throw 'Stable patrol slots missing.'}
 foreach($monster in $patrol.monsters){
  $bounds=$monster.patrolBounds;$first=$origin[0].patrolBounds
  $expectedX=$first[0]+($monster.slot%3)*$first[2];$expectedZ=$first[1]+[math]::Floor($monster.slot/3)*$first[3]
  if($bounds.Count -ne 4 -or $bounds[2] -le 0 -or $bounds[3] -le 0 -or [math]::Abs($bounds[0]-$expectedX) -gt .001 -or [math]::Abs($bounds[1]-$expectedZ) -gt .001 -or [math]::Abs($bounds[2]-$first[2]) -gt .001 -or [math]::Abs($bounds[3]-$first[3]) -gt .001){throw 'Native patrol sectors are not a bounded 3x2 grid.'}
  if($monster.spawn[0] -lt $bounds[0] -or $monster.spawn[0] -ge $bounds[0]+$bounds[2] -or $monster.spawn[2] -lt $bounds[1] -or $monster.spawn[2] -ge $bounds[1]+$bounds[3]){throw 'Native spawn escaped its patrol sector.'}
  foreach($other in $patrol.monsters){if($other.id -ne $monster.id){$dx=$other.spawn[0]-$monster.spawn[0];$dz=$other.spawn[2]-$monster.spawn[2];if($dx*$dx+$dz*$dz -lt 18*18-.001){throw 'Native starts lost 18m monster clearance.'}}}
  $expectedMultiplier=$patrol.nightSpeedMultiplier*1.725
  if([math]::Abs($monster.nativeSpeedMultiplier-$expectedMultiplier) -gt .0001 -or [math]::Abs($monster.huntSpeed-$patrol.baseHuntSpeed*$expectedMultiplier) -gt .001){throw 'Native brain chase speed did not increase by 50% over the previous 1.15 multiplier.'}
  if($null -eq $monster.moveSpeed -or $null -eq $monster.agentSpeed -or $monster.patrolSpeed -le 0 -or $monster.investigateSpeed -le 0){throw 'Actual native movement telemetry missing.'}
 }
}
Probe qa_ai_resume
Until {$d=ReadJson 'diagnostics.json';$d.patrol.count -eq 5 -and $d.patrol.status -eq 'patrolling' -and -not $d.patrol.qaPaused} 'Five blind monsters not active.'
$before=ReadJson 'diagnostics.json'
CheckDifficulty $before
if($before.carts -ne 0 -or $before.noiseGraphics -lt 2 -or $before.microphone.pushToTalk){throw 'Carts/HUD/open microphone check failed.'}
$moved=@{}
Until {
 $moving=ReadJson 'diagnostics.json'
 foreach($old in $before.patrol.monsters){$new=$moving.patrol.monsters|Where-Object {$_.id -eq $old.id};if($new){$distance=0;for($i=0;$i -lt 3;$i++){$distance+=[math]::Pow($new.position[$i]-$old.position[$i],2)};if($distance -gt .01 -and $new.moveSpeed -gt .05 -and $new.agentSpeed -gt 0){$moved[$old.id]=$true}}}
 $moved.Count -eq 5
} 'Not all five native monsters moved with real agent/MoveSpeed telemetry.'
$moving=ReadJson 'diagnostics.json'
CheckDifficulty $moving
if(@($moving.patrol.monsters|Where-Object {$_.paused -or -not $_.onNavMesh -or $_.state -in @('Dormant','Return')}).Count){throw 'Native patrol movement failed.'}
Probe qa_near_monster
Probe test_noise
Until {@((ReadJson 'diagnostics.json').patrol.monsters|Where-Object {$_.state -in @('Investigate','Hunt','Search')}).Count -gt 0} 'Real native sound did not attract a monster.' 8
$heard=ReadJson 'diagnostics.json'
CheckDifficulty $heard
$noise=ReadJson 'state.json'
Probe qa_ai_pause
$evidence=@{schema=2;at=[DateTime]::UtcNow.ToString('o');kind='native-offline-patrol-and-hearing';playerPositionedByQa=$true;realMicrophoneSpeechTested=$false;movedIds=@($moved.Keys);results=@('five native blind AI','bounded 3x2 patrol sectors','18m separated starts','all five patrol positions and real speeds move','native brain hunt speed +50% over previous 1.15','native NavMesh valid','no shopping carts','microphone recorder/live with no push-to-talk','native noise attracts AI');before=$before;moving=$moving;heard=$heard;noise=$noise}
[IO.File]::WriteAllText((Join-Path $data 'patrol-native-result.json'),($evidence|ConvertTo-Json -Depth 15))
'Five-monster patrol/1.725 native speed/hearing regression passed; physical microphone speech is separate.'
