$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$data=Join-Path $workspace 'outputs/last-call-market-research-20261205/native-qa'
function ReadJson([string]$name){for($i=0;$i -lt 30;$i++){try{return (Get-Content -LiteralPath (Join-Path $control $name) -Raw|ConvertFrom-Json)}catch{Start-Sleep -Milliseconds 20}};throw ('Cannot read '+$name)}
function State {ReadJson 'state.json'}
function Diagnostics {ReadJson 'diagnostics.json'}
function Until([scriptblock]$test,[string]$message,[int]$seconds=15){$end=[DateTime]::UtcNow.AddSeconds($seconds);do{if(& $test){return};Start-Sleep -Milliseconds 100}while([DateTime]::UtcNow -lt $end);throw $message}
function Probe([string]$action,[int]$amount=1,[string]$id=''){$global:LASTEXITCODE=0;$argsList=@{Action=$action;Amount=$amount};if($id){$argsList.Id=$id};& (Join-Path $PSScriptRoot 'native-probe.ps1') @argsList;if($LASTEXITCODE -ne 0){throw ('Probe failed: '+$action)};$last=(State).at;Until {(State).at -ne $last} 'Telemetry stopped.'}
function CentreDistance($state,$diagnostics){$sum=0;for($i=0;$i -lt 3;$i++){$sum+=[math]::Pow($state.player[$i]-$diagnostics.roundCycle.centre[$i],2)};[math]::Sqrt($sum)}
$before=State
if($before.phase -ne 'ShiftActive' -or $before.survival.phase -ne 'surviving' -or $before.dead){throw 'Fresh QA survival required.'}
Probe qa_ai_pause
Until {(Diagnostics).patrol.count -eq 5} 'Five monsters absent.'
$initial=Diagnostics
if((CentreDistance $before $initial) -gt 1){throw 'First round did not start at map centre.'}
$ids=@($initial.patrol.monsters|ForEach-Object {$_.id}|Sort-Object)
$cycles=@()
for($round=0;$round -lt 3;$round++){
 $start=State;$wins=$start.survival.wins;$oldId=$start.survival.roundId
 if($round -eq 0){
  Probe qa_exit_inside
  Probe qa_exit_outside
  if((State).survival.wins -ne $wins){throw 'Early exit awarded WIN.'}
 }
 Probe qa_exit_inside
 Probe qa_advance 600
 if((State).survival.phase -ne 'exit_open' -or (State).survival.wins -ne $wins){throw 'Zero must only unlock exit.'}
 $walkId='qa-cycle-walk-'+[Guid]::NewGuid().ToString('N')
 Probe qa_walk_exit 1 $walkId
 Until {(State).survival.roundId -ne $oldId -and (State).survival.wins -eq $wins+1} 'Exit did not automatically begin a new round.'
 Until {(Diagnostics).patrol.count -eq 5 -and (Diagnostics).roundCycle.automaticRestarts -eq $round+1} 'Patrol/round cycle did not settle.'
 $next=State;$diagnostics=Diagnostics
 if($next.phase -ne 'ShiftActive' -or $next.dead -or $next.survival.phase -ne 'surviving' -or $next.survival.remaining -lt 591 -or -not $next.survival.exit.jammed -or $next.survival.exit.state -ne 0){throw 'Fresh continuous round state invalid.'}
 if((CentreDistance $next $diagnostics) -gt .5 -or $diagnostics.health.lives -ne 3 -or $diagnostics.exitGuideVisible){throw 'Centre/health/marker did not reset.'}
 if($next.doors.Count -ne 1 -or $diagnostics.patrol.spawned -ne $initial.patrol.spawned -or $diagnostics.patrol.despawned -ne $initial.patrol.despawned){throw 'Continuous loop accumulated or recreated objects.'}
 if((@($diagnostics.patrol.monsters|ForEach-Object {$_.id}|Sort-Object) -join ',') -ne ($ids -join ',')){throw 'Native monster identity changed across continuous loop.'}
 Probe qa_walk_exit 1 $walkId
 if((State).survival.wins -ne $wins+1){throw 'Repeated exit delivery added a second WIN.'}
 $saved=Get-Content -LiteralPath (Join-Path $data 'survival-wins-v1.json') -Raw|ConvertFrom-Json
 if($saved.wins -ne $wins+1 -or $saved.lastAwardedRound -ne $oldId){throw 'Durable WIN is not tied to completed round.'}
 $cycles+=@{start=$start;next=$next;diagnostics=$diagnostics}
}
Probe qa_ai_resume
Until {@((Diagnostics).patrol.monsters|Where-Object {$_.state -ne 'Dormant' -and -not $_.paused}).Count -eq 5} 'New central round did not resume patrol.'
$after=Diagnostics
$evidence=@{schema=1;at=[DateTime]::UtcNow.ToString('o');kind='native-continuous-cycle';liveTested=$false;keyboardTested=$false;results=@('central clear floor start','early exit no WIN','zero only opens','three exits three WINs','instant new 600s rounds','full health per round','one closed exit per round','same five native monsters/no allocation growth','replayed event no WIN','durable WIN total','patrol resumes around central start');before=$before;cycles=$cycles;after=$after}
[IO.File]::WriteAllText((Join-Path $data 'cycle-native-result.json'),($evidence|ConvertTo-Json -Depth 18))
'Three automatic central survival cycles passed with native movement and stable monster objects.'
