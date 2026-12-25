$ErrorActionPreference = 'Stop'
$arenaProjectRoot = Split-Path -Parent $PSScriptRoot
$arenaWorkspaceRoot = (Resolve-Path (Join-Path $arenaProjectRoot '..\..')).Path
& (Join-Path $arenaWorkspaceRoot 'tools\run-targeted-checks.ps1') -ProjectRoot $arenaProjectRoot -Checks @('arena-engine','arena-hd','arena-manual-selection','arena-preview','arena-browser')
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Output 'Profil Arenası local release checks passed. LIVE and general publication are separate.'
