$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$qa=Join-Path $PSScriptRoot '.preview-isolation-qa'
[IO.Directory]::CreateDirectory($qa) | Out-Null
$exe=Join-Path $qa 'preview-isolation-tests.exe'
& 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe' /nologo /noconfig /langversion:5 /target:exe ("/out:"+$exe) (Join-Path $project 'NativePreviewIsolation.cs') (Join-Path $PSScriptRoot 'preview-isolation-tests.cs')
if($LASTEXITCODE -ne 0){throw 'Preview isolation compilation failed.'}
& $exe
if($LASTEXITCODE -ne 0){throw 'Preview isolation regression failed.'}
