[CmdletBinding()]
param([switch]$SkipDesktopShortcut)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'launch-preview.ps1') -LibraryOnly

function Copy-CarrotVerified {
    param([string]$Source, [string]$Destination, [string]$Stage)
    $sourcePath = Get-CarrotPath $Source
    $targetPath = Get-CarrotPath $Destination $Stage
    [void][IO.Directory]::CreateDirectory((Split-Path -Parent $targetPath))
    [IO.File]::Copy($sourcePath, $targetPath, $true)
    if ((Get-CarrotHash $sourcePath) -cne (Get-CarrotHash $targetPath)) { throw "Staging copy failed verification: $Source" }
}

$layout = Get-CarrotLayout $PSScriptRoot
$mutex = $null
try {
    [void](Get-CarrotPath $layout.Game $layout.Package)
    [void](Get-CarrotPath $layout.Original)
    $mutex = Enter-CarrotLock $layout
    Assert-CarrotClosed $layout
    # This updater requires the existing private copy. It never installs into or
    # writes to Steam, and never copies/distributes the commercial game publicly.
    foreach ($pin in @(@('GameAssembly.dll', $layout.AssemblyHash), @($layout.Metadata, $layout.MetadataHash))) {
        foreach ($root in @($layout.Original, $layout.Game)) {
            if ((Get-CarrotHash (Join-Path $root $pin[0])) -cne $pin[1]) { throw "Unsupported binary/metadata in $root" }
        }
    }
    foreach ($file in @('Game.exe', 'UnityPlayer.dll')) {
        if ((Get-CarrotHash (Join-Path $layout.Original $file)) -cne (Get-CarrotHash (Join-Path $layout.Game $file))) { throw "Private copy differs from the original: $file" }
    }
    $inputs = @(Get-CarrotSnapshot @(Get-CarrotInputFiles $layout))
    $stage = Get-CarrotPath (Join-Path $layout.Package ('.prepare-' + [Guid]::NewGuid().ToString('N'))) $layout.Package
    [void][IO.Directory]::CreateDirectory($stage)
    Copy-CarrotVerified $layout.SourceEntry (Join-Path $stage 'TikMnGLauncher/desktop.cjs') $stage
    $bridgeRoot = Get-CarrotPath (Join-Path $layout.Project 'bridge') $layout.Project
    foreach ($file in Get-CarrotTreeFiles $bridgeRoot) {
        $relative = $file.Substring($bridgeRoot.Length + 1)
        Copy-CarrotVerified $file (Join-Path (Join-Path $stage 'TikMnGLauncher/bridge') $relative) $stage
    }
    foreach ($relative in @('winhttp.dll', 'BepInEx/core/dobby.dll')) {
        Copy-CarrotVerified (Join-Path $layout.Runtime $relative) (Join-Path $stage $relative) $stage
    }
    $runtimeRoot = Get-CarrotPath (Join-Path $layout.Runtime 'dotnet')
    foreach ($file in Get-CarrotTreeFiles $runtimeRoot) {
        $relative = $file.Substring($runtimeRoot.TrimEnd('\').Length + 1)
        Copy-CarrotVerified $file (Join-Path (Join-Path $stage 'dotnet') $relative) $stage
    }
    $config = Get-Content -LiteralPath (Join-Path $layout.Runtime 'doorstop_config.ini') -Raw
    if ([regex]::Matches($config, '(?m)^target_assembly\s*=').Count -ne 1) { throw 'Unexpected Doorstop configuration.' }
    $config = [regex]::Replace($config, '(?m)^target_assembly\s*=.*$', 'target_assembly = TikMnG.Carrot.dll')
    $config = [regex]::Replace($config, '(?m)^enabled\s*=.*$', 'enabled = true')
    [IO.File]::WriteAllText((Join-Path $stage 'doorstop_config.ini'), $config, (New-Object Text.UTF8Encoding($false)))
    foreach ($name in @('System.Text.Json.dll', 'System.Text.Encodings.Web.dll', 'System.Collections.dll',
        'System.Linq.dll', 'System.Memory.dll', 'System.Runtime.CompilerServices.Unsafe.dll')) {
        Copy-CarrotVerified (Join-Path (Join-Path $stage 'dotnet') $name) (Join-Path $stage $name) $stage
    }
    Copy-CarrotVerified (Join-Path $layout.Art 'gifts.json') (Join-Path $stage 'TikMnGAssets/gifts.json') $stage
    Copy-CarrotVerified (Join-Path $layout.Project 'assets/settings/default-actions-v1.json') (Join-Path $stage 'TikMnGAssets/default-actions-v1.json') $stage
    $audioRoot=Join-Path $layout.Project 'assets/audio'
    foreach ($file in Get-CarrotTreeFiles $audioRoot) {
        $relative=$file.Substring($audioRoot.Length+1)
        Copy-CarrotVerified $file (Join-Path $stage ('TikMnGAssets/audio/'+$relative)) $stage
    }
    Copy-CarrotVerified (Join-Path $layout.Project 'assets/presentation/gift-guide.png') (Join-Path $stage 'TikMnGAssets/presentation/gift-guide.png') $stage
    $catalog = Get-Content -LiteralPath (Join-Path $stage 'TikMnGAssets/gifts.json') -Raw | ConvertFrom-Json
    if (@($catalog).Count -ne 905) { throw 'Expected 905 catalog entries.' }
    $ids = New-Object 'System.Collections.Generic.HashSet[string]'
    foreach ($gift in $catalog) {
        $id = [string]$gift.id
        if ($id -notmatch '^\d{1,20}$' -or -not $ids.Add($id) -or $gift.icon -cne "res://mod/art/gifts/$id.png") { throw 'Unexpected catalog ID/icon mapping.' }
        Copy-CarrotVerified (Join-Path $layout.Art "gifts/$id.png") (Join-Path $stage "TikMnGAssets/gifts/$id.png") $stage
    }
    $shell = Join-Path $env:SystemRoot 'System32/WindowsPowerShell/v1.0/powershell.exe'
    & $shell -NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -File (Join-Path $layout.Project 'build.ps1') -PreviewRoot $stage
    if ($LASTEXITCODE -ne 0) { throw "Mod compilation failed (exit $LASTEXITCODE)." }
    [void][Reflection.AssemblyName]::GetAssemblyName((Join-Path $stage 'TikMnG.Carrot.dll'))
    $runtimeFiles = @(Get-CarrotSnapshot @(Get-CarrotRuntimeFiles $layout))
    $after = @(Get-CarrotSnapshot @(Get-CarrotInputFiles $layout))
    if (($inputs | ConvertTo-Json -Depth 4 -Compress) -cne ($after | ConvertTo-Json -Depth 4 -Compress)) { throw 'Sources changed during preparation. Wait for edits to settle and prepare again.' }
    Assert-CarrotClosed $layout
    $staged = @(Get-CarrotTreeFiles $stage)
    [IO.File]::WriteAllText($layout.Incomplete, '{"schema":1,"reason":"preparing; launch blocked until verified publication"}')
    $files = New-Object 'System.Collections.Generic.List[object]'
    foreach ($source in $staged) {
        $relative = $source.Substring($stage.TrimEnd('\').Length + 1).Replace('\', '/')
        $target = Get-CarrotPath (Join-Path $layout.Game $relative) $layout.Game
        [void][IO.Directory]::CreateDirectory((Split-Path -Parent $target))
        $hash = Get-CarrotHash $source
        if ([IO.File]::Exists($target)) { [IO.File]::Replace($source, $target, [System.Management.Automation.Language.NullString]::Value) }
        else { [IO.File]::Move($source, $target) }
        if ((Get-CarrotHash $target) -cne $hash) { throw "Installed file hash mismatch: $relative" }
        $files.Add([pscustomobject]@{ path = $relative; sha256 = $hash })
    }
    foreach ($relative in @('Game.exe', 'UnityPlayer.dll', 'GameAssembly.dll', $layout.Metadata)) {
        $files.Add([pscustomobject]@{ path = $relative; sha256 = Get-CarrotHash (Join-Path $layout.Game $relative) })
    }
    $manifest = [ordered]@{
        schema = 2; kind = 'carrot-private-local-preview'; preparedAt = [DateTime]::UtcNow.ToString('o')
        gameRoot = $layout.Game; originalRoot = $layout.Original; dataRoot = $layout.Data
        files = @($files | Sort-Object path); runtimeFiles = $runtimeFiles; externalFiles = $inputs
        verification = 'File hashes and compilation only; no native gameplay or real LIVE certification.'
    }
    $temporaryManifest = Get-CarrotPath (Join-Path $layout.Package ('preview-manifest.' + [Guid]::NewGuid().ToString('N') + '.tmp')) $layout.Package
    $json = $manifest | ConvertTo-Json -Depth 8
    $bytes = (New-Object Text.UTF8Encoding($false)).GetBytes($json)
    $stream = New-Object IO.FileStream($temporaryManifest, [IO.FileMode]::CreateNew, [IO.FileAccess]::Write, [IO.FileShare]::None)
    try { $stream.Write($bytes, 0, $bytes.Length); $stream.Flush($true) } finally { $stream.Dispose() }
    if ([IO.File]::Exists($layout.Manifest)) { [IO.File]::Replace($temporaryManifest, $layout.Manifest, [System.Management.Automation.Language.NullString]::Value) }
    else { [IO.File]::Move($temporaryManifest, $layout.Manifest) }
    [IO.File]::Delete($layout.Incomplete)
    [void](Assert-CarrotManifest $layout -CheckSource)
    if (-not $SkipDesktopShortcut) {
        $desktop = [Environment]::GetFolderPath('DesktopDirectory')
        $name = 'TikMnG Carrot Planet ' + [char]0x00D6 + 'nizleme.lnk'
        $shortcutPath = Join-Path $desktop $name
        $wsh = New-Object -ComObject WScript.Shell
        try {
            $shortcut = $wsh.CreateShortcut($shortcutPath)
            $shortcut.TargetPath = $shell
            $shortcut.Arguments = '-NoLogo -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + (Join-Path $layout.Project 'launch-preview.ps1') + '"'
            $shortcut.WorkingDirectory = $layout.Project
            $shortcut.WindowStyle = 7
            $shortcut.IconLocation = (Join-Path $layout.Game 'Game.exe') + ',0'
            $shortcut.Description = 'Private TikMnG Carrot Planet preview; native B menu.'
            $shortcut.Save()
            if (-not [IO.File]::Exists($shortcutPath)) { throw 'Desktop shortcut was not written.' }
        } finally { [void][Runtime.InteropServices.Marshal]::FinalReleaseComObject($wsh) }
        Write-Output "Desktop shortcut prepared: $shortcutPath"
    }
    Write-Output 'Private preview prepared and file hashes verified. No game was launched. Native/UI/LIVE QA remains open.'
    Write-Output "Staging directory retained for inspection: $stage"
} finally {
    if ($null -ne $mutex) { $mutex.ReleaseMutex(); $mutex.Dispose() }
}
