$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$electron = 'D:/TikMnG-Genel-Guncelleme-20261112/launcher-release/node_modules/electron/dist/electron.exe'
if (-not (Test-Path -LiteralPath $electron)) { throw 'Mevcut TikMnG Electron çalışma zamanı bulunamadı.' }
Start-Process -FilePath $electron -ArgumentList @('"' + (Join-Path $root 'desktop.cjs') + '"') -WorkingDirectory $root -WindowStyle Hidden
