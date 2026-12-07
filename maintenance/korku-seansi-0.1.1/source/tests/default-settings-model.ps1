$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$folder=Join-Path $workspace ('outputs/last-call-market-default-check/'+[Guid]::NewGuid().ToString('N'))
[void][IO.Directory]::CreateDirectory($folder)
$exe=Join-Path $folder 'DefaultSettingsTests.exe'
& C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe /nologo /langversion:5 /target:exe ('/out:'+$exe) (Join-Path $project 'MarketDefaultSettings.cs') (Join-Path $PSScriptRoot 'DefaultSettingsTests.cs')
if($LASTEXITCODE -ne 0){throw 'Default settings model compilation failed.'}
& $exe (Join-Path $folder 'data')
if($LASTEXITCODE -ne 0){throw 'Default settings preservation failed.'}
