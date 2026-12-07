param([string]$DataDirectory='',[string]$GameRoot='')
$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $PSScriptRoot))
$game=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game'
if($GameRoot){$game=[IO.Path]::GetFullPath($GameRoot)}
if(Get-Process -Name LastCallMarket -ErrorAction SilentlyContinue){throw 'Market zaten açık.'}
$info=New-Object Diagnostics.ProcessStartInfo
$info.FileName=Join-Path $game 'LastCallMarket.exe';$info.WorkingDirectory=$game;$info.UseShellExecute=$false
$info.Arguments='-screen-fullscreen 0 -screen-width 1280 -screen-height 800 -offline -autohost -room 12345 -logFile "'+(Join-Path $game 'market-player.log')+'"'
$info.EnvironmentVariables['SteamAppId']='5603940';$info.EnvironmentVariables['SteamGameId']='5603940'
$info.EnvironmentVariables['MARKET_QA']='1'
$info.EnvironmentVariables['MARKET_USER_DATA']=if($DataDirectory){[IO.Path]::GetFullPath($DataDirectory)}else{Join-Path $workspace 'outputs/last-call-market-research-20261205/native-qa'}
[void][Diagnostics.Process]::Start($info)
'Private offline QA preview started.'
