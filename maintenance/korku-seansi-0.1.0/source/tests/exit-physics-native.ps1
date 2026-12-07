$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$data=Join-Path $workspace 'outputs/last-call-market-research-20261205/native-qa'
function State {for($retry=0;$retry -lt 20;$retry++){try{return (Get-Content -LiteralPath (Join-Path $control 'state.json') -Raw|ConvertFrom-Json)}catch{Start-Sleep -Milliseconds 20}};throw 'Game state unavailable.'}
function Diagnostics {for($retry=0;$retry -lt 20;$retry++){try{return (Get-Content -LiteralPath (Join-Path $control 'diagnostics.json') -Raw|ConvertFrom-Json)}catch{Start-Sleep -Milliseconds 20}};throw 'Game diagnostics unavailable.'}
function Until([scriptblock]$test,[string]$message,[int]$seconds=15){$end=[DateTime]::UtcNow.AddSeconds($seconds);do{if(& $test){return};Start-Sleep -Milliseconds 100}while([DateTime]::UtcNow -lt $end);throw $message}
function Probe([string]$action,[int]$amount=1){$global:LASTEXITCODE=0;& (Join-Path $PSScriptRoot 'native-probe.ps1') -Action $action -Amount $amount;if($LASTEXITCODE -ne 0){throw ('Probe failed: '+$action)};$last=(State).at;Until {(State).at -ne $last} 'Telemetry stopped.'}
$before=State
if($before.phase -ne 'ShiftActive' -or $before.survival.phase -ne 'surviving' -or $before.dead -or $before.survival.remaining -lt 90){throw 'Fresh QA round needed.'}
$wins=$before.survival.wins
Probe qa_ai_pause
if((Diagnostics).exitLighting.level -gt .15){throw 'Closed exit is already at full escape brightness.'}
Probe qa_pause_regression
Probe qa_exit_inside
Probe qa_walk_exit
$blocked=State
$exit=$blocked.survival.exit
$side=0.0;for($i=0;$i -lt 3;$i++){$side+=($blocked.player[$i]-$exit.position[$i])*$exit.outward[$i]}
if($side -ge -.15 -or $blocked.survival.wins -ne $wins -or -not $exit.jammed){throw 'Native CharacterController passed through locked door.'}
$advance=[int][math]::Floor((State).survival.remaining)-35
Probe qa_advance $advance
if((Diagnostics).exitGuideVisible){throw 'Exit direction shown before final 30s.'}
Probe qa_advance 10
Until {(Diagnostics).exitGuideVisible} 'Exit direction did not appear in final 30s.'
$guided=State
Probe qa_advance 600
if((State).survival.wins -ne $wins){throw 'Deadline alone awarded WIN.'}
Until {(Diagnostics).exitLighting.open -and (Diagnostics).exitLighting.level -ge .9 -and (Diagnostics).exitLighting.intensity -ge 3} 'Open exit did not illuminate its interior.'
Probe qa_walk_exit
Until {(State).survival.roundId -ne $before.survival.roundId -and (State).survival.wins -eq $wins+1} 'Native input could not walk through opened door into new round.'
$won=State
if($won.dead -or -not $won.survival.exit.jammed -or $won.survival.remaining -lt 590){throw 'Automatic central round transition failed.'}
$evidence=@{schema=1;at=[DateTime]::UtcNow.ToString('o');kind='native-Fusion-input-and-CharacterController';keyboardTested=$false;liveTested=$false;results=@('ESC/settings visible','native forward input blocked by closed door','exit guide only final 30s','zero opens only','open exit interior and spill light','native forward input crosses open door','exactly one persisted WIN','automatic fresh round');before=$before;blocked=$blocked;guided=$guided;won=$won}
[IO.File]::WriteAllText((Join-Path $data 'exit-physics-result.json'),($evidence|ConvertTo-Json -Depth 10))
'Exit physics regression passed using native movement input, not a teleport across the door.'
