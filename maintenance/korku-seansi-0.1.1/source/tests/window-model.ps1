$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$folder=Join-Path $workspace 'outputs/last-call-market-code-check/window-model'
[void][IO.Directory]::CreateDirectory($folder)
if($PSVersionTable.PSVersion.Major -lt 7){
 & pwsh.exe -NoProfile -File $PSCommandPath
 if($LASTEXITCODE -ne 0){throw 'Window model/storage test failed.'}
 return
}
# Unity's delay-signed Newtonsoft cannot run under desktop .NET strong-name
# verification. Pure tests use the installed PowerShell runtime's same JSON API;
# build -CheckOnly separately compiles the component against the game's exact DLLs.
$sources=@((Join-Path $project 'MarketWindow.cs'),(Join-Path $project 'MarketAtomicFile.cs'),(Join-Path $PSScriptRoot 'WindowModelTests.cs'))
$refs=@((Join-Path $PSHOME 'Newtonsoft.Json.dll'))+@(Get-ChildItem -LiteralPath (Join-Path $PSHOME 'ref') -Filter '*.dll' | ForEach-Object FullName)
$types=Add-Type -Path $sources -CompilerOptions @('/define:MARKET_WINDOW_MODEL','/nowarn:1701') -ReferencedAssemblies $refs -PassThru
$testType=$types | Where-Object FullName -eq 'TikMnG.Market.WindowModelTests'
$entry=$testType.GetMethod('Main',[Reflection.BindingFlags]'Static,NonPublic')
$testArgs=[object[]]::new(1)
$testArgs[0]=[string[]]@((Join-Path $folder ('settings-'+[Guid]::NewGuid().ToString('N'))))
[void]$entry.Invoke($null,$testArgs)
