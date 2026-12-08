$ErrorActionPreference = 'Stop'
$candidateRoot = Split-Path -Parent $PSScriptRoot
$workspaceRoot = if($env:TIKMNG_TEST_WORKSPACE){[System.IO.Path]::GetFullPath($env:TIKMNG_TEST_WORKSPACE)}else{[System.IO.Path]::GetFullPath((Join-Path $candidateRoot '..\..\..'))}
$baselineRoot = Join-Path $workspaceRoot 'outputs\launcher-update-8.0.4'
$contextRoot = Join-Path $candidateRoot '.release-test-context'
$contextLauncher = Join-Path $contextRoot 'launcher'
$previousEnvironment = @{}
foreach ($name in @('TIKMNG_FAST_CHECK', 'TIKMNG_TEST_WORKSPACE', 'TIKMNG_PRISON_TEST_PACKAGE', 'TIKMNG_TEST_PUBLISHED_BASELINE', 'TIKMNG_TEST_TWO_GAMES_CATALOG')) {
    $previousEnvironment[$name] = [Environment]::GetEnvironmentVariable($name, 'Process')
}
Push-Location -LiteralPath $candidateRoot
try {
    # Keep the original release fixture layout inside this candidate. Only the
    # two tests with hard-coded parent paths use it; the others retain physical
    # source paths so package path-safety checks still reject junctions normally.
    $bindings = @{
        'launcher' = $candidateRoot
        'launcher-7.0.40' = Join-Path $baselineRoot 'launcher-7.0.40'
        'profile-duel-0.5.10' = Join-Path $baselineRoot 'profile-duel-0.5.10'
        'hapisten-kac-package' = Join-Path $baselineRoot 'hapisten-kac-package'
        'launcher-update-8.0.4' = $baselineRoot
        'tiktok-vs-split-preview-7.0.5' = Join-Path $workspaceRoot 'outputs\tiktok-vs-split-preview-7.0.5'
        'widget-split-launcher-compat-8.0.5' = Join-Path $workspaceRoot 'outputs\widget-split-launcher-compat-8.0.5'
    }
    foreach ($name in $bindings.Keys) {
        $binding = Get-Item -LiteralPath (Join-Path $contextRoot $name) -Force
        if ($binding.LinkType -ne 'Junction') { throw "Missing release fixture junction: $name" }
        $expected = Get-Item -LiteralPath $bindings[$name] -Force
        $actualTarget = Get-Item -LiteralPath $binding.Target -Force
        $expectedFinal = if($expected.LinkType){$expected.ResolveLinkTarget($true).FullName}else{$expected.FullName}
        $actualFinal = if($actualTarget.LinkType){$actualTarget.ResolveLinkTarget($true).FullName}else{$actualTarget.FullName}
        if ($actualFinal -ne $expectedFinal) { throw "Unexpected release fixture target: $name" }
    }
    if (-not $env:TIKMNG_FAST_CHECK) {
        $env:TIKMNG_FAST_CHECK = Join-Path $workspaceRoot 'outputs\profile-duel-release-0.1.0\node_modules\fast-check\lib\cjs\fast-check.js'
    }
    if (-not (Test-Path -LiteralPath $env:TIKMNG_FAST_CHECK -PathType Leaf)) { throw 'Existing fast-check 4.10.2 test dependency is required.' }
    $env:TIKMNG_TEST_WORKSPACE = $workspaceRoot
    $env:TIKMNG_PRISON_TEST_PACKAGE = Join-Path $contextRoot 'hapisten-kac-package'
    $env:TIKMNG_TEST_PUBLISHED_BASELINE = Join-Path $contextRoot 'launcher-7.0.40\lib\published-games.json'
    $env:TIKMNG_TEST_TWO_GAMES_CATALOG = Join-Path $contextRoot 'historical-carrot-8.0.4\launcher\lib\published-games.json'

    & node --test (Join-Path $PSScriptRoot 'korku-launcher.test.cjs')
    if ($LASTEXITCODE -ne 0) { throw 'Korku launcher integration failed.' }
    & node --check main.js
    if ($LASTEXITCODE -ne 0) { throw 'Launcher syntax check failed.' }
    & node --check renderer/workspace.js
    if ($LASTEXITCODE -ne 0) { throw 'Library syntax check failed.' }
    $legacyLayoutTests = @('profile-duel-overlay-portraits.test.cjs')
    $checks = @(Get-ChildItem -LiteralPath $PSScriptRoot -Filter '*.test.cjs' | Sort-Object Name | ForEach-Object {
        if ($legacyLayoutTests -contains $_.Name) {
            Join-Path $contextLauncher ('tests\' + $_.Name)
        } else {
            $_.FullName
        }
    })
    & node --preserve-symlinks --preserve-symlinks-main --test --test-concurrency=1 --test-reporter=spec @checks
    if ($LASTEXITCODE -ne 0) { throw 'Release regression checks failed.' }
} finally {
    Pop-Location
    foreach ($name in $previousEnvironment.Keys) {
        [Environment]::SetEnvironmentVariable($name, $previousEnvironment[$name], 'Process')
    }
}
