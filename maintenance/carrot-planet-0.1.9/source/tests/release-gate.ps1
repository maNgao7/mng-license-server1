[CmdletBinding()]
param([string]$PreviewRoot)

$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$workspaceRoot = Split-Path -Parent (Split-Path -Parent $projectRoot)
if (-not $PreviewRoot) {
    $PreviewRoot = Join-Path $workspaceRoot 'outputs/carrot-planet-preview-0.1.0/game'
}
$qaRoot = Join-Path $workspaceRoot 'outputs/carrot-planet-preview-0.1.0/qa'
$buildRoot = Join-Path $qaRoot 'rules-build'
$compiler = 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe'
$shell = Join-Path $env:SystemRoot 'System32/WindowsPowerShell/v1.0/powershell.exe'
$astGrep = 'D:/TikMnG-GitHub-Araclari/ast-grep-cli/node_modules/.bin/ast-grep.cmd'
$node = Get-Command node -ErrorAction SilentlyContinue
$steps = New-Object 'System.Collections.Generic.List[object]'
$skips = New-Object 'System.Collections.Generic.List[string]'
$report = [ordered]@{
    schema = 1
    scope = 'bounded offline compilation, pure rules and static bridge checks'
    startedAt = [DateTime]::UtcNow.ToString('o')
    status = 'running'
    compiler = $compiler
    previewRoot = $PreviewRoot
    steps = $steps
    skipped = $skips
    unverified = @('Native IL2CPP hooks/ABI and actual game behavior', 'UI and real opening/wait/start/end/clean round', 'Real LIVE delivery, reconnection and profile presentation')
}

function Invoke-Check {
    param([string]$Name, [string]$Executable, [string[]]$Arguments, [string]$LogName)
    $logPath = Join-Path $qaRoot $LogName
    $code = -1
    $watch = [Diagnostics.Stopwatch]::StartNew()
    try {
        & $Executable @Arguments *> $logPath
        $code = $LASTEXITCODE
    } finally {
        $steps.Add([ordered]@{ name = $Name; exitCode = $code; log = $logPath; elapsedMs = $watch.ElapsedMilliseconds })
    }
    Write-Output "${Name}: exit=$code"
    if ($code -ne 0) {
        Get-Content -LiteralPath $logPath
        throw "$Name failed (exit $code)."
    }
}

function Get-SourceHashes {
    $files = @(Get-ChildItem -LiteralPath $projectRoot -Filter '*.cs' -File)
    $files += @(Get-Item -LiteralPath (Join-Path $projectRoot 'build.ps1'))
    $files += @(Get-Item -LiteralPath (Join-Path $projectRoot 'desktop.cjs'), (Join-Path $projectRoot 'assets/settings/default-actions-v1.json'))
    $files += @(Get-ChildItem -LiteralPath (Join-Path $projectRoot 'bridge/lib'), (Join-Path $projectRoot 'bridge/runtime') -Filter '*.cjs' -File)
    $hashes = [ordered]@{}
    foreach ($file in ($files | Sort-Object FullName)) {
        $sha = [Security.Cryptography.SHA256]::Create()
        try {
            $digest = $sha.ComputeHash([IO.File]::ReadAllBytes($file.FullName))
            $hashes[$file.FullName] = [BitConverter]::ToString($digest).Replace('-', '')
        } finally { $sha.Dispose() }
    }
    return $hashes
}

$gateExit = 1
try {
    New-Item -ItemType Directory -Path $qaRoot -Force | Out-Null
    if (-not (Test-Path -LiteralPath $compiler -PathType Leaf)) { throw "Installed Framework compiler missing: $compiler" }
    $report.sourceHashes = Get-SourceHashes
    $referenceRoot = Join-Path $PreviewRoot 'dotnet'
    $references = @(Get-ChildItem -LiteralPath $referenceRoot -Filter '*.dll' -File)
    if ($references.Count -eq 0) { throw "No existing runtime reference DLLs in $referenceRoot" }

    # build.ps1 writes its output to PreviewRoot. Stage references in QA so it
    # never overwrites the actual preview mod or touches a running game.
    $stagedReferences = Join-Path $buildRoot 'dotnet'
    New-Item -ItemType Directory -Path $stagedReferences -Force | Out-Null
    $names = @($references | ForEach-Object Name)
    foreach ($old in (Get-ChildItem -LiteralPath $stagedReferences -Filter '*.dll' -File)) {
        if ($old.Name -notin $names) { Remove-Item -LiteralPath $old.FullName }
    }
    foreach ($reference in $references) { Copy-Item -LiteralPath $reference.FullName -Destination $stagedReferences -Force }
    $report.referenceDllCount = $references.Count
    Invoke-Check 'mod-build' $shell @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $projectRoot 'build.ps1'), '-PreviewRoot', $buildRoot) 'rules-build.log'
    if (-not (Test-Path -LiteralPath (Join-Path $buildRoot 'TikMnG.Carrot.dll') -PathType Leaf)) { throw 'build.ps1 did not produce the mod DLL.' }

    $harness = Join-Path $qaRoot 'rules-tests.exe'
    Invoke-Check 'rules-compile' $compiler @('/nologo', '/noconfig', '/target:exe', '/platform:anycpu', ('/out:' + $harness), (Join-Path $projectRoot 'ModRules.cs'), (Join-Path $PSScriptRoot 'test.cs')) 'rules-compile.log'
    Invoke-Check 'rules-harness' $harness @() 'rules-harness.log'
    $startupHarness = Join-Path $qaRoot 'runtime-startup-tests.exe'
    Invoke-Check 'runtime-startup-compile' $compiler @('/nologo', '/noconfig', '/target:exe', ('/out:' + $startupHarness), (Join-Path $projectRoot 'RuntimeStartup.cs'), (Join-Path $PSScriptRoot 'runtime-startup-tests.cs')) 'runtime-startup-compile.log'
    Invoke-Check 'runtime-startup-readiness' $startupHarness @() 'runtime-startup-readiness.log'
    $viewerHarness = Join-Path $qaRoot 'viewer-rabbit-rules-tests.exe'
    Invoke-Check 'viewer-rabbit-rules-compile' $compiler @('/nologo', '/noconfig', '/target:exe', ('/out:' + $viewerHarness), (Join-Path $projectRoot 'ViewerRabbitRules.cs'), (Join-Path $PSScriptRoot 'viewer-rabbit-rules-tests.cs')) 'viewer-rabbit-rules-compile.log'
    Invoke-Check 'viewer-rabbit-rules' $viewerHarness @() 'viewer-rabbit-rules.log'
    Invoke-Check 'prison-rules' $shell @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'prison-check.ps1'), '-ReferenceRoot', $referenceRoot) 'prison-rules.log'
    Invoke-Check 'harvest-aim' $shell @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'harvest-aim-check.ps1')) 'harvest-aim.log'
    Invoke-Check 'native-special-and-demo-scenery' $shell @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'native-special-check.ps1')) 'native-special-and-demo-scenery.log'
    Invoke-Check 'planet-planting-pending-hud' $shell @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'planet-planting-check.ps1')) 'planet-planting-pending-hud.log'
    Invoke-Check 'tool-progression-twelve-tiers' $shell @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'tool-progression-check.ps1')) 'tool-progression-twelve-tiers.log'
    Invoke-Check 'action-toasts' $shell @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'native-presentation-check.ps1'), '-ToastOnly') 'action-toasts.log'
    Invoke-Check 'preview-isolation' $shell @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'preview-isolation-check.ps1')) 'preview-isolation.log'
    $cleanupHarness = Join-Path $qaRoot 'native-field-cleanup-tests.exe'
    Invoke-Check 'new-demo-side-content-compile' $compiler @('/nologo', '/noconfig', '/langversion:5', '/target:exe', ('/out:' + $cleanupHarness), (Join-Path $projectRoot 'NativeFieldCleanup.cs'), (Join-Path $PSScriptRoot 'native-field-cleanup-tests.cs')) 'native-field-cleanup-compile.log'
    Invoke-Check 'new-demo-side-content' $cleanupHarness @() 'native-field-cleanup.log'
    Invoke-Check 'fart-rules-audio' $shell @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'fart-check.ps1')) 'fart-rules-audio.log'
    Invoke-Check 'carrot-guide-rules' $shell @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'carrot-guide-check.ps1')) 'carrot-guide-rules.log'
    Invoke-Check 'fresh-start' $shell @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'fresh-start-check.ps1')) 'fresh-start.log'
    Invoke-Check 'checkpoint-close-restore' $shell @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', (Join-Path $PSScriptRoot 'checkpoint-exit-check.ps1')) 'checkpoint-close-restore.log'

    if ($node) {
        Invoke-Check 'native-checkpoint-fingerprint' $node.Source @((Join-Path $PSScriptRoot 'native-checkpoint-fingerprint-check.cjs')) 'native-checkpoint-fingerprint.log'
        Invoke-Check 'repeat-delivery' $node.Source @('--test', (Join-Path $PSScriptRoot 'repeat-delivery-check.cjs')) 'repeat-delivery.log'
        Invoke-Check 'viewer-join-chat-menu' $node.Source @('--test', (Join-Path $PSScriptRoot 'viewer-join-actions-check.cjs'), (Join-Path $PSScriptRoot 'viewer-join-headless-check.cjs'), (Join-Path $PSScriptRoot 'viewer-join-menu-check.cjs')) 'viewer-join-chat-menu.log'
        Invoke-Check 'engagement-cardinality' $node.Source @('--test', (Join-Path $PSScriptRoot 'engagement-cardinality-check.cjs')) 'engagement-cardinality.log'
        Invoke-Check 'shared-live-restart' $node.Source @('--test', (Join-Path $PSScriptRoot 'shared-live-restart-check.cjs')) 'shared-live-restart.log'
        Invoke-Check 'desktop-headless' $node.Source @('--test', (Join-Path $PSScriptRoot 'desktop-headless-check.cjs')) 'desktop-headless.log'
        Invoke-Check 'live-offline-and-stale-status' $node.Source @('--test', (Join-Path $PSScriptRoot 'live-offline-status-check.cjs'), (Join-Path $PSScriptRoot 'native-live-status-check.cjs')) 'live-offline-and-stale-status.log'
        Invoke-Check 'first-install-settings' $node.Source @('--test', (Join-Path $PSScriptRoot 'default-settings-check.cjs')) 'first-install-settings.log'
        Invoke-Check 'menu-input-behavior' $node.Source @((Join-Path $PSScriptRoot 'menu-input-check.cjs')) 'menu-input-behavior.log'
        $bridgeArguments = @((Join-Path $PSScriptRoot 'bridge-check.cjs'))
        if (Test-Path -LiteralPath $astGrep -PathType Leaf) {
            Invoke-Check 'native-routes-static' $astGrep @('run', '--lang', 'csharp', '--pattern', 'action == $VALUE', '--json=compact', (Join-Path $projectRoot 'GameControl.cs')) 'rules-native-routes.json'
            $bridgeArguments += (Join-Path $qaRoot 'rules-native-routes.json')
        } else { $skips.Add('Native action routing AST check: ast-grep unavailable') }
        Invoke-Check 'bridge-offline-static' $node.Source $bridgeArguments 'rules-bridge.log'
        Invoke-Check 'fart-bridge-events' $node.Source @('--test', (Join-Path $PSScriptRoot 'fart-bridge-check.cjs'), (Join-Path $PSScriptRoot 'native-menu-check.cjs')) 'fart-bridge-events.log'
        Invoke-Check 'fart-native-queue' $node.Source @((Join-Path $PSScriptRoot 'fart-bridge-native-check.cjs')) 'fart-native-queue.log'
        Invoke-Check 'round-refill-layouts' $node.Source @((Join-Path $PSScriptRoot 'round-revision-check.cjs'), 'refill') 'round-refill-layouts.log'
    } else { $skips.Add('Bridge checks: Node unavailable') }

    $after = Get-SourceHashes
    if (($report.sourceHashes | ConvertTo-Json -Compress) -cne ($after | ConvertTo-Json -Compress)) {
        throw 'Production sources changed during the gate; results do not describe one source revision.'
    }
    $report.status = if ($skips.Count) { 'passed-with-skips' } else { 'passed' }
    $gateExit = 0
} catch {
    $report.status = 'failed'
    $report.error = $_.Exception.Message
    Write-Output ('FAIL ' + $_.Exception.Message)
} finally {
    $report.finishedAt = [DateTime]::UtcNow.ToString('o')
    $report.exitCode = $gateExit
    if (Test-Path -LiteralPath $qaRoot) {
        $report | ConvertTo-Json -Depth 8 | Set-Content -LiteralPath (Join-Path $qaRoot 'rules-results.json') -Encoding UTF8
    }
}
Write-Output "Carrot bounded local gate: $($report.status), exit=$gateExit. Native/UI and real LIVE remain unverified."
exit $gateExit
