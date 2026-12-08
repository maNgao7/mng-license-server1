param([Parameter(Mandatory)][string]$LauncherRoot)
$ErrorActionPreference = 'Stop'
$releaseRoot = Split-Path -Parent $PSScriptRoot
$sourceRoot = Join-Path (Split-Path -Parent $releaseRoot) 'lazer-kopru-onizleme'
if (-not (Test-Path -LiteralPath $sourceRoot)) { $sourceRoot = Join-Path (Split-Path -Parent $releaseRoot) 'source' }
$qa = Join-Path $releaseRoot 'qa'
New-Item -ItemType Directory -Path $qa -Force | Out-Null
$config = Get-Content -LiteralPath (Join-Path $releaseRoot 'package-config.json') -Raw | ConvertFrom-Json
$previousRoot = $env:LASER_PACKAGE_ROOT
$previousLauncher = $env:LASER_LAUNCHER_ROOT
try {
    $env:LASER_LAUNCHER_ROOT = (Resolve-Path -LiteralPath $LauncherRoot).Path
    & node (Join-Path $PSScriptRoot 'installer-smoke.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Real Launcher installer download/extraction failed.' }
    $installer = Get-Content -LiteralPath (Join-Path $qa 'installer-report.json') -Raw | ConvertFrom-Json
    $portable = $installer.strictExtractPath
    $env:LASER_PACKAGE_ROOT = $portable
    & node --check (Join-Path $releaseRoot 'package.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Packaging syntax failed.' }
    & node --check (Join-Path $PSScriptRoot 'package.test.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Packaging test syntax failed.' }
    $tests = @(Get-ChildItem -LiteralPath $PSScriptRoot -Filter '*.test.mjs' | ForEach-Object FullName)
    if (Get-Command rtk -ErrorAction SilentlyContinue) { & rtk test node --test @tests } else { & node --test @tests }
    if ($LASTEXITCODE -ne 0) { throw 'Portable package integrity failed.' }
    & (Join-Path $sourceRoot 'tests/release-gate.ps1') -PackagedExe (Join-Path $installer.installedPath $config.entryExe) -QaDirectory $qa
    if ($LASTEXITCODE -ne 0) { throw 'Game release gate failed.' }
    @{ result = 'passed'; archive = $config.archive; entryExe = $config.entryExe; extractedTo = $portable; installedPath = $installer.installedPath; completedAt = (Get-Date).ToUniversalTime().ToString('o') } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $qa 'package-gate-report.json') -Encoding UTF8
    Write-Output 'Lazer Köprü portable package release gate passed.'
} finally {
    $env:LASER_PACKAGE_ROOT = $previousRoot
    $env:LASER_LAUNCHER_ROOT = $previousLauncher
}
