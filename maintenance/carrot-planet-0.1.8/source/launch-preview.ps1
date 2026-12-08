[CmdletBinding()]
param([switch]$VerifyOnly, [switch]$NoErrorDialog, [switch]$LibraryOnly)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# Shared, side-effect-free definitions are imported by prepare-preview.ps1.
# LibraryOnly registers helpers; it does not verify, stage, launch or create UI.
function Get-CarrotLayout {
    param([string]$ProjectRoot)
    $project = [IO.Path]::GetFullPath($ProjectRoot)
    $workspace = Split-Path -Parent (Split-Path -Parent $project)
    $package = Join-Path $workspace 'outputs/carrot-planet-preview-0.1.0'
    [pscustomobject]@{
        Project = $project; Workspace = $workspace; Package = $package
        Game = Join-Path $package 'game'
        Original = 'D:\SteamLibrary\steamapps\common\Carrot Planet Demo'
        Runtime = 'D:\TikMnG-Forza-0.5.5\public-package\support'
        Electron = 'D:\TikMnG-Forza-0.5.5\launcher\node_modules\electron\dist\electron.exe'
        Modules = Join-Path $workspace 'outputs/launcher-update-8.0.0/launcher/node_modules'
        Art = Join-Path $workspace 'apps/balloon-house/mod/art'
        Entry = Join-Path $package 'game/TikMnGLauncher/desktop.cjs'
        SourceEntry = Join-Path $project 'desktop.cjs'
        Data = Join-Path ([Environment]::GetFolderPath('ApplicationData')) 'TikMnG/CarrotPlanet/million-v3-r140-dense'
        Manifest = Join-Path $package 'preview-manifest.json'
        Incomplete = Join-Path $package 'preview-preparing.json'
        AssemblyHash = 'af2e69b606b010724106c1b19f5b53c2f3e195ef781b1821bfab61a3a0c35050'
        MetadataHash = 'a0ce0fdbba3bbcf7b9cacafc02142f7f3f915a8fb2f9d06dc008f37cdf6ce7a4'
        Metadata = 'Game_Data/il2cpp_data/Metadata/global-metadata.dat'
    }
}

function Get-CarrotPath {
    param([string]$Path, [string]$Under, [switch]$AllowReadOnlyLinks)
    $full = [IO.Path]::GetFullPath($Path)
    if ($Under) {
        $root = [IO.Path]::GetFullPath($Under).TrimEnd('\', '/')
        if (-not $full.Equals($root, [StringComparison]::OrdinalIgnoreCase) -and
            -not $full.StartsWith($root + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
            throw "Path escapes its allowed directory: $full"
        }
    }
    # Writes reject redirected ancestors. Approved read-only SDK inputs may be
    # junctions (the installed launcher node_modules is one on this machine).
    $current = $full
    while ($current) {
        try { $attributes = [IO.File]::GetAttributes($current) }
        catch [IO.FileNotFoundException] { $attributes = 0 }
        catch [IO.DirectoryNotFoundException] { $attributes = 0 }
        if (-not $AllowReadOnlyLinks -and ($attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw "Redirected path refused: $current" }
        $current = [IO.Path]::GetDirectoryName($current)
    }
    return $full
}

function Get-CarrotHash {
    param([string]$Path)
    $safe = Get-CarrotPath $Path -AllowReadOnlyLinks
    $sha = [Security.Cryptography.SHA256]::Create()
    $stream = [IO.File]::OpenRead($safe)
    try { return [BitConverter]::ToString($sha.ComputeHash($stream)).Replace('-', '').ToLowerInvariant() }
    finally { $stream.Dispose(); $sha.Dispose() }
}

function Get-CarrotTreeFiles {
    param([string]$Root)
    $safe = Get-CarrotPath $Root
    foreach ($item in Get-ChildItem -LiteralPath $safe -Force) {
        $path = Get-CarrotPath $item.FullName $safe
        if ($item.PSIsContainer) { Get-CarrotTreeFiles $path }
        else { $path }
    }
}

function Get-CarrotRuntimeFiles {
    param($Layout)
    foreach ($file in Get-CarrotTreeFiles (Split-Path -Parent $Layout.Electron)) { $file }
    foreach ($name in @('tiktok-live-connector', 'ws')) {
        $root = Join-Path $Layout.Modules $name
        $package = Get-CarrotPath (Join-Path $root 'package.json') $root -AllowReadOnlyLinks
        $info = Get-Content -LiteralPath $package -Raw | ConvertFrom-Json
        $main = 'index.js'
        if ($info.PSObject.Properties['main'] -and $info.main) { $main = [string]$info.main }
        $package
        Get-CarrotPath (Join-Path $root $main) $root -AllowReadOnlyLinks
    }
}

function Get-CarrotInputFiles {
    param($Layout)
    $paths = New-Object 'System.Collections.Generic.List[string]'
    foreach ($file in Get-ChildItem -LiteralPath $Layout.Project -File) {
        if ($file.Extension -in @('.cs', '.cjs', '.js', '.html', '.css', '.ps1')) { $paths.Add($file.FullName) }
    }
    foreach ($file in Get-CarrotTreeFiles (Join-Path $Layout.Project 'bridge')) { $paths.Add($file) }
    foreach ($file in Get-CarrotTreeFiles (Join-Path $Layout.Project 'assets/audio')) { $paths.Add($file) }
    $paths.Add((Join-Path $Layout.Project 'assets/presentation/gift-guide.png'))
    $paths.Add((Join-Path $Layout.Project 'assets/settings/default-actions-v1.json'))
    $paths.Add((Join-Path $Layout.Art 'gifts.json'))
    $icons = @(Get-ChildItem -LiteralPath (Join-Path $Layout.Art 'gifts') -Filter '*.png' -File)
    if ($icons.Count -ne 905) { throw 'Expected exactly 905 gift PNGs.' }
    foreach ($icon in $icons) {
        if ($icon.Name -notmatch '^\d{1,20}\.png$') { throw 'Invalid gift image filename.' }
        $paths.Add($icon.FullName)
    }
    foreach ($file in Get-CarrotRuntimeFiles $Layout) { $paths.Add($file) }
    $paths | Sort-Object -Unique | ForEach-Object { Get-CarrotPath $_ -AllowReadOnlyLinks }
}

function Get-CarrotSnapshot {
    param([string[]]$Paths)
    foreach ($path in $Paths) { [pscustomobject]@{ path = $path; sha256 = Get-CarrotHash $path } }
}

function Get-CarrotGameProcesses {
    param($Layout)
    $expected = [IO.Path]::GetFullPath((Join-Path $Layout.Game 'Game.exe'))
    foreach ($row in @(Get-CimInstance Win32_Process -Filter "Name = 'Game.exe'" -ErrorAction Stop)) {
        if ([string]::IsNullOrWhiteSpace($row.ExecutablePath)) { throw 'A Game.exe path could not be read; refusing an unsafe second launch/update.' }
        if ([IO.Path]::GetFullPath($row.ExecutablePath).Equals($expected, [StringComparison]::OrdinalIgnoreCase)) { $row }
    }
}

function Get-CarrotOwnerProcesses {
    param($Layout)
    $entries = @($Layout.Entry, $Layout.SourceEntry) | ForEach-Object { [regex]::Escape($_.Replace('/', '\')) }
    $entryPattern = '(?i)(?:^|\s)"?(?:' + ($entries -join '|') + ')"?(?=\s|$)'
    foreach ($row in @(Get-CimInstance Win32_Process -Filter "Name = 'electron.exe'" -ErrorAction Stop)) {
        if ([string]::IsNullOrWhiteSpace($row.ExecutablePath)) { throw 'An Electron process path could not be verified.' }
        if ([IO.Path]::GetFullPath($row.ExecutablePath).Equals($Layout.Electron, [StringComparison]::OrdinalIgnoreCase)) {
            if ([string]::IsNullOrWhiteSpace($row.CommandLine)) { throw 'An Electron command line could not be verified.' }
            if ([regex]::IsMatch($row.CommandLine.Replace('/', '\'), $entryPattern)) { $row }
        }
    }
}

function Set-CarrotProcessVariable {
    param([string]$Name, $Value)
    if ($null -eq $Value) {
        # PowerShell 7 can bind a .NET string parameter's null as an empty
        # string. Electron treats the presence of ELECTRON_RUN_AS_NODE as on.
        Remove-Item -LiteralPath ('Env:' + $Name) -ErrorAction SilentlyContinue
    } else {
        [Environment]::SetEnvironmentVariable($Name, $Value, 'Process')
    }
}

function Assert-CarrotClosed {
    param($Layout)
    if (@(Get-CarrotGameProcesses $Layout).Count -or @(Get-CarrotOwnerProcesses $Layout).Count) {
        throw 'Close this private preview and its headless launcher before preparing. No process was stopped.'
    }
}

function Enter-CarrotLock {
    param($Layout, [switch]$AllowBusy)
    $sha = [Security.Cryptography.SHA256]::Create()
    try { $id = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($Layout.Game.ToLowerInvariant()))).Replace('-', '') }
    finally { $sha.Dispose() }
    $mutex = New-Object Threading.Mutex($false, ('Local\TikMnG.Carrot.Preview.' + $id))
    try {
        try { $acquired = $mutex.WaitOne(0) } catch [Threading.AbandonedMutexException] { $acquired = $true }
        if (-not $acquired) {
            if ($AllowBusy) { $mutex.Dispose(); return $null }
            throw 'Preview preparation or launch is already in progress.'
        }
        return $mutex
    } catch { $mutex.Dispose(); throw }
}

function Assert-CarrotExternalHashes {
    param([string[]]$Paths, [object[]]$Hashes, [string]$Description)
    $allowed = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
    foreach ($path in $Paths) { [void]$allowed.Add($path) }
    if ($allowed.Count -ne $Hashes.Count) { throw "$Description changed. Prepare again." }
    foreach ($file in $Hashes) {
        if (-not $allowed.Remove([string]$file.path) -or (Get-CarrotHash $file.path) -cne $file.sha256) { throw "$Description changed. Prepare again." }
    }
}

function Assert-CarrotManifest {
    param($Layout, [switch]$CheckSource)
    if (Test-Path -LiteralPath $Layout.Incomplete) { throw 'An incomplete preparation exists. Close the preview and run prepare-preview.ps1 again.' }
    $manifest = Get-Content -LiteralPath (Get-CarrotPath $Layout.Manifest $Layout.Package) -Raw | ConvertFrom-Json
    if ($manifest.schema -ne 2 -or $manifest.kind -ne 'carrot-private-local-preview' -or
        -not ([string]$manifest.gameRoot).Equals($Layout.Game, [StringComparison]::OrdinalIgnoreCase)) { throw 'Unexpected preview manifest.' }
    $seen = New-Object 'System.Collections.Generic.HashSet[string]' ([StringComparer]::OrdinalIgnoreCase)
    foreach ($file in $manifest.files) {
        if ([IO.Path]::IsPathRooted($file.path) -or -not $seen.Add([string]$file.path)) { throw 'Invalid or duplicate manifest path.' }
        $target = Get-CarrotPath (Join-Path $Layout.Game $file.path) $Layout.Game
        if ((Get-CarrotHash $target) -cne $file.sha256) { throw "Preview file changed: $($file.path). Prepare again." }
    }
    foreach ($required in @('Game.exe', 'GameAssembly.dll', 'UnityPlayer.dll', $Layout.Metadata, 'winhttp.dll',
        'doorstop_config.ini', 'dotnet/coreclr.dll', 'BepInEx/core/dobby.dll', 'TikMnG.Carrot.dll', 'TikMnGAssets/gifts.json', 'TikMnGAssets/audio/selected-fart-short.wav', 'TikMnGAssets/audio/selected-fart-long.wav',
        'TikMnGLauncher/desktop.cjs', 'TikMnGLauncher/bridge/lib/live.cjs', 'TikMnGLauncher/bridge/lib/outgoing.cjs',
        'System.Text.Json.dll', 'System.Text.Encodings.Web.dll', 'System.Collections.dll', 'System.Linq.dll',
        'System.Memory.dll', 'System.Runtime.CompilerServices.Unsafe.dll')) {
        if (-not $seen.Contains($required)) { throw "Required manifest entry missing: $required" }
    }
    if (@($manifest.files | Where-Object { $_.path -match '^TikMnGAssets/gifts/\d{1,20}\.png$' }).Count -ne 905) { throw 'Gift image manifest is incomplete.' }
    if ((Get-CarrotHash (Join-Path $Layout.Game 'GameAssembly.dll')) -cne $Layout.AssemblyHash -or
        (Get-CarrotHash (Join-Path $Layout.Game $Layout.Metadata)) -cne $Layout.MetadataHash) { throw 'Unsupported original game binary/metadata.' }
    Assert-CarrotExternalHashes @(Get-CarrotRuntimeFiles $Layout) @($manifest.runtimeFiles) 'Installed Electron or LIVE dependency'
    if ($CheckSource) {
        Assert-CarrotExternalHashes @(Get-CarrotInputFiles $Layout) @($manifest.externalFiles) 'Preview source inputs'
    }
    return $manifest
}

if (-not $LibraryOnly) {
    $layout = Get-CarrotLayout $PSScriptRoot
    $mutex = $null
    $previous = @{}
    try {
        [void](Get-CarrotPath $layout.Game $layout.Package)
        $mutex = Enter-CarrotLock $layout -AllowBusy:(-not $VerifyOnly)
        if ($null -eq $mutex) {
            Write-Output 'Oyun açılıyor; ikinci bir açılış başlatılmadı.'
            return
        }
        if (-not $VerifyOnly -and @(Get-CarrotOwnerProcesses $layout).Count) {
            Write-Output 'TikMnG Carrot Planet zaten açık veya açılıyor; ikinci kopya başlatılmadı.'
            return
        }
        [void](Assert-CarrotManifest $layout -CheckSource:$VerifyOnly)
        if ($VerifyOnly) { Write-Output 'Preview files and inputs match their manifest; no game/native behavior was tested.' }
        elseif (@(Get-CarrotOwnerProcesses $layout).Count) { Write-Output 'The private preview launcher is already running; no second process was started.' }
        else {
            $games = @(Get-CarrotGameProcesses $layout)
            if ($games.Count -gt 1) { throw 'Multiple preview game processes already exist; none was stopped.' }
            $values = @{ CARROT_GAME_ROOT = $layout.Game; CARROT_USER_DATA = $layout.Data; BALLOON_NODE_MODULES = $layout.Modules;
                ELECTRON_RUN_AS_NODE = $null; CARROT_QA = $null; DOORSTOP_DISABLE = $null;
                DOORSTOP_TARGET_ASSEMBLY = $null; DOORSTOP_CORLIB_OVERRIDE_PATH = $null }
            foreach ($key in $values.Keys) {
                $previous[$key] = [Environment]::GetEnvironmentVariable($key, 'Process')
                Set-CarrotProcessVariable $key $values[$key]
            }
            $started = [DateTime]::UtcNow
            $child = Start-Process -FilePath $layout.Electron -ArgumentList ('"' + $layout.Entry + '"') -WorkingDirectory (Split-Path -Parent $layout.Entry) -WindowStyle Hidden -PassThru
            $clock = [Diagnostics.Stopwatch]::StartNew()
            $ready = $false
            while ($clock.Elapsed.TotalSeconds -lt 45) {
                $child.Refresh()
                if ($child.HasExited) { throw 'Headless launcher exited before becoming ready. Inspect carrot-desktop.log and carrot-runtime.log in the private preview.' }
                $heartbeat = Join-Path $layout.Game 'control/bridge-ready.json'
                $statePath = Join-Path $layout.Game 'control/state.json'
                if ((Test-Path -LiteralPath $heartbeat) -and (Test-Path -LiteralPath $statePath) -and
                    [IO.File]::GetLastWriteTimeUtc($heartbeat) -ge $started -and [IO.File]::GetLastWriteTimeUtc($statePath) -ge $started) {
                    try {
                        $state = Get-Content -LiteralPath $statePath -Raw | ConvertFrom-Json
                        if ($state.ready -eq $true -and @(Get-CarrotGameProcesses $layout).Count -eq 1) { $ready = $true; break }
                    } catch { }
                }
                Start-Sleep -Milliseconds 250
            }
            if (-not $ready) { throw 'Preview startup timed out after 45 seconds. Processes were left running for inspection; no game was killed.' }
            Write-Output 'Private preview process and fresh control heartbeat are ready. Gameplay/native release QA remains separate.'
        }
    } catch {
        $message = 'Carrot Planet preview could not start: ' + $_.Exception.Message
        try { Add-Content -LiteralPath (Join-Path $layout.Package 'preview-launch-error.log') -Value ([DateTime]::UtcNow.ToString('o') + ' ' + $message) } catch { }
        if (-not $NoErrorDialog -and -not $VerifyOnly) {
            try { Add-Type -AssemblyName System.Windows.Forms; [void][Windows.Forms.MessageBox]::Show($message, 'TikMnG Carrot Planet', 'OK', 'Error') } catch { }
        }
        Write-Error $message
    } finally {
        foreach ($key in $previous.Keys) { Set-CarrotProcessVariable $key $previous[$key] }
        if ($null -ne $mutex) { $mutex.ReleaseMutex(); $mutex.Dispose() }
    }
}
