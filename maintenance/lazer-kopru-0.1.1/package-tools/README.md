# Lazer Köprü paket araçları 0.1.1

Kurulu Electron 31.7.7 Windows x64 ve mevcut Launcher 8.0.2 bağımlılıkları
kullanılır. Bu araçlar paket indirip bağımlılık kurmaz ve yayın yapmaz.
`package.mjs` kaynak/PE/sürüm denetimi, allowlist, dosya sağlamaları, marker ve
descriptor üretir. `zip.ps1` Windows PowerShell 5.1 üzerinde her ZIP adını açıkça
`/` ile yazar. Var olan `package/` veya ZIP üzerine yazılmaz.

Kök teslim ZIP'i `../lazer-kopru-0.1.1-win-x64.zip` konumundadır. Bu bakım
klasörünü yerinde derlemek yerine boş bir `outputs/lazer-kopru-0.1.1*` alanına
`source` ile `package-tools` dizinlerini yan yana kopyalayın. Üretici ve kapı
çıktıları bu yeni alanın `package-tools` dizininde oluşur.

Çalışma alanının kökünde PowerShell örneği:

```powershell
$workspace = (Get-Location).Path
$maintenance = Join-Path $workspace 'work/carrot-publication-20261204/maintenance/lazer-kopru-0.1.1'
$build = Join-Path $workspace ('outputs/lazer-kopru-0.1.1-rebuild-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $build | Out-Null
Copy-Item -LiteralPath (Join-Path $maintenance 'source') -Destination (Join-Path $build 'source') -Recurse
Copy-Item -LiteralPath (Join-Path $maintenance 'package-tools') -Destination (Join-Path $build 'package-tools') -Recurse
node (Join-Path $build 'package-tools/package.mjs')
if ($LASTEXITCODE -ne 0) { throw 'Build failed' }
& (Join-Path $build 'package-tools/tests/release-gate.ps1') -LauncherRoot (Join-Path $workspace 'outputs/launcher-update-8.0.2/launcher')
if ($LASTEXITCODE -ne 0) { throw 'Gate failed' }
```

Electron yolu `package-config.json` içindedir; `--electron-dist <kurulu-dist>`
ile aynı sürümün doğrulanmış başka yerel kopyası seçilebilir. Yeni indirme yoktur.

Kapı sırası: son ZIP'in ham yerel/merkez adlarını denetle; gerçek Launcher'ın
kurulum yoluyla loopback HTTP'den indir/kur; arşiv ve tüm dosyaları doğrula;
paketleme regresyonlarını çalıştır; etkinleştirilmiş EXE üzerinde mevcut oyunun
`tests/release-gate.ps1` kapısını çalıştır. Eski .NET-only çıkarma kapısı kaldırıldı.
Launcher modülleri salt okunur kullanılır; kullanıcı kütüphanesi veya kimlik
bilgileri kullanılmaz. Native testler kendi süreçlerini kapatır ve kullanıcı
ayarlarından ayrı `LASER_USER_DATA` kullanır.

Tek başına dar üretici regresyonu:

```powershell
$env:LASER_LAUNCHER_ROOT = (Resolve-Path 'outputs/launcher-update-8.0.2/launcher').Path
node --test (Join-Path $build 'package-tools/tests/packaging-regression.test.mjs')
```

`baseline-0.1.0.json` yayımlanmış 0.1.0'ın tanımı ve kaynak sağlamalarıdır;
regresyon oyun/varlık değişikliği olmadığını doğrular. Kaynak `package.json`
yalnız sürüm ve yeniden üretim komutu için istisnadır. Test fixtures yalnız
bu yeni QA alanında oluşturulur; junction testi oluşturduğu bağlantıyı kaldırır.

ZIP zaman damgaları kaynak dosyalarından geldiği için yeni kopyadan yeniden
üretim byte olarak farklı ZIP verebilir. Yayımlanacak son dosya için kendi
descriptor/SHA-256 çıktısını kullanın; bu teslimin doğrulanan dosyasını
değiştirmeden yayınlamak mevcut descriptor'u korur.
