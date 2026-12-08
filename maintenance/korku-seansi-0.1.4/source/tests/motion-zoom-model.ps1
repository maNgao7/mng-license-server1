$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$folder=Join-Path $workspace 'outputs/last-call-market-motion-zoom-check'
[void][IO.Directory]::CreateDirectory($folder)
$exe=Join-Path $folder 'MarketMotionZoomTests.exe'
& C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe /nologo /langversion:5 /target:exe ('/out:'+ $exe) (Join-Path $project 'MarketMotionState.cs') (Join-Path $PSScriptRoot 'MarketMotionZoomTests.cs')
if($LASTEXITCODE -ne 0){throw 'Motion/zoom model compilation failed.'}
& $exe
if($LASTEXITCODE -ne 0){throw 'Motion/zoom model regression failed.'}
