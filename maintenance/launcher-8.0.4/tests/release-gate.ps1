$ErrorActionPreference = 'Stop'
$originalFastCheck = $env:TIKMNG_FAST_CHECK
if (-not $env:TIKMNG_FAST_CHECK) {
    $existingFastCheck = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\..\profile-duel-release-0.1.0\node_modules\fast-check\lib\cjs\fast-check.js'))
    if (-not (Test-Path -LiteralPath $existingFastCheck -PathType Leaf)) { throw 'Existing fast-check 4.10.2 test dependency is required.' }
    $env:TIKMNG_FAST_CHECK = $existingFastCheck
}
Push-Location (Split-Path -Parent $PSScriptRoot)
try {
    & node ../update-carrot-release.cjs --check
    if ($LASTEXITCODE -ne 0) { throw 'Final Carrot hotfix release metadata is required.' }
    & node --check main.js
    if ($LASTEXITCODE -ne 0) { throw 'Launcher syntax check failed.' }
    & node --check renderer/workspace.js
    if ($LASTEXITCODE -ne 0) { throw 'Library syntax check failed.' }
    $checks = @(Get-ChildItem -LiteralPath $PSScriptRoot -Filter '*.test.cjs' | ForEach-Object { $_.FullName })
    & node --test --test-concurrency=1 --test-reporter=spec @checks
    if ($LASTEXITCODE -ne 0) { throw 'Release regression checks failed.' }
} finally {
    Pop-Location
    $env:TIKMNG_FAST_CHECK = $originalFastCheck
}
