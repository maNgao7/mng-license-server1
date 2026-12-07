param([string]$GameRoot='')
$ErrorActionPreference='Stop'
$project=Split-Path -Parent $PSScriptRoot
$workspace=Split-Path -Parent (Split-Path -Parent $project)
$game=Join-Path $workspace 'outputs/last-call-market-preview-0.1.0/game'
if($GameRoot){$game=[IO.Path]::GetFullPath($GameRoot)}
& (Join-Path $project 'build.ps1') -GameRoot $game -CheckOnly
if($GameRoot){
 $policy=Get-Content (Join-Path $project 'distribution/market-policy.json') -Raw|ConvertFrom-Json
 $window=Join-Path $game $policy.windowPatch.path
 if((Get-FileHash -LiteralPath $window -Algorithm SHA256).Hash.ToLowerInvariant() -ne $policy.windowPatch.patchedSha256){throw 'Verified native window patch mismatch.'}
}else{
 & C:/Users/User/AppData/Local/Programs/Python/Python312/python.exe (Join-Path $project 'enable-resizable-preview.py') --check
 if($LASTEXITCODE -ne 0){throw 'Unity private window flag regression.'}
}
# Each reflection/Add-Type harness loads its own inert/native assemblies.
# A shared PowerShell process contaminates later harnesses with duplicate types.
foreach($check in @('default-settings','survival','win-store','campaign','continuity','stage-transition','rear-view','reverse','sound','user-sound-library','camera-vision','startup','creature','action-hearing','voice-hearing','window','contributors','presentation-audio','microphone-input','footstep-audio','story-voice','notification','health-effects','motion-zoom')){
 & pwsh.exe -NoProfile -File (Join-Path $PSScriptRoot ($check+'-model.ps1'))
 if($LASTEXITCODE -ne 0){throw ('Model check failed: '+$check)}
}
foreach($file in Get-ChildItem -LiteralPath (Join-Path $project 'bridge') -Recurse -Filter '*.cjs'){
 & node --check $file.FullName
 if($LASTEXITCODE -ne 0){throw ('JavaScript kontrolü başarısız: '+$file.Name)}
}
$source=Get-Content -LiteralPath (Join-Path $project 'bridge/SOURCE.json') -Raw|ConvertFrom-Json
foreach($file in $source.files){if((Get-FileHash -LiteralPath (Join-Path $project ('bridge/'+$file.path)) -Algorithm SHA256).Hash.ToLowerInvariant() -ne $file.sha256){throw ('Ortak kaynak değişmiş: '+$file.path)}}
foreach($file in Get-ChildItem -LiteralPath $project -Filter '*.ps1'){
 $tokens=$null;$errors=$null;[void][Management.Automation.Language.Parser]::ParseFile($file.FullName,[ref]$tokens,[ref]$errors)
 if($errors.Count){throw ($errors|Out-String)}
}
& node --test (Join-Path $PSScriptRoot 'bridge-check.cjs')
if($LASTEXITCODE -ne 0){throw 'Olay/kayıt kontrolleri başarısız.'}
& node --test (Join-Path $PSScriptRoot 'storage-check.cjs')
if($LASTEXITCODE -ne 0){throw 'Atomik kayıt kilidi kontrolleri başarısız.'}
& node --test (Join-Path $PSScriptRoot 'sound-assets-check.cjs')
if($LASTEXITCODE -ne 0){throw 'Seçilen ses dosyaları kontrolü başarısız.'}
& node --test (Join-Path $PSScriptRoot 'release-assets-check.cjs')
if($LASTEXITCODE -ne 0){throw 'Standart eylemler/hediye görseli kontrolü başarısız.'}
& node --test (Join-Path $PSScriptRoot 'portrait-images-check.cjs')
if($LASTEXITCODE -ne 0){throw 'Yerel profil görseli/komut izolasyonu kontrolü başarısız.'}
if(-not(Test-Path -LiteralPath (Join-Path $game 'BepInEx/plugins/TikMnGMarket/TikMnG.Market.dll'))){throw 'Derlenmiş mod eksik.'}
$config=Get-Content -LiteralPath (Join-Path $game 'BepInEx/config/BepInEx.cfg') -Raw
if($config -notmatch '(?s)\[Preloader.Entrypoint\].*?Assembly = LastCall.dll.*?Type = MainMenu.*?Method = Start'){throw 'Güvenli Unity açılış noktası ayarlı değil.'}
$catalog=Get-Content -LiteralPath (Join-Path $game 'TikMnGAssets/gifts.json') -Raw|ConvertFrom-Json
if($catalog.Count -lt 1){throw 'Hediye kataloğu boş.'}
foreach($gift in $catalog){if($gift.id -match '^[0-9]{1,20}$' -and -not(Test-Path -LiteralPath (Join-Path $game ('BepInEx/plugins/TikMnGMarket/TikMnGAssets/gifts/'+$gift.id+'.png')))){throw ('Hediye görseli eksik: '+$gift.id)}}
'Yerel temel kontrolü geçti. Gerçek oyun ve gerçek LIVE kontrolleri ayrı raporlanmalıdır.'
