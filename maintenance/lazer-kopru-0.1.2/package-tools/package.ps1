param([string]$ElectronDist = '')
$ErrorActionPreference = 'Stop'
$arguments = @((Join-Path $PSScriptRoot 'package.mjs'))
if ($ElectronDist) { $arguments += @('--electron-dist', $ElectronDist) }
& node @arguments
if ($LASTEXITCODE -ne 0) { throw 'Lazer Köprü package preparation failed.' }
