param([string]$GameRoot=(Join-Path (Split-Path -Parent $PSScriptRoot) 'game'),[string]$ReferenceRoot='')
$ErrorActionPreference='Stop'
if(!$ReferenceRoot){$ReferenceRoot=Join-Path $GameRoot 'dotnet'}
[IO.Directory]::CreateDirectory($GameRoot) | Out-Null
$compiler='C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe'
$references=@(Get-ChildItem -LiteralPath $ReferenceRoot -Filter '*.dll' | Where-Object {try{[Reflection.AssemblyName]::GetAssemblyName($_.FullName) | Out-Null; $true}catch{$false}} | ForEach-Object {'/reference:"'+$_.FullName+'"'})
$response=Join-Path $GameRoot '.ant-build.rsp'
try {
 $arguments=@('/nologo','/target:library','/platform:x64','/nostdlib','/unsafe',('/out:"'+(Join-Path $GameRoot 'TikMnG.Ant.dll')+'"'))+$references+@(Get-ChildItem -LiteralPath $PSScriptRoot -Filter '*.cs' | ForEach-Object {'"'+$_.FullName+'"'})
 [IO.File]::WriteAllLines($response,$arguments,(New-Object Text.UTF8Encoding($false)))
 & $compiler /noconfig ('@'+$response)
 if($LASTEXITCODE -ne 0){throw 'Ant mod compilation failed'}
} finally {if([IO.File]::Exists($response)){[IO.File]::Delete($response)}}
Write-Output 'TikMnG.Ant.dll compiled'
