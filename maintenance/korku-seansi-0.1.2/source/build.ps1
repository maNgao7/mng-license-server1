param([string]$GameRoot,[switch]$CheckOnly)
$ErrorActionPreference='Stop'
$workspace=Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
if(-not $GameRoot){$GameRoot=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game'}
if(-not $CheckOnly -and (Get-Process -Name LastCallMarket -ErrorAction SilentlyContinue)){throw 'Oyun açıkken mod değiştirilmez. Önce deneme oturumunu kapatın.'}
$managed=Join-Path $GameRoot 'LastCallMarket_Data/Managed'
$output=Join-Path $GameRoot 'BepInEx/plugins/TikMnGMarket'
if($CheckOnly){$output=Join-Path $workspace 'outputs/last-call-market-code-check'}
[void][IO.Directory]::CreateDirectory($output)
$references=@('mscorlib.dll','netstandard.dll','System.dll','System.Core.dll','LastCall.dll','Fusion.Runtime.dll','Fusion.Common.dll','Fusion.Sockets.dll','Fusion.Unity.dll','Fusion.Log.dll','Newtonsoft.Json.dll','Unity.InputSystem.dll','UnityEngine.dll')
$references+=@(Get-ChildItem -LiteralPath $managed -Filter 'UnityEngine.*Module.dll'|ForEach-Object {$_.Name})
$references+=@('UnityEngine.UI.dll','Unity.TextMeshPro.dll')
$references+=@('Unity.RenderPipelines.Universal.Runtime.dll','Unity.RenderPipelines.Core.Runtime.dll')
$argsList=@('/nologo','/target:library','/platform:x64','/nostdlib','/langversion:5',('/out:"'+(Join-Path $output 'TikMnG.Market.dll')+'"'))
$argsList+=@($references|Select-Object -Unique|ForEach-Object {'/reference:"'+(Join-Path $managed $_)+'"'})
$argsList+=@('BepInEx.dll','0Harmony.dll')|ForEach-Object {'/reference:"'+(Join-Path $GameRoot ('BepInEx/core/'+$_))+'"'}
$argsList+=@(Get-ChildItem -LiteralPath $PSScriptRoot -Filter '*.cs'|ForEach-Object {'"'+$_.FullName+'"'})
$rsp=Join-Path $output '.market-build.rsp'
[IO.File]::WriteAllLines($rsp,$argsList,(New-Object Text.UTF8Encoding($false)))
& C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe /noconfig ('@'+$rsp)
if($LASTEXITCODE -ne 0){throw 'Market modu derlenemedi.'}
if(-not $CheckOnly){
 $brandAsset=Join-Path $PSScriptRoot 'assets/menu-logo.png'
 if(-not (Test-Path -LiteralPath $brandAsset)){throw 'TikMnG logo dosyası bulunamadı.'}
 $assetFolder=Join-Path $output 'TikMnGAssets'
 [void][IO.Directory]::CreateDirectory($assetFolder)
 foreach($assetName in @('menu-logo.png','gift-guide.png','default-actions-v1.json')){Copy-Item -LiteralPath (Join-Path $PSScriptRoot ('assets/'+$assetName)) -Destination (Join-Path $assetFolder $assetName) -Force}
}
& C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe /nologo /target:exe /platform:x64 /langversion:5 /reference:System.Windows.Forms.dll /reference:System.Drawing.dll ('/out:'+(Join-Path $output 'TikMnG.SoundFilePicker.exe')) (Join-Path $PSScriptRoot 'tools/SoundFilePicker.cs')
if($LASTEXITCODE -ne 0){throw 'Ses seçici derlenemedi.'}
'Market mod assembly compiled.'
