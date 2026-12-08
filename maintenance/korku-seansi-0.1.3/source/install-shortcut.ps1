param([string]$PreviewRoot)
$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
if(-not $PreviewRoot){$PreviewRoot=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0'}
$preview=(Resolve-Path -LiteralPath $PreviewRoot).Path
$launch=Join-Path $preview 'launch.ps1'
$game=Join-Path $preview 'game/LastCallMarket.exe'
if(-not(Test-Path -LiteralPath $launch) -or -not(Test-Path -LiteralPath $game)){throw 'Önce özel market önizlemesini hazırlayın.'}
$desktop=[Environment]::GetFolderPath('Desktop')
$shortcutPath=Join-Path $desktop 'TikMnG - Korku Market Modu.lnk'
$shell=New-Object -ComObject WScript.Shell
$shortcut=$shell.CreateShortcut($shortcutPath)
$shortcut.TargetPath=Join-Path $env:WINDIR 'System32/WindowsPowerShell/v1.0/powershell.exe'
$shortcut.Arguments='-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "'+$launch+'"'
$shortcut.WorkingDirectory=$preview
$shortcut.WindowStyle=7
$shortcut.IconLocation=$game+',0'
$shortcut.Description='TikMnG özel korku modu · 10 dakika kaçış · B: yayın ve eylemler'
$shortcut.Save()
$verified=$shell.CreateShortcut($shortcutPath)
if($verified.Arguments -notlike ('*'+$launch+'*') -or $verified.WorkingDirectory -ne $preview){throw 'Masaüstü kısayolu doğrulanamadı.'}
'Masaüstü kısayolu hazır: '+$shortcutPath
