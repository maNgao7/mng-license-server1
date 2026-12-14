param([string]$TargetRoot='D:/TikMnG-SummerForAnt-Mod-20261212', [Parameter(Mandatory=$true)][string]$CompiledRoot,[string]$Version='0.1.5-preview',[switch]$UpdateDesktopIcon)
$ErrorActionPreference='Stop'
$target=[IO.Path]::GetFullPath($TargetRoot).TrimEnd('\','/')
if($target -ne [IO.Path]::GetFullPath('D:/TikMnG-SummerForAnt-Mod-20261212').TrimEnd('\','/')){throw 'Unexpected preview target'}
$game=Join-Path $target 'game'
if(!(Test-Path -LiteralPath (Join-Path $game 'Summer For Ant.exe') -PathType Leaf)){throw 'Preview game missing'}
$built=Join-Path $CompiledRoot 'TikMnG.Ant.dll'
$menuArt=Join-Path $PSScriptRoot 'assets/menu-garden-v1.png'
if(!(Test-Path -LiteralPath $menuArt -PathType Leaf)){throw 'Menu artwork missing'}
$expected=(Get-FileHash -LiteralPath $built -Algorithm SHA256).Hash
$dll=Join-Path $game 'TikMnG.Ant.dll'
# An exclusive open fails if the game still owns the module; never terminate it.
$probe=[IO.File]::Open($dll,[IO.FileMode]::Open,[IO.FileAccess]::ReadWrite,[IO.FileShare]::None)
$probe.Dispose()
if($Version -notmatch '^0\.1\.[0-9]+-preview$'){throw 'Invalid local version'}
$backup=Join-Path $target ('backup-before-'+$Version.Replace('-preview',''))
[IO.Directory]::CreateDirectory($backup) | Out-Null
if(!(Test-Path -LiteralPath (Join-Path $backup 'TikMnG.Ant.dll'))){Copy-Item -LiteralPath $dll -Destination (Join-Path $backup 'TikMnG.Ant.dll')}
Copy-Item -LiteralPath $built -Destination ($dll+'.next') -Force
if((Get-FileHash -LiteralPath ($dll+'.next') -Algorithm SHA256).Hash -ne $expected){throw 'Staged module mismatch'}
[IO.File]::Replace($dll+'.next',$dll,(Join-Path $backup 'replaced-module.dll'))
$source=Join-Path $target 'source'
[IO.Directory]::CreateDirectory($source) | Out-Null
foreach($file in Get-ChildItem -LiteralPath $PSScriptRoot -File -Filter '*.cs'){Copy-Item -LiteralPath $file.FullName -Destination (Join-Path $source $file.Name) -Force}
foreach($name in @('build.ps1','stage.ps1','LaunchAnt.cs.txt','package-preview.ps1','install-preview-update.ps1')){Copy-Item -LiteralPath (Join-Path $PSScriptRoot $name) -Destination (Join-Path $source $name) -Force}
$starter=Join-Path $CompiledRoot 'TikMnG-Karinca-Bahcesi.exe';if(Test-Path -LiteralPath $starter){Copy-Item -LiteralPath $starter -Destination (Join-Path $game 'TikMnG-Karinca-Bahcesi.exe') -Force}
$icon=Join-Path $PSScriptRoot 'assets/ant-garden.ico';if(Test-Path -LiteralPath $icon){foreach($assetDirectory in @((Join-Path $source 'assets'),(Join-Path $game 'TikMnGLauncher/assets'))){[IO.Directory]::CreateDirectory($assetDirectory) | Out-Null;Copy-Item -LiteralPath $icon -Destination (Join-Path $assetDirectory 'ant-garden.ico') -Force}}
foreach($assetDirectory in @((Join-Path $source 'assets'),(Join-Path $game 'TikMnGAssets'))){[IO.Directory]::CreateDirectory($assetDirectory) | Out-Null;Copy-Item -LiteralPath $menuArt -Destination (Join-Path $assetDirectory 'menu-garden-v1.png') -Force}
$giftVisual=Join-Path $PSScriptRoot 'assets/KARINCA-1797266623042.png'
if(Test-Path -LiteralPath $giftVisual){foreach($assetDirectory in @((Join-Path $source 'assets'),(Join-Path $game 'TikMnGLauncher/assets'))){[IO.Directory]::CreateDirectory($assetDirectory) | Out-Null;Copy-Item -LiteralPath $giftVisual -Destination (Join-Path $assetDirectory 'KARINCA-1797266623042.png') -Force}}
foreach($relative in @('bridge/lib/actions.cjs','bridge/lib/outgoing.cjs','bridge/lib/portraits.cjs','bridge/lib/sender-profiles.cjs','bridge/lib/viewer-join.cjs','bridge/lib/catalog.cjs','bridge/lib/live.cjs','bridge/lib/owner-handoff.cjs','bridge/runtime/game-live-client.cjs','bridge/runtime/live-session.cjs','bridge/runtime/live-failure.cjs','desktop.cjs','package.json')){
foreach($destination in @((Join-Path $source $relative),(Join-Path $game ('TikMnGLauncher/'+$relative)))){
 [IO.Directory]::CreateDirectory((Split-Path -Parent $destination)) | Out-Null
 $relativeBackup=Join-Path $backup ($destination.Substring($target.Length).TrimStart('\','/'))
 if((Test-Path -LiteralPath $destination) -and !(Test-Path -LiteralPath $relativeBackup)){
  [IO.Directory]::CreateDirectory((Split-Path -Parent $relativeBackup)) | Out-Null
  Copy-Item -LiteralPath $destination -Destination $relativeBackup
 }
 Copy-Item -LiteralPath (Join-Path $PSScriptRoot $relative) -Destination $destination -Force
}
}
$giftRoot=Join-Path $PSScriptRoot 'assets/settings'
foreach($destination in @((Join-Path $source 'assets/settings'),(Join-Path $game 'TikMnGAssets'),(Join-Path $game 'TikMnGLauncher/assets/settings'))){
 [IO.Directory]::CreateDirectory($destination) | Out-Null
 Copy-Item -LiteralPath (Join-Path $giftRoot 'gifts.json') -Destination (Join-Path $destination 'gifts.json') -Force
 Copy-Item -LiteralPath (Join-Path $giftRoot 'default-actions-v1.json') -Destination (Join-Path $destination 'default-actions-v1.json') -Force
 & robocopy (Join-Path $giftRoot 'gifts') (Join-Path $destination 'gifts') /E /NFL /NDL /NJH /NJS /NP
 if($LASTEXITCODE -ge 8){throw 'Gift icons copy failed'}
}
$testRoot=Join-Path $source 'tests'
[IO.Directory]::CreateDirectory($testRoot) | Out-Null
foreach($test in @('digestion-regression.ps1','fresh-start.ps1','waiting-fruit.ps1','mountain-layout.ps1','belly-details.ps1','single-fruit.ps1','growth-framing.ps1','action-flow.ps1','intake-performance.ps1','update-031.ps1','update-032.ps1','menu-032.ps1','cage-032.ps1','input-033.ps1','helper-033.ps1','win-033.ps1')){Copy-Item -LiteralPath (Join-Path $PSScriptRoot ('tests/'+$test)) -Destination $testRoot -Force}
Copy-Item -LiteralPath (Join-Path (Split-Path -Parent $PSScriptRoot) 'TECHNICAL-NOTES.md') -Destination (Join-Path $target 'TECHNICAL-NOTES.md') -Force
if($UpdateDesktopIcon){$shortcutPath=Join-Path ([Environment]::GetFolderPath('Desktop')) 'TikMnG Karınca Bahçesi.lnk';if(Test-Path -LiteralPath $shortcutPath){$shortcutShell=New-Object -ComObject WScript.Shell;$shortcut=$shortcutShell.CreateShortcut($shortcutPath);if([IO.Path]::GetFullPath($shortcut.TargetPath) -ne [IO.Path]::GetFullPath((Join-Path $game 'TikMnG-Karinca-Bahcesi.exe'))){throw 'Unexpected desktop shortcut target'};$shortcut.IconLocation=(Join-Path $game 'TikMnGLauncher/assets/ant-garden.ico')+',0';$shortcut.Save();Write-Output 'Desktop ant icon assigned'}}
@{schema=1;version=$Version;moduleSha256=$expected.ToLowerInvariant();installedAt=[DateTime]::UtcNow.ToString('o');published=$false} | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $target 'local-update.json') -Encoding utf8NoBOM
Write-Output ('INSTALLED '+$Version+' SHA256 '+$expected.ToLowerInvariant())
