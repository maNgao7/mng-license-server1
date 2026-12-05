param(
    [Parameter(Mandatory = $true)][ValidateSet('gate', 'build')][string]$Step,
    [string]$BuilderCli = 'D:\TikMnG-Forza-0.5.5\launcher\node_modules\electron-builder\cli.js'
)
# Keep full native output before RTK summarizes it. Native stderr is evidence,
# not a PowerShell terminating exception; the child exit code is authoritative.
$ErrorActionPreference = 'Continue'
$verificationRoot = Join-Path $PSScriptRoot 'verification'
if ($Step -eq 'gate') {
    & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'launcher\tests\release-gate.ps1') 2>&1 |
        Tee-Object -FilePath (Join-Path $verificationRoot 'release-gate-raw.log')
    $stepExit = $LASTEXITCODE
} else {
    & node $BuilderCli --win nsis portable --x64 --publish never 2>&1 |
        Tee-Object -FilePath (Join-Path $verificationRoot 'electron-builder-raw.log')
    $stepExit = $LASTEXITCODE
}
exit $stepExit
