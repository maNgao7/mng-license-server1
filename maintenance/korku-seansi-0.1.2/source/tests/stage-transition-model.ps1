$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
# Isolated temporary executable: never overwrite the main agent's build outputs.
$exe=Join-Path ([IO.Path]::GetTempPath()) ('TikMnG-StageTransition-'+[Guid]::NewGuid().ToString('N')+'.exe')
try {
    & C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe /nologo /langversion:5 /target:exe ('/out:'+$exe) (Join-Path $project 'MarketStageTransitionModel.cs') (Join-Path $PSScriptRoot 'StageTransitionTests.cs')
    if($LASTEXITCODE -ne 0){throw 'Stage transition model compilation failed.'}
    & $exe
    if($LASTEXITCODE -ne 0){throw 'Stage transition model tests failed.'}
} finally {
    if(Test-Path -LiteralPath $exe){Remove-Item -LiteralPath $exe -Force}
}
