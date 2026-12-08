$ErrorActionPreference='Stop'
if($PSVersionTable.PSVersion.Major -lt 7){
 & pwsh.exe -NoProfile -File $PSCommandPath
 if($LASTEXITCODE -ne 0){throw 'User sound library pure tests failed.'}
 return
}
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$folder=Join-Path $workspace ('outputs/last-call-market-code-check/user-sound-library-'+[Guid]::NewGuid().ToString('N'))
$sources=@('MarketUserSoundLibrary.cs','MarketMenuModels.cs','MarketSoundOptions.cs','MarketAtomicFile.cs') | ForEach-Object {Join-Path $project $_}
$sources+=Join-Path $PSScriptRoot 'UserSoundLibraryTests.cs'
$refs=@((Join-Path $PSHOME 'Newtonsoft.Json.dll'))+@(Get-ChildItem -LiteralPath (Join-Path $PSHOME 'ref') -Filter '*.dll' | ForEach-Object FullName)
$types=Add-Type -Path $sources -CompilerOptions @('/define:MARKET_USER_SOUND_PURE','/nowarn:1701') -ReferencedAssemblies $refs -PassThru
$testType=$types | Where-Object FullName -eq 'TikMnG.Market.UserSoundLibraryTests'
$entry=$testType.GetMethod('Main',[Reflection.BindingFlags]'Static,NonPublic')
$testArgs=[object[]]::new(1)
$testArgs[0]=[string[]]@($folder)
[void]$entry.Invoke($null,$testArgs)
