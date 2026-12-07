$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$data=Join-Path $workspace 'outputs/last-call-market-research-20261205/native-qa'
function Read($name){for($n=0;$n -lt 30;$n++){try{return Get-Content -LiteralPath (Join-Path $control $name) -Raw -ErrorAction Stop|ConvertFrom-Json}catch{Start-Sleep -Milliseconds 30}};throw ('Cannot read '+$name)}
function Until([scriptblock]$test,$message,[int]$seconds=20){$end=[DateTime]::UtcNow.AddSeconds($seconds);do{if(& $test){return};Start-Sleep -Milliseconds 80}while([DateTime]::UtcNow -lt $end);throw $message}
function Probe($action,$amount=1,$sound='',$duration=0,$start=0,$end=0,$id=''){
 $global:LASTEXITCODE=0;$argsList=@{Action=$action;Amount=$amount;SoundId=$sound;DurationSeconds=$duration;StartSeconds=$start;EndSeconds=$end}
 if($id){$argsList.Id=$id}; & (Join-Path $PSScriptRoot 'native-probe.ps1') @argsList|Out-Null
 if($LASTEXITCODE -ne 0){throw ('Native probe failed: '+$action)}
}
Until {$s=Read 'state.json';$d=Read 'diagnostics.json';$s.phase -eq 'ShiftActive' -and $d.window -and $d.microphoneHearing.initialized -and $d.patrol.count -eq 5} 'Updated native game not ready.' 45
Probe qa_ai_pause
$before=Read 'state.json';$originalRound=$before.survival.roundId;$wins=$before.survival.wins
$baseDeathRequests=(Read 'diagnostics.json').death.requests
$difficulty=Read 'diagnostics.json'
if([Math]::Abs($difficulty.patrol.speedMultiplier-1.725) -gt .0001 -or @($difficulty.patrol.monsters|Where-Object {[Math]::Abs($_.huntSpeed-10.35) -gt .01}).Count){throw 'Creature speeds are not 50 percent above previous 1.15 multiplier.'}
Probe qa_round_settings 90
Until {$s=Read 'state.json';$d=Read 'diagnostics.json';$s.survival.remaining -gt 88 -and $s.survival.remaining -le 90 -and $d.survivalTimer.limit -eq 90} 'Apply did not immediately change active countdown.'
$saved=Get-Content -LiteralPath (Join-Path $data 'tikmng-actions-v1.json') -Raw|ConvertFrom-Json
if($saved.escapeSeconds -ne 90 -or (Read 'state.json').survival.roundId -ne $originalRound){throw 'Immediate settings did not persist or changed round identity.'}
Probe qa_advance 90
Until {(Read 'state.json').survival.phase -eq 'exit_open'} 'Test deadline did not open exit.'
Probe qa_round_settings 600
Until {$s=Read 'state.json';$s.survival.remaining -gt 598 -and $s.survival.remaining -le 600 -and $s.survival.phase -eq 'surviving' -and $s.survival.exit.jammed} 'Apply did not close old exit/reset time.'
if((Read 'state.json').survival.wins -ne $wins){throw 'Time editing awarded WIN.'}
$starts=(Read 'diagnostics.json').audio.soundStarts;$id='qat-'+[Guid]::NewGuid().ToString('N').Substring(0,10)
Probe noise 1 memati-elma 0 .2 .55 $id
Until {$d=Read 'diagnostics.json';$d.audio.soundStarts -eq $starts+1 -and -not $d.audio.soundActive -and [Math]::Abs($d.audio.durationSeconds-.35) -lt .01} 'Selected sound span did not play.'
$cut=Read 'diagnostics.json'
if($cut.audio.filterBlocks -lt 1 -or [Math]::Abs($cut.soundRange.startSeconds-.2) -gt .001 -or [Math]::Abs($cut.soundRange.endSeconds-.55) -gt .001){throw 'Actual crop/gain output missing.'}
Probe noise 1 memati-elma 0 .2 .55 $id
if((Read 'diagnostics.json').audio.soundStarts -ne $starts+1){throw 'Duplicate trimmed sound replayed.'}
Probe noise 1 memati-elma .8 .2 .55
Until {$d=Read 'diagnostics.json';$d.audio.soundStarts -eq $starts+2 -and -not $d.audio.soundActive} 'Looped selected span did not finish.'
if(-not (Read 'diagnostics.json').audio.soundLooping){throw 'Extended duration did not loop selected span.'}
Probe health_remove 1000
Until {(Read 'diagnostics.json').health.lives -eq 1} 'Final-catch fixture not ready.'
$floor=Read 'diagnostics.json';Probe health_remove 1000
Start-Sleep -Milliseconds 1100
if((Read 'state.json').dead -or (Read 'diagnostics.json').health.lives -ne 1){throw 'Health gift removed the protected last life.'}
& (Join-Path $PSScriptRoot 'native-probe.ps1') -Action qa_contributor_fixture -Avatar 'https://p16-sign.tiktokcdn.com/tikmng-offline-qa.png'|Out-Null
Probe qa_contact_monster
Probe qa_ai_resume
try{Probe test_noise}catch{if(-not (Read 'state.json').dead){throw}}
Until {(Read 'state.json').dead} 'Final real contact did not kill.'
Until {$d=Read 'diagnostics.json';$d.death.active -and $d.death.deathTitle -eq 'ÖLDÜN' -and $d.death.title -eq 'Seni öldüren kişiler' -and $d.death.alpha -ge .95 -and $d.death.countdown -ge 9} 'Death title/fade/countdown missing.' 15
$death=Read 'diagnostics.json'
if($death.death.contributors -lt 1 -or $death.death.holdSeconds -ne 10){throw 'Round gift participants or 10-second hold missing.'}
Until {$d=Read 'diagnostics.json';$d.death.countdown -le 5 -and $d.death.countdown -ge 3 -and $d.death.active} 'Death countdown did not advance.' 10
Until {$s=Read 'state.json';$d=Read 'diagnostics.json';-not $s.dead -and $s.phase -eq 'ShiftActive' -and $s.survival.roundId -ne $originalRound -and -not $d.death.active -and $d.health.lives -eq 3 -and $d.patrol.count -eq 5} 'Death did not automatically return to clean native round.' 45
Probe qa_ai_pause
$after=Read 'state.json';$last=Read 'diagnostics.json'
if($after.survival.wins -ne $wins-1 -or $last.survivalTimer.running -or $last.survivalTimer.limit -ne 600 -or $last.death.requests -ne $baseDeathRequests+1){throw 'Death must deduct exactly one WIN and preserve timer readiness/single reset.'}
$result=@{at=[DateTime]::UtcNow.ToString('o');kind='offline-native-improvements';realLive=$false;realMicrophoneSpeech=$false;contributorPortraitIsFixture=$true;immediateTimeApply=$true;timeApplyClosesExit=$true;trim=$cut.soundRange;trimDuration=$cut.audio.durationSeconds;trimGainBlocks=$cut.audio.filterBlocks;duplicateNoReplay=$true;selectedSpanLoop=$true;healthGiftsPreserveLastLife=$true;onlyMonsterKilled=$true;difficulty=$difficulty.patrol.speedMultiplier;death=$death.death;after=$last|Select-Object health,survivalTimer,death,window,microphoneHearing}
[IO.File]::WriteAllText((Join-Path $data 'improvements-native-result.json'),($result|ConvertTo-Json -Depth 9),(New-Object Text.UTF8Encoding($false)))
'Immediate time apply, cropped/looped audio, +50% speed and real death/fade/clean restart passed. QA paused for main UI verification.'
