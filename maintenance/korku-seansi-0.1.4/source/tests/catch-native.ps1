$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$data=Join-Path $workspace 'outputs/last-call-market-research-20261205/native-qa'
function ReadJson($name){for($i=0;$i -lt 30;$i++){try{return Get-Content -LiteralPath (Join-Path $control $name) -Raw|ConvertFrom-Json}catch{Start-Sleep -Milliseconds 30}};throw ('State unavailable: '+$name)}
function Until([scriptblock]$test,$message,[int]$seconds=20){$end=[DateTime]::UtcNow.AddSeconds($seconds);do{if(& $test){return};Start-Sleep -Milliseconds 80}while([DateTime]::UtcNow -lt $end);throw $message}
function Probe($action,$amount=1,$id=''){$global:LASTEXITCODE=0;$argsList=@{Action=$action;Amount=$amount};if($id){$argsList.Id=$id}; & (Join-Path $PSScriptRoot 'native-probe.ps1') @argsList|Out-Null;if($LASTEXITCODE -ne 0){throw ('Native probe failed: '+$action)}}
function FlatDistance($a,$b){[Math]::Sqrt([Math]::Pow($a[0]-$b[0],2)+[Math]::Pow($a[2]-$b[2],2))}
Until {$value=ReadJson 'diagnostics.json';$s=ReadJson 'state.json';$value.health.lives -eq 3 -and $value.patrol.count -eq 5 -and $s.phase -eq 'ShiftActive' -and -not $s.dead} 'Fresh three-life round required.'
$initial=ReadJson 'diagnostics.json'
if($initial.health.lives -ne 3 -or (ReadJson 'state.json').dead){throw 'Fresh three-life round required.'}
Probe qa_ai_pause
Until {(ReadJson 'diagnostics.json').patrol.count -eq 5} 'Five native monsters required.'
$baseRecoveries=$initial.catchRecovery.recoveries
$baseRelocations=$initial.patrol.relocations
$ids=@($initial.patrol.monsters|ForEach-Object id|Sort-Object)
$results=@()
for($n=1;$n -le 2;$n++){
 Probe qa_close_menu
 $beforePosition=(ReadJson 'state.json').player
 Probe qa_contact_monster
 Until {$s=ReadJson 'state.json';$s.player -and (FlatDistance $s.player $beforePosition) -gt 1} 'Contact positioning did not settle.' 3
 $contact=ReadJson 'state.json';$before=ReadJson 'diagnostics.json';$frames=$before.catchRecovery.nativeFrames
 Probe qa_ai_resume
 Probe test_noise
 Until {(ReadJson 'diagnostics.json').catchRecovery.active} 'Real native contact did not begin caught animation.'
 $during=ReadJson 'diagnostics.json'
 if((ReadJson 'state.json').dead -or $during.health.lives -ne 4-$n){throw 'Recoverable catch killed player or consumed life before presentation.'}
 Until {$d=ReadJson 'diagnostics.json';-not $d.catchRecovery.active -and $d.catchRecovery.recoveries -eq $baseRecoveries+$n} 'Caught animation did not recover.'
 Probe qa_ai_pause
 $after=ReadJson 'diagnostics.json';$state=ReadJson 'state.json'
 if($state.dead -or $state.phase -ne 'ShiftActive' -or $after.health.lives -ne 3-$n -or $after.catchRecovery.nativeFrames -le $frames -or $after.catchRecovery.error){throw 'Native animation/life recovery check failed.'}
 if((FlatDistance $state.player $contact.player) -gt .5){throw 'Player did not return to caught position.'}
 if($after.patrol.relocations -lt $baseRelocations+$n -or (FlatDistance $after.patrol.lastRelocatedPosition $state.player) -lt 23.9){throw 'Catcher did not relocate safely.'}
 if((@($after.patrol.monsters|ForEach-Object id|Sort-Object)-join ',') -ne ($ids-join ',')){throw 'Catch changed five-monster object identities.'}
 $results+=@{contact=$contact;during=$during.catchRecovery;after=$after.catchRecovery;relocation=$after.patrol.lastRelocatedPosition;lives=$after.health.lives}
 Start-Sleep -Milliseconds 3550
}
Probe health_add 2
Until {(ReadJson 'diagnostics.json').health.lives -eq 3} 'Added lives did not increase death chances.'
$id='qa-health-remove-'+[Guid]::NewGuid().ToString('N')
Probe health_remove 1 $id
Until {(ReadJson 'diagnostics.json').health.lives -eq 2} 'One health gift did not remove one life.'
Probe health_remove 1 $id
if((ReadJson 'diagnostics.json').health.lives -ne 2){throw 'Repeated health ID removed twice.'}
Probe health_remove 1
Until {(ReadJson 'diagnostics.json').health.lives -eq 1} 'Genuinely new health gift did not remove another life.'
Start-Sleep -Milliseconds 3550
Probe qa_contact_monster
Probe qa_ai_resume
try{Probe test_noise}catch{if(-not (ReadJson 'state.json').dead){throw}}
Until {(ReadJson 'state.json').dead} 'Final real catch did not invoke native death.'
Until {$value=ReadJson 'diagnostics.json';$value.health.lives -eq 0 -and -not $value.catchRecovery.active} 'Final death did not exhaust lives.'
$final=ReadJson 'state.json';$d=ReadJson 'diagnostics.json'
if($d.health.lives -ne 0 -or $d.catchRecovery.active){throw 'Final death did not exhaust lives.'}
$result=@{at=[DateTime]::UtcNow.ToString('o');kind='offline-native-real-contact';qaPositionedPlayer=$true;recoverableCatches=$results;healthAddRemove=$true;duplicateHealthIgnored=$true;final=$final;realLiveTest=$false}
[IO.File]::WriteAllText((Join-Path $data 'catch-native-result.json'),($result|ConvertTo-Json -Depth 15),(New-Object Text.UTF8Encoding($false)))
'Native caught presentations, same-position recovery, catcher relocation, health gifts and final death passed.'
