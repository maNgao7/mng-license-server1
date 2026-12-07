$ErrorActionPreference='Stop'
if($PSVersionTable.PSVersion.Major -lt 7){& pwsh.exe -NoProfile -File $PSCommandPath;if($LASTEXITCODE -ne 0){throw 'WIN regression failed'};return}
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$root=Join-Path $workspace ('outputs/last-call-market-code-check/win-store-'+[Guid]::NewGuid().ToString('N'))
$sources=@('MarketWinStore.cs','MarketAtomicFile.cs','MarketDifficulty.cs')|ForEach-Object {Join-Path $project $_}
$sources+=Join-Path $PSScriptRoot 'WinStoreTests.cs'
$refs=@((Join-Path $PSHOME 'Newtonsoft.Json.dll'))+@(Get-ChildItem (Join-Path $PSHOME 'ref') -Filter '*.dll'|ForEach-Object FullName)
$types=Add-Type -Path $sources -ReferencedAssemblies $refs -CompilerOptions @('/nowarn:1701') -PassThru
$entry=($types|Where-Object FullName -eq 'TikMnG.Market.WinStoreTests').GetMethod('Main')
$arguments=[object[]]::new(1);$arguments[0]=[string[]]@($root)
[void]$entry.Invoke($null,$arguments)
