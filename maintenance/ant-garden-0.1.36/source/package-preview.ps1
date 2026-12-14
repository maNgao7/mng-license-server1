param([string]$GameRoot=(Join-Path (Split-Path -Parent $PSScriptRoot) 'game'))
$ErrorActionPreference='Stop'
$out=Join-Path (Split-Path -Parent $GameRoot) 'paket-0.1.5'
New-Item -ItemType Directory -Path $out -Force | Out-Null
$zipPath=Join-Path $out ('TikMnG-Karinca-Bahcesi-0.1.5-preview-'+[DateTime]::UtcNow.ToString('yyyyMMdd-HHmmss')+'.zip')
$archive=[IO.Compression.ZipFile]::Open($zipPath,[IO.Compression.ZipArchiveMode]::Create)
$count=0
try {
 foreach($file in Get-ChildItem -LiteralPath $GameRoot -File -Recurse){
  $relative=$file.FullName.Substring($GameRoot.TrimEnd('\').Length+1).Replace('\','/')
  if($relative.StartsWith('control/') -or $relative -match '(?i)\.log$|\.tmp$|^\.ant-build'){continue}
  [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive,$file.FullName,$relative,[IO.Compression.CompressionLevel]::Fastest) | Out-Null
  $count++
 }
} finally {$archive.Dispose()}
$fileInfo=Get-Item -LiteralPath $zipPath
$manifest=@{schema=1;id='ant-garden';version='0.1.5-preview';entry='TikMnG-Karinca-Bahcesi.exe';file=$fileInfo.Name;size=$fileInfo.Length;sha256=(Get-FileHash -LiteralPath $zipPath).Hash.ToLowerInvariant();entries=$count;published=$false}
$manifest | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $out 'preview-manifest.json') -Encoding utf8NoBOM
$manifest | ConvertTo-Json -Compress | Write-Output
