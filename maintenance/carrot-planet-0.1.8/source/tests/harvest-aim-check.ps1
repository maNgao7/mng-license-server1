$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$qa=Join-Path (Split-Path -Parent (Split-Path -Parent $project)) 'outputs/carrot-planet-preview-0.1.0/qa'
$output=Join-Path $qa 'harvest-aim-tests.exe'
& 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe' /nologo /target:exe ('/out:'+$output) (Join-Path $project 'HarvestArea.cs') (Join-Path $project 'NativeHarvestAim.cs') (Join-Path $PSScriptRoot 'harvest-aim-tests.cs')
if($LASTEXITCODE -ne 0){throw 'Harvest aim compilation failed'}
& $output
if($LASTEXITCODE -ne 0){throw 'Harvest aim regression failed'}
