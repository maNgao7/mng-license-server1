param([ValidateRange(10,120)][int]$ArrivalTimeoutSeconds=55)
$ErrorActionPreference='Stop'
# Run only against Main's already-open MARKET_QA preview. No launch, rebuild,
# settings write or AI positioning. Main enables QA push-to-talk before launch.
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$data=Join-Path $workspace 'outputs/last-call-market-research-20261205/native-qa'
$run='qah-'+[Guid]::NewGuid().ToString('N').Substring(0,8)
$trace=New-Object Collections.ArrayList
$failure=$null;$cleanupErrors=@();$result=$null;$initial=$null
function ReadJson([string]$name){
 for($retry=0;$retry -lt 30;$retry++){
  try{return Get-Content -LiteralPath (Join-Path $control $name) -Raw|ConvertFrom-Json}catch{Start-Sleep -Milliseconds 30}
 }
 throw ('State unavailable: '+$name)
}
function Probe([string]$action,[string]$id='', [string]$sound='', [float]$duration=0,[float]$volume=180,[int]$amount=1){
 if(-not $id){$id=$run+'-'+[Guid]::NewGuid().ToString('N').Substring(0,8)}
 $global:LASTEXITCODE=0
 & (Join-Path $PSScriptRoot 'native-probe.ps1') -Action $action -Id $id -SoundId $sound -DurationSeconds $duration -VolumePercent $volume -Amount $amount|Out-Null
 if($LASTEXITCODE -ne 0){throw ('Native probe failed: '+$action+' / '+$id)}
}
function Distance($a,$b){
 if($null -eq $a -or $null -eq $b -or $a.Count -ne 3 -or $b.Count -ne 3){throw 'Missing 3D position telemetry.'}
 [Math]::Sqrt([Math]::Pow($a[0]-$b[0],2)+[Math]::Pow($a[1]-$b[1],2)+[Math]::Pow($a[2]-$b[2],2))
}
function FlatDistance($a,$b){
 if($null -eq $a -or $null -eq $b -or $a.Count -ne 3 -or $b.Count -ne 3){throw 'Missing navigation position telemetry.'}
 [Math]::Sqrt([Math]::Pow($a[0]-$b[0],2)+[Math]::Pow($a[2]-$b[2],2))
}
function Time($value){
 if($value -is [DateTime]){return $value.ToUniversalTime()}
 return [DateTimeOffset]::Parse([string]$value).UtcDateTime
}
function Frame($after=$null){
 $end=[DateTime]::UtcNow.AddSeconds(5)
 do{
  $d=ReadJson 'diagnostics.json'
  if(-not $after -or (Time $d.at) -gt (Time $after)){
   $s=ReadJson 'state.json'
   if(([DateTime]::UtcNow-(Time $d.at)).TotalSeconds -gt 4){throw 'Stale diagnostics; QA game must already be running.'}
   if($null -eq $d.patrol.actionSound -or $d.patrol.count -ne 5){throw 'Five-monster actionSound diagnostics required.'}
   if(-not $d.microphone.pushToTalk -or $d.microphone.gameNoise -gt .001 -or $d.microphone.talking){throw 'Controlled test requires QA push-to-talk with no T input or native voice noise.'}
   if($s.phase -ne 'ShiftActive' -or $s.dead -or $d.catchRecovery.active){throw 'Hearing observation interrupted by native catch/death/round transition.'}
   if($initial){
    if($s.survival.roundId -ne $initial.state.survival.roundId -or $s.survival.wins -ne $initial.state.survival.wins){throw 'Round or WIN changed during hearing test.'}
    if((@($d.patrol.monsters|ForEach-Object id|Sort-Object)-join ',') -ne (@($initial.diag.patrol.monsters|ForEach-Object id|Sort-Object)-join ',')){throw 'Native AI identities changed.'}
    foreach($field in @('spawned','despawned','relocations')){if($d.patrol.$field -ne $initial.diag.patrol.$field){throw ('Native population/relocation changed: '+$field)}}
    if($d.health.lives -ne $initial.diag.health.lives){throw 'Hearing test unexpectedly consumed a life.'}
   }
   return @{diag=$d;state=$s}
  }
  Start-Sleep -Milliseconds 80
 }while([DateTime]::UtcNow -lt $end)
 throw 'No fresh native diagnostics.'
}
function NoNewAttraction($before,$after,[bool]$sameStarts=$true){
 foreach($field in @('pulses','deliveries')){
  if($after.diag.patrol.actionSound.$field -ne $before.diag.patrol.actionSound.$field){throw ('Negative control generated action '+$field)}
 }
 if($after.state.nativeNoiseEmissions -ne $before.state.nativeNoiseEmissions){throw 'Negative control emitted gameplay noise.'}
 if($sameStarts -and $after.diag.audio.soundStarts -ne $before.diag.audio.soundStarts){throw 'Negative control started another action sound.'}
 foreach($old in $before.diag.patrol.monsters){
  $new=@($after.diag.patrol.monsters|Where-Object id -eq $old.id)[0]
  if($new.actionHeard -ne $old.actionHeard -or $new.actionPending){throw 'Negative control scheduled or delivered another AI attraction.'}
 }
}
try{
 $initial=Frame
 Probe qa_ai_pause
 Probe qa_open_menu
 Probe qa_hearing_emitter
 # Fence after the positioning receipt, not the pre-probe initial snapshot.
 $source=Frame (ReadJson 'diagnostics.json').at
 # Far coverage is measured, never inferred from a named fixture or fake distance.
 $far=@($source.diag.patrol.monsters|Where-Object {(FlatDistance $_.position $source.state.player) -ge 100}|ForEach-Object id)
 if($far.Count -eq 0){throw 'Fixture has no native AI at least 100 m from the emitter; reposition the player and rerun.'}
 Probe qa_ai_resume
 $id=$run+'-audible'
 Probe noise $id 'memati-elma' .1 180
 $end=[DateTime]::UtcNow.AddSeconds(6);$heard=$null
 do{
  $sample=Frame
  if($sample.diag.audio.lastSoundCommand -eq $id -and -not $sample.diag.audio.soundActive -and $sample.state.lastNoiseId -eq $id -and $sample.diag.patrol.actionSound.delivered -eq 5){$heard=$sample;break}
  Start-Sleep -Milliseconds 80
 }while([DateTime]::UtcNow -lt $end)
 if(-not $heard){throw 'Real selected action sound did not finish and deliver to all five native AI.'}
 $point=$heard.state.lastNoisePosition;$pulse=$heard.diag.patrol.actionSound.pulses
 if($pulse -le $source.diag.patrol.actionSound.pulses -or $heard.diag.patrol.actionSound.recipients -ne 5 -or (Distance $point $heard.diag.patrol.actionSound.position) -gt .05){throw 'Action pulse source/recipients mismatch.'}
 if((FlatDistance $point $source.state.player) -gt .1 -or [Math]::Abs($point[1]-$source.state.player[1]-1.6) -gt .2){throw 'Sound was not emitted at the actual player position plus the native 1.6 m voice offset.'}
 foreach($monster in $heard.diag.patrol.monsters){
  if($monster.actionHeard -ne $pulse -or $monster.actionPending -or (Distance $monster.actionPosition $point) -gt .05 -or (Distance $monster.destination $point) -gt .05){throw ('Exact native heard/destination point missing: '+$monster.id)}
  if($monster.state -ne 'Investigate' -or -not $monster.actionRush -or $monster.huntTarget -ne -1 -or -not $monster.onNavMesh -or $monster.paused){throw ('Native unattributed-lure Investigate missing: '+$monster.id)}
  if($monster.agentSpeed -le 0 -or $monster.agentSpeed -gt $monster.huntSpeed+.02){throw ('Invalid native rush speed: '+$monster.id)}
 }
 # Only the player is silently positioned, after playback, while AI is briefly
 # paused. The heard point remains in the market, away from the front safe zone.
 Probe qa_ai_pause
 Probe qa_exit_inside -amount 3
 $retreated=Frame $heard.diag.at
 if((FlatDistance $retreated.state.player $point) -lt 25){throw 'Silent player retreat did not separate the live player from the last sound point.'}
 NoNewAttraction $heard $retreated
 Probe qa_ai_resume
 $last=Frame $retreated.diag.at
 $moved=@{};$searched=@{};$fast=@{};$closest=@{}
 # The nearest creature can finish its rush while QA pauses/repositions only
 # the player. Keep the actual earlier Investigate observation as evidence;
 # never discard a measured native HuntSpeed just because the next frame is Search.
 foreach($monster in $heard.diag.patrol.monsters){if($monster.agentSpeed -ge $monster.huntSpeed-.05 -and $monster.actionRush){$fast[$monster.id]=$true}}
 foreach($monster in $last.diag.patrol.monsters){$closest[$monster.id]=FlatDistance $monster.position $point}
 $observeEnd=[DateTime]::UtcNow.AddSeconds($ArrivalTimeoutSeconds)
 while($searched.Count -lt 5 -and [DateTime]::UtcNow -lt $observeEnd){
  $next=Frame $last.diag.at
  NoNewAttraction $heard $next
  $dt=((Time $next.diag.at)-(Time $last.diag.at)).TotalSeconds
  if($dt -le 0 -or $dt -gt 3){throw 'Movement observation gap prevents a useful no-teleport check.'}
  foreach($monster in $next.diag.patrol.monsters){
   $old=@($last.diag.patrol.monsters|Where-Object id -eq $monster.id)[0]
   $step=FlatDistance $monster.position $old.position;$distance=FlatDistance $monster.position $point
   if($step -gt [Math]::Max($old.huntSpeed,$monster.huntSpeed)*$dt+1.5){throw ('Native AI discontinuity/possible teleport: '+$monster.id)}
   if(-not $monster.onNavMesh -or $monster.paused){throw ('Native AI left active NavMesh navigation: '+$monster.id)}
   if($monster.actionHeard -ne $pulse -or (Distance $monster.actionPosition $point) -gt .05){throw ('Silent movement replaced the remembered sound point: '+$monster.id)}
   if($step -gt .05 -and $monster.moveSpeed -gt .05 -and $monster.agentSpeed -gt 0){$moved[$monster.id]=$true}
   if($monster.agentSpeed -ge $monster.huntSpeed-.05 -and $monster.actionRush){$fast[$monster.id]=$true}
   $closest[$monster.id]=[Math]::Min($closest[$monster.id],$distance)
   if($monster.state -eq 'Investigate'){
    if((Distance $monster.destination $point) -gt .05 -or $monster.huntTarget -ne -1){throw ('AI tracked the silent current player rather than last sound: '+$monster.id)}
   }elseif($monster.state -eq 'Search'){
    # Native arrival switches to Search before its random search waypoint.
    # Observe proximity at that transition; do not require every later waypoint
    # to equal the original sound or mistake search wandering for tracking.
    if(-not $searched.ContainsKey($monster.id)){
     if($closest[$monster.id] -gt 3){throw ('AI searched before reaching the last sound point: '+$monster.id)}
     if($monster.actionRush -or $monster.huntTarget -ne -1){throw ('Search retained action chase/player tracking: '+$monster.id)}
     $searched[$monster.id]=$next.diag.at
    }
   }elseif(-not $searched.ContainsKey($monster.id)){throw ('Unexpected native state before sound arrival: '+$monster.id+' / '+$monster.state)}
  }
  [void]$trace.Add(@{at=$next.diag.at;monsters=$next.diag.patrol.monsters})
  $last=$next
 }
 if($searched.Count -ne 5 -or $moved.Count -ne 5 -or $fast.Count -ne 5){throw ('Not all five completed native rush/movement/arrival/Search: moved='+$moved.Count+', fast='+$fast.Count+', searched='+$searched.Count)}
 # All three controls run with native AI active and the player quietly away.
 $before=$last
 Probe noise $id 'memati-elma' .1 180
 $after=Frame $before.diag.at;$after=Frame $after.diag.at
 NoNewAttraction $before $after
 $duplicate=$after
 Probe noise ($run+'-muted') 'memati-elma' .1 0
 $muted=Frame $after.diag.at
 if($muted.diag.audio.lastSoundCommand -ne $run+'-muted' -or $muted.diag.audio.soundActive){$muted=Frame $muted.diag.at}
 if($muted.diag.audio.lastSoundCommand -ne $run+'-muted' -or $muted.diag.audio.volumePercent -ne 0 -or $muted.diag.audio.soundStarts -ne $after.diag.audio.soundStarts+1){throw 'Muted action did not execute exactly once at zero gain.'}
 NoNewAttraction $after $muted $false
 Probe qa_preview_sound -sound original03 -volume 180
 $preview=Frame $muted.diag.at
 if(-not $preview.diag.soundPreview.playing -or $preview.diag.soundPreview.filterBlocks -lt 1){$preview=Frame $preview.diag.at}
 if(-not $preview.diag.soundPreview.playing -or $preview.diag.soundPreview.filterBlocks -lt 1){throw 'UI audition did not actually play.'}
 NoNewAttraction $muted $preview
 Probe qa_preview_stop
 $stopped=Frame $preview.diag.at
 NoNewAttraction $preview $stopped
 if($stopped.diag.soundPreview.playing -or $stopped.diag.soundPreview.loading){throw 'UI audition did not stop.'}
 $result=@{passed=$true;kind='offline-native-action-hearing';realLiveTest=$false;initial=$initial;source=$source;heard=$heard;retreated=$retreated;far100mIds=$far;movedIds=@($moved.Keys);huntSpeedIds=@($fast.Keys);searchArrival=$searched;minimumDistanceToSound=$closest;duplicate=$duplicate;muted=$muted;preview=$preview;sampledMovementOnly=$true;trace=$trace}
}catch{
 $failure=$_
 $result=@{passed=$false;kind='offline-native-action-hearing';error=$_.Exception.Message;initial=$initial;trace=$trace}
}finally{
 # Leave a safe paused QA session for Main; never close its process or change
 # microphone preferences. Main restores its QA push-to-talk setting afterwards.
 if($initial){
  foreach($action in @('qa_preview_stop','qa_ai_pause','qa_close_menu')){
   try{Probe $action}catch{$cleanupErrors+=$_.Exception.Message}
  }
 }
 if($result){
  $result.at=[DateTime]::UtcNow.ToString('o');$result.cleanupErrors=$cleanupErrors
  [IO.File]::WriteAllText((Join-Path $data 'action-hearing-native-result.json'),($result|ConvertTo-Json -Depth 18),(New-Object Text.UTF8Encoding($false)))
 }
}
if($failure){throw $failure}
if($cleanupErrors.Count){throw ($cleanupErrors -join '; ')}
'Five native AI heard the exact action point (including measured 100m coverage), rushed via sampled continuous navigation, searched after arrival, and ignored replay/mute/UI audition. QA AI left paused; microphone preference unchanged.'
