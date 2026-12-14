param([string]$GameRoot=(Join-Path (Split-Path -Parent (Split-Path -Parent $PSScriptRoot)) 'game'))
$ErrorActionPreference='Stop'
$source=Split-Path -Parent $PSScriptRoot
$evidence=Join-Path (Split-Path -Parent $GameRoot) 'evidence'
New-Item -ItemType Directory -Path $evidence -Force | Out-Null
$dll=Join-Path $GameRoot 'TikMnG.Ant.dll'
if(-not (Test-Path -LiteralPath $dll)){throw 'Build the native mod first'}
if((Get-ChildItem -LiteralPath $source -Filter '*.cs' | Sort-Object LastWriteTimeUtc -Descending | Select-Object -First 1).LastWriteTimeUtc -gt (Get-Item -LiteralPath $dll).LastWriteTimeUtc){throw 'Native sources changed; rebuild first'}
$fingerprint=(Get-FileHash -LiteralPath $dll).Hash
$cache=Join-Path $evidence 'ledger-pass.sha256'
if((Test-Path -LiteralPath $cache) -and [IO.File]::ReadAllText($cache).Trim() -eq $fingerprint){Write-Output 'Ledger: unchanged successful build, cached'}else{
 & (Join-Path $PSScriptRoot 'ledger-regression.ps1') -GameRoot $GameRoot
 [IO.File]::WriteAllText($cache,$fingerprint)
}
& node (Join-Path $source 'bridge/check.cjs')
if($LASTEXITCODE -ne 0){throw 'Bridge check failed'}
& (Join-Path $PSScriptRoot 'render-regression.ps1') -GameRoot $GameRoot
foreach($file in @('TikMnG-Karinca-Bahcesi.exe','Summer For Ant.exe','winhttp.dll','TikMnGLauncher/bridge/runtime/node_modules/tiktok-live-connector/package.json')){if(-not (Test-Path -LiteralPath (Join-Path $GameRoot $file))){throw "Missing staged file: $file"}}
Write-Output 'PASS: focused release gate; real LIVE delivery remains separate'
