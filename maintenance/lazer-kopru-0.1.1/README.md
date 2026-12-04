# Lazer Köprü 0.1.1 — kurulum düzeltmesi

Durum: yerel teslim hazır. Gerçek Launcher 8.0.2 indirme/kurulum yolu ve
kurulan EXE üzerinde mevcut oyun sürüm kapısı çıkış kodu 0 ile geçti.
Commit, GitHub yayını, katalog, sunucu veya paylaşılan Launcher değişikliği yapılmadı.
Birleşik katalog revision0406 ve GitHub oyun yayını ana görevin sorumluluğundadır;
Profile Duel 0.5.15/revision0405 dahil diğer kayıtlar bu teslimin kapsamı değildir.

## Teslim dosyaları

| Dosya | İçerik |
| --- | --- |
| `lazer-kopru-0.1.1-win-x64.zip` | Yayımlanacak tam Windows x64 paketi |
| `lazer-kopru-0.1.1-win-x64.zip.sha256`, `SHA256SUMS` | ZIP ve manifest sağlamaları |
| `package-descriptor.json` | Sürüm, dosya adı, boyut, SHA-256 |
| `package-manifest.json` | 94 dosya ve 20 uygulama kaynağının sağlamaları |
| `catalog-descriptor.suggestion.json` | Ana görevin mevcut Lazer kaydına uygulayacağı beş alan |
| `source/` | Mevcut oyun kaynağı; yalnız `package.json` sürümü/paketleme komutu değişti |
| `source-delta.patch` | Dar kaynak farkı |
| `zip-generator-fix.patch` | Eski/yeni ZIP üreticisi farkı |
| `package-tools/` | Düzeltilmiş üretici, mevcut ve yeni regresyonlar, yeniden üretim yönergesi |
| `qa/` | Gerçek hata, kurucu, dosya karşılaştırması ve oyun kapısı kanıtları |

Son ZIP: **111725841 bayt**.

SHA-256: `97e733fbd1cd6b6246cdc21fa081d6faec0420af471feb61e76506489134b605`.

## Neden ve dar düzeltme

Yayımlanmış 0.1.0 dosyası GitHub'dan tekrar indirildi; 111725849 bayt ve
`f808c51ae4047a66991a4327d9f1497e97081a99c49200b4cab5dd95e7bf7fb8`
sağlaması katalogla eşleşti. 94 ZIP girdisinin 75'inde Windows ters eğik çizgisi
vardı. Launcher 8.0.2 `lib/game-library.cjs:96` içindeki
`yauzl.open(... strictFileNames: true ...)` ilk `locales\af.pak` girdisinde
`invalid characters in fileName: locales\af.pak` hatası veriyor.

Mevcut `extract-zip` 2.0.1, `yauzl` 2.10.0 ve Launcher'ın gerçek
`createGameLibrary().install()` yolu kullanıldı. Aynı uzak URL'den gerçek
kurucu indirmesi, SHA/boyut doğrulaması ve sıkı ön denetim aynı hatayı üretti;
kurulum etkinleşmedi. Doğrudan `extract-zip` varsayılanı ise ters eğik çizgiyi
normalize ettiği için geçiyor. Eski kapı .NET `ExtractToDirectory` kullandığından
Launcher uyumsuzluğunu yakalamıyordu. Kanıt: `qa/published-0.1.0-reproduction.json`.

Paket üreticisinin Windows PowerShell 5.1 `CreateFromDirectory` çağrısı yerine
her dosyanın adı açıkça `/` ile `ZipArchive` girdisine yazılıyor. Kaynak bağları,
güvensiz/çakışan yollar, kaynak içindeki hedef ve mevcut çıktının üzerine yazma
reddediliyor. ZIP önce geçici dosyaya yazılıp kapandıktan sonra son adına taşınıyor.
`package.mjs` içindeki `safeChild`/bağ denetimleri korunuyor. Launcher'ın sıkı
güvenlik korumalarında gevşetme veya ortak kod düzeltmesi gerekmiyor.

## Doğrulama

- Üretici, Windows PowerShell 5.1 ile iç içe Türkçe/boşluklu ve boş dosya
  örneğinde yerel başlık ve merkez dizin adlarını aynı `/` biçiminde yazıyor.
  Sağlamalar ve çıkarılan dosya baytları korunuyor. Mevcut ZIP, kaynak içi hedef
  ve junction reddi sınanıyor.
- Gerçek Launcher sıkı ön denetimi `../`, `..\`, mutlak/sürücü yolu, symlink,
  büyük/küçük harf çakışması ve dosya/klasör çakışmasını çıkarma başlamadan
  reddetmeye devam ediyor; aktif kurulum işaretçisi oluşmuyor.
- Son ZIP'in 94 yerel ve 94 merkez adı birebir aynı; ters eğik çizgi sayısı 0.
  Gerçek Launcher 8.0.2 `download.cjs`, `game-library.cjs`, `archive.cjs` ve
  `two-new-games.cjs` doğrulayıcısıyla loopback HTTP üzerinden bir GET ile
  indirme, hash/boyut, sıkı ön denetim, `extract-zip`, atomik etkinleştirme,
  kütüphane yeniden açılışı ve tekrar kurulumun yeniden indirmemesi geçti.
  `qa/installer-report.json` bu yolu ve kurulum konumunu kaydeder.
- Değişmeyen mevcut `source/tests/release-gate.ps1`, kurucunun etkinleştirdiği
  `LazerKopru.exe` üzerinde geçti. İki gerçek/sandbox pencere, tek hazır sinyali,
  boş bekleme, manuel isim/kalp/animasyon, doğal bitiş, B ile kontrolü açma,
  kompakt yeniden boyutlandırma, ikinci süreç kilidi, ayarların yeniden
  açılışta korunması ve kuyruğun tekrar oynatılmaması doğrulandı.
  İki test penceresi kapandı; kullanıcının uygulamalarına müdahale edilmedi.
- Ayrı kontrol/gösteri tarayıcı kontrolünde hata ve dış istek sayısı 0.
  Paketlenmiş gösteri ve kontrol ekran görüntüleri gözle de incelendi.
- Gerçek indirilen 0.1.0 ZIP'inin 94 çıkarılmış dosyası eski manifestle
  doğrulandı. Yeni pakette 91 dosya byte olarak aynı. Değişen üç dosya yalnız
  `.tikmng-package.json`, `KULLANIM.txt`, `resources/app/package.json`.
  Electron 31.7.7, oyun kodu, Three.js, font ve tüm görseller aynı.
  `qa/payload-comparison.json` karşılaştırmayı kaydeder.

Sınır: 0.1.1 henüz yayımlanmadığı için yeni GitHub URL'sinden indirme
sınanmadı; son ZIP yerel HTTP'den gerçek kurucuya verildi. Launcher'ın oturum
açmış arayüzü kullanılmadı. Bu manuel oyun LIVE hesabı kullanmaz; yeni LIVE
bağlantısı veya olay şeması/oturum sahipliği değişikliği yapılmadı. Ayarlar hâlâ
`%APPDATA%/TikMnG-Lazer-Kopru-Onizleme/settings/settings-v1.json` konumundadır;
testler `LASER_USER_DATA` ile yalnız yeni QA dizinlerine yazdı.

## Ana göreve yayın bilgisi

Yalnız oyuna ait `lazer-kopru-0.1.1` etiketi/yayınına bu klasördeki ZIP'i ve
SHA-256 dosyasını ekleyin; bu oyun paketini global launcher `latest` yayını yapmayın.
Birleşik katalog güncellemesinde mevcut Lazer kaydının şu alanlarını değiştirin:

```json
{
  "id": "lazer-kopru",
  "version": "0.1.1",
  "url": "https://github.com/maNgao7/mng-license-server1/releases/download/lazer-kopru-0.1.1/lazer-kopru-0.1.1-win-x64.zip",
  "sha256": "97e733fbd1cd6b6246cdc21fa081d6faec0420af471feb61e76506489134b605",
  "bytes": 111725841
}
```

Başlık, görsel, manuel kullanım açıklaması, gereksinimler ve diğer oyun kayıtları
korunur. Paket girişi `LazerKopru.exe`, hazır sinyali
`TIKMNG_GAME_READY lazer-kopru`, argümanlar `[]`, çalışma dizini `.` olarak kalır.

Yerel ana build/kanıt alanı: `outputs/lazer-kopru-0.1.1`.
Yayımlanmış hata üretimi: `outputs/lazer-kopru-0.1.1-incident/reproduce.cjs`.
İlk derlemede PowerShell'in ayrı Compression assembly yüklemesi gerektiği
saptandı ve giderildi; başarısız çıktı üstüne yazılmadan
`outputs/lazer-kopru-0.1.1-build-failed-zipassembly` içinde ayrıldı.
Codex Game Studios tools/gameplay rolü bu oturumda okundu; bağımsız ajan
incelemesi veya görev devri yapılmadı.
