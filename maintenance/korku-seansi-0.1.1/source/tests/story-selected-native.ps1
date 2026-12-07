$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$evidence=Join-Path $workspace 'outputs/last-call-market-feedback-20261206'
function ReadJ([string]$file){for($i=0;$i -lt 25;$i++){try{return Get-Content -LiteralPath (Join-Path $control $file) -Raw -Encoding UTF8|ConvertFrom-Json}catch{Start-Sleep -Milliseconds 30}};throw 'State unavailable'}
function D {ReadJ 'diagnostics.json'}
function S {ReadJ 'state.json'}
function Until([scriptblock]$test,[string]$error){$end=[DateTime]::UtcNow.AddSeconds(30);do{if(& $test){return};Start-Sleep -Milliseconds 60}while([DateTime]::UtcNow -lt $end);throw $error}
function Probe([string]$action,[hashtable]$values=@{}){$global:LASTEXITCODE=0;& (Join-Path $PSScriptRoot 'native-probe.ps1') -Action $action @values|Out-Null;if($LASTEXITCODE -ne 0){throw ('Probe failed: '+$action)}}
Until {(D).storyVoice.status -eq 'ready' -and (D).storyVoice.voiceId -eq '01-genc-nefesli-korkmus'} 'Selected character voice unavailable.'
Probe qa_ai_pause
Probe qa_microphone @{Amount=1}
$before=D;$noise=(S).nativeNoiseEmissions;$pulses=$before.patrol.actionSound.pulses
Probe qa_round_settings @{Amount=600}
if(-not (D).survivalTimer.running){Probe qa_toggle_timer}
Probe qa_advance @{Amount=301}
Until {(D).storyVoice.currentCue -eq 'five_minutes' -and (D).storyVoice.playing} 'Selected five-minute line did not play.'
$five=D
if(-not $five.presentationAudio.microphoneSuppressed){throw 'Character speech echo was not isolated.'}
Until {-not (D).storyVoice.playing} 'Five-minute line did not finish.'
Probe qa_advance @{Amount=270}
Until {(D).storyVoice.currentCue -eq 'thirty_seconds' -and (D).storyVoice.playing} 'Selected thirty-second line did not play.'
$thirty=D
Until {-not (D).storyVoice.playing} 'Thirty-second line did not finish.'
if((S).nativeNoiseEmissions -ne $noise -or (D).patrol.actionSound.pulses -ne $pulses){throw 'Character speech attracted creatures.'}
$avatar='https://p16-sign.tiktokcdn.com/tikmng-offline-qa.png'
Probe qa_install_avatar @{Avatar=$avatar}
foreach($name in @('qa.viewer1','qa.viewer2','qa.viewer3')){Probe qa_contributor_fixture @{Sender=$name;Avatar=$avatar}}
Probe health_remove @{Amount=1000}
Until {(D).health.lives -eq 1} 'Health removal did not preserve the last life.'
Probe qa_catch
Until {(S).dead} 'Final native death missing.'
Until {(D).death.title -eq 'Seni öldüren kişiler' -and (D).death.profileCount -ge 3} 'Circular contributor presentation missing.'
$death=D
[IO.File]::WriteAllText((Join-Path $evidence 'selected-story-native-result.json'),(@{at=[DateTime]::UtcNow.ToString('o');scope='private offline selected voice; fixture contributors only';fiveMinutes=$five.storyVoice;thirtySeconds=$thirty.storyVoice;noNarrationAI=$true;death=$death.death;lastGiftLifeProtected=$true}|ConvertTo-Json -Depth 7),(New-Object Text.UTF8Encoding($false)))
'Selected narration thresholds and circular death presentation are active; clean restart follows.'
