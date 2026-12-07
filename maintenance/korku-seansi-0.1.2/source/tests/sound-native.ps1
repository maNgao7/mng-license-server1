$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$report=Join-Path $workspace 'outputs/market-selected-sounds-20261205/native-result.json'
$prefix='qa-sound-'+[Guid]::NewGuid().ToString('N')
function Read-Json($name){
 for($retry=0;$retry -lt 30;$retry++){try{return Get-Content -LiteralPath (Join-Path $control $name) -Raw|ConvertFrom-Json}catch{Start-Sleep -Milliseconds 50}}
 throw ('Test state unavailable: '+$name)
}
function Wait-Audio($id){
 $until=[DateTime]::UtcNow.AddSeconds(6)
 do{$d=Read-Json 'diagnostics.json';if($d.audio.lastSoundCommand -eq $id -and -not $d.audio.soundActive){return $d};Start-Sleep -Milliseconds 100}while([DateTime]::UtcNow -lt $until)
 throw ('Sound diagnostics did not complete: '+$id)
}
function Probe($action,$id,$sound='',$seconds=0,$volume=180,$amount=1){
 $global:LASTEXITCODE=0
 & (Join-Path $PSScriptRoot 'native-probe.ps1') -Action $action -Id $id -SoundId $sound -DurationSeconds $seconds -VolumePercent $volume -Amount $amount | Out-Null
 if($LASTEXITCODE -ne 0){throw ('Native probe failed: '+$id)}
}
Probe 'qa_ai_pause' ($prefix+'-pause')
$before=Read-Json 'diagnostics.json'
$selected=Get-Content -LiteralPath (Join-Path $workspace 'apps/last-call-market/assets/sounds/catalog.json') -Raw|ConvertFrom-Json
if($before.audio.selectedSounds -ne $selected.sounds.Count){throw 'Selected catalog not loaded.'}
$results=@()
foreach($sound in $selected.sounds){
 $id=$prefix+'-'+$sound.id;Probe 'noise' $id $sound.id .4 180
 $d=Wait-Audio $id
 if($d.audio.volumePercent -ne 180 -or [Math]::Abs($d.audio.gainMultiplier-1.8) -gt .0001 -or $d.audio.filterBlocks -lt 1){throw ('Audio gain callback failed: '+$sound.id)}
 if($d.audio.soundLooping -or [Math]::Abs($d.audio.durationSeconds-.4) -gt .0001){throw ('Short duration failed: '+$sound.id)}
 $results+=@{id=$sound.id;filterBlocks=$d.audio.filterBlocks;gainMultiplier=$d.audio.gainMultiplier;duration=$d.audio.durationSeconds}
}
$id=$prefix+'-loop';$loopSeconds=[float]($selected.sounds|Where-Object id -eq 'mario-jump').seconds+0.7
Probe 'noise' $id 'mario-jump' $loopSeconds 65
$d=Wait-Audio $id
if(-not $d.audio.soundLooping -or $d.audio.volumePercent -ne 65 -or [Math]::Abs($d.audio.durationSeconds-$loopSeconds) -gt .0001){throw 'Loop/adjusted gain failed.'}
$loop=@{seconds=$d.audio.durationSeconds;volumePercent=$d.audio.volumePercent;loop=$d.audio.soundLooping;filterBlocks=$d.audio.filterBlocks}
$state=Read-Json 'state.json';$noiseBefore=$state.nativeNoiseEmissions
$id=$prefix+'-mute';Probe 'noise' $id 'memati-elma' .4 0
$d=Wait-Audio $id;$state=Read-Json 'state.json'
if($d.audio.volumePercent -ne 0 -or $state.nativeNoiseEmissions -ne $noiseBefore){throw 'Muted sound emitted AI noise.'}
$id=$prefix+'-two';$starts=$d.audio.soundStarts;Probe 'noise' $id 'memati-elma' .4 180 2
$d=Wait-Audio $id
if($d.audio.soundStarts -ne $starts+2){throw 'Two units did not play exactly twice.'}
Probe 'noise' $id 'memati-elma' .4 180 2
Start-Sleep -Milliseconds 1200
$d=Read-Json 'diagnostics.json'
if($d.audio.soundStarts -ne $starts+2){throw 'Duplicate ID replayed sound.'}
$id=$prefix+'-new';Probe 'noise' $id 'memati-elma' .4 180
$d=Wait-Audio $id
if($d.audio.soundStarts -ne $starts+3){throw 'Genuinely new ID did not play.'}
$state=Read-Json 'state.json'
if($state.dead -or $d.health.lives -ne 3){throw 'Audio tests damaged player.'}
$result=@{at=[DateTime]::UtcNow.ToString('o');kind='private-offline-native';sounds=$results;loop=$loop;muteNoNoise=$true;twoUnitsPlayTwice=$true;duplicateDoesNotReplay=$true;newIdPlays=$true;health=$d.health.lives;nativeNoiseEmissions=$state.nativeNoiseEmissions;realLiveTest=$false}
[IO.File]::WriteAllText($report,($result|ConvertTo-Json -Depth 7),(New-Object Text.UTF8Encoding($false)))
'Native selected-sound playback, gain, trim/loop, mute and event-cardinality checks passed.'
