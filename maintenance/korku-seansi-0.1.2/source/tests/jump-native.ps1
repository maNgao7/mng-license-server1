$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$data=Join-Path $workspace 'outputs/last-call-market-research-20261205/native-qa'
function ReadJson([string]$name){for($i=0;$i -lt 30;$i++){try{return (Get-Content -LiteralPath (Join-Path $control $name) -Raw|ConvertFrom-Json)}catch{Start-Sleep -Milliseconds 20}};throw ('Cannot read '+$name)}
function State {ReadJson 'state.json'}
function Diagnostics {ReadJson 'diagnostics.json'}
function Until([scriptblock]$test,[string]$message,[int]$seconds=10){$end=[DateTime]::UtcNow.AddSeconds($seconds);do{if(& $test){return};Start-Sleep -Milliseconds 40}while([DateTime]::UtcNow -lt $end);throw $message}
function Probe([string]$action,[string]$id=''){$global:LASTEXITCODE=0;$argsList=@{Action=$action};if($id){$argsList.Id=$id};& (Join-Path $PSScriptRoot 'native-probe.ps1') @argsList;if($LASTEXITCODE -ne 0){throw ('Probe failed: '+$action)}}
$before=State;$diagnostics=Diagnostics
if($before.phase -ne 'ShiftActive' -or $before.dead){throw 'Fresh native QA required.'}
Probe qa_ai_pause
Probe qa_close_menu
$count=(Diagnostics).jump.count;$landings=(Diagnostics).jump.landings;$id='qa-jump-'+[Guid]::NewGuid().ToString('N')
Probe qa_jump $id
Until {(Diagnostics).jump.count -eq $count+1 -and (Diagnostics).jump.landings -eq $landings+1 -and -not (Diagnostics).jump.inFlight} 'Native jump did not leave ground and land.'
$jumped=Diagnostics;$landed=State
if($jumped.jump.peakRise -lt .5 -or $jumped.jump.peakRise -gt 2.2){throw 'Jump height outside normal range.'}
if([math]::Abs($landed.player[1]-$before.player[1]) -gt .15 -or $landed.dead){throw 'Player did not return safely to floor.'}
Probe qa_jump $id
Start-Sleep -Milliseconds 300
if((Diagnostics).jump.count -ne $count+1){throw 'Duplicate command caused a second jump.'}
Probe qa_open_menu
$rejected='qa-jump-menu-'+[Guid]::NewGuid().ToString('N')
$target=Join-Path $control ('inbox/command-'+$rejected+'.json')
[IO.File]::WriteAllText($target+'.tmp',(@{id=$rejected;action='qa_jump';amount=1;source='test'}|ConvertTo-Json -Compress))
[IO.File]::Move($target+'.tmp',$target)
Until {try{(Get-Content -LiteralPath (Join-Path $data ('receipts/'+$rejected+'.json')) -Raw -ErrorAction Stop|ConvertFrom-Json).status -eq 'error'}catch{$false}} 'Menu did not block jumping.'
if((Diagnostics).jump.count -ne $count+1){throw 'Menu jump changed count.'}
Probe qa_close_menu
$evidence=@{schema=1;at=[DateTime]::UtcNow.ToString('o');kind='native-CharacterController-jump';physicalSpaceTested=$false;results=@('native grounded impulse rises and lands','normal jump height','no floor drift','duplicate command ignored','B menu blocks jump');before=$before;jumped=$jumped;landed=$landed}
[IO.File]::WriteAllText((Join-Path $data 'jump-native-result.json'),($evidence|ConvertTo-Json -Depth 15))
'Native grounded jump regression passed.'
