$ErrorActionPreference='Stop'
if($PSVersionTable.PSVersion.Major -lt 7){& pwsh.exe -NoProfile -File $PSCommandPath;if($LASTEXITCODE -ne 0){throw 'Native feedback test failed.'};return}
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$data=Join-Path $workspace 'outputs/last-call-market-research-20261205/native-qa'
$evidence=Join-Path $workspace 'outputs/last-call-market-feedback-20261206'
[void][IO.Directory]::CreateDirectory($evidence)
function ReadJson([string]$name){for($retry=0;$retry -lt 25;$retry++){try{return Get-Content -LiteralPath (Join-Path $control $name) -Raw -Encoding UTF8|ConvertFrom-Json}catch{Start-Sleep -Milliseconds 30}};throw ('State unavailable: '+$name)}
function ReadD {ReadJson 'diagnostics.json'}
function ReadS {ReadJson 'state.json'}
function Until([scriptblock]$test,[string]$message){$until=[DateTime]::UtcNow.AddSeconds(30);do{if(& $test){return};Start-Sleep -Milliseconds 70}while([DateTime]::UtcNow -lt $until);throw $message}
function Probe([string]$action,[hashtable]$values=@{}){$global:LASTEXITCODE=0;& (Join-Path $PSScriptRoot 'native-probe.ps1') -Action $action @values|Out-Null;if($LASTEXITCODE -ne 0){throw ('Native action failed: '+$action)}}
$processStarted=(Get-Process LastCallMarket -ErrorAction Stop).StartTime.ToUniversalTime()
Until {$s=ReadS;$d=ReadD;(Get-Item (Join-Path $control 'diagnostics.json')).LastWriteTimeUtc -gt $processStarted.AddSeconds(2) -and $s.phase -eq 'ShiftActive' -and -not $s.dead -and $d.patrol.count -eq 5 -and $d.window.framed -and $d.window.resizable -and $d.window.sampleFrames -ge 120} 'Five-creature offline framed opening failed.'
Probe qa_ai_pause
Probe qa_microphone @{Amount=1}
$before=ReadD
if(-not $before.window.framed -or -not $before.window.titleBar -or -not $before.window.resizable){throw 'Window frame/resize controls missing.'}
if(-not $before.storyVoice.waitingChoice){throw 'Production narrator must remain unselected.'}
$avatar='https://p16-sign.tiktokcdn.com/tikmng-offline-qa.png'
Probe qa_install_avatar @{Avatar=$avatar}
$reverse='qa-feedback-reverse-'+[Guid]::NewGuid().ToString('N')
Probe reverse_mouse @{Id=$reverse;Amount=8;Avatar=$avatar;Source='gift';Sender='Deneme İzleyicisi';GiftId='5655';GiftName='Gül'}
Until {$d=ReadD;$n=$d.actionNotifications;$n.reverseRemaining -gt 0 -and @($n.cards|Where-Object {$_.id -eq $reverse -and $_.portraitReady -and $_.giftIconReady -and $_.visible}).Count -eq 1} 'Reverse sender, portrait or gift image missing.'
$firstReverse=ReadD
Start-Sleep -Milliseconds 1100
$later=ReadD
if($later.actionNotifications.reverseRemaining -ge $firstReverse.actionNotifications.reverseRemaining){throw 'Reverse countdown did not advance.'}
Probe reverse_mouse @{Id=$reverse;Amount=8}
if((ReadD).reverseMouse.remainingSeconds -gt 7){throw 'Duplicate reversed command extended the effect.'}
Until {(ReadD).actionNotifications.reverseRemaining -le 0} 'Expired reverse sender stayed on screen.'
$sound='qa-feedback-sound-'+[Guid]::NewGuid().ToString('N')
Probe noise @{Id=$sound;SoundId='memati-elma';DurationSeconds=3;Avatar=$avatar;GiftId='5655';GiftName='Gül';Sender='Çok Uzun Türkçe Kullanıcı Adı Denemesi';Source='gift'}
Until {$d=ReadD;$d.audio.soundActive -and @($d.actionNotifications.cards|Where-Object {$_.id -eq $sound -and $_.actionLabel -match 'Memati' -and $_.portraitReady -and $_.giftIconReady}).Count -eq 1} 'Actual sound did not have the matching immediate notice.'
$soundState=ReadD
Until {-not (ReadD).audio.soundActive} 'Selected sound did not stop.'
Until {@((ReadD).actionNotifications.cards|Where-Object id -eq $sound).Count -eq 0} 'Finished sound notice did not expire.'
$beforeScare=ReadD;$noiseBefore=(ReadS).nativeNoiseEmissions
Probe jumpscare @{Avatar=$avatar;Sender='Korkutma Denemesi';Source='gift';GiftId='5655';GiftName='Gül'}
Until {$d=ReadD;$d.jumpscarePresentation.active -and $d.presentationAudio.microphoneSuppressed} 'Scare did not gate presentation echo.'
$duringScare=ReadD
if($duringScare.microphone.captureEnabled){throw 'Presentation audio leaked into microphone capture.'}
Until {$d=ReadD;-not $d.jumpscarePresentation.active -and $d.jumpscarePresentation.count -gt $beforeScare.jumpscarePresentation.count} 'Scare did not finish.'
$afterScare=ReadD
if((ReadS).nativeNoiseEmissions -ne $noiseBefore -or $afterScare.patrol.actionSound.pulses -ne $beforeScare.patrol.actionSound.pulses){throw 'Scare attracted AI.'}
if($afterScare.jumpscarePresentation.filterBlocks -le 0 -or $afterScare.jumpscarePresentation.gainMultiplier -ne 2 -or $afterScare.jumpscarePresentation.lastError){throw 'Real scare sound/gain failed.'}
if($afterScare.jumpscarePresentation.audioCue -notlike 'MonsterIdle/*' -or $afterScare.jumpscarePresentation.audioStarts -lt 1){throw 'The selected native patrol cry did not start.'}
$storyRoot=Join-Path $data 'story-voice';$selection=Join-Path $storyRoot 'selected.json';$fixture=Join-Path $storyRoot 'qa-presentation.wav'
if(Test-Path -LiteralPath $selection){throw 'QA narrator choice already exists; preserve it.'}
[void][IO.Directory]::CreateDirectory($storyRoot)
$writer=New-Object IO.BinaryWriter([IO.File]::Create($fixture))
try{$count=24000;$writer.Write([Text.Encoding]::ASCII.GetBytes('RIFF'));$writer.Write([int](36+$count*2));$writer.Write([Text.Encoding]::ASCII.GetBytes('WAVEfmt '));$writer.Write([int]16);$writer.Write([int16]1);$writer.Write([int16]1);$writer.Write([int]8000);$writer.Write([int]16000);$writer.Write([int16]2);$writer.Write([int16]16);$writer.Write([Text.Encoding]::ASCII.GetBytes('data'));$writer.Write([int]($count*2));for($i=0;$i -lt $count;$i++){$writer.Write([int16](90*[Math]::Sin($i*2*[Math]::PI*220/8000)))}}finally{$writer.Dispose()}
try{
 [IO.File]::WriteAllText($selection,'{"schemaVersion":1,"voiceId":"qa-channel-fixture","volumePercent":10,"clips":{"five_minutes":"qa-presentation.wav"}}',(New-Object Text.UTF8Encoding($false)))
 Probe qa_story_reload
 Probe qa_round_settings @{Amount=600}
 Probe qa_toggle_timer
 Probe qa_advance @{Amount=301}
 $storyNoise=(ReadS).nativeNoiseEmissions;$storyPulses=(ReadD).patrol.actionSound.pulses
 Until {$d=ReadD;$d.storyVoice.playing -and $d.storyVoice.currentCue -eq 'five_minutes'} 'Narration threshold/channel did not play actual local PCM.'
 $storyState=ReadD
 if(-not $storyState.presentationAudio.microphoneSuppressed -or $storyState.microphone.captureEnabled){throw 'Narration echo not blocked.'}
 Until {-not (ReadD).storyVoice.playing} 'Narration did not finish.'
 if((ReadS).nativeNoiseEmissions -ne $storyNoise -or (ReadD).patrol.actionSound.pulses -ne $storyPulses){throw 'Narration attracted AI.'}
}finally{
 foreach($file in @($selection,$fixture)){$resolved=[IO.Path]::GetFullPath($file);if(-not $resolved.StartsWith([IO.Path]::GetFullPath($storyRoot)+[IO.Path]::DirectorySeparatorChar)){throw 'Invalid QA cleanup path'};if(Test-Path -LiteralPath $resolved){Remove-Item -LiteralPath $resolved}}
 Probe qa_story_reload
 Probe qa_round_settings @{Amount=600}
 Until {(ReadD).storyVoice.waitingChoice} 'QA story fixture was not unloaded.'
 if((ReadD).survivalTimer.running){Probe qa_toggle_timer}
}
$result=@{at=[DateTime]::UtcNow.ToString('o');scope='actual private offline game, fixture gifts/portraits and narration PCM only; no LIVE or human speech';fiveCreatures=$true;framedWindow=$before.window;reverse=$firstReverse.actionNotifications;sound=$soundState.actionNotifications;scareAudio=$afterScare.jumpscarePresentation;scareAttractsAI=$false;story=$storyState.storyVoice;narrationAttractsAI=$false;voiceSelectionRestored=(ReadD).storyVoice.waitingChoice}
[IO.File]::WriteAllText((Join-Path $evidence 'native-feedback-result.json'),($result|ConvertTo-Json -Depth 9),(New-Object Text.UTF8Encoding($false)))
'Actual notification portrait/gift/sound/reverse expiry, screen-only scare and narration channel checks passed.'
