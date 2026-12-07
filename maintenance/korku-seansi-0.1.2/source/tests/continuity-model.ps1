$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$dir=Join-Path $workspace 'outputs/last-call-market-code-check'
[void][IO.Directory]::CreateDirectory($dir)
$exe=Join-Path $dir 'ContinuityTests.exe'
& C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe /nologo /langversion:5 /target:exe ('/out:'+ $exe) (Join-Path $project 'MarketActionContinuity.cs') (Join-Path $PSScriptRoot 'ContinuityTests.cs')
if($LASTEXITCODE -ne 0){throw 'Continuity model compilation failed'}
& $exe
if($LASTEXITCODE -ne 0){throw 'Continuity model failed'}
