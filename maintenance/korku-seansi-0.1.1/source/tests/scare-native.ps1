$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$control=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game/control'
$data=Join-Path $workspace 'outputs/last-call-market-research-20261205/native-qa'
function ReadJson($name){for($i=0;$i -lt 30;$i++){try{return Get-Content -LiteralPath (Join-Path $control $name) -Raw|ConvertFrom-Json}catch{Start-Sleep -Milliseconds 30}};throw ('State unavailable: '+$name)}
function Until([scriptblock]$test,$message){$end=[DateTime]::UtcNow.AddSeconds(30);do{if(& $test){return};Start-Sleep -Milliseconds 80}while([DateTime]::UtcNow -lt $end);throw $message}
function Probe($action,$id='',$avatar=''){$global:LASTEXITCODE=0;$arguments=@{Action=$action;Avatar=$avatar};if($id){$arguments.Id=$id}; & (Join-Path $PSScriptRoot 'native-probe.ps1') @arguments|Out-Null;if($LASTEXITCODE -ne 0){throw ('Native probe failed: '+$action)}}
Until {$s=ReadJson 'state.json';$d=ReadJson 'diagnostics.json';$s.phase -eq 'ShiftActive' -and $d.patrol.count -eq 5 -and $d.automaticStartRequests -eq 1} 'Offline entry did not start five creatures automatically.'
$process=Get-Process -Name LastCallMarket
$args=(Get-CimInstance Win32_Process -Filter ('ProcessId='+$process.Id)).CommandLine
if($args -match 'tikmng-qa-autostart'){throw 'Automatic start was incorrectly enabled by a QA-only flag.'}
$pausedBefore=(ReadJson 'diagnostics.json').patrol.qaPaused
Probe qa_ai_pause
try{
$before=ReadJson 'diagnostics.json';$baseline=$before.jumpscarePresentation.count;$shows=$before.jumpscarePresentation.portraitShows;$lives=$before.health.lives
if($null -eq $before.jumpscarePresentation.renderFrames -or $null -eq $before.jumpscarePresentation.duration -or $null -eq $before.jumpscarePresentation.lastError){throw 'Expose MarketJumpscare.RenderFrames, Duration and LastError in jumpscarePresentation before running this test.'}
$url='https://p16-sign.tiktokcdn.com/tikmng-offline-qa.png'
Probe qa_install_avatar '' $url
Until {$d=ReadJson 'diagnostics.json';$d.avatars.qaInstalled -ge 1 -and $d.avatars.maxCachedWidth -eq 512 -and $d.avatars.maxCachedHeight -eq 512} 'Large QA portrait did not decode/resize to a clear bounded image.'
$id='qa-profile-scare-'+[Guid]::NewGuid().ToString('N')
Probe jumpscare $id $url
Until {$d=ReadJson 'diagnostics.json';$d.jumpscarePresentation.count -eq $baseline+1 -and -not $d.jumpscarePresentation.active -and $d.jumpscarePresentation.filterBlocks -gt 0 -and $d.jumpscarePresentation.renderFrames -gt 0} 'Jumpscare did not submit native render frames and run audio through the gain callback.'
$shown=ReadJson 'diagnostics.json'
if($shown.jumpscarePresentation.lastError -ne '' -or [Math]::Abs($shown.jumpscarePresentation.duration-1.6) -gt .001){throw 'Jumpscare render reported an error or unexpected duration.'}
if($shown.jumpscarePresentation.volumePercent -ne 300 -or $shown.jumpscarePresentation.gainMultiplier -ne 3 -or $shown.jumpscarePresentation.portraitShows -ne $shows+1 -or $shown.jumpscarePresentation.portraitSize -lt 240 -or $shown.health.lives -ne $lives -or (ReadJson 'state.json').dead){throw 'Profile/gain/scare-only health validation failed.'}
Probe jumpscare $id $url
Start-Sleep -Milliseconds 1100
$replayed=ReadJson 'diagnostics.json'
if($replayed.jumpscarePresentation.count -ne $baseline+1 -or $replayed.jumpscarePresentation.renderFrames -ne $shown.jumpscarePresentation.renderFrames){throw 'Duplicate gift replayed scare.'}
Probe jumpscare
Until {$d=ReadJson 'diagnostics.json';$d.jumpscarePresentation.count -eq $baseline+2 -and -not $d.jumpscarePresentation.active} 'Scare without a portrait did not finish.'
$after=ReadJson 'diagnostics.json'
if($after.jumpscarePresentation.portraitShows -ne $shows+1 -or $after.jumpscarePresentation.portraitVisible -or $after.health.lives -ne $lives){throw 'Missing portrait reused the previous sender or damaged health.'}
if($after.jumpscarePresentation.renderFrames -le 0 -or $after.jumpscarePresentation.lastError -ne ''){throw 'Actual creature image without a sender portrait did not render cleanly.'}
$result=@{at=[DateTime]::UtcNow.ToString('o');kind='offline-native-fixture';automaticStartWithoutLive=$true;noQaAutostartFlag=$true;monsters=5;gain=3;portraitIsQaFixture=$true;realGiftProfileDeliveryTested=$false;portrait=$shown.jumpscarePresentation;cache=$shown.avatars;duplicateNoReplay=$true;missingPortraitDoesNotReuse=$true;healthUnchanged=$true}
[IO.File]::WriteAllText((Join-Path $data 'scare-native-result.json'),($result|ConvertTo-Json -Depth 7),(New-Object Text.UTF8Encoding($false)))
'Offline automatic start, five creatures, native render frames, 1.6s/300% scare and sender-face fixture checks passed.'
}finally{if(-not $pausedBefore){Probe qa_ai_resume}}
