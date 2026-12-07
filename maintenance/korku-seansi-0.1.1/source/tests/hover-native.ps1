$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$data=Join-Path $workspace 'outputs/last-call-market-research-20261205/native-qa'
$settings=Join-Path $data 'tikmng-actions-v1.json'
function ReadJson($name){for($i=0;$i -lt 30;$i++){try{return Get-Content -LiteralPath (Join-Path $control $name) -Raw|ConvertFrom-Json}catch{Start-Sleep -Milliseconds 30}};throw ('State unavailable: '+$name)}
function Until([scriptblock]$test,$message){$end=[DateTime]::UtcNow.AddSeconds(8);do{if(& $test){return};Start-Sleep -Milliseconds 100}while([DateTime]::UtcNow -lt $end);throw $message}
function Probe($action,$sound='',$volume=180){$global:LASTEXITCODE=0;& (Join-Path $PSScriptRoot 'native-probe.ps1') -Action $action -SoundId $sound -VolumePercent $volume|Out-Null;if($LASTEXITCODE -ne 0){throw ('Preview QA probe failed: '+$action)}}
Probe qa_ai_pause
Probe qa_open_menu
$hash=(Get-FileHash -LiteralPath $settings -Algorithm SHA256).Hash
$before=ReadJson 'diagnostics.json';$state=ReadJson 'state.json';$noise=$state.nativeNoiseEmissions;$actions=$before.audio.soundStarts
Probe qa_preview_sound original03 180
Until {$d=ReadJson 'diagnostics.json';$d.soundPreview.soundId -eq 'original03' -and $d.soundPreview.playing -and $d.soundPreview.filterBlocks -gt 0} 'Menu preview did not play through audio filter.'
$playing=ReadJson 'diagnostics.json';$starts=$playing.soundPreview.starts
Probe qa_preview_sound original03 65
Until {(ReadJson 'diagnostics.json').soundPreview.volumePercent -eq 65} 'Live preview volume change absent.'
$adjusted=ReadJson 'diagnostics.json'
if($adjusted.soundPreview.starts -ne $starts -or [Math]::Abs($adjusted.soundPreview.gainMultiplier-.65) -gt .0001 -or $adjusted.soundPreview.timeSeconds -lt $playing.soundPreview.timeSeconds){throw 'Slider gain change restarted playback.'}
Probe qa_preview_sound memati-elma 180
Until {$d=ReadJson 'diagnostics.json';$d.soundPreview.soundId -eq 'memati-elma' -and $d.soundPreview.playing} 'Switching preview failed.'
Probe qa_preview_stop
Until {$d=ReadJson 'diagnostics.json';-not $d.soundPreview.playing -and -not $d.soundPreview.loading -and $d.soundPreview.soundId -eq ''} 'Pointer exit did not stop preview.'
$stopped=ReadJson 'diagnostics.json';$starts=$stopped.soundPreview.starts
Probe qa_preview_cancel original04 180
Start-Sleep -Milliseconds 1200
$cancelled=ReadJson 'diagnostics.json'
if($cancelled.soundPreview.playing -or $cancelled.soundPreview.loading -or $cancelled.soundPreview.starts -ne $starts){throw 'Cancelled file load played after pointer exit.'}
Probe qa_preview_sound original03 180
Until {(ReadJson 'diagnostics.json').soundPreview.playing} 'Preview restart failed.'
Probe qa_close_menu
Until {-not (ReadJson 'diagnostics.json').soundPreview.playing} 'Closing B left preview audio playing.'
Probe qa_preview_sound original03 180
Start-Sleep -Milliseconds 1100
$after=ReadJson 'diagnostics.json';$state=ReadJson 'state.json'
if($after.soundPreview.playing -or $after.audio.soundStarts -ne $actions -or $state.nativeNoiseEmissions -ne $noise){throw 'Audition executed a real gameplay action or played outside B.'}
if((Get-FileHash -LiteralPath $settings -Algorithm SHA256).Hash -ne $hash){throw 'Audition changed saved rules.'}
$result=@{at=[DateTime]::UtcNow.ToString('o');kind='offline-native-preview';playing=$playing.soundPreview;adjusted=$adjusted.soundPreview;switchStopsPrevious=$true;pointerExitStops=$true;cancelledLoadStaysSilent=$true;closeMenuStops=$true;noGameNoise=$true;noGiftAction=$true;rulesUnchanged=$true;realLiveTest=$false}
[IO.File]::WriteAllText((Join-Path $data 'hover-native-result.json'),($result|ConvertTo-Json -Depth 6),(New-Object Text.UTF8Encoding($false)))
'Menu preview gain, switch/exit/cancel/close and action-isolation checks passed.'
