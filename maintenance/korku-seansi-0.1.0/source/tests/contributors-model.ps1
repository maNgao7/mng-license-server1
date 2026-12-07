$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$exe=Join-Path $workspace 'outputs/last-call-market-code-check/ContributorsTests.exe'
& C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe /nologo /langversion:5 /target:exe ('/out:'+ $exe) (Join-Path $project 'MarketContributors.cs') (Join-Path $PSScriptRoot 'ContributorsTests.cs')
if($LASTEXITCODE -ne 0){throw 'Contributors model compilation failed.'}
& $exe
if($LASTEXITCODE -ne 0){throw 'Contributors model regression failed.'}
