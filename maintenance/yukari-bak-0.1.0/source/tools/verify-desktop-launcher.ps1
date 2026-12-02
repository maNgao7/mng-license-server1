$ErrorActionPreference='Stop'
$desktopRoot='C:\Users\User\Desktop\TikMnG Balonlu Ev Onizleme'
$evidenceRoot='C:\Users\User\Documents\Codex\2026-09-29\imdi-bizim-bir-projemiz-vard-bir-2\outputs\balloon-house-ten-weapons-20261202'
if ($env:TIKMNG_PREVIEW_EVIDENCE) { $evidenceRoot=$env:TIKMNG_PREVIEW_EVIDENCE }
$logRoot=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'TikMnG\BalonluEv-Onizleme\logs'
if (Get-Process -Name BalonluEv -ErrorAction SilentlyContinue) { throw 'An existing user game is open; no process was changed.' }
$started=[DateTime]::UtcNow
$launcher=Join-Path $desktopRoot 'BalonluEv-Baslat.exe'
$first=Start-Process -FilePath $launcher -WindowStyle Hidden -PassThru
$clock=[Diagnostics.Stopwatch]::StartNew()
$ready=$false
while ($clock.Elapsed.TotalSeconds -lt 90) {
    Start-Sleep -Milliseconds 200
    $gameLog=Join-Path $logRoot 'game.log'
    if ((Test-Path -LiteralPath $gameLog) -and (Get-Item -LiteralPath $gameLog).LastWriteTimeUtc -ge $started -and (Select-String -LiteralPath $gameLog -Pattern '^STARTUP_STAGE ready ' -Quiet)) { $ready=$true; break }
    if ($first.HasExited) { throw 'The first launcher exited before game readiness.' }
}
if (!$ready) { throw 'Desktop startup did not finish in the expected time.' }
$active=Get-Content -LiteralPath (Join-Path $logRoot 'active-processes.json') -Raw | ConvertFrom-Json
$second=Start-Process -FilePath $launcher -WindowStyle Hidden -PassThru
if (!$second.WaitForExit(5000)) { throw 'The duplicate launcher did not return.' }
$after=Get-Content -LiteralPath (Join-Path $logRoot 'active-processes.json') -Raw | ConvertFrom-Json
$game=Get-Process -Id $active.gamePid
$same=($active.gamePid -eq $after.gamePid -and $active.bridgePid -eq $after.bridgePid)
$single=(@(Get-Process -Name BalonluEv).Count -eq 1)
$ownCommand=(Get-CimInstance Win32_Process -Filter ('ProcessId='+$active.gamePid)).CommandLine
$fullscreenRequested=$ownCommand.Contains('--fullscreen')
$preferencesPath=Join-Path ([Environment]::GetFolderPath('ApplicationData')) 'TikMnG\BalonluEv-Onizleme\settings-v1.json'
$savedMode='borderless'
$savedMaximized=$false
if (Test-Path -LiteralPath $preferencesPath) {
    $saved=(Get-Content -LiteralPath $preferencesPath -Raw | ConvertFrom-Json).preferences
    if ($saved.window_mode -in @('window','borderless','fullscreen')) { $savedMode=$saved.window_mode }
    $savedMaximized=($saved.window_maximized -eq $true)
}
$matchesSaved=if ($savedMode -eq 'window') { $ownCommand.Contains('--windowed') -and ($ownCommand.Contains('--maximized') -eq $savedMaximized) } else { $fullscreenRequested }
if (!$same -or !$single -or !$matchesSaved) { throw 'Desktop single-instance/saved-window check failed.' }
if (!$game.CloseMainWindow()) { throw 'The controlled test window did not accept a normal close request.' }
if (!$first.WaitForExit(15000)) { throw 'The controlled desktop test did not close cleanly.' }
Start-Sleep -Milliseconds 200
$gameGone=!(Get-Process -Id $active.gamePid -ErrorAction SilentlyContinue)
$bridgeGone=!(Get-Process -Id $active.bridgePid -ErrorAction SilentlyContinue)
$errors=Select-String -LiteralPath (Join-Path $logRoot 'game.log') -Pattern 'SCRIPT ERROR:|^ERROR:|ObjectDB instances were leaked' -Quiet
$result=@{passed=($same -and $single -and $matchesSaved -and $gameGone -and $bridgeGone -and !$errors -and $first.ExitCode -eq 0);normalLauncher=$true;ready=$ready;duplicateRetainsSameGameAndBridge=$same;singleGame=$single;savedWindowMode=$savedMode;requestedModeMatchesSaved=$matchesSaved;fullscreenRequestedBeforeWindowCreation=$fullscreenRequested;normalClose=$gameGone;bridgeClosed=$bridgeGone;gameErrors=$errors;liveTested=$false}
$result | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $evidenceRoot 'desktop-launcher-check.json') -Encoding UTF8
$result | ConvertTo-Json -Compress
if (!$result.passed) { exit 1 }
