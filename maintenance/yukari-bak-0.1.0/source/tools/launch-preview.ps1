param([string[]]$GameArguments=@())
$ErrorActionPreference='Stop'
$projectRoot=Split-Path $PSScriptRoot -Parent
$lock=New-Object System.Threading.Mutex($false,'Local\TikMnG.BalonluEv.Preview.0.1')
$locked=$false
$bridgeProcess=$null
try {
    $locked=$lock.WaitOne(0)
    if (!$locked) { exit 0 }
    $logRoot=Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'TikMnG\BalonluEv-Onizleme\logs'
    New-Item -ItemType Directory -Path $logRoot -Force | Out-Null
    $nodeExe=Join-Path $projectRoot 'runtime\node.exe'
    if (!(Test-Path -LiteralPath $nodeExe)) { $nodeExe=(Get-Command node -ErrorAction Stop).Source }
    $modules=Join-Path $projectRoot 'runtime\node_modules'
    if (Test-Path -LiteralPath $modules) { $env:BALLOON_NODE_MODULES=$modules }
    $env:BALLOON_BRIDGE_PORT='21984'
    $bridgeScript=Join-Path $projectRoot 'bridge\server.cjs'
    $bridgeProcess=Start-Process -FilePath $nodeExe -ArgumentList @(('"'+$bridgeScript+'"')) -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $logRoot 'bridge.log') -RedirectStandardError (Join-Path $logRoot 'bridge-error.log')
    if ($bridgeProcess.HasExited) { throw 'Yayın yardımcısı açılamadı. Aynı oyunun başka kopyası veya 21984 bağlantı noktası kullanımda olabilir.' }
    $engine=Join-Path $projectRoot 'BalonluEv.exe'
    $sourceStartup=$false
    if (Test-Path -LiteralPath $engine) {
        $launchArgs=@('--main-pack',('"'+(Join-Path $projectRoot 'BalonluEv.pck')+'"'))
        $manifestPath=Join-Path $projectRoot 'PREVIEW-MANIFEST.json'
        if (Test-Path -LiteralPath $manifestPath) {
            $packageManifest=Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
            $sourceStartup=([int]$packageManifest.startupMarkerSchema -ge 1)
        }
    } else {
        $sourceStartup=$true
        $engine='D:\TikMnG-GitHub-Araclari\runtime\godot-4.7.2\Godot_v4.7.2-stable_win64.exe'
        $launchArgs=@('--path',('"'+$projectRoot+'"'))
    }
    $launchArgs+=@('--log-file',('"'+(Join-Path $logRoot 'game.log')+'"'))
    # Match the saved mode before Godot creates the splash window, so entering
    # the scene does not briefly show a different-sized desktop window.
    $savedWindowMode='borderless'
    $savedMaximized=$false
    $preferencePath=Join-Path ([Environment]::GetFolderPath('ApplicationData')) 'TikMnG\BalonluEv-Onizleme\settings-v1.json'
    if (Test-Path -LiteralPath $preferencePath) {
        try {
            $savedPreferences=(Get-Content -LiteralPath $preferencePath -Raw | ConvertFrom-Json).preferences
            if ($savedPreferences.window_mode -in @('borderless','fullscreen','window')) { $savedWindowMode=$savedPreferences.window_mode }
            $savedMaximized=($savedPreferences.window_maximized -eq $true)
        } catch { # The game's safe defaults also handle malformed preferences.
            $savedWindowMode='borderless'
        }
    }
    if ($savedWindowMode -eq 'window') {
        $launchArgs+=@('--windowed')
        if ($savedMaximized) { $launchArgs+=@('--maximized') }
        else { $launchArgs+=@('--resolution','1280x800') }
    } else { $launchArgs+=@('--fullscreen') }
    if ($GameArguments.Count -gt 0) { $launchArgs+=@('--')+$GameArguments }
    $gameStartedAt=[DateTime]::UtcNow
    $game=Start-Process -FilePath $engine -ArgumentList $launchArgs -WindowStyle Normal -PassThru
    $startupClock=[Diagnostics.Stopwatch]::StartNew()
    @{schemaVersion=1;gamePid=$game.Id;bridgePid=$bridgeProcess.Id;startedAt=[DateTime]::UtcNow.ToString('o');root=$projectRoot} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $logRoot 'active-processes.json') -Encoding UTF8
    # The helper starts alongside the game; its health is checked throughout.
    while (!$game.WaitForExit(100)) {
        if ($bridgeProcess.HasExited) {
            Stop-Process -Id $game.Id -ErrorAction SilentlyContinue
            throw "Yayın yardımcısı kapandı (kod $($bridgeProcess.ExitCode)). Ayrıntılar: $logRoot"
        }
        # A separate-process deadline also covers a blocked renderer/main thread.
        # Older installed packs do not emit the source startup marker.
        if ($sourceStartup) {
            $gameLog=Join-Path $logRoot 'game.log'
            if ((Test-Path -LiteralPath $gameLog) -and ((Get-Item -LiteralPath $gameLog).LastWriteTimeUtc -ge $gameStartedAt) -and (Select-String -LiteralPath $gameLog -Pattern '^STARTUP_STAGE ready ' -Quiet)) {
                $sourceStartup=$false
            } elseif ($startupClock.ElapsedMilliseconds -gt 120000) {
                Stop-Process -Id $game.Id -ErrorAction SilentlyContinue
                throw "Oyun başlangıcı 120 saniyede tamamlanamadı. Ayrıntılar: $logRoot"
            }
        }
    }
    if ($game.ExitCode -ne 0) { throw "Oyun kapandı (kod $($game.ExitCode)). Ayrıntılar: $logRoot" }
} catch {
    Add-Type -AssemblyName PresentationFramework
    [System.Windows.MessageBox]::Show($_.Exception.Message,'TikMnG · Yukarı Bak','OK','Error') | Out-Null
    exit 1
} finally {
    if ($null -ne $bridgeProcess -and !$bridgeProcess.HasExited) {
        Stop-Process -Id $bridgeProcess.Id -ErrorAction SilentlyContinue
    }
    if ($locked) { $lock.ReleaseMutex() }
    $lock.Dispose()
}
