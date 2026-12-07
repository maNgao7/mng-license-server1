param([Parameter(Mandatory=$true)][string]$DataDirectory)
$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$data=[IO.Path]::GetFullPath($DataDirectory)
if(-not $data.StartsWith((Join-Path $workspace 'outputs/'),[StringComparison]::OrdinalIgnoreCase)){throw 'Isolated QA required'}
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$checks=New-Object Collections.Generic.List[object]
function View {for($i=0;$i -lt 30;$i++){try{return [pscustomobject]@{d=(Get-Content (Join-Path $control 'diagnostics.json') -Raw|ConvertFrom-Json);s=(Get-Content (Join-Path $control 'state.json') -Raw|ConvertFrom-Json)}}catch{Start-Sleep -Milliseconds 30}};throw 'Native state unavailable'}
function Until([scriptblock]$test,[string]$label,[int]$seconds=12){$end=[DateTime]::UtcNow.AddSeconds($seconds);do{$v=View;if(& $test $v){$checks.Add([pscustomobject]@{check=$label;view=$v});return $v};Start-Sleep -Milliseconds 80}while([DateTime]::UtcNow -lt $end);throw ('Timed out: '+$label)}
function Qa([string]$action,[int]$amount=1){$global:LASTEXITCODE=0;$r=& (Join-Path $PSScriptRoot 'native-probe.ps1') -Action $action -Amount $amount -DataDirectory $data;if($LASTEXITCODE -ne 0 -or ($r|ConvertFrom-Json).status -ne 'accepted'){throw ('QA command failed '+$action)}}
function Post([string]$id,[int]$count,[float]$duration,[int]$epoch=0,[bool]$blocked=$false){$path=Join-Path $control ('inbox/command-'+$id+'.json');$tmp=$path+'.tmp';[IO.File]::WriteAllText($tmp,(@{id=$id;action='noise';soundId='metal-pipe';amount=$count;durationSeconds=$duration;volumePercent=50;source='test';sender='Continuity test';actionEpoch=$epoch;blockedAtEnqueue=$blocked}|ConvertTo-Json -Compress),(New-Object Text.UTF8Encoding($false)));[IO.File]::Move($tmp,$path)}
function Receipt([string]$id){$f=Join-Path $data ('receipts/'+$id+'.json');try{return (Get-Content -LiteralPath $f -Raw -ErrorAction Stop|ConvertFrom-Json).status}catch{return ''}}
function Fatal {Qa health_remove 2;Qa qa_ai_resume;Qa qa_contact_monster;$null=Until {param($v) $v.d.catchRecovery.active -and $v.d.health.lives -eq 1} 'native final-life catch';return (Until {param($v) $v.d.health.lives -eq 0 -and $v.s.survival.phase -eq 'failed'} 'native final death' 12)}
function Restart {return (Until {param($v) $v.d.health.lives -eq 3 -and $v.s.survival.phase -eq 'surviving' -and -not $v.d.death.active -and $v.d.survivalTimer.running} 'new round starts running' 25)}
try{
 Qa qa_microphone;Qa qa_start_game
 $initial=Until {param($v) $v.d.patrol.count -eq 3 -and $v.s.survival.phase -eq 'surviving'} 'stage one begins with three creatures'
 if($initial.s.survival.wins -ne 0 -or $initial.d.actionContinuity.enabled){throw 'Old WIN or continuity default leaked into fresh campaign'}
 Qa qa_ai_pause;Qa qa_move 2
 $null=Until {param($v) $v.d.movement.peakSprintSpeed -gt 7.3 -and $v.d.patrol.speedMultiplier -gt 2.06} 'both current speeds increased twenty percent'
 $base=(View).d.audio.soundStarts;$off='off-ten-'+[Guid]::NewGuid().ToString('N');$oldEpoch=(View).s.actionEpoch
 Post $off 10 2
 $null=Until {param($v) $v.d.audio.soundStarts -gt $base} 'off mode starts live current-round sound'
 $null=Fatal
 $null=Until {param($v) (Receipt $off) -eq 'cancelled' -and -not $v.d.audio.soundActive} 'off cancels multi-unit effect on death'
 $during='dead-'+[Guid]::NewGuid().ToString('N');Post $during 1 .2
 $null=Until {param($v) (Receipt $during) -eq 'queued' -and -not $v.d.audio.soundActive} 'genuinely new death-screen event waits without executing'
 $stopped=(View).d.audio.soundStarts;$null=Restart;Qa qa_ai_pause
 $null=Until {param($v) (Receipt $during) -eq 'accepted' -and $v.d.audio.soundStarts -eq $stopped+1} 'new post-death gift executes once after respawn'
 $stopped++
 Start-Sleep -Milliseconds 2300
 if((View).d.audio.soundStarts -ne $stopped -or $stopped-$base -ge 10){throw 'Off mode replayed prior units after respawn'}
 $late='late-'+[Guid]::NewGuid().ToString('N');Post $late 1 .2 $oldEpoch
 $null=Until {param($v) (Receipt $late) -eq 'cancelled' -and $v.d.audio.soundStarts -eq $stopped} 'delayed old generation is terminally cancelled'
 $fresh='new-'+[Guid]::NewGuid().ToString('N');Post $fresh 1 .2
 $null=Until {param($v) (Receipt $fresh) -eq 'accepted' -and $v.d.audio.soundStarts -eq $stopped+1} 'genuinely new event executes once'
 Qa qa_continuity 1
 $on='on-ten-'+[Guid]::NewGuid().ToString('N');$onBase=(View).d.audio.soundStarts;Post $on 10 1.5
 $null=Until {param($v) $v.d.audio.soundStarts -gt $onBase} 'enabled continuity starts current work'
 $null=Fatal;$atDeath=(View).d.audio.soundStarts
 $null=Restart;Qa qa_ai_pause
 $null=Until {param($v) (Receipt $on) -eq 'accepted' -and $v.d.audio.soundStarts -eq $onBase+10} 'enabled mode resumes remaining ten total units' 35
 if($atDeath -ge $onBase+10){throw 'Carry test did not leave any pending units before death'}
 Qa qa_continuity 0
 [pscustomobject]@{passed=$true;checks=$checks;scope='Isolated offline death/carry/new-event and speed test; no LIVE'}|ConvertTo-Json -Depth 22|Set-Content (Join-Path $data 'continuity-native-result.json')
 'Continuity, fresh WIN and speed native checks passed.'
}catch{[pscustomobject]@{passed=$false;error=$_.Exception.Message;checks=$checks}|ConvertTo-Json -Depth 22|Set-Content (Join-Path $data 'continuity-native-result.json');throw}
