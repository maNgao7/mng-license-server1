$ErrorActionPreference = 'Stop'
$orbitRoot = Split-Path -Parent $PSScriptRoot
Push-Location -LiteralPath $orbitRoot
try {
  $orbitSources = @('server.js','gift-monitor.cjs') + @(Get-ChildItem -LiteralPath public -File | Where-Object Extension -eq '.js' | ForEach-Object { 'public/' + $_.Name })
  foreach ($orbitSource in $orbitSources) {
    & node --check $orbitSource
    if ($LASTEXITCODE -ne 0) { throw "Syntax failed: $orbitSource" }
  }
  $orbitTests = @(Get-ChildItem -LiteralPath tests -File | Where-Object Name -match '\.test\.(cjs|js)$' | ForEach-Object FullName)
  & node --test @orbitTests
  if ($LASTEXITCODE -ne 0) { throw 'Orbit regression gate failed.' }
  Write-Output 'Orbit source and regression gate passed.'
} finally { Pop-Location }
