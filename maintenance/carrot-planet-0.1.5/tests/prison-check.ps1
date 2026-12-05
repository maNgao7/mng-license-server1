param([string]$ReferenceRoot)
$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
if (!$ReferenceRoot) {$ReferenceRoot=Join-Path $workspace 'outputs/carrot-planet-preview-0.1.0/game/dotnet'}
$qa=Join-Path $workspace 'outputs/carrot-planet-preview-0.1.0/qa/prison-rules'
[void][IO.Directory]::CreateDirectory($qa)
$assembly=Join-Path $qa 'prison-tests.dll'
$arguments=@('/nologo','/utf8output','/langversion:5','/nostdlib','/target:exe','/platform:x64',('/out:"'+$assembly+'"'))
$arguments+=@(Get-ChildItem -LiteralPath $ReferenceRoot -Filter '*.dll' -File | Where-Object {try{[Reflection.AssemblyName]::GetAssemblyName($_.FullName)|Out-Null;$true}catch{$false}} | ForEach-Object {'/reference:"'+$_.FullName+'"'})
$arguments+=@('PrisonRules.cs','PrisonLatch.cs','WorkJournal.cs','tests/prison-rules-tests.cs') | ForEach-Object {'"'+(Join-Path $project $_)+'"'}
$response=Join-Path $qa 'compile.rsp'
[IO.File]::WriteAllLines($response,$arguments,(New-Object Text.UTF8Encoding($false)))
& 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe' /noconfig ('@'+$response)
if ($LASTEXITCODE -ne 0) {throw 'Prison test compilation failed.'}
[IO.File]::WriteAllText((Join-Path $qa 'prison-tests.runtimeconfig.json'),'{"runtimeOptions":{"tfm":"net6.0","framework":{"name":"Microsoft.NETCore.App","version":"6.0.0"}}}')
& 'C:/Program Files/dotnet/dotnet.exe' $assembly $qa
if ($LASTEXITCODE -ne 0) {throw 'Prison regression failed.'}
