$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$root=Join-Path $workspace ('outputs/last-call-market-code-check/campaign-'+[Guid]::NewGuid().ToString('N'))
$sources=@('MarketWinStore.cs','MarketAtomicFile.cs','MarketDifficulty.cs')|ForEach-Object {Join-Path $project $_}
$sources+=Join-Path $PSScriptRoot 'CampaignTests.cs'
$refs=@((Join-Path $PSHOME 'Newtonsoft.Json.dll'))+@(Get-ChildItem (Join-Path $PSHOME 'ref') -Filter '*.dll'|ForEach-Object FullName)
$types=Add-Type -Path $sources -ReferencedAssemblies $refs -CompilerOptions @('/nowarn:1701') -PassThru
$entry=($types|Where-Object FullName -eq 'TikMnG.Market.CampaignTests').GetMethod('Main')
$arguments=[object[]]::new(1);$arguments[0]=[string[]]@($root)
[void]$entry.Invoke($null,$arguments)
