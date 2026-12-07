$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$folder=Join-Path $workspace 'outputs/last-call-market-input-window-sprint-check/microphone'
[void][IO.Directory]::CreateDirectory($folder)
if($PSVersionTable.PSVersion.Major -lt 7){
 & pwsh.exe -NoProfile -File $PSCommandPath
 if($LASTEXITCODE -ne 0){throw 'Microphone input/storage test failed.'}
 return
}
$sources=@('MarketMicrophoneSettings.cs','MarketAtomicFile.cs','MarketVoicePolicy.cs','MarketMicrophoneInput.cs','TimerKeyLatch.cs')|ForEach-Object {Join-Path $project $_}
$sources+=Join-Path $PSScriptRoot 'MicrophoneInputTests.cs'
$refs=@((Join-Path $PSHOME 'Newtonsoft.Json.dll'))+@(Get-ChildItem -LiteralPath (Join-Path $PSHOME 'ref') -Filter '*.dll' | ForEach-Object FullName)
$types=Add-Type -Path $sources -CompilerOptions @('/define:MARKET_MICROPHONE_MODEL','/nowarn:1701') -ReferencedAssemblies $refs -PassThru
$testType=$types | Where-Object FullName -eq 'TikMnG.Market.MicrophoneInputTests'
$testArgs=[object[]]::new(1)
$testArgs[0]=[string[]]@((Join-Path $folder ('settings-'+[Guid]::NewGuid().ToString('N'))))
[void]$testType.GetMethod('Main',[Reflection.BindingFlags]'Static,NonPublic').Invoke($null,$testArgs)
