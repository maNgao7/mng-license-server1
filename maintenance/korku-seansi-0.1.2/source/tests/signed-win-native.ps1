param([Parameter(Mandatory=$true)][string]$DataDirectory)
$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
function ReadJ([string]$name){for($i=0;$i -lt 30;$i++){try{return Get-Content -LiteralPath (Join-Path $control $name) -Raw -ErrorAction Stop|ConvertFrom-Json}catch{Start-Sleep -Milliseconds 30}};throw ('Cannot read '+$name)}
function S {ReadJ 'state.json'}
function D {ReadJ 'diagnostics.json'}
function Until([scriptblock]$check,[string]$message,[int]$seconds=35){$end=[DateTime]::UtcNow.AddSeconds($seconds);do{if(& $check){return};Start-Sleep -Milliseconds 70}while([DateTime]::UtcNow -lt $end);throw $message}
function Probe([string]$action,[int]$amount=1){$global:LASTEXITCODE=0;& (Join-Path $PSScriptRoot 'native-probe.ps1') -Action $action -Amount $amount -DataDirectory $DataDirectory|Out-Null;if($LASTEXITCODE -ne 0){throw ('Native probe failed: '+$action)}}
function Saved {Get-Content -LiteralPath (Join-Path $DataDirectory 'survival-wins-v1.json') -Raw -Encoding UTF8|ConvertFrom-Json}
$script:steps=@()
$started=(Get-Process LastCallMarket -ErrorAction Stop).StartTime.ToUniversalTime()
Until {$s=S;$d=D;(Get-Item (Join-Path $control 'state.json')).LastWriteTimeUtc -gt $started.AddSeconds(2) -and (Get-Item (Join-Path $control 'diagnostics.json')).LastWriteTimeUtc -gt $started.AddSeconds(2) -and $s.phase -eq 'ShiftActive' -and -not $s.dead -and $d.patrol.count -eq 5 -and $d.window.sampleFrames -gt 60} 'Fresh native scene unavailable.'
Probe qa_ai_pause
Probe qa_microphone 1
if((S).survival.wins -ne 0){throw 'This regression requires isolated zero progress.'}
function Death([long]$before){
 $start=S;$id=$start.survival.roundId
 Probe health_remove 1000
 Until {(D).health.lives -eq 1} 'Health removal must preserve the last life.'
 if((S).survival.wins -ne $before){throw 'Non-final life loss changed WIN.'}
 Probe jumpscare
 if((S).survival.wins -ne $before -or (S).dead){throw 'Scare changed WIN or killed player.'}
 Probe qa_catch
 Until {$s=S;$s.dead -and $s.survival.phase -eq 'failed' -and $s.survival.wins -eq $before-1} 'Final native death did not subtract exactly one WIN.'
 $failed=S;$saved=Saved
 if($saved.schema -ne 2 -or $saved.wins -ne $before-1 -or $saved.lastSettledRound -ne $id -or $saved.lastOutcome -ne -1){throw 'Death result was not committed to schema 2.'}
 Start-Sleep -Milliseconds 1200
 if((S).survival.wins -ne $before-1 -or (Saved).wins -ne $before-1){throw 'Repeated failed frames deducted more than one WIN.'}
 Until {$s=S;$d=D;-not $s.dead -and $s.phase -eq 'ShiftActive' -and $s.survival.roundId -ne $id -and -not $d.death.active} 'Death did not return to a clean round.' 45
 Probe qa_ai_pause
 $next=S;$d=D
 if($next.survival.wins -ne $before-1 -or $d.health.lives -ne 3 -or $d.survivalTimer.running -or $d.patrol.count -ne 5){throw 'New round lost score or reset gameplay incorrectly.'}
 $script:steps+=@{kind='death';before=$before;after=$next.survival.wins;failedRound=$id;durable=$saved;nextRound=$next.survival.roundId}
 Write-Output ('Death '+$before+' -> '+$next.survival.wins+'; one deduction, persisted through clean restart.')
}
function Escape([long]$before){
 $id=(S).survival.roundId
 Probe qa_exit_inside 3
 Probe qa_advance 600
 Until {(S).survival.phase -eq 'exit_open'} 'Deadline did not open exit.'
 if((S).survival.wins -ne $before){throw 'Timer alone changed WIN.'}
 Probe qa_walk_exit
 Until {$s=S;$s.survival.roundId -ne $id -and $s.survival.wins -eq $before+1} 'Living exit did not award one WIN.'
 Probe qa_ai_pause
 $saved=Saved
 if($saved.wins -ne $before+1 -or $saved.lastOutcome -ne 1 -or $saved.lastSettledRound -ne $id){throw 'Escape result was not committed.'}
 $script:steps+=@{kind='exit';before=$before;after=$saved.wins;durable=$saved}
 Write-Output ('Exit '+$before+' -> '+$saved.wins+'; timer alone awarded nothing.')
}
Death 0
Escape -1
Escape 0
Death 1
$result=@{at=[DateTime]::UtcNow.ToString('o');scope='isolated offline native game; QA invokes native kill/exit movement; no LIVE';steps=$script:steps;final=S;lastLifeGiftProtected=$true;nonFinalLossNoScore=$true;scareNoScore=$true;repeatedFailureNoExtraDeduction=$true}
[IO.File]::WriteAllText((Join-Path $DataDirectory 'signed-win-native-result.json'),($result|ConvertTo-Json -Depth 10),(New-Object Text.UTF8Encoding($false)))
'Signed native WIN regression passed: 0 -> -1 -> 0 -> 1 -> 0.'
