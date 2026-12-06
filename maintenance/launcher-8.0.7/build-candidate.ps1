param(
    [string]$BuilderCli = 'D:/TikMnG-Forza-0.5.5/launcher/node_modules/electron-builder/cli.js',
    [switch]$SkipGate
)
$ErrorActionPreference = 'Stop'
$taskSource = Join-Path $PSScriptRoot 'source'
$taskVerification = Join-Path $PSScriptRoot 'verification'
New-Item -ItemType Directory -Path $taskVerification -Force | Out-Null
if (-not (Test-Path -LiteralPath $BuilderCli -PathType Leaf)) { throw "Existing builder is required: $BuilderCli" }
if (-not $SkipGate) {
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $taskSource 'tests/release-gate.ps1') *> (Join-Path $taskVerification 'release-gate-raw.log')
    $taskGateExit = $LASTEXITCODE
    [ordered]@{ exitCode = $taskGateExit; finishedAt = [DateTime]::UtcNow.ToString('o') } |
        ConvertTo-Json | Set-Content -LiteralPath (Join-Path $taskVerification 'release-gate-result.json') -Encoding UTF8
    if ($taskGateExit -ne 0) { throw 'Release gate failed; see verification/release-gate-raw.log.' }
} else {
    $taskGate = Get-Content -LiteralPath (Join-Path $taskVerification 'release-gate-result.json') -Raw | ConvertFrom-Json
    if ($taskGate.exitCode -ne 0) { throw 'A successful recorded release gate is required before -SkipGate.' }
}
$taskOldSigning = $env:CSC_IDENTITY_AUTO_DISCOVERY
try {
    $env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
    Push-Location -LiteralPath $taskSource
    try {
        & node $BuilderCli --win nsis portable --x64 --publish never *> (Join-Path $taskVerification 'electron-builder-raw.log')
        $taskBuildExit = $LASTEXITCODE
    } finally { Pop-Location }
    [ordered]@{ exitCode = $taskBuildExit; publish = 'never'; signingIdentityDiscovery = $false;
        builderCli = $BuilderCli; finishedAt = [DateTime]::UtcNow.ToString('o') } |
        ConvertTo-Json | Set-Content -LiteralPath (Join-Path $taskVerification 'build-result.json') -Encoding UTF8
    if ($taskBuildExit -ne 0) { throw 'electron-builder failed; see verification/electron-builder-raw.log.' }
    & node (Join-Path $PSScriptRoot 'verify-candidate.cjs')
    if ($LASTEXITCODE -ne 0) { throw 'Packaged candidate verification failed.' }
} finally {
    $env:CSC_IDENTITY_AUTO_DISCOVERY = $taskOldSigning
}
