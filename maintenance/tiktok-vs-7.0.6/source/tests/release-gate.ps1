param([string]$RuntimeRoot)
$ErrorActionPreference = 'Stop'
$gameRoot = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $gameRoot
$previousRuntime = $env:MNG_TEST_RUNTIME_ROOT
try {
    if ($RuntimeRoot) { $env:MNG_TEST_RUNTIME_ROOT = $RuntimeRoot }
    $package = Get-Content -Raw -LiteralPath 'package.json' | ConvertFrom-Json
    $marker = Get-Content -Raw -LiteralPath '.tikmng-package.json' | ConvertFrom-Json
    if ($package.version -ne '7.0.6' -or $marker.version -ne '7.0.6' -or $marker.id -ne 'tiktok-vs') {
        throw 'VS candidate metadata must consistently identify tiktok-vs 7.0.6.'
    }
    foreach ($file in @('server.js','gift-runtime.mjs','split-bar-runtime.mjs','build-split-widget.mjs','public/script.js','public/portrait-loader.js','public/split/control.js','public/split/profile-picker.js','public/split/preserved-widget.js','launcher-live.mjs','launcher-live-client.cjs','launcher-widget-links.cjs')) {
        & node --check $file
        if ($LASTEXITCODE -ne 0) { throw "Syntax failed: $file" }
    }
    $testFiles = @(Get-ChildItem -LiteralPath $PSScriptRoot -Filter '*.test.mjs' | Sort-Object Name | ForEach-Object FullName)
    if (Get-Command rtk -ErrorAction SilentlyContinue) { & rtk test node --test @testFiles }
    else { & node --test @testFiles }
    if ($LASTEXITCODE -ne 0) { throw 'VS/Puanlama release gate failed.' }
    Write-Output 'VS/Puanlama 7.0.6 complete candidate release gate passed.'
} finally {
    $env:MNG_TEST_RUNTIME_ROOT = $previousRuntime
    Pop-Location
}
