param([string]$ReferenceRoot,[switch]$CompileMod,[switch]$ToastOnly)
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$workspace = Split-Path -Parent (Split-Path -Parent $project)
if (-not $ReferenceRoot) { $ReferenceRoot = Join-Path $workspace 'outputs/carrot-planet-preview-0.1.0/game/dotnet' }
$qa = Join-Path $PSScriptRoot '.native-presentation-qa'
New-Item -ItemType Directory -Path $qa -Force | Out-Null
$sources = @('RoundPresentation.cs', 'NativePauseUi.cs', 'NativeMenu.cs', 'ActionToast.cs', 'ToastFlow.cs', 'CharacterCreationPrompt.cs', 'TitleBrand.cs', 'NativeReactions.cs', 'HelperPortraits.cs', 'NoticeIdentity.cs') | ForEach-Object { Join-Path $project $_ }
$sources += Join-Path $PSScriptRoot 'native-presentation-tests.cs'
$sources += Join-Path $PSScriptRoot 'toast-flow-tests.cs'
$before = @($sources | ForEach-Object { (Get-FileHash -LiteralPath $_ -Algorithm SHA256).Hash }) -join ','
$references = @(Get-ChildItem -LiteralPath $ReferenceRoot -Filter '*.dll' -File | Where-Object { try { [Reflection.AssemblyName]::GetAssemblyName($_.FullName) | Out-Null; $true } catch { $false } })
if ($references.Count -lt 100) { throw 'Existing CoreCLR managed reference set missing.' }
$assembly = Join-Path $qa 'native-presentation-tests.dll'
$response = Join-Path $qa 'compile.rsp'
$arguments = @('/nologo', '/utf8output', '/langversion:5', '/nostdlib', '/target:exe', '/platform:x64', ('/out:"' + $assembly + '"'))
$arguments += @($references | ForEach-Object { '/reference:"' + $_.FullName + '"' })
$arguments += @($sources | ForEach-Object { '"' + $_ + '"' })
[IO.File]::WriteAllLines($response, $arguments, (New-Object Text.UTF8Encoding($false)))
& 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe' /noconfig ('@' + $response)
if ($LASTEXITCODE -ne 0) { throw 'Presentation regression compilation failed.' }
[IO.File]::WriteAllText((Join-Path $qa 'native-presentation-tests.runtimeconfig.json'), '{"runtimeOptions":{"tfm":"net6.0","framework":{"name":"Microsoft.NETCore.App","version":"6.0.0"}}}')
$mode = if ($ToastOnly) { 'toast' } else { 'all' }
& 'C:/Program Files/dotnet/dotnet.exe' $assembly (Join-Path $qa 'settings') $mode
if ($LASTEXITCODE -ne 0) { throw 'Presentation regression failed.' }
$after = @($sources | ForEach-Object { (Get-FileHash -LiteralPath $_ -Algorithm SHA256).Hash }) -join ','
if ($before -cne $after) { throw 'Sources changed during the presentation regression.' }
Write-Output 'C# 5 presentation regression passed. Native rendering, ABI and real game interaction remain main-owned.'
if ($CompileMod) {
    $modSources = @(Get-ChildItem -LiteralPath $project -Filter '*.cs' -File)
    $modBefore = @($modSources | ForEach-Object { (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash }) -join ','
    $modArguments = @('/nologo', '/utf8output', '/langversion:5', '/nostdlib', '/target:library', '/platform:x64', ('/out:"' + (Join-Path $qa 'TikMnG.Carrot.dll') + '"'))
    $modArguments += @($references | ForEach-Object { '/reference:"' + $_.FullName + '"' })
    $modArguments += @($modSources | ForEach-Object { '"' + $_.FullName + '"' })
    $modResponse = Join-Path $qa 'mod-compile.rsp'
    [IO.File]::WriteAllLines($modResponse, $modArguments, (New-Object Text.UTF8Encoding($false)))
    & 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe' /noconfig ('@' + $modResponse)
    if ($LASTEXITCODE -ne 0) { throw 'Full mod C# 5 compilation failed.' }
    $modAfter = @($modSources | ForEach-Object { (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash }) -join ','
    if ($modBefore -cne $modAfter) { throw 'Mod sources changed during compilation.' }
    Write-Output 'Full mod C# 5 compilation passed in the isolated presentation QA directory. No preview file was published.'
}
