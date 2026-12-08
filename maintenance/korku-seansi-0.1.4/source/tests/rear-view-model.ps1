$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$folder=Join-Path $workspace 'outputs/last-call-market-rear-view-check'
[void][IO.Directory]::CreateDirectory($folder)
$exe=Join-Path $folder 'MarketRearViewTests.exe'
& C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe /nologo /langversion:5 /define:MARKET_REAR_VIEW_MODEL /target:exe ('/out:'+ $exe) (Join-Path $project 'MarketRearView.cs') (Join-Path $PSScriptRoot 'MarketRearViewTests.cs')
if($LASTEXITCODE -ne 0){throw 'Rear-view policy compilation failed.'}
& $exe
if($LASTEXITCODE -ne 0){throw 'Rear-view policy regression failed.'}
