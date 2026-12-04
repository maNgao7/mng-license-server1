$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$qa=Join-Path $workspace ('outputs/carrot-planet-preview-0.1.0/qa/fresh-start-'+[guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($qa)|Out-Null
$exe=Join-Path $qa 'fresh-start-tests.exe'
& 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe' /nologo /noconfig /utf8output /langversion:5 /target:exe ('/out:'+$exe) (Join-Path $project 'FreshStartStorage.cs') (Join-Path $project 'NativeGameStart.cs') (Join-Path $PSScriptRoot 'fresh-start-tests.cs')
if($LASTEXITCODE -ne 0){throw 'Fresh start regression compilation failed'}
$fixtures=Join-Path ([IO.Path]::GetTempPath()) ('tikmng-start-'+[guid]::NewGuid().ToString('N').Substring(0,8))
[IO.File]::WriteAllText((Join-Path $qa 'fixture-path.txt'),$fixtures)
& $exe $fixtures
if($LASTEXITCODE -ne 0){throw 'Fresh start regression failed'}
