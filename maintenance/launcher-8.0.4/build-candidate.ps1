param(
    [string]$CarrotPackageRoot,
    [string]$BuilderCli = 'D:\TikMnG-Forza-0.5.5\launcher\node_modules\electron-builder\cli.js'
)
$ErrorActionPreference = 'Stop'
$candidateRoot = $PSScriptRoot
$verificationRoot = Join-Path $candidateRoot 'verification'
New-Item -ItemType Directory -Path $verificationRoot -Force | Out-Null
& node (Join-Path $candidateRoot 'update-carrot-release.cjs') --check
if ($LASTEXITCODE -ne 0) { throw 'Final mod integrity metadata must be supplied before tests and build.' }
if (-not (Test-Path -LiteralPath $BuilderCli -PathType Leaf)) { throw "Existing electron-builder CLI missing: $BuilderCli" }
$oldPackageRoot = $env:TIKMNG_CARROT_TEST_PACKAGE
$oldSigning = $env:CSC_IDENTITY_AUTO_DISCOVERY
$oldPublish = $env:EP_PRE_RELEASE
try {
    if ($CarrotPackageRoot) { $env:TIKMNG_CARROT_TEST_PACKAGE = (Resolve-Path -LiteralPath $CarrotPackageRoot).Path }
    $gateLog = Join-Path $verificationRoot 'release-gate.log'
    & rtk summary powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $candidateRoot 'run-logged-step.ps1') -Step gate 2>&1 | Tee-Object -FilePath $gateLog
    $gateExit = $LASTEXITCODE
    if ($gateExit -ne 0) { throw "Launcher release gate failed ($gateExit); see $gateLog and RTK's raw output recovery path." }
    # Use the same local toolchain as 8.0.1. Never discover signing identities or publish.
    $env:CSC_IDENTITY_AUTO_DISCOVERY = 'false'
    $env:EP_PRE_RELEASE = $null
    Push-Location (Join-Path $candidateRoot 'launcher')
    try {
        $buildLog = Join-Path $verificationRoot 'electron-builder.log'
        & rtk summary powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $candidateRoot 'run-logged-step.ps1') -Step build -BuilderCli $BuilderCli 2>&1 | Tee-Object -FilePath $buildLog
        $buildExit = $LASTEXITCODE
        if ($buildExit -ne 0) { throw "electron-builder failed ($buildExit); see $buildLog and RTK's raw output recovery path." }
    } finally { Pop-Location }
    & node (Join-Path $candidateRoot 'verify-candidate.cjs')
    if ($LASTEXITCODE -ne 0) { throw 'Packaged launcher contract verification failed.' }
    $result = [ordered]@{ launcherVersion = '8.0.4'; releaseGateExitCode = $gateExit; buildExitCode = $buildExit;
        packageVerificationExitCode = $LASTEXITCODE; gamePackageConfigured = [bool]$env:TIKMNG_CARROT_TEST_PACKAGE;
        published = $false; finishedAt = [DateTime]::UtcNow.ToString('o') }
    $result | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $verificationRoot 'build-result.json') -Encoding UTF8
} finally {
    $env:TIKMNG_CARROT_TEST_PACKAGE = $oldPackageRoot
    $env:CSC_IDENTITY_AUTO_DISCOVERY = $oldSigning
    $env:EP_PRE_RELEASE = $oldPublish
}
