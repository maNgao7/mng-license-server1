param([switch]$FoundationOnly, [switch]$SkipLiveEvidence)
$ErrorActionPreference = 'Stop'
$boxProjectRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
Push-Location -LiteralPath $boxProjectRoot
try {
    if ($SkipLiveEvidence) {
        $waiverVersion = (Get-Content -LiteralPath package.json -Raw | ConvertFrom-Json).version
        if ($waiverVersion -notin @('0.1.5','0.1.6')) { throw 'The user LIVE-evidence waiver applies only to Ring 0.1.5 and 0.1.6.' }
        if ($FoundationOnly) { throw 'SkipLiveEvidence requires the full gate, including native smoke.' }
    }
    $boxFiles = @(Get-ChildItem -LiteralPath 'src','tests','tools' -Filter '*.cjs' -File)
    $boxFiles += @(Get-Item -LiteralPath 'main.cjs','preload.cjs','desktop/renderer.js','spectator/renderer.js')
    $boxFiles += @(Get-ChildItem -LiteralPath 'tools' -Filter '*.js' -File)
    $boxFiles += @(Get-ChildItem -LiteralPath 'broadcast' -File | Where-Object Extension -in '.js','.cjs')
    $boxFiles += @(Get-ChildItem -LiteralPath 'native-hud' -File | Where-Object Extension -in '.js','.cjs')
    foreach ($boxFile in $boxFiles) {
        & node --check $boxFile.FullName
        if ($LASTEXITCODE -ne 0) { throw "Syntax check failed: $($boxFile.Name)" }
    }
    $boxTests = @(Get-ChildItem -LiteralPath 'tests' -Filter '*.test.cjs' -File | ForEach-Object { $_.FullName })
    & node --test @boxTests
    if ($LASTEXITCODE -ne 0) { throw 'Foundation regression failed' }
    & python -c "import ast,pathlib; [ast.parse(p.read_text(encoding='utf-8-sig')) for p in pathlib.Path('tools').rglob('*.py')]; print('Native tools Python syntax OK')"
    if ($LASTEXITCODE -ne 0) { throw 'Native probe syntax failed' }
    if ($env:RING_RELEASE_ARCHIVE) {
        $ringVersion = (Get-Content -LiteralPath package.json -Raw | ConvertFrom-Json).version
        & python tools/ring_package_check.py --archive $env:RING_RELEASE_ARCHIVE --version $ringVersion
        if ($LASTEXITCODE -ne 0) { throw 'Release archive version contract failed' }
    }
    & node tools/native-camera.js --self-test
    if ($LASTEXITCODE -ne 0) { throw 'Native camera projection regression failed' }
    if (-not $FoundationOnly) {
        if ($SkipLiveEvidence) {
            Write-Output 'USER WAIVER: Fresh LIVE evidence waived explicitly for Ring 0.1.5 and 0.1.6 only. Genuine LIVE gift-to-punch and portraits remain unverified. Native smoke is still required.'
        } elseif (-not (& (Join-Path $PSScriptRoot 'verify-live-ring.ps1') -AppRoot $boxProjectRoot)) {
            throw 'This build still needs a live gift-to-punch and portrait check.'
        }
        & node tools/spectator-smoke.cjs --round
        if ($LASTEXITCODE -ne 0) { throw 'Native ring and second match regression failed' }
        if ($SkipLiveEvidence) {
            Write-Output "Ring $waiverVersion passed the full local/native gate under the explicit user LIVE-evidence waiver; no genuine LIVE gift verification is claimed."
        } else {
            Write-Output 'Private desktop preview passed the live evidence and native match checks.'
        }
    }
    Write-Output 'Private preview foundation and camera checks passed.'
} finally { Pop-Location }
