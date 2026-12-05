param([switch]$SkipNative)
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $project
try {
    & node build-release.cjs
    if ($LASTEXITCODE -ne 0) { throw 'Bundle build failed.' }
    $sources = @(Get-ChildItem dist,lib -Recurse -File | Where-Object { $_.Extension -in '.mjs','.cjs' })
    foreach ($source in $sources) {
        & node --check $source.FullName
        if ($LASTEXITCODE -ne 0) { throw "Syntax check failed: $($source.Name)" }
    }
    $units = @(Get-ChildItem tests -File | Where-Object { $_.Name -match '\.test\.(mjs|cjs)$' } | ForEach-Object FullName)
    if (Get-Command rtk -ErrorAction SilentlyContinue) { & rtk test node --test @units }
    else { & node --test @units }
    if ($LASTEXITCODE -ne 0) { throw 'Unit regressions failed.' }
    & node tests/update-browser.cjs
    if ($LASTEXITCODE -ne 0) { throw 'Browser/widget regressions failed.' }
    & node tests/portrait-browser.cjs
    if ($LASTEXITCODE -ne 0) { throw 'Portrait pipeline browser regressions failed.' }
    & node tests/split-browser.cjs
    if ($LASTEXITCODE -ne 0) { throw 'Split widget regressions failed.' }
    if (-not $SkipNative) {
        & node tests/native-update.cjs
        if ($LASTEXITCODE -ne 0) { throw 'Native lifecycle regressions failed.' }
    }
    Write-Output 'Profile Contest 0.4 release gate passed.'
} finally { Pop-Location }
