$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$qa=Join-Path $PSScriptRoot '.planet-planting-qa'
[void][IO.Directory]::CreateDirectory($qa)
$exe=Join-Path $qa 'planet-planting-tests.exe'
& 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe' /nologo /noconfig /langversion:5 /target:exe /reference:System.dll ("/out:$exe") (Join-Path $project 'PlanetPlanting.cs') (Join-Path $project 'PlantingOrder.cs') (Join-Path $project 'PendingPlantFlow.cs') (Join-Path $PSScriptRoot 'planet-planting-tests.cs')
if($LASTEXITCODE -ne 0){throw 'Planet planting test compilation failed.'}
& $exe
if($LASTEXITCODE -ne 0){throw 'Planet planting test failed.'}
