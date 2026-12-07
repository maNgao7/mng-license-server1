param([string]$Original='D:/SteamLibrary/steamapps/common/Last Call Market Demo')
$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$preview=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0'
$game=Join-Path $preview 'game'
if(Get-Process -Name LastCallMarket -ErrorAction SilentlyContinue){throw 'Önce açık market oyunundan çıkın.'}
$pins=@{
 'LastCallMarket_Data/Managed/LastCall.dll'='1C82B76B32CECF52493A9A2392F1B917B4E24FB9F1FD8B72426676DAE717E032'
 'LastCallMarket_Data/Managed/Assembly-CSharp.dll'='CEF269B369366DB8A54B80DA3EEB2475B16DF6493052AEE5F1BAE0C5AEF262C0'
 'UnityPlayer.dll'='3BDC6E4CD1B5EB85E1562B1C6018949145CDEDF50CF7ACEAB0D1518143F9AA7C'
}
foreach($relative in $pins.Keys){if((Get-FileHash -LiteralPath (Join-Path $Original $relative) -Algorithm SHA256).Hash -ne $pins[$relative]){throw ('Steam sürümü değişmiş; uyumluluk yeniden kontrol edilmeli: '+$relative)}}
[void][IO.Directory]::CreateDirectory($game)
if(-not(Test-Path -LiteralPath (Join-Path $game 'LastCallMarket.exe'))){Get-ChildItem -LiteralPath $Original -Force|Copy-Item -Destination $game -Recurse -Force}
foreach($relative in $pins.Keys){if((Get-FileHash -LiteralPath (Join-Path $game $relative) -Algorithm SHA256).Hash -ne $pins[$relative]){throw ('Önizleme oyun dosyası uyuşmuyor: '+$relative)}}
& C:/Users/User/AppData/Local/Programs/Python/Python312/python.exe (Join-Path $PSScriptRoot 'enable-resizable-preview.py')
if($LASTEXITCODE -ne 0){throw 'Özel önizleme pencere ayarı doğrulanamadı.'}
$runtime=Join-Path $workspace 'tools/market-runtime/bepinex-5.4.23.6'
foreach($name in @('BepInEx','doorstop_config.ini','winhttp.dll')){Copy-Item -LiteralPath (Join-Path $runtime $name) -Destination $game -Recurse -Force}
$config=Join-Path $game 'BepInEx/config/BepInEx.cfg'
[void][IO.Directory]::CreateDirectory((Split-Path -Parent $config))
# Native MainMenu.Start is late enough for Unity text/UI. Application .cctor
# or early Awake caused a native TextGenerator crash on this pinned build.
$entry="[Preloader.Entrypoint]`r`nAssembly = LastCall.dll`r`nType = MainMenu`r`nMethod = Start`r`n"
$text=if(Test-Path -LiteralPath $config){[IO.File]::ReadAllText($config)}else{''}
if($text -match '(?m)^\[Preloader\.Entrypoint\]'){$text=[regex]::Replace($text,'(?ms)^\[Preloader\.Entrypoint\].*?(?=^\[|\z)',($entry+"`r`n"))}else{$text+="`r`n"+$entry}
[IO.File]::WriteAllText($config,$text,(New-Object Text.UTF8Encoding($false)))
& (Join-Path $PSScriptRoot 'build.ps1') -GameRoot $game
$art=Join-Path $workspace 'outputs/carrot-planet-preview-0.1.0/game/TikMnGAssets'
if(-not(Test-Path -LiteralPath (Join-Path $art 'gifts.json'))){throw 'Onaylı yerel hediye kataloğu bulunamadı.'}
foreach($target in @((Join-Path $game 'TikMnGAssets'),(Join-Path $game 'BepInEx/plugins/TikMnGMarket/TikMnGAssets'))){
 [void][IO.Directory]::CreateDirectory($target)
 Copy-Item -LiteralPath (Join-Path $art 'gifts.json') -Destination $target -Force
 Copy-Item -LiteralPath (Join-Path $art 'gifts') -Destination $target -Recurse -Force
}
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'bridge') -Destination $preview -Recurse -Force
& (Join-Path $PSScriptRoot 'prepare-image-runtime.ps1') -PreviewRoot $preview
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'launch.ps1') -Destination $preview -Force
$soundAssets=Join-Path $PSScriptRoot 'assets/sounds'
$soundCatalog=Get-Content -LiteralPath (Join-Path $soundAssets 'catalog.json') -Raw|ConvertFrom-Json
if(-not $soundCatalog.sounds -or $soundCatalog.sounds.Count -gt 128){throw 'Seçilen ses kataloğu eksik veya geçersiz.'}
foreach($sound in $soundCatalog.sounds){
 if($sound.id -notmatch '^[a-zA-Z0-9_-]{1,64}$' -or $sound.file -cne ($sound.id+'.wav') -or $sound.assetSha256 -notmatch '^[a-f0-9]{64}$'){throw 'Ses katalog kaydı geçersiz.'}
 if((Get-FileHash -LiteralPath (Join-Path $soundAssets $sound.file) -Algorithm SHA256).Hash.ToLowerInvariant() -cne $sound.assetSha256){throw ('Seçilen ses doğrulanamadı: '+$sound.id)}
}
$soundTarget=Join-Path $game 'BepInEx/plugins/TikMnGMarket/TikMnGAssets/sounds'
[void][IO.Directory]::CreateDirectory($soundTarget)
foreach($sound in $soundCatalog.sounds){Copy-Item -LiteralPath (Join-Path $soundAssets $sound.file) -Destination $soundTarget -Force}
Copy-Item -LiteralPath (Join-Path $soundAssets 'catalog.json') -Destination $soundTarget -Force
& (Join-Path $PSScriptRoot 'install-shortcut.ps1') -PreviewRoot $preview
'Özel market önizlemesi hazırlandı.'
