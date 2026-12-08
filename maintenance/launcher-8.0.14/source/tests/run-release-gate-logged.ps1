$ErrorActionPreference = 'Continue'
$verificationRoot = Join-Path (Split-Path -Parent $PSScriptRoot) 'verification'
New-Item -ItemType Directory -Path $verificationRoot -Force | Out-Null
& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot 'release-gate.ps1') 2>&1 |
    Tee-Object -FilePath (Join-Path $verificationRoot 'release-gate-raw.log')
$gateExit = $LASTEXITCODE
exit $gateExit
