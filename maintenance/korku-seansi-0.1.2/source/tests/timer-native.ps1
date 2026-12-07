$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$data=Join-Path $workspace 'outputs/last-call-market-research-20261205/native-qa'
function ReadJson($name){for($i=0;$i -lt 30;$i++){try{return Get-Content -LiteralPath (Join-Path $control $name) -Raw|ConvertFrom-Json}catch{Start-Sleep -Milliseconds 30}};throw ('State unavailable: '+$name)}
function Until([scriptblock]$test,$message){$end=[DateTime]::UtcNow.AddSeconds(30);do{if(& $test){return};Start-Sleep -Milliseconds 80}while([DateTime]::UtcNow -lt $end);throw $message}
function Probe($action,$amount=1){$global:LASTEXITCODE=0;& (Join-Path $PSScriptRoot 'native-probe.ps1') -Action $action -Amount $amount|Out-Null;if($LASTEXITCODE -ne 0){throw ('Timer probe failed: '+$action)}}
Until {$s=ReadJson 'state.json';$d=ReadJson 'diagnostics.json';$s.phase -eq 'ShiftActive' -and $d.patrol.count -eq 5 -and $d.survivalTimer.running -eq $false} 'Initial store did not wait for P with creatures active.'
$before=ReadJson 'diagnostics.json';$remaining=$before.survivalTimer.remaining
Start-Sleep -Milliseconds 1800
$still=ReadJson 'diagnostics.json'
if($still.survivalTimer.remaining -ne $remaining){throw 'First entry countdown began without P.'}
$moved=0;foreach($old in $before.patrol.monsters){$new=$still.patrol.monsters|Where-Object id -eq $old.id;if($new){$distance=[Math]::Pow($old.position[0]-$new.position[0],2)+[Math]::Pow($old.position[2]-$new.position[2],2);if($distance -gt .01){$moved++}}}
if($moved -lt 1){throw 'Paused countdown also stopped native creatures.'}
Probe qa_ai_pause
Probe qa_toggle_timer
Until {(ReadJson 'diagnostics.json').survivalTimer.running} 'P equivalent did not start countdown.'
Start-Sleep -Milliseconds 1500
$running=ReadJson 'diagnostics.json'
if($running.survivalTimer.remaining -ge $remaining){throw 'Running countdown did not advance.'}
Probe qa_toggle_timer
Until {-not (ReadJson 'diagnostics.json').survivalTimer.running} 'P equivalent did not pause countdown.'
$paused=ReadJson 'diagnostics.json'
Start-Sleep -Milliseconds 1800
$after=ReadJson 'diagnostics.json'
if($after.survivalTimer.remaining -ne $paused.survivalTimer.remaining){throw 'Paused time leaked into countdown.'}
Probe health_add 1
Until {(ReadJson 'diagnostics.json').health.lives -eq 4} 'Paused countdown blocked a new action.'
Probe health_remove 1
Until {(ReadJson 'diagnostics.json').health.lives -eq 3} 'Paused countdown blocked health removal.'
$result=@{at=[DateTime]::UtcNow.ToString('o');kind='offline-native-clock';initialWaitsForP=$true;creaturesMoveWhileClockStopped=$moved;startAdvances=$true;pauseHolds=$true;actionsWorkWhilePaused=$true;before=$before.survivalTimer;running=$running.survivalTimer;paused=$paused.survivalTimer;realPhysicalPTested=$false}
[IO.File]::WriteAllText((Join-Path $data 'timer-native-result.json'),($result|ConvertTo-Json -Depth 6),(New-Object Text.UTF8Encoding($false)))
'Initial wait, timer start/stop, independent creatures and actions passed.'
