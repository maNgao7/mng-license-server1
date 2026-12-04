$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$compiler=Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
if (!(Test-Path -LiteralPath $compiler)) {
 $compiler=Join-Path $env:WINDIR 'Microsoft.NET/Framework/v4.0.30319/csc.exe'
}
if (!(Test-Path -LiteralPath $compiler)) {throw 'Existing .NET Framework csc.exe not found.'}
$source=Join-Path $project 'CarrotGuideRules.cs'
$tests=Join-Path $PSScriptRoot 'carrot-guide-rules-tests.cs'
$output=Join-Path ([IO.Path]::GetTempPath()) ('carrot-guide-'+[Guid]::NewGuid().ToString('N')+'.exe')
try {
 & $compiler /noconfig /nologo /langversion:5 /target:exe /optimize+ ('/out:'+$output) $source $tests
 $compileExit=$LASTEXITCODE
 if ($compileExit -ne 0) {throw "Carrot guide compilation failed: exit $compileExit"}
 & $output
 $testExit=$LASTEXITCODE
 if ($testExit -ne 0) {throw "Carrot guide regression failed: exit $testExit"}
 Write-Output "Carrot guide compiler exit=$compileExit; tests exit=$testExit"
} finally {
 if (Test-Path -LiteralPath $output) {Remove-Item -LiteralPath $output -Force}
}
