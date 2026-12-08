$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$folder=Join-Path $workspace 'outputs/last-call-market-code-check'
[void][IO.Directory]::CreateDirectory($folder)
$exe=Join-Path $folder 'SurvivalRoundTests.exe'
& C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe /nologo /langversion:5 /target:exe ('/out:'+ $exe) (Join-Path $project 'SurvivalRound.cs') (Join-Path $project 'SurvivalHealth.cs') (Join-Path $project 'SurvivalClock.cs') (Join-Path $PSScriptRoot 'SurvivalRoundTests.cs')
if($LASTEXITCODE -ne 0){throw 'Survival test compilation failed.'}
& $exe
if($LASTEXITCODE -ne 0){throw 'Survival round test failed.'}
$atomic=Join-Path $folder 'AtomicFileTests.exe'
& C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe /nologo /langversion:5 /target:exe ('/out:'+ $atomic) (Join-Path $project 'MarketAtomicFile.cs') (Join-Path $PSScriptRoot 'AtomicFileTests.cs')
if($LASTEXITCODE -ne 0){throw 'Atomic file test compilation failed.'}
& $atomic
if($LASTEXITCODE -ne 0){throw 'Atomic file test failed.'}
