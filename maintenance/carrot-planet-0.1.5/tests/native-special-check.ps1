[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$workspaceRoot = Split-Path -Parent (Split-Path -Parent $projectRoot)
$qaRoot = Join-Path $workspaceRoot 'outputs/carrot-planet-inspection-20261202/native-special-tests'
$compiler = 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe'
New-Item -ItemType Directory -Path $qaRoot -Force | Out-Null
foreach ($entry in @(
    @{ Source = 'NativeSpecialHarvest.cs'; Test = 'native-special-harvest-tests.cs' },
    @{ Source = 'NativeCreatures.cs'; Test = 'native-creatures-tests.cs' },
    @{ Source = 'NativeFieldCleanup.cs'; Test = 'native-field-cleanup-tests.cs' }
)) {
    $source = Join-Path $projectRoot $entry.Source
    $test = Join-Path $PSScriptRoot $entry.Test
    $exe = Join-Path $qaRoot ($entry.Test -replace '\.cs$', '.exe')
    & $compiler /nologo /langversion:5 /platform:x64 /target:exe "/out:$exe" $source $test
    if ($LASTEXITCODE -ne 0) { throw "Compilation failed: $($entry.Test)" }
    & $exe
    if ($LASTEXITCODE -ne 0) { throw "Regression failed: $($entry.Test)" }
    Get-FileHash -Algorithm SHA256 -LiteralPath $source | Select-Object Hash,Path
}
Write-Output 'Narrow native seams passed. No game process, UI or original game writes.'
