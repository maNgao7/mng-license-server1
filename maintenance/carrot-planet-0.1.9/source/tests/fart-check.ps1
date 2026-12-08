$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$qa=Join-Path $PSScriptRoot '.fart-qa'
[IO.Directory]::CreateDirectory($qa)|Out-Null
$exe=Join-Path $qa 'fart-tests.exe'
& 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe' /nologo /noconfig /utf8output /reference:System.dll /langversion:5 /target:exe ("/out:"+$exe) (Join-Path $project 'FartRules.cs') (Join-Path $project 'SelectedFartSound.cs') (Join-Path $PSScriptRoot 'fart-tests.cs')
if($LASTEXITCODE -ne 0){throw 'Fart rules compilation failed.'}
& $exe (Join-Path $project 'assets/audio/selected-fart-short.wav') (Join-Path $project 'assets/audio/selected-fart-long.wav')
if($LASTEXITCODE -ne 0){throw 'Fart rules regression failed.'}
$nativeExe=Join-Path $qa 'fart-native-tests.exe'
& 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe' /nologo /noconfig /utf8output /reference:System.dll /langversion:5 /define:NATIVE_FART_TESTS /target:exe ("/out:"+$nativeExe) (Join-Path $project 'FartRules.cs') (Join-Path $project 'NativeFart.cs') (Join-Path $project 'SelectedFartSound.cs') (Join-Path $PSScriptRoot 'fart-tests.cs')
if($LASTEXITCODE -ne 0){throw 'Fart native motor compilation failed.'}
& $nativeExe (Join-Path $project 'assets/audio/selected-fart-short.wav') (Join-Path $project 'assets/audio/selected-fart-long.wav')
if($LASTEXITCODE -ne 0){throw 'Fart native motor regression failed.'}
& python (Join-Path $PSScriptRoot 'fart-source-check.py')
if($LASTEXITCODE -ne 0){throw 'Approved fourth recording source/trim regression failed.'}
