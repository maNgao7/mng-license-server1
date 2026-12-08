$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$data=Join-Path $workspace 'outputs/last-call-market-research-20261205/native-qa'
function State {for($retry=0;$retry -lt 20;$retry++){try{return (Get-Content -LiteralPath (Join-Path $control 'state.json') -Raw|ConvertFrom-Json)}catch{Start-Sleep -Milliseconds 20}};throw 'Game state was not readable.'}
function Until([scriptblock]$test,[string]$message,[int]$seconds=15){
 $end=[DateTime]::UtcNow.AddSeconds($seconds)
 do{if(& $test){return};Start-Sleep -Milliseconds 100}while([DateTime]::UtcNow -lt $end)
 throw $message
}
function Probe([string]$action,[int]$amount=1){
 $global:LASTEXITCODE=0
 & (Join-Path $PSScriptRoot 'native-probe.ps1') -Action $action -Amount $amount
 if($LASTEXITCODE -ne 0){throw ('Probe failed: '+$action)}
 $lastSeen=(State).at
 Until { (State).at -ne $lastSeen } 'Fresh telemetry did not arrive after command.'
}
$before=State
if($before.phase -ne 'ShiftActive' -or $before.dead -or $before.survival.phase -ne 'surviving' -or $before.survival.remaining -lt 60){throw 'Fresh private QA survival round required.'}
$wins=$before.survival.wins
Probe qa_ai_pause
Probe qa_exit_inside
Probe qa_exit_outside
Until {(State).survival.wins -eq $wins} 'Early exit awarded a WIN.'
if((State).survival.exit.state -ne 0 -or -not (State).survival.exit.jammed){throw 'Exit was not locked before deadline.'}
# Advance only the QA clock. Being outside at unlock must not award a WIN.
Probe qa_advance 600
Until {(State).survival.phase -eq 'exit_open'} 'Deadline did not unlock exit.'
if((State).survival.wins -ne $wins -or (State).dead){throw 'Deadline awarded WIN or killed player.'}
Until {(State).survival.exit.state -ne 0 -and -not (State).survival.exit.jammed} 'Physical door stayed locked.'
Probe qa_exit_inside
Probe qa_exit_outside
Until {(State).survival.roundId -ne $before.survival.roundId -and (State).survival.wins -eq $wins+1} 'Living door crossing did not award exactly one WIN and start a fresh round.'
$won=State
Probe qa_exit_outside
if((State).survival.wins -ne $wins+1){throw 'Repeated crossing awarded another WIN.'}
$saved=Get-Content -LiteralPath (Join-Path $data 'survival-wins-v1.json') -Raw|ConvertFrom-Json
if($saved.wins -ne $wins+1 -or $saved.lastAwardedRound -ne $before.survival.roundId){throw 'WIN was not saved atomically for its round.'}
Until {(State).phase -eq 'ShiftActive' -and (State).survival.phase -eq 'surviving' -and (State).survival.roundId -ne $before.survival.roundId} 'Clean next round did not start.' 35
$next=State
if($next.dead -or $next.survival.remaining -lt 590 -or -not $next.survival.exit.jammed -or $next.survival.wins -ne $wins+1 -or $next.doors.Count -ne 1){throw 'Fresh round retained stale state/door.'}
Probe qa_catch
if((State).dead){throw 'First catch killed player.'}
Start-Sleep -Milliseconds 3600
Probe qa_catch
if((State).dead){throw 'Second catch killed player.'}
Start-Sleep -Milliseconds 3600
Probe qa_catch
Until {(State).survival.phase -eq 'failed'} 'Native catch did not fail the round.'
if((State).survival.wins -ne $wins){throw 'Final death must subtract exactly one WIN.'}
$failed=State
Until {(State).phase -in @('RunFail','Results','Lobby')} 'Native failure did not finish.'
Probe qa_new_round
Until {(State).phase -eq 'ShiftActive' -and (State).survival.remaining -gt 590 -and -not (State).dead} 'Restart after catch failed.' 35
$after=State
$evidence=@{schema=1;kind='native-offline-qa-clock-and-position-seams';liveTested=$false;at=[DateTime]::UtcNow.ToString('o');results=@('early crossing no WIN','zero unlocks only','outside at deadline no WIN','directional crossing one WIN','duplicate crossing no extra WIN','WIN file committed','clean next round 600s/closed door','native catch no WIN','restart after catch');before=$before;won=$won;next=$next;failed=$failed;after=$after}
[IO.File]::WriteAllText((Join-Path $data 'survival-native-result.json'),($evidence|ConvertTo-Json -Depth 12))
'Native survival regression passed. Natural keyboard walking remains a separate visual check.'
