# TikMnG 7.0.40 kaynak ve paketleme notu

Bu klasör 7.0.38 tam launcher kaynağı + 7.0.39 dar katmanı üzerine hazırlanmıştır.
Değişmeyen görsel, yazı tipi ve vendor dosyaları Git'te yeniden çoğaltılmaz;
`assets-baseline.json` dosyası her dosyanın uzunluğunu ve SHA-256 değerini kaydeder.
Yeniden kurulumda önce 7.0.38, ardından 7.0.39, ardından bu katman uygulanır.
Bu çalışma alanındaki hazır 7.0.40 klasöründe bütün temel dosyalar bulunmaktadır.

Üretim bağımlılıkları `package-lock.json` ile ayrı derleme dizininde
`npm ci --omit=dev --ignore-scripts --no-audit --no-fund` kullanılarak kurulmuştur.
Eski kurulu launcher'ın modülleri paketlemeye kopyalanmaz. Özellikle
electron-updater 6.8.10 ve Electron 31.7.7 korunur; arşiv/sürüm doğrulaması kaldırılmaz.
Paketleyici mevcut electron-builder 24.13.3'tür.

`tests/release-gate.ps1` otomatik kapıdır. Bu kopyada değişmeyen Hapisten Kaç
fikstürü için `TIKMNG_PRISON_TEST_PACKAGE`, mevcut fast-check için
`TIKMNG_FAST_CHECK` ortam yolları verilir. Bu yollar ürünün çalışma davranışını
değiştirmez. Tarayıcı kapısı ayrıca `tests/native-game-widget.browser.cjs` ile
çalıştırılır; native profil oyunu kontrolü `tools/qa-profile-games.cjs` içindedir.
Fikstürler kullanıcının gerçek oyun kayıtlarından ayrıdır ve gerçek LIVE
kanıtı olarak değerlendirilmez.

Ortak portre sahibi launcher'dır. `widget-portraits-v1/people-v1.json` sürüm 1
eşleşme dizini atomik yazılır; portre baytları eski güvenli önbellekte kalır.
Seçili kişi sorgusu aramayı başlatır, geç ulaşan olay fotoğrafı yavaş aramayı
beklemez. Toplu arama sınırlıdır; seçili kişi ve doğrudan olay fotoğrafı ayrı,
sınırlı öncelik alır. Bozuk veya silinmiş kayıt yeni aramaya döner.

VS ve Profil Puanlama belgeleri eski oyunun kendi HTML görünümünden gelir.
Mevcut canonical/alias widget adresleri korunur. Tek yerel oyun bağlantısı
skor, süre, hediye ve profil durumunu taşır; widget yeni TikTok oturumu açmaz.
Fotoğraflar ve arka plan videosu kanal/oyun oturumuna bağlı adreslerle sunulur.
Video için yalnız sayısal hash içeren `/widget/game-assets/<hash>.mp4` adresi
açıktır; Range/HEAD korunur, oturum kapanınca erişim iptal olur.

GitHub yayını yetkilidir. Render dağıtımı kullanıcı tarafından yapılır.
Geri alma için önceki launcher v7.0.39 ve önceki oyun katalog kaydı korunmuştur.
Yeni paketler doğrulanmadan eski release varlıklarının üstüne yazılmaz.

Son doğrulama: launcher kapısı 508/508; native widget tarayıcı kapısı 7/7.
Paketlenmiş Electron 31.7.7 launcher açıldı; üç gerçek renderer/IPC tıklaması
kontrollü dış açıcıyla geçti. Installer/taşınabilir paketin sürümü 7.0.40;
electron-updater 6.8.10 doğrulandı. Değişen ürün dosyaları app.asar ile bayt
bazında karşılaştırılır; builder package.json içinden build/scripts/devDependencies
alanlarını doğal olarak çıkarır, kalan sürüm/üretim bağımlılıkları karşılaştırılır.
VS/Puanlama aynı çalışan runtime üzerinden her iki widget türünü açabilir;
başka oyunun veya kapanmış eski çocuğun oturumu kullanılamaz.
