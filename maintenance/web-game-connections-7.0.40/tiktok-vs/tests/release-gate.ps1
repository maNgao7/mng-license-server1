param([string]$RuntimeRoot)
$ErrorActionPreference = 'Stop'
$gameRoot = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $gameRoot
$previousRuntime = $env:MNG_TEST_RUNTIME_ROOT
try {
    if ($RuntimeRoot) { $env:MNG_TEST_RUNTIME_ROOT = $RuntimeRoot }
    foreach ($file in @('server.js','gift-runtime.mjs','public/script.js','public/portrait-loader.js','launcher-live.mjs','launcher-live-client.cjs')) {
        & node --check $file
        if ($LASTEXITCODE -ne 0) { throw "Syntax failed: $file" }
    }
    $testFiles = @(Get-ChildItem -LiteralPath $PSScriptRoot -Filter '*.test.mjs' | Sort-Object Name | ForEach-Object FullName)
    if (Get-Command rtk -ErrorAction SilentlyContinue) { & rtk test node --test @testFiles }
    else { & node --test @testFiles }
    if ($LASTEXITCODE -ne 0) { throw 'VS/Puanlama release gate failed.' }
    Write-Output 'VS/Puanlama 7.0.4 scoped release gate passed.'
} finally {
    $env:MNG_TEST_RUNTIME_ROOT = $previousRuntime
    Pop-Location
}
