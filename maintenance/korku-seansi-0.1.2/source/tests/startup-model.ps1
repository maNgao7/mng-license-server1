$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$folder=Join-Path $workspace 'outputs/last-call-market-code-check'
[void][IO.Directory]::CreateDirectory($folder)
$exe=Join-Path $folder 'StartupTests.exe'
& C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe /nologo /langversion:5 /target:exe ('/out:'+ $exe) (Join-Path $project 'MarketStartPolicy.cs') (Join-Path $project 'SurvivalClock.cs') (Join-Path $project 'TimerKeyLatch.cs') (Join-Path $PSScriptRoot 'StartupTests.cs')
if($LASTEXITCODE -ne 0){throw 'Startup policy test compilation failed.'}
& $exe
if($LASTEXITCODE -ne 0){throw 'Startup policy test failed.'}
