$ErrorActionPreference = 'Stop'
$taskSource = Join-Path $PSScriptRoot 'source'
$taskWorkspace = [System.IO.Path]::GetFullPath((Join-Path $taskSource '..\..\..\..\..'))
$taskBaseline = Join-Path $taskWorkspace 'outputs/launcher-update-8.0.4'
$taskLinks = @{
    'node_modules' = Join-Path $taskWorkspace 'outputs/launcher-update-8.0.0/launcher/node_modules'
    '.release-test-context/launcher' = $taskSource
    '.release-test-context/launcher-7.0.40' = Join-Path $taskBaseline 'launcher-7.0.40'
    '.release-test-context/profile-duel-0.5.10' = Join-Path $taskBaseline 'profile-duel-0.5.10'
    '.release-test-context/hapisten-kac-package' = Join-Path $taskBaseline 'hapisten-kac-package'
    '.release-test-context/launcher-update-8.0.4' = $taskBaseline
    '.release-test-context/tiktok-vs-split-preview-7.0.5' = Join-Path $taskWorkspace 'outputs/tiktok-vs-split-preview-7.0.5'
    '.release-test-context/widget-split-launcher-compat-8.0.5' = Join-Path $taskWorkspace 'outputs/widget-split-launcher-compat-8.0.5'
}
foreach ($taskRelative in $taskLinks.Keys) {
    $taskTarget = Get-Item -LiteralPath $taskLinks[$taskRelative] -Force
    $taskLink = Join-Path $taskSource $taskRelative
    if (Test-Path -LiteralPath $taskLink) {
        $taskExisting = Get-Item -LiteralPath $taskLink -Force
        if ($taskExisting.LinkType -ne 'Junction' -or [System.IO.Path]::GetFullPath($taskExisting.Target) -ne $taskTarget.FullName) {
            throw "Unexpected fixture or runtime link: $taskLink"
        }
    } else {
        New-Item -ItemType Directory -Path (Split-Path -Parent $taskLink) -Force | Out-Null
        New-Item -ItemType Junction -Path $taskLink -Target $taskTarget.FullName | Out-Null
    }
}
Write-Output 'Approved runtime and historical fixture junctions are ready; no installation or dependency update performed.'
