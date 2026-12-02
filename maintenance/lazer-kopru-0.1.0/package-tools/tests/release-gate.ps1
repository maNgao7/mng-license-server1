$ErrorActionPreference = 'Stop'
$releaseRoot = Split-Path -Parent $PSScriptRoot
$sourceRoot = Join-Path (Split-Path -Parent $releaseRoot) 'lazer-kopru-onizleme'
if (-not (Test-Path -LiteralPath $sourceRoot)) { $sourceRoot = Join-Path (Split-Path -Parent $releaseRoot) 'source' }
$qa = Join-Path $releaseRoot 'qa'
New-Item -ItemType Directory -Path $qa -Force | Out-Null
# Extract the actual delivered ZIP to a different path containing Turkish text/spaces.
$portable = Join-Path $qa ('Taşınabilir paket ' + [guid]::NewGuid().ToString('N'))
$config = Get-Content -LiteralPath (Join-Path $releaseRoot 'package-config.json') -Raw | ConvertFrom-Json
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::ExtractToDirectory((Join-Path $releaseRoot $config.archive), $portable)
$previousRoot = $env:LASER_PACKAGE_ROOT
try {
    $env:LASER_PACKAGE_ROOT = $portable
    & node --check (Join-Path $releaseRoot 'package.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Packaging syntax failed.' }
    & node --check (Join-Path $PSScriptRoot 'package.test.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Packaging test syntax failed.' }
    $test = Join-Path $PSScriptRoot 'package.test.mjs'
    if (Get-Command rtk -ErrorAction SilentlyContinue) { & rtk test node --test $test } else { & node --test $test }
    if ($LASTEXITCODE -ne 0) { throw 'Portable package integrity failed.' }
    & (Join-Path $sourceRoot 'tests/release-gate.ps1') -PackagedExe (Join-Path $portable $config.entryExe) -QaDirectory $qa
    if ($LASTEXITCODE -ne 0) { throw 'Game release gate failed.' }
    @{ result = 'passed'; archive = $config.archive; entryExe = $config.entryExe; extractedTo = $portable; completedAt = (Get-Date).ToUniversalTime().ToString('o') } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $qa 'package-gate-report.json') -Encoding UTF8
    Write-Output 'Lazer Köprü portable package release gate passed.'
} finally {
    $env:LASER_PACKAGE_ROOT = $previousRoot
}
