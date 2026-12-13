param([string]$ReferenceRoot='D:/TikMnG-Auto-Compatibility-20261210/carrot/game/dotnet')
$ErrorActionPreference='Stop'
$destination=Join-Path $PSScriptRoot 'build'
[IO.Directory]::CreateDirectory($destination) | Out-Null
$references=@(Get-ChildItem -LiteralPath $ReferenceRoot -Filter '*.dll' | Where-Object {try{[Reflection.AssemblyName]::GetAssemblyName($_.FullName) | Out-Null;$true}catch{$false}} | ForEach-Object {'/reference:"'+$_.FullName+'"'})
$arguments=@('/nologo','/target:library','/platform:x64','/nostdlib',('/out:"'+(Join-Path $destination 'TikMnG.Carrot.dll')+'"'))+$references+@(Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'source') -Filter '*.cs' | ForEach-Object {'"'+$_.FullName+'"'})
$response=Join-Path $destination 'carrot-build.rsp'
[IO.File]::WriteAllLines($response,$arguments,(New-Object Text.UTF8Encoding($false)))
& 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe' /noconfig ('@'+$response)
if($LASTEXITCODE -ne 0){throw 'Carrot compilation failed'}
Write-Output 'Carrot 27311335 compiled; no tests or game launches performed'
