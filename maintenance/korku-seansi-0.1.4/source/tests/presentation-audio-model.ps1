$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$output=Join-Path $workspace 'outputs/last-call-market-code-check/PresentationAudioTests.exe'
& C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe /nologo /langversion:5 /target:exe ('/out:'+$output) (Join-Path $project 'MarketPresentationAudio.cs') (Join-Path $PSScriptRoot 'PresentationAudioTests.cs')
if($LASTEXITCODE -ne 0){throw 'Presentation audio model compilation failed.'}
& $output
if($LASTEXITCODE -ne 0){throw 'Presentation audio model regression failed.'}
