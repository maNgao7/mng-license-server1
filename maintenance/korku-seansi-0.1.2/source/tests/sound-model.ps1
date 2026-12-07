$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$folder=Join-Path $workspace 'outputs/last-call-market-code-check'
[void][IO.Directory]::CreateDirectory($folder)
$exe=Join-Path $folder 'SoundOptionsTests.exe'
& C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe /nologo /langversion:5 /target:exe ('/out:'+ $exe) (Join-Path $project 'MarketSoundOptions.cs') (Join-Path $PSScriptRoot 'SoundOptionsTests.cs')
if($LASTEXITCODE -ne 0){throw 'Sound options test compilation failed.'}
& $exe
if($LASTEXITCODE -ne 0){throw 'Sound options model test failed.'}
