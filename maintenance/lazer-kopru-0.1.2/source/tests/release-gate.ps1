param([string]$PackagedExe = '', [string]$QaDirectory = '')
$ErrorActionPreference = 'Stop'
$previousExe = $env:LASER_TEST_EXE
$previousQa = $env:LASER_QA_DIR
if ($PackagedExe) { $env:LASER_TEST_EXE = $PackagedExe }
if ($QaDirectory) { $env:LASER_QA_DIR = $QaDirectory }
Push-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
try {
    $sources = @(Get-ChildItem src,tests -File -Recurse | Where-Object { $_.Extension -in '.mjs','.cjs' })
    foreach ($file in $sources) { & node --check $file.FullName; if ($LASTEXITCODE -ne 0) { throw "Syntax: $($file.Name)" } }
    & node --check desktop.cjs
    if ($LASTEXITCODE -ne 0) { throw 'Desktop syntax failed.' }
    $units = @(Get-ChildItem tests -Filter '*.test.mjs' | ForEach-Object FullName)
    if (Get-Command rtk -ErrorAction SilentlyContinue) { & rtk test node --test @units } else { & node --test @units }
    if ($LASTEXITCODE -ne 0) { throw 'Unit tests failed.' }
    & node tests/separate-views.cjs
    if ($LASTEXITCODE -ne 0) { throw 'Clean output/control integration failed.' }
    & node tests/native.cjs
    if ($LASTEXITCODE -ne 0) { throw 'Native window/restart integration failed.' }
    Write-Output 'Lazer Köprü manual desktop gate passed.'
} finally {
    $env:LASER_TEST_EXE = $previousExe
    $env:LASER_QA_DIR = $previousQa
    Pop-Location
}
